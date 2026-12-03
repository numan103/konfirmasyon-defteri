// Restored book layout, update-only editor. Synthetic document/client only.
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
const arg=k=>process.argv.find(s=>s.startsWith(`--${k}=`))?.slice(k.length+3);
const origin=arg('url')||'http://127.0.0.1:8795';
const {chromium}=await import(pathToFileURL(arg('playwright')||'C:/Users/Pc/AppData/Local/Temp/opencode/alfa-chart-browser-tests/node_modules/playwright/index.mjs'));
const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
const page=await browser.newPage({viewport:{width:1440,height:900},serviceWorkers:'block'});
const errors=[];page.on('pageerror',e=>errors.push(e.message));
const doc={authors:[],entries:[{id:'original',title:'BTC ilk analiz',section:'btc',sourceKind:'manual',body:'İlk metin korunmalı.',images:[],publishedAt:new Date().toISOString()}],homeSections:{}};
await page.route('**/api/**',r=>r.fulfill({json:{ok:true,data:doc}}));
try{
  await page.goto(origin+'/?page=home');
  await page.waitForFunction(()=>homeMagData?.entries?.length&&typeof AUTH!=='undefined'&&AUTH.client);
  await page.evaluate(()=>{hideLanding();showPage('home');});
  assert.equal(await page.locator('.mag-fit-frame').count(),0,'the rejected fitted reader must be gone');
  assert.equal(await page.locator('#hmr-sections').count(),0,'the added category-strip redesign is removed');
  assert.equal(await page.locator('#hmr-counter').innerText(),'1 / 9','old book opens its cover');
  assert.equal(await page.locator('#hmr-stage .mag-page').first().evaluate(el=>getComputedStyle(el).position),'absolute');
  assert.notEqual(await page.locator('#hmr-viewport').evaluate(el=>getComputedStyle(el).aspectRatio),'auto');
  await page.locator('#hmr-next').click();
  assert.equal(await page.locator('#hmr-counter').innerText(),'2 / 9');
  await page.evaluate(doc=>{
    siteIsAdmin=()=>true;magIsAdmin=()=>true;
    AUTH.user={id:'synthetic-admin'};let saved={id:1,data:structuredClone(doc)};
    window.writes=[];
    AUTH.client={rpc:async()=>({data:null}),from:()=>({
      async upsert(row){saved=structuredClone(row);writes.push(saved);return{};},
      select(){return{eq(){return{async maybeSingle(){return{data:saved};}};}};}
    })};
    store.set=async()=>{};magDocumentLoaded=true;magData=structuredClone(doc);homeMagData=magData;
    hmrEditMode=true;renderHomeMagazine();renderMagEditor(true);
  },doc);
  assert.equal(await page.locator('#mag-editor [data-entry-id]').count(),0,'full original-article editing is not left open');
  assert.equal(await page.locator('#hmr-stage textarea').count(),0,'the restored reader itself stays unchanged');
  await page.locator('#mag-update-section').selectOption('btc');
  await page.locator('#mag-editor textarea').fill('Yeni güncelleme.');
  await page.locator('#mag-editor button').filter({hasText:'Güncellemeyi yayınla'}).click();
  await page.waitForFunction(()=>writes.some(w=>w.data.homeSections?.btc?.updates?.length===1));
  assert.equal(await page.evaluate(()=>writes.at(-1).data.entries[0].body),'İlk metin korunmalı.');
  assert.equal(await page.evaluate(()=>writes.at(-1).data.homeSections.btc.updates[0].body),'Yeni güncelleme.');
  for(const width of [390,768,1440]){
    await page.setViewportSize({width,height:900});
    assert.equal(await page.locator('#mag-editor').evaluate(el=>el.scrollWidth<=el.clientWidth+1),true);
  }
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({passed:true,originalBook:true,updateOnly:true,publication:true,originalPreserved:true,responsive:true,mocked:true}));
}finally{await browser.close();}
