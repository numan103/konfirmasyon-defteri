// UX Polish 3 regression suite: chart-first watchlist and symbol search.
// Anonymous guest/local storage only; no production writes or credentials.
// node tests/browser/alfa-watchlist-ux.browser.mjs --url=http://127.0.0.1:8832 --playwright=<path> --shots=<dir>
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const arg = key => process.argv.find(s => s.startsWith(`--${key}=`))?.split('=').slice(1).join('=');
const origin = arg('url');
assert.ok(origin && /^https?:\/\//.test(origin), '--url=http(s)://<origin> is required');
const shotDir = path.resolve(arg('shots') || '.qa-reports/ux-polish3');
fs.mkdirSync(shotDir, { recursive: true });
const { chromium, devices } = await import(pathToFileURL(path.resolve(arg('playwright') || 'node_modules/playwright/index.mjs')));
const browser = await chromium.launch({
  executablePath: arg('chrome') || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true
});
const errors = [], results = [];
const test = async (name, fn) => { await fn(); results.push(name); console.log('PASS', name); };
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
const boxes = (page, selectors) => page.evaluate(list => list.map(selector => {
  const el = document.querySelector(selector), r = el?.getBoundingClientRect(), cs = el ? getComputedStyle(el) : null;
  return { selector, x: Math.round(r?.x || 0), y: Math.round(r?.y || 0), w: Math.round(r?.width || 0),
    h: Math.round(r?.height || 0), bottom: Math.round(r?.bottom || 0), top: Math.round(r?.top || 0),
    display: cs?.display || 'missing',
    visible: !!el && el.getClientRects().length > 0 && cs?.display !== 'none' && cs?.visibility !== 'hidden' };
}), selectors);
const targets = (label, items, min = 44) => {
  for (const item of items) {
    assert.notEqual(item.display, 'missing', `${label}: missing ${item.selector}`);
    assert.equal(item.visible, true, `${label}: not visible ${item.selector}`);
    assert.ok(item.w >= min && item.h >= min, `${label}: small target ${item.selector} ${item.w}x${item.h}`);
  }
};
const pickerLayout = page => page.evaluate(() => {
  const rect = el => {
    if (!el) return null;
    const b = el.getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), left: Math.round(b.left), right: Math.round(b.right) };
  };
  const dialog = document.querySelector('.symbol-dialog');
  const content = document.querySelector('.symbol-dialog .dialog-content');
  const results = document.querySelector('#symbol-results');
  const note = [...document.querySelectorAll('.symbol-dialog .menu-note')].at(-1);
  return {
    viewport: { w: innerWidth, h: innerHeight },
    dialog: rect(dialog), content: rect(content), results: rect(results), note: rect(note),
    contentScrollable: content ? content.scrollHeight > content.clientHeight + 1 : false,
    resultsScrollable: results ? results.scrollHeight > results.clientHeight + 1 : false
  };
});
const assertPickerLayout = (label, m) => {
  assert.ok(m.dialog && m.content && m.results && m.note, `${label}: picker geometry incomplete`);
  assert.ok(m.dialog.top >= 0 && m.dialog.left >= 0 && m.dialog.bottom <= m.viewport.h + 1 &&
    m.dialog.right <= m.viewport.w + 1, `${label}: dialog outside viewport ${JSON.stringify(m)}`);
  assert.equal(m.resultsScrollable, true, `${label}: result list must scroll inside itself`);
  assert.ok(m.note.bottom <= m.content.bottom + 1, `${label}: footer outside scroll content ${JSON.stringify(m)}`);
  assert.ok(m.note.bottom <= m.dialog.bottom + 1, `${label}: footer outside dialog ${JSON.stringify(m)}`);
  assert.ok(m.note.bottom <= m.viewport.h + 1, `${label}: footer outside viewport ${JSON.stringify(m)}`);
};
const openPhoneWatchlist = async page => {
  await page.click('#mobile-menu-open');
  await page.waitForFunction(() => document.body.classList.contains('menu-open'), null, { timeout: 5000 });
  await page.click('#menu-watchlist');
  await page.waitForFunction(() => document.querySelector('.workspace')?.classList.contains('no-list') === false &&
    document.querySelectorAll('#watch-rows [data-symbol]').length > 0, null, { timeout: 8000 });
};

const desktopContext = await seeded({ viewport: { width: 1440, height: 900 } });
const desktop = await desktopContext.newPage();
desktop.on('pageerror', error => errors.push(`desktop: ${error.message}`));

