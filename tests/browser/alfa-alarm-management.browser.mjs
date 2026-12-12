// Real Chromium assertions for the existing local price-alarm manager.
// Anonymous guest storage only; no real accounts, credentials or delivery.
// node tests/browser/alfa-alarm-management.browser.mjs --playwright=<path> --url=http://127.0.0.1:8832
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import path from 'node:path';

const arg = key => process.argv.find(s => s.startsWith(`--${key}=`))?.split('=').slice(1).join('=');
const { chromium } = await import(pathToFileURL(path.resolve(arg('playwright') || 'node_modules/playwright/index.mjs')));
const browser = await chromium.launch({ executablePath: arg('chrome') || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 950 }, serviceWorkers: 'block' });
const apiWrites = [], errors = [], results = [];
await context.addInitScript(() => {
  if (!/^https?:$/.test(location.protocol)) return;
  if (localStorage.getItem('alfa-alarms:v1:guest')) return;
  localStorage.setItem('alfa-watchlist:v1:guest', JSON.stringify({
    version: 2, name: 'Spot fixture', symbols: ['BTCUSDT', 'ETHUSDT', 'BNBUSDT', 'SOLUSDT']
  }));
  localStorage.setItem('alfa-watchlist:tv-migrated:v1:guest', '1');
  localStorage.setItem('alfa-alarms:v1:guest', JSON.stringify([
    { id: 'above-fire', symbol: 'BTCUSDT', cond: 'above', price: 1, note: 'auto fire', enabled: true,
      sound: 'none', repeat: 'once', volume: 0, createdAt: 1000 },
    { id: 'below-idle', symbol: 'BTCUSDT', cond: 'below', price: 1, note: 'idle below', enabled: true,
      sound: 'none', repeat: 'once', volume: 0, createdAt: 2000 },
    { id: 'pct-config', symbol: 'BTCUSDT', cond: 'pctUp', price: 60000, basePrice: 60000, pct: 2,
      note: 'configurable', enabled: false, sound: 'chime', repeat: 'three', volume: 0.5, createdAt: 3000 }
  ]));
  localStorage.removeItem('alfa-alarms:muted:v1:guest');
  localStorage.removeItem('alfa-alarms:history:v1:guest');
  Object.defineProperty(window, 'Notification', { configurable: true, value: class {
    static permission = 'denied';
    static async requestPermission() { return 'denied'; }
  } });
});
const page = await context.newPage();
page.on('pageerror', e => errors.push(e.message));
page.on('request', request => {
  if (request.method() === 'POST' && new URL(request.url()).pathname.startsWith('/api/')) apiWrites.push(request.url());
});
const origin = arg('url') || 'http://127.0.0.1:4181';
const debug = (fn, value) => page.evaluate(fn, value);
const storedAlarms = () => debug(() => JSON.parse(localStorage.getItem('alfa-alarms:v1:guest') || '[]'));
const storedMuted = () => debug(() => JSON.parse(localStorage.getItem('alfa-alarms:muted:v1:guest') || '[]'));
const storedHistory = () => debug(() => JSON.parse(localStorage.getItem('alfa-alarms:history:v1:guest') || '[]'));
const ready = () => page.waitForFunction(() => window.__alfaDebug?.ready && window.__alfaDebug.drawings.ready &&
  document.querySelector('#chart-loading')?.hidden === true, null, { timeout: 45000 });
const test = async (name, fn) => { await fn(); results.push(name); console.log('PASS', name); };
const openManager = async () => {
  await page.click('#alarm-toggle');
  await page.waitForFunction(() => !!document.querySelector('#alarm-form'), null, { timeout: 5000 });
};
const openAdvanced = async () => {
  if (await page.evaluate(() => document.querySelector('#alarm-advanced')?.open === true)) return;
  await page.click('#alarm-advanced-toggle');
  await page.waitForFunction(() => document.querySelector('#alarm-advanced')?.open === true, null, { timeout: 3000 });
};
const close = async () => {
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('dialog[open]'), null, { timeout: 5000 });
};

