// Replay exit affordance: unmissable X, touch-sized, last in the dock, no Escape hijack.
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';

const arg = key => process.argv.find(s => s.startsWith(`--${key}=`))?.slice(key.length + 3);
const { chromium } = await import(pathToFileURL(arg('playwright')));
const STEP_SECONDS = { '5m': 300, '15m': 900, '1h': 3600, '4h': 14400 };
const END = Math.floor(Date.parse('2026-11-20T12:00:00Z') / 1000), COUNT = 1800;
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 950 } });
const errors = [];
page.on('pageerror', error => errors.push(error.message));
await page.addInitScript(() => {
  window.WebSocket = class {
    constructor() { this.readyState = 0; queueMicrotask(() => { this.readyState = 1; this.onopen?.({}); }); }
    close() { this.readyState = 3; this.onclose?.({}); }
    send() {}
  };
});
await page.route('**/api/v3/klines?**', async route => {
  const url = new URL(route.request().url());
  const step = STEP_SECONDS[url.searchParams.get('interval')] || 900;
  const start = url.searchParams.has('startTime') ? Number(url.searchParams.get('startTime')) : NaN;
  const end = url.searchParams.has('endTime') ? Number(url.searchParams.get('endTime')) : NaN;
  let rows = Array.from({ length: COUNT }, (_, i) => {
    const time = END - (COUNT - 1 - i) * step, base = 100 + i / 100;
    return [time * 1000, base.toFixed(2), (base + 1).toFixed(2), (base - 1).toFixed(2), (base + 0.2).toFixed(2), String(10 + i % 7), time * 1000 + step * 1000 - 1, '0'];
  });
  if (Number.isFinite(start)) rows = rows.filter(row => row[0] >= start);
  if (Number.isFinite(end)) rows = rows.filter(row => row[0] <= end);
  if (!url.searchParams.has('startTime')) rows = rows.slice(-1000);
  await route.fulfill({ contentType: 'application/json', body: JSON.stringify(rows) });
});

const exitGeometry = label => page.evaluate(label => {
  const button = document.getElementById('replay-exit');
  const bar = document.getElementById('replay-bar');
  if (!button) return { label, missing: true };
  const rect = button.getBoundingClientRect();
  const visible = [...bar.querySelectorAll('button,select,input')].filter(node => node.getClientRects().length && getComputedStyle(node).display !== 'none');
  const cx = Math.round(rect.left + rect.width / 2), cy = Math.round(rect.top + rect.height / 2);
  const hit = document.elementFromPoint(cx, cy);
  return {
    label, title: button.title, aria: button.getAttribute('aria-label'),
    width: Math.round(rect.width), height: Math.round(rect.height),
    lastVisible: visible.at(-1)?.id, centerHit: button.contains(hit) || hit === button
  };
}, label);

try {
  await page.goto((arg('url') || 'http://127.0.0.1:8787') + '/alfa-charts.html?debug=1');
  await page.waitForFunction(() => window.__alfaDebug?.history.length >= 900 && window.__alfaDebug.drawings.ready, null, { timeout: 60000 });
  const liveOwner = await page.evaluate(() => window.__alfaDebug.drawings.context.owner);
  await page.click('#lab-menu summary');
  await page.click('#replay-toggle');
  await page.click('#replay-quick-start');
  await page.waitForFunction(() => document.body.classList.contains('replay-mode'), null, { timeout: 30000 });

  const desktop = await exitGeometry('desktop');
  assert.equal(desktop.missing, undefined, 'replay bar must expose a dedicated exit button');
  assert.equal(desktop.title, "Replay'den çık");
  assert.equal(desktop.aria, "Replay'den çık");
  assert.equal(desktop.lastVisible, 'replay-exit', 'exit must be the rightmost control');

  await page.keyboard.press('Escape');
  assert.equal(await page.evaluate(() => document.body.classList.contains('replay-mode')), true, 'Escape must not hijack replay exit');

  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(150);
  const phone = await exitGeometry('phone');
  assert.ok(phone.width >= 44 && phone.height >= 44, `phone exit target must be at least 44x44 ${JSON.stringify(phone)}`);
  assert.equal(phone.centerHit, true, `phone exit center must be clickable ${JSON.stringify(phone)}`);
  assert.equal(phone.lastVisible, 'replay-exit');

  await page.setViewportSize({ width: 844, height: 390 });
  await page.waitForTimeout(150);
  const landscape = await exitGeometry('landscape');
  assert.ok(landscape.width >= 44 && landscape.height >= 44, `landscape exit target must be at least 44x44 ${JSON.stringify(landscape)}`);
  assert.equal(landscape.centerHit, true);
  assert.equal(landscape.lastVisible, 'replay-exit');

  await page.click('#replay-exit');
  await page.waitForFunction(() => !document.body.classList.contains('replay-mode'));
  assert.equal(await page.locator('#replay-bar').isVisible(), false, 'exit must hide the replay dock');
  assert.equal(await page.evaluate(() => window.__alfaDebug.replayPlaying), false, 'exit must clear playback timers');
  assert.equal(await page.evaluate(() => window.__alfaDebug.replayBusy), false, 'exit must clear in-flight replay requests');
  assert.equal(await page.evaluate(() => window.__alfaDebug.drawings.context.owner), liveOwner, 'exit must restore the live drawing context');
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ passed: true, desktop, phone, landscape }));
} finally {
  await browser.close();
}
