// Captures object-tree / properties / right-panel screenshots and measurements for UX Polish 5.
// node scripts/alfa-object-tree-ux-evidence.mjs --url=http://127.0.0.1:8832 --out=.qa-reports/ux-polish5/before --playwright=<path>
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const arg = key => process.argv.find(s => s.startsWith(`--${key}=`))?.split('=').slice(1).join('=');
const origin = arg('url');
assert.ok(origin && /^https?:\/\//.test(origin), '--url=http(s)://<origin> is required');
const out = path.resolve(arg('out') || '.qa-reports/ux-polish5/evidence');
fs.mkdirSync(out, { recursive: true });
const { chromium, devices } = await import(pathToFileURL(path.resolve(arg('playwright') || 'node_modules/playwright/index.mjs')));
const browser = await chromium.launch({
  executablePath: arg('chrome') || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true
});

const ready = page => page.waitForFunction(() => window.__alfaDebug?.ready === true &&
  window.__alfaDebug.drawings?.ready === true && window.__alfaDebug.history.length > 0 &&
  document.querySelector('#chart-loading')?.hidden === true, null, { timeout: 45000 });

const plot = page => page.evaluate(() => {
  const d = window.__alfaDebug.drawings, r = d.host.getBoundingClientRect();
  return { x: r.x, y: r.y, ...d.dimensions() };
});

const seed = async page => {
  await ready(page);
  await page.evaluate(() => {
    const d = window.__alfaDebug.drawings;
    const bars = d.getBars?.() || [];
    const bar = bars[Math.max(0, bars.length - 12)] || { time: 1763600000, close: 100 };
    const base = {
      id: 'ux5-base', type: 'horizontal', points: [{ time: bar.time, price: Number(bar.close) }],
      color: '#8ea7ff', width: 2, lineStyle: 'solid', fillColor: '#8ea7ff', fillOpacity: 0.14,
      cornerRadius: 0, dynamicColors: false, profitColor: '#26c89c', lossColor: '#ef6677',
      showLabels: true, hidden: false, locked: false
    };
    const names = ['Destek · ana', 'Destek · ikincil', 'Direnç · üst', 'Fibonacci alanı', 'Gizli rehber', 'Kilitli seviye'];
    const drawings = names.map((name, i) => {
      const item = { ...structuredClone(base), id: `ux5-object-${i + 1}`, name,
        hidden: i === 4, locked: i === 5,
        group: i < 2 ? 'Destek bandı' : undefined };
      if (i === 3) {
        item.type = 'fibonacci';
        item.points = [structuredClone(base.points[0]), { ...structuredClone(base.points[0]), time: base.points[0].time + 3600 }];
        item.levels = [0, 0.382, 0.618, 1];
        item.reversed = false;
        item.showPrices = true;
      }
      return item;
    });
    d.history.commit({ ...d.history.doc, drawings });
    d.selection.clear();
    d.primary = null;
    d.refresh();
  });
  await page.waitForFunction(() => window.__alfaDebug.drawings.history.doc.drawings.length === 6, null, { timeout: 5000 });
};

const openDesktop = async page => {
  await page.click('#drawing-manage');
  await page.waitForFunction(() => document.querySelector('#drawing-manager')?.hidden === false, null, { timeout: 5000 });
};

const openPhone = async page => {
  await page.click('#mobile-menu-open');
  await page.waitForFunction(() => document.body.classList.contains('menu-open'), null, { timeout: 5000 });
  await page.click('#menu-drawings');
  await page.waitForFunction(() => document.querySelector('#drawing-manager')?.hidden === false, null, { timeout: 5000 });
};

const measure = page => page.evaluate(() => {
  const rect = selector => {
    const node = document.querySelector(selector), r = node?.getBoundingClientRect();
    if (!r) return null;
    return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height),
      top: Math.round(r.top), bottom: Math.round(r.bottom), right: Math.round(r.right) };
  };
  const list = document.querySelector('#drawing-objects');
  const rows = [...document.querySelectorAll('#drawing-objects [data-object-id]')];
  const targets = [...document.querySelectorAll('#drawing-objects [data-object-id] button, .object-tree-tools button')]
    .filter(node => node.checkVisibility?.({ checkVisibilityCSS: true, checkOpacity: true }) !== false)
    .map(node => { const r = node.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height) }; });
  const labels = [...document.querySelectorAll('#drawing-objects [data-object-id]')].map(row => ({
    text: (row.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim(),
    h: Math.round(row.getBoundingClientRect().height)
  }));
  return {
    viewport: { w: window.innerWidth, h: window.innerHeight },
    workspace: rect('.workspace'),
    chart: rect('#chart'),
    watchlist: rect('#watchlist'),
    manager: rect('#drawing-manager'),
    tree: rect('#drawing-objects'),
    properties: rect('#drawing-properties'),
    chartVisibleBehindPanel: (() => {
      const c = document.querySelector('#chart')?.getBoundingClientRect(), m = document.querySelector('#drawing-manager')?.getBoundingClientRect();
      if (!c || !m || getComputedStyle(document.querySelector('#drawing-manager')).display === 'none') return null;
      return Math.round(Math.max(0, Math.min(c.right, m.left) - c.left));
    })(),
    listScroll: list ? { client: list.clientHeight, scroll: list.scrollHeight, scrollable: list.scrollHeight > list.clientHeight + 1 } : null,
    rows: labels,
    rowCount: rows.length,
    targetMin: targets.length ? { w: Math.min(...targets.map(t => t.w)), h: Math.min(...targets.map(t => t.h)) } : null,
    typeBadges: document.querySelectorAll('[data-object-type]').length,
    stateBadges: document.querySelectorAll('[data-object-state]').length,
    bulkLabels: [...document.querySelectorAll('.object-tree-tools button')].map(b => b.getAttribute('aria-label') || b.title),
    propertiesOpen: document.querySelector('#drawing-properties')?.hidden === false &&
      !!document.querySelector('#drawing-properties')?.getClientRects().length,
    advancedOpen: document.querySelector('#drawing-advanced')?.open === true,
    horizontalOverflow: Math.max(0, document.documentElement.scrollWidth - window.innerWidth)
  };
});

