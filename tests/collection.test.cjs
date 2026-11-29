const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const Vision = require('../vision.js');
const source = fs.readFileSync(require('node:path').join(__dirname,'../collection.js'),'utf8');
function setup(initial) {
  const db = new Map([['riftvault-beta-v1', JSON.stringify(initial)]]);
  let fail=false, renders=0, lastStatus='';
  const context=vm.createContext({window:{RiftVaultVision:Vision},localStorage:{setItem(k,v){if(fail)throw Error('quota');db.set(k,v)},getItem:k=>db.get(k)},render(){renders++},status(s){lastStatus=s}});
  vm.runInContext('let state = '+JSON.stringify(initial),context);
  vm.runInContext(source,context);
  return {api:context.window.RiftVaultCollection, get:()=>JSON.parse(db.get('riftvault-beta-v1')),
    setFail:v=>{fail=v},getRenders:()=>renders,getStatus:()=>lastStatus,
    changeCard:()=>vm.runInContext("state.cards.push({name:'Manual change',variant:'',price:null,id:'',qty:1})",context)};
}
const original = {cards:[{name:'Existing',variant:'Foil',price:3.5,id:'a',qty:2}],decks:[{name:'Deck',list:'2 Existing',source:''}],history:[{date:'2026-11-28',value:7}]};
test('legacy collection and decks are preserved; scans merge by printing and store locally',()=>{
  const p=setup(original);
  assert(p.api.recordScan({name:'Twilight Shroud',set:'Vendetta',number:'031'}));
  assert(p.api.recordScan({name:'Twilight Shroud',set:'Vendetta',number:'031'}));
  assert.equal(p.get().cards.find(c=>c.name==='Twilight Shroud').qty,2);
  assert.equal(p.get().cards.find(c=>c.name==='Twilight Shroud').variant,'Vendetta 031');
  assert.deepEqual(p.get().cards[0],original.cards[0]);
  assert.deepEqual(p.get().decks,original.decks);
  assert.deepEqual(p.get().history,original.history);
  assert(p.api.canUndoScan());
  assert(p.api.undoScan());
  assert.equal(p.get().cards.find(c=>c.name==='Twilight Shroud').qty,1);
  assert.equal(p.api.canUndoScan(),false);
});
test('undo never overwrites subsequent manual changes',()=>{
  const p=setup(original);
  assert(p.api.recordScan({name:'Twilight Shroud'}));
  p.changeCard();
  assert.equal(p.api.undoScan(),false);
});
test('failed storage writes roll back the scan and do not advertise successful undo',()=>{
  const p=setup(original);
  p.setFail(true);
  assert.equal(p.api.recordScan({name:'Twilight Shroud'}),false);
  assert.deepEqual(p.get(),original);
  assert.equal(p.api.canUndoScan(),false);
  assert.match(p.getStatus(),/Cannot save/);
});
test('metadata catalog and artwork fingerprints persist in same legacy backup object',()=>{
  const p=setup(original);
  assert.equal(p.api.catalog().length,1);
  assert.equal(p.api.catalog()[0].name,'Twilight Shroud');
  assert.equal(p.api.importCatalog([{name:'Other',set:'A',number:'1'}, {name:'Other',set:'A',number:'1'}]),1);
  assert.equal(p.api.importCatalog([{name:'Other',set:'A',number:'1'}]),0);
  assert.equal(p.api.catalog().length,2);
  const fingerprint={version:1,hash:'0'.repeat(16),colors:Array(48).fill(3),variance:123};
  assert(p.api.addReference({name:'Other',set:'A',number:'1',fingerprint}));
  assert.equal(p.api.references().length,1);
  assert.equal(p.api.addReference({name:'Other',set:'A',number:'1',fingerprint}),true);
  assert.equal(p.api.references().length,1);
  assert.equal(p.get().artworkRefs.length,1);
  assert.equal(p.get().catalog.length,1);
  assert.deepEqual(p.get().cards,original.cards);
});
test('malformed references and catalog records are rejected without mutation',()=>{
  const p=setup(original);
  assert.equal(p.api.addReference({name:'Oops',fingerprint:{}}),false);
  assert.equal(p.api.importCatalog([{bad:true}]),false);
  assert.deepEqual(p.get(),original);
});
test('removing artwork references does not delete owned cards',()=>{
  const p=setup(original);
  const fingerprint={version:1,hash:'f'.repeat(16),colors:Array(48).fill(4),variance:250};
  assert(p.api.addReference({name:'Other',set:'A',number:'1',fingerprint}));
  assert(p.api.removeReference({name:'Other',set:'A',number:'1'}));
  assert.equal(p.api.references().length,0);
  assert.deepEqual(p.get().cards,original.cards);
});

test('reference enrollment also registers previously unknown card metadata',()=>{
  const p=setup(original);
  const fingerprint={version:1,hash:'a'.repeat(16),colors:Array(48).fill(5),variance:180};
  assert.equal(p.api.catalog().length,1);
  assert(p.api.addReference({name:'New Card',set:'Sample',number:'009',fingerprint}));
  assert.equal(p.api.catalog().length,2);
  assert.equal(p.api.catalog()[1].name,'New Card');
  assert.deepEqual(p.get().cards,original.cards);
});
