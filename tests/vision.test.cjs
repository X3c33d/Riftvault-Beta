const { test } = require('node:test');
const assert = require('node:assert/strict');
const Vision = require('../vision.js');
function fixture(seed=0, flat=false) {
  const w = 96, h = 128, data = new Uint8ClampedArray(w*h*4);
  for (let y=0; y<h; y++) for (let x=0; x<w; x++) {
    const i=(y*w+x)*4;
    const v=flat?127:((x*3+y*7+Math.floor((x+seed)/13)*73+Math.floor((y+seed)/17)*61+seed*27)%256);
    data[i]=v; data[i+1]=flat?127:(v*2+17)%256;
    data[i+2]=flat?127:(v*3+73)%256;
    data[i+3]=255;
  }
  return Vision.describePixels(data,w,h);
}
test('reference descriptors are deterministic, compact and validated', () => {
  const a=fixture(1);
  assert.equal(a.hash.length,16);
  assert.equal(a.colors.length,48);
  assert(Vision.validFingerprint(a));
  assert.deepEqual(a,fixture(1));
  assert.equal(Vision.similarity(a,a),1);
  assert(!Vision.validFingerprint({version:1,hash:'bad',colors:[4]}));
  assert.throws(()=>Vision.describePixels([],12,12));
});
test('local artwork recognition selects a reliable distinct reference',()=>{
  const a=fixture(1), b=fixture(45);
  const ref=[{name:'Twilight Shroud',set:'Vendetta',number:'031',fingerprint:a},
    {name:'Other Card',set:'X',number:'002',fingerprint:b}];
  const match=Vision.match(ref,a);
  assert.equal(match.card.name,'Twilight Shroud');
  assert.equal(match.card.number,'031');
  assert(match.accepted);
  assert(Vision.similarity(a,b)<.91);
  assert.equal(Vision.match([],a),null);
  assert.equal(Vision.match(ref,fixture(0,true)),null);
});
test('ambiguous identical artwork is never auto accepted',()=>{
  const a=fixture(2);
  const match=Vision.match([{name:'First',number:'001',fingerprint:a},{name:'Second',number:'002',fingerprint:a}],a);
  assert.equal(match.accepted,false);
  assert.equal(match.margin,0);
});
test('multiple reference photos of the same printing are not treated as ambiguity',()=>{
  const a=fixture(2);
  const match=Vision.match([{name:'First',set:'Set',number:'001',fingerprint:a},{name:'First',set:'Set',number:'001',fingerprint:a}],a);
  assert(match.accepted);
});
test('duplicate gate requires stable frames and separation before a second copy',()=>{
  const gate=new Vision.ScanGate({stableFrames:3,clearFrames:2,cooldownMs:0});
  assert.equal(gate.observe('twilight',0),false);
  assert.equal(gate.observe('twilight',100),false);
  assert.equal(gate.observe('twilight',200),true);
  assert.equal(gate.observe('twilight',300),false);
  assert.equal(gate.observe(null,400),false);
  assert.equal(gate.observe('twilight',500),false);
  assert.equal(gate.observe(null,600),false);
  assert.equal(gate.observe(null,700),false);
  assert.equal(gate.observe('twilight',800),false);
  assert.equal(gate.observe('twilight',900),false);
  assert.equal(gate.observe('twilight',1000),true);
});
test('manual reset explicitly permits scanning another identical copy',()=>{
  const gate=new Vision.ScanGate({stableFrames:2,cooldownMs:0});
  gate.observe('a',0); assert(gate.observe('a',1));
  gate.reset(); gate.observe('a',2); assert(gate.observe('a',3));
});
test('detects a centered rectangular card against a flat background',()=>{const w=120,h=160,d=new Uint8ClampedArray(w*h*4);for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=(y*w+x)*4,v=x>=25&&x<95&&y>=30&&y<128?200:20;d[i]=d[i+1]=d[i+2]=v;d[i+3]=255;}const b=Vision.detectBounds(d,w,h);assert(b);assert(Math.abs(b.x-25)<=2);assert(Math.abs(b.y-30)<=2);});
