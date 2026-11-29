const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const Vision=require('../vision.js');
const scannerSource=fs.readFileSync(path.join(__dirname,'../scanner.js'),'utf8');
const image={version:1,hash:'8f0f0fabcde12345',colors:Array.from({length:48},(_,i)=>i%16),variance:1200};
function setup(withRef=true){
  const els=new Map(), handlers=new Map();
  function element(id){if(!els.has(id))els.set(id,{
    id,value:'',textContent:'',files:[],disabled:false,hidden:false,videoWidth:1280,
    addEventListener(type,fn){handlers.set(id+':'+type,fn)},
    async play(){},srcObject:null
  });return els.get(id)}
  let fp=image, copies=0, stops=0, undo=0;
  const refs=withRef?[{name:'Twilight Shroud',set:'Vendetta',number:'031',fingerprint:image}]:[];
  const collection={catalog:()=>[{name:'Twilight Shroud'}],references:()=>refs,
    recordScan:()=>{copies++;undo++;return true}, undoScan:()=>{if(!undo)return false;undo--;copies--;return true},
    canUndoScan:()=>undo>0,addReference:r=>{refs.push(r);return true},importCatalog:()=>0};
  const window={RiftVaultVision:{...Vision,describeSource:async()=>fp},RiftVaultCollection:collection};
  let interval;
  const document={readyState:'complete',hidden:false,getElementById:element,
    addEventListener(){},activeElement:null};
  const navigator={mediaDevices:{getUserMedia:async()=>({getTracks:()=>[{stop(){stops++}}]})}};
  const ctx=vm.createContext({window,document,navigator,MutationObserver:class {observe(){}},
    setInterval:fn=>{interval=fn;return 5},clearInterval:()=>{interval=null},console,Blob});
  vm.runInContext(scannerSource,ctx);
  return {window,el:element,event:async(id,name='click',evt)=>{assert(handlers.has(id+':'+name));return handlers.get(id+':'+name)(evt)},
    fp:v=>{fp=v},copies:()=>copies,stops:()=>stops,interval:()=>interval,refs};
}
test('camera automatically adds after three stable frames and blocks repeated frames',async()=>{
  const s=setup();const api=s.window.RiftVaultScanner;
  api.gate.cooldownMs=0;
  await s.event('scan-start');
  await api.analyzeSource(s.el('scan-video'),true);
  await api.analyzeSource(s.el('scan-video'),true);
  assert.equal(s.copies(),0);
  await api.analyzeSource(s.el('scan-video'),true);
  assert.equal(s.copies(),1);
  for(let i=0;i<10;i++)await api.analyzeSource(s.el('scan-video'),true);
  assert.equal(s.copies(),1);
  assert.match(s.el('scan-status').textContent,/Already captured/);
  await s.event('scan-undo');
  assert.equal(s.copies(),0);
  s.fp({version:1,hash:'0000000000000000',colors:Array(48).fill(0),variance:0});
  await api.analyzeSource(s.el('scan-video'),true);
  await api.analyzeSource(s.el('scan-video'),true);
  s.fp(image);
  for(let i=0;i<3;i++)await api.analyzeSource(s.el('scan-video'),true);
  assert.equal(s.copies(),1);
  s.event('scan-stop');assert.equal(s.stops(),1);
});
test('Next copy manually unlocks duplicate protection while keeping camera active',async()=>{
  const s=setup();const api=s.window.RiftVaultScanner;api.gate.cooldownMs=0;
  await s.event('scan-start');
  for(let i=0;i<3;i++)await api.analyzeSource(s.el('scan-video'),true);
  assert.equal(s.copies(),1);
  s.event('scan-next');
  for(let i=0;i<3;i++)await api.analyzeSource(s.el('scan-video'),true);
  assert.equal(s.copies(),2);
});
test('photo matching requires manual confirmation and allows corrections',async()=>{
  const s=setup();
  s.el('scan-photo').files=[new Blob(['image'])];
  await s.event('scan-photo','change',{target:s.el('scan-photo')});
  assert.equal(s.copies(),0);
  assert.equal(s.el('scan-name').value,'Twilight Shroud');
  assert.equal(s.el('scan-code').value,'031');
  s.el('scan-name').value='Corrected Name';
  await s.event('scan-confirm');
  assert.equal(s.copies(),1);
  assert.match(s.el('scan-status').textContent,/Added Corrected Name/);
});
test('without reference images no automatic additions occur',async()=>{
  const s=setup(false);await s.event('scan-start');
  for(let i=0;i<5;i++)await s.window.RiftVaultScanner.analyzeSource(s.el('scan-video'),true);
  assert.equal(s.copies(),0);
  assert.match(s.el('scan-status').textContent,/No artwork references/);
});