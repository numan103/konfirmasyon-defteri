// Sentetik üye oturumu. Gerçek servis/Telegram/admin mutasyonu yok.
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const arg = key => process.argv.find(s => s.startsWith(`--${key}=`))?.slice(key.length + 3);
const { chromium } = await import(pathToFileURL(path.resolve(arg('playwright'))));
const root = path.resolve('.');
const html = await fs.readFile(path.join(root, 'index.html'), 'utf8');
const themeSrc = html.slice(html.indexOf('const DAILY_NOTE_THEME_KEY'), html.indexOf('function chDailyCard(item)'));
const themeCss = html.slice(html.indexOf('  .daily-theme-picker {'), html.indexOf('  .edu-daily-panel {'));
assert.ok(themeSrc.includes('DAILY_NOTE_THEMES'), 'daily theme source not found');
assert.ok(themeCss.includes('.ch-note-view.daily-theme-oled'), 'daily theme css not found');
const mpMatch = html.match(/<div id="mp-app">[\s\S]*?<div id="mp-toast" class="at-toast"><\/div>\s*<\/div>/);
assert.ok(mpMatch, 'my portfolio clone markup not found');
const mpMarkup = mpMatch[0];

const pageHtml = user => `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<link rel="stylesheet" href="/assets/my-portfolio.css">
<link rel="stylesheet" href="/assets/content-workspace.css?v=1">
<style>:root{--bg:#0c0d1b;--bg-2:#121426;--card:#161832;--border:#262a4e;--text:#edefff;--text-2:#b8bcd9;--text-3:#7d82a6;--pc:#7b78f5;--pc-soft:#262952;--green:#34d399;--red:#f87171;--amber:#fbbf24;--acc-soft:#262952;--acc-2:#a78bfa}
body{background:var(--bg);color:var(--text);font:14px sans-serif;margin:12px}*{box-sizing:border-box}.hidden{display:none!important}.btn{padding:6px 10px;cursor:pointer}
.ch-note-view{background:var(--card);color:var(--text);border:1px solid var(--border);padding:16px;border-radius:12px}
.ap2-sum-sm,.ap2-card,.ap2-donut-panel,.ap2-chart-panel,.ap2-ideas{background:var(--card);border:1px solid var(--border);border-radius:12px;padding:10px;margin-bottom:8px}
.ap2-grid{display:grid;gap:8px}.ap2-sum-row{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}.ap2-layout{display:grid;grid-template-columns:1fr 260px;gap:10px}
@media(max-width:860px){.ap2-layout,.ap2-sum-row{grid-template-columns:1fr}}
input,select,button{max-width:100%}.ap2-hd-actions,.mp-portfolio-bar{display:flex;flex-wrap:wrap;gap:6px}
.at-toast{position:fixed;bottom:12px;left:12px;background:var(--card);border:1px solid var(--pc);padding:8px 12px;border-radius:8px;opacity:0;pointer-events:none}.at-toast.open{opacity:1}
${themeCss}</style>
<script>var AUTH={user:{id:${JSON.stringify(user)}}};function showGate(){window.gateOpened=true}</script>
<script>${themeSrc}</script>
<script>window.setupTheme=function(){var host=document.getElementById('themeHost');host.replaceChildren(chDailyThemePicker());var note=document.createElement('div');note.className='ch-note-view';note.textContent='Not metni burada.';chDailyThemeApply(note);host.appendChild(note);};</script>
</head><body>
<div class="wrap">
<div id="themeHost"></div>
<div class="ap2-tabs" role="tablist"><button type="button" id="ap2-tab-alpha" class="on" aria-controls="ap2-panel-alpha" aria-selected="true">Alfa Portföy</button><button type="button" id="ap2-tab-mine" aria-controls="ap2-panel-mine" aria-selected="false">Portföyüm</button></div>
<div id="ap2-panel-alpha" role="tabpanel"><p>Alfa portföyü burada.</p></div>
<div id="ap2-panel-mine" class="hidden" role="tabpanel">${mpMarkup}</div>
</div>
<script>
window.__priceFetchCount = 0;
window.fetch = function (url) {
  window.__priceFetchCount++;
  if (String(url).indexOf('api.binance.com') >= 0) {
    return Promise.resolve({ ok: true, json: function () { return Promise.resolve([{ symbol: 'BTCUSDT', lastPrice: '63000' }]); } });
  }
  return Promise.reject(new Error('beklenmeyen fiyat kaynagi: ' + url));
};
</script>
<script type="module" src="/assets/my-portfolio.mjs"></script>
</body></html>`;
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://local');
  if (url.pathname === '/') {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    return res.end(pageHtml(url.searchParams.get('user') || 'student-a'));
  }
  if (!/^\/assets\/[\w.-]+$/.test(url.pathname)) { res.statusCode = 404; return res.end(); }
  try {
    const data = await fs.readFile(path.join(root, url.pathname));
    res.setHeader('Content-Type', url.pathname.endsWith('.css') ? 'text/css' : 'text/javascript');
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
  await page.waitForFunction(() => !!window.AlfaMyPortfolio);
  await page.evaluate(() => window.setupTheme());
  assert.equal(await page.locator('.daily-theme-picker button').count(), 5);
  assert.equal(await page.locator('.ch-note-view').getAttribute('class'), 'ch-note-view daily-theme-sepia');
  const bodyBefore = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  await page.locator('.daily-theme-picker button[aria-label="OLED / Zifiri Karanlık"]').click();
  assert.match(await page.locator('.ch-note-view').getAttribute('class'), /daily-theme-oled/);
  await page.waitForFunction(() => getComputedStyle(document.querySelector('.ch-note-view')).backgroundColor === 'rgb(0, 0, 0)');
  assert.equal(await page.evaluate(() => getComputedStyle(document.body).backgroundColor), bodyBefore);
  assert.equal(await page.evaluate(() => localStorage.getItem('alfa_daily_note_theme')), 'oled');

   // Owner retired this feature: test preservation instead of creating new positions.
   const archived = JSON.stringify({ active: 'old', items: { old: { name: 'Fixture archive', positions: [{ symbol: 'BTC', qty: .5 }] } } });
   await page.evaluate(value => localStorage.setItem('alfa_my_portfolios_student-a', value), archived);
   assert.equal(await page.locator('#ap2-tab-mine').isVisible(), false);
   await page.evaluate(() => window.AlfaMyPortfolio.activate('mine'));
   assert.equal(await page.locator('#ap2-panel-mine').isVisible(), false);
   assert.equal(await page.locator('#ap2-panel-alpha').isVisible(), true);
   await page.evaluate(() => { window.AlfaMyPortfolio.refresh(); window.AlfaMyPortfolio.refreshPrices(true); });
   assert.equal(await page.evaluate(() => window.__priceFetchCount), 0, 'retired module makes no price requests');
   await page.reload();
   await page.waitForFunction(() => !!window.AlfaMyPortfolio);
   await page.evaluate(() => window.setupTheme());
   assert.match(await page.locator('.ch-note-view').getAttribute('class'), /daily-theme-oled/);
   assert.equal(await page.evaluate(() => localStorage.getItem('alfa_my_portfolios_student-a')), archived);
   await page.goto(origin + '/?user=student-b');
   await page.waitForFunction(() => !!window.AlfaMyPortfolio);
   assert.equal(await page.locator('#ap2-panel-mine').isVisible(), false);
   assert.equal(await page.evaluate(() => localStorage.getItem('alfa_my_portfolios_student-b')), null);
   assert.equal(await page.evaluate(() => localStorage.getItem('alfa_my_portfolios_student-a')), archived, 'old account data remains untouched');

  await page.setViewportSize({ width: 360, height: 780 });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ passed: true, syntheticOnly: true, accountIsolation: true, themeScoped: true, noServerWrites: true, mobileOverflow: 0 }));
} finally { await browser.close(); server.close(); }
