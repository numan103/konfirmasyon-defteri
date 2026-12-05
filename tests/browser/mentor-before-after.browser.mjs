// Isolated synthetic new-member fixture. No production calls, no Telegram access.
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const arg = key => process.argv.find(s => s.startsWith(`--${key}=`))?.slice(key.length + 3);
const { chromium } = await import(pathToFileURL(path.resolve(arg('playwright'))));
const root = path.resolve('.');
const remoteAssets = arg('assets-url');
const pageHtml = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<link rel="stylesheet" href="/assets/mentor-before-after.css">
<script>
var AUTH = { user: { id: 'new-member' } };
window.imageCalls = [];
window.currentImageRequests = 0; window.maxImageRequests = 0;
window.siteFetch = async url => {
  window.imageCalls.push(url);
  if(window.imageMode==='stall')return new Promise(()=>{});
  window.currentImageRequests++;window.maxImageRequests=Math.max(window.maxImageRequests,window.currentImageRequests);
  await new Promise(resolve=>setTimeout(resolve,20));window.currentImageRequests--;
  if(window.imageMode==='unauthorized')return new Response('{}',{status:401,headers:{'Content-Type':'application/json'}});
  if(window.imageMode==='broken')return new Response('not an image',{status:200,headers:{'Content-Type':'image/png'}});
  const canvas=document.createElement('canvas');canvas.width=canvas.height=4;
  canvas.getContext('2d').fillRect(0,0,4,4);
  return new Response(await new Promise(resolve=>canvas.toBlob(resolve,'image/png')), { status: 200, headers: { 'Content-Type': 'image/png' } });
};
</script></head><body style="background:#0d0f18;color:#eee;margin:12px">
<div id="host"></div><div id="evaluation"></div>
<script type="module">
import { renderMentorBeforeAfter } from '/assets/mentor-before-after.mjs';
import { renderMentorEvaluation } from '/assets/mentor-curve.mjs';
window.renderBeforeAfter = renderMentorBeforeAfter;
window.renderEvaluation = renderMentorEvaluation;
</script>
</body></html>`;
const server = http.createServer(async (req, res) => {
  const pathname = new URL(req.url, 'http://local').pathname;
  if (pathname === '/') { res.setHeader('Content-Type', 'text/html; charset=utf-8'); return res.end(pageHtml); }
  if (!/^\/assets\/[\w.-]+$/.test(pathname)) { res.statusCode = 404; return res.end(); }
  try {
    const remote = remoteAssets ? await fetch(new URL(req.url,remoteAssets)) : null;
    if(remote && !remote.ok){res.statusCode=remote.status;return res.end();}
    const data = remote ? Buffer.from(await remote.arrayBuffer()) : await fs.readFile(path.join(root, pathname));
    res.setHeader('Content-Type', pathname.endsWith('.css') ? 'text/css' : 'text/javascript');
    res.end(data);
  } catch { res.statusCode = 404; res.end(); }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const origin = 'http://127.0.0.1:' + server.address().port;
const browser = await chromium.launch({ executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1120, height: 900 } });
  const errors = []; page.on('pageerror', error => errors.push(error.message));
  await page.goto(origin);
  await page.waitForFunction(() => typeof window.renderBeforeAfter === 'function');
  const id = 'mentortrade_' + 'a'.repeat(64);
  await page.evaluate(recordId => window.renderBeforeAfter(document.getElementById('host'), [
    { id: recordId, coin: 'BTC', r: 2.3, date: 1795019005, imageCount: 2 },
    { id: 'mentortrade_' + 'b'.repeat(64), coin: 'ETH', r: -1, date: 1795105405, imageCount: 1, needsReview: true },
  ]), id);
  await page.waitForFunction(() => document.querySelectorAll('#host .mentor-ba-card').length === 2 &&
    document.querySelectorAll('#host .mentor-ba img').length === 3);
  const text = await page.locator('#host').innerText();
  assert.match(text, /ALFA TOOL · ÖNCE \/ SONRA/);
  assert.match(text, /ÖNCE · İlk grafik/);
  assert.match(text, /SONRA · Sonuç/);
  assert.match(text, /Önce grafiği eşleşmedi · yalnızca sonuç görseli · teyit bekliyor/);
  assert.match(text, /\+2,3R/);
  assert.ok(!text.includes('Telegram'));
  assert.equal(await page.locator('#host a').count(), 0);
  const calls = await page.evaluate(() => window.imageCalls);
  assert.equal(calls.length, 3);
  assert.match(calls[0], /\/api\/ai\?mentorTrades=1&image=mentortrade_b{64}&index=0/);
  assert.match(calls[1], /\/api\/ai\?mentorTrades=1&image=mentortrade_a{64}&index=1/);
  assert.match(calls[2], /\/api\/ai\?mentorTrades=1&image=mentortrade_a{64}&index=0/);
  assert.ok(calls.every(url => !url.includes('t.me')));
  assert.ok(await page.evaluate(()=>maxImageRequests<=2),'before/after must not burst more than two authenticated image requests');
  for(const mode of ['unauthorized','broken']){
    await page.evaluate(({mode,id})=>{
      window.imageMode=mode;
      window.renderBeforeAfter(document.getElementById('host'),[{id,coin:'BTC',r:-1,date:1795019005,imageCount:1}]);
    },{mode,id});
    await page.waitForSelector('#host .mentor-ba-retry');
    const message=await page.locator('#host .mentor-ba-missing').innerText();
    assert.match(message,mode==='unauthorized'?/401|Oturum/:/geçerli bir görsel/);
    await page.evaluate(()=>{window.imageMode='ok';});
    await page.locator('#host .mentor-ba-retry').click();
    await page.waitForSelector('#host .mentor-ba img');
    await page.locator('#host .mentor-ba img').evaluate(image=>image.decode());
  }
  await page.evaluate(()=>{
    window.renderBeforeAfter(document.getElementById('host'),Array.from({length:10},(_,i)=>({
      id:'mentortrade_'+(i+1).toString(16).padStart(64,'0'),coin:'FIXTURE'+i,r:-1,
      date:1795019005+i*86400,imageCount:1
    })).reverse());
  });
  assert.equal(await page.locator('#host .mentor-ba-card').count(),8);
  assert.equal(await page.locator('#host .mentor-ba-top b').first().innerText(),'FIXTURE9','latest stop must not be dropped by reversing a newest-first API response');
  await page.clock.install();
  await page.evaluate(recordId=>{
    window.imageMode='stall';
    window.renderBeforeAfter(document.getElementById('host'),[{id:recordId,coin:'BTC',r:-1,date:1795019005,imageCount:1}]);
  },id);
  await page.clock.runFor(16000);
  await page.waitForSelector('#host .mentor-ba-retry');
  assert.match(await page.locator('#host .mentor-ba-missing').innerText(),/zaman aşımına/);
  await page.evaluate(()=>{window.imageMode='ok';});
  await page.locator('#host .mentor-ba-retry').click();
  await page.clock.runFor(50);
  await page.waitForSelector('#host .mentor-ba img');
  // Two distinct trades on the same day must not multiply the previous total.
  const cases = [
    { values: [1, -1], daily: '0R', cumulative: 'kümülatif 0R' },
    { values: [1, 1], daily: '+2R', cumulative: 'kümülatif +2R' },
    { values: [1, 1, -1], daily: '+1R', cumulative: 'kümülatif +1R' },
    { values: [1.001, 1, -1], daily: '+1R', cumulative: 'kümülatif +1R' },
    { values: [2.3, -1], daily: '+1,3R', cumulative: 'kümülatif +1,3R' },
  ];
  for (const sample of cases) {
    await page.evaluate(values => window.renderEvaluation(document.getElementById('evaluation'),
      values.map((r, i) => ({ id: 'trade-' + i, coin: 'BTC', r,
        date: Date.parse('2026-11-30T12:00:00+03:00') / 1000 + i }))), sample.values);
    assert.equal(await page.locator('#evaluation .mentor-eval-totals > strong').innerText(), sample.daily);
    assert.equal(await page.locator('#evaluation .mentor-eval-totals > small').innerText(), sample.cumulative);
    assert.doesNotMatch(await page.locator('#evaluation').innerText(), /999R|1[.,]001R/);
  }
  await page.evaluate(() => window.renderEvaluation(document.getElementById('evaluation'), [
    { coin: 'BTC', r: 1, date: Date.parse('2026-12-04T12:00:00+03:00') / 1000 }
  ], { summary: { netR: 4, count: 2, wins: 2, losses: 0, flat: 0, from: '2026-11-01', to: '2026-12-04',
    series: [{ day: '2026-11-01', cumulativeR: 3 }, { day: '2026-12-04', cumulativeR: 4 }] } }));
  assert.equal(await page.locator('#evaluation > .mentor-curve-headline strong').innerText(), '+4R', 'archived R must remain in the cumulative headline');
  assert.equal(await page.locator('#evaluation .mentor-eval-totals > small').innerText(), 'kümülatif +4R');
  await page.setViewportSize({ width: 360, height: 780 });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ passed: true, syntheticOnly: true, deployedAssets:!!remoteAssets,beforeAfter:true,decodedImages:true,errorRetry:true,requestLimit:2,timeout:true,noTelegramLink:true,mobileOverflow:0 }));
} finally { await browser.close(); server.close(); }
