// Captures drawing-UX screenshots and layout measurements for UX Polish 2.
// node scripts/alfa-drawing-ux-evidence.mjs --url=http://127.0.0.1:8832 --out=.qa-reports/ux-polish2/before --playwright=<path>
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const arg = key => process.argv.find(s => s.startsWith(`--${key}=`))?.split('=').slice(1).join('=');
const origin = arg('url');
assert.ok(origin && /^https?:\/\//.test(origin), '--url=http(s)://<origin> is required');
const out = path.resolve(arg('out') || '.qa-reports/ux-polish2/evidence');
fs.mkdirSync(out, { recursive: true });
const { chromium, devices } = await import(pathToFileURL(path.resolve(arg('playwright') || 'node_modules/playwright/index.mjs')));
const browser = await chromium.launch({
  executablePath: arg('chrome') || 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true
});
const FAVS = ['trend', 'horizontal', 'vertical', 'ray', 'arrow', 'fibonacci', 'rectangle', 'brush', 'text', 'label', 'long', 'short'];
const report = { url: origin, capturedAt: new Date().toISOString(), desktop: {}, phone: {}, landscape: {} };

const ready = page => page.waitForFunction(() => window.__alfaDebug?.ready === true &&
  document.querySelector('#chart-loading')?.hidden === true, null, { timeout: 60000 });
const box = (page, selector) => page.evaluate(sel => {
  const el = document.querySelector(sel);
  if (!el || el.hidden || getComputedStyle(el).display === 'none') return null;
  const r = el.getBoundingClientRect();
  return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height),
    right: Math.round(r.right), bottom: Math.round(r.bottom) };
}, selector);
const overlap = (a, b) => !a || !b ? 0 : Math.max(0, Math.min(a.right, b.right) - Math.max(a.x, b.x)) *
  Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.y, b.y));
const coverage = async (page, selectors) => page.evaluate(sels => {
  const chart = document.querySelector('#chart').getBoundingClientRect();
  let covered = 0;
  for (const sel of sels) {
    const el = document.querySelector(sel);
    if (!el || el.hidden || getComputedStyle(el).display === 'none') continue;
    const r = el.getBoundingClientRect();
    covered += Math.max(0, Math.min(chart.right, r.right) - Math.max(chart.left, r.left)) *
      Math.max(0, Math.min(chart.bottom, r.bottom) - Math.max(chart.top, r.top));
  }
  return Number((covered / (chart.width * chart.height)).toFixed(4));
}, selectors);

