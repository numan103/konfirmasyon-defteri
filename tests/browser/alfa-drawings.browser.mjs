// Real Chromium pointer/keyboard tests; no production accounts or database writes.
// node tests/browser/alfa-drawings.browser.mjs --playwright=<path/to/playwright/index.mjs>
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import { seedBareWatchlist } from './alfa-bare-watchlist-fixture.mjs';
const arg = key => process.argv.find(s => s.startsWith(`--${key}=`))?.split('=').slice(1).join('=');
const { chromium } = await import(pathToFileURL(path.resolve(arg('playwright') || 'node_modules/playwright/index.mjs')));
const browser = await chromium.launch({ executablePath: arg('chrome') || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 950 } });
const page = await context.newPage(), errors = [], results = [];
await seedBareWatchlist(page);
page.on('pageerror', e => errors.push(e.message));
const origin = arg('url') || 'http://localhost:4173';
const debug = (fn, arg) => page.evaluate(fn, arg);
const waitMarket = async (symbol, tf) => {
  await page.waitForFunction(({ symbol, tf }) => window.__alfaDebug?.ready &&
    window.__alfaDebug.drawings.ready && document.getElementById('market-title').textContent === `${symbol} · ${tf}`, { symbol, tf }, { timeout: 40000 });
};
const documentState = () => debug(() => structuredClone(window.__alfaDebug.drawings.history.doc));
const lastDrawing = async () => (await documentState()).drawings.at(-1);
const count = async () => (await documentState()).drawings.length;
async function assertNativeProjection(type = 'trend') {
  // Chart autoscale and the SVG overlay update on animation frames. Wait for the
  // actual projection to converge; don't compare different rendering frames.
  const handle = await page.waitForFunction(type => {
    const api = window.__alfaDebug, d = api.drawings.history.doc.drawings.find(d => d.type === type);
    if (!d) return { skipped: true };
    const p = d.points[0], bars = api.candles.data(), ts = api.chart.timeScale();
    let i = bars.findIndex(bar => bar.time > p.time); if (i < 1) return { error: 'anchor outside test history' };
    const a = bars[i - 1], b = bars[i], ratio = (p.time - a.time) / (b.time - a.time);
    const nativeX = ts.timeToCoordinate(a.time) + (ts.timeToCoordinate(b.time) - ts.timeToCoordinate(a.time)) * ratio;
    const active = document.getElementById('chart-type').value === 'line' ? api.line : api.candles;
    const nativeY = active.priceToCoordinate(p.price);
    const line = document.querySelector(`[data-id="${d.id}"] line[pointer-events=none]`);
    if (!line) return { error: 'rendered line missing' };
    const result = { dx: Math.abs(Number(line.getAttribute('x1')) - nativeX), dy: Math.abs(Number(line.getAttribute('y1')) - nativeY),
      nativeX, renderedX: Number(line.getAttribute('x1')), engineX: api.drawings.project(p).x,
      anchor: p.time, lo: a.time, hi: b.time, index: i, engineStep: api.drawings.step(), engineCount: api.drawings.getBars().length,
      nativeFirst: bars[0].time, engineFirst: api.drawings.getBars()[0]?.time };
    return result.dx < .1 && result.dy < .1 ? result : false;
  }, type, { timeout: 5000 });
  const result = await handle.jsonValue();
  await handle.dispose();
  if (!result.skipped) { assert.ok(result.dx < .1 && result.dy < .1, JSON.stringify(result)); }
}
const plot = () => debug(() => {
  const d = window.__alfaDebug.drawings, r = d.host.getBoundingClientRect();
  return { x: r.x, y: r.y, ...d.dimensions() };
});
const clickAt = async (fx, fy) => {
  const r = await plot(); await page.mouse.click(r.x + r.width * fx, r.y + r.height * fy);
};
async function selectTool(type, target = page, touch = false) {
  const categories = { trend: 'trend', horizontal: 'trend', vertical: 'trend', ray: 'trend', arrow: 'shapes',
    fibonacci: 'fib', rectangle: 'shapes', brush: 'shapes', text: 'notes', label: 'notes', long: 'forecast', short: 'forecast', ruler: 'forecast', delete: 'tools' };
  const groups = { trend: 'lines', horizontal: 'lines', vertical: 'lines', ray: 'lines', arrow: 'shapes', fibonacci: 'fib',
    rectangle: 'shapes', brush: 'shapes', text: 'notes', label: 'notes', long: 'positions', short: 'positions' };
  const click = loc => touch ? loc.tap() : loc.click();
  if (touch) {
    // The quick bar can disappear as soon as a drawing is selected, so use
    // the stable mobile menu -> tools sheet path for touch tool selection.
    if (!(await target.evaluate(() => document.body.classList.contains('tools-open')))) {
      await target.locator('#mobile-menu-open').tap();
      await target.waitForFunction(() => document.body.classList.contains('menu-open'), null, { timeout: 5000 });
      await target.locator('#menu-tools').tap();
      await target.waitForFunction(() => document.body.classList.contains('tools-open'), null, { timeout: 5000 });
    }
    // Group buttons also carry data-tool for their mirrored icon; exclude them
    // so the root view does not look like the tool is already reachable.
    const direct = target.locator(`#mobile-all-tools [data-tool="${type}"]:not([data-group])`);
    if (!(await direct.count())) {
      await target.locator(`#mobile-tools-tabs [data-tool-category="${categories[type]}"]`).tap();
      await direct.waitFor({ state: 'visible' });
    }
    await direct.tap();
    // Selecting a card arms the tool and closes the sheet.
    await target.waitForFunction(() => !document.body.classList.contains('tools-open'), null, { timeout: 5000 });
    return;
  }
  if (groups[type]) {
    await click(target.locator(`#drawing-tools [data-group="${groups[type]}"]`));
    await click(target.locator(`.tool-flyout [data-tool="${type}"]`));
  } else await click(target.locator(`#drawing-tools [data-tool="${type}"]`));
}
async function create(type, points) {
  const before = await count();
  await selectTool(type);
  for (const [x, y] of points) await clickAt(x, y);
  await page.waitForFunction(n => window.__alfaDebug.drawings.history.doc.drawings.length === n, before + 1);
  assert.equal(await page.locator('#drawing-tools [data-tool=cursor]').getAttribute('aria-pressed'), 'true');
  return lastDrawing();
}
// Playwright's boundingBox() is null for zero-height SVG hit lines and can be
// stale during chart repaints. Drag from the live SVG attributes instead.
const svgPoint = ({ id, selector, along = .5 }) => debug(({ id, selector, along }) => {
  const engine = window.__alfaDebug.drawings, svg = engine.svg;
  const node = document.querySelector(`[data-id="${id}"] ${selector}`);
  const state = { found: !!node, tool: engine.tool, selection: [...engine.selection],
    handles: [...(document.querySelector(`[data-id="${id}"]`)?.querySelectorAll('[data-handle]') || [])].map(n => `${n.tagName}:${n.getAttribute('data-handle')}`) };
  if (!svg || !node) return state;
  const r = svg.getBoundingClientRect(), sx = r.width / (Number(svg.getAttribute('width')) || r.width),
    sy = r.height / (Number(svg.getAttribute('height')) || r.height);
  const rawX = node.tagName === 'circle' ? Number(node.getAttribute('cx'))
    : Number(node.getAttribute('x1')) + (Number(node.getAttribute('x2')) - Number(node.getAttribute('x1'))) * along;
  const rawY = node.tagName === 'circle' ? Number(node.getAttribute('cy')) : Number(node.getAttribute('y1'));
  return { ...state, x: r.left + rawX * sx, y: r.top + rawY * sy, rawX, rawY };
}, { id, selector, along });
async function handleDrag(id, handle, dx, dy) {
  const p = await svgPoint({ id, selector: `circle[data-handle="${handle}"]` });
  assert.ok(p?.found && Number.isFinite(p.x) && Number.isFinite(p.y), `${handle} visible: ${JSON.stringify(p)}`);
  await page.mouse.move(p.x, p.y);
  await page.mouse.down(); await page.mouse.move(p.x + dx, p.y + dy, { steps: 10 }); await page.mouse.up();
}
const test = async (name, fn) => { await fn(); results.push({ name, passed: true }); console.log('PASS', name); };
const openAdvanced = async () => {
  if (!(await page.locator('#drawing-advanced').evaluate(n => n.open))) await page.locator('#drawing-advanced > summary').click();
};
try {
  await page.goto(origin + '/alfa-charts.html?debug=1');
  await waitMarket('BTCUSDT', '1H');
  await test('BTCUSDT 1H loads real Binance and 8 grouped drawing controls', async () => {
    assert.equal(await page.locator('#drawing-tools button').count(), 8);
    assert.equal(await debug(() => window.__alfaDebug.history.length), 1000);
    assert.match(await page.locator('#drawing-status').textContent(), /Misafir/);
    assert.equal(await page.locator('#drawing-rail-favorites button:disabled').count(), 0,
      'favorites become usable as soon as the initial market is ready');
  });
  await test('Desktop group button mirrors the armed tool and flyout favorite state', async () => {
    const group = '#drawing-tools [data-group="lines"]';
    await page.click(group);
    await page.click('.tool-flyout [data-tool="ray"]');
    assert.equal(await debug(() => window.__alfaDebug.drawings.tool), 'ray');
    assert.equal(await page.getAttribute(group, 'data-tool'), 'ray');
    assert.equal(await page.getAttribute(group, 'aria-pressed'), 'true');
    await page.click(group);
    assert.equal(await page.getAttribute('.tool-flyout [data-tool="ray"]', 'aria-pressed'), 'true');
    const star = page.locator('.tool-flyout [data-favorite="ray"]');
    const original = await star.getAttribute('aria-pressed');
    await star.click();
    assert.equal(await star.getAttribute('aria-pressed'), String(original !== 'true'));
    assert.equal(await debug(() => window.__alfaDebug.drawings.favs.includes('ray')), original !== 'true');
    await star.click();
    assert.equal(await star.getAttribute('aria-pressed'), original);
    await page.keyboard.press('Escape');
    await page.click('#drawing-tools [data-tool="cursor"]');
  });
  await test('Favorite tools are one-click buttons inside the left rail', async () => {
    const rail = await debug(() => {
      const list = document.getElementById('drawing-tools');
      const favorites = document.getElementById('drawing-rail-favorites');
      const actions = document.querySelector('.rail-actions');
      return {
        exists: !!favorites,
        afterTools: !!favorites && list.compareDocumentPosition(favorites) & Node.DOCUMENT_POSITION_FOLLOWING,
        beforeActions: !!favorites && favorites.compareDocumentPosition(actions) & Node.DOCUMENT_POSITION_FOLLOWING,
        tools: [...(favorites?.querySelectorAll('[data-tool]') || [])].map(b => b.dataset.tool),
        pressed: [...(favorites?.querySelectorAll('[data-tool]') || [])].map(b => b.getAttribute('aria-pressed')),
      };
    });
    assert.equal(rail.exists, true);
    assert.ok(rail.afterTools, 'favorites sit directly under the tool groups');
    assert.ok(rail.beforeActions, 'favorites sit above magnet/visibility actions');
    assert.deepEqual(rail.tools, await debug(() => window.__alfaDebug.drawings.favs), 'buttons follow the persisted global favorite order');
    const groups = await page.locator('#drawing-tools').boundingBox();
    const favorites = await page.locator('#drawing-rail-favorites').boundingBox();
    assert.ok(groups.height > groups.width, 'desktop tools form a vertical rail');
    assert.ok(favorites.y >= groups.y + groups.height, 'favorite buttons sit below the groups');
    await page.click('#drawing-rail-favorites [data-tool="horizontal"]');
    assert.equal(await debug(() => window.__alfaDebug.drawings.tool), 'horizontal');
    assert.equal(await page.getAttribute('#drawing-rail-favorites [data-tool="horizontal"]', 'aria-pressed'), 'true');
    await page.click('#drawing-tools [data-tool="cursor"]');
    assert.equal(await debug(() => window.__alfaDebug.drawings.tool), 'cursor');
  });
  let horizontal, trend, fib, long;
  await test('Ctrl-drag selects an area; its drawings move and delete together', async () => {
    const before = await count();
    const a = await create('rectangle', [[.29, .38], [.37, .48]]);
    const b = await create('rectangle', [[.52, .39], [.61, .5]]);
    const r = await plot();
    const move = (x, y, steps) => page.mouse.move(r.x + r.width * x, r.y + r.height * y, { steps });
    await page.keyboard.press('Escape');
    await page.keyboard.down('Control');
    await move(.23, .32);
    await page.mouse.down();
    await move(.65, .55, 10);
    assert.equal(await page.locator('.drawing-marquee').count(), 1);
    await page.mouse.up();
    await page.keyboard.up('Control');
    assert.deepEqual(await debug(() => [...window.__alfaDebug.drawings.selection]), [a.id, b.id]);
    await move(.33, .43);
    await page.mouse.down();
    await move(.36, .48, 8);
    await page.mouse.up();
    const moved = await debug(ids => window.__alfaDebug.drawings.history.doc.drawings.filter(d => ids.includes(d.id)), [a.id, b.id]);
    assert.notDeepEqual(moved[0].points, a.points);
    assert.notDeepEqual(moved[1].points, b.points);
    await page.keyboard.press('Delete');
    assert.equal(await count(), before);
  });
  await test('Horizontal Line draws and moves with a real pointer drag', async () => {
    horizontal = await create('horizontal', [[.3, .52]]);
    const r = await plot();
    const at = await debug(id => {
      const e = window.__alfaDebug.drawings;
      return e.project(e.history.doc.drawings.find(d => d.id === id).points[0]);
    }, horizontal.id);
    await page.mouse.move(r.x + r.width * .4, r.y + at.y);
    await page.mouse.down(); await page.mouse.move(r.x + r.width * .4, r.y + at.y - 40, { steps: 10 }); await page.mouse.up();
    const after = (await documentState()).drawings.find(d => d.id === horizontal.id);
    assert.notEqual(after.points[0].price, horizontal.points[0].price);
    assert.ok(after.points[0].price > horizontal.points[0].price);
  });
  await test('Trend Line anchors resize independently', async () => {
    trend = await create('trend', [[.2, .7], [.65, .32]]);
    await handleDrag(trend.id, 'p1', 45, 25);
    const after = await lastDrawing();
    assert.deepEqual(after.points[0], trend.points[0]); assert.notDeepEqual(after.points[1], trend.points[1]);
  });
  await test('Magnet snaps near OHLC but leaves distant anchors free', async () => {
    const result = await debug(() => {
      const e = window.__alfaDebug.drawings;
      const original = e.magnet, originalTool = e.tool;
      e.setMagnet(true);
      const bar = e.getBars().at(-20);
      const projected = e.project({ time: bar.time, price: bar.close });
      const nearPrice = e.series.coordinateToPrice(projected.y + 3);
      const farPrice = e.series.coordinateToPrice(projected.y + 80);
      // Keep the real chart projection but use one fixed OHLC candidate, so
      // a live candle's wick cannot accidentally coincide with the far probe.
      const getBars = e.getBars;
      let near, far;
      try {
        e.getBars = () => [{ ...bar, open: bar.close, high: bar.close, low: bar.close }];
        near = e.snapPoint({ time: bar.time, price: nearPrice });
        far = e.snapPoint({ time: bar.time, price: farPrice });
      } finally { e.getBars = getBars; }
      const px = e.project({ time: bar.time, price: bar.close });
      const host = e.host.getBoundingClientRect();
      const payload = { clientX: host.left + px.x + 2, clientY: host.top + px.y + 7 };
      e.tool = 'brush';
      e.setMagnetLevel(0);
      const brushFree = e.unproject(payload);
      e.setMagnetLevel(2);
      const brushSnapped = e.unproject(payload);
      e.tool = originalTool;
      e.setMagnet(original);
      return { bar: { time: bar.time, close: bar.close, ohlc: [bar.open, bar.high, bar.low, bar.close] }, near, far, farInput: farPrice, brushFree, brushSnapped };
    });
    assert.equal(result.near.time, result.bar.time);
    assert.equal(result.near.price, result.bar.close, 'OHLC near the pointer must still snap');
    assert.equal(result.far.price, result.farInput, 'a distant magnet candidate must not yank the anchor');
    assert.notEqual(result.brushSnapped.price, result.brushFree.price, 'magnet changes the brush anchor');
    assert.ok(result.bar.ohlc.includes(result.brushSnapped.price), 'brush snaps to an OHLC level');
    assert.equal(result.brushSnapped.time, result.bar.time);
    assert.equal(result.far.time, result.bar.time);
    await debug(() => window.__alfaDebug.drawings.setMagnetLevel(0));
    await page.click('#magnet-toggle');
    assert.equal(await debug(() => window.__alfaDebug.drawings.magnetLevel), 1, 'off cycles to weak');
    assert.equal(await debug(() => window.__alfaDebug.drawings.magnet), true);
    assert.equal(await page.getAttribute('#magnet-toggle', 'aria-pressed'), 'true');
    await page.click('#magnet-toggle');
    assert.equal(await debug(() => window.__alfaDebug.drawings.magnetLevel), 2, 'weak cycles to strong');
    await page.click('#magnet-toggle');
    assert.equal(await debug(() => window.__alfaDebug.drawings.magnet), false);
  });
  await test('Magnet snaps a real pointer-drawn anchor onto OHLC', async () => {
    const probe = await debug(() => {
      const e = window.__alfaDebug.drawings, r = e.host.getBoundingClientRect();
      const ys = bar => [bar.open, bar.high, bar.low, bar.close].map(v => e.series.priceToCoordinate(v));
      const bars = e.getBars();
      for (let i = Math.max(1, bars.length - 60); i < bars.length - 12; i++) {
        const bar = bars[i], [yo, yh, yl, yc] = ys(bar);
        if (yc == null || [yo, yh, yl].some(v => v == null || Math.abs(v - yc) < 6)) continue;
        const prevCloseY = e.series.priceToCoordinate(bars[i - 1].close), nextCloseY = e.series.priceToCoordinate(bars[i + 1].close);
        if (prevCloseY == null || nextCloseY == null || Math.abs(prevCloseY - yc) < 10 || Math.abs(nextCloseY - yc) < 10) continue;
        const p = e.project({ time: bar.time, price: bar.close });
        return { x: r.x + p.x, y: r.y + p.y, close: bar.close, time: bar.time };
      }
      return null;
    });
    assert.ok(probe, 'need a candle whose close is isolated enough to probe');
    await debug(() => window.__alfaDebug.drawings.setMagnetLevel(0));
    await page.click('#magnet-toggle');
    assert.equal(await debug(() => window.__alfaDebug.drawings.magnet), true);
    const before = await count();
    await selectTool('trend');
    await page.mouse.click(probe.x + 2, probe.y + 3);
    const first = await debug(() => window.__alfaDebug.drawings.draft?.points?.[0] || null);
    assert.ok(first, 'first anchor must be placed');
    assert.equal(first.price, probe.close, 'magnet must snap the placed anchor to the candle close');
    assert.equal(first.time, probe.time, 'magnet must snap the placed anchor to the candle time');
    const r = await plot();
    await page.keyboard.down('Shift');
    await page.mouse.move(r.x + r.width * .7, r.y + r.height * .3);
    assert.equal(await debug(() => window.__alfaDebug.drawings.draft.points[1].price), first.price);
    await page.mouse.click(r.x + r.width * .7, r.y + r.height * .3);
    await page.keyboard.up('Shift');
    await page.waitForFunction(n => window.__alfaDebug.drawings.history.doc.drawings.length === n, before + 1, { timeout: 5000 });
    assert.equal((await lastDrawing()).points[1].price, first.price);
    await debug(() => window.__alfaDebug.drawings.setMagnetLevel(2));
    await page.click('#magnet-toggle');
    assert.equal(await debug(() => window.__alfaDebug.drawings.magnet), false);
    const menus = page.locator('#drawing-selection .drawing-line-menu');
    await menus.nth(0).locator('summary').click();
    assert.deepEqual(await menus.nth(0).locator('button').allTextContents(), ['1 px', '2 px', '3 px', '4 px']);
    await menus.nth(0).getByRole('button', { name: '4 px' }).click();
    await menus.nth(1).locator('summary').click();
    await menus.nth(1).getByRole('button', { name: 'Noktalı çizgi' }).click();
    const styled = await lastDrawing();
    assert.equal(styled.width, 4);
    assert.equal(styled.lineStyle, 'dotted');
  });
  await test('Fixed-range volume profile draws two anchored clicks into histogram rows with POC', async () => {
    const before = await count();
    await page.click('#drawing-tools [data-group="positions"]');
    await page.waitForSelector('.tool-flyout [data-tool="profile"]', { state: 'visible', timeout: 5000 });
    await page.click('.tool-flyout [data-tool="profile"]');
    const r = await plot();
    await page.mouse.click(r.x + r.width * .3, r.y + r.height * .35);
    await page.mouse.click(r.x + r.width * .55, r.y + r.height * .65);
    await page.waitForFunction(n => window.__alfaDebug.drawings.history.doc.drawings.length === n, before + 1, { timeout: 5000 });
    const profile = await lastDrawing();
    assert.equal(profile.type, 'profile');
    assert.equal(profile.points.length, 2);
    const rows = await page.locator(`[data-id="${profile.id}"] rect.drawing-area`).count();
    assert.ok(rows >= 10, `profile histogram must render multiple rows, got ${rows}`);
    const label = await page.locator(`[data-id="${profile.id}"] .drawing-label`).first().textContent();
    assert.match(label, /POC/, 'profile label must name the point of control');
    const levels = await page.locator(`[data-id="${profile.id}"] .drawing-label`).allTextContents();
    assert.ok(levels.some(text => /^VAH /.test(text)) && levels.some(text => /^VAL /.test(text)));
  });
  await test('Anchored VWAP is available from volume tools and uses a single chart anchor', async () => {
    const before = await count();
    await page.click('#drawing-tools [data-group="positions"]');
    await page.click('.tool-flyout [data-tool="anchoredVwap"]');
    await clickAt(.4, .45);
    await page.waitForFunction(n => window.__alfaDebug.drawings.history.doc.drawings.length === n, before + 1);
    const drawing = await lastDrawing();
    assert.equal(drawing.type, 'anchoredVwap');
    assert.equal(drawing.points.length, 1);
    const path = await page.locator(`[data-id="${drawing.id}"] path.drawing-hit`).getAttribute('d');
    assert.match(path, /^M.*L/);
    assert.equal(await page.locator('#chart').getAttribute('data-drawing-tool'), 'cursor');
  });
  await test('Fibonacci 0.382 renders the mathematically correct price', async () => {
    fib = await create('fibonacci', [[.22, .72], [.7, .23]]);
    const expected = fib.points[1].price + (fib.points[0].price - fib.points[1].price) * .382;
    const labels = await page.locator(`[data-id="${fib.id}"] text`).allTextContents();
    const label = labels.find(s => s.startsWith('0.382'));
    assert.ok(label, '0.382 label exists');
    const rendered = Number(label.match(/\((.+)\)/)[1].replaceAll('.', '').replace(',', '.'));
    assert.ok(Math.abs(rendered - expected) <= .0001, `${rendered} vs ${expected}`);
    await handleDrag(fib.id, 'p0', -25, -15);
    assert.notDeepEqual((await lastDrawing()).points[0], fib.points[0]);
    fib = await lastDrawing();
    const r = await plot(), y = await debug(() => {
      const e = window.__alfaDebug.drawings, d = e.history.doc.drawings.at(-1);
      return e.project({ time: d.points[0].time, price: d.points[1].price + (d.points[0].price - d.points[1].price) * .705 }).y;
    });
    const before = await lastDrawing();
    await page.mouse.move(r.x + r.width * .45, r.y + y);
    await page.mouse.down(); await page.mouse.move(r.x + r.width * .45 + 30, r.y + y + 15, { steps: 10 }); await page.mouse.up();
    const moved = await lastDrawing();
    assert.notEqual(moved.points[0].time, before.points[0].time);
    assert.ok(Math.abs((moved.points[0].price - before.points[0].price) - (moved.points[1].price - before.points[1].price)) < 1e-7);
  });
  await test('Fibonacci .886 and extension levels render correct prices and toggle cleanly', async () => {
    const start = await lastDrawing();
    const full = [0, .236, .382, .5, .618, .705, .786, .886, 1, 1.272, 1.618, 2.618];
    assert.deepEqual(start.levels, full);
    await page.locator('#drawing-manage').click();
    assert.match(await page.locator('#fib-advanced-toggle').textContent(), /kaldır/);
    const labels = await page.locator(`[data-id="${start.id}"] text`).allTextContents();
    for (const level of [.886, 1.272, 1.618, 2.618]) {
      const label = labels.find(s => s.startsWith(`${level}  (`));
      assert.ok(label, `${level} label rendered`);
      const expected = start.points[1].price + (start.points[0].price - start.points[1].price) * level;
      const rendered = Number(label.match(/\((.+)\)/)[1].replaceAll('.', '').replace(',', '.'));
      assert.ok(Math.abs(rendered - expected) <= .0001, `${level}: ${rendered} vs ${expected}`);
    }
    await page.locator('#fib-advanced-toggle').click();
    assert.deepEqual((await lastDrawing()).levels, [0, .236, .382, .5, .618, .705, .786, 1]);
    assert.match(await page.locator('#fib-advanced-toggle').textContent(), /ekle/);
    await page.locator('#fib-advanced-toggle').click();
    assert.deepEqual((await lastDrawing()).levels, full);
    await page.locator('#drawing-close').click();
  });
  await test('Fibonacci settings add/remove levels, reverse, style and persist a template', async () => {
    await page.locator('#drawing-manage').click();
    await openAdvanced();
    await page.locator('#fib-levels').fill('0, 0.382, 0.618, 0.705, 1, 1.618');
    await page.locator('#drawing-color').fill('#ffcc00');
    await page.locator('#drawing-width').selectOption('3');
    await page.locator('#fib-reverse').check();
    await page.locator('#fib-prices').uncheck();
    await page.locator('#drawing-settings button[type=submit]').click();
    const d = await lastDrawing(); assert.equal(d.levels.length, 6); assert.equal(d.reversed, true); assert.equal(d.width, 3); assert.equal(d.showPrices, false);
    assert.equal(await page.locator(`[data-id="${d.id}"] text`).filter({ hasText: '0.382' }).textContent(), '0.382');
    await page.locator('#fib-template-name').fill('Browser verified');
    await page.locator('#fib-template-save').click();
    assert.equal(await debug(() => window.__alfaDebug.drawings.templates.filter(t => t.name === 'Browser verified').length), 1);
    await page.locator('#drawing-width').selectOption('1'); await page.locator('#drawing-settings button[type=submit]').click();
    await page.locator('#fib-template-load').click(); assert.equal((await lastDrawing()).width, 3);
    await page.locator('#drawing-close').click();
  });
  await test('Fibonacci style dialog applies a level color and background', async () => {
    await page.locator('#drawing-selection button[aria-label="Çizim ayarları"]').click();
    const row = page.locator('#fib-level-grid > div:has(input:checked)').first();
    const level = Number(await row.locator('input[type=number]').inputValue());
    await row.locator('input[type=color]').fill('#ff0000');
    await page.locator('#fib-background').check();
    await page.locator('#fib-trend').uncheck();
    await page.locator('#drawing-settings button[type=submit]').click();
    const drawing = await lastDrawing();
    assert.equal(drawing.fibColors[level], '#ff0000');
    assert.equal(drawing.fibBackground, true);
    assert.equal(drawing.fibTrend, false);
  });
  await test('Long Position starts at 2.5R; stop and entry/TP handles recalculate live', async () => {
    long = await create('long', [[.3, .52], [.72, .64]]);
    const risk = long.points[0].price - long.points[1].price;
    assert.ok(Math.abs((long.target - long.points[0].price) / risk - 2.5) < 1e-8);
    await handleDrag(long.id, 'stop', 0, 25);
    let d = await lastDrawing();
    const rr = (d.target - d.points[0].price) / (d.points[0].price - d.points[1].price);
    assert.ok(Math.abs(rr - 2.5) > .01);
    assert.ok((await page.locator(`[data-id="${long.id}"] text`).allTextContents()).some(s => s.includes(rr.toFixed(2))));
    await handleDrag(long.id, 'entry', 0, 5);
    await handleDrag(long.id, 'target', 0, -10);
    d = await lastDrawing(); assert.notEqual(d.target, long.target); assert.notEqual(d.points[0].price, long.points[0].price);
    const stop = await svgPoint({ id: long.id, selector: 'line[data-handle="stop"]', along: .2 });
    assert.ok(stop?.found && Number.isFinite(stop.x) && Number.isFinite(stop.y),
      `stop hit line keeps usable SVG geometry: ${JSON.stringify(stop)}`);
    const before = await lastDrawing();
    await page.mouse.move(stop.x, stop.y);
    await page.mouse.down(); await page.mouse.move(stop.x, stop.y + 10, { steps: 5 }); await page.mouse.up();
    const after = await lastDrawing();
    assert.equal(after.points[0].price, before.points[0].price);
    assert.equal(after.target, before.target);
    assert.notEqual(after.points[1].price, before.points[1].price);
  });
  await test('Off-screen position target keeps the drawing editable', async () => {
    const d = await lastDrawing();
    await page.evaluate(id => {
      const engine = window.__alfaDebug.drawings;
      const item = engine.history.doc.drawings.find(x => x.id === id);
      item.target = item.points[0].price * 100;
      engine.render();
    }, d.id);
    assert.equal(await page.locator(`[data-id="${d.id}"]`).count(), 1, 'position drawing must stay rendered');
    for (const handle of ['entry', 'stop', 'target']) {
      assert.equal(await page.locator(`[data-id="${d.id}"] circle[data-handle="${handle}"]`).count(), 1,
        `${handle} handle must remain reachable`);
    }
    await page.evaluate(({ id, target }) => {
      const engine = window.__alfaDebug.drawings;
      const item = engine.history.doc.drawings.find(x => x.id === id);
      item.target = target;
      engine.render();
    }, { id: d.id, target: d.target });
  });
  await test('TradingView-style drawing settings and live position colors', async () => {
    const d = await lastDrawing();
    assert.equal(d.dynamicColors, true, 'new positions follow live price without extra setup');
    await page.locator('#drawing-manage').click();
    await page.locator(`#drawing-objects [data-object-id="${d.id}"]`).click();
    await openAdvanced();
    await page.locator('#drawing-line-style').selectOption('dashed');
    await page.locator('#drawing-corner-radius').fill('12');
    assert.equal(await page.locator('#drawing-fill-color').isHidden(), true);
    await page.locator('#drawing-fill-opacity').fill('0.5');
    await page.locator('#drawing-dynamic-colors').check();
    await page.locator('#drawing-profit-color').fill('#00ff00');
    await page.locator('#drawing-loss-color').fill('#ff00ff');
    await page.locator('#drawing-settings button[type=submit]').click();
    const styled = await lastDrawing();
    assert.equal(styled.lineStyle, 'dashed'); assert.equal(styled.cornerRadius, 12);
    assert.equal(styled.fillOpacity, .5);
    assert.equal(styled.dynamicColors, true); assert.equal(styled.profitColor, '#00ff00'); assert.equal(styled.lossColor, '#ff00ff');
    const rendered = await debug(id => {
      const g = document.querySelector(`[data-id="${id}"]`);
      return { radius: g.querySelector('rect.drawing-area')?.getAttribute('rx'),
        dash: g.querySelector('line[pointer-events=none]')?.getAttribute('stroke-dasharray') };
    }, d.id);
    assert.equal(rendered.radius, '12'); assert.equal(rendered.dash, '9 6');
    const live = await debug(id => {
      const e = window.__alfaDebug, d = e.drawings.history.doc.drawings.find(x => x.id === id), bars = e.drawings.getBars();
      const original = bars.at(-1).close;
      const snapshot = price => {
        bars.at(-1).close = price;
        e.drawings.render();
        const g = document.querySelector(`[data-id="${id}"]`);
        const progress = g.querySelector('rect.drawing-position-progress');
        return {
          fills: [...g.querySelectorAll('rect.drawing-area')].map(r => r.getAttribute('fill')),
          label: g.textContent,
          progressHeight: Number(progress?.getAttribute('height') || 0),
          progressFill: progress?.getAttribute('fill') || '',
          texture: !!g.querySelector('rect.drawing-position-progress-texture')
        };
      };
      const atEntry = snapshot(d.points[0].price);
      const atTarget = snapshot(d.target * 2);
      bars.at(-1).close = original;
      e.drawings.render();
      return { atEntry, atTarget };
    }, d.id);
    assert.ok(live.atTarget.fills.includes('#ff00ff'), JSON.stringify(live.atTarget.fills));
    assert.ok(live.atTarget.fills.includes('#00ff00'), JSON.stringify(live.atTarget.fills));
    assert.match(live.atTarget.label, /TP/);
    assert.equal(live.atEntry.progressHeight, 0, 'position progress must collapse at entry');
    assert.ok(live.atTarget.progressHeight > 0, 'position progress must grow with the live candle');
    assert.equal(live.atTarget.texture, true, 'position progress must carry the live texture');
    assert.equal(live.atTarget.progressFill, '#00ff00', 'profit fill must use the live profit color');
    await page.locator('#drawing-line-style').selectOption('solid');
    await page.locator('#drawing-corner-radius').fill('0');
    await page.locator('#drawing-fill-opacity').fill('0.14');
    await page.locator('#drawing-dynamic-colors').uncheck();
    await page.locator('#drawing-settings button[type=submit]').click();
    await page.locator('#drawing-close').click();
  });
  if (arg('desktop')) await page.screenshot({ path: arg('desktop') });
  await test('Wheel zoom over SVG drawings and in an active drawing tool still works', async () => {
    const location = await debug(() => {
      const e = window.__alfaDebug.drawings, d = e.history.doc.drawings.at(-1), p = e.project(d.points[0]), r = e.host.getBoundingClientRect();
      const b = e.project(d.points[1]); return { x: r.x + (p.x + b.x) / 2 + 15, y: r.y + p.y };
    });
    const before = await debug(() => window.__alfaDebug.chart.timeScale().getVisibleLogicalRange());
    await page.mouse.move(location.x, location.y); await page.mouse.wheel(0, -150);
    await page.waitForFunction(span => {
      const range = window.__alfaDebug.chart.timeScale().getVisibleLogicalRange();
      return Math.abs(range.to - range.from - span) > 1;
    }, before.to - before.from);
    await selectTool('trend');
    const r = await plot(), old = await debug(() => window.__alfaDebug.chart.timeScale().getVisibleLogicalRange());
    await page.mouse.move(r.x + r.width * .9, r.y + r.height * .9); await page.mouse.wheel(0, 150);
    await page.waitForFunction(span => {
      const range = window.__alfaDebug.chart.timeScale().getVisibleLogicalRange();
      return Math.abs(range.to - range.from - span) > 1;
    }, old.to - old.from);
    await page.keyboard.press('Escape');
  });
  await test('Zoom and pan change projections, never stored timestamps/prices', async () => {
    const before = await documentState(), r = await plot();
    const range = await debug(() => window.__alfaDebug.chart.timeScale().getVisibleLogicalRange());
    await page.mouse.move(r.x + r.width * .88, r.y + r.height * .85);
    await page.mouse.wheel(0, -350);
    await page.waitForFunction(old => {
      const range = window.__alfaDebug.chart.timeScale().getVisibleLogicalRange();
      return Math.abs((range.to - range.from) - old) > 1;
    }, range.to - range.from);
    const zoomed = await debug(() => window.__alfaDebug.chart.timeScale().getVisibleLogicalRange());
    // Empty bottom edge: native chart pan, not a drawing grab.
    await page.mouse.move(r.x + r.width * .87, r.y + r.height * .95); await page.mouse.down();
    await page.mouse.move(r.x + r.width * .7, r.y + r.height * .95, { steps: 15 }); await page.mouse.up();
    const panned = await debug(() => window.__alfaDebug.chart.timeScale().getVisibleLogicalRange());
    assert.ok(Math.abs(panned.from - zoomed.from) > 1);
    assert.deepEqual(await documentState(), before);
    const checks = await debug(() => {
      const e = window.__alfaDebug.drawings;
      return e.history.doc.drawings.filter(d => !d.hidden).map(d => {
        const g = e.svg.querySelector(`[data-id="${d.id}"]`), p = e.project(d.points[0]);
        const handle = g.querySelector('[data-handle=p0]');
        return !handle || (Math.abs(Number(handle.getAttribute('cx')) - p.x) < .1 && Math.abs(Number(handle.getAttribute('cy')) - p.y) < .1);
      });
    });
    assert.ok(checks.every(Boolean));
    // Restore enough recent history for following pointer tests.
    await page.locator('#view-menu > summary').click(); await page.locator('#live').click();
  });
  await test('Timeframe, resize and reload preserve coordinates and Fibonacci template', async () => {
    const before = await documentState();
    await page.locator('#timeframes button').filter({ hasText: /^4H$/ }).click(); await waitMarket('BTCUSDT', '4H');
    assert.deepEqual(await documentState(), before);
    await assertNativeProjection();
    await page.setViewportSize({ width: 1200, height: 850 });
    await page.waitForFunction(() => document.querySelector('.drawing-overlay').getAttribute('width') === String(window.__alfaDebug.chart.timeScale().width()));
    await assertNativeProjection();
    assert.deepEqual(await documentState(), before);
    await page.reload(); await waitMarket('BTCUSDT', '4H');
    await page.locator('#timeframes button').filter({ hasText: /^1H$/ }).click(); await waitMarket('BTCUSDT', '1H');
    assert.deepEqual(await documentState(), before);
    await assertNativeProjection();
  });
  await test('Symbol isolation ETH/BTC and per-symbol undo stacks', async () => {
    const btc = await documentState();
    await page.locator('#symbol').selectOption('ETHUSDT'); await waitMarket('ETHUSDT', '1H');
    assert.equal(await count(), 0); assert.equal((await documentState()).templates.length, 0);
    assert.ok(await debug(() => window.__alfaDebug.drawings.templates.some(t => t.name === 'Browser verified')));
    await create('vertical', [[.5, .45]]);
    await page.locator('#symbol').selectOption('BTCUSDT'); await waitMarket('BTCUSDT', '1H');
    assert.deepEqual(await documentState(), btc);
    await page.locator('#symbol').selectOption('ETHUSDT'); await waitMarket('ETHUSDT', '1H');
    assert.equal(await count(), 1);
    await page.locator('#drawing-undo').click(); assert.equal(await count(), 0);
    await page.locator('#drawing-redo').click(); assert.equal(await count(), 1);
  });
  await test('Remaining tools: ray, rectangle, short 2.5R, ruler and editable text', async () => {
    await create('ray', [[.25, .65], [.6, .45]]);
    const ray = await lastDrawing();
    await handleDrag(ray.id, 'p1', 12, 10); assert.notDeepEqual((await lastDrawing()).points[1], ray.points[1]);
    const rect = await create('rectangle', [[.25, .25], [.7, .55]]);
    await handleDrag(rect.id, 'p1', 20, 15); assert.notDeepEqual((await lastDrawing()).points[1], rect.points[1]);
    await page.locator('#drawing-selection [aria-label="Çizim ayarları"]').click();
    const settings = page.locator('.drawing-settings-dialog[open]');
    await settings.getByRole('button', { name: 'Metin', exact: true }).click();
    await page.locator('#drawing-text').fill('Test bölgesi');
    await settings.getByRole('button', { name: 'Tamam' }).click();
    assert.equal(await page.locator(`[data-id="${rect.id}"] tspan`).textContent(), 'Test bölgesi');
    await page.locator('#drawing-selection [aria-label="Çizim ayarları"]').click();
    await settings.getByRole('button', { name: 'Metin', exact: true }).click();
    await page.locator('#drawing-text').fill('Vazgeçilen metin');
    await settings.getByRole('button', { name: 'İptal' }).click();
    assert.equal((await lastDrawing()).text, 'Test bölgesi');
    const short = await create('short', [[.3, .5], [.7, .35]]);
    assert.ok(short.points[1].price > short.points[0].price && short.target < short.points[0].price);
    assert.ok(Math.abs((short.points[0].price - short.target) / (short.points[1].price - short.points[0].price) - 2.5) < 1e-8);
    await handleDrag(short.id, 'stop', 0, -8); await handleDrag(short.id, 'target', 0, 8);
    const ruler = await create('ruler', [[.3, .4], [.6, .7]]);
    await handleDrag(ruler.id, 'p1', 15, -10); assert.notDeepEqual((await lastDrawing()).points[1], ruler.points[1]);
    const text = await create('text', [[.4, .4]]);
    const dialog = await page.locator('.drawing-settings-dialog[open]').boundingBox();
    const viewport = page.viewportSize();
    assert.ok(dialog && Math.abs(dialog.x + dialog.width / 2 - viewport.width / 2) < 3);
    assert.ok(Math.abs(dialog.y + dialog.height / 2 - viewport.height / 2) < 3);
    await page.locator('#drawing-text').fill('<script>not executable</script> Alfa');
    await page.locator('#drawing-font-size').fill('18');
    await page.locator('#drawing-settings button[type=submit]').click();
    assert.equal((await lastDrawing()).text, '<script>not executable</script> Alfa');
    assert.equal((await lastDrawing()).fontSize, 18);
    assert.ok(await page.locator(`[data-id="${text.id}"] text`).textContent());
  });
  await test('Hide/show, lock/unlock, copy, delete, undo/redo and Escape cancellation', async () => {
    const before = await count(), original = await lastDrawing();
    await page.locator('#drawing-manage').click();
    await page.locator('#drawing-hide').click();
    assert.equal(await page.locator(`[data-id="${original.id}"]`).count(), 0);
    await page.locator('#drawing-hide').click(); assert.equal(await page.locator(`[data-id="${original.id}"]`).count(), 1);
    await page.locator('#drawing-lock').click();
    assert.equal(await page.locator(`[data-id="${original.id}"] circle[data-handle]`).count(), 0);
    assert.equal(await page.locator('#drawing-remove').isDisabled(), true);
    await page.locator('#drawing-close').click();
    const lockedPoint = await debug(() => {
      const e = window.__alfaDebug.drawings, d = e.history.doc.drawings.at(-1), p = e.project(d.points[0]), r = e.host.getBoundingClientRect();
      return { x: r.x + p.x + 20, y: r.y + p.y - 3 };
    });
    await page.mouse.move(lockedPoint.x, lockedPoint.y); await page.mouse.down();
    await page.mouse.move(lockedPoint.x + 25, lockedPoint.y + 20, { steps: 5 }); await page.mouse.up();
    assert.deepEqual((await lastDrawing()).points, original.points);
    await page.locator('#drawing-manage').click();
    await page.locator('#drawing-lock').click();
    await page.locator('#drawing-copy').click(); assert.equal(await count(), before + 1);
    await page.locator('#drawing-remove').click(); assert.equal(await count(), before);
    await page.locator('#drawing-undo').click(); assert.equal(await count(), before + 1);
    await page.locator('#drawing-redo').click(); assert.equal(await count(), before);
    await page.locator('#drawing-close').click();
    await selectTool('trend'); await clickAt(.3, .6); await page.keyboard.press('Escape');
    assert.equal(await count(), before); assert.equal(await page.locator('#drawing-tools [data-tool=cursor]').getAttribute('aria-pressed'), 'true');
    const textPoint = await debug(() => {
      const e = window.__alfaDebug.drawings, d = e.history.doc.drawings.find(d => d.type === 'text'), p = e.project(d.points[0]), r = e.host.getBoundingClientRect();
      return { x: r.x + p.x + 30, y: r.y + p.y - 3 };
    });
    await page.locator('#drawing-tools [data-tool=delete]').click(); await page.mouse.click(textPoint.x, textPoint.y);
    assert.equal(await count(), before - 1);
    await page.keyboard.press('Control+z'); assert.equal(await count(), before);
    await page.keyboard.press('Control+Shift+z'); assert.equal(await count(), before - 1);
  });
  await test('Escape clears drawing selection and the selection toolbar', async () => {
    const fresh = await create('horizontal', [[.42, .58]]);
    const before = await debug(() => ({ ids: [...window.__alfaDebug.drawings.selection],
      primary: window.__alfaDebug.drawings.primary, toolbarHidden: document.getElementById('drawing-selection')?.hidden }));
    assert.deepEqual(before.ids, [fresh.id]);
    assert.equal(before.primary, fresh.id);
    assert.equal(before.toolbarHidden, false);
    await page.keyboard.press('Escape');
    const after = await debug(() => ({ ids: [...window.__alfaDebug.drawings.selection],
      primary: window.__alfaDebug.drawings.primary, toolbarHidden: document.getElementById('drawing-selection')?.hidden,
      tool: window.__alfaDebug.drawings.tool }));
    assert.deepEqual(after.ids, []);
    assert.equal(after.primary, null);
    assert.equal(after.toolbarHidden, true);
    assert.equal(after.tool, 'cursor');
    await page.locator('#drawing-undo').click();
  });
  await test('Right-click actions on a multi-selection match the menu label', async () => {
    const beforeCount = await count();
    // Two fresh horizontal lines: their hit spans the full plot at a stable
    // mid-height y, so the right-click target cannot land on an older drawing.
    const a = await create('horizontal', [[.3, .34]]);
    const b = await create('horizontal', [[.3, .66]]);
    const ids = [a.id, b.id];
    await page.keyboard.press('Escape');
    await page.keyboard.down('Control');
    for (const id of ids) {
      const hit = await svgPoint({ id, selector: 'line.drawing-hit' });
      await page.mouse.click(hit.x, hit.y);
    }
    await page.keyboard.up('Control');
    const selected = await debug(() => [...window.__alfaDebug.drawings.selection]);
    assert.equal(selected.length, 2, JSON.stringify(selected));
    // b is rendered last, so it is the topmost [data-id] at its own midpoint.
    const point = await svgPoint({ id: b.id, selector: 'line.drawing-hit' });
    assert.ok(point.found && Number.isFinite(point.x) && Number.isFinite(point.y), JSON.stringify(point));
    await page.mouse.click(point.x, point.y, { button: 'right' });
    const labels = await page.locator('.chart-context-menu button').allTextContents();
    assert.ok(labels.some(text => text.includes('2 seçili çizimi gizle')), JSON.stringify(labels));
    await page.locator('.chart-context-menu button', { hasText: '2 seçili çizimi gizle' }).click();
    const hidden = await debug(targets => window.__alfaDebug.drawings.history.doc.drawings
      .filter(d => targets.includes(d.id)).map(d => d.hidden), ids);
    assert.deepEqual(hidden, [true, true]);
    await page.keyboard.press('Control+z');
    const restored = await debug(targets => window.__alfaDebug.drawings.history.doc.drawings
      .filter(d => targets.includes(d.id)).map(d => d.hidden), ids);
    assert.deepEqual(restored, [false, false]);
    // Remove the two seeded drawings so later tests see the original document.
    await page.keyboard.press('Control+z');
    await page.keyboard.press('Control+z');
    assert.equal(await count(), beforeCount);
  });
  await test('Line chart preserves drawings, crosshair, live data and mobile layout', async () => {
    const before = await documentState();
    await page.locator('#chart-type').selectOption('line');
    assert.deepEqual(await documentState(), before);
    await assertNativeProjection('ray');
    await page.setViewportSize({ width: 390, height: 844 });
    const layout = await debug(() => ({ overflow: document.documentElement.scrollWidth > innerWidth, h: document.getElementById('chart').clientHeight }));
    assert.equal(layout.overflow, false); assert.ok(layout.h > 200);
    const r = await plot();
    await page.mouse.move(r.x + r.width * .5, r.y + r.height * .8);
    assert.match(await page.locator('#connection').textContent(), /Canlı/);
  });
  await test('Right-click chart actions coexist with drawings and reset stays non-destructive', async () => {
    await page.setViewportSize({ width: 1440, height: 950 });
    await page.waitForFunction(() => document.getElementById('chart').clientWidth > 600);
    const before = await debug(() => ({
      drawings: window.__alfaDebug.drawings.history.doc.drawings.length,
      indicators: window.__alfaDebug.indicators.items.length,
    }));
    assert.ok(before.drawings > 0);
    const r = await plot();
    await page.mouse.click(r.x + r.width * .5, r.y + r.height * .5, { button: 'right' });
    const labels = await page.locator('.chart-context-menu button').allTextContents();
    assert.match(labels[0], /Grafik görünümü sıfırla/, 'reset-view must be the first menu row');
    assert.match(labels[1], /Alarm/);
    for (const expected of ['Grafik görünümü sıfırla', 'Görünümü sığdır', 'Son muma dön', 'Sade mod', 'Ekran görüntüsü indir']) {
      assert.ok(labels.some(text => text.includes(expected)), expected);
    }
    await page.locator('.chart-context-menu button').filter({ hasText: 'Grafik görünümü sıfırla' }).click();
    assert.equal(await page.locator('.chart-context-menu').count(), 0);
    assert.deepEqual(await debug(() => ({
      drawings: window.__alfaDebug.drawings.history.doc.drawings.length,
      indicators: window.__alfaDebug.indicators.items.length,
    })), before);
  });
  await test('Touchscreen taps create a horizontal line and two-point trend', async () => {
    const touchContext = await browser.newContext({ viewport: { width: 430, height: 900 }, hasTouch: true, isMobile: true });
    const touch = await touchContext.newPage();
    try {
      await touch.goto(origin + '/alfa-charts.html?debug=1');
      await touch.waitForFunction(() => window.__alfaDebug?.ready && window.__alfaDebug.drawings.ready, null, { timeout: 40000 });
      const r = await touch.evaluate(() => {
        const e = window.__alfaDebug.drawings, b = e.host.getBoundingClientRect(); return { x: b.x, y: b.y, ...e.dimensions() };
      });
      await selectTool('horizontal', touch, true);
      await touch.touchscreen.tap(r.x + r.width * .3, r.y + r.height * .5);
      assert.equal(await touch.evaluate(() => window.__alfaDebug.drawings.history.doc.drawings.length), 1);
      await selectTool('trend', touch, true);
      await touch.touchscreen.tap(r.x + r.width * .2, r.y + r.height * .65);
      await touch.touchscreen.tap(r.x + r.width * .7, r.y + r.height * .35);
      assert.equal(await touch.evaluate(() => window.__alfaDebug.drawings.history.doc.drawings.length), 2);
      const d = await touch.evaluate(() => window.__alfaDebug.drawings.history.doc.drawings.at(-1));
      assert.ok(d.points[1].time > d.points[0].time);
    } finally { await touchContext.close(); }
  });
  await test('Brush stays armed after a stroke and a single tap', async () => {
    const before = await count();
    await selectTool('brush');
    const r = await plot();
    await page.mouse.move(r.x + r.width * .18, r.y + r.height * .52);
    await page.mouse.down();
    await page.mouse.move(r.x + r.width * .42, r.y + r.height * .64, { steps: 12 });
    await page.mouse.up();
    await page.waitForFunction(n => window.__alfaDebug.drawings.history.doc.drawings.length === n, before + 1);
    assert.equal(await debug(() => window.__alfaDebug.drawings.tool), 'brush');
    assert.equal(await page.locator('#drawing-tools [data-tool=brush]').getAttribute('aria-pressed'), 'true');

    // A single tap with the brush finishes the draft without adding a point.
    await page.mouse.click(r.x + r.width * .55, r.y + r.height * .44);
    await page.waitForTimeout(150);
    assert.equal(await count(), before + 1, 'a single brush tap must not add a drawing');
    assert.equal(await debug(() => window.__alfaDebug.drawings.tool), 'brush', 'brush must stay armed after a single tap');
    await page.mouse.click(r.x + r.width * .55, r.y + r.height * .44, { button: 'right' });
    assert.equal(await debug(() => window.__alfaDebug.drawings.tool), 'cursor', 'right-click exits the brush');
    await page.keyboard.press('Escape');
  });
  await test('Drawings visibility toggle persists across reload', async () => {
    const reloadReady = async () => {
      const title = (await page.locator('#market-title').textContent()).trim();
      await page.reload();
      await page.waitForFunction(value => window.__alfaDebug?.ready && window.__alfaDebug.drawings.ready &&
        document.getElementById('market-title')?.textContent.trim() === value, title, { timeout: 45000 });
    };
    await page.evaluate(() => localStorage.setItem('alfa-drawings-visible:v1', '1'));
    await reloadReady();
    assert.equal(await page.getAttribute('#drawings-toggle', 'aria-pressed'), 'true');
    await page.click('#drawings-toggle');
    assert.equal(await page.evaluate(() => localStorage.getItem('alfa-drawings-visible:v1')), '0');
    assert.equal(await page.getAttribute('#drawings-toggle', 'aria-pressed'), 'false');
    assert.equal(await page.evaluate(() => window.__alfaDebug.drawings.svg.style.display), 'none');
    await reloadReady();
    assert.equal(await page.getAttribute('#drawings-toggle', 'aria-pressed'), 'false');
    assert.equal(await page.evaluate(() => window.__alfaDebug.drawings.svg.style.display), 'none');
    await page.click('#drawings-toggle');
    assert.equal(await page.evaluate(() => localStorage.getItem('alfa-drawings-visible:v1')), '1');
    assert.equal(await page.evaluate(() => window.__alfaDebug.drawings.svg.style.display), '');
  });
  await test('Rectangle style, moved action bar and watchlist action survive normal chart use', async () => {
    const rectangle = await create('rectangle', [[.27, .35], [.41, .52]]);
    await page.getByRole('button', { name: 'Çizim ayarları', exact: true }).click();
    await page.locator('#drawing-color').fill('#ff9800');
    await page.locator('#drawing-width').selectOption('4');
    await page.locator('#drawing-line-style').selectOption('dotted');
    await page.locator('#drawing-fill-color').fill('#2962ff');
    await page.locator('#drawing-fill-opacity').fill('0.35');
    await page.locator('#drawing-settings button[type=submit]').click();
    const grip = page.locator('.drawing-selection-grip');
    const start = await grip.boundingBox();
    await page.mouse.move(start.x + 8, start.y + 10);
    await page.mouse.down();
    await page.mouse.move(start.x + 110, start.y + 55, { steps: 8 });
    await page.mouse.up();
    const moved = await grip.boundingBox();
    assert.ok(moved.x > start.x + 80 && moved.y > start.y + 30);
    await page.reload();
    await page.waitForFunction(id => window.__alfaDebug?.ready && window.__alfaDebug.drawings.history.doc.drawings.some(d => d.id === id), rectangle.id);
    const styled = await create('rectangle', [[.62, .30], [.71, .43]]);
    assert.deepEqual([styled.color, styled.width, styled.lineStyle, styled.fillColor, styled.fillOpacity], ['#ff9800', 4, 'dotted', '#2962ff', .35]);
    const border = page.locator(`[data-id="${styled.id}"] rect.drawing-area`);
    assert.equal(await border.getAttribute('stroke-width'), '4');
    assert.equal(await border.getAttribute('stroke-dasharray'), '2 5');
    const restored = await grip.boundingBox();
    assert.ok(Math.abs(restored.x - moved.x) < 2 && Math.abs(restored.y - moved.y) < 2);
    assert.equal(await page.locator('#chart-palette-open').count(), 0);
    const point = await plot();
    const openMenu = () => page.mouse.click(point.x + point.width * .75, point.y + point.height * .6, { button: 'right' });
    await openMenu();
    const add = page.getByRole('button', { name: 'İzleme listesine ekle', exact: true });
    if (await add.isEnabled()) {
      await add.click();
      await openMenu();
    }
    assert.equal(await add.isDisabled(), true);
    await page.getByRole('button', { name: /Grafik ayarları/ }).click();
    assert.equal(await page.locator('#chart-settings-form [name=background]').count(), 1);
  });
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ passed: results.length, tests: results, pageErrors: errors, persistence: 'Guest/local only; authenticated live database NOT verified' }, null, 2));
  if (arg('screenshot')) await page.screenshot({ path: arg('screenshot') });
} catch (error) {
  console.error('FAIL', error.stack, '\nCompleted:', results.map(r => r.name), '\nPage errors:', errors);
  if (arg('screenshot')) await page.screenshot({ path: arg('screenshot') });
  process.exitCode = 1;
} finally { await browser.close(); }
