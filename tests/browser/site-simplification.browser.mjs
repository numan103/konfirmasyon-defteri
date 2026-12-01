// Anonymous, synthetic QA only: all API/market traffic is intercepted.
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import fs from 'node:fs';
const arg = key => process.argv.find(s => s.startsWith(`--${key}=`))?.slice(key.length + 3);
const origin = arg('url') || 'http://127.0.0.1:4199';
const { chromium } = await import(pathToFileURL(arg('playwright') ||
  'C:/Users/Pc/AppData/Local/Temp/opencode/alfa-chart-browser-tests/node_modules/playwright/index.mjs'));
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const context = await browser.newContext({ serviceWorkers: 'block' });
const errors = [];
const rows = Array.from({ length: 1000 }, (_, i) => {
  const t = Math.floor(Date.now() / 3600000) * 3600000 - (1000 - i) * 3600000;
  return [t, '60000', '61000', '59000', '60000', '100', t + 3599999, '0'];
});
await context.addInitScript(() => {
  window.WebSocket = class {
    constructor() { this.readyState = 0; queueMicrotask(() => { this.readyState = 1; this.onopen?.({}); }); }
    close() { this.readyState = 3; } send() {}
  };
  localStorage.setItem('alfa-watchlist-migrated:v1:guest', '1');
  localStorage.setItem('alfa-watchlist:tv-migrated:v1:guest', '1');
  localStorage.setItem('alfa-watchlist:v1:guest', JSON.stringify({
    version: 2, name: 'QA', symbols: ['BTCUSDT', 'ETHUSDT', 'BNBUSDT', 'SOLUSDT'],
  }));
});
await context.route('**/*', route => {
  const url = new URL(route.request().url());
  if (url.pathname.endsWith('/klines')) return route.fulfill({ json: rows });
  if (url.pathname.startsWith('/api/')) {
    if (url.searchParams.has('mentorTrades')) return route.fulfill({ json: {
      ok: true, records: [], summary: { count: 0, netR: 0, wins: 0, losses: 0, flat: 0, series: [] },
    } });
    return route.fulfill({ json: { ok: true, quotes: {}, symbols: [], data: null, rows: [],
      posts: [], entries: [], applications: [], tier: 'free', admin: false } });
  }
  if (url.origin !== origin) return route.fulfill({ json: {} });
  return route.continue();
});
const page = await context.newPage();
page.on('pageerror', error => errors.push(error.message));
fs.mkdirSync('.qa-reports/site-simplification', { recursive: true });
try {
  await page.goto(origin);
  await page.evaluate(() => {
    AUTH.user = { id: 'simplification-member' }; SITE.tier = 'ref'; SITE.admin = false;
    hideLanding(); showLanding = () => {}; siteIsAdmin = () => false;
    showPage('home', true); applyTierUi();
  });
  for (const width of [390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    for (const theme of ['light', 'dark']) {
      await page.evaluate(theme => document.documentElement.setAttribute('data-theme', theme), theme);
      for (const selector of ['.nav-links', '.nav-mobile-body']) {
        const hrefs = await page.locator(selector + ' a').evaluateAll(nodes => nodes.map(n => n.getAttribute('href')));
        for (const name of ['butce', 'defter', 'calc', 'review', 'pano', 'zaman', 'strateji']) {
          assert.ok(!hrefs.includes('?page=' + name), name + ' removed from primary navigation');
        }
        assert.equal(hrefs.filter(href => href?.startsWith('?page=')).at(-1), '?page=influencer');
      }
      await page.evaluate(() => showPage('ek', true));
      for (const name of ['review', 'pano', 'zaman', 'strateji', 'butce']) {
        assert.equal(await page.locator(`#ek-grid a[href="?page=${name}"]`).count(), 1);
      }
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    }
  }
  await page.evaluate(() => showPage('review', true));
  assert.equal(await page.locator('#tab-ek').isVisible(), false,
    'Extras remains available as a legacy directory but is not in the member menu');
  await page.evaluate(() => showPage('zaman', true));
  assert.equal(await page.evaluate(() => document.body.dataset.page), 'erisim', 'moving admin tools does not grant member access');
  await page.setViewportSize({ width: 390, height: 1000 });
  await page.goto(origin + '/alfa-charts.html?debug=1');
  await page.waitForFunction(() => window.__alfaDebug?.history.length > 0 && document.getElementById('trade-tools-shortcuts'));
  assert.equal(await page.locator('dialog').count(), 0, 'unused tools do not add a duplicate dialog to existing chart controls');
  const chartInitial = await page.evaluate(() => ({
    symbol: __alfaDebug.symbol, interval: __alfaDebug.interval, drawings: __alfaDebug.drawings.history.doc,
  }));
  async function open(tool, width, height = 1000) {
    await page.setViewportSize({ width, height });
    if (width <= 600 || (width <= 932 && height <= 500)) {
      await page.locator('#chart-trade-tools-entry').click();
      if (tool === 'checklist') await page.locator('#chart-trade-tools').getByRole('button', { name: 'Checklist', exact: true }).click();
    } else {
      await page.locator(`#trade-tools-shortcuts [data-trade-tool="${tool}"]`).click();
    }
    await page.locator('#chart-trade-tools').waitFor();
  }
  for (const width of [390, 768, 1024, 1440]) {
    await open('calculator', width);
    const dialog = page.locator('#chart-trade-tools');
    await dialog.locator('[name="side"]').selectOption('long');
    for (const [name, value] of Object.entries({ balance: '10000', riskPercent: '1', entry: '60000', stop: '59000' })) {
      await dialog.locator(`[name="${name}"]`).fill(value);
    }
    await dialog.getByRole('button', { name: 'Hesapla', exact: true }).click();
    assert.deepEqual(await dialog.locator('dd').allTextContents(), ['100 USDT', '1.000 USDT', '0,1 BTC', '6.000 USDT']);
    await dialog.locator('[name="stop"]').fill('61000');
    assert.equal(await dialog.locator('dd').count(), 0, 'wrong-side stops clear stale outputs');
    assert.match(await dialog.getByRole('status').innerText(), /Long için stop/);
    await dialog.locator('[name="side"]').selectOption('short');
    assert.equal(await dialog.locator('dd').count(), 4);
    const geometry = await dialog.evaluate(el => ({
      height: el.getBoundingClientRect().height, viewport: innerHeight, overflow: document.documentElement.scrollWidth > innerWidth,
    }));
    assert.ok(geometry.height <= geometry.viewport * .75 + 2, 'phone dialog max 75%');
    assert.equal(geometry.overflow, false);
    if (width === 390) {
      for (const light of [false, true]) {
        await page.evaluate(light => document.body.classList.toggle('mobile-light', light), light);
        const contrast = await dialog.evaluate(el => {
          const luminance = css => {
            const rgb = css.match(/[\d.]+/g).slice(0, 3).map(Number).map(v => {
              const c = v / 255; return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4;
            });
            return rgb[0] * .2126 + rgb[1] * .7152 + rgb[2] * .0722;
          };
          const style = getComputedStyle(el), a = luminance(style.color), b = luminance(style.backgroundColor);
          return (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
        });
        assert.ok(contrast >= 4.5, `calculator ${light ? 'light' : 'dark'} text contrast ${contrast}`);
      }
      await page.evaluate(() => document.body.classList.remove('mobile-light'));
    }
    await page.screenshot({ path: `.qa-reports/site-simplification/calculator-${width}.png` });
    await page.keyboard.press('Escape');
  }
  await open('calculator', 844, 390);
  assert.ok(await page.locator('#chart-trade-tools').evaluate(el => el.getBoundingClientRect().height <= innerHeight * .75 + 2));
  await page.locator('#chart-trade-tools > header').getByRole('button', { name: 'Kapat' }).click();
  assert.deepEqual(await page.evaluate(() => ({
    symbol: __alfaDebug.symbol, interval: __alfaDebug.interval, drawings: __alfaDebug.drawings.history.doc,
  })), chartInitial, 'tools do not alter chart execution/drawings');
  await open('calculator', 1440);
  await page.evaluate(() => {
    const select = document.getElementById('symbol'); select.value = 'ETHUSDT'; select.dispatchEvent(new Event('change'));
  });
  await page.waitForFunction(() => document.querySelector('.chart-trade-tools-symbol').textContent.includes('ETH'));
  assert.equal(await page.locator('#chart-trade-tools [name="entry"]').inputValue(), '');
  assert.equal(await page.locator('#chart-trade-tools [name="stop"]').inputValue(), '');
  assert.equal(await page.locator('#chart-risk-output dd').count(), 0);
  await page.waitForFunction(() => document.getElementById('right-data-symbol').textContent === 'ETHUSDT');
  await page.locator('#chart-trade-tools').getByRole('button', { name: 'Grafikteki fiyatı al' }).click();
  assert.equal(await page.locator('#chart-trade-tools [name="entry"]').inputValue(), '60000');
  await page.keyboard.press('Escape');
  await open('checklist', 1440);
  const frame = await (await page.locator('#chart-checklist iframe').elementHandle()).contentFrame();
  await frame.waitForFunction(() => typeof AUTH !== 'undefined' && typeof SITE !== 'undefined');
  assert.equal(new URL(frame.url()).searchParams.get('chartSymbol'), 'ETHUSDT');
  assert.equal(await frame.evaluate(() => document.documentElement.classList.contains('chart-checklist-embed')), false,
    'embed does not bypass anonymous authentication');
  await frame.evaluate(() => {
    AUTH.user = { id: 'checklist-fixture' }; SITE.tier = 'ref'; SITE.admin = false;
    hideLanding(); showLanding = () => {}; siteIsAdmin = () => false; showPage('defter', true);
  });
  await frame.locator('.chart-checklist-context').waitFor();
  assert.match(await frame.locator('.chart-checklist-context').innerText(), /ETH.*kayıtlı bir checklist bulunamadı/);
  assert.equal(await frame.evaluate(() => !!config.pairs.ETH), false, 'never auto-clone personal criteria');
  await frame.evaluate(() => renderCriteria());
  await frame.locator('#list-veri [role="checkbox"]').first().click();
  const selected = await frame.evaluate(() => [...checked]);
  assert.ok(selected.length > 0);
  await page.locator('#chart-trade-tools > header').getByRole('button', { name: 'Kapat' }).click();
  await open('checklist', 1440);
  assert.deepEqual(await frame.evaluate(() => [...checked]), selected, 'closing/reopening the panel preserves checklist choices');
  await page.locator('#chart-trade-tools > header').getByRole('button', { name: 'Kapat' }).click();
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ passed: true, syntheticOnly: true, navigation: true, calculator: true,
    selectedPair: true, checklistAccessGate: true, widths: [390, 768, 1024, 1440], productionWrites: false }));
} catch (error) {
  await page.screenshot({ path: '.qa-reports/site-simplification/failure.png' });
  console.error(JSON.stringify({ errors, state: await page.evaluate(() => ({
    connection: document.getElementById('connection')?.textContent,
    debug: !!window.__alfaDebug, symbol: window.__alfaDebug?.symbol, tool: !!document.getElementById('trade-tools-shortcuts'),
    body: document.body.className, menu: document.getElementById('mobile-menu-sheet')?.getBoundingClientRect().toJSON(),
    button: document.querySelector('#mobile-menu-sheet [data-trade-tool]')?.getBoundingClientRect().toJSON(),
  })) }));
  throw error;
} finally { await browser.close(); }