try {
  await desktop.goto(`${origin}/alfa-charts.html?debug=1&symbol=BTCUSDT&interval=15m`, { waitUntil: 'domcontentloaded' });
  await ready(desktop);

  await test('desktop symbol search is compact, grouped and separated', async () => {
    await desktop.click('#watch-add');
    await desktop.waitForSelector('#symbol-query', { state: 'visible', timeout: 5000 });
    await desktop.waitForFunction(() => document.querySelectorAll('#symbol-results .symbol-result').length > 0,
      null, { timeout: 10000 });
    assertPickerLayout('1440x900 picker', await pickerLayout(desktop));
    const metrics = await desktop.evaluate(() => {
      const box = document.querySelector('.symbol-dialog .dialog-content').getBoundingClientRect();
      return { w: Math.round(box.width), h: Math.round(box.height), vh: innerHeight,
        focused: document.activeElement?.id };
    });
    assert.ok(metrics.w <= 580, `search dialog too wide: ${metrics.w}px`);
    assert.ok(metrics.h <= metrics.vh * 0.7, `search dialog too tall: ${metrics.h}px / ${metrics.vh}px`);
    assert.equal(metrics.focused, 'symbol-query', 'search must be the primary focused control');

    const groups = await desktop.evaluate(() => ({
      hasGroups: !!document.querySelector('.symbol-filter-groups'),
      text: document.querySelector('.symbol-filter-groups')?.textContent.replace(/\s+/g, ' ').trim() || '',
      grouped: ['#symbol-venue', '#symbol-quote'].every(id => document.querySelector('.symbol-filter-groups')?.contains(document.querySelector(id)))
    }));
    assert.equal(groups.hasGroups, true, 'filters must be grouped');
    assert.equal(groups.grouped, true, 'venue and quote controls must live inside the filter group');
    for (const label of ['Filtreler', 'Borsa', 'Karşılık']) assert.ok(groups.text.includes(label), `missing filter label: ${label}`);

    const quick = await desktop.locator('.symbol-quick [data-quick-symbol]').evaluateAll(nodes => nodes.map(n => n.dataset.quickSymbol));
    assert.ok(quick.includes('BTCUSDT'), 'active symbol must be offered as quick access');
    assert.ok(quick.includes('ETHUSDT'), 'favorited watchlist symbol must be offered as quick access');
    assert.equal(await desktop.evaluate(() => Object.keys(localStorage).some(k => /recen/i.test(k))), false,
      'quick access must not introduce a new persisted recents schema');

    const columns = await desktop.evaluate(() => {
      const row = document.querySelector('#symbol-results .symbol-result');
      return { symbol: row?.querySelector('[data-result-symbol]')?.textContent.trim() || '',
        venue: row?.querySelector('[data-result-venue]')?.textContent.trim() || '',
        market: row?.querySelector('[data-result-market]')?.textContent.trim() || '' };
    });
    assert.ok(columns.symbol && columns.venue && columns.market, `result columns missing: ${JSON.stringify(columns)}`);

    await desktop.fill('#symbol-query', 'FAKE:NOPE');
    await desktop.waitForFunction(() => document.querySelectorAll('#symbol-results .symbol-result').length === 0, null, { timeout: 5000 });
    assert.match(await desktop.locator('#symbol-results').textContent(), /desteklen|eşleşen/i,
      'unsupported input must not be presented as a supported result');

    await desktop.fill('#symbol-query', 'XAU');
    await desktop.selectOption('#symbol-venue', 'FX');
    await desktop.selectOption('#symbol-quote', 'TRY');
    await desktop.click('#symbols-close');
    await desktop.waitForFunction(() => !document.querySelector('dialog[open].symbol-dialog'));
    await desktop.click('#watch-add');
    await desktop.waitForSelector('#symbol-query', { state: 'visible' });
    assert.deepEqual(await desktop.evaluate(() => ({
      query: document.getElementById('symbol-query').value, venue: document.getElementById('symbol-venue').value,
      quote: document.getElementById('symbol-quote').value
    })), { query: 'XAU', venue: 'FX', quote: 'TRY' });
    await desktop.click('#symbols-close');
    await desktop.waitForFunction(() => !document.querySelector('dialog[open]'));
  });

  await test('desktop watchlist has hierarchy, separated row actions and secondary menu', async () => {
    const widths = await desktop.evaluate(() => ({ chart: Math.round(document.getElementById('chart').getBoundingClientRect().width),
      watch: Math.round(document.getElementById('watchlist').getBoundingClientRect().width) }));
    assert.ok(widths.chart >= 1210 && widths.watch <= 220, `right panel still narrows the chart: ${JSON.stringify(widths)}`);
    const typography = await desktop.evaluate(() => ({
      title: parseFloat(getComputedStyle(document.getElementById('watchlist-title')).fontSize),
      list: parseFloat(getComputedStyle(document.getElementById('watch-list')).fontSize),
      symbol: parseFloat(getComputedStyle(document.querySelector('#watch-rows .watch-row strong')).fontSize)
    }));
    assert.ok(typography.title >= 14 && typography.list >= 11 && typography.symbol >= 12,
      `watchlist typography too small: ${JSON.stringify(typography)}`);

    assert.equal(await desktop.locator('#watch-overflow').isVisible(), false, 'secondary actions must start collapsed');
    await desktop.click('#watch-more');
    assert.equal(await desktop.locator('#watch-overflow').isVisible(), true);
    targets('desktop overflow', await boxes(desktop, ['#watch-settings', '#watch-import', '#watch-export', '#watch-share']), 28);
    await desktop.click('#watch-settings');
    await desktop.waitForSelector('#watch-settings-body', { state: 'visible' });
    assert.equal(await desktop.locator('#watch-overflow').isVisible(), false, 'secondary menu must close after an action');
    await desktop.keyboard.press('Escape');
    await desktop.waitForFunction(() => !document.querySelector('dialog[open]'));

    const buttons = await desktop.locator('#watch-rows .watch-item').first().evaluate(item =>
      [...item.querySelectorAll('button')].map(button => button.className));
    assert.ok(buttons.includes('watch-row-menu'), `row menu missing: ${buttons.join(',')}`);
    assert.ok(!buttons.includes('watch-flag') && !buttons.includes('watch-remove'),
      `row still repeats flag/remove icons: ${buttons.join(',')}`);
    const activeClass = await desktop.locator('#watch-rows [data-symbol="BTCUSDT"]').getAttribute('class');
    assert.equal(await desktop.locator('#watch-rows [data-symbol="BTCUSDT"]').getAttribute('aria-pressed'), 'true');
    assert.ok(activeClass.includes('watch-row-active'), 'active row needs an explicit visual state');

    await desktop.evaluate(() => {
      const debug = window.__alfaDebug, m = debug.multiChart;
      m.setOpen(true);
      if (!m.addPane('ETHUSDT', debug.interval)) m.notifySymbol('ETHUSDT', debug.interval);
    });
    await desktop.waitForFunction(() => window.__alfaDebug.multiState.open &&
      window.__alfaDebug.multiState.panes.length === 2, null, { timeout: 8000 });
    const beforeClick = await desktop.evaluate(() => structuredClone(window.__alfaDebug.multiState));
    const inactiveBefore = beforeClick.panes.find(p => p.id !== beforeClick.active);
    await desktop.click('#watch-rows [data-symbol="BTCUSDT"]');
    await desktop.waitForFunction(() => {
      const s = window.__alfaDebug.multiState;
      return s.panes.find(p => p.id === s.active)?.symbol === 'BTCUSDT';
    }, null, { timeout: 8000 });
    const multi = await desktop.evaluate(() => structuredClone(window.__alfaDebug.multiState));
    assert.equal(multi.panes.length, 2, 'watchlist selection must not add panes');
    assert.equal(multi.panes.find(p => p.id === inactiveBefore.id)?.symbol, inactiveBefore.symbol,
      'watchlist selection must leave the inactive pane untouched');
    await desktop.click('#multi-exit');
    await desktop.waitForFunction(() => !window.__alfaDebug.multiState.open);
  });

  await test('BTC to ETH to BTC preserves timeframe and isolates studies', async () => {
    await desktop.selectOption('#watch-list', 'fx');
    await desktop.waitForFunction(() => document.getElementById('watchlist-title').textContent === 'FX Masası');
    await desktop.selectOption('#watch-list', 'main');
    await desktop.waitForFunction(() => document.getElementById('watchlist-title').textContent === 'Spot ana');

    await desktop.click('#timeframes [data-interval="4h"]');
    await desktop.waitForFunction(() => window.__alfaDebug.interval === '4h' && window.__alfaDebug.history.length > 0, null, { timeout: 15000 });
    await desktop.click('#watch-rows [data-symbol="ETHUSDT"]');
    await desktop.waitForFunction(() => window.__alfaDebug.symbol === 'ETHUSDT' && window.__alfaDebug.interval === '4h', null, { timeout: 15000 });
    await desktop.click('#watch-rows [data-symbol="BTCUSDT"]');
    await desktop.waitForFunction(() => window.__alfaDebug.symbol === 'BTCUSDT' && window.__alfaDebug.interval === '4h', null, { timeout: 15000 });
    assert.match(new URL(desktop.url()).search, /symbol=BTCUSDT.*interval=4h|interval=4h.*symbol=BTCUSDT/);

    await desktop.click('#drawing-tools [data-group="lines"]');
    await desktop.click('.tool-flyout [data-tool="horizontal"]');
    const plot = await desktop.evaluate(() => {
      const e = window.__alfaDebug.drawings, r = e.host.getBoundingClientRect();
      return { x: r.x, y: r.y, ...e.dimensions() };
    });
    await desktop.mouse.click(plot.x + plot.width * 0.5, plot.y + plot.height * 0.5);
    await desktop.waitForFunction(() => window.__alfaDebug.drawings.history.doc.drawings.length === 1, null, { timeout: 8000 });
    await desktop.click('#indicators-manage');
    await desktop.click('[data-add="ema"]');
    await desktop.keyboard.press('Escape');
    await desktop.waitForFunction(() => window.__alfaDebug.indicators.items.some(item => item.type === 'ema'), null, { timeout: 8000 });
    const btcStudies = await desktop.evaluate(() => structuredClone({
      drawings: window.__alfaDebug.drawings.history.doc, indicators: window.__alfaDebug.indicators.items.map(i => i.type)
    }));

    await desktop.click('#watch-rows [data-symbol="ETHUSDT"]');
    await desktop.waitForFunction(() => window.__alfaDebug.symbol === 'ETHUSDT', null, { timeout: 15000 });
    assert.equal(await desktop.evaluate(() => window.__alfaDebug.drawings.history.doc.drawings.length), 0,
      'BTC drawings must not leak into ETH');
    assert.equal(await desktop.evaluate(() => window.__alfaDebug.indicators.items.some(i => i.type === 'ema')), false,
      'BTC indicators must not leak into ETH');
    await desktop.click('#watch-rows [data-symbol="BTCUSDT"]');
    await desktop.waitForFunction(() => window.__alfaDebug.symbol === 'BTCUSDT', null, { timeout: 15000 });
    assert.deepEqual(await desktop.evaluate(() => structuredClone({
      drawings: window.__alfaDebug.drawings.history.doc, indicators: window.__alfaDebug.indicators.items.map(i => i.type)
    })), btcStudies);
  });

  await test('add, reorder, remove and reload keep the watchlist state', async () => {
    await desktop.click('#watch-add');
    await desktop.waitForSelector('#symbol-query', { state: 'visible' });
    await desktop.selectOption('#symbol-venue', 'OANDA');
    await desktop.selectOption('#symbol-quote', '');
    await desktop.fill('#symbol-query', 'AUD');
    await desktop.waitForFunction(() => !!document.querySelector('#symbol-results [data-add-symbol="OANDA:AUDUSD"]'), null, { timeout: 8000 });
    await desktop.click('#symbol-results [data-add-symbol="OANDA:AUDUSD"]');
    await desktop.click('#symbols-close');
    await desktop.waitForFunction(() => window.__alfaDebug.watchlist.allSymbols().includes('OANDA:AUDUSD'));
    assert.equal(await desktop.locator('dialog[open]').count(), 0, 'selection must not leave a modal open');

    const beforeOrder = await desktop.evaluate(() => [...window.__alfaDebug.watchlist.symbols]);
    assert.deepEqual(beforeOrder, ['BTCUSDT', 'ETHUSDT', 'OANDA:AUDUSD']);
    await desktop.locator('#watch-rows [data-symbol="ETHUSDT"]').dragTo(desktop.locator('#watch-rows [data-symbol="BTCUSDT"]'),
      { targetPosition: { x: 8, y: 2 } });
    await desktop.waitForFunction(() => window.__alfaDebug.watchlist.symbols[0] === 'ETHUSDT', null, { timeout: 6000 });

    await desktop.locator('#watch-rows [data-symbol="OANDA:AUDUSD"]').click({ button: 'right' });
    await desktop.waitForSelector('#watch-context-menu [data-watch-action="remove"]');
    await desktop.click('#watch-context-menu [data-watch-action="remove"]');
    await desktop.waitForFunction(() => !window.__alfaDebug.watchlist.allSymbols().includes('OANDA:AUDUSD'));

    await desktop.reload();
    await ready(desktop);
    assert.deepEqual(await desktop.evaluate(() => [...window.__alfaDebug.watchlist.symbols]), ['ETHUSDT', 'BTCUSDT']);
    assert.equal(await desktop.evaluate(() => window.__alfaDebug.watchlist.allSymbols().includes('OANDA:AUDUSD')), false);
    assert.equal(await desktop.evaluate(() => document.getElementById('watchlist-title').textContent), 'Spot ana');
  });

  const phoneContext = await seeded({ ...devices['iPhone 13'], viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const phone = await phoneContext.newPage();
  phone.on('pageerror', error => errors.push(`phone: ${error.message}`));
  await phone.goto(`${origin}/alfa-charts.html?debug=1&symbol=BTCUSDT&interval=15m`, { waitUntil: 'domcontentloaded' });
  await ready(phone);

  await test('phone watchlist keeps primary actions, overflow and clear controls', async () => {
    assert.equal(await phone.evaluate(() => document.querySelector('.workspace').classList.contains('no-list')), true);
    await openPhoneWatchlist(phone);
    const geometry = await phone.evaluate(() => {
      const sheet = document.getElementById('watchlist').getBoundingClientRect();
      const strip = document.getElementById('mobile-market-strip').getBoundingClientRect();
      return { sheetBottom: Math.round(sheet.bottom), stripTop: Math.round(strip.top),
        sheetHeight: Math.round(sheet.height), vh: innerHeight };
    });
    assert.ok(geometry.sheetBottom <= geometry.stripTop + 1, `watchlist overlaps market strip: ${JSON.stringify(geometry)}`);
    targets('phone primary watchlist actions', await boxes(phone,
      ['#watch-mobile-close', '#watch-add', '#watch-list-add', '#watch-more']));
    assert.equal(await phone.locator('#watch-overflow').isVisible(), false);
    await phone.click('#watch-more');
    targets('phone overflow', await boxes(phone, ['#watch-settings', '#watch-import', '#watch-export', '#watch-share']));
    await phone.click('#watch-more');
    assert.equal(await phone.locator('#watch-overflow').isVisible(), false);

    targets('phone list controls', await boxes(phone, ['#watch-list', '#watch-filter']));
    await phone.selectOption('#watch-list', 'fx');
    await phone.waitForFunction(() => document.getElementById('watchlist-title').textContent === 'FX Masası');
    await phone.selectOption('#watch-list', 'main');
    await phone.waitForFunction(() => document.getElementById('watchlist-title').textContent === 'Spot ana');
    await phone.fill('#watch-filter', 'ETH');
    await phone.waitForFunction(() => document.querySelectorAll('#watch-rows [data-symbol]').length === 1 &&
      document.querySelector('#watch-rows [data-symbol]')?.dataset.symbol === 'ETHUSDT');
    await phone.fill('#watch-filter', '');

    const rowButtons = await phone.locator('#watch-rows .watch-item').first().evaluate(item =>
      [...item.querySelectorAll('button')].map(button => button.className));
    assert.ok(rowButtons.includes('watch-row-menu'), `phone row menu missing: ${rowButtons.join(',')}`);
    assert.ok(!rowButtons.includes('watch-flag') && !rowButtons.includes('watch-remove'),
      `phone row still repeats icons: ${rowButtons.join(',')}`);
    await phone.locator('#watch-rows .watch-row-menu').first().click();
    await phone.waitForSelector('#watch-context-menu [data-watch-action="flag"]');
    assert.equal(await phone.locator('#watch-context-menu [data-watch-action="remove"]').count(), 1);
    await phone.keyboard.press('Escape');
    await phone.waitForFunction(() => !document.getElementById('watch-context-menu'));
  });

  await test('phone search closes cleanly and symbol switch preserves timeframe', async () => {
    if (await phone.evaluate(() => document.querySelector('.workspace').classList.contains('no-list'))) await openPhoneWatchlist(phone);
    await phone.click('#watch-add');
    await phone.waitForSelector('#symbol-query', { state: 'visible' });
    await phone.waitForFunction(() => document.querySelectorAll('#symbol-results .symbol-result').length > 0,
      null, { timeout: 10000 });
    assertPickerLayout('390x844 picker', await pickerLayout(phone));
    await phone.fill('#symbol-query', 'XAG');
    await phone.selectOption('#symbol-venue', 'OANDA');
    await phone.click('#symbols-close');
    await phone.waitForFunction(() => !document.querySelector('dialog[open]'));
    await phone.click('#watch-add');
    await phone.waitForSelector('#symbol-query', { state: 'visible' });
    assert.deepEqual(await phone.evaluate(() => ({
      query: document.getElementById('symbol-query').value, venue: document.getElementById('symbol-venue').value
    })), { query: 'XAG', venue: 'OANDA' });
    await phone.click('#symbols-close');
    await phone.waitForFunction(() => !document.querySelector('dialog[open]'));

    await phone.click('#watch-rows [data-symbol="ETHUSDT"]');
    await phone.waitForFunction(() => window.__alfaDebug.symbol === 'ETHUSDT' &&
      document.querySelector('.workspace').classList.contains('no-list') === true, null, { timeout: 15000 });
    assert.equal(await phone.evaluate(() => window.__alfaDebug.interval), '15m', 'symbol switch must not reset timeframe');
    await openPhoneWatchlist(phone);
    await phone.click('#watch-rows [data-symbol="BTCUSDT"]');
    await phone.waitForFunction(() => window.__alfaDebug.symbol === 'BTCUSDT' &&
      document.querySelector('.workspace').classList.contains('no-list') === true, null, { timeout: 15000 });
    assert.equal(await phone.evaluate(() => window.__alfaDebug.interval), '15m');
    assert.match(new URL(phone.url()).search, /symbol=BTCUSDT.*interval=15m|interval=15m.*symbol=BTCUSDT/);
  });
  await phoneContext.close();

  await test('symbol picker footer stays visible at 1280x720', async () => {
    const context = await seeded({ viewport: { width: 1280, height: 720 } });
    try {
      const page = await context.newPage();
      page.on('pageerror', error => errors.push(`1280: ${error.message}`));
      await page.goto(`${origin}/alfa-charts.html?debug=1&symbol=BTCUSDT&interval=15m`, { waitUntil: 'domcontentloaded' });
      await ready(page);
      await page.click('#watch-add');
      await page.waitForSelector('#symbol-query', { state: 'visible', timeout: 5000 });
      await page.waitForFunction(() => document.querySelectorAll('#symbol-results .symbol-result').length > 0,
        null, { timeout: 10000 });
      assertPickerLayout('1280x720 picker', await pickerLayout(page));
      await page.click('#symbols-close');
      await page.waitForFunction(() => !document.querySelector('dialog[open].symbol-dialog'));
    } finally {
      await context.close();
    }
  });

  const landscapeContext = await seeded({ ...devices['iPhone 13'], viewport: { width: 844, height: 390 },
    deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const landscape = await landscapeContext.newPage();
  landscape.on('pageerror', error => errors.push(`landscape: ${error.message}`));
  await test('landscape keeps watchlist reachable without covering strip or overflowing', async () => {
    await landscape.goto(`${origin}/alfa-charts.html?debug=1&symbol=BTCUSDT&interval=15m`, { waitUntil: 'domcontentloaded' });
    await ready(landscape);
    await openPhoneWatchlist(landscape);
    const geometry = await landscape.evaluate(() => {
      const sheet = document.getElementById('watchlist').getBoundingClientRect();
      const strip = document.getElementById('mobile-market-strip').getBoundingClientRect();
      return { sheetBottom: Math.round(sheet.bottom), stripTop: Math.round(strip.top),
        overflowX: document.documentElement.scrollWidth - innerWidth };
    });
    assert.ok(geometry.sheetBottom <= geometry.stripTop + 1, `landscape watchlist overlaps strip: ${JSON.stringify(geometry)}`);
    assert.ok(geometry.overflowX <= 1, `landscape horizontal overflow: ${geometry.overflowX}px`);
    targets('landscape primary actions', await boxes(landscape,
      ['#watch-mobile-close', '#watch-add', '#watch-list-add', '#watch-more']));
    targets('landscape list controls', await boxes(landscape, ['#watch-list', '#watch-filter']));
    await landscape.click('#watch-more');
    targets('landscape overflow', await boxes(landscape, ['#watch-settings', '#watch-import', '#watch-export', '#watch-share']));
  });
  await landscapeContext.close();

  assert.deepEqual(errors, [], `page errors: ${errors.join(' | ')}`);
  console.log(JSON.stringify({ result: 'PASS', tests: results.length, names: results }, null, 2));
} catch (error) {
  console.error(JSON.stringify({ result: 'FAIL', completed: results, error: String(error?.message || error),
    pageErrors: errors }, null, 2));
  process.exitCode = 1;
} finally {
  await browser.close();
}
