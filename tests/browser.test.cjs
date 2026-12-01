/* Browser integration test: requires Playwright + Chromium; uses synthetic, non-copyrighted art. */
const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const fs = require('node:fs');
const { chromium } = require('playwright');
const root = path.resolve(__dirname, '..');
const old = {cards:[{name:'Existing Card',variant:'Foil',price:5.75,id:'original',qty:2}],decks:[{name:'Old Deck',list:'2 Existing Card',source:''}],history:[]};
async function main(){
  const server = http.createServer((request,response)=>{
    const pathname = new URL(request.url,'http://127.0.0.1').pathname;
    const filename = path.resolve(root,'.'+(pathname==='/'?'/index.html':pathname));
    if(!filename.startsWith(root+path.sep)) { response.writeHead(403);response.end();return; }
    fs.readFile(filename,(error,bytes)=>{
      if(error){response.writeHead(404);response.end();return;}
      const type = filename.endsWith('.js')?'application/javascript':filename.endsWith('.html')?'text/html':filename.endsWith('.json')?'application/json':'text/plain';
      response.writeHead(200,{'Content-Type':type});response.end(bytes);
    });
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  let browser;
  try {
    browser=await chromium.launch({headless:true,args:['--no-sandbox','--autoplay-policy=no-user-gesture-required']});
    const context=await browser.newContext({acceptDownloads:true});
    await context.addInitScript(seed=>{
      if(location.hostname==='127.0.0.1')localStorage.setItem('riftvault-beta-v1',JSON.stringify(seed));
    },old);
    const page=await context.newPage();
    const errors=[];page.on('pageerror',error=>errors.push(error.message));
    await page.goto('http://127.0.0.1:'+server.address().port+'/',{waitUntil:'domcontentloaded'});
    assert.match(await page.locator('#totals').innerText(),/2 cards/);
    await page.getByRole('button',{name:'Expand all sets'}).click();
    assert.match(await page.locator('#inventory').innerText(),/Existing Card/);
    await page.getByRole('button',{name:'Scanner',exact:true}).click();
    assert.match(await page.locator('#scan-library-count').innerText(),/1 catalog cards/);
    const dataUrl=await page.evaluate(()=>{
      const c=document.createElement('canvas');c.width=480;c.height=640;
      const ctx=c.getContext('2d'), img=ctx.createImageData(480,640);
      for(let y=0;y<640;y++)for(let x=0;x<480;x++){
        const i=(y*480+x)*4,k=((Math.floor(x/45)*27+Math.floor(y/35)*47+Math.floor(x*y/280)%181)%256);
        img.data[i]=k;img.data[i+1]=(k*2+20)%256;img.data[i+2]=(k*3+81)%256;img.data[i+3]=255;
      }
      ctx.putImageData(img,0,0);return c.toDataURL('image/png');
    });
    const buffer=Buffer.from(dataUrl.split(',')[1],'base64');
    await page.locator('#ref-name').fill('Twilight Shroud');
    await page.locator('#ref-set').fill('Vendetta');
    await page.locator('#ref-code').fill('031');
    await page.locator('#ref-photo').setInputFiles({name:'art.png',mimeType:'image/png',buffer});
    await page.locator('#ref-add').click();
    await page.waitForFunction(()=>document.querySelector('#scan-library-count').textContent.includes('1 artwork references'));
    await page.locator('#scan-photo').setInputFiles({name:'art.png',mimeType:'image/png',buffer});
    await page.waitForFunction(()=>document.querySelector('#scan-name').value==='Twilight Shroud');
    assert.match(await page.locator('#scan-status').innerText(),/Artwork match found/);
    await page.locator('#scan-confirm').click();
    assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('riftvault-beta-v1')).cards.length),2);
    await page.locator('#scan-undo').click();
    assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('riftvault-beta-v1')).cards.length),1);
    await page.evaluate(async uri=>{
      const img=new Image();img.src=uri;await img.decode();
      navigator.mediaDevices.getUserMedia=async()=>{
        const canvas=document.createElement('canvas');canvas.width=480;canvas.height=640;
        canvas.getContext('2d').drawImage(img,0,0);
        window.__artStream=canvas;
        return canvas.captureStream(30);
      };
    },dataUrl);
    await page.locator('#scan-start').click();
    await page.waitForFunction(()=>document.querySelector('#scan-start').disabled,{timeout:15000});
    await page.evaluate(()=>{RiftVaultScanner.gate.cooldownMs=0;});
    await page.evaluate(async()=>{for(let i=0;i<4;i++)await RiftVaultScanner.analyzeSource(document.querySelector('#scan-video'),true);});
    assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('riftvault-beta-v1')).cards.find(c=>c.name==='Twilight Shroud')?.qty),1);
    await page.evaluate(async()=>{for(let i=0;i<4;i++)await RiftVaultScanner.analyzeSource(document.querySelector('#scan-video'),true);});
    assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('riftvault-beta-v1')).cards.find(c=>c.name==='Twilight Shroud')?.qty),1);
    await page.locator('#scan-next').click();
    await page.evaluate(async()=>{for(let i=0;i<4;i++)await RiftVaultScanner.analyzeSource(document.querySelector('#scan-video'),true);});
    assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('riftvault-beta-v1')).cards.find(c=>c.name==='Twilight Shroud')?.qty),2);
    await page.locator('#scan-undo').click();
    const snapshot=await page.evaluate(()=>JSON.parse(localStorage.getItem('riftvault-beta-v1')));
    assert.equal(snapshot.cards.find(c=>c.name==='Twilight Shroud').qty,1);
    assert.deepEqual(snapshot.decks,old.decks);
    assert.deepEqual(snapshot.cards[0],old.cards[0]);
    assert.equal(snapshot.artworkRefs.length,1);
    await page.locator('#scan-stop').click();
    await page.getByRole('button',{name:'Backup',exact:true}).click();
    const downloadPromise=page.waitForEvent('download');
    await page.getByRole('button',{name:/Export collection/}).click();
    const download=await downloadPromise;
    const backup=JSON.parse(fs.readFileSync(await download.path(),'utf8'));
    assert.equal(backup.artworkRefs.length,1);
    assert.deepEqual(backup.decks,old.decks);
    page.on('dialog',dialog=>dialog.accept());
    await page.getByRole('button',{name:'Scanner',exact:true}).click();
    await page.getByRole('button',{name:'Remove references'}).click();
    await page.waitForFunction(()=>JSON.parse(localStorage.getItem('riftvault-beta-v1')).artworkRefs.length===0);
    assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('riftvault-beta-v1')).cards.find(c=>c.name==='Twilight Shroud')?.qty),1);
    await page.getByRole('button',{name:'Collection',exact:true}).click();
    const csv=Buffer.from("Quantity,Card Name,Collector Number,Expansion,Condition,Language,Finish\n1,Twilight Shroud,031,VEN,Near Mint,English,Standard\n1,Mesmerize,052,VEN,Near Mint,English,Standard\n1,Punching Poro,007,VEN,Near Mint,English,Standard\n");
    for(let i=0;i<2;i++){await page.locator('#desktop-csv').setInputFiles({name:'collection.csv',mimeType:'text/csv',buffer:csv});await page.waitForFunction(()=>document.querySelector('#csv-status').textContent.includes('Imported 3 cards'));}
    const imported=await page.evaluate(()=>JSON.parse(localStorage.getItem('riftvault-beta-v1')).cards.filter(c=>c.source==='desktop-csv'));
    assert.equal(imported.length,3);assert.equal(imported[0].number,'031');
    const ven=page.locator('#inventory details[data-set="VEN"]');
    assert.equal(await ven.count(),1);
    assert.match(await ven.locator('summary').textContent(),/3 cards/);
    await page.getByRole('button',{name:'Expand all sets'}).click();
    assert.equal(await ven.evaluate(e=>e.open),true);
    assert.match(await ven.locator('article').first().textContent(),/Mesmerize/);
    await page.getByRole('button',{name:'Collapse all sets'}).click();
    assert.equal(await ven.evaluate(e=>e.open),false);
    await page.locator('#filter').fill('Punching Poro');
    assert.equal(await ven.evaluate(e=>e.open),true);
    assert.equal(await ven.locator('article').count(),1);
    await page.getByRole('button',{name:'Decks',exact:true}).click();
    await page.locator('#lab-name').fill('Synthetic reference');
    await page.locator('#lab-url').fill('https://example.com/deck');
    await page.locator('#lab-list').fill('3 VEN-052 Mesmerize');
    await page.getByRole('button',{name:'Save reference',exact:true}).click();
    assert.match(await page.locator('#lab-results').innerText(),/1\/3 exact printing copies available/);
    assert.match(await page.locator('#lab-results').innerText(),/2 copies unpriced/);
    await page.locator('#lab-prices').fill('VEN-052 1.25');
    await page.getByRole('button',{name:'Compare references',exact:true}).click();
    assert.match(await page.locator('#lab-results').innerText(),/\$2\.50 additional/);
    await page.locator('#lab-mode').selectOption('owned');
    await page.getByRole('button',{name:'Compare references',exact:true}).click();
    assert.match(await page.locator('#lab-results').innerText(),/No matching/);
    await page.locator('#lab-mode').selectOption('budget');
    await page.locator('#lab-budget').fill('2.50');
    await page.getByRole('button',{name:'Compare references',exact:true}).click();
    assert.match(await page.locator('#lab-results').innerText(),/\$2\.50 additional/);
    await page.locator('#lab-reserved').fill('1 VEN-052 Mesmerize');
    await page.getByRole('button',{name:'Compare references',exact:true}).click();
    assert.match(await page.locator('#lab-results').innerText(),/No matching/);
    assert.deepEqual(errors,[]);
    console.log('PASS: Chromium artwork scanner, duplicate protection, undo, reference deletion, legacy data and backup');
  } finally {if(browser)await browser.close();await new Promise(resolve=>server.close(resolve));}
}
main().catch(error=>{console.error(error);process.exitCode=1});