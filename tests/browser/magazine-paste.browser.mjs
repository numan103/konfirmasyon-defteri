// Synthetic admin/document only. All API/database traffic is mocked; no login.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
const arg=k=>process.argv.find(s=>s.startsWith(`--${k}=`))?.slice(k.length+3);
const origin=arg('url')||'http://127.0.0.1:8791';
const {chromium}=await import(pathToFileURL(arg('playwright')||'C:/Users/Pc/AppData/Local/Temp/opencode/alfa-chart-browser-tests/node_modules/playwright/index.mjs'));
const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
const page=await browser.newPage({viewport:{width:1440,height:1000},serviceWorkers:'block'});
const errors=[];
fs.mkdirSync('.qa-reports/magazine-update-flow',{recursive:true});
page.on('pageerror',e=>errors.push(e.message));
await page.route('**/*',r=>{
  const u=new URL(r.request().url());
  if(r.request().resourceType()==='script'&&u.origin!==origin)return r.continue();
  if(u.pathname.startsWith('/api/')||u.origin!==origin)return r.fulfill({json:{ok:true,data:null}});
  return r.continue();
});
try{
  await page.goto(origin+'/?page=home');
  await page.waitForFunction(()=>typeof magSectionImageEditor==='function'&&typeof AUTH!=='undefined'&&AUTH.client);
  await page.evaluate(()=>{
    siteIsAdmin=()=>true;magIsAdmin=()=>true;
    AUTH.user={id:'synthetic-magazine-editor'};
    let saved;
    window.testWrites=[];
    AUTH.client={rpc:async()=>({data:null}),from:()=>({
      async upsert(row){testWrites.push(structuredClone(row));if(window.failMagazineSave)return{error:{message:'synthetic save rejection'}};saved=structuredClone(row);return {};},
      select(){return {eq(){return {async maybeSingle(){return {data:saved};}};}};}
    })};
    magDocumentLoaded=true;
    magData={issueNo:1,authors:[],entries:[],homeSections:{btc:{note:'Initial analysis is preserved.',images:[]}}};
    homeMagData=magData;
    store.set=async()=>{};
    currentPage='news';
    renderNews=()=>{};
    window.pasteImage=(selector,filesOnly=false)=>{
      const canvas=document.createElement('canvas');canvas.width=4;canvas.height=4;
      canvas.getContext('2d').fillRect(0,0,4,4);
      const raw=atob(canvas.toDataURL('image/png').split(',')[1]);
      const image=new File([Uint8Array.from(raw,c=>c.charCodeAt(0))],'pasted.png',{type:'image/png'});
      const dt=new DataTransfer();dt.items.add(image);
      const ev=new Event('paste',{bubbles:true,cancelable:true});
      Object.defineProperty(ev,'clipboardData',{value:filesOnly?{items:[],files:[image]}:dt});
      document.querySelector(selector).dispatchEvent(ev);
      return ev.defaultPrevented;
    };
    const node=hmrBuildSectionPage({id:'btc',title:'Bitcoin'},[],magData,3,{editable:true,save:saveNews,onChange(){}});
    node.id='test-section';document.body.replaceChildren(node);
  });
  await page.locator('#test-section textarea').fill('A draft note that must survive image paste.');
  await page.locator('.mag-open-update').click();
  assert.equal(await page.locator('#test-section textarea').evaluate(el=>document.activeElement===el),true);
  await page.context().grantPermissions(['clipboard-read','clipboard-write']);
  await page.evaluate(async()=>{
    const canvas=document.createElement('canvas');canvas.width=20;canvas.height=20;
    const context=canvas.getContext('2d');context.fillStyle='#2962ff';context.fillRect(0,0,20,20);
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
    await navigator.clipboard.write([new ClipboardItem({'image/png':blob})]);
  });
  await page.locator('.mag-paste-target').click();
  await page.keyboard.press('Control+V');
  await page.waitForFunction(()=>document.querySelectorAll('#test-section .e-imgs img').length===1);
  assert.equal(await page.locator('#test-section textarea').inputValue(),'A draft note that must survive image paste.');
  assert.equal(await page.evaluate(()=>testWrites.length),0,'paste stays a draft until explicit save');
  await page.screenshot({path:'.qa-reports/magazine-update-flow/draft-desktop.png',fullPage:true});
  await page.locator('#test-section button').filter({hasText:'Güncellemeyi yayınla'}).click();
  await page.waitForFunction(()=>testWrites.length===1);
  assert.equal(await page.evaluate(()=>testWrites[0].data.homeSections.btc.updates[0].images.length),1);
  assert.equal(await page.evaluate(()=>testWrites[0].data.homeSections.btc.note),'Initial analysis is preserved.');
  await page.evaluate(()=>{
    const node=hmrBuildSectionPage({id:'btc',title:'Bitcoin'},[],magData,3,{editable:false});
    node.id='test-reader';document.body.replaceChildren(node);
  });
  assert.equal(await page.locator('#test-reader .hmr-sec-flow img').count(),1);
  assert.match(await page.locator('#test-reader .mag-update-card').innerText(),/GÜNCELLEME/);
  assert.ok(await page.locator('#test-reader .mag-update-card time').getAttribute('datetime'));
  await page.locator('#test-reader img').evaluate(img=>img.decode());
  await page.screenshot({path:'.qa-reports/magazine-update-flow/reader-desktop.png',fullPage:true});
  // Save failure retains the draft, does not publish it in-memory, and never toasts success.
  await page.evaluate(()=>{
    window.failMagazineSave=true;window.magazineSuccessToasts=0;
    magToast=()=>{magazineSuccessToasts++;};
    const node=hmrBuildSectionPage({id:'btc',title:'Bitcoin'},[],magData,3,{editable:true,save:saveNews,onChange(){}});
    node.id='test-failure';document.body.replaceChildren(node);
  });
  const before=await page.evaluate(()=>testWrites.length);
  await page.locator('#test-failure button').filter({hasText:'Güncellemeyi yayınla'}).click();
  await page.waitForFunction(()=>document.querySelector('.mag-update-feedback').textContent.includes('metin veya görsel'));
  assert.equal(await page.evaluate(()=>testWrites.length),before,'empty draft cannot be published');
  await page.locator('#test-failure textarea').fill('A new update after the original publication.');
  await page.locator('#test-failure button').filter({hasText:'Güncellemeyi yayınla'}).click();
  await page.waitForFunction(()=>document.querySelector('.mag-update-feedback').textContent.includes('Sunucu kaydı doğrulanamadı'));
  assert.equal(await page.evaluate(()=>magData.homeSections.btc.updates.length),1,'unverified update must not appear in reader state');
  assert.equal(await page.evaluate(()=>magazineSuccessToasts),0);
  assert.equal(await page.locator('#test-failure textarea').inputValue(),'A new update after the original publication.');
  await page.evaluate(()=>{failMagazineSave=false;});
  await page.locator('#test-failure button').filter({hasText:'Güncellemeyi yayınla'}).click();
  await page.waitForFunction(()=>document.querySelector('.mag-update-feedback').textContent.includes('yayınlandı ve sunucudan doğrulandı'));
  assert.equal(await page.evaluate(()=>magData.homeSections.btc.updates.length),2);
  assert.equal(await page.evaluate(()=>magData.homeSections.btc.note),'Initial analysis is preserved.');
  // Test the normal article editor body, including clipboard.files-only fallback.
  await page.evaluate(()=>{
    magData.entries=[{id:'manual-test',sourceKind:'manual',title:'Article',body:'Text',images:[],publishedAt:new Date().toISOString()},
      {id:'article-update',type:'update',relId:'manual-test',title:'A correction',body:'Attached to the article',publishedAt:new Date().toISOString()}];
    const reader=hmrBuildSectionPage({id:'btc',title:'Bitcoin'},[magData.entries[0]],magData,3,{editable:false});
    reader.id='test-linked';document.body.replaceChildren(reader);
  });
  assert.match(await page.locator('#test-linked .mag-update-card').first().innerText(),/Article için ek not/);
  assert.match(await page.locator('#test-linked .mag-update-card').first().innerText(),/Attached to the article/);
  await page.evaluate(()=>{
    const node=magBuildEntry(magData.entries[0],0,true);node.id='test-article';document.body.replaceChildren(node);
  });
  assert.equal(await page.evaluate(()=>pasteImage('#test-article textarea',true)),true);
  await page.waitForFunction(()=>magData.entries[0].images.length===1);
  assert.equal(await page.evaluate(()=>magData.entries[0].body),'Text');
  assert.equal(await page.evaluate(()=>magData.entries[0].images.length),1,'bubbling paste cannot duplicate attachments');
  assert.equal(await page.evaluate(()=>pasteImage('#test-article .e-upd textarea')),true);
  await page.waitForFunction(()=>!!magData.entries.find(e=>e.id==='article-update').afterImg,null,{timeout:3000});
  assert.equal(await page.evaluate(()=>magData.entries[0].images.length),1,'an update image must never be attached to the original article');
  for(const width of [390,768,1440]){
    await page.setViewportSize({width,height:1000});
    await page.evaluate(()=>{
      const node=hmrBuildSectionPage({id:'btc',title:'Bitcoin'},[],magData,3,{editable:true});
      node.id='test-responsive';document.body.replaceChildren(node);
    });
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    assert.ok((await page.locator('#test-responsive .mag-paste-target').boundingBox()).height>=100);
    if(width===390){
      assert.ok(await page.locator('#test-responsive textarea').evaluate(el=>parseFloat(getComputedStyle(el).fontSize)>=16));
      await page.screenshot({path:'.qa-reports/magazine-update-flow/editor-phone.png',fullPage:true});
    }
  }
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({passed:true,nativeClipboardPaste:true,sectionTimeline:true,originalPreserved:true,emptyBlocked:true,failedSaveRetainsDraft:true,retryNoDuplicate:true,articleBodyPaste:true,filesFallback:true,persisted:true,responsive:true,mocked:true}));
}finally{await browser.close();}
