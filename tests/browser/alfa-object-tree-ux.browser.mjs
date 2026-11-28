// UX Polish 5 regressions: readable object tree, separated properties, chart-first right panel.
// node tests/browser/alfa-object-tree-ux.browser.mjs --playwright=<path> --url=http://127.0.0.1:8832
import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { seedBareWatchlist } from './alfa-bare-watchlist-fixture.mjs';
const arg = key => process.argv.find(s => s.startsWith(`--${key}=`))?.split('=').slice(1).join('=');
const { chromium, devices } = await import(pathToFileURL(path.resolve(arg('playwright') || 'node_modules/playwright/index.mjs')));
const browser = await chromium.launch({ executablePath: arg('chrome') || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const origin = arg('url') || 'http://127.0.0.1:4181';
const shotDir = path.resolve(arg('shots') || '.qa-reports/shots');
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' });
const page = await context.newPage();
const errors = [], results = [];
let baselineSeed;
await seedBareWatchlist(page);
page.on('pageerror', error => errors.push(error.message));

const ready = target => target.waitForFunction(() => window.__alfaDebug?.ready === true &&
  window.__alfaDebug.drawings?.ready === true && window.__alfaDebug.history.length > 0 &&
  document.querySelector('#chart-loading')?.hidden === true, null, { timeout: 45000 });
const state = (fn, value) => page.evaluate(fn, value);
const doc = () => state(() => structuredClone(window.__alfaDebug.drawings.history.doc));
const ids = async () => (await doc()).drawings.map(d => d.id);
const drawing = async id => (await doc()).drawings.find(d => d.id === id);
const selected = () => state(() => ({ primary: window.__alfaDebug.drawings.primary,
  selection: [...window.__alfaDebug.drawings.selection] }));
const test = async (name, fn) => { await fn(); results.push(name); console.log('PASS', name); };
const plot = () => state(() => { const d = window.__alfaDebug.drawings, r = d.host.getBoundingClientRect(); return { x: r.x, y: r.y, ...d.dimensions() }; });
const ensureTree = async () => {
  if (await page.locator('#drawing-manager').isHidden()) await page.click('#drawing-manage');
  await page.waitForFunction(() => document.querySelector('#drawing-manager')?.hidden === false, null, { timeout: 5000 });
};
const openAdvanced = async () => {
  if (!(await page.locator('#drawing-advanced').evaluate(n => n.open))) await page.locator('#drawing-advanced summary').click();
};
const closeTree = async () => {
  if (await page.locator('#drawing-manager').isVisible()) await page.click('#drawing-close');
  await page.waitForFunction(() => document.querySelector('#drawing-manager')?.hidden === true, null, { timeout: 5000 });
};
const row = id => page.locator(`#drawing-objects [data-object-id="${id}"]`);
const rowAction = (id, action) => row(id).locator(`[data-object-action="${action}"]`).first();
const reset = async () => {
  await closeTree();
  await state(value => { const d = window.__alfaDebug.drawings; d.history.commit(structuredClone(value)); d.selection.clear(); d.primary = null; d.refresh(); }, baselineSeed);
  await ensureTree();
  await page.fill('#drawing-search', '');
};
const makeDrawing = async (type, pointIndex) => {
  await closeTree();
  const before = (await ids()).length;
  await page.click('#drawing-tools [data-group=lines]');
  await page.click(`.tool-flyout [data-tool="${type}"]`);
  const p = await plot();
  await page.mouse.click(p.x + p.width * (.25 + pointIndex * .16), p.y + p.height * (.32 + pointIndex * .12));
  await page.waitForFunction(n => window.__alfaDebug.drawings.history.doc.drawings.length === n,
    before + 1, { timeout: 5000 });
  return (await ids()).at(-1);
};
const seedDocument = async (pageRef, count = 6) => {
  await pageRef.evaluate(n => {
    const d = window.__alfaDebug.drawings;
    const bars = d.getBars?.() || [];
    const bar = bars[Math.max(0, bars.length - 12)] || { time: 1763600000, close: 100 };
    const base = { id: 'base', type: 'horizontal', points: [{ time: bar.time, price: Number(bar.close) }],
      color: '#8ea7ff', width: 2, lineStyle: 'solid', fillColor: '#8ea7ff', fillOpacity: 0.14,
      cornerRadius: 0, dynamicColors: false, profitColor: '#26c89c', lossColor: '#ef6677',
      showLabels: true, hidden: false, locked: false };
    const drawings = Array.from({ length: n }, (_, i) => ({ ...structuredClone(base), id: `ux5-${i + 1}`,
      name: `Nesne ${i + 1}`, type: i % 4 === 3 ? 'fibonacci' : 'horizontal',
      hidden: i === n - 2, locked: i === n - 1,
      group: i < 2 ? 'Destek bandı' : undefined,
      points: i % 4 === 3 ? [structuredClone(base.points[0]), { ...structuredClone(base.points[0]), time: base.points[0].time + 3600 }] : structuredClone(base.points),
      levels: i % 4 === 3 ? [0, 0.382, 0.618, 1] : undefined,
      reversed: i % 4 === 3 ? false : undefined,
      showPrices: i % 4 === 3 ? true : undefined }));
    d.history.commit({ ...d.history.doc, drawings });
    d.selection.clear(); d.primary = null; d.refresh();
  }, count);
  await pageRef.waitForFunction(n => window.__alfaDebug.drawings.history.doc.drawings.length === n, count, { timeout: 5000 });
};

try {
  await page.goto(`${origin}/alfa-charts.html?debug=1&symbol=BTCUSDT&interval=15m`, { waitUntil: 'domcontentloaded' });
  await ready(page);
  await state(() => { const d = window.__alfaDebug.drawings; d.history.commit({ ...d.history.doc, drawings: [] }); d.selection.clear(); d.primary = null; d.refresh(); });
  const created = await makeDrawing('horizontal', 0);
  await state(() => { const d = window.__alfaDebug.drawings; const base = d.history.doc.drawings[0];
    const names = ['Destek A', 'Destek B', 'Direnç C', 'Fibonacci D', 'Gizli E', 'Kilitli F'];
    d.history.commit({ ...d.history.doc, drawings: names.map((name, i) => ({ ...structuredClone(base), id: `ux5-${i + 1}`, name,
      type: i === 3 ? 'fibonacci' : 'horizontal',
      points: i === 3 ? [structuredClone(base.points[0]), { ...structuredClone(base.points[0]), time: base.points[0].time + 3600 }] : structuredClone(base.points),
      levels: i === 3 ? [0, 0.382, 0.618, 1] : undefined, reversed: i === 3 ? false : undefined, showPrices: i === 3 ? true : undefined,
      hidden: i === 4, locked: i === 5, group: i < 2 ? 'Destek bandı' : undefined })) });
    d.selection.clear(); d.primary = null; d.refresh(); });
  await ensureTree();
  baselineSeed = await doc();

  await test('real drawing creation appears in a readable typed object-tree row', async () => {
    assert.ok(created, 'real chart drawing must be created before seeding');
    assert.equal((await ids()).length, 6);
    assert.equal(await page.locator('#drawing-tree-count').textContent(), '6');
    const first = row('ux5-1');
    assert.equal(await first.getAttribute('data-object-type'), 'horizontal');
    assert.equal(await first.locator('[data-object-type-badge]').count(), 1);
    assert.match(await first.locator('[data-object-type-badge]').textContent(), /Yatay/i);
    assert.equal(await first.locator('button[data-object-action]').count(), 4);
    assert.ok((await first.boundingBox()).height >= 36);
    const labels = await page.locator('.object-tree-tools button').evaluateAll(nodes => nodes.map(n => n.getAttribute('data-tree-action')));
    assert.deepEqual(labels, ['select-all', 'group', 'ungroup', 'front', 'back', 'remove']);
  });

  await test('tree selection highlights the chart drawing and keeps the toolbar reachable', async () => {
    await reset();
    await rowAction('ux5-1', 'select').click();
    assert.equal((await selected()).primary, 'ux5-1');
    assert.equal(await row('ux5-1').getAttribute('aria-selected'), 'true');
    const highlighted = await page.locator(`.drawing-overlay g[data-id="ux5-1"]`).getAttribute('class');
    assert.match(highlighted || '', /selected/);
    assert.equal(await page.locator('#drawing-selection').isVisible(), true);
  });

  await test('row hide, lock, duplicate and delete keep visible state badges', async () => {
    await reset();
    await rowAction('ux5-1', 'hide').click();
    assert.equal((await drawing('ux5-1')).hidden, true);
    assert.match(await row('ux5-1').getAttribute('data-object-state') || '', /hidden/);
    assert.match(await row('ux5-1').locator('[data-object-state-badge]').textContent(), /Gizli/);
    await rowAction('ux5-1', 'hide').click();
    await rowAction('ux5-1', 'lock').click();
    assert.match(await row('ux5-1').getAttribute('data-object-state') || '', /locked/);
    assert.equal(await rowAction('ux5-1', 'remove').isDisabled(), true);
    await rowAction('ux5-1', 'lock').click();
    await rowAction('ux5-1', 'select').click();
    await page.click('#drawing-copy');
    assert.equal((await ids()).length, 7);
    await rowAction('ux5-1', 'remove').click();
    assert.equal((await ids()).length, 6);
    await page.keyboard.press('Control+z');
    assert.equal((await ids()).length, 7);
  });

  await test('multi-select bulk actions and layer order remain understandable', async () => {
    await reset();
    await page.click('#tree-select-all');
    assert.equal((await selected()).selection.length, 6);
    assert.match(await page.locator('#tree-selection-status').textContent(), /6 seçili/);
    assert.match(await page.locator('#tree-selection-status').getAttribute('data-tree-bulk-summary'), /Grupla|öne|sil/i);
    await state(() => window.__alfaDebug.drawings.selection.delete('ux5-6'));
    await rowAction('ux5-2', 'select').click();
    await page.locator('[data-tree-action=front]').click();
    assert.equal((await ids()).at(-1), 'ux5-2');
    await page.keyboard.press('Control+z');
    assert.equal((await ids()).at(-1), 'ux5-6');
  });

  await test('properties are a separate panel with collapsed advanced and type-specific fields', async () => {
    await reset();
    const panel = page.locator('#drawing-properties');
    assert.equal(await panel.isVisible(), true);
    assert.ok(Number(await panel.evaluate(n => getComputedStyle(n).borderTopWidth.replace('px', ''))) >= 1);
    assert.equal(await page.locator('#drawing-advanced').count(), 1);
    assert.equal(await page.locator('#drawing-advanced').evaluate(n => n.open), false);
    assert.match(await page.locator('#drawing-property-type').textContent(), /—|Nesne seç/);
    await rowAction('ux5-4', 'select').click();
    assert.match(await page.locator('#drawing-property-type').textContent(), /Fibonacci/i);
    assert.equal(await page.locator('#drawing-fib-fields').isVisible(), true);
    assert.equal(await page.locator('#drawing-position-fields').isVisible(), false);
    await openAdvanced();
    assert.equal(await page.locator('#drawing-advanced').evaluate(n => n.open), true);
    assert.equal(await page.locator('#drawing-corner-radius').isVisible(), true);
  });

  await test('switching object selection preserves unsaved style settings for each object', async () => {
    await reset();
    await rowAction('ux5-1', 'select').click();
    await page.locator('#drawing-color').fill('#ff0000');
    await rowAction('ux5-2', 'select').click();
    assert.notEqual(await page.locator('#drawing-color').inputValue(), '#ff0000');
    await rowAction('ux5-1', 'select').click();
    assert.equal(await page.locator('#drawing-color').inputValue(), '#ff0000');
    await page.locator('#drawing-settings > button[type=submit]').click();
    assert.equal((await drawing('ux5-1')).color, '#ff0000');
  });

  await test('style changes apply one undoable commit and survive reload', async () => {
    await reset();
    await rowAction('ux5-2', 'select').click();
    await openAdvanced();
    await page.locator('#drawing-corner-radius').fill('12');
    await page.locator('#drawing-settings > button[type=submit]').click();
    assert.equal((await drawing('ux5-2')).cornerRadius, 12);
    await page.keyboard.press('Control+z');
    assert.notEqual((await drawing('ux5-2')).cornerRadius, 12);
    await page.keyboard.press('Control+Shift+z');
    assert.equal((await drawing('ux5-2')).cornerRadius, 12);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await ready(page);
    await ensureTree();
    assert.equal((await drawing('ux5-2')).cornerRadius, 12);
  });

  await test('long lists scroll inside the tree while properties stay in the panel', async () => {
    await reset();
    await seedDocument(page, 18);
    await ensureTree();
    const metrics = await page.evaluate(() => {
      const list = document.querySelector('#drawing-objects'), manager = document.querySelector('#drawing-manager');
      return { scrollable: list.scrollHeight > list.clientHeight + 1,
        overflowY: getComputedStyle(list).overflowY, contain: getComputedStyle(list).overscrollBehaviorY,
        managerBottom: Math.round(manager.getBoundingClientRect().bottom) };
    });
    assert.equal(metrics.scrollable, true);
    assert.equal(metrics.overflowY, 'auto');
    assert.equal(metrics.contain, 'contain');
    await page.locator('#drawing-objects').evaluate(node => { node.scrollTop = node.scrollHeight; });
    await rowAction('ux5-1', 'select').click();
    const propertyTop = await page.locator('#drawing-properties').evaluate(n => Math.round(n.getBoundingClientRect().top));
    assert.ok(propertyTop < metrics.managerBottom, `properties must stay in panel: ${propertyTop} >= ${metrics.managerBottom}`);
  });

  await test('right panel modes open/close objects without widening the chart', async () => {
    await reset();
    await closeTree();
    const before = await page.locator('#chart').boundingBox();
    await page.click('#right-mode-objects');
    await page.waitForFunction(() => document.querySelector('#drawing-manager')?.hidden === false, null, { timeout: 5000 });
    const during = await page.locator('#chart').boundingBox();
    assert.equal(Math.round(during.width), Math.round(before.width));
    const hidden = await page.evaluate(() => ({
      watch: getComputedStyle(document.querySelector('#right-watchlist')).display,
      script: getComputedStyle(document.querySelector('#right-script')).display
    }));
    assert.equal(hidden.watch, 'none');
    assert.equal(hidden.script, 'none');
    await page.click('#drawing-close');
    await page.waitForFunction(() => document.querySelector('#drawing-manager')?.hidden === true, null, { timeout: 5000 });
    assert.equal(await page.locator('#right-panel').getAttribute('data-mode'), 'watch');
    assert.notEqual(await page.evaluate(() => getComputedStyle(document.querySelector('#right-watchlist')).display), 'none');
  });

  const phoneContext = await browser.newContext({ ...devices['iPhone 13'], viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
  const phone = await phoneContext.newPage();
  phone.on('pageerror', error => errors.push(`phone: ${error.message}`));
  await phone.goto(`${origin}/alfa-charts.html?debug=1&symbol=BTCUSDT&interval=15m`, { waitUntil: 'domcontentloaded' });
  await ready(phone);
  await seedDocument(phone, 6);
  await phone.click('#mobile-menu-open');
  await phone.waitForFunction(() => document.body.classList.contains('menu-open'), null, { timeout: 5000 });
  await phone.click('#menu-drawings');
  await phone.waitForFunction(() => document.querySelector('#drawing-manager')?.hidden === false, null, { timeout: 5000 });

  await test('phone tree has thumb-sized targets, typed rows and no overflow', async () => {
    const metrics = await phone.evaluate(() => {
      const buttons = [...document.querySelectorAll('#drawing-objects [data-object-id] button, .object-tree-tools button')];
      const sizes = buttons.map(b => { const r = b.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height) }; });
      const m = document.querySelector('#drawing-manager').getBoundingClientRect();
      return { minW: Math.min(...sizes.map(s => s.w)), minH: Math.min(...sizes.map(s => s.h)),
        typed: document.querySelectorAll('#drawing-objects [data-object-type]').length,
        advancedOpen: document.querySelector('#drawing-advanced')?.open === true,
        overflow: Math.max(0, document.documentElement.scrollWidth - innerWidth),
        top: Math.round(m.top), bottom: Math.round(m.bottom), viewportH: innerHeight };
    });
    assert.ok(metrics.minW >= 44 && metrics.minH >= 44, `phone targets ${metrics.minW}x${metrics.minH}`);
    assert.equal(metrics.typed, 6);
    assert.equal(metrics.advancedOpen, false);
    assert.equal(metrics.overflow, 0);
    assert.ok(metrics.top >= 0 && metrics.bottom <= metrics.viewportH);
    await phone.screenshot({ path: path.join(shotDir, 'ux-polish5-phone.png') });
  });
  await phoneContext.close();

  const landscapeContext = await browser.newContext({ ...devices['iPhone 13'], viewport: { width: 844, height: 390 },
    deviceScaleFactor: 2, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
  const landscape = await landscapeContext.newPage();
  landscape.on('pageerror', error => errors.push(`landscape: ${error.message}`));
  await landscape.goto(`${origin}/alfa-charts.html?debug=1&symbol=BTCUSDT&interval=15m`, { waitUntil: 'domcontentloaded' });
  await ready(landscape);
  await seedDocument(landscape, 6);
  await landscape.click('#mobile-menu-open');
  await landscape.waitForFunction(() => document.body.classList.contains('menu-open'), null, { timeout: 5000 });
  await landscape.click('#menu-drawings');
  await landscape.waitForFunction(() => document.querySelector('#drawing-manager')?.hidden === false, null, { timeout: 5000 });

  await test('landscape tree stays wide, reachable and free of horizontal overflow', async () => {
    const metrics = await landscape.evaluate(() => {
      const r = document.querySelector('#drawing-manager').getBoundingClientRect();
      const buttons = [...document.querySelectorAll('.object-tree-tools button')];
      return { w: Math.round(r.width), h: Math.round(r.height), overflow: Math.max(0, document.documentElement.scrollWidth - innerWidth),
        minTarget: Math.min(...buttons.map(b => Math.round(b.getBoundingClientRect().height))) };
    });
    assert.ok(metrics.w > 700 && metrics.h > 180, JSON.stringify(metrics));
    assert.equal(metrics.overflow, 0);
    assert.ok(metrics.minTarget >= 44);
    await landscape.screenshot({ path: path.join(shotDir, 'ux-polish5-landscape.png') });
  });

  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ result: 'PASS', passed: results.length, tests: results, pageErrors: errors }, null, 2));
} catch (error) {
  console.error('FAIL', error.stack, '\nCompleted:', results, '\nPage errors:', errors);
  process.exitCode = 1;
} finally { await browser.close(); }
