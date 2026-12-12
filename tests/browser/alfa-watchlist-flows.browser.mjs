// Real Chromium assertions for TradingView-style watchlist row actions,
// list switching, symbol search and multi-chart handoff. Guest/local only.
// node tests/browser/alfa-watchlist-flows.browser.mjs --playwright=<path> --url=http://127.0.0.1:8832
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import path from 'node:path';

const arg = key => process.argv.find(s => s.startsWith(`--${key}=`))?.split('=').slice(1).join('=');
const { chromium } = await import(pathToFileURL(path.resolve(arg('playwright') || 'node_modules/playwright/index.mjs')));
const browser = await chromium.launch({ executablePath: arg('chrome') || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 950 }, serviceWorkers: 'block' });
await context.addInitScript(() => {
  if (!/^https?:$/.test(location.protocol)) return;
  if (sessionStorage.getItem('__watchlistFlowsSeed')) return;
  localStorage.setItem('alfa-watchlist:v1:guest', JSON.stringify({
    version: 2, name: 'İzleme listesi', symbols: ['BTCUSDT', 'ETHUSDT'], activeListId: 'main',
    lists: [
      { id: 'main', name: 'Spot ana', symbols: ['BTCUSDT', 'ETHUSDT'], color: '#7da4ff', collapsed: false,
        sections: [{ id: 'trend', name: 'Trend', symbols: ['BTCUSDT'] }] },
      { id: 'fx', name: 'Forex', symbols: ['FX:EURUSD', 'FX:XAUUSD'], color: '#d5b16a', collapsed: false }
    ]
  }));
  localStorage.setItem('alfa-watchlist:tv-migrated:v1:guest', '1');
  sessionStorage.setItem('__watchlistFlowsSeed', '1');
});
const page = await context.newPage(), errors = [], results = [];
page.on('pageerror', e => errors.push(e.message));
const origin = arg('url') || 'http://127.0.0.1:4181';
const debug = (fn, value) => page.evaluate(fn, value);
const state = () => debug(() => {
  const w = window.__alfaDebug.watchlist;
  return {
    doc: structuredClone(w.doc), symbols: [...w.symbols], all: w.allSymbols(),
    active: w.doc.activeListId, symbol: window.__alfaDebug.symbol,
    multi: window.__alfaDebug.multiState,
    title: document.getElementById('watchlist-title')?.textContent,
    count: document.getElementById('watch-count')?.textContent,
    rows: [...document.querySelectorAll('#watch-rows [data-symbol]')].map(n => n.dataset.symbol)
  };
});
const ready = () => page.waitForFunction(() => window.__alfaDebug?.ready && window.__alfaDebug.drawings.ready &&
  document.querySelector('#chart-loading')?.hidden === true, null, { timeout: 45000 });
const test = async (name, fn) => { await fn(); results.push(name); console.log('PASS', name); };
const row = ref => page.locator(`#watch-rows [data-symbol="${ref}"]`);
const openRowMenu = async ref => {
  await row(ref).click({ button: 'right' });
  await page.waitForFunction(() => document.getElementById('watch-context-menu')?.contains(document.querySelector('[data-watch-action="open"]')), null, { timeout: 5000 });
};
const resetSinglePane = async () => {
  await debug(() => {
    const m = window.__alfaDebug.multiChart;
    for (const pane of [...m.state.panes].slice(1)) m.removePane(pane.id);
    m.state.panes[0].symbol = 'BTCUSDT';
    m.state.panes[0].interval = window.__alfaDebug.interval;
    m.state.active = m.state.panes[0].id;
    m.state.layout = 1;
  });
  await page.waitForFunction(() => window.__alfaDebug.multiState.panes.length === 1 &&
    window.__alfaDebug.multiState.panes[0].symbol === 'BTCUSDT', null, { timeout: 5000 });
};
const waitSymbol = symbol => page.waitForFunction(value => window.__alfaDebug.symbol === value, symbol, { timeout: 15000 });

