(function(root){
'use strict';
const key=(set,number)=>String(set).trim().toUpperCase()+'-'+String(number).trim().toUpperCase();
function parse(text){const rows=new Map();for(const line of text.split(/\r?\n/)){if(!line.trim())continue;const m=line.trim().match(/^(\d+)\s+([A-Z]{2,5})-(\d+[A-Z]?)\s+(.+)$/i);if(!m)throw Error('Expected: quantity SET-number Card name: '+line);const qty=Number(m[1]);if(!Number.isSafeInteger(qty)||qty<1)throw Error('Invalid quantity');const id=key(m[2],m[3]);const prev=rows.get(id);if(prev&&prev.name.toLowerCase()!==m[4].toLowerCase())throw Error('Conflicting names for '+id);const sum=qty+(prev?.qty||0);if(!Number.isSafeInteger(sum))throw Error('Quantity overflow');rows.set(id,{id,name:m[4],qty:sum});}if(!rows.size)throw Error('Empty reference');return [...rows.values()];}
function compare(rows,cards,reserved=[]){const stock=new Map();for(const c of cards){if(!c.set||!c.number)continue;const id=key(c.set,c.number);stock.set(id,(stock.get(id)||0)+c.qty);}for(const r of reserved)stock.set(r.id,Math.max(0,(stock.get(r.id)||0)-r.qty));return rows.map(r=>{const owned=Math.min(r.qty,stock.get(r.id)||0);return {...r,owned,missing:r.qty-owned};});}
function rank(refs,cards,reserved=[]){return refs.map(r=>{const rows=compare(r.rows,cards,reserved),total=rows.reduce((s,c)=>s+c.qty,0),owned=rows.reduce((s,c)=>s+c.owned,0);return {...r,rows,total,owned,missing:total-owned};}).sort((a,b)=>b.owned/b.total-a.owned/a.total||a.missing-b.missing);}
function parsePrices(text){const prices=new Map();for(const line of text.split(/\r?\n/)){if(!line.trim())continue;const m=line.trim().match(/^([A-Z]{2,5}-\d+[A-Z]?)\s+(\d+(?:\.\d{1,2})?)$/i);if(!m)throw Error('Expected SET-number price in USD: '+line);const cents=Math.round(Number(m[2])*100);if(!Number.isSafeInteger(cents)||cents<0)throw Error('Invalid price');prices.set(m[1].toUpperCase(),cents);}return prices;}
function evaluate(refs,cards,reserved,prices,mode='all',budget=Infinity){return rank(refs,cards,reserved).map(r=>{let knownCents=0,unknown=0;const rows=r.rows.map(c=>{const unitCents=prices.get(c.id);if(c.missing){if(unitCents===undefined)unknown+=c.missing;else knownCents+=unitCents*c.missing;}return {...c,unitCents};});return {...r,rows,knownCents,unknown,totalCents:unknown?null:knownCents};}).filter(r=>mode==='owned'?r.missing===0:mode==='budget'?r.totalCents!==null&&r.totalCents<=budget:true);}
if(typeof module==='object')module.exports={parse,compare,rank,parsePrices,evaluate};
if(!root)return;
const $=id=>document.getElementById(id);let refs=[];try{refs=JSON.parse(localStorage.getItem('riftvault-reference-lab-v1'))||[];}catch{}
function show(){
 const out=$('lab-results');out.replaceChildren();
 const reserved=$('lab-reserved').value.trim()?parse($('lab-reserved').value):[];
 const mode=$('lab-mode').value,raw=$('lab-budget').value;
 const budget=raw===''?Infinity:Math.round(Number(raw)*100);
 if(mode==='budget'&&(!Number.isFinite(budget)||budget<0))throw Error('Enter a valid budget');
 const results=evaluate(refs,state.cards,reserved,parsePrices($('lab-prices').value),mode,budget);
 const money=c=>'$'+(c/100).toFixed(2);
 if(!results.length)out.textContent='No matching complete reference decks in this mode.';
 for(const r of results){
 const section=document.createElement('details');section.open=true;
 const summary=document.createElement('summary');
 summary.textContent=r.name+' — '+r.owned+'/'+r.total+' exact printing copies available · '+(r.unknown?'at least '+money(r.knownCents)+'; '+r.unknown+' copies unpriced':money(r.totalCents)+' additional');
 section.append(summary);
 const a=document.createElement('a');a.href=r.url;a.textContent='Reference source';a.target='_blank';a.rel='noopener noreferrer';section.append(a);
 for(const c of r.rows){
 const p=document.createElement('p'),label=document.createElement('label'),check=document.createElement('input');check.type='checkbox';check.disabled=c.owned===0;
 label.append(check,document.createTextNode(' Pull '+c.owned+' of '+c.qty+' × '+c.name+' · '+c.id+' · '+c.missing+' missing'));p.append(label);
 if(c.missing){const buy=document.createElement('label'),cb=document.createElement('input');cb.type='checkbox';buy.append(cb,document.createTextNode(' Buy '+c.missing+' · '+(c.unitCents===undefined?'price unknown':money(c.unitCents)+' each / '+money(c.unitCents*c.missing)+' total')));p.append(document.createElement('br'),buy);}
 section.append(p);}
 out.append(section);}
}
root.addCompetitiveReference=function(){try{const name=$('lab-name').value.trim(),url=new URL($('lab-url').value);if(!name||url.protocol!=='https:')throw Error('Enter a reference name and HTTPS source');const rows=parse($('lab-list').value);const next=[...refs.filter(r=>r.name!==name),{name,url:url.href,rows}];localStorage.setItem('riftvault-reference-lab-v1',JSON.stringify(next));refs=next;show();$('lab-status').textContent='Reference saved locally.';}catch(e){$('lab-status').textContent=e.message;}};
root.compareCompetitiveReferences=function(){try{show();$('lab-status').textContent='Ranked by exact-printing ownership, not competitive strength.';}catch(e){$('lab-status').textContent=e.message;}};
})(typeof window!=='undefined'?window:null);
