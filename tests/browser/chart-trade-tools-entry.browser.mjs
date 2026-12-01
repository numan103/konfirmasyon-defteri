// Visible chart entries, synthetic market traffic, no real member or orders.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
const arg = key => process.argv.find(s => s.startsWith(`--${key}=`))?.slice(key.length + 3);
const origin = arg('url') || 'http://127.0.0.1:4199';
const { chromium } = await import(pathToFileURL(arg('playwright') ||
  'C:/Users/Pc/AppData/Local/Temp/opencode/alfa-chart-browser-tests/node_modules/playwright/index.mjs'));
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const rows = Array.from({ length: 1000 }, (_, i) => {
  const time = Math.floor(Date.now() / 3600000) * 3600000 - (1000 - i) * 3600000;
  return [time, '60000', '61000', '59000', '60000', '100', time + 3599999, '0'];
});
fs.mkdirSync('.qa-reports/chart-trade-tools-entry', { recursive: true });
try {
  for (const [width, height] of [[390, 844], [768, 1024], [1024, 900], [1440, 1000], [844, 390]]) {
    const phone = width <= 600 || height <= 500;
    const context = await browser.newContext({ viewport: { width, height }, serviceWorkers: 'block', hasTouch: phone, isMobile: phone });
    const page = await context.newPage(), errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.addInitScript(() => {
      localStorage.setItem('alfa-watchlist:tv-migrated:v1:guest', '1');
      localStorage.setItem('alfa-watchlist-migrated:v1:guest', '1');
      localStorage.setItem('alfa-watchlist:v1:guest', JSON.stringify({
        version: 2, name: 'QA', symbols: ['BTCUSDT', 'ETHUSDT'],
      }));
      window.WebSocket = class {
        constructor() { this.readyState = 0; queueMicrotask(() => { this.readyState = 1; this.onopen?.({}); }); }
        close() { this.readyState = 3; } send() {}
      };
    });
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.pathname.endsWith('/klines')) return route.fulfill({ json: rows });
      if (url.origin !== origin && route.request().resourceType() === 'script') {
        return route.fulfill({ contentType: 'text/javascript', body: '' });
      }
      if (url.pathname.startsWith('/api/') || url.origin !== origin) {
        return route.fulfill({ json: { ok: true, quotes: {}, symbols: [], records: [], tier: 'free', admin: false } });
      }
      return route.continue();
    });
    await page.goto(origin + '/alfa-charts.html?debug=1');
    await page.waitForFunction(() => window.__alfaDebug?.history.length > 0);
    const entry = phone ? page.locator('#chart-trade-tools-entry') :
      page.locator('#trade-tools-shortcuts [data-trade-tool="calculator"]');
    assert.equal(await entry.isVisible(), true, `${width}: tools must be visible without guessing a menu`);
    const hit = await entry.evaluate(el => {
      const r = el.getBoundingClientRect();
      return { width: r.width, height: r.height, visible: r.left >= 0 && r.right <= innerWidth &&
        r.top >= 0 && r.bottom <= innerHeight,
        hit: el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)) };
    });
    assert.ok(hit.visible && hit.hit, `${width}: tool entry is in the viewport and clickable`);
    if (phone) assert.ok(hit.width >= 44 && hit.height >= 44);
    await page.screenshot({ path: `.qa-reports/chart-trade-tools-entry/entry-${width}x${height}.png` });
    await entry.click();
    const dialog = page.locator('#chart-trade-tools');
    await dialog.waitFor();
    assert.equal(await dialog.getByRole('button', { name: 'Checklist', exact: true }).count(), 1);
    assert.equal(await dialog.getByRole('button', { name: 'Hesaplayıcı', exact: true }).count(), 1);
    assert.equal(await page.locator('#chart-risk-calculator').isVisible(), true);
    await dialog.getByRole('button', { name: 'Checklist', exact: true }).click();
    assert.equal(await page.locator('#chart-checklist iframe').isVisible(), true);
    assert.match(await page.locator('#chart-checklist iframe').getAttribute('src'), /chartSymbol=BTCUSDT/);
    await dialog.locator('header button').click();
    if (!phone) {
      const checklist = page.locator('#trade-tools-shortcuts [data-trade-tool="checklist"]');
      assert.equal(await checklist.isVisible(), true);
      await checklist.click();
      assert.equal(await page.locator('#chart-checklist iframe').isVisible(), true);
      await dialog.locator('header button').click();
    }
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    assert.deepEqual(errors, []);
    await context.close();
  }
  console.log(JSON.stringify({ passed: true, visibleEntries: true, clickable: true, checklist: true, calculator: true, phoneLandscape: true, syntheticOnly: true }));
} finally { await browser.close(); }
