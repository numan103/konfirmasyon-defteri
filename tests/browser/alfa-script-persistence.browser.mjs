// Regression: a saved sandbox study must survive timeframe changes and reloads,
// and ctx.all must let it draw one stable level instead of a daily staircase.
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
const arg = key => process.argv.find(s => s.startsWith(`--${key}=`))?.slice(key.length + 3);
const { chromium } = await import(pathToFileURL(arg('playwright')));

const code = `study({ name: 'Sabit seviye', overlay: true });
function onBar(ctx) {
  const all = ctx.all;
  const i = ctx.close.length - 1;
  ctx.plot('Sabit', all.high[all.close.length - 1] + 1, { color: '#787B86' });
  ctx.plot('MA', ta.sma(all.close, 20)[i], { color: '#787B86' });
}`;
const STEP = 900;
const END = Math.floor(Date.parse('2026-12-16T12:00:00Z') / 1000);
const COUNT = 1200;
const candles = Array.from({ length: COUNT }, (_, i) => {
  const time = END - (COUNT - 1 - i) * STEP;
  const base = 100 + Math.sin(i / 40) * 8 + i / 200;
  return [time * 1000, base.toFixed(2), (base + 1.5).toFixed(2), (base - 1.5).toFixed(2), (base + 0.3).toFixed(2), String(10 + i % 7), time * 1000 + STEP * 1000 - 1, '0'];
});

const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 950 } });
const errors = [];
page.on('pageerror', error => errors.push(error.message));
await page.addInitScript(() => {
  window.WebSocket = class {
    constructor() { this.readyState = 0; queueMicrotask(() => { this.readyState = 1; this.onopen?.({}); }); }
    close() { this.readyState = 3; this.onclose?.({}); }
    send() {}
  };
});
await page.route('**/api/v3/klines?**', async route => {
  const url = new URL(route.request().url());
  const start = url.searchParams.has('startTime') ? Number(url.searchParams.get('startTime')) : NaN;
  const end = url.searchParams.has('endTime') ? Number(url.searchParams.get('endTime')) : NaN;
  let rows = candles;
  if (Number.isFinite(start)) rows = rows.filter(row => row[0] >= start);
  if (Number.isFinite(end)) rows = rows.filter(row => row[0] <= end);
  if (!Number.isFinite(start)) rows = rows.slice(-1000);
  await route.fulfill({ contentType: 'application/json', body: JSON.stringify(rows) });
});
await page.route('**/api/**', async route => {
  if (route.request().url().includes('/api/v3/klines')) return route.continue();
  await route.fulfill({ contentType: 'application/json', body: JSON.stringify({ ok: true, quotes: {} }) });
});
try {
  const origin = arg('url') || 'http://127.0.0.1:8787';
  await page.goto(origin + '/alfa-charts.html?debug=1', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__alfaDebug?.history.length >= 500 && window.__alfaDebug.drawings.ready, null, { timeout: 30000 });

  await page.click('#right-mode-script');
  await page.fill('#script-code', code);
  await page.click('#script-run');
  await page.waitForFunction(() => window.__alfaDebug?.scripts?.lastResult?.ok === true, null, { timeout: 15000 });
  const result = await page.evaluate(() => window.__alfaDebug.scripts.lastResult);
  assert.deepEqual(result.plots.map(plot => plot.name), ['Sabit', 'MA']);
  const flat = result.plots[0].values.filter(v => Number.isFinite(v));
  assert.ok(flat.length >= 500);
  assert.equal(new Set(flat).size, 1, 'ctx.all must produce one stable level, not a staircase');
  const ma = result.plots[1].values.filter(v => Number.isFinite(v));
  assert.ok(new Set(ma).size > 50, 'MA must keep the real series shape');
  assert.equal(await page.evaluate(() => window.__alfaDebug.customScriptSeries), 2);

  // Timeframe reload clears the series; the saved code must repaint it.
  const runs = await page.evaluate(() => window.__alfaDebug.scripts.runs);
  await page.evaluate(() => document.querySelector('#timeframes [data-interval="4h"]')?.click());
  await page.waitForFunction(() => document.getElementById('right-data-timeframe').textContent.trim() === '4h', null, { timeout: 15000 });
  await page.waitForFunction(expected => window.__alfaDebug.scripts.runs > expected &&
    window.__alfaDebug.customScriptSeries === 2 && window.__alfaDebug.scripts.lastResult?.ok === true, runs, { timeout: 15000 });

  // A plain reload must not require clicking Run again.
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__alfaDebug?.scripts?.lastResult?.ok === true &&
    window.__alfaDebug.customScriptSeries === 2, null, { timeout: 20000 });
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ passed: true, stableLevel: true, timeframePersisted: true, reloadPersisted: true }));
} finally {
  await browser.close();
}