try {
  await page.goto(origin + '/alfa-charts.html?debug=1&symbol=BTCUSDT');
  await ready();

  await test('watchlist lists switch and persist the active list without losing refs', async () => {
    const initial = await state();
    assert.equal(initial.active, 'main');
    assert.deepEqual(initial.rows, ['BTCUSDT', 'ETHUSDT']);
    assert.equal(initial.count, '2');
    assert.match(initial.title, /Spot ana/);
    await page.selectOption('#watch-list', 'fx');
    await page.waitForFunction(() => window.__alfaDebug.watchlist.doc.activeListId === 'fx', null, { timeout: 5000 });
    const fx = await state();
    assert.deepEqual(fx.rows, ['FX:EURUSD', 'FX:XAUUSD']);
    assert.equal(fx.count, '2');
    assert.match(fx.title, /Forex/);
    assert.deepEqual(fx.all, ['BTCUSDT', 'ETHUSDT', 'FX:EURUSD', 'FX:XAUUSD']);
    await page.reload(); await ready();
    const restored = await state();
    assert.equal(restored.active, 'fx');
    assert.deepEqual(restored.rows, ['FX:EURUSD', 'FX:XAUUSD']);
    await page.selectOption('#watch-list', 'main');
    await page.waitForFunction(() => window.__alfaDebug.watchlist.doc.activeListId === 'main', null, { timeout: 5000 });
  });

  await test('watchlist filter narrows visible rows without mutating stored symbols', async () => {
    await page.fill('#watch-filter', 'eth');
    await page.waitForFunction(() => [...document.querySelectorAll('#watch-rows [data-symbol]')].map(n => n.dataset.symbol).join() === 'ETHUSDT', null, { timeout: 5000 });
    const filtered = await state();
    assert.deepEqual(filtered.rows, ['ETHUSDT']);
    assert.deepEqual(filtered.symbols, ['BTCUSDT', 'ETHUSDT']);
    await page.fill('#watch-filter', '');
    await page.waitForFunction(() => document.querySelectorAll('#watch-rows [data-symbol]').length === 2, null, { timeout: 5000 });
  });

  await test('row context menu assigns a symbol to a section', async () => {
    await openRowMenu('ETHUSDT');
    await page.click('#watch-context-menu [data-watch-action="section:trend"]');
    await page.waitForFunction(() => window.__alfaDebug.watchlist.doc.lists.find(l => l.id === 'main').sections[0].symbols.includes('ETHUSDT'), null, { timeout: 5000 });
    const moved = await state();
    assert.deepEqual(moved.doc.lists.find(l => l.id === 'main').sections[0].symbols, ['BTCUSDT', 'ETHUSDT']);
    assert.equal(await page.locator('#watch-context-menu').count(), 0);
    await page.reload(); await ready();
    const restored = await state();
    assert.deepEqual(restored.doc.lists.find(l => l.id === 'main').sections[0].symbols, ['BTCUSDT', 'ETHUSDT']);
  });

  await test('TV columns: last price, absolute change and percent change; no star or grip buttons', async () => {
    const head = (await page.locator('.watch-columns span').allTextContents()).join(' ').replace(/\s+/g, ' ').trim();
    assert.match(head, /Sembol/);
    assert.match(head, /Son/);
    assert.match(head, /Değ/);
    assert.match(head, /Değ%/);
    assert.equal(await page.locator('[data-watch-star]').count(), 0, 'row favorite star stays removed');
    assert.equal(await page.locator('[data-watch-row-menu]').count(), 0, 'row grip handle stays removed');
    await page.waitForFunction(() => {
      const cell = document.querySelector('[data-watch-abschange="BTCUSDT"]');
      return cell && cell.textContent !== '—' && cell.textContent.length > 0;
    }, null, { timeout: 9000 });
    const cell = await page.locator('[data-watch-abschange="BTCUSDT"]').textContent();
    assert.match(cell, /[0-9]/, 'absolute change must be painted from quote data');
    const columns = await page.evaluate(() => {
      const watch = window.__alfaDebug.watchlist;
      watch.quotes.set('BTCUSDT', { price: 1710508956967, changeAbs: -1206090909, change: -2.31 });
      watch.paintQuotes();
      const price = document.querySelector('[data-watch-price="BTCUSDT"]');
      const change = document.querySelector('[data-watch-abschange="BTCUSDT"]');
      const percent = document.querySelector('[data-watch-change="BTCUSDT"]');
      return {
        fits: price.getBoundingClientRect().right <= change.getBoundingClientRect().left &&
          change.getBoundingClientRect().right <= percent.getBoundingClientRect().left,
        horizontalOverflow: document.getElementById('watchlist').scrollWidth - document.getElementById('watchlist').clientWidth,
        price: price.textContent, title: price.title
      };
    });
    assert.equal(columns.fits, true, 'wide prices and signed changes stay in distinct columns');
    assert.ok(columns.horizontalOverflow <= 1, 'watchlist needs no horizontal scrollbar');
    assert.ok(columns.price.length < columns.title.split(' · ')[0].length, 'large values are abbreviated without losing full price');
  });

  await test('panel left-edge splitter drags the watchlist wider and persists', async () => {
    const handle = await page.locator('#watchlist-resize').boundingBox();
    assert.ok(handle, 'splitter must have geometry');
    const beforeW = await page.evaluate(() => document.querySelector('#watchlist').getBoundingClientRect().width);
    await page.mouse.move(handle.x + 2, handle.y + 200);
    await page.mouse.down();
    await page.mouse.move(handle.x - 90, handle.y + 200, { steps: 8 });
    await page.mouse.up();
    await page.waitForFunction(w => document.querySelector('#watchlist').getBoundingClientRect().width > w + 40, beforeW, { timeout: 4000 });
    assert.match(await page.evaluate(() => localStorage.getItem('alfa-watch-width:v1') || ''), /^\d+px$/);
  });

  await test('press-drag reorders watchlist rows and persists the new order', async () => {
    const from = await row('ETHUSDT').boundingBox();
    const to = await row('BTCUSDT').boundingBox();
    assert.ok(from && to, 'both rows must have geometry');
    await page.mouse.move(from.x + 40, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(from.x + 40, from.y + from.height / 2 + 14, { steps: 5 });
    await page.mouse.move(to.x + 40, to.y + 4, { steps: 12 });
    await page.mouse.up();
    await page.waitForFunction(() => window.__alfaDebug.watchlist.symbols[0] === 'ETHUSDT', null, { timeout: 5000 });
    const dragged = await state();
    assert.deepEqual(dragged.rows, ['ETHUSDT', 'BTCUSDT']);
    assert.equal(dragged.symbol, 'BTCUSDT', 'dragging a row must not switch the chart');
    await page.reload(); await ready();
    assert.deepEqual((await state()).rows, ['ETHUSDT', 'BTCUSDT'], 'drag order must survive reload');
  });

  await test('hover reveals the row delete button and removing keeps the chart', async () => {
    await debug(() => window.__alfaDebug.watchlist.add('BNBUSDT'));
    await page.waitForFunction(() => window.__alfaDebug.watchlist.allSymbols().includes('BNBUSDT'), null, { timeout: 5000 });
    await row('BNBUSDT').hover();
    await page.waitForTimeout(150);
    const del = await page.locator('[data-watch-remove="BNBUSDT"]').evaluate(b => ({
      opacity: getComputedStyle(b).opacity, label: b.getAttribute('aria-label')
    }));
    assert.equal(del.opacity, '1', 'delete button must appear on row hover');
    assert.match(del.label, /BNBUSDT/);
    await page.click('[data-watch-remove="BNBUSDT"]');
    await page.waitForFunction(() => !window.__alfaDebug.watchlist.allSymbols().includes('BNBUSDT'), null, { timeout: 5000 });
    assert.equal((await state()).symbol, 'BTCUSDT', 'deleting a row must not switch the chart');
  });

  await test('row context menu open switches the live chart symbol', async () => {
    assert.equal((await state()).symbol, 'BTCUSDT');
    await openRowMenu('ETHUSDT');
    await page.click('#watch-context-menu [data-watch-action="open"]');
    await waitSymbol('ETHUSDT');
    const opened = await state();
    assert.equal(await row('ETHUSDT').getAttribute('aria-pressed'), 'true');
    assert.equal(await row('BTCUSDT').getAttribute('aria-pressed'), 'false');
    assert.equal(opened.doc.activeListId, 'main');
    await debug(() => window.__alfaDebug.watchlist.select('BTCUSDT'));
    await waitSymbol('BTCUSDT');
  });

  await test('single-mode watchlist row click replaces the active pane instead of adding a tab', async () => {
    await resetSinglePane();
    await debug(() => window.__alfaDebug.multiChart.setOpen(false));
    assert.equal((await state()).multi.panes.length, 1);
    assert.equal((await state()).symbol, 'BTCUSDT');
    await row('ETHUSDT').click();
    await waitSymbol('ETHUSDT');
    const clicked = await state();
    assert.equal(clicked.symbol, 'ETHUSDT');
    assert.equal(clicked.multi.open, false);
    assert.equal(clicked.multi.panes.length, 1, 'watchlist click must not append a chart tab');
    assert.equal(clicked.multi.panes[0].symbol, 'ETHUSDT');
    assert.equal(await page.locator('#chart-tabs').count(), 0, 'toolbar keeps no duplicate symbol tab');
    await debug(() => window.__alfaDebug.watchlist.select('BTCUSDT'));
    await waitSymbol('BTCUSDT');
  });

  await test('row context menu split opens a new multi-chart pane', async () => {
    await resetSinglePane();
    await openRowMenu('ETHUSDT');
    await page.click('#watch-context-menu [data-watch-action="split"]');
    await page.waitForFunction(() => window.__alfaDebug.multiState.open && window.__alfaDebug.multiState.panes.length === 2, null, { timeout: 8000 });
    const split = await state();
    assert.deepEqual(split.multi.panes.map(p => p.symbol), ['BTCUSDT', 'ETHUSDT']);
    assert.equal(split.multi.panes.find(p => p.id === split.multi.active)?.symbol, 'ETHUSDT');
    assert.equal(await page.locator('#multi-chart').isVisible(), true);
  });

  await test('row context menu transfer changes the active pane without adding one', async () => {
    await resetSinglePane();
    await debug(() => window.__alfaDebug.multiChart.setOpen(true));
    await openRowMenu('ETHUSDT');
    await page.click('#watch-context-menu [data-watch-action="transfer"]');
    await page.waitForFunction(() => window.__alfaDebug.multiState.panes.find(p => p.id === window.__alfaDebug.multiState.active)?.symbol === 'ETHUSDT', null, { timeout: 8000 });
    const transferred = await state();
    assert.equal(transferred.multi.panes.length, 1);
    assert.equal(transferred.symbol, 'BTCUSDT', 'transfer must not silently replace the main chart symbol');
    assert.equal(await page.locator('#multi-chart').isVisible(), true);
  });

  await test('symbol search picker filters, adds and opens a non-Spot ref with its identity intact', async () => {
    await debug(() => window.__alfaDebug.multiChart.setOpen(false));
    await page.click('#watch-add');
    await page.waitForFunction(() => document.getElementById('symbol-query') && document.querySelectorAll('#symbol-results .symbol-result').length > 0, null, { timeout: 10000 });
    await page.selectOption('#symbol-venue', 'OANDA');
    await page.fill('#symbol-query', 'XAG');
    await page.waitForFunction(() => [...document.querySelectorAll('#symbol-results [data-open-symbol]')]
      .some(n => n.dataset.openSymbol === 'OANDA:XAGUSD'), null, { timeout: 8000 });
    const refs = await page.locator('#symbol-results [data-open-symbol]').evaluateAll(nodes => nodes.map(n => n.dataset.openSymbol));
    assert.ok(refs.length > 0);
    assert.ok(refs.every(ref => ref.includes('XAG')), refs.join(','));
    await page.click('#symbol-results [data-add-symbol="OANDA:XAGUSD"]');
    await page.waitForFunction(() => window.__alfaDebug.watchlist.allSymbols().includes('OANDA:XAGUSD'), null, { timeout: 5000 });
    assert.equal(await page.locator('#symbol-results [data-add-symbol="OANDA:XAGUSD"]').isDisabled(), true);
    await page.click('#symbol-results [data-open-symbol="OANDA:XAGUSD"]');
    await waitSymbol('OANDA:XAGUSD');
    const opened = await state();
    assert.equal(opened.doc.activeListId, 'main');
    assert.ok(opened.all.includes('OANDA:XAGUSD'));
    assert.equal(await page.locator('.symbol-dialog').count(), 0);
  });

  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ passed: results.length, tests: results, pageErrors: errors,
    persistence: 'Guest/local only; authenticated cloud sync NOT verified' }, null, 2));
} catch (error) {
  console.error('FAIL', error.stack, '\nCompleted:', results, '\nPage errors:', errors);
  process.exitCode = 1;
} finally { await browser.close(); }
