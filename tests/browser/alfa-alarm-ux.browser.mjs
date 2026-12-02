// UX Polish 4 regression suite for the local price-alarm dialog.
// Anonymous guest storage only; no notification grant, credentials or delivery.
// node tests/browser/alfa-alarm-ux.browser.mjs --url=http(s)://<origin> --playwright=<path> --shots=<dir>
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const arg = key => process.argv.find(s => s.startsWith(`--${key}=`))?.split('=').slice(1).join('=');
const origin = arg('url');
assert.ok(origin && /^https?:\/\//.test(origin), '--url=http(s)://<origin> is required');
const shotDir = path.resolve(arg('shots') || '.qa-reports/ux-polish4/suite');
fs.mkdirSync(shotDir, { recursive: true });
const { chromium, devices } = await import(pathToFileURL(path.resolve(arg('playwright') || 'node_modules/playwright/index.mjs')));
const browser = await chromium.launch({
  executablePath: arg('chrome') || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true
});

const results = [], errors = [];
let step = 'boot';

const seed = () => {
  if (!/^https?:$/.test(location.protocol)) return;
  if (sessionStorage.getItem('__alarmUX4Seed')) return;
  sessionStorage.setItem('__alarmUX4Seed', '1');
  localStorage.setItem('alfa-alarms:v1:guest', JSON.stringify([
    { id: 'ux-above', symbol: 'BTCUSDT', cond: 'above', price: 999999999, note: 'Üst bant', enabled: true,
      sound: 'none', repeat: 'once', volume: 0, createdAt: 1000 },
    { id: 'ux-below', symbol: 'BTCUSDT', cond: 'below', price: 1, note: 'Alt bant', enabled: false,
      sound: 'chime', repeat: 'always', volume: 0.4, createdAt: 2000 }
  ]));
  localStorage.removeItem('alfa-alarms:muted:v1:guest');
  localStorage.removeItem('alfa-alarms:history:v1:guest');
  Object.defineProperty(window, 'Notification', { configurable: true, value: class {
    static permission = 'denied';
    static async requestPermission() { return 'denied'; }
  } });
};

const ready = page => page.waitForFunction(() => window.__alfaDebug?.ready === true &&
  window.__alfaDebug.drawings?.ready === true && document.querySelector('#chart-loading')?.hidden === true,
  null, { timeout: 45000 });

const stored = page => page.evaluate(() => JSON.parse(localStorage.getItem('alfa-alarms:v1:guest') || '[]'));
const closeDialog = page => page.keyboard.press('Escape').then(() =>
  page.waitForFunction(() => !document.querySelector('dialog[open]'), null, { timeout: 5000 }));

const openAlarm = async page => {
  const phone = await page.evaluate(() => window.innerWidth <= 932);
  if (phone) {
    await page.click('#mobile-menu-open');
    await page.waitForFunction(() => document.body.classList.contains('menu-open'), null, { timeout: 5000 });
    await page.click('#menu-alarm');
  } else {
    await page.click('#alarm-toggle');
  }
  await page.waitForFunction(() => !!document.querySelector('#alarm-form'), null, { timeout: 5000 });
};

const openAdvanced = async page => {
  const toggle = page.locator('#alarm-advanced-toggle');
  assert.equal(await toggle.count(), 1, 'advanced settings toggle must exist');
  if (!(await page.evaluate(() => document.querySelector('#alarm-advanced')?.open === true))) {
    await toggle.click();
    await page.waitForFunction(() => document.querySelector('#alarm-advanced')?.open === true, null, { timeout: 3000 });
  }
};

const layout = page => page.evaluate(() => {
  const box = selector => {
    const node = document.querySelector(selector), r = node?.getBoundingClientRect();
    if (!r) return null;
    return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height),
      top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right),
      visible: (node.checkVisibility ? node.checkVisibility({ checkVisibilityCSS: true, checkOpacity: true }) : true) &&
        getComputedStyle(node).display !== 'none' };
  };
  const dialog = document.querySelector('dialog[open]');
  const visible = selector => {
    const node = document.querySelector(selector), r = node?.getBoundingClientRect(), style = node ? getComputedStyle(node) : null;
    const painted = node?.checkVisibility ? node.checkVisibility({ checkVisibilityCSS: true, checkOpacity: true }) : true;
    return !!node && !!r && r.width > 0 && r.height > 0 && style.display !== 'none' && style.visibility !== 'hidden' && painted;
  };
  const target = selector => {
    const node = document.querySelector(selector), r = node?.getBoundingClientRect();
    return { exists: !!node, visible: visible(selector), w: r ? Math.round(r.width) : 0, h: r ? Math.round(r.height) : 0 };
  };
  return {
    viewport: { w: window.innerWidth, h: window.innerHeight },
    dialog: box('dialog[open]'), content: box('dialog[open] .dialog-content'),
    scope: box('#alarm-scope'), quick: box('#alarm-scope .alarm-scope-quick'),
    primary: box('.alarm-primary'), symbol: box('#alarm-symbol'), condition: box('#alarm-cond'),
    price: box('#alarm-price'), repeat: box('#alarm-repeat'), add: box('#alarm-add'),
    advancedToggle: box('#alarm-advanced-toggle'), advancedOpen: document.querySelector('#alarm-advanced')?.open === true,
    scopeDetailsOpen: document.querySelector('#alarm-scope-details')?.open === true,
    advancedControls: ['#alarm-pct', '#alarm-note', '#alarm-sound', '#alarm-volume', '#alarm-test-sound',
      '#alarm-telegram', '#alarm-webhook', '#alarm-permission'].map(selector => [selector, target(selector)]),
    list: box('#alarm-list'), listHead: box('.alarm-list-head'),
    horizontalOverflow: Math.max(0, document.documentElement.scrollWidth - window.innerWidth),
    dialogScrollable: dialog ? dialog.scrollHeight > dialog.clientHeight + 1 : false,
    scopeText: (document.querySelector('#alarm-scope')?.textContent || '').replace(/\s+/g, ' ').trim(),
    symbolReadonly: document.querySelector('#alarm-symbol')?.readOnly === true
  };
});

