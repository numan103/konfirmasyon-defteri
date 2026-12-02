// Captures watchlist/symbol-search screenshots and layout measurements for UX Polish 3.
// node scripts/alfa-watchlist-ux-evidence.mjs --url=http://127.0.0.1:8832 --out=.qa-reports/ux-polish3/before --playwright=<path>
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const arg = key => process.argv.find(s => s.startsWith(`--${key}=`))?.split('=').slice(1).join('=');
const origin = arg('url');
assert.ok(origin && /^https?:\/\//.test(origin), '--url=http(s)://<origin> is required');
const out = path.resolve(arg('out') || '.qa-reports/ux-polish3/evidence');
fs.mkdirSync(out, { recursive: true });
const { chromium, devices } = await import(pathToFileURL(path.resolve(arg('playwright') || 'node_modules/playwright/index.mjs')));
const browser = await chromium.launch({
  executablePath: arg('chrome') || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true
});
const ready = page => page.waitForFunction(() => window.__alfaDebug?.ready === true &&
  window.__alfaDebug.drawings?.ready === true && document.querySelector('#chart-loading')?.hidden === true,
  null, { timeout: 45000 });
const seed = () => {
  if (!/^https?:$/.test(location.protocol)) return;
  if (sessionStorage.getItem('__uxPolish3Seeded')) return;
  sessionStorage.setItem('__uxPolish3Seeded', '1');
  localStorage.setItem('alfa-watchlist:tv-migrated:v1:guest', '1');
  localStorage.setItem('alfa-watchlist:v1:guest', JSON.stringify({
    version: 2, name: 'İzleme listesi', symbols: ['BTCUSDT', 'ETHUSDT'], activeListId: 'main',
    lists: [
      { id: 'main', name: 'Spot ana', symbols: ['BTCUSDT', 'ETHUSDT'], color: '#7da4ff', collapsed: false },
      { id: 'fx', name: 'FX Masası', symbols: ['OANDA:XAGUSD', 'FX:EURUSD'], color: '#d5b16a', collapsed: false }
    ],
    settings: { sort: 'none', direction: 'asc', groupBy: 'none', compact: false,
      showFlags: true, showQuotes: true, collapsedGroups: {} },
    flags: { ETHUSDT: { starred: true, color: '', note: '' } }
  }));
};
const seeded = async options => {
  const context = await browser.newContext({ ...options, serviceWorkers: 'block' });
  await context.addInitScript(seed);
  return context;
};
const openPhoneSheet = async page => {
  await page.click('#mobile-menu-open');
  await page.waitForFunction(() => document.body.classList.contains('menu-open'), null, { timeout: 5000 });
  await page.click('#menu-watchlist');
  await page.waitForFunction(() => document.querySelector('.workspace')?.classList.contains('no-list') === false &&
    document.querySelectorAll('#watch-rows [data-symbol]').length > 0, null, { timeout: 8000 });
  await page.waitForTimeout(250);
};
const measure = page => page.evaluate(() => {
  const rect = selector => {
    const node = document.querySelector(selector), r = node?.getBoundingClientRect();
    if (!r) return null;
    return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height),
      top: Math.round(r.top), bottom: Math.round(r.bottom) };
  };
  const visible = selector => {
    const node = document.querySelector(selector);
    return !!node && getComputedStyle(node).display !== 'none' && !node.hidden;
  };
  const row = document.querySelector('#watch-rows .watch-item');
  const sheet = rect('#watchlist'), strip = rect('#mobile-market-strip');
  const dialog = rect('.symbol-dialog .dialog-content');
  return {
    chart: rect('#chart'), watchlist: rect('#watchlist'), watchTitle: rect('#watchlist-title'),
    watchList: rect('#watch-list'), watchFilter: rect('#watch-filter'), watchMore: rect('#watch-more'),
    dialog, sheet, strip,
    stripOverlap: sheet && strip ? Math.max(0, sheet.bottom - strip.top) : 0,
    rowButtons: row ? [...row.querySelectorAll('button')].map(b => b.className) : [],
    quickChips: [...document.querySelectorAll('.symbol-quick [data-quick-symbol]')].map(n => n.dataset.quickSymbol),
    resultColumns: (() => {
      const first = document.querySelector('#symbol-results .symbol-result');
      return first ? ['symbol', 'venue', 'market'].map(k => [k, first.querySelector(`[data-result-${k}]`)?.textContent.trim() || '']) : [];
    })(),
    groupedFilters: visible('.symbol-filter-groups'),
    overflowVisible: visible('#watch-overflow'),
    font: {
      title: document.getElementById('watchlist-title') ? parseFloat(getComputedStyle(document.getElementById('watchlist-title')).fontSize) : 0,
      list: document.getElementById('watch-list') ? parseFloat(getComputedStyle(document.getElementById('watch-list')).fontSize) : 0,
      symbol: document.querySelector('#watch-rows .watch-row strong') ? parseFloat(getComputedStyle(document.querySelector('#watch-rows .watch-row strong')).fontSize) : 0
    }
  };
});

const measurements = {};
const desktopContext = await seeded({ viewport: { width: 1440, height: 900 } });
const desktop = await desktopContext.newPage();
await desktop.goto(`${origin}/alfa-charts.html?debug=1&symbol=BTCUSDT&interval=15m`, { waitUntil: 'domcontentloaded' });
await ready(desktop);
await desktop.waitForFunction(() => document.querySelectorAll('#watch-rows [data-symbol]').length > 0);
measurements.desktopWatchlist = await measure(desktop);
await desktop.screenshot({ path: path.join(out, 'watchlist-desktop.png') });
await desktop.click('#watch-add');
await desktop.waitForSelector('#symbol-query', { state: 'visible' });
await desktop.waitForFunction(() => document.querySelectorAll('#symbol-results .symbol-result').length > 0, null, { timeout: 10000 });
measurements.desktopSearch = await measure(desktop);
await desktop.screenshot({ path: path.join(out, 'symbol-search-desktop.png') });
await desktopContext.close();

const phoneContext = await seeded({ ...devices['iPhone 13'], viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const phone = await phoneContext.newPage();
await phone.goto(`${origin}/alfa-charts.html?debug=1&symbol=BTCUSDT&interval=15m`, { waitUntil: 'domcontentloaded' });
await ready(phone);
await openPhoneSheet(phone);
measurements.phoneWatchlist = await measure(phone);
await phone.screenshot({ path: path.join(out, 'watchlist-phone.png') });
await phoneContext.close();

const landscapeContext = await seeded({ ...devices['iPhone 13'], viewport: { width: 844, height: 390 },
  deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const landscape = await landscapeContext.newPage();
await landscape.goto(`${origin}/alfa-charts.html?debug=1&symbol=BTCUSDT&interval=15m`, { waitUntil: 'domcontentloaded' });
await ready(landscape);
await openPhoneSheet(landscape);
measurements.landscapeWatchlist = await measure(landscape);
await landscape.screenshot({ path: path.join(out, 'watchlist-landscape.png') });
await landscapeContext.close();

fs.writeFileSync(path.join(out, 'measurements.json'), JSON.stringify(measurements, null, 2));
console.log(JSON.stringify({ result: 'PASS', out, measurements }, null, 2));
await browser.close();
