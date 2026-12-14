// Deterministic, anonymous phone regressions. All remote market traffic is mocked.
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import fs from 'node:fs';
const arg = key => process.argv.find(s => s.startsWith(`--${key}=`))?.slice(key.length + 3);
const origin = arg('url') || 'http://127.0.0.1:8787';
const { chromium } = await import(pathToFileURL(arg('playwright') || 'C:/Users/Pc/AppData/Local/Temp/opencode/alfa-chart-browser-tests/node_modules/playwright/index.mjs'));
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const results = [];
fs.mkdirSync('.qa-reports/mobile-controls', { recursive: true });
const rows = Array.from({ length: 1000 }, (_, i) => {
  const t = Date.parse('2026-11-20T12:00:00Z') - (999 - i) * 3600000;
  const p = 100 + Math.sin(i / 12) * 3;
  return [t, String(p), String(p + 1), String(p - 1), String(p + .2), '100', t + 3599999, '0'];
});
async function boot(width = 390, height = 844) {
  const context = await browser.newContext({ viewport: { width, height }, isMobile: width < 1000, hasTouch: width < 1000, serviceWorkers: 'block' });
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  const sdkRequests = [];
  page.on('request', request => {
    if (/cdn\.jsdelivr\.net.*supabase/.test(request.url())) sdkRequests.push(request.url());
  });
  await page.addInitScript(() => {
    localStorage.setItem('alfa-watchlist-migrated:v1:guest', '1');
    // This suite owns a synthetic anonymous state. Do not load the real Auth
    // SDK through the catch-all route, which intentionally serves JSON mocks.
    window.supabase = { createClient: () => ({ auth: {
      getSession: async () => ({ data: { session: null } }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } })
    } }) };
    window.WebSocket = class { constructor() { this.readyState = 0; queueMicrotask(() => { this.readyState = 1; this.onopen?.({}); }); } close() { this.readyState = 3; } send() {} };
  });
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith('/klines')) {
      const end = url.searchParams.get('endTime');
      return route.fulfill({ json: end ? rows.filter(r => r[0] <= Number(end)).slice(-1000) : rows });
    }
    if (url.pathname === '/api/eco-cal') {
      return route.fulfill({ json: { ok: true, items: [
        { title: 'Core CPI m/m', titleTr: 'Çekirdek TÜFE (aylık)', country: 'USD', date: '2026-11-20T07:00:00Z', impact: 'High', forecast: '0.3%', previous: '0.2%' },
        { title: 'Non-Farm Employment Change', titleTr: 'Tarım Dışı İstihdam', country: 'USD', date: '2026-11-20T07:05:00Z', impact: 'High', forecast: '180B', previous: '150B' },
        { title: 'Minor PMI', titleTr: 'PMI', country: 'EUR', date: '2026-11-20T09:00:00Z', impact: 'Medium', forecast: '', previous: '' },
      ] } });
    }
    if (url.pathname.startsWith('/api/') || url.origin !== origin) return route.fulfill({ json: { ok: true, quotes: {}, symbols: [] } });
    return route.continue();
  });
  await page.goto(origin + '/alfa-charts.html?debug=1');
  await page.waitForFunction(() => window.__alfaDebug?.history.length >= 900 && window.__alfaDebug.drawings.ready);
  assert.deepEqual(sdkRequests, [], 'a synthetic anonymous controls fixture must not depend on loading an external Auth SDK');
  await page.evaluate(() => {
    const w = window.__alfaDebug.watchlist;
    w.symbols = ['BTCUSDT', 'ETHUSDT', 'BNBUSDT', 'SOLUSDT', 'XRPUSDT', 'DOGEUSDT'];
    w.render();
  });
  return { page, context };
}
async function check(name, fn, width, height) {
  if (arg('case') && !name.includes(arg('case'))) return;
  const { page, context } = await boot(width, height);
  try {
    await fn(page, context);
    await page.screenshot({ path: `.qa-reports/mobile-controls/${name.replace(/[^a-z0-9]+/g, '-')}.png` });
    results.push({ name, result: 'PASS' });
  }
  catch (e) {
    results.push({ name, result: 'FAIL', error: e.message, state: await page.evaluate(() => ({
      symbol: document.querySelector('#symbol').value,
      managerHidden: document.querySelector('#drawing-manager').hidden,
      formHidden: document.querySelector('#drawing-settings').hidden,
      selection: window.__alfaDebug.drawings.current()?.type,
      tool: window.__alfaDebug.drawings.tool,
      positionHidden: document.querySelector('#drawing-position-fields').hidden
    })) });
  }
  finally { await context.close(); }
}
async function touch(context, page, x, y, dx, dy, hold = 0) {
  const cdp = await context.newCDPSession(page);
  const send = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] });
  await send('touchStart', x, y);
  if (hold) await page.waitForTimeout(hold);
  for (let i = 1; i <= 6; i++) await send('touchMove', x + dx * i / 6, y + dy * i / 6);
  await send('touchEnd', x + dx, y + dy);
  await cdp.detach();
}
try {
  await check('vertical indicator controls receive actual taps', async page => {
    await page.evaluate(() => { const d = window.__alfaDebug; d.indicators.add('ema'); d.indicators.add('sma'); });
    const state = await page.locator('#study-legend').evaluate(el => {
      const chips = [...el.querySelectorAll('.study-chip')].map(c => c.getBoundingClientRect());
      return { direction: getComputedStyle(el).flexDirection, pointer: getComputedStyle(el).pointerEvents, ys: chips.map(r => r.y) };
    });
    assert.equal(state.direction, 'column');
    assert.equal(state.pointer, 'auto');
    assert.ok(state.ys[1] > state.ys[0]);
    await page.locator('#study-legend [data-study-settings]').first().tap();
    await page.waitForSelector('dialog[open]');
  });
  await check('compact borderless legend folds labels without disabling studies', async page => {
    await page.evaluate(() => { const d = window.__alfaDebug; d.indicators.add('ema'); d.indicators.add('sma'); });
    const geometry = await page.locator('#study-legend .study-chip').first().evaluate(el => ({
      width: el.getBoundingClientRect().width, vw: innerWidth,
      background: getComputedStyle(el).backgroundColor, border: getComputedStyle(el).borderTopWidth
    }));
    assert.ok(geometry.width <= geometry.vw / 2, JSON.stringify(geometry));
    assert.equal(geometry.background, 'rgba(0, 0, 0, 0)');
    assert.equal(geometry.border, '0px');
    const before = await page.evaluate(() => window.__alfaDebug.studiesUI.active().map(d => ({ id: d.id, visible: d.visible, collapsed: d.collapsed })));
    await page.tap('#study-legend-toggle');
    assert.equal(await page.locator('#study-legend .study-chip:visible').count(), 0);
    assert.equal(await page.locator('#study-legend-toggle').textContent(), String(before.length));
    assert.deepEqual(await page.evaluate(() => window.__alfaDebug.studiesUI.active().map(d => ({ id: d.id, visible: d.visible, collapsed: d.collapsed }))), before);
    await page.tap('#study-legend-toggle');
    assert.equal(await page.locator('#study-legend .study-chip:visible').count(), before.length);
  });
  await check('fresh mobile page defaults to Istanbul display time', async page => {
    assert.equal(await page.locator('#chart-timezone').getAttribute('data-timezone'), 'Europe/Istanbul');
    const stamp = await page.evaluate(() => window.__alfaDebug.chart.options().localization.timeFormatter(Date.parse('2026-11-20T00:00:00Z') / 1000));
    assert.match(stamp, /03:00$/);
  });
  await check('all mobile menu targets and timezone choices work at their visible positions', async page => {
    await page.tap('#mobile-menu-open');
    const buttons = page.locator('#mobile-menu-sheet .menu-grid button');
    for (let i = 0; i < await buttons.count(); i++) {
      const b = buttons.nth(i);
      await b.scrollIntoViewIfNeeded();
      assert.ok(await b.evaluate(el => {
        const r = el.getBoundingClientRect(), hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
        return hit === el || el.contains(hit);
      }), `menu button is obstructed: ${await b.getAttribute('id')}`);
    }
    await page.tap('#mobile-menu-close');
    const first = await page.evaluate(() => window.__alfaDebug.history[0].time);
    for (const [zone, label] of [['UTC', 'UTC'], ['Europe/Istanbul', 'İstanbul'], ['America/New_York', 'New York'], ['Europe/London', 'Londra'], ['Asia/Tokyo', 'Tokyo']]) {
      await page.tap('#mobile-menu-open');
      await page.tap('#menu-timezone');
      await page.locator('#timezone-form select').selectOption(zone);
      await page.tap('#timezone-form button[type=submit]');
      assert.equal(await page.locator('#chart-timezone').getAttribute('data-timezone'), zone);
      await page.tap('#mobile-menu-open');
      assert.ok((await page.locator('#menu-timezone-label').textContent()).includes(label));
      await page.tap('#mobile-menu-close');
      assert.equal(await page.evaluate(() => window.__alfaDebug.history[0].time), first, 'time zones never shift candle timestamps');
    }
    await page.reload();
    await page.waitForFunction(() => window.__alfaDebug?.ready);
    assert.equal(await page.locator('#chart-timezone').getAttribute('data-timezone'), 'Asia/Tokyo', 'explicit user choice survives reload');
  });
  await check('watchlist arrow opens scrollable list and row selects', async page => {
    await page.tap('#mobile-watchlist-open', { timeout: 1500 });
    assert.equal(await page.locator('.workspace').evaluate(el => el.classList.contains('no-list')), false);
    await page.evaluate(() => {
      const w = window.__alfaDebug.watchlist;
      w.symbols = ['BTCUSDT', 'ETHUSDT', 'BNBUSDT', 'SOLUSDT', 'XRPUSDT', 'DOGEUSDT', 'ADAUSDT', 'AVAXUSDT',
        'DOTUSDT', 'LTCUSDT', 'LINKUSDT', 'BCHUSDT', 'NEARUSDT', 'APTUSDT', 'ATOMUSDT', 'TRXUSDT', 'SUIUSDT', 'ARBUSDT', 'OPUSDT'];
      w.render();
    });
    assert.ok(await page.locator('#watch-rows').evaluate(el => el.scrollHeight > el.clientHeight), 'full watchlist must scroll vertically');
    await page.locator('#watch-rows').evaluate(el => { el.scrollTop = el.scrollHeight; });
    assert.ok(await page.locator('#watch-rows').evaluate(el => el.scrollTop > 0));
    await page.screenshot({ path: '.qa-reports/mobile-controls/watchlist-open-scrolled.png' });
    await page.tap('.watch-row[data-symbol="ETHUSDT"]');
    await page.waitForFunction(() => document.querySelector('#symbol').value === 'ETHUSDT');
    assert.equal(await page.locator('.workspace').evaluate(el => el.classList.contains('no-list')), true);
  });
  await check('less sensitive pair preview requires explicit tap and resets view', async (page, context) => {
    await page.evaluate(() => window.__alfaDebug.chart.timeScale().setVisibleLogicalRange({ from: 100, to: 120 }));
    const box = await page.locator('#mobile-market-pick').boundingBox();
    await touch(context, page, box.x + box.width / 2, box.y + box.height / 2, 0, -20);
    assert.equal(await page.locator('body').evaluate(el => el.classList.contains('strip-preview')), false, 'small drift must not select a neighbour');
    await touch(context, page, box.x + box.width / 2, box.y + box.height / 2, 0, -40);
    assert.equal(await page.locator('#symbol').inputValue(), 'BTCUSDT', 'release must not commit immediately');
    await page.waitForTimeout(1200);
    assert.equal(await page.locator('#symbol').inputValue(), 'BTCUSDT', 'stationary previews no longer auto-commit');
    const preview = await page.locator('#mobile-swipe-symbol').textContent();
    await page.tap('#mobile-market-pick');
    await page.waitForFunction(() => document.querySelector('#symbol').value !== 'BTCUSDT');
    assert.equal(await page.locator('#symbol').inputValue(), preview);
    assert.equal(await page.locator('dialog[open].pair-explorer-dialog').count(), 0, 'confirming a preview must not open explorer');
    await page.waitForFunction(() => window.__alfaDebug.drawings.ready && document.querySelector('#chart-loading').hidden);
    const range = await page.evaluate(() => window.__alfaDebug.chart.timeScale().getVisibleLogicalRange());
    assert.ok(range.to > 990 && range.to - range.from >= 60 && range.to - range.from < 100, JSON.stringify(range));
  });
  await check('mobile defaults to 15m with 5m and 4h quick shortcuts', async page => {
    assert.equal(await page.evaluate(() => window.__alfaDebug.interval), '15m');
    for (const tf of ['5m', '4h']) {
      const shortcut = page.locator(`[data-mobile-quick-tf="${tf}"]`);
      const b = await shortcut.boundingBox();
      assert.ok(b.width >= 44 && b.height >= 44, `${tf} shortcut target must be at least 44px: ${JSON.stringify(b)}`);
      await shortcut.tap();
      await page.waitForFunction(tf => window.__alfaDebug.interval === tf && new URL(location.href).searchParams.get('interval') === tf, tf);
      assert.equal(await shortcut.getAttribute('aria-pressed'), 'true');
      assert.equal(await page.locator('body').evaluate(el => el.classList.contains('timeframes-open')), false);
    }
    await page.tap('#mobile-timeframe');
    await page.waitForFunction(() => document.body.classList.contains('timeframes-open'));
    assert.ok(await page.locator('#mobile-tf-list [data-tf="30m"]').count() > 0);
  });
  await check('chart touch dismisses watchlist without touching chart state', async page => {
    await page.tap('#mobile-watchlist-open');
    await page.tap('#chart', { position: { x: 60, y: 200 } });
    assert.equal(await page.locator('.workspace').evaluate(el => el.classList.contains('no-list')), true);
    assert.equal(await page.evaluate(() => window.__alfaDebug.drawings.history.doc.drawings.length), 0);
  });
  await check('hold exposes axis plus and alarm uses held price', async (page, context) => {
    const b = await page.locator('#chart').boundingBox();
    await touch(context, page, b.x + b.width * .65, b.y + b.height * .4, 0, 0, 650);
    await page.waitForSelector('#mobile-crosshair-alarm:not([hidden])', { timeout: 1500 });
    const held = Number(await page.locator('#mobile-crosshair-alarm').getAttribute('data-price'));
    assert.ok(held > 0);
    await page.tap('#mobile-crosshair-alarm');
    await page.waitForSelector('dialog[open] #alarm-price');
    assert.ok(Math.abs(Number(await page.locator('#alarm-price').inputValue()) - held) < .01);
    assert.equal(await page.locator('.chart-context-menu').count(), 0);
  });
  await check('brush touch follows finger without chart pan', async (page, context) => {
    await page.tap('#mobile-draw-fab-button');
    await page.tap('#mobile-tools-tabs [data-tool-category="shapes"]');
    await page.tap('#mobile-all-tools [data-tool="brush"]');
    await page.waitForFunction(() => !document.body.classList.contains('tools-open'));
    const b = await page.locator('#chart').boundingBox(), x = b.x + b.width * .25, y = b.y + b.height * .45;
    await touch(context, page, x, y, 80, 55);
    await page.waitForFunction(() => window.__alfaDebug.drawings.history.doc.drawings.length === 1);
    const actual = await page.evaluate(() => {
      const d = window.__alfaDebug.drawings, p = d.history.doc.drawings[0].points;
      return { first: d.project(p[0]), last: d.project(p.at(-1)), tool: d.tool };
    });
    assert.ok(Math.abs(actual.first.x - (x - b.x)) < 4 && Math.abs(actual.first.y - (y - b.y)) < 4, JSON.stringify(actual));
    assert.ok(Math.abs(actual.last.x - (x + 80 - b.x)) < 4 && Math.abs(actual.last.y - (y + 55 - b.y)) < 4);
    assert.equal(actual.tool, 'brush');
    await page.tap('#mobile-draw-actions [data-quick="settings"]');
    const palette = page.locator('#drawing-settings .drawing-swatches').filter({ hasText: 'Çizgi paleti' });
    await palette.locator('summary').tap();
    assert.equal(await palette.locator('button').count(), 48);
    await palette.getByRole('button', { name: 'Çizgi paleti: #82b1ff' }).tap();
    await page.locator('#drawing-stroke-opacity').fill('0.35');
    await page.locator('#drawing-settings button[type=submit]').tap();
    assert.equal(await page.locator('.drawing.selected path[pointer-events=none]').getAttribute('stroke-opacity'), '0.35');
    assert.equal(await page.locator('.drawing.selected path[pointer-events=none]').getAttribute('stroke'), '#82b1ff');
  });
  for (const mobile of [false, true]) await check(`rectangle ${mobile ? 'touch' : 'mouse'} resizing and opacity`, async (page, context) => {
    await page.evaluate(() => window.__alfaDebug.drawings.setTool('rectangle'));
    const b = await page.locator('#chart').boundingBox();
    const click = mobile ? page.touchscreen.tap.bind(page.touchscreen) : page.mouse.click.bind(page.mouse);
    await click(b.x + b.width * .28, b.y + b.height * .42);
    await click(b.x + b.width * .54, b.y + b.height * .57);
    const points = () => page.evaluate(() => window.__alfaDebug.drawings.current().points);
    const original = await points();
    const drag = async (box, dx, dy, fraction = .5) => {
      const x = box.x + box.width * fraction, y = box.y + box.height * fraction;
      if (mobile) await touch(context, page, x, y, dx, dy);
      else {
        await page.mouse.move(x, y);
        await page.mouse.down();
        await page.mouse.move(x + dx, y + dy, { steps: 8 });
        await page.mouse.up();
      }
    };
    const resize = async (handle, dx, dy) => drag(await page.locator(`.drawing.selected [data-handle="${handle}"]`).boundingBox(), dx, dy);
    assert.equal(await page.locator('.drawing.selected circle[data-handle]').count(), 8);
    await resize('r0-', -30, 18);
    const left = await points();
    assert.ok(left[0].time < original[0].time);
    assert.equal(left[0].price, original[0].price);
    assert.deepEqual(left[1], original[1]);
    await resize('r1-', 32, -18);
    const right = await points();
    assert.ok(right[1].time > original[1].time);
    assert.equal(right[1].price, original[1].price);
    assert.deepEqual(right[0], left[0]);
    await resize('r01', -19, 22);
    const corner = await points();
    assert.ok(corner[0].time < right[0].time && corner[1].price < right[1].price);
    const rect = page.locator('.drawing.selected rect.drawing-area');
    await drag(await rect.boundingBox(), 18, 10, .65);
    const moved = await points();
    assert.ok(moved[0].time > corner[0].time && moved[1].time > corner[1].time);
    if (mobile) {
      await page.tap('#mobile-draw-actions [data-quick="settings"]');
      await page.locator('#drawing-advanced > summary').tap();
      await page.locator('#drawing-fill-opacity').fill('0.62');
      await page.locator('#drawing-settings button[type=submit]').tap();
    } else {
      const palette = page.locator('.drawing-quick-swatches[data-color-key="fillColor"]');
      await palette.locator('summary').click();
      assert.equal(await palette.locator('.drawing-preset-grid button').count(), 48);
      assert.equal(await palette.locator('.drawing-custom-color input[type=color]').count(), 1);
      await palette.getByRole('slider').fill('0.62');
      const stroke = page.locator('.drawing-quick-swatches[data-color-key="color"]');
      await stroke.locator('summary').click();
      await stroke.getByRole('slider').fill('0.4');
      assert.equal(await rect.getAttribute('stroke-opacity'), '0.4');
    }
    assert.equal(await rect.getAttribute('fill-opacity'), '0.62');
  }, mobile ? 390 : 1440, mobile ? 844 : 950);
  await check('workspace indicators ignore stale pair layouts', async page => {
    async function switchTo(symbol) {
      await page.locator(`#watch-rows [data-symbol="${symbol}"]`).click();
      await page.waitForFunction(symbol => window.__alfaDebug.drawings.ready && window.__alfaDebug.drawings.market === symbol, symbol);
    }
    const asia = page.locator('#session-boxes-tools [data-session=asia]');
    const toggleAsia = () => asia.evaluate(button => button.click());
    const sessionEye = page.locator('#study-legend [data-study-eye=sessions]');
    const sessionRemove = page.locator('#study-legend [data-study-remove=sessions]');
    await switchTo('ETHUSDT');
    await toggleAsia();
    assert.equal(await asia.getAttribute('aria-pressed'), 'true');
    const asiaBox = page.locator('.session-boxes-overlay rect[data-session-box=asia]');
    await asiaBox.first().waitFor({ state: 'attached' });
    await page.evaluate(() => {
      window.qaOriginalSetItem = Storage.prototype.setItem;
      Storage.prototype.setItem = function (key, value) {
        if (key === 'alfa-studies:v1:guest:ALFA:WORKSPACE') throw new Error('Synthetic storage quota');
        return window.qaOriginalSetItem.call(this, key, value);
      };
    });
    await toggleAsia();
    assert.equal(await asia.getAttribute('aria-pressed'), 'false');
    await page.evaluate(() => localStorage.setItem('alfa-chart-layout:v1:guest:BTCUSDT:1h', JSON.stringify({
      chartType: 'line', sessionBoxes: { enabled: { asia: true, london: true, ny: true } },
      studies: { sessions: { added: true, visible: true } }
    })));
    await switchTo('BTCUSDT');
    await page.waitForFunction(() => document.querySelector('#chart-type').value === 'line');
    assert.equal(await asia.getAttribute('aria-pressed'), 'false', 'stale BTC layout must not turn Asia back on');
    assert.equal(await asiaBox.count(), 0);
    await toggleAsia();
    await page.evaluate(() => { window.__alfaDebug.candles.priceToCoordinate = () => null; });
    await asiaBox.first().waitFor({ state: 'attached' });
    await page.evaluate(() => { Storage.prototype.setItem = window.qaOriginalSetItem; });
    await switchTo('ETHUSDT');
    assert.equal(await asia.getAttribute('aria-pressed'), 'true');
    await sessionEye.hover();
    await sessionRemove.click();
    await switchTo('BTCUSDT');
    assert.equal(await sessionEye.count(), 0, 'removed stays removed');
    await toggleAsia();
    await sessionEye.click();
    await switchTo('ETHUSDT');
    assert.equal(await asia.getAttribute('aria-pressed'), 'false', 'hidden stays hidden');
    await page.reload();
    await page.waitForFunction(() => window.__alfaDebug?.drawings.ready);
    assert.equal(await asia.getAttribute('aria-pressed'), 'false', 'hidden survives reload');
    await sessionEye.click();
    assert.equal(await asia.getAttribute('aria-pressed'), 'true', 'show restores the selected session');
  }, 1440, 950);
  await check('position touch drag creates useful box and editable settings', async (page, context) => {
    for (const tool of ['long', 'short']) {
      await page.evaluate(tool => window.__alfaDebug.drawings.setTool(tool), tool);
      const b = await page.locator('#chart').boundingBox(), x = b.x + b.width * .25, y = b.y + b.height * .48;
      await touch(context, page, x, y, 90, tool === 'long' ? 50 : -50);
      await page.waitForFunction(tool => window.__alfaDebug.drawings.history.doc.drawings.some(d => d.type === tool), tool, { timeout: 1500 });
      const d = await page.evaluate(() => window.__alfaDebug.drawings.current());
      assert.ok(Math.abs(d.points[1].time - d.points[0].time) > 0);
      assert.ok(tool === 'long' ? d.points[1].price < d.points[0].price && d.target > d.points[0].price : d.points[1].price > d.points[0].price && d.target < d.points[0].price);
      const zones = await page.evaluate(() => {
        const engine = window.__alfaDebug.drawings, drawing = engine.current();
        const latest = engine.getBars().at(-1), original = latest.close;
        const entry = drawing.points[0].price, stop = drawing.points[1].price;
        const sample = price => {
          latest.close = price; engine.render();
          const rect = engine.svg.querySelector(`[data-id="${drawing.id}"] rect[data-active=true]`);
          return rect?.getAttribute('data-position-zone') ?? null;
        };
        try {
          return [sample((entry + drawing.target) / 2), sample((entry + stop) / 2), sample(stop + (stop - entry))];
        } finally { latest.close = original; engine.render(); }
      });
      assert.deepEqual(zones, ['reward', 'risk', null], `${tool}: shade only the zone containing the last price`);
      const layout = await page.evaluate(() => {
        const engine = window.__alfaDebug.drawings, drawing = engine.current();
        const group = engine.svg.querySelector(`[data-id="${drawing.id}"]`);
        return {
          entryCx: Number(group.querySelector('circle[data-handle="entry"]')?.getAttribute('cx')),
          zoneX: Number(group.querySelector('[data-position-zone="reward"]')?.getAttribute('x')),
          labels: [...group.querySelectorAll('text.drawing-label')].map(t => `${t.getAttribute('text-anchor') || 'start'}:${t.textContent}`)
        };
      });
      assert.equal(layout.entryCx, layout.zoneX, `${tool}: entry handle sits on the left edge, not the middle`);
      assert.ok(layout.labels.some(label => label.startsWith('end:TP')), `${tool}: TP label inside the profit zone`);
      assert.ok(layout.labels.some(label => label.startsWith('end:SL')), `${tool}: SL label inside the loss zone`);
    }
    const widthHandle = page.locator('.drawing.selected [data-handle="width"]');
    assert.equal(await widthHandle.count(), 1, 'phone position needs a separate width handle');
    const oldWidth = await page.evaluate(() => window.__alfaDebug.drawings.current().points[1].time);
    const hb = await widthHandle.boundingBox();
    await touch(context, page, hb.x + hb.width / 2, hb.y + hb.height / 2, 32, 0);
    assert.ok(await page.evaluate(t => window.__alfaDebug.drawings.current().points[1].time > t, oldWidth));
    await page.tap('#mobile-draw-actions [data-quick="settings"]');
    if (!(await page.locator('#drawing-advanced').evaluate(el => el.open))) {
      await page.tap('#drawing-advanced > summary');
    }
    await page.fill('#position-risk-amount', '25');
    await page.locator('#drawing-profit-color').fill('#2962ff');
    await page.locator('#drawing-settings button[type="submit"]').tap();
    assert.equal(await page.evaluate(() => window.__alfaDebug.drawings.current().riskAmount), 25);
    assert.equal(await page.evaluate(() => window.__alfaDebug.drawings.current().positionSize), undefined, 'blank size must not override risk with zero');
    assert.ok(await page.locator('.drawing.selected rect[fill="#2962ff"]').count() > 0, 'profit color setting must affect the box');
    await page.fill('#position-stop', await page.locator('#position-entry').inputValue());
    await page.tap('#drawing-close');
    assert.equal(await page.locator('#drawing-manager').evaluate(el => el.hidden), false, 'invalid settings stay open');
    await page.evaluate(() => window.__alfaDebug.drawings.action('lock'));
    await page.tap('#drawing-close');
    assert.equal(await page.locator('#drawing-manager').evaluate(el => el.hidden), true, 'read-only locked settings must still close');
  });
  await check('horizontal line handle sits on the left edge', async page => {
    const chart = await page.locator('#chart').boundingBox();
    await page.evaluate(() => window.__alfaDebug.drawings.setTool('horizontal'));
    await page.mouse.click(chart.x + chart.width * .55, chart.y + chart.height * .4);
    await page.waitForFunction(() => window.__alfaDebug.drawings.current()?.type === 'horizontal');
    const geometry = await page.evaluate(() => {
      const engine = window.__alfaDebug.drawings, drawing = engine.current();
      const group = engine.svg.querySelector(`[data-id="${drawing.id}"]`);
      return { handleCx: Number(group.querySelector('[data-handle="p0"]')?.getAttribute('cx')), time: drawing.points[0].time, price: drawing.points[0].price };
    });
    assert.equal(geometry.handleCx, 7, 'horizontal handle is the left-edge circle, not the click point');
    const handle = page.locator('.drawing.selected [data-handle="p0"]');
    const box = await handle.boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2 + 60, box.y + box.height / 2 - 30);
    await page.mouse.up();
    const after = await page.evaluate(() => window.__alfaDebug.drawings.current());
    assert.equal(after.points[0].time, geometry.time, 'dragging the left handle keeps the stored time');
    assert.ok(after.points[0].price !== geometry.price, 'dragging the left handle moves the price');
  }, 1440, 900);
  await check('trend and horizontal line user text via top-right click and settings', async page => {
    const chart = await page.locator('#chart').boundingBox();
    await page.evaluate(() => window.__alfaDebug.drawings.setTool('trend'));
    await page.mouse.click(chart.x + chart.width * .3, chart.y + chart.height * .55);
    await page.mouse.click(chart.x + chart.width * .62, chart.y + chart.height * .35);
    await page.waitForFunction(() => window.__alfaDebug.drawings.current()?.type === 'trend');
    // No visible button anywhere (nothing at the midpoint or elsewhere): only
    // an invisible 15px click area at the top-right endpoint.
    const spotState = await page.evaluate(() => {
      const e = window.__alfaDebug.drawings, d = e.current();
      const g = e.svg.querySelector(`[data-id="${d.id}"]`);
      const hit = g.querySelector('circle.drawing-text-hit');
      const end = e.project(d.points[1]);
      const mid = { x: (e.project(d.points[0]).x + end.x) / 2, y: (e.project(d.points[0]).y + end.y) / 2 };
      return { hit: !!hit, opacity: hit?.getAttribute('fill-opacity'), cx: Number(hit?.getAttribute('cx')), cy: Number(hit?.getAttribute('cy')),
        end, mid, visibleTextHandles: g.querySelectorAll('circle.drawing-handle[data-handle="text"]').length,
        glyphs: [...g.querySelectorAll('text')].filter(t => t.textContent.trim() === '+').length };
    });
    assert.ok(spotState.hit && spotState.opacity === '0', 'top-right text area is invisible');
    assert.equal(spotState.visibleTextHandles, 0, 'no visible text button is rendered');
    assert.equal(spotState.glyphs, 0, 'no plus glyph is rendered');
    assert.ok(Math.abs(spotState.cx - spotState.end.x) < 2 && Math.abs(spotState.cy - spotState.end.y) < 2,
      `text area sits at the top-right endpoint (${spotState.cx},${spotState.cy} vs ${spotState.end.x},${spotState.end.y})`);
    // One single click near that endpoint (line deselected) opens the editor.
    const hitBox = await page.locator('circle.drawing-text-hit').boundingBox();
    await page.evaluate(() => { window.__alfaDebug.drawings.selected = null; });
    await page.mouse.click(hitBox.x + hitBox.width / 2 + 9, hitBox.y + hitBox.height / 2);
    await page.waitForFunction(() => document.querySelector('#drawing-settings')?.dataset.drawingTab === 'text', null, { timeout: 5000 });
    assert.equal(await page.locator('.drawing-settings-dialog [data-tab="text"]').count(), 1, 'settings expose a Metin tab for trend lines');
    await page.fill('#drawing-text', 'Destek çizgisi');
    await page.fill('#drawing-text-color', '#ff0000');
    await page.locator('#drawing-settings button[type="submit"]').click();
    await page.waitForFunction(() => window.__alfaDebug.drawings.current()?.text === 'Destek çizgisi', null, { timeout: 5000 });
    assert.equal(await page.evaluate(() => window.__alfaDebug.drawings.current()?.textColor), '#ff0000', 'text colour is saved');
    const rendered = await page.evaluate(() => {
      const engine = window.__alfaDebug.drawings, drawing = engine.current();
      const group = engine.svg.querySelector(`[data-id="${drawing.id}"]`);
      const node = group.querySelector('text.drawing-user-text');
      const end = engine.project(drawing.points[1]);
      return { text: node?.textContent, fill: node?.getAttribute('fill'),
        x: Number(node?.getAttribute('x')), y: Number(node?.getAttribute('y')), end,
        plus: group.querySelectorAll('circle[data-handle="text"]').length };
    });
    assert.match(rendered.text, /Destek çizgisi/, 'user text renders on the trend line');
    assert.equal(rendered.fill, '#ff0000', 'user text uses the chosen text colour');
    assert.equal(rendered.plus, 0, 'invisible text area disappears once text exists');
    assert.ok(Math.abs(rendered.x - rendered.end.x) < 200 && rendered.y < rendered.end.y,
      `text sits above the top-right endpoint (${rendered.x},${rendered.y} vs ${rendered.end.x},${rendered.end.y})`);
    // Horizontal line: text sits at the top-right in empty space.
    await page.evaluate(() => window.__alfaDebug.drawings.setTool('horizontal'));
    await page.mouse.click(chart.x + chart.width * .5, chart.y + chart.height * .42);
    await page.waitForFunction(() => window.__alfaDebug.drawings.current()?.type === 'horizontal');
    await page.evaluate(() => window.__alfaDebug.drawings.openSettingsModal('text'));
    await page.waitForFunction(() => document.querySelector('#drawing-settings')?.dataset.drawingTab === 'text', null, { timeout: 5000 });
    await page.fill('#drawing-text', 'Direnç');
    await page.locator('#drawing-settings button[type="submit"]').click();
    await page.waitForFunction(() => window.__alfaDebug.drawings.current()?.text === 'Direnç', null, { timeout: 5000 });
    const horizontal = await page.evaluate(() => {
      const engine = window.__alfaDebug.drawings, drawing = engine.current();
      const group = engine.svg.querySelector(`[data-id="${drawing.id}"]`);
      const node = group.querySelector('text.drawing-user-text');
      return { text: node?.textContent, x: Number(node?.getAttribute('x')), width: engine.dimensions().width };
    });
    assert.match(horizontal.text, /Direnç/);
    assert.ok(horizontal.x > horizontal.width * .7, `horizontal text sits top-right: ${horizontal.x}/${horizontal.width}`);
    // Double-pressing the rendered text (clear of the selection toolbar at
    // the right edge) reopens the Metin tab. Aim at an actual glyph pixel:
    // the text bounding-box centre can fall between letters.
    const glyphPoint = await page.evaluate(() => {
      const node = document.querySelector('.drawing.selected text.drawing-user-text');
      const r = node.getBoundingClientRect();
      for (let x = r.x + 2; x < r.x + r.width - 2; x += 2) {
        for (let y = r.y + 2; y < r.y + r.height - 2; y += 2) {
          if (document.elementFromPoint(x, y)?.closest?.('.drawing-user-text')) return { x, y };
        }
      }
      return null;
    });
    assert.ok(glyphPoint, 'horizontal text has a clickable glyph point');
    await page.mouse.dblclick(glyphPoint.x, glyphPoint.y);
    await page.waitForFunction(() => document.querySelector('#drawing-settings')?.dataset.drawingTab === 'text', null, { timeout: 5000 });
    await page.evaluate(() => window.__alfaDebug.drawings.settingsModal?.close());
  }, 1440, 900);
  await check('ui refresh: pair cards, indicator tiles, prominent brand, news bubbles and named screenshot', async page => {
    await page.evaluate(() => {
      const from = Date.parse('2026-11-20T04:00:00Z') / 1000, to = Date.parse('2026-11-20T12:00:00Z') / 1000;
      window.__alfaDebug.chart.timeScale().setVisibleRange({ from, to });
    });
    await page.waitForSelector('.chart-news-bubble', { state: 'visible', timeout: 8000 });
    const news = await page.evaluate(() => {
      const chart = document.querySelector('#chart').getBoundingClientRect();
      const bubbles = [...document.querySelectorAll('.chart-news-bubble')];
      return {
        count: bubbles.length,
        labels: bubbles.map(b => b.getAttribute('aria-label')),
        clustered: bubbles.some(b => b.querySelector('.chart-news-count')),
        boxes: bubbles.map(b => { const r = b.getBoundingClientRect(); return { bottomGap: Math.round(chart.bottom - r.bottom), star: b.textContent.includes('★') }; }),
        events: window.__alfaDebug.chartNews?.events?.length,
      };
    });
    assert.ok(news.count >= 1, `★ news bubbles render on the time axis: ${JSON.stringify(news)}`);
    assert.equal(news.events, 2, 'only the two high-impact events are kept');
    assert.ok(news.boxes.every(b => b.bottomGap >= 24 && b.bottomGap <= 90 && b.star), `bubbles sit directly above the time numbers: ${JSON.stringify(news.boxes)}`);
    await page.locator('.chart-news-bubble').first().hover();
    await page.waitForFunction(() => !document.querySelector('.chart-news-pop')?.hidden, null, { timeout: 5000 });
    const popText = await page.locator('.chart-news-pop').innerText();
    assert.match(popText, /TÜFE|Tarım Dışı/, `popover shows the Turkish headline: ${popText}`);
    assert.match(popText, /Beklenti:/, 'popover shows forecast/previous chips');
    await page.keyboard.press('Escape');
    // Bottom-left brand is a permanently expanded, prominent pill.
    const brand = await page.locator('#chart-brand-bl').evaluate(el => {
      const r = el.getBoundingClientRect();
      return { width: r.width, text: el.querySelector('.chart-brand-bl-text')?.getBoundingClientRect().width || 0, label: el.textContent.trim() };
    });
    assert.ok(brand.width > 110 && brand.text > 60, `brand starts expanded: ${JSON.stringify(brand)}`);
    assert.match(brand.label, /ALFA CHARTS/);
    // Pair explorer: card rows with split base/quote and venue pills.
    await page.click('#market-title');
    await page.waitForSelector('.pair-explorer-row', { state: 'visible', timeout: 5000 });
    const pair = await page.evaluate(() => {
      const row = document.querySelector('.pair-explorer-row[data-pair-row="BTCUSDT"]');
      return { strong: row?.querySelector('strong')?.textContent.trim(), quote: !!row?.querySelector('.pair-quote'),
        pills: row?.querySelectorAll('.pair-source').length, badge: !!row?.querySelector('.market-badge') };
    });
    assert.equal(pair.quote, true, 'pair row splits base and quote');
    assert.match(pair.strong, /BTC/);
    assert.ok(pair.pills >= 2 && pair.badge, `pair row has venue pills and badge: ${JSON.stringify(pair)}`);
    await page.click('#pair-close');
    // Indicator catalogue: visual tiles and category counts.
    await page.click('#indicators-manage');
    await page.waitForSelector('.study-row .study-tile', { state: 'visible', timeout: 5000 });
    const studies = await page.evaluate(() => ({
      tiles: document.querySelectorAll('.study-tile').length,
      counts: document.querySelectorAll('.cat-count').length,
      sample: document.querySelector('.study-tile')?.textContent,
    }));
    assert.ok(studies.tiles > 5 && studies.counts >= 10, `indicator tiles and category counts render: ${JSON.stringify(studies)}`);
    await page.click('#ind-close');
    // Screenshot badge carries the signed-in display name.
    const shot = await page.evaluate(async () => {
      document.getElementById('account-name').textContent = 'Test Trader';
      const name = window.__alfaDebug.share.displayName();
      const canvas = await window.__alfaDebug.share.buildScreenshot();
      return { name, branding: window.__alfaDebug.share.branding, w: canvas.width, h: canvas.height,
        corner: [...canvas.getContext('2d').getImageData(12, canvas.height - 12, 1, 1).data] };
    });
    assert.equal(shot.name, 'Test Trader', 'screenshot credit uses the account display name');
    assert.equal(shot.branding, 'ALFA CHARTS');
    assert.ok(shot.w > 800 && shot.h > 400, 'screenshot canvas renders');
  }, 1440, 900);
  await check('double-click safety, live position progress, 1px default and magnet levels', async page => {
    const chart = await page.locator('#chart').boundingBox();
    // Magnet starts ON (strong) on a fresh profile and cycles weak/strong/off.
    const magnet0 = await page.evaluate(() => {
      const e = window.__alfaDebug.drawings, b = document.getElementById('magnet-toggle');
      return { level: e.magnetLevel, pressed: b.getAttribute('aria-pressed'), title: b.title };
    });
    assert.equal(magnet0.level, 2, 'magnet defaults to strong on page load');
    assert.equal(magnet0.pressed, 'true');
    assert.match(magnet0.title, /güçlü/i);
    await page.click('#magnet-toggle');
    assert.equal(await page.evaluate(() => window.__alfaDebug.drawings.magnetLevel), 0, 'click cycles strong to off');
    assert.equal(await page.evaluate(() => window.__alfaDebug.drawings.magnet), false);
    await page.click('#magnet-toggle');
    assert.equal(await page.evaluate(() => window.__alfaDebug.drawings.magnetLevel), 1, 'click cycles off to weak');
    await page.click('#magnet-toggle');
    assert.equal(await page.evaluate(() => window.__alfaDebug.drawings.magnetLevel), 2, 'click cycles weak to strong');
    await page.click('#magnet-toggle');
    assert.equal(await page.evaluate(() => window.__alfaDebug.drawings.magnet), false, 'leave magnet off for predictable geometry');
    // New lines start at 1px and the text handle carries no plus glyph.
    await page.evaluate(() => window.__alfaDebug.drawings.setTool('trend'));
    await page.mouse.click(chart.x + chart.width * .3, chart.y + chart.height * .55);
    await page.mouse.click(chart.x + chart.width * .62, chart.y + chart.height * .35);
    await page.waitForFunction(() => window.__alfaDebug.drawings.current()?.type === 'trend');
    const trendState = await page.evaluate(() => {
      const e = window.__alfaDebug.drawings, d = e.current();
      const g = e.svg.querySelector(`[data-id="${d.id}"]`);
      return { width: d.width, plusGlyphs: [...g.querySelectorAll('text')].filter(t => t.textContent.trim() === '+').length,
        textHandle: g.querySelectorAll('circle[data-handle="text"]').length };
    });
    assert.equal(trendState.width, 1, 'new trend lines default to 1px');
    assert.equal(trendState.plusGlyphs, 0, 'no plus glyph is rendered');
    assert.equal(trendState.textHandle, 1, 'quiet text handle still exists');
    // Long position: live progress fill follows the last close and flips colour.
    await page.evaluate(() => window.__alfaDebug.drawings.setTool('long'));
    await page.mouse.click(chart.x + chart.width * .3, chart.y + chart.height * .5);
    await page.mouse.click(chart.x + chart.width * .6, chart.y + chart.height * .66);
    await page.waitForFunction(() => window.__alfaDebug.drawings.current()?.type === 'long');
    const progress = await page.evaluate(() => {
      const e = window.__alfaDebug.drawings, d = e.current();
      const latest = e.getBars().at(-1), original = latest.close;
      const sample = price => {
        latest.close = price; e.render();
        const node = e.svg.querySelector(`[data-id="${d.id}"] rect.drawing-position-progress`);
        const liveLine = e.svg.querySelector(`[data-id="${d.id}"] line.drawing-position-live`);
        return { fill: node?.getAttribute('fill'), height: Number(node?.getAttribute('height') || 0),
          phase: node?.getAttribute('data-position-progress'), line: !!liveLine };
      };
      try {
        const entry = d.points[0].price, stop = d.points[1].price, target = d.target;
        return { profit: sample((entry + target) / 2), loss: sample((entry + stop) / 2), entry, target, stop,
          profitColor: d.profitColor, lossColor: d.lossColor };
      } finally { latest.close = original; e.render(); }
    });
    assert.equal(progress.profit.phase, 'profit');
    assert.equal(progress.profit.fill, progress.profitColor, 'profit progress uses the profit colour');
    assert.ok(progress.profit.height > 0 && progress.profit.line, 'profit progress fills and draws the live line');
    assert.equal(progress.loss.phase, 'loss');
    assert.equal(progress.loss.fill, progress.lossColor, 'loss progress flips to the loss colour');
    // Double-clicking the position zone opens settings and never deletes it.
    const zone = page.locator('.drawing.selected [data-position-zone="reward"]');
    const zb = await zone.boundingBox();
    await page.mouse.dblclick(zb.x + zb.width / 2, zb.y + zb.height / 2);
    await page.waitForFunction(() => !!window.__alfaDebug.drawings.settingsModal, null, { timeout: 5000 });
    assert.equal(await page.evaluate(() => window.__alfaDebug.drawings.history.doc.drawings.filter(x => x.type === 'long').length), 1,
      'double-click on the position keeps it');
    await page.evaluate(() => window.__alfaDebug.drawings.settingsModal?.close());
    await page.waitForTimeout(200);
    // Double-clicking empty plot hides the volume pane too; a second restores it.
    const volumeVisible = () => page.evaluate(() => window.__alfaDebug.studiesUI.active().find(d => d.id === 'volume')?.visible);
    assert.equal(await volumeVisible(), true);
    await page.mouse.dblclick(chart.x + chart.width * .85, chart.y + chart.height * .18);
    await page.waitForFunction(() => window.__alfaDebug.studiesUI.active().find(d => d.id === 'volume')?.visible === false, null, { timeout: 5000 });
    assert.equal(await page.evaluate(() => window.__alfaDebug.drawings.history.doc.drawings.filter(x => x.type === 'long').length), 1,
      'double-click on empty plot keeps the position too');
    await page.mouse.dblclick(chart.x + chart.width * .85, chart.y + chart.height * .18);
    await page.waitForFunction(() => window.__alfaDebug.studiesUI.active().find(d => d.id === 'volume')?.visible === true, null, { timeout: 5000 });
    // Horizontal line price label sits at the top-left above the line start.
    await page.evaluate(() => window.__alfaDebug.drawings.setTool('horizontal'));
    await page.mouse.click(chart.x + chart.width * .5, chart.y + chart.height * .42);
    await page.waitForFunction(() => window.__alfaDebug.drawings.current()?.type === 'horizontal');
    const hLabel = await page.evaluate(() => {
      const e = window.__alfaDebug.drawings, d = e.current();
      const g = e.svg.querySelector(`[data-id="${d.id}"]`);
      const node = [...g.querySelectorAll('text.drawing-label')].find(t => /[0-9]/.test(t.textContent));
      return { x: Number(node?.getAttribute('x')), y: Number(node?.getAttribute('y')), lineY: e.project(d.points[0]).y };
    });
    assert.ok(hLabel.x <= 24, `horizontal price label at left edge: x=${hLabel.x}`);
    assert.ok(hLabel.y < hLabel.lineY, `horizontal price label above the line: ${hLabel.y} < ${hLabel.lineY}`);
  }, 1440, 900);
  await check('landscape mobile legend remains vertical', async page => {
    assert.equal(await page.locator('#study-legend').evaluate(el => getComputedStyle(el).flexDirection), 'column');
  }, 844, 390);
  await check('typed timeframe shortcuts do not open symbol search', async page => {
    const chart = await page.locator('#chart').boundingBox();
    await page.mouse.click(chart.x + chart.width * .6, chart.y + chart.height * .4);
    for (const [keys, value] of [['3', '3m'], ['4', '4h'], ['1d', '1d'], ['4h', '4h'], ['15m', '15m']]) {
      await page.keyboard.type(keys, { delay: 150 });
      await page.waitForFunction(value => window.__alfaDebug.interval === value && new URL(location.href).searchParams.get('interval') === value, value);
      assert.equal(await page.locator('dialog[open].pair-explorer-dialog').count(), 0);
    }
    await page.keyboard.type('e');
    assert.equal(await page.locator('#pair-query').inputValue(), 'E');
    await page.locator('#pair-query').fill('4h');
    assert.equal(await page.evaluate(() => window.__alfaDebug.interval), '15m');
  }, 1440, 900);
  await check('single watchlist rail collapses and section removal keeps pairs', async page => {
    assert.equal(await page.locator('#list-toggle').count(), 0);
    const toggle = page.locator('#right-mode-watch');
    const chart = page.locator('#chart');
    const initial = (await chart.boundingBox()).width;
    await toggle.click();
    await page.waitForFunction(initial => document.querySelector('#chart').clientWidth > initial + 180, initial);
    assert.equal(await toggle.getAttribute('aria-pressed'), 'false');
    await page.locator('#right-mode-data').click();
    assert.equal(await page.locator('#right-data').isVisible(), true);
    await toggle.click();
    assert.equal(await page.locator('#right-watchlist').isVisible(), true);
    await page.evaluate(() => {
      const watch = window.__alfaDebug.watchlist;
      const list = watch.doc.lists.find(list => list.id === watch.doc.activeListId);
      list.sections = [{ id: 'genel', name: 'Genel', symbols: ['BTCUSDT'] }, { id: 'ana', name: 'Ana Pairler', symbols: ['ETHUSDT'] }];
      watch.save(); watch.render();
    });
    const remove = page.getByRole('button', { name: 'Genel bölümünü sil' });
    page.once('dialog', dialog => dialog.dismiss());
    await remove.click();
    assert.equal(await remove.isVisible(), true);
    page.once('dialog', dialog => dialog.accept());
    await remove.click();
    assert.equal(await remove.count(), 0);
    assert.equal(await page.locator('[data-watch-section=unassigned] [data-symbol=BTCUSDT]').isVisible(), true);
    assert.equal(await page.locator('[data-watch-section=section-ana] [data-symbol=ETHUSDT]').isVisible(), true);
    assert.equal(await page.evaluate(() => window.__alfaDebug.symbol), 'BTCUSDT');
  }, 1440, 900);
  await check('drawing tools can be searched and guide the next touch', async page => {
    const sheet = page.locator('#mobile-tools-sheet'), search = page.locator('#mobile-tool-query');
    await page.locator('#mobile-draw-fab-button').tap();
    await search.fill('miknatis');
    assert.equal(await page.locator('#mobile-all-tools [data-mobile-action=magnet]').isVisible(), true);
    await search.fill('kutu');
    const box = page.locator('#mobile-all-tools [data-tool=rectangle]');
    assert.equal(await box.isVisible(), true);
    await page.locator('#mobile-all-tools [data-fav-tool=rectangle]').tap();
    assert.equal(await sheet.isVisible(), true);
    assert.equal(await page.evaluate(() => window.__alfaDebug.drawings.tool), 'cursor');
    await box.tap();
    const hint = page.locator('#mobile-draw-hint');
    assert.match(await hint.textContent(), /başlangıç noktasını seçin/);
    const chart = await page.locator('#chart').boundingBox();
    await page.touchscreen.tap(chart.x + chart.width * .25, chart.y + chart.height * .42);
    assert.match(await hint.textContent(), /ikinci noktayı seçin/);
    await page.touchscreen.tap(chart.x + chart.width * .45, chart.y + chart.height * .55);
    assert.equal(await page.evaluate(() => window.__alfaDebug.drawings.current().type), 'rectangle');
  });
  await check('desktop drawing flyout keeps its anchor after favoriting', async page => {
    const group = page.locator('#drawing-tools [data-group=shapes]');
    await group.click();
    const menu = page.locator('.tool-flyout');
    assert.match(await menu.textContent(), /Fiyat ve zaman bölgesini kutula/);
    await menu.locator('[data-favorite=rectangle]').click();
    assert.equal(await group.getAttribute('aria-expanded'), 'true');
    assert.equal(await menu.locator('[data-favorite=rectangle]').getAttribute('aria-pressed'), 'true');
    await page.keyboard.press('Escape');
    assert.equal(await menu.count(), 0);
    assert.equal(await group.evaluate(button => document.activeElement === button), true);
  }, 1440, 900);
  for (const [width, height] of [[1440, 900], [390, 844]]) await check(`chart navigation returns to the newest candle at ${width}x${height}`, async page => {
    const desktop = width === 1440;
    await page.waitForFunction(() => window.__alfaDebug.ready);
    const span = () => page.evaluate(() => {
      const { from, to } = window.__alfaDebug.chart.timeScale().getVisibleLogicalRange();
      return to - from;
    });
    if (!desktop) await page.locator('#mobile-menu-open').tap();
    await page.evaluate(() => {
      const { chart, history } = window.__alfaDebug;
      chart.timeScale().setVisibleLogicalRange({ from: history.length - 120, to: history.length + 6 });
    });
    const start = await span();
    await page.locator(`${desktop ? '.chart-navigation' : '#mobile-menu-sheet'} [data-chart-navigation=zoom-in]`).click();
    const zoomed = await span();
    assert.ok(zoomed < start, `zoom must reduce the visible bar span (${start} → ${zoomed})`);
    if (desktop) {
      await page.locator('.chart-navigation [data-range="86400"]').click();
      await page.waitForFunction(() => document.querySelector('#menu-range-1d').getAttribute('aria-pressed') === 'true');
      assert.equal(await page.locator('#chart-timezone').isVisible(), true);
    }
    const back = page.locator('#chart-return-latest');
    await page.evaluate(() => window.__alfaDebug.chart.timeScale().setVisibleLogicalRange({ from: 120, to: 220 }));
    await back.waitFor({ state: 'visible' });
    await back.click();
    await back.waitFor({ state: 'hidden' });
    assert.ok(await page.evaluate(() => {
      const { chart, history } = window.__alfaDebug;
      return chart.timeScale().getVisibleLogicalRange().to >= history.length - 1;
    }));
  }, width, height);
  for (const [width, height] of [[1440, 900], [390, 844], [844, 390]]) {
    await check(`terminal chrome fits and opens a symbol at ${width}x${height}`, async page => {
      const phone = width < 1000, landscape = width > height;
      const title = page.locator('#market-title');
      assert.equal(await title.isVisible(), true);
      assert.equal(await page.locator('#market-legend-badge .market-badge-btc').isVisible(), true);
      if (phone) {
        if (landscape) {
          assert.equal(await page.locator('#mobile-chart-header').isVisible(), true, 'landscape Home pill must stay reachable');
          const home = await page.locator('#chart-home').boundingBox();
          const titleBox = await title.boundingBox();
          assert.ok(home.x > titleBox.x + titleBox.width - 1, 'landscape Home pill must stay clear of the pair title');
        } else {
          const header = await page.locator('#mobile-chart-header').boundingBox();
          const chart = await page.locator('#chart').boundingBox();
          assert.ok(chart.y >= header.y + header.height - 1, 'mobile chrome must not cover the plot');
        }
        const targets = ['#chart-home', '#chart-trade-tools-entry', '#mobile-menu-open', '#mobile-timeframe',
          '#mobile-watchlist-open', '#mobile-draw-fab-button', '[data-mobile-quick-tf="5m"]', '[data-mobile-quick-tf="4h"]'];
        for (const selector of targets) {
          const { height, hit } = await page.locator(selector).evaluate(el => {
            const r = el.getBoundingClientRect();
            return { height: r.height, hit: el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)) };
          });
          assert.ok(height >= 44 && hit, `${selector} must be visible and tappable`);
        }
      } else {
        assert.equal(await page.locator('#mobile-chart-header').isVisible(), false);
        assert.equal(await page.locator('#watch-rows [data-symbol=ETHUSDT] .market-badge-eth').isVisible(), true);
        await page.locator('#chart-type-button').click();
        assert.equal(await page.locator('#chart-type-panel').isVisible(), true);
        await page.keyboard.press('Escape');
      }
      await page.locator(phone ? '#mobile-market-pick' : '#market-picker').click();
      await page.locator('#pair-query').fill('ETHUSDT');
      const row = page.locator('.pair-explorer-row[data-pair-row=ETHUSDT]');
      assert.equal(await row.locator('.market-badge-eth').isVisible(), true);
      if (phone) {
        assert.equal(await row.locator('.pair-market-meta').isVisible(), true);
        assert.ok(await row.evaluate(el => el.scrollWidth <= el.clientWidth + 1), 'symbol actions must fit inside the mobile row');
        await row.locator('.pair-open').tap();
      } else await row.click();
      await page.waitForFunction(() => document.querySelector('#market-title').textContent.startsWith('ETHUSDT'));
      assert.equal(await page.locator('#market-legend-badge .market-badge-eth').isVisible(), true);
    }, width, height);
  }
  await check('gold uses selected provider and watchlist exposes stale source time', async page => {
    await page.route('**/api/access', async route => {
      const body = route.request().postDataJSON();
      const q = { price: 3600, change: .5, at: Date.now() - 900000, source: 'TradingView · OANDA:XAUUSD' };
      await route.fulfill({ json: body.op.includes('quotes')
        ? { ok: true, quotes: { 'OANDA:XAUUSD': q } }
        : { ok: true, chartable: false, quote: q } });
    });
    await page.evaluate(() => {
      const w = window.__alfaDebug.watchlist;
      w.symbols = ['BTCUSDT', 'OANDA:XAUUSD']; w.render(); w.select('OANDA:XAUUSD');
    });
    await page.waitForFunction(() => window.__alfaDebug.history[0]?.close === 3600);
    assert.equal(await page.evaluate(() => window.__alfaDebug.ready), true, 'a loaded quote-only feed is ready without being labelled a live candle feed');
    assert.match(await page.locator('.venue-tag').textContent(), /OANDA/);
    assert.equal(await page.evaluate(() => window.__alfaDebug.candles.data().length), 0, 'a quote-only feed must not paint synthetic OHLC candles');
    assert.match(await page.locator('#quote-only-readout').textContent(), /3[.,]600|3600/);
    await page.evaluate(() => {
      const w = window.__alfaDebug.watchlist;
      w.quotes.set('OANDA:XAUUSD', { price: 3600, change: .5, at: Date.now() - 900000, source: 'TradingView · OANDA:XAUUSD' }); w.paintQuotes();
    });
    assert.equal(await page.locator('[data-watch-price="OANDA:XAUUSD"]').getAttribute('data-freshness'), 'stale');
    assert.match(await page.locator('[data-watch-price="OANDA:XAUUSD"]').getAttribute('title'), /OANDA:XAUUSD/);
  });
  await check('desktop remains unchanged', async page => {
    assert.equal(await page.locator('body').evaluate(el => el.classList.contains('chart-first')), true);
    assert.equal(await page.locator('#mobile-watchlist-open').isVisible(), false);
    assert.equal(await page.evaluate(() => window.__alfaDebug.interval), '1h');
  }, 1440, 900);
  await check('embedded small panes retain compact non-intercepting legend', async page => {
    await page.goto(origin + '/alfa-charts.html?debug=1&embed=1');
    await page.waitForFunction(() => window.__alfaDebug?.ready);
    const state = await page.locator('#study-legend').evaluate(el => ({
      direction: getComputedStyle(el).flexDirection, pointer: getComputedStyle(el).pointerEvents,
      chipHeight: el.querySelector('.study-chip')?.getBoundingClientRect().height || 0
    }));
    assert.equal(state.direction, 'row');
    assert.equal(state.pointer, 'none');
    assert.ok(state.chipHeight < 30);
  }, 480, 520);
} finally { await browser.close(); }
fs.mkdirSync('.qa-reports/mobile-controls', { recursive: true });
fs.writeFileSync('.qa-reports/mobile-controls/results.json', JSON.stringify(results, null, 2));
console.log(JSON.stringify(results, null, 2));
if (results.some(r => r.result === 'FAIL')) process.exitCode = 1;