try {
  // Desktop
  const desktopContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await desktopContext.addInitScript({ content: `localStorage.setItem('alfa-draw-fav:v1', ${JSON.stringify(JSON.stringify(FAVS))})` });
  const desktop = await desktopContext.newPage();
  await desktop.goto(origin + '/alfa-charts.html?debug=1', { waitUntil: 'domcontentloaded' });
  await ready(desktop);
  const chartBefore = await box(desktop, '#chart');
  const rail = await box(desktop, '.drawing-space');
  await desktop.screenshot({ path: path.join(out, 'desktop-before.png') });
  await desktop.click('#drawing-favorites-edit');
  await desktop.waitForSelector('.tool-flyout', { state: 'visible', timeout: 5000 });
  const menu = await desktop.evaluate(() => {
    const el = document.querySelector('.tool-flyout'), r = el.getBoundingClientRect();
    return { w: Math.round(r.width), h: Math.round(r.height), scrollHeight: el.scrollHeight,
      clientHeight: el.clientHeight, overflowY: getComputedStyle(el).overflowY,
      rows: el.querySelectorAll('[data-tool]').length, favoriteRows: el.querySelectorAll('[data-favorite]').length };
  });
  const chartAfter = await box(desktop, '#chart');
  await desktop.screenshot({ path: path.join(out, 'desktop-favorites.png') });
  report.desktop = {
    viewport: { w: 1440, h: 900 }, rail, railArea: rail.w * rail.h,
    favoritesMenu: menu, chartBefore, chartAfter,
    chartShift: { x: chartAfter.x - chartBefore.x, y: chartAfter.y - chartBefore.y,
      w: chartAfter.w - chartBefore.w, h: chartAfter.h - chartBefore.h },
    menuChartCoverage: await coverage(desktop, ['.tool-flyout']),
    railChartCoverage: await coverage(desktop, ['.drawing-space'])
  };
  await desktopContext.close();

  // Phone
  const phoneContext = await browser.newContext({ ...devices['iPhone 13'], viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const phone = await phoneContext.newPage();
  await phone.goto(origin + '/alfa-charts.html?debug=1', { waitUntil: 'domcontentloaded' });
  await ready(phone);
  await phone.waitForFunction(() => document.querySelectorAll('#mobile-all-tools [data-group]').length >= 5,
    null, { timeout: 10000 });
  const fab = await box(phone, '#mobile-draw-fab');
  const strip = await box(phone, '#mobile-market-strip');
  const fabStyle = await phone.evaluate(() => {
    const b = document.querySelector('#mobile-draw-fab-button'), s = getComputedStyle(b);
    return { bg: s.backgroundColor, fg: s.color, w: Math.round(b.getBoundingClientRect().width) };
  });
  await phone.screenshot({ path: path.join(out, 'phone-before.png') });
  await phone.click('#mobile-draw-fab-button');
  await phone.waitForFunction(() => document.body.classList.contains('tools-open'), null, { timeout: 5000 });
  await phone.waitForTimeout(300);
  const sheet = await box(phone, '#mobile-tools-sheet');
  const toolStructure = await phone.evaluate(() => ({
    frequentTools: document.querySelectorAll('#mobile-frequent-tools [data-tool]').length,
    frequentHeading: document.querySelector('#mobile-frequent-head')?.textContent || null,
    duplicatedRailButtons: document.querySelectorAll('#mobile-tools-sheet #drawing-tools button').length,
    groups: document.querySelectorAll('#mobile-all-tools [data-group]').length,
    utilityTools: document.querySelectorAll('#mobile-all-tools [data-tool]:not([data-group])').length,
    visibleToolButtons: document.querySelectorAll('#mobile-tools-sheet button[data-tool]').length
  }));
  await phone.screenshot({ path: path.join(out, 'phone-tools.png') });
  report.phone = {
    viewport: { w: 390, h: 844 }, fab, fabStyle, strip, fabStripOverlap: overlap(fab, strip),
    sheet, sheetArea: sheet.w * sheet.h, toolStructure,
    fabChartCoverage: await coverage(phone, ['#mobile-draw-fab']),
    sheetChartCoverage: await coverage(phone, ['#mobile-tools-sheet'])
  };
  await phone.click('#mobile-tools-close');
  await phone.waitForFunction(() => !document.body.classList.contains('tools-open'), null, { timeout: 5000 });

  // Compact edit controls after one real drawing.
  await phone.click('#mobile-draw-fab-button');
  await phone.waitForFunction(() => document.body.classList.contains('tools-open'), null, { timeout: 5000 });
  const rectangle = phone.locator('#mobile-frequent-tools [data-tool="rectangle"]');
  if (await rectangle.count()) await rectangle.click();
  else {
    await phone.click('#mobile-all-tools [data-group="shapes"]');
    await phone.click('#mobile-all-tools [data-tool="rectangle"]');
  }
  await phone.click('#mobile-tools-close');
  const chart = await box(phone, '#chart');
  await phone.mouse.click(chart.x + chart.w * 0.3, chart.y + chart.h * 0.34);
  await phone.mouse.click(chart.x + chart.w * 0.63, chart.y + chart.h * 0.52);
  await phone.waitForFunction(() => !document.querySelector('#mobile-draw-actions')?.hidden, null, { timeout: 8000 });
  const actions = await box(phone, '#mobile-draw-actions');
  const hint = await box(phone, '#mobile-draw-hint');
  const actionStyle = await phone.evaluate(() => {
    const el = document.querySelector('#mobile-draw-actions'), buttons = [...el.querySelectorAll('button')];
    return { keys: buttons.map(b => b.dataset.quick), buttonCount: buttons.length,
      labelsVisible: buttons.some(b => [...b.querySelectorAll('span')].some(s => s.textContent.trim() &&
        getComputedStyle(s).display !== 'none' && parseFloat(getComputedStyle(s).fontSize) > 0)) };
  });
  await phone.screenshot({ path: path.join(out, 'phone-edit.png') });
  Object.assign(report.phone, {
    editActions: actions, editActionArea: actions.w * actions.h, hint, actionStyle,
    editStripOverlap: overlap(actions, strip),
    editChartCoverage: await coverage(phone, ['#mobile-draw-actions', '#mobile-draw-hint', '#mobile-draw-fab'])
  });

  // Landscape
  await phone.setViewportSize({ width: 844, height: 390 });
  await phone.waitForTimeout(400);
  await phone.click('#mobile-draw-fab-button');
  await phone.waitForFunction(() => document.body.classList.contains('tools-open'), null, { timeout: 5000 });
  if (await phone.locator('#mobile-tools-back').isVisible()) {
    await phone.click('#mobile-tools-back');
    await phone.waitForFunction(() => document.querySelectorAll('#mobile-all-tools [data-group]').length >= 5, null, { timeout: 5000 });
  }
  await phone.waitForTimeout(300);
  await phone.screenshot({ path: path.join(out, 'landscape-tools.png') });
  const landscapeFab = await box(phone, '#mobile-draw-fab');
  const landscapeSheet = await box(phone, '#mobile-tools-sheet');
  report.landscape = {
    viewport: { w: 844, h: 390 }, fab: landscapeFab, sheet: landscapeSheet,
    frequentTools: await phone.locator('#mobile-frequent-tools [data-tool]').count(),
    groups: await phone.locator('#mobile-all-tools [data-group]').count(),
    editActionChartCoverage: await coverage(phone, ['#mobile-draw-actions', '#mobile-draw-hint', '#mobile-draw-fab'])
  };
  await phoneContext.close();

  fs.writeFileSync(path.join(out, 'measurements.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ saved: out, measurements: report }, null, 2));
} finally {
  await browser.close();
}
