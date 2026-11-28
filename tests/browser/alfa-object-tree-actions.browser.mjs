// Real Chromium assertions for the desktop object-tree entry points.
// node tests/browser/alfa-object-tree-actions.browser.mjs --playwright=<path> --url=http://127.0.0.1:8832
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import { seedBareWatchlist } from './alfa-bare-watchlist-fixture.mjs';
const arg = key => process.argv.find(s => s.startsWith(`--${key}=`))?.split('=').slice(1).join('=');
const { chromium } = await import(pathToFileURL(path.resolve(arg('playwright') || 'node_modules/playwright/index.mjs')));
const browser = await chromium.launch({ executablePath: arg('chrome') || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 950 }, serviceWorkers: 'block' });
const page = await context.newPage(), errors = [], results = [];
await seedBareWatchlist(page);
page.on('pageerror', e => errors.push(e.message));
const origin = arg('url') || 'http://127.0.0.1:4181';
const debug = (fn, value) => page.evaluate(fn, value);
const state = fn => debug(fn);
const doc = () => state(() => structuredClone(window.__alfaDebug.drawings.history.doc));
const count = async () => (await doc()).drawings.length;
const ids = async () => (await doc()).drawings.map(d => d.id);
const test = async (name, fn) => { await fn(); results.push({ name, passed: true }); console.log('PASS', name); };
const ready = () => page.waitForFunction(() => window.__alfaDebug?.ready && window.__alfaDebug.drawings.ready &&
  window.__alfaDebug.history.length >= 900, null, { timeout: 45000 });