const assertCompact = (label, data, { allowScroll = false } = {}) => {
  assert.ok(data.dialog, `${label}: dialog missing`);
  assert.ok(data.dialog.top >= -1 && data.dialog.bottom <= data.viewport.h + 1,
    `${label}: dialog outside viewport ${JSON.stringify(data.dialog)}`);
  assert.ok(data.horizontalOverflow <= 1, `${label}: horizontal overflow ${data.horizontalOverflow}px`);
  assert.ok(data.quick && data.quick.bottom <= data.viewport.h, `${label}: scope warning not visible`);
  for (const key of ['condition', 'price', 'repeat', 'add']) {
    assert.ok(data[key] && data[key].visible === true, `${label}: missing primary ${key}`);
  }
  assert.ok(data.price.bottom <= data.viewport.h + 1, `${label}: price below the fold ${data.price.bottom}`);
  assert.ok(data.add.bottom <= data.viewport.h + 1, `${label}: create button below the fold ${data.add.bottom}`);
  if (!allowScroll) assert.ok(!data.dialogScrollable, `${label}: primary dialog still scrolls`);
};

const test = async (name, fn) => { await fn(); results.push(name); console.log('PASS', name); };

try {
  const desktopContext = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' });
  await desktopContext.addInitScript(seed);
  const page = await desktopContext.newPage();
  page.on('pageerror', error => errors.push(`desktop: ${error.message}`));
  await page.goto(`${origin}/alfa-charts.html?debug=1&symbol=BTCUSDT&interval=15m`, { waitUntil: 'domcontentloaded' });
  await ready(page);

  step = 'desktop-primary-layout';
  await test('desktop dialog is compact, primary-first and keeps the scope warning', async () => {
    await openAlarm(page);
    const data = await layout(page);
    assertCompact('desktop', data);
    assert.ok(data.dialog.w <= 580 && data.dialog.h <= 640,
      `desktop dialog too tall/wide ${data.dialog.w}x${data.dialog.h}`);
    assert.ok(data.symbol && data.symbol.visible && data.symbolReadonly, 'symbol must be a visible read-only primary field');
    assert.ok(data.primary && data.primary.bottom <= data.dialog.bottom, 'primary fields must lead the form');
    assert.ok(data.add.y < data.list.y, 'create button must stay above the saved list');
    assert.match(data.scopeText, /Yalnızca bu sekme açıkken/);
    assert.match(data.scopeText, /7\/24 sunucu alarmı değildir/);
    assert.match(data.scopeText, /Replay sırasında çalışmaz/);
    assert.match(data.scopeText, /Telegram ve webhook/);
    assert.equal(await page.locator('#alarm-symbol').inputValue(), 'BTCUSDT');
    await page.screenshot({ path: path.join(shotDir, 'alfa-alarm-desktop.png') });
  });

  step = 'desktop-advanced-grouping';
  await test('advanced settings stay collapsed but all original controls remain reachable', async () => {
    const closed = await layout(page);
    assert.equal(closed.advancedOpen, false, 'advanced settings must be collapsed initially');
    assert.equal(closed.scopeDetailsOpen, false, 'long scope text must be collapsed initially');
    for (const [selector, target] of closed.advancedControls) {
      assert.equal(target.visible, false, `${selector} must not crowd the first screen`);
    }
    await page.click('#alarm-advanced-toggle');
    await page.waitForFunction(() => document.querySelector('#alarm-advanced')?.open === true, null, { timeout: 3000 });
    const opened = await layout(page);
    for (const [selector, target] of opened.advancedControls) {
      assert.equal(target.visible, true, `${selector} disappeared from advanced settings`);
      assert.ok(target.w > 0 && target.h > 0, `${selector} has no hit area`);
    }
    assert.equal(await page.locator('#alarm-sound option').count(), 7);
    assert.equal(await page.locator('#alarm-repeat option').count(), 3);
    assert.equal(await page.locator('#alarm-cond option').count(), 6);
    assert.match(await page.locator('.alarm-list-head').textContent(), /Kayıtlı alarmlar/);
    await page.screenshot({ path: path.join(shotDir, 'alfa-alarm-desktop-advanced.png') });
    await closeDialog(page);
  });

  step = 'desktop-create-edit-repeat';
  await test('price alarm create, condition/price/repeat edit, toggle and delete persist', async () => {
    await openAlarm(page);
    await page.selectOption('#alarm-cond', 'above');
    await page.fill('#alarm-price', '12345');
    await page.selectOption('#alarm-repeat', 'always');
    await page.click('#alarm-add');
    await page.waitForFunction(() => JSON.parse(localStorage.getItem('alfa-alarms:v1:guest') || '[]')
      .some(a => a.note === '' && a.price === 12345 && a.repeat === 'always'), null, { timeout: 8000 });
    const created = (await stored(page)).find(a => a.price === 12345 && a.repeat === 'always');
    assert.ok(created?.id);

    await page.click(`[data-edit-alarm="${created.id}"]`);
    await page.waitForFunction(() => document.querySelector('#alarm-add')?.textContent.includes('güncelle'), null, { timeout: 5000 });
    assert.equal(await page.inputValue('#alarm-cond'), 'above');
    assert.equal(await page.inputValue('#alarm-price'), '12345');
    assert.equal(await page.inputValue('#alarm-repeat'), 'always');
    await page.selectOption('#alarm-cond', 'below');
    await page.fill('#alarm-price', '42000');
    await page.selectOption('#alarm-repeat', 'three');
    await openAdvanced(page);
    await page.fill('#alarm-note', 'UX4 düzenleme');
    await page.click('#alarm-add');
    await page.waitForFunction(id => JSON.parse(localStorage.getItem('alfa-alarms:v1:guest') || '[]')
      .find(a => a.id === id)?.note === 'UX4 düzenleme', created.id, { timeout: 8000 });
    const edited = (await stored(page)).find(a => a.id === created.id);
    assert.deepEqual({ cond: edited.cond, price: edited.price, repeat: edited.repeat, note: edited.note },
      { cond: 'below', price: 42000, repeat: 'three', note: 'UX4 düzenleme' });

    await page.click(`[data-toggle-alarm="${created.id}"]`);
    await page.waitForFunction(id => JSON.parse(localStorage.getItem('alfa-alarms:v1:guest') || '[]')
      .find(a => a.id === id)?.enabled === false, created.id, { timeout: 5000 });
    await page.click(`[data-toggle-alarm="${created.id}"]`);
    await page.waitForFunction(id => JSON.parse(localStorage.getItem('alfa-alarms:v1:guest') || '[]')
      .find(a => a.id === id)?.enabled === true, created.id, { timeout: 5000 });

    await page.reload({ waitUntil: 'domcontentloaded' });
    await ready(page);
    assert.equal((await stored(page)).find(a => a.id === created.id)?.note, 'UX4 düzenleme');

    await openAlarm(page);
    await page.click(`[data-del-alarm="${created.id}"]`);
    await page.waitForFunction(id => !JSON.parse(localStorage.getItem('alfa-alarms:v1:guest') || '[]')
      .some(a => a.id === id), created.id, { timeout: 5000 });
    assert.equal((await stored(page)).length, 2);
    await closeDialog(page);
  });

  step = 'storage-failure-and-permission';
  await test('storage failure and denied permission report errors without false success', async () => {
    await openAlarm(page);
    await page.evaluate(() => {
      const original = Storage.prototype.setItem;
      window.__restoreAlarmStorage = () => { Storage.prototype.setItem = original; };
      Storage.prototype.setItem = function (key, value) {
        if (String(key).startsWith('alfa-alarms:v1:') || String(key).startsWith('alfa-alarm-settings:v1:')) {
          throw new DOMException('QuotaExceededError', 'QuotaExceededError');
        }
        return original.call(this, key, value);
      };
    });
    const before = (await stored(page)).length;
    await page.fill('#alarm-price', '999');
    await page.click('#alarm-add');
    await page.waitForFunction(() => {
      const error = document.getElementById('alarm-save-error');
      return error && !error.hidden && /kaydedilemedi/i.test(error.textContent);
    }, null, { timeout: 5000 });
    assert.equal((await stored(page)).length, before);
    assert.equal(await page.locator('#alarm-form').count(), 1);
    const status = await page.locator('#connection').textContent();
    assert.doesNotMatch(status, /Alarm eklendi/);
    await page.evaluate(() => window.__restoreAlarmStorage());
    await closeDialog(page);

    await openAlarm(page);
    const scopeBefore = (await page.locator('#alarm-scope').textContent()).replace(/\s+/g, ' ').trim();
    await openAdvanced(page);
    await page.click('#alarm-permission');
    await page.waitForFunction(() => document.getElementById('alarm-permission-hint')?.textContent.includes('Bildirim izni verilmedi'),
      null, { timeout: 5000 });
    assert.equal((await page.locator('#alarm-scope').textContent()).replace(/\s+/g, ' ').trim(), scopeBefore);
    await closeDialog(page);
  });
  await desktopContext.close();

  step = 'channel-errors';
  await test('failed Telegram and webhook delivery report honest errors without external delivery', async () => {
    const channelHits = { telegram: 0, webhook: 0 };
    const channelContext = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' });
    await channelContext.addInitScript(() => {
      window.__alarmUXStatuses = [];
      const observe = () => {
        const node = document.getElementById('connection');
        if (!node) return false;
        new MutationObserver(() => window.__alarmUXStatuses.push(node.textContent)).observe(node,
          { childList: true, subtree: true, characterData: true });
        return true;
      };
      if (!observe()) document.addEventListener('DOMContentLoaded', observe, { once: true });
    });
    await channelContext.addInitScript(() => {
      if (!/^https?:$/.test(location.protocol)) return;
      if (sessionStorage.getItem('__alarmUX4ChannelSeed')) return;
      sessionStorage.setItem('__alarmUX4ChannelSeed', '1');
      localStorage.setItem('alfa-alarms:v1:guest', JSON.stringify([
        { id: 'ux-channel', symbol: 'BTCUSDT', cond: 'above', price: 1, note: 'channel error', enabled: true,
          sound: 'none', repeat: 'once', volume: 0, telegramChat: '123456789',
          webhook: 'https://example.invalid/alarm', createdAt: 1000 }
      ]));
      localStorage.removeItem('alfa-alarms:muted:v1:guest');
      localStorage.removeItem('alfa-alarms:history:v1:guest');
      Object.defineProperty(window, 'Notification', { configurable: true, value: class {
        static permission = 'denied';
        static async requestPermission() { return 'denied'; }
      } });
    });
    await channelContext.route('**/api/access', async route => {
      const body = route.request().postData() || '';
      if (body.includes('chart-alarm-telegram')) {
        channelHits.telegram++;
        await route.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"denied"}' });
        return;
      }
      await route.continue();
    });
    await channelContext.route('https://example.invalid/**', async route => {
      channelHits.webhook++;
      await route.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"denied"}' });
    });
    const channelPage = await channelContext.newPage();
    channelPage.on('pageerror', error => errors.push(`channels: ${error.message}`));
    await channelPage.goto(`${origin}/alfa-charts.html?debug=1&symbol=BTCUSDT&interval=15m`, { waitUntil: 'domcontentloaded' });
    await ready(channelPage);
    await channelPage.waitForFunction(() => JSON.parse(localStorage.getItem('alfa-alarms:v1:guest') || '[]')
      .find(a => a.id === 'ux-channel')?.triggered === true, null, { timeout: 45000 });
    await channelPage.waitForFunction(() => (window.__alarmUXStatuses || []).some(s => /Alarm webhook’u gönderilemedi/.test(s)) &&
      (window.__alarmUXStatuses || []).some(s => /Telegram alarmı (için giriş gerekli|gönderilemedi)/.test(s)),
      null, { timeout: 8000 });
    const statuses = await channelPage.evaluate(() => window.__alarmUXStatuses.join(' | '));
    assert.match(statuses, /Alarm webhook’u gönderilemedi/);
    assert.match(statuses, /Telegram alarmı (için giriş gerekli|gönderilemedi)/);
    assert.ok(channelHits.webhook > 0, `webhook failure must be intercepted, not sent: ${JSON.stringify(channelHits)}`);
    assert.ok(channelHits.telegram > 0 || /Telegram alarmı için giriş gerekli/.test(statuses),
      `Telegram must fail before delivery for an anonymous guest: ${JSON.stringify(channelHits)}`);
    await channelContext.close();
  });

  step = 'phone-first-screen';
  const phoneContext = await browser.newContext({ ...devices['iPhone 13'], viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
  await phoneContext.addInitScript(seed);
  const phone = await phoneContext.newPage();
  phone.on('pageerror', error => errors.push(`phone: ${error.message}`));
  await phone.goto(`${origin}/alfa-charts.html?debug=1&symbol=BTCUSDT&interval=15m`, { waitUntil: 'domcontentloaded' });
  await ready(phone);
  await test('phone first screen shows condition, price, repeat and create without scrolling', async () => {
    const before = await phone.evaluate(() => {
      const target = selector => {
        const node = document.querySelector(selector), r = node?.getBoundingClientRect();
        if (!r) return null;
        const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height),
          reachable: hit === node || node.contains(hit) };
      };
      return { menu: target('#mobile-menu-open'), fab: target('#mobile-draw-fab') };
    });
    await openAlarm(phone);
    const data = await layout(phone);
    assertCompact('phone', data);
    assert.equal(data.symbolReadonly, true);
    assert.ok(data.advancedToggle && data.advancedToggle.h >= 44, 'advanced toggle must be thumb-sized');
    await phone.screenshot({ path: path.join(shotDir, 'alfa-alarm-phone.png') });
    await closeDialog(phone);
    const after = await phone.evaluate(() => {
      const target = selector => {
        const node = document.querySelector(selector), r = node?.getBoundingClientRect();
        if (!r) return null;
        const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height),
          reachable: hit === node || node.contains(hit) };
      };
      return { menu: target('#mobile-menu-open'), fab: target('#mobile-draw-fab') };
    });
    assert.deepEqual(after, before, 'closing the alarm dialog must leave menu/FAB targets untouched');
    assert.ok(before.menu?.reachable && before.fab?.reachable, 'chart menu and drawing FAB must remain reachable');
  });

  step = 'phone-advanced-and-keyboard';
  await test('phone advanced controls are thumb-sized and price/create survive a keyboard-sized viewport', async () => {
    await openAlarm(phone);
    await phone.click('#alarm-advanced-toggle');
    await phone.waitForFunction(() => document.querySelector('#alarm-advanced')?.open === true, null, { timeout: 3000 });
    const advanced = await layout(phone);
    for (const [selector, target] of advanced.advancedControls) {
      assert.equal(target.visible, true, `${selector} hidden after opening advanced settings`);
      assert.ok(target.w >= 44 && target.h >= 44, `${selector} too small ${target.w}x${target.h}`);
    }
    await phone.screenshot({ path: path.join(shotDir, 'alfa-alarm-phone-advanced.png') });

    await phone.setViewportSize({ width: 390, height: 480 });
    await phone.locator('#alarm-price').focus();
    await phone.waitForTimeout(150);
    const keyboard = await layout(phone);
    assert.ok(keyboard.price.bottom <= keyboard.viewport.h + 1, 'price must remain visible with keyboard open');
    assert.ok(keyboard.add.bottom <= keyboard.viewport.h + 1, 'create button must remain visible with keyboard open');
    assert.ok(keyboard.add.w >= 44 && keyboard.add.h >= 44, 'create button must stay thumb-sized');
    await phone.screenshot({ path: path.join(shotDir, 'alfa-alarm-phone-keyboard.png') });
    await closeDialog(phone);
    await phone.setViewportSize({ width: 390, height: 844 });
  });
  await phoneContext.close();

  step = 'landscape-first-screen';
  const landscapeContext = await browser.newContext({ ...devices['iPhone 13'], viewport: { width: 844, height: 390 },
    deviceScaleFactor: 2, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
  await landscapeContext.addInitScript(seed);
  const landscape = await landscapeContext.newPage();
  landscape.on('pageerror', error => errors.push(`landscape: ${error.message}`));
  await landscape.goto(`${origin}/alfa-charts.html?debug=1&symbol=BTCUSDT&interval=15m`, { waitUntil: 'domcontentloaded' });
  await ready(landscape);
  await test('landscape dialog stays inside the viewport with primary controls visible', async () => {
    await openAlarm(landscape);
    const data = await layout(landscape);
    assertCompact('landscape', data, { allowScroll: true });
    assert.ok(data.advancedToggle && data.advancedToggle.h >= 44, 'landscape advanced toggle must be thumb-sized');
    assert.match(data.scopeText, /Yalnızca bu sekme açıkken/);
    await landscape.screenshot({ path: path.join(shotDir, 'alfa-alarm-landscape.png') });
    await closeDialog(landscape);
  });
  await landscapeContext.close();

  assert.deepEqual(errors, [], `page errors: ${errors.join(' | ')}`);
  console.log(JSON.stringify({ result: 'PASS', passed: results.length, tests: results, pageErrors: errors,
    shots: shotDir }, null, 2));
} catch (error) {
  console.error('FAIL', step, error.stack, '\nCompleted:', results, '\nPage errors:', errors);
  process.exitCode = 1;
} finally {
  await browser.close();
}
