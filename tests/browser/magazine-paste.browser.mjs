// Synthetic admin/document only. All API/database traffic is mocked; no login.
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
const arg=k=>process.argv.find(s=>s.startsWith(`--${k}=`))?.slice(k.length+3);
const origin=arg('url')||'http://127.0.0.1:8791';
const {chromium}=await import(pathToFileURL(arg('playwright')||'C:/Users/Pc/AppData/Local/Temp/opencode/alfa-chart-browser-tests/node_modules/playwright/index.mjs'));
const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
const page=await browser.newPage({viewport:{width:1440,height:1000},serviceWorkers:'block'});
const errors=[];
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
      async upsert(row){testWrites.push(structuredClone(row));saved=structuredClone(row);return {};},
      select(){return {eq(){return {async maybeSingle(){return {data:saved};}};}};}
    })};
    magDocumentLoaded=true;
    magData={issueNo:1,authors:[],entries:[],homeSections:{}};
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
  assert.equal(await page.evaluate(()=>pasteImage('#test-section textarea')),true);
  await page.waitForFunction(()=>document.querySelectorAll('#test-section .e-imgs img').length===1);
  assert.equal(await page.locator('#test-section textarea').inputValue(),'A draft note that must survive image paste.');
  assert.equal(await page.evaluate(()=>testWrites.length),0,'paste stays a draft until explicit save');
  await page.locator('#test-section button').filter({hasText:'Kaydet'}).click();
  await page.waitForFunction(()=>testWrites.length===1);
  assert.equal(await page.evaluate(()=>testWrites[0].data.homeSections.btc.images.length),1);
  await page.evaluate(()=>{
    const node=hmrBuildSectionPage({id:'btc',title:'Bitcoin'},[],magData,3,{editable:false});
    node.id='test-reader';document.body.replaceChildren(node);
  });
  assert.equal(await page.locator('#test-reader .hmr-sec-flow img').count(),1);
  await page.locator('#test-reader img').evaluate(img=>img.decode());
  // Test the normal article editor body, including clipboard.files-only fallback.
  await page.evaluate(()=>{
    magData.entries=[{id:'manual-test',sourceKind:'manual',title:'Article',body:'Text',images:[],publishedAt:new Date().toISOString()}];
    const node=magBuildEntry(magData.entries[0],0,true);node.id='test-article';document.body.replaceChildren(node);
  });
  assert.equal(await page.evaluate(()=>pasteImage('#test-article textarea',true)),true);
  await page.waitForFunction(()=>magData.entries[0].images.length===1);
  assert.equal(await page.evaluate(()=>magData.entries[0].body),'Text');
  assert.equal(await page.evaluate(()=>magData.entries[0].images.length),1,'bubbling paste cannot duplicate attachments');
  for(const width of [390,768,1440]){
    await page.setViewportSize({width,height:1000});
    await page.evaluate(()=>{
      const node=hmrBuildSectionPage({id:'btc',title:'Bitcoin'},[],magData,3,{editable:true});
      node.id='test-responsive';document.body.replaceChildren(node);
    });
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  }
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({passed:true,sectionPaste:true,articleBodyPaste:true,filesFallback:true,persisted:true,responsive:true,mocked:true}));
}finally{await browser.close();}
