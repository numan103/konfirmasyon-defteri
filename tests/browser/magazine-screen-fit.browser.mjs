// Anonymous fixtures only. Screen fit means pagination, never discarded text.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {pathToFileURL} from 'node:url';
const arg=k=>process.argv.find(s=>s.startsWith(`--${k}=`))?.slice(k.length+3);
const origin=arg('url')||'http://127.0.0.1:8794';
const {chromium}=await import(pathToFileURL(arg('playwright')||'C:/Users/Pc/AppData/Local/Temp/opencode/alfa-chart-browser-tests/node_modules/playwright/index.mjs'));
const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
const page=await browser.newPage({viewport:{width:390,height:844},serviceWorkers:'block'});
const errors=[];page.on('pageerror',e=>errors.push(e.message));
fs.mkdirSync('.qa-reports/magazine-screen-fit',{recursive:true});
const body=('Bitcoin senaryosu, risk bölgeleri ve seviyeler aynı ekranda okunabilmeli.\n\n').repeat(25);
await page.route('**/*',r=>{
  const u=new URL(r.request().url());
  if(u.pathname.startsWith('/fixture/'))return r.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="1400" height="800"><rect width="1400" height="800" fill="#192c46"/></svg>'});
  if(u.pathname.startsWith('/api/'))return r.fulfill({json:u.searchParams.get('kind')==='news'?{ok:true,data:{authors:[],entries:[{id:'btc-fit',title:'Bitcoin senaryosu',section:'btc',sourceKind:'manual',publishedAt:new Date().toISOString(),body,images:['/fixture/one.svg','/fixture/two.svg']}],homeSections:{btc:{updates:[{id:'fit-update',body:'Tarihli güncelleme korunur.',publishedAt:new Date().toISOString(),images:['/fixture/update.svg']}]}}}}:{ok:true,data:null}});
  return r.continue();
});
try{
  await page.goto(origin+'/?page=home');
  await page.waitForFunction(()=>homeMagData?.entries?.length);
  await page.evaluate(()=>{hideLanding();showPage('home');});
  await page.waitForFunction(()=>document.querySelector('#hmr-book .mag-page:not([hidden])')?._magFitState?.pages?.length);
  assert.equal(await page.locator('#hmr-book .mag-fit-frame').count(),1,'fit reader must use measured text pagination');
  assert.equal(await page.locator('#hmr-edit-toggle').isVisible(),false,'anonymous reading must not show an admin edit button');
  const morning=page.locator('#morning-checkin .mc-card');
  if(await morning.isVisible())assert.notEqual(await morning.evaluate(el=>getComputedStyle(el).position),'fixed','a phone home widget cannot cover the magazine');
  for(const surface of ['home','news']){
    if(surface==='news')await page.evaluate(()=>showPage('news'));
    const book=surface==='home'?'#hmr-book':'#mag-book';
    const nav=surface==='home'?'#hmr-sections':'#mag-sections';
    await page.locator(nav+' [data-section="btc"]').click();
    for(const size of [{width:390,height:844},{width:390,height:600},{width:844,height:390},{width:768,height:1024},{width:1440,height:900}]){
      await page.setViewportSize(size);
      await page.waitForFunction(({book,width,height})=>{
        const p=document.querySelector(book+' .mag-page:not([hidden])');
        return p?._magFitState?.width===width&&p?._magFitState?.height===height;
      },{book,...size});
      const state=await page.locator(book).evaluate(root=>{
        const p=root.querySelector('.mag-page:not([hidden])'),s=p._magFitState;
        const frame=p.querySelector('.mag-fit-frame'),copy=p.querySelector('.mag-fit-copy'),image=p.querySelector('.mag-fit-image');
        const f=frame.getBoundingClientRect(),i=image.getBoundingClientRect();
        const scope=root.id==='hmr-book'?document.getElementById('home-mag-reader'):root;
        return{scopeHeight:scope.getBoundingClientRect().height,font:parseFloat(getComputedStyle(copy).fontSize),
          copyFits:copy.scrollHeight<=copy.clientHeight+1,imageFits:i.top>=f.top&&i.bottom<=f.bottom+1&&i.right<=f.right+1,
          fit:getComputedStyle(image).objectFit,horizontal:document.documentElement.scrollWidth>innerWidth,
          reconstructed:s.pages.filter(p=>p.id==='btc-fit'&&p.kind==='text').map(p=>p.body).join(''),
          images:[...new Set(s.pages.flatMap(p=>p.image?[p.image]:[]))],
          updates:s.pages.some(p=>p.id==='fit-update'),count:s.pages.length,
          controls:[...p.querySelectorAll('.mag-fit-paging button')].map(b=>b.getBoundingClientRect().height)};
      });
      assert.ok(state.scopeHeight<=size.height-48,JSON.stringify({surface,...size,...state,reconstructed:'omitted'}));
      assert.ok(state.font>=16);assert.equal(state.copyFits,true);assert.equal(state.imageFits,true);assert.equal(state.fit,'contain');
      assert.equal(state.horizontal,false);assert.equal(state.reconstructed,body,'every original character survives pagination');
      assert.equal(state.images.length,3);assert.equal(state.updates,true);assert.ok(state.count>2);
      assert.ok(state.controls.every(h=>h>=44));
      if((size.width===390&&size.height===844)||size.width===1440){
        await page.locator(book+' .mag-fit-image').evaluate(image=>image.decode());
        await page.locator(surface==='home'?'#home-mag-reader':book).screenshot({path:`.qa-reports/magazine-screen-fit/${surface}-${size.width}.png`});
      }
    }
    const first=await page.locator(book+' .mag-fit-counter').innerText();
    await page.locator(book+' .mag-fit-next').click();
    assert.notEqual(await page.locator(book+' .mag-fit-counter').innerText(),first);
    await page.locator(book+' .mag-fit-prev').click();
    assert.equal(await page.locator(book+' .mag-fit-counter').innerText(),first);
    await page.locator(book+' .mag-fit-next').focus();
    await page.keyboard.press('ArrowRight');
    assert.notEqual(await page.locator(book+' .mag-fit-counter').innerText(),first);
    assert.equal(await page.locator(nav+' [data-section="btc"]').getAttribute('aria-pressed'),'true','keyboard reading stays in the selected section');
  }
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({passed:true,screenFit:true,imageAndTextTogether:true,completeText:true,allImages:true,updates:true,navigation:true,responsive:true}));
}finally{await browser.close();}