const measurements = {};
const desktopContext = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' });
const desktop = await desktopContext.newPage();
await desktop.goto(`${origin}/alfa-charts.html?debug=1&symbol=BTCUSDT&interval=15m`, { waitUntil: 'domcontentloaded' });
await seed(desktop);
await openDesktop(desktop);
measurements.desktop = await measure(desktop);
await desktop.screenshot({ path: path.join(out, 'object-tree-desktop.png') });
await desktop.locator('#drawing-objects [data-object-id="ux5-object-3"] [data-object-action=select]').click();
measurements.desktopProperties = await measure(desktop);
await desktop.screenshot({ path: path.join(out, 'properties-desktop.png') });
await desktopContext.close();

const phoneContext = await browser.newContext({ ...devices['iPhone 13'], viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
const phone = await phoneContext.newPage();
await phone.goto(`${origin}/alfa-charts.html?debug=1&symbol=BTCUSDT&interval=15m`, { waitUntil: 'domcontentloaded' });
await seed(phone);
await openPhone(phone);
measurements.phone = await measure(phone);
await phone.screenshot({ path: path.join(out, 'object-tree-phone.png') });
await phoneContext.close();

const landscapeContext = await browser.newContext({ ...devices['iPhone 13'], viewport: { width: 844, height: 390 },
  deviceScaleFactor: 2, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
const landscape = await landscapeContext.newPage();
await landscape.goto(`${origin}/alfa-charts.html?debug=1&symbol=BTCUSDT&interval=15m`, { waitUntil: 'domcontentloaded' });
await seed(landscape);
await openPhone(landscape);
measurements.landscape = await measure(landscape);
await landscape.screenshot({ path: path.join(out, 'object-tree-landscape.png') });
await landscapeContext.close();

fs.writeFileSync(path.join(out, 'measurements.json'), JSON.stringify(measurements, null, 2));
console.log(JSON.stringify({ result: 'PASS', out, measurements }, null, 2));
await browser.close();
