// Phone regression for the "Bugünün Haberleri" overlay. Anonymous; no credentials or writes.
// node tests/browser/alfa-econ-overlay.browser.mjs --url=http(s)://<origin> --playwright=<path/to/playwright/index.mjs>
import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const arg = key => process.argv.find(s => s.startsWith(`--${key}=`))?.split('=').slice(1).join('=');
const origin = arg('url');
assert.ok(origin && /^https?:\/\//.test(origin), '--url=http(s)://<origin> is required');
const { chromium, devices } = await import(pathToFileURL(path.resolve(arg('playwright') || 'node_modules/playwright/index.mjs')));
const browser = await chromium.launch({
  executablePath: arg('chrome') || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  headless: true
});
const context = await browser.newContext({
  ...devices['iPhone 13'],
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 3,
  isMobile: true,
  hasTouch: true
});
const page = await context.newPage();
const errors = [];
page.on('pageerror', error => errors.push(error.message));

async function openHome() {
  await page.goto(origin + '/?page=home', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => typeof hideLanding === 'function' && typeof showPage === 'function', null, { timeout: 30000 });
  await page.evaluate(() => { hideLanding(); showPage('home'); });
  await page.waitForSelector('#economic-news-trigger', { state: 'visible', timeout: 30000 });
}
async function metrics() {
  return page.evaluate(() => {
    const box = el => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height),
        right: Math.round(r.right), bottom: Math.round(r.bottom) };
    };
    const pop = document.querySelector('#economic-news-popover');
    const scrim = document.querySelector('.econ-news-scrim');
    return {
      viewport: { w: innerWidth, h: innerHeight },
      expanded: document.querySelector('#economic-news-trigger')?.getAttribute('aria-expanded'),
      popHidden: pop?.hidden,
      pop: box(pop),
      close: box(document.querySelector('.econ-news-close')),
      scrimHidden: scrim?.hidden ?? true,
      scrimDisplay: scrim ? getComputedStyle(scrim).display : 'missing',
      scrim: box(scrim),
      popPosition: pop ? getComputedStyle(pop).position : null,
      popScroll: pop ? [pop.scrollHeight, pop.clientHeight] : null
    };
  });
}

try {
  await openHome();
  await page.tap('#economic-news-trigger');
  await page.waitForFunction(() => document.querySelector('#economic-news-popover')?.hidden === false, null, { timeout: 5000 });
  const phone = await metrics();
  assert.equal(phone.popHidden, false, 'tap must open the calendar');
  assert.equal(phone.expanded, 'true', 'trigger must expose the open state');
  assert.equal(phone.popPosition, 'fixed', 'phone calendar must be a viewport sheet');
  assert.ok(phone.pop.bottom >= phone.viewport.h - 6, 'phone sheet must reach the bottom edge');
  assert.ok(phone.pop.y >= phone.viewport.h * 0.2, 'phone sheet must leave the upper page visible');
  assert.ok(phone.pop.h <= phone.viewport.h * 0.75, 'phone sheet must not cover the whole screen');
  assert.ok(phone.close && phone.close.w >= 44 && phone.close.h >= 44, 'phone close target must be thumb-sized');
  assert.equal(phone.scrimHidden, false, 'phone sheet must expose a dismiss backdrop');
  assert.notEqual(phone.scrimDisplay, 'none', 'phone backdrop must be visible');
  assert.ok(phone.scrim && phone.scrim.y <= 2 && phone.scrim.bottom >= phone.viewport.h - 2, 'backdrop must cover the viewport');
  await page.tap('.econ-news-scrim', { position: { x: 195, y: 100 } });
  await page.waitForFunction(() => document.querySelector('#economic-news-popover')?.hidden === true, null, { timeout: 5000 });
  const dismissed = await metrics();
  assert.equal(dismissed.expanded, 'false', 'backdrop tap must close the sheet and reset the trigger');
  assert.equal(dismissed.scrimHidden, true, 'backdrop must not stay after dismissal');

  await page.setViewportSize({ width: 1440, height: 900 });
  await openHome();
  await page.click('#economic-news-trigger');
  await page.waitForFunction(() => document.querySelector('#economic-news-popover')?.hidden === false, null, { timeout: 5000 });
  const desktop = await metrics();
  assert.equal(desktop.popPosition, 'absolute', 'desktop popover stays anchored to the navbar');
  assert.ok(desktop.pop.y < 80 && desktop.pop.bottom < desktop.viewport.h, 'desktop popover keeps the page visible');
  assert.equal(desktop.scrimDisplay, 'none', 'desktop must not dim the page');

  console.log(JSON.stringify({
    passed: true, phone, dismissed, desktop,
    sheetChecked: true, backdropChecked: true, desktopUnchanged: true, pageErrors: errors
  }, null, 2));
} catch (error) {
  console.log(JSON.stringify({ passed: false, error: error.message, pageErrors: errors }, null, 2));
  process.exitCode = 1;
} finally {
  await browser.close();
}
