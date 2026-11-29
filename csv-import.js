/* Local desktop scanner CSV snapshot import. */
(function(root){
'use strict';
function parse(text){
 const rows=[];let row=[],field='',quoted=false,closed=false;
 text=String(text).replace(/^\uFEFF/,'');
 for(let i=0;i<text.length;i++){const c=text[i];
 if(quoted){if(c==='"'){if(text[i+1]==='"'){field+='"';i++;}else{quoted=false;closed=true;}}else field+=c;continue;}
 if(closed&&c!==','&&c!=='\r'&&c!=='\n')throw Error('Invalid quoted field');
 if(c==='"'){if(field)throw Error('Invalid quote');quoted=true;}
 else if(c===','){row.push(field);field='';closed=false;}
 else if(c==='\n'||c==='\r'){if(c==='\r'&&text[i+1]==='\n')i++;row.push(field);if(row.some(Boolean))rows.push(row);row=[];field='';closed=false;}
 else field+=c;
 }
 if(quoted)throw Error('Unclosed quote');row.push(field);if(row.some(Boolean))rows.push(row);
 const headers=['Quantity','Card Name','Collector Number','Expansion','Condition','Language','Finish'];
 if(!rows.length||rows.shift().join('|')!==headers.join('|'))throw Error('Unexpected scanner CSV headers');
 const map=new Map();
 for(const r of rows){if(r.length!==7)throw Error('Invalid CSV row');const [q,name,number,set,condition,language,finish]=r.map(s=>s.trim());const qty=Number(q);
 if(!/^\d+$/.test(q)||!Number.isSafeInteger(qty)||qty<1||![name,number,set,condition,language,finish].every(Boolean))throw Error('Invalid card row');
 const id=JSON.stringify([name,number,set,condition,language,finish].map(s=>s.toLowerCase()));
 const old=map.get(id);if(old){old.qty+=qty;if(!Number.isSafeInteger(old.qty))throw Error('Quantity overflow');}else map.set(id,{id:'desktop:'+id,name,number,set,condition,language,finish,variant:[set,number,finish,condition,language].join(' · '),qty,price:null,source:'desktop-csv'});
 }return [...map.values()];
}
function merge(existing,incoming){const prices=new Map(existing.filter(c=>c.source==='desktop-csv').map(c=>[c.id,c.price]));return [...existing.filter(c=>c.source!=='desktop-csv'),...incoming.map(c=>({...c,price:prices.get(c.id)??null}))];}
if(typeof module==='object')module.exports={parse,merge};
if(root){root.RiftVaultCSV={parse,merge};root.importDesktopCSV=async function(input){const out=document.getElementById('csv-status');try{const file=input.files[0];if(!file)return;if(file.size>5000000)throw Error('CSV exceeds 5 MB');const cards=parse(await file.text());if(!root.confirm('Replace previously imported desktop scanner cards with '+cards.length+' distinct entries? Manual cards and decks remain unchanged.'))return;const next={...state,cards:merge(state.cards,cards)};localStorage.setItem('riftvault-beta-v1',JSON.stringify(next));state=next;render();out.textContent='Imported '+cards.reduce((n,c)=>n+c.qty,0)+' cards across '+cards.length+' entries.';}catch(e){out.textContent='Import failed: '+e.message;}finally{input.value='';}};}
})(typeof window!=='undefined'?window:null);