const plot = () => state(() => { const d = window.__alfaDebug.drawings, r = d.host.getBoundingClientRect(); return { x: r.x, y: r.y, ...d.dimensions() }; });
const drawing = async id => (await doc()).drawings.find(d => d.id === id);
const rows = () => page.locator('#drawing-objects [data-object-id]');
const row = id => page.locator(`#drawing-objects [data-object-id="${id}"]`);
const action = (id, name) => page.locator(`#drawing-objects [data-object-id="${id}"] [data-object-action="${name}"]`);
const ensureManager = async () => {
  if (await page.locator('#drawing-manager').isHidden()) await page.click('#drawing-manage');
  await page.waitForFunction(() => !document.getElementById('drawing-manager').hidden, null, { timeout: 5000 });
};
const createHorizontal = async fy => {
  const before = await count();
  await page.click('#drawing-tools [data-group=lines]');
  await page.click('.tool-flyout [data-tool=horizontal]');
  const r = await plot();
  await page.mouse.click(r.x + r.width * .3, r.y + r.height * fy);
  await page.waitForFunction(n => window.__alfaDebug.drawings.history.doc.drawings.length === n, before + 1, { timeout: 5000 });
  return (await ids()).at(-1);
};
try {
  await page.goto(origin + '/alfa-charts.html?debug=1');
  await ready();
  await state(() => { const d = window.__alfaDebug.drawings; d.history.commit({ ...d.history.doc, drawings: [] }); d.refresh(); });
  const seeded = [];
  for (const fy of [.3, .48, .66]) seeded.push(await createHorizontal(fy));
  await state(() => {
    const d = window.__alfaDebug.drawings;
    d.history.commit({ ...d.history.doc, drawings: d.history.doc.drawings.map((x, i) => ({ ...x, name: `Ağaç-${i + 1}` })) });
    d.refresh();
  });
  const baseline = await doc();
  const reset = async () => {
    await page.evaluate(value => { const d = window.__alfaDebug.drawings; d.history.commit(structuredClone(value)); d.selection.clear(); d.primary = null; d.refresh(); }, baseline);
    await page.fill('#drawing-search', '');
    await ensureManager();
  };
  await ensureManager();

  await test('object tree seeds three named rows and count/status reflect real state', async () => {
    assert.deepEqual(await ids(), seeded);
    assert.equal(await page.locator('#drawing-tree-count').textContent(), '3');
    assert.equal(await rows().count(), 3);
    const selectedCount = await state(() => window.__alfaDebug.drawings.selection.size);
    const status = await page.locator('#tree-selection-status').textContent();
    if (selectedCount) assert.match(status, new RegExp(`${selectedCount} seçili`));
    else assert.match(status, /Ctrl\+tık/);
  });

  await test('object tree row hide/show updates the model and row state', async () => {
    await reset();
    const id = seeded[0];
    await action(id, 'hide').click();
    assert.equal((await drawing(id)).hidden, true);
    assert.equal(await row(id).getAttribute('class'), 'object-tree-row object-hidden');
    assert.match(await row(id).getAttribute('aria-label'), /gizli/);
    await action(id, 'hide').click();
    assert.equal((await drawing(id)).hidden, false);
    assert.doesNotMatch(await row(id).getAttribute('aria-label'), /gizli/);
  });

  await test('object tree row lock disables row delete and unlock restores it', async () => {
    await reset();
    const id = seeded[1];
    await action(id, 'lock').click();
    assert.equal((await drawing(id)).locked, true);
    assert.match(await row(id).getAttribute('aria-label'), /kilitli/);
    assert.equal(await action(id, 'remove').isDisabled(), true);
    await action(id, 'lock').click();
    assert.equal((await drawing(id)).locked, false);
    assert.equal(await action(id, 'remove').isDisabled(), false);
  });

  await test('object tree row delete, undo and redo restore the exact drawing', async () => {
    await reset();
    const id = seeded[2], before = await drawing(id);
    await action(id, 'remove').click();
    assert.equal(await count(), 2);
    assert.equal(await drawing(id), undefined);
    await page.keyboard.press('Control+z');
    assert.deepEqual(await drawing(id), before);
    await page.keyboard.press('Control+Shift+z');
    assert.equal(await drawing(id), undefined);
    await page.keyboard.press('Control+z');
    assert.deepEqual(await drawing(id), before);
  });

  await test('object tree select-all selects every drawing and reports the count', async () => {
    await reset();
    await page.click('#tree-select-all');
    assert.deepEqual(await state(() => [...window.__alfaDebug.drawings.selection]), seeded);
    assert.match(await page.locator('#tree-selection-status').textContent(), /3 seçili/);
  });

  await test('object tree folder collapse/expand keeps members in the model', async () => {
    await reset();
    await page.locator(`#drawing-objects [data-object-id="${seeded[0]}"] [data-object-action=select]`).click();
    await page.locator(`#drawing-objects [data-object-id="${seeded[1]}"] [data-object-action=select]`).click({ modifiers: ['Control'] });
    assert.equal(await state(() => window.__alfaDebug.drawings.selection.size), 2);
    await page.click('#tree-group');
    await page.fill('.chart-dialog input[name=group]', 'Destek');
    await page.click('.chart-dialog .apply');
    assert.equal(await page.locator('.object-folder').count(), 1);
    assert.match(await page.locator('.object-folder-label').textContent(), /Destek \(2\)/);
    const head = page.locator('.object-folder-head');
    assert.equal(await head.getAttribute('aria-expanded'), 'true');
    await page.click('.object-folder-head [data-object-action=collapse]');
    assert.equal(await head.getAttribute('aria-expanded'), 'false');
    assert.equal(await page.locator('.object-folder [role=group]').isHidden(), true);
    assert.equal(await count(), 3);
    await page.click('.object-folder-head [data-object-action=collapse]');
    assert.equal(await head.getAttribute('aria-expanded'), 'true');
    assert.equal(await page.locator('.object-folder [role=group]').isVisible(), true);
  });

  await test('object tree ungroup removes the folder and undo restores membership', async () => {
    await reset();
    await page.locator(`#drawing-objects [data-object-id="${seeded[0]}"] [data-object-action=select]`).click();
    await page.locator(`#drawing-objects [data-object-id="${seeded[1]}"] [data-object-action=select]`).click({ modifiers: ['Control'] });
    await page.click('#tree-group');
    await page.fill('.chart-dialog input[name=group]', 'Direnç');
    await page.click('.chart-dialog .apply');
    assert.equal(await page.locator('.object-folder').count(), 1);
    await page.locator('.object-folder-label').click();
    assert.equal(await state(() => window.__alfaDebug.drawings.selection.size), 2);
    await page.click('#tree-ungroup');
    assert.equal(await page.locator('.object-folder').count(), 0);
    assert.equal((await drawing(seeded[0])).group, undefined);
    assert.equal((await drawing(seeded[1])).group, undefined);
    await page.keyboard.press('Control+z');
    assert.equal((await drawing(seeded[0])).group, 'Direnç');
    assert.equal((await drawing(seeded[1])).group, 'Direnç');
  });

  await test('object tree front/back reorders real z-order and undo restores it', async () => {
    await reset();
    const target = seeded[1];
    await page.locator(`#drawing-objects [data-object-id="${target}"] [data-object-action=select]`).click();
    await page.click('#tree-front');
    assert.equal((await ids()).at(-1), target);
    await page.keyboard.press('Control+z');
    assert.deepEqual(await ids(), seeded);
    await page.locator(`#drawing-objects [data-object-id="${target}"] [data-object-action=select]`).click();
    await page.click('#tree-back');
    assert.equal((await ids())[0], target);
    await page.keyboard.press('Control+z');
    assert.deepEqual(await ids(), seeded);
  });

  await test('object tree search filters rows by saved name without mutating the document', async () => {
    await reset();
    await page.fill('#drawing-search', 'Ağaç-2');
    assert.equal(await rows().count(), 1);
    assert.equal(await rows().first().getAttribute('data-object-id'), seeded[1]);
    assert.equal(await count(), 3);
    await page.fill('#drawing-search', 'no-such-object');
    assert.equal(await rows().count(), 0);
    assert.equal(await page.locator('#drawing-tree-count').textContent(), '3');
  });

  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ passed: results.length, tests: results, pageErrors: errors,
    persistence: 'Guest/local only; authenticated live database NOT verified' }, null, 2));
} catch (error) {
  console.error('FAIL', error.stack, '\nCompleted:', results.map(r => r.name), '\nPage errors:', errors);
  process.exitCode = 1;
} finally { await browser.close(); }
