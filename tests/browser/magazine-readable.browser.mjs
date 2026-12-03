// Anonymous magazine reading contract. No real login, writes or content.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {pathToFileURL} from 'node:url';
const arg=k=>process.argv.find(s=>s.startsWith(`--${k}=`))?.slice(k.length+3);
const origin=arg('url')||'http://127.0.0.1:8793';
const {chromium}=await import(pathToFileURL(arg('playwright')||'C:/Users/Pc/AppData/Local/Temp/opencode/alfa-chart-browser-tests/node_modules/playwright/index.mjs'));
const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
const page=await browser.newPage({viewport:{width:1440,height:1000},serviceWorkers:'block'});
const errors=[];page.on('pageerror',e=>errors.push(e.message));
const content={issueNo:49,authors:[],entries:[
  {id:'read-btc',section:'btc',sourceKind:'manual',title:'Bitcoin: haftanın senaryosu',publishedAt:new Date().toISOString(),
    body:('Ana senaryo ve risk bölgeleri büyük yazıyla, satırları kırpılmadan okunmalı.\n\n').repeat(15),
    images:['/fixture/chart-one.svg','/fixture/chart-two.svg']},
],homeSections:{btc:{updates:[{id:'u1',title:'Yeni seviye',body:'Senaryo güncellemesi de aynı büyüklükte okunmalı.',publishedAt:new Date().toISOString(),images:['/fixture/chart-update.svg']}]}}};
await page.route('**/*',r=>{
  const u=new URL(r.request().url());
  if(u.pathname.startsWith('/fixture/'))return r.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="1400" height="800"><rect width="1400" height="800" fill="#192c46"/><path d="M0 700 L300 500 L500 600 L900 200 L1400 80" fill="none" stroke="#26a69a" stroke-width="20"/><text x="70" y="100" font-size="60" fill="white">BTC · Grafik</text></svg>'});
  if(u.pathname.startsWith('/api/')){
    return r.fulfill({json:u.searchParams.get('kind')==='news'?{ok:true,data:content}:{ok:true,data:null}});
  }
  return r.continue();
});
fs.mkdirSync('.qa-reports/magazine-readable',{recursive:true});
try{
  await page.goto(origin+'/?page=home');
  await page.waitForFunction(()=>typeof hmrGoTo==='function'&&homeMagData?.entries?.length);
  await page.evaluate(()=>{hideLanding();showPage('home');});
  assert.equal(await page.locator('#hmr-sections button').count(),6,'home must expose named sections instead of tiny page dots only');
  assert.equal(await page.locator('#hmr-stage .mag-page:visible').count(),1,'only the selected section is in layout');
  assert.match(await page.locator('#hmr-stage .mag-page:visible').innerText(),/Bitcoin: haftanın senaryosu/,'home opens actual available content, not a cover');
  await page.locator('#hmr-collapse').click();
  assert.equal(await page.locator('#hmr-book').isVisible(),false,'collapse must still work with the new grid reader');
  await page.locator('#hmr-collapse').click();
  assert.equal(await page.locator('#hmr-book').isVisible(),true);
  assert.equal(await page.evaluate(()=>{
    const before=hmrIndex, viewport=document.getElementById('hmr-viewport');
    viewport.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,clientX:280,clientY:100}));
    viewport.dispatchEvent(new PointerEvent('pointerup',{bubbles:true,clientX:210,clientY:450}));
    return hmrIndex===before;
  }),true,'vertical reading gestures cannot accidentally turn the section');
  for(const surface of ['home','news']){
    if(surface==='news'){
      await page.evaluate(()=>showPage('news'));
      await page.locator('#news-weekly-list .nw-open').first().click();
      assert.match(await page.locator('#mag-stage .mag-page:visible').innerText(),/Bitcoin: haftanın senaryosu/,'weekly Read action must open the article section, not an unrelated page index');
    }
    const book=surface==='home'?'#hmr-book':'#mag-book';
    const nav=surface==='home'?'#hmr-sections':'#mag-sections';
    await page.locator(nav+' [data-section="btc"]').click();
    assert.equal(await page.locator(nav+' [aria-pressed="true"]').count(),1);
    await page.waitForFunction(book=>!!document.querySelector(book+' .mag-page:not([hidden])')?._magFitState,book);
    for(const image of await page.locator(book+' .mag-fit-image:visible').all()){
      await image.scrollIntoViewIfNeeded();await image.evaluate(img=>img.decode());
    }
    for(const width of [390,768,1024,1440]){
      await page.setViewportSize({width,height:1000});
      await page.waitForFunction(({book,width})=>document.querySelector(book+' .mag-page:not([hidden])')?._magFitState?.width===width,{book,width});
      const state=await page.locator(book).evaluate(root=>{
        const current=root.querySelector('.mag-page:not([hidden])');
        const inner=current.querySelector('.mag-inner'),body=current.querySelector('.mag-fit-copy');
        const images=[...current.querySelectorAll('.mag-fit-image:not([hidden])')];
        return{
          font:parseFloat(getComputedStyle(body).fontSize),
          line:parseFloat(getComputedStyle(body).lineHeight),
          widths:images.map(img=>img.getBoundingClientRect().width),
          fit:images.map(img=>getComputedStyle(img).objectFit),
          innerOverflow:getComputedStyle(inner).overflowY,
          innerHeight:inner.clientHeight,innerScroll:inner.scrollHeight,
          pageHeight:current.getBoundingClientRect().height,
          pageWidth:current.getBoundingClientRect().width,
          ancestors:(()=>{const a=[];let e=root;while(e){a.push([e.id||e.className,e.clientWidth,getComputedStyle(e).display]);e=e.parentElement;}return a;})(),
          horizontal:document.documentElement.scrollWidth>innerWidth,
          buttons:[...root.querySelectorAll('nav button')].map(b=>b.getBoundingClientRect().height),
          allImages:new Set(current._magFitState.pages.flatMap(p=>p.image?[p.image]:[])).size,
          copyFits:body.scrollHeight<=body.clientHeight+1,
          scopeHeight:(root.id==='hmr-book'?document.getElementById('home-mag-reader'):root).getBoundingClientRect().height,
        };
      });
      assert.ok(state.font>=16,JSON.stringify({surface,width,...state}));
      assert.ok(state.line>=state.font*1.4);
      assert.equal(state.allImages,3,'all original and update images remain reachable');
      assert.equal(state.copyFits,true,'each text segment fits its screen');
      assert.ok(state.pageWidth>=width*.6,'reader must occupy the main content width: '+JSON.stringify({surface,width,...state}));
      assert.ok(state.widths.every(w=>w>=100),'each image has its own visible panel');
      assert.ok(state.fit.every(f=>f==='contain'),'charts cannot be cropped');
      assert.equal(state.innerOverflow,'visible','reading follows the document, not a small nested scroll box');
      assert.ok(state.innerHeight>=state.innerScroll-2);
      assert.ok(state.scopeHeight<=1000-48,'reader fits the viewport instead of becoming a long document');
      assert.equal(state.horizontal,false);
      assert.ok(state.buttons.every(h=>h>=44));
      for(const theme of ['light','dark']){
        await page.evaluate(theme=>document.documentElement.dataset.theme=theme,theme);
        if(width===390||width===1440)await page.locator(book).screenshot({path:`.qa-reports/magazine-readable/${surface}-${width}-${theme}.png`});
      }
    }
    await page.locator(nav+' [data-section="macro"]').click();
    assert.equal(await page.locator(book+' .mag-page:visible').count(),1);
    assert.equal(await page.locator(nav+' [data-section="macro"]').getAttribute('aria-pressed'),'true');
  }
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({passed:true,surfaces:['home','news'],widths:[390,768,1024,1440],readableText:true,allImagesReachable:true,screenFit:true,sectionNavigation:true,anonymous:true}));
}finally{await browser.close();}
