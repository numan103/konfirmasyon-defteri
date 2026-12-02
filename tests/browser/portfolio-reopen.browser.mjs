// Synthetic local portfolio API only. No credentials, accounts or production writes.
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
const arg = key => process.argv.find(s => s.startsWith(`--${key}=`))?.slice(key.length+3);
const { chromium } = await import(pathToFileURL(arg('playwright')));
const browser = await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
const page = await browser.newPage({serviceWorkers:'block'});
let data={v:2,positions:[{id:'p-test',symbol:'FIXTURE',type:'custom',side:'LONG',qty:1,cost:300,price:350,date:'2026-11-01'}],
  sells:[{id:'sale-test',posId:'closed-test',symbol:'ETH',type:'kripto',qty:0.1,cost:1700,price:1900,profit:-20}],
  ideas:[],history:[{d:'2026-11-01',v:1000}],cash:680,startBalance:1000};
let revision='2026-11-16T01:00:00Z';
const calls=[],errors=[];
page.on('pageerror',e=>errors.push(e.message));
page.on('dialog',d=>d.accept());
await page.route('**/api/**',async route=>{
  const req=route.request(),url=new URL(req.url());
  if(url.searchParams.get('kind')!=='portfolio') return route.fulfill({json:{ok:true,data:null}});
  if(req.method()==='POST') {
    const body=req.postDataJSON(); calls.push(body);
    if(body.action==='reopen_position') {
      assert.equal(body.saleId,'sale-test'); assert.equal(body.data,undefined);
      data={...data,positions:[...data.positions,{id:'closed-test',symbol:'ETH',type:'kripto',side:'SHORT',qty:0.1,cost:1700,price:1900}],sells:[],cash:530};
    } else data=body.data;
    revision=new Date(Date.parse(revision)+1000).toISOString();
    return route.fulfill({json:{ok:true,revision,backedUp:true,versionId:4,cash:data.cash}});
  }
  return route.fulfill({json:{data,revision}});
});
try {
  await page.goto((arg('url')||'http://127.0.0.1:4199')+'/?page=home');
  await page.waitForFunction(()=>typeof ap2ReopenSale==='function'&&typeof AUTH!=='undefined'&&AUTH.client);
  await page.evaluate(({data,revision})=>{
    siteIsAdmin=()=>true;ap2IsMember=()=>true;refUnlocked=()=>true;ap2LoadPrices=()=>{};
    siteFetch=(url,init)=>fetch(url,init);ap2TgNotify=()=>{};
    ap2Data=data;ap2Ideas=[];ap2Revision=revision;ap2CloudReady=true;ap2CloudData=data;
    ap2SyncBlocked=false;ap2Dirty=false;ap2LocalPreview=false;
    hideLanding();currentPage='portfoy';document.body.dataset.page='portfoy';
    document.getElementById('page-home').classList.add('hidden');
    document.getElementById('page-portfoy').classList.remove('hidden');renderAlfaPortfoy2();
  },{data,revision});
  await page.locator('[data-ap2edit="p-test"]').click();
  await page.locator('#ap2-f-stop-region').fill('1840–1846');
  await page.locator('#ap2-f-save').click();
  await page.waitForFunction(()=>ap2PendingWrites===0&&!ap2Dirty);
  assert.equal(calls.at(-1).data.positions[0].stopRegion,'1840–1846');
  assert.match(await page.locator('[data-ap2id="p-test"]').innerText(),/Stop bölgesi: 1840–1846/);
  assert.equal(data.sells.length,1,'editing stop cannot create a sale');
  for(const width of [390,768,1440]) {
    await page.setViewportSize({width,height:1000});
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    assert.ok((await page.locator('[data-ap2reopen]').boundingBox()).height>=44);
    if (width===390) assert.ok(await page.locator('#ap2-f-stop-region').evaluate(el=>parseFloat(getComputedStyle(el).fontSize)>=16),'phone stop input must not trigger focus zoom');
  }
  await page.locator('[data-ap2reopen="sale-test"]').click();
  await page.waitForFunction(()=>ap2Data.sells.length===0&&ap2CloudReady&&!ap2Restoring);
  assert.equal(await page.locator('[data-ap2id="closed-test"]').count(),1);
  assert.equal(await page.locator('[data-ap2reopen]').count(),0);
  assert.equal(await page.evaluate(()=>ap2Data.positions.find(p=>p.id==='closed-test').side),'SHORT');
  // Read-only viewers never receive an actionable reversal button.
  await page.evaluate(()=>{siteIsAdmin=()=>false;ap2ReadOnlyLoaded=true;ap2ReadOnly=true;renderAlfaPortfoy2();});
  assert.equal(await page.locator('[data-ap2reopen]:visible').count(),0);
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({passed:true,stopIsInformational:true,reopenServerSelected:true,responsive:true,mockedAPI:true}));
} finally { await browser.close(); }