try {
  await page.goto(origin + '/alfa-charts.html?debug=1&symbol=BTCUSDT');
  await ready();

  await test('existing six-condition alarm fires from real chart data and records history', async () => {
    await page.waitForFunction(() => {
      const rows = JSON.parse(localStorage.getItem('alfa-alarms:v1:guest') || '[]');
      const history = JSON.parse(localStorage.getItem('alfa-alarms:history:v1:guest') || '[]');
      return rows.find(a => a.id === 'above-fire')?.triggered === true && history.length > 0;
    }, null, { timeout: 45000 });
    const fired = (await storedAlarms()).find(a => a.id === 'above-fire');
    const history = await storedHistory();
    const idle = (await storedAlarms()).find(a => a.id === 'below-idle');
    assert.ok(fired.triggerPrice > 1 && fired.triggeredAt > 0 && fired.count === 1);
    assert.equal(fired.repeat, 'once');
    assert.equal(history[0].symbol, 'BTCUSDT');
    assert.match(history[0].message, /Fiyat ≥ 1/);
    assert.equal(idle.triggered, false, 'a below alarm must not fire on a rising price');
  });

  await test('manager keeps the honest scope text and exactly the six implemented conditions', async () => {
    await openManager();
    const scope = await page.locator('#alarm-scope').textContent();
    assert.match(scope, /yerel alarm · BTCUSDT/);
    assert.match(scope, /Yalnızca bu sekme açıkken/);
    assert.match(scope, /7\/24 sunucu alarmı değildir/);
    assert.match(scope, /Replay sırasında çalışmaz/);
    assert.deepEqual(await page.locator('#alarm-cond option').evaluateAll(nodes => nodes.map(n => n.value)),
      ['above', 'below', 'crossAbove', 'crossBelow', 'pctUp', 'pctDown']);
    assert.equal(await page.locator('[data-edit-alarm]').count(), 3);
    assert.match(await page.locator('#alarm-list').textContent(), /Fiyat ≥ 1/);
    assert.match(await page.locator('#alarm-list').textContent(), /Fiyat ≤ 1/);
    assert.match(await page.locator('#alarm-list').textContent(), /tetiklendi/);
    assert.match(await page.locator('#alarm-list').textContent(), /duraklatıldı/);
    await close();
  });

  await test('manager toggles an alarm without deleting or changing its condition', async () => {
    await openManager();
    await page.click('[data-toggle-alarm="below-idle"]');
    await page.waitForFunction(() => document.querySelector('[data-toggle-alarm="below-idle"]')?.title === 'Etkinleştir', null, { timeout: 5000 });
    let idle = (await storedAlarms()).find(a => a.id === 'below-idle');
    assert.equal(idle.enabled, false);
    assert.equal(idle.cond, 'below');
    await page.click('[data-toggle-alarm="below-idle"]');
    await page.waitForFunction(() => document.querySelector('[data-toggle-alarm="below-idle"]')?.title === 'Devre dışı bırak', null, { timeout: 5000 });
    idle = (await storedAlarms()).find(a => a.id === 'below-idle');
    assert.equal(idle.enabled, true);
    await close();
  });

  await test('manager mutes and unmutes with persisted state and row feedback', async () => {
    await openManager();
    await page.click('[data-mute-alarm="below-idle"]');
    await page.waitForFunction(() => document.querySelector('[data-mute-alarm="below-idle"]')?.title === 'Sesi aç', null, { timeout: 5000 });
    assert.deepEqual(await storedMuted(), ['below-idle']);
    assert.match(await page.locator('#alarm-list').textContent(), /sessiz/);
    await page.click('[data-mute-alarm="below-idle"]');
    await page.waitForFunction(() => document.querySelector('[data-mute-alarm="below-idle"]')?.title === 'Sessize al', null, { timeout: 5000 });
    assert.deepEqual(await storedMuted(), []);
    await close();
  });

  await test('manager edits a condition while preserving identity and lifecycle state', async () => {
    const before = (await storedAlarms()).find(a => a.id === 'pct-config');
    await openManager();
    await page.click('[data-edit-alarm="pct-config"]');
    await page.waitForFunction(() => document.querySelector('#alarm-add')?.textContent.includes('güncelle'), null, { timeout: 5000 });
    await openAdvanced();
    assert.equal(await page.inputValue('#alarm-cond'), 'pctUp');
    assert.equal(await page.inputValue('#alarm-pct'), '2');
    assert.equal(await page.inputValue('#alarm-note'), 'configurable');
    await page.selectOption('#alarm-cond', 'below');
    await page.fill('#alarm-price', '42000');
    await page.fill('#alarm-note', 'edited');
    await page.selectOption('#alarm-repeat', 'always');
    await page.click('#alarm-add');
    await page.waitForFunction(() => JSON.parse(localStorage.getItem('alfa-alarms:v1:guest') || '[]')
      .find(a => a.id === 'pct-config')?.note === 'edited', null, { timeout: 8000 });
    const after = (await storedAlarms()).find(a => a.id === 'pct-config');
    assert.deepEqual({ cond: after.cond, price: after.price, note: after.note, repeat: after.repeat },
      { cond: 'below', price: 42000, note: 'edited', repeat: 'always' });
    assert.equal(after.id, before.id);
    assert.equal(after.enabled, before.enabled);
    assert.equal(after.createdAt, before.createdAt);
    await close();
  });

  await test('manager deletes an alarm and removes its mute entry', async () => {
    assert.equal((await storedAlarms()).length, 3);
    await openManager();
    await page.click('[data-mute-alarm="pct-config"]');
    await page.waitForFunction(() => document.querySelector('[data-muted-flag="pct-config"]') ||
      document.querySelector('[data-mute-alarm="pct-config"]')?.title === 'Sesi aç', null, { timeout: 5000 });
    assert.deepEqual(await storedMuted(), ['pct-config']);
    await page.click('[data-del-alarm="pct-config"]');
    await page.waitForFunction(() => !JSON.parse(localStorage.getItem('alfa-alarms:v1:guest') || '[]').some(a => a.id === 'pct-config'), null, { timeout: 5000 });
    assert.equal(await page.locator('[data-edit-alarm]').count(), 2);
    assert.deepEqual(await storedMuted(), [], 'deleting an alarm must clear its mute entry');
    await close();
  });

  await test('history button shows the recorded trigger without extra API writes', async () => {
    await openManager();
    await page.evaluate(() => { window.__historyAlert = ''; window.alert = text => { window.__historyAlert = text; }; });
    await page.click('#alarm-history');
    const text = await debug(() => window.__historyAlert);
    assert.match(text, /BTCUSDT/);
    assert.match(text, /Fiyat ≥ 1/);
    assert.deepEqual(apiWrites.filter(url => url.includes('chart-alarm-telegram') || url.includes('webhook')), []);
    await close();
  });

  await test('second chart right-click option creates a below price alarm', async () => {
    const before = (await storedAlarms()).length;
    const r = await page.locator('#chart').boundingBox();
    await page.mouse.click(r.x + 220, r.y + 190, { button: 'right' });
    const labels = await page.locator('.chart-context-menu button').allTextContents();
    assert.match(labels[2], /Alarm: fiyat ≤/);
    await page.getByRole('button', { name: /Alarm: fiyat ≤/ }).click();
    await page.waitForFunction(n => JSON.parse(localStorage.getItem('alfa-alarms:v1:guest') || '[]').length === n, before + 1, { timeout: 5000 });
    const added = (await storedAlarms()).at(-1);
    assert.equal(added.cond, 'below');
    assert.equal(added.note, 'Grafik sağ tık');
    assert.equal(added.symbol, 'BTCUSDT');
  });

  await test('chart price opens a configurable alarm and applies a named price line', async () => {
    const r = await page.locator('#chart').boundingBox();
    await page.mouse.click(r.x + 220, r.y + 190, { button: 'right' });
    await page.getByRole('button', { name: 'Bu fiyata alarm ekle…' }).click();
    assert.ok(Number(await page.locator('#alarm-price').inputValue()) > 0);
    await page.locator('#alarm-cond').selectOption('crossAbove');
    await page.locator('#alarm-price').fill('10000000');
    await openAdvanced();
    await page.locator('#alarm-name').fill('Sentetik hedef');
    await page.locator('#alarm-note').fill('Kesişim bildirimi');
    await page.evaluate(() => {
      const series = window.__alfaDebug.candles;
      const create = series.createPriceLine.bind(series);
      window.alarmLineOptions = [];
      series.createPriceLine = options => {
        window.alarmLineOptions.push(options);
        return create(options);
      };
    });
    await page.click('#alarm-add');
    await page.getByText('Sentetik hedef', { exact: false }).first().waitFor();
    const named = (await storedAlarms()).find(a => a.name === 'Sentetik hedef');
    assert.equal(named.note, 'Kesişim bildirimi');
    assert.equal(named.cond, 'crossAbove');
    assert.ok(await debug(() => window.alarmLineOptions.some(line => line.title === 'Sentetik hedef' && line.price === 10000000)));
    await close();
  });

  await test('two live tabs record a one-shot alarm and show its toast only once', async () => {
    const other = await context.newPage();
    try {
      await other.goto(origin + '/alfa-charts.html?debug=1&symbol=BTCUSDT');
      await other.waitForFunction(() => window.__alfaDebug?.ready);
      await openManager();
      await openAdvanced();
      await page.locator('#alarm-name').fill('Tek tetik');
      await page.locator('#alarm-price').fill('1');
      await page.locator('#alarm-repeat').selectOption('once');
      await page.click('#alarm-add');
      await close();
      const id = (await storedAlarms()).find(a => a.name === 'Tek tetik').id;
      await page.waitForFunction(id => JSON.parse(localStorage.getItem('alfa-alarms:history:v1:guest') || '[]').some(item => item.id === id), id);
      assert.equal((await storedHistory()).filter(item => item.id === id).length, 1);
      const toasts = await Promise.all([page, other].map(tab => tab.locator('.chart-alarm-toast').filter({ hasText: 'Tek tetik' }).count()));
      assert.equal(toasts[0] + toasts[1], 1);
    } finally {
      await other.close();
    }
  });

  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ passed: results.length, tests: results, pageErrors: errors,
    delivery: 'No external webhook/Telegram delivery verified; local fire path only' }, null, 2));
} catch (error) {
  console.error('FAIL', error.stack, '\nCompleted:', results, '\nPage errors:', errors, '\nAPI writes:', apiWrites);
  process.exitCode = 1;
} finally { await browser.close(); }
