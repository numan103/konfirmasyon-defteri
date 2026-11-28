// Captures alarm-dialog screenshots and layout measurements for UX Polish 4.
// node scripts/alfa-alarm-ux-evidence.mjs --url=http://127.0.0.1:8832 --out=.qa-reports/ux-polish4/before --playwright=<path>
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const arg = key => process.argv.find(s => s.startsWith(`--${key}=`))?.split('=').slice(1).join('=');
const origin = arg('url');
assert.ok(origin && /^https?:\/\//.test(origin), '--url=http(s)://<origin> is required');
const out = path.resolve(arg('out') || '.qa-reports/ux-polish4/evidence');
fs.mkdirSync(out, { recursive: true });
const { chromium, devices } = await import(pathToFileURL(path.resolve(arg('playwright') || 'node_modules/playwright/index.mjs')));
const browser = await chromium.launch({
  executablePath: arg('chrome') || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true
});

const seed = () => {
  if (!/^https?:$/.test(location.protocol)) return;
  if (sessionStorage.getItem('__uxPolish4Seeded')) return;
  sessionStorage.setItem('__uxPolish4Seeded', '1');
  localStorage.setItem('alfa-alarms:v1:guest', JSON.stringify([
    { id: 'ux-above', symbol: 'BTCUSDT', cond: 'above', price: 999999999, note: 'Üst bant', enabled: true,
      sound: 'none', repeat: 'once', volume: 0, createdAt: 1000 },
    { id: 'ux-below', symbol: 'BTCUSDT', cond: 'below', price: 1, note: 'Alt bant', enabled: false,
      sound: 'chime', repeat: 'always', volume: 0.4, createdAt: 2000 }
  ]));
  localStorage.removeItem('alfa-alarms:muted:v1:guest');
  localStorage.removeItem('alfa-alarms:history:v1:guest');
};

const ready = page => page.waitForFunction(() => window.__alfaDebug?.ready === true &&
  window.__alfaDebug.drawings?.ready === true && document.querySelector('#chart-loading')?.hidden === true,
  null, { timeout: 45000 });

const seeded = async options => {
  const context = await browser.newContext({ ...options, serviceWorkers: 'block' });
  await context.addInitScript(seed);
  return context;
};

const openDesktop = async page => {
  await page.click('#alarm-toggle');
  await page.waitForFunction(() => !!document.querySelector('#alarm-form'), null, { timeout: 5000 });
};

const openPhone = async page => {
  await page.click('#mobile-menu-open');
  await page.waitForFunction(() => document.body.classList.contains('menu-open'), null, { timeout: 5000 });
  await page.click('#menu-alarm');
  await page.waitForFunction(() => !!document.querySelector('#alarm-form'), null, { timeout: 5000 });
};

const measure = page => page.evaluate(() => {
  const rect = selector => {
    const node = document.querySelector(selector), r = node?.getBoundingClientRect();
    if (!r) return null;
    return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height),
      top: Math.round(r.top), bottom: Math.round(r.bottom) };
  };
  const display = selector => {
    const node = document.querySelector(selector);
    if (!node) return 'missing';
    const painted = node.checkVisibility ? node.checkVisibility({ checkVisibilityCSS: true, checkOpacity: true }) : true;
    return painted ? getComputedStyle(node).display : 'collapsed';
  };
  const open = selector => document.querySelector(selector)?.open === true;
  return {
    viewport: { w: window.innerWidth, h: window.innerHeight },
    dialog: rect('dialog[open]'),
    content: rect('dialog[open] .dialog-content'),
    chart: rect('#chart'),
    scope: rect('#alarm-scope'),
    scopeQuick: rect('#alarm-scope .alarm-scope-quick'),
    form: rect('#alarm-form'),
    primary: rect('.alarm-primary'),
    symbol: rect('#alarm-symbol'),
    condition: rect('#alarm-cond'),
    price: rect('#alarm-price'),
    repeat: rect('#alarm-repeat'),
    add: rect('#alarm-add'),
    advancedToggle: rect('#alarm-advanced-toggle'),
    advancedOpen: open('#alarm-advanced'),
    scopeDetailsOpen: open('#alarm-scope-details'),
    advancedControlDisplay: ['#alarm-sound', '#alarm-pct', '#alarm-note', '#alarm-volume', '#alarm-test-sound', '#alarm-telegram', '#alarm-webhook', '#alarm-permission']
      .map(selector => [selector, display(selector)]),
    list: rect('#alarm-list'),
    listRows: document.querySelectorAll('#alarm-list .alarm-row').length || document.querySelectorAll('#alarm-list > div').length,
    listButtons: [...document.querySelectorAll('#alarm-list button')].map(button => {
      const r = button.getBoundingClientRect();
      return { label: button.getAttribute('aria-label') || button.title || button.textContent.trim(),
        w: Math.round(r.width), h: Math.round(r.height) };
    }),
    horizontalOverflow: Math.max(0, document.documentElement.scrollWidth - window.innerWidth),
    scopeText: (document.querySelector('#alarm-scope')?.textContent || '').replace(/\s+/g, ' ').trim(),
    symbolReadonly: document.querySelector('#alarm-symbol')?.readOnly === true
  };
});

const measurements = {};
const desktopContext = await seeded({ viewport: { width: 1440, height: 900 } });
const desktop = await desktopContext.newPage();
await desktop.goto(`${origin}/alfa-charts.html?debug=1&symbol=BTCUSDT&interval=15m`, { waitUntil: 'domcontentloaded' });
await ready(desktop);
await openDesktop(desktop);
measurements.desktop = await measure(desktop);
await desktop.screenshot({ path: path.join(out, 'alarm-desktop.png') });
const advancedToggle = desktop.locator('#alarm-advanced-toggle');
if (await advancedToggle.count()) {
  await advancedToggle.click();
  measurements.desktopAdvanced = await measure(desktop);
  await desktop.screenshot({ path: path.join(out, 'alarm-desktop-advanced.png') });
}
await desktopContext.close();

const phoneContext = await seeded({ ...devices['iPhone 13'], viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const phone = await phoneContext.newPage();
await phone.goto(`${origin}/alfa-charts.html?debug=1&symbol=BTCUSDT&interval=15m`, { waitUntil: 'domcontentloaded' });
await ready(phone);
await openPhone(phone);
measurements.phone = await measure(phone);
await phone.screenshot({ path: path.join(out, 'alarm-phone.png') });
const phoneAdvanced = phone.locator('#alarm-advanced-toggle');
if (await phoneAdvanced.count()) {
  await phoneAdvanced.click();
  measurements.phoneAdvanced = await measure(phone);
  await phone.screenshot({ path: path.join(out, 'alarm-phone-advanced.png') });
}
await phoneContext.close();

const landscapeContext = await seeded({ ...devices['iPhone 13'], viewport: { width: 844, height: 390 },
  deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const landscape = await landscapeContext.newPage();
await landscape.goto(`${origin}/alfa-charts.html?debug=1&symbol=BTCUSDT&interval=15m`, { waitUntil: 'domcontentloaded' });
await ready(landscape);
await openPhone(landscape);
measurements.landscape = await measure(landscape);
await landscape.screenshot({ path: path.join(out, 'alarm-landscape.png') });
await landscapeContext.close();

fs.writeFileSync(path.join(out, 'measurements.json'), JSON.stringify(measurements, null, 2));
console.log(JSON.stringify({ result: 'PASS', out, measurements }, null, 2));
await browser.close();
