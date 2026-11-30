// Anonymous deterministic cold-start regression: blocked WS and slow catalogue.
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
const arg = key => process.argv.find(s => s.startsWith(`--${key}=`))?.slice(key.length + 3);
const origin = arg('url') || 'http://127.0.0.1:8788';
const { chromium } = await import(pathToFileURL(arg('playwright') || 'C:/Users/Pc/AppData/Local/Temp/opencode/alfa-chart-browser-tests/node_modules/playwright/index.mjs'));
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
try {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
  const page = await context.newPage();
  await page.addInitScript(() => {
    window.__socketOpened = false;
    window.WebSocket = class {
      constructor() { this.readyState = 0; window.__openSocket = () => { this.readyState = 1; window.__socketOpened = true; this.onopen?.({}); }; }
      close() { this.readyState = 3; } send() {}
    };
  });
  let historyCalls = 0;
  const rows = Array.from({ length: 1000 }, (_, i) => [1795161600000 + i * 3600000, '100', '102', '99', '101', '10']);
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith('/klines')) { historyCalls++; return route.fulfill({ json: rows }); }
    if (url.pathname.endsWith('/exchangeInfo')) return; // Intentionally pending.
    if (url.pathname.includes('/ticker/24hr')) {
      const symbols = JSON.parse(url.searchParams.get('symbols') || '["BTCUSDT"]');
      return route.fulfill({ json: symbols.map(symbol => ({ symbol, lastPrice: '101', closeTime: Date.now() })) });
    }
    if (url.origin !== origin || url.pathname.startsWith('/api/')) return route.fulfill({ json: { ok: true, quotes: {} } });
    return route.continue();
  });
  await page.goto(origin + '/alfa-charts.html?debug=1', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__alfaDebug?.history.length === 1000 &&
    document.querySelector('#chart-loading')?.hidden, null, { timeout: 5000 });
  assert.equal(await page.evaluate(() => window.__socketOpened), false, 'first paint must not require WS handshake');
  assert.equal(historyCalls, 1);
  assert.equal(await page.evaluate(() => window.__alfaDebug.watchlist.catalogState), 'loading');
  await page.evaluate(() => window.__openSocket());
  await page.waitForFunction(() => window.__alfaDebug.ready);
  assert.equal(historyCalls, 1, 'opening WS must not request the same history twice');
  console.log(JSON.stringify({ result: 'PASS', historyBeforeSocket: true, slowCatalogueNonBlocking: true, historyRequests: historyCalls }));
  await context.close();
} finally { await browser.close(); }
