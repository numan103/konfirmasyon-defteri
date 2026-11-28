// Drawing UX regressions for the compact favorites menu, favorites-first phone
// sheet, theme-aligned FAB and compact edit controls. Anonymous local state only.
import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const arg = key => process.argv.find(s => s.startsWith(`--${key}=`))?.split('=').slice(1).join('=');
const origin = arg('url');
assert.ok(origin && /^https?:\/\//.test(origin), '--url=http(s)://<origin> is required');
const { chromium, devices } = await import(pathToFileURL(path.resolve(arg('playwright') || 'node_modules/playwright/index.mjs')));
const browser = await chromium.launch({
  executablePath: arg('chrome') || 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true
});
const errors = [];
const PASS = [];
const FAVS = ['trend', 'horizontal', 'vertical', 'ray', 'arrow', 'fibonacci', 'rectangle', 'brush', 'text', 'label', 'long', 'short'];

const ready = page => page.waitForFunction(() => window.__alfaDebug?.ready === true &&
  document.querySelector('#chart-loading')?.hidden === true, null, { timeout: 60000 });
const rect = (page, selector) => page.evaluate(sel => {
  const el = document.querySelector(sel);
  if (!el || el.hidden || getComputedStyle(el).display === 'none') return null;
  const r = el.getBoundingClientRect();
  return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height),
    right: Math.round(r.right), bottom: Math.round(r.bottom) };
}, selector);
const overlap = (a, b) => {
  if (!a || !b) return 0;
  return Math.max(0, Math.min(a.right, b.right) - Math.max(a.x, b.x)) *
    Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.y, b.y));
};
const range = page => page.evaluate(() => window.__alfaDebug?.chart?.timeScale?.().getVisibleLogicalRange?.() || null);
const test = async (name, fn) => { await fn(); PASS.push(name); console.log('PASS', name); };

async function drawTrend(page) {
  await page.click('#drawing-tools [data-group="lines"]');
  await page.click('.tool-flyout [data-tool="trend"]');
  const chart = await rect(page, '#chart');
  await page.mouse.click(chart.x + chart.w * 0.32, chart.y + chart.h * 0.38);
  await page.mouse.click(chart.x + chart.w * 0.64, chart.y + chart.h * 0.52);
  await page.waitForFunction(() => window.__alfaDebug?.drawings?.history?.doc?.drawings?.length >= 1,
    null, { timeout: 8000 });
  await page.waitForFunction(() => !!window.__alfaDebug?.drawings?.selected, null, { timeout: 4000 });
}

try {
  // ---------- Desktop: compact overlay menu, one-click favorites, stable chart state ----------
  const desktopContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await desktopContext.addInitScript({ content: `localStorage.setItem('alfa-draw-fav:v1', ${JSON.stringify(JSON.stringify(FAVS))})` });
  const desktop = await desktopContext.newPage();
  desktop.on('pageerror', error => errors.push(`desktop: ${error.message}`));
  await desktop.goto(origin + '/alfa-charts.html?debug=1', { waitUntil: 'domcontentloaded' });
  await ready(desktop);

  await test('desktop rail stays single-surface and mirrors the armed category icon', async () => {
    assert.equal(await desktop.locator('#drawing-tools button').count(), 8, 'desktop rail keeps one compact control set');
    assert.equal(await desktop.locator('#drawing-favs').count(), 0, 'the removed favorites strip must stay removed');
    await desktop.click('#drawing-tools [data-group="lines"]');
    const rayIcon = await desktop.locator('.tool-flyout [data-tool="ray"] svg').innerHTML();
    await desktop.click('.tool-flyout [data-tool="ray"]');
    await desktop.waitForFunction(() => document.querySelector('#chart')?.dataset.drawingTool === 'ray', null, { timeout: 4000 });
    const group = desktop.locator('#drawing-tools [data-group="lines"]');
    assert.equal(await group.getAttribute('data-tool'), 'ray', 'category must show the armed tool');
    assert.equal(await group.getAttribute('aria-pressed'), 'true', 'category must show pressed state');
    assert.equal(await group.locator('svg').innerHTML(), rayIcon, 'category icon must mirror the armed tool');
  });

  await drawTrend(desktop);
  const desktopBefore = await desktop.evaluate(() => ({
    selected: window.__alfaDebug.drawings.selected,
    chart: (() => { const r = document.querySelector('#chart').getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })()
  }));
  const desktopRange = await range(desktop);

  await test('desktop favorites menu is compact, scrollable and does not reflow the plot', async () => {
    await desktop.click('#drawing-favorites-edit');
    await desktop.waitForSelector('.tool-flyout.favorites-flyout', { state: 'visible', timeout: 5000 });
    const menu = await desktop.evaluate(() => {
      const el = document.querySelector('.tool-flyout.favorites-flyout');
      const r = el.getBoundingClientRect(), style = getComputedStyle(el);
      return { w: Math.round(r.width), h: Math.round(r.height), overflowY: style.overflowY,
        scrollHeight: el.scrollHeight, clientHeight: el.clientHeight, rows: el.querySelectorAll('[data-tool]').length };
    });
    assert.ok(menu.w <= 220, `favorites menu must stay narrow, got ${menu.w}px`);
    assert.ok(menu.h <= 280, `favorites menu must stay short, got ${menu.h}px`);
    assert.equal(menu.overflowY, 'auto', 'favorites menu must scroll inside its own bounds');
    assert.ok(menu.scrollHeight > menu.clientHeight + 20, `favorites menu must actually scroll: ${menu.scrollHeight}/${menu.clientHeight}`);
    assert.equal(menu.rows, FAVS.length, 'all favorites must be reachable in one list');
    const chart = await desktop.evaluate(() => { const r = document.querySelector('#chart').getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
    assert.deepEqual(chart, desktopBefore.chart, 'opening favorites must not resize or move the plot');
  });

  await test('one-click favorite keeps selection and visible range, editor still manages favorites', async () => {
    await desktop.click('.favorites-flyout [data-tool="trend"]');
    await desktop.waitForFunction(() => document.querySelector('#chart')?.dataset.drawingTool === 'trend', null, { timeout: 4000 });
    assert.equal(await desktop.locator('.tool-flyout').count(), 0, 'one-click favorite closes the menu');
    const after = await desktop.evaluate(() => ({
      selected: window.__alfaDebug.drawings.selected,
      favs: window.__alfaDebug.drawings.favs.slice()
    }));
    assert.equal(after.selected, desktopBefore.selected, 'menu open/close must not clear the drawing selection');
    assert.deepEqual(await range(desktop), desktopRange, 'menu open/close must not move the chart');
    assert.deepEqual(after.favs, FAVS, 'favorites must survive the tool switch');

    await desktop.click('#drawing-favorites-edit');
    await desktop.click('.favorites-flyout [data-action="edit-all"]');
    await desktop.waitForSelector('.tool-flyout [data-favorite]', { state: 'visible', timeout: 5000 });
    assert.ok(await desktop.locator('.tool-flyout [data-favorite]').count() >= FAVS.length,
      'full editor must remain reachable from the compact menu');
    await desktop.click('.tool-flyout [data-favorite="vertical"]');
    assert.equal(await desktop.evaluate(() => window.__alfaDebug.drawings.favs.includes('vertical')), false,
      'favorite removal must still work from the editor');
    await desktop.keyboard.press('Escape');
    await desktop.waitForFunction(() => !document.querySelector('.tool-flyout'), null, { timeout: 4000 });
  });
  await desktopContext.close();

  // ---------- Phone: favorites first, no duplicated rail, theme-aligned FAB, compact edits ----------
  const phoneContext = await browser.newContext({ ...devices['iPhone 13'], viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const phone = await phoneContext.newPage();
  phone.on('pageerror', error => errors.push(`phone: ${error.message}`));
  await phone.goto(origin + '/alfa-charts.html?debug=1', { waitUntil: 'domcontentloaded' });
  await ready(phone);
  await phone.waitForFunction(() => document.querySelectorAll('#mobile-all-tools [data-group]').length >= 5,
    null, { timeout: 10000 });

  const openTools = async page => {
    await page.click('#mobile-draw-fab-button');
    await page.waitForFunction(() => document.body.classList.contains('tools-open'), null, { timeout: 5000 });
  };
  const closeTools = async page => {
    await page.click('#mobile-tools-close');
    await page.waitForFunction(() => !document.body.classList.contains('tools-open'), null, { timeout: 5000 });
  };

  await test('phone sheet removes the duplicated rail and lists favorites before categories', async () => {
    assert.equal(await phone.locator('#mobile-tools-sheet #drawing-tools button').count(), 0,
      'the desktop rail must not be appended into the phone sheet');
    assert.equal(await phone.evaluate(() => getComputedStyle(document.querySelector('.drawing-space')).display), 'none',
      'the desktop rail must stay hidden on phones');
    assert.equal(await phone.locator('#drawing-favs,#mobile-draw-quick').count(), 0,
      'removed favorite/quick strips must stay removed');
    await openTools(phone);
    const order = await phone.evaluate(() => {
      const frequent = document.querySelector('#mobile-frequent-tools');
      const categories = document.querySelector('#mobile-all-tools');
      return {
        frequent: frequent ? frequent.getBoundingClientRect().bottom : null,
        categories: categories.getBoundingClientRect().top,
        heading: document.querySelector('#mobile-frequent-head')?.textContent || '',
        frequentTools: frequent ? [...frequent.querySelectorAll('[data-tool]')].map(b => b.dataset.tool) : [],
        groups: document.querySelectorAll('#mobile-all-tools [data-group]').length,
        utilityTools: document.querySelectorAll('#mobile-all-tools [data-tool]:not([data-group])').length
      };
    });
    assert.match(order.heading, /Sık kullanılanlar/, 'frequent tools need a visible heading');
    assert.ok(order.frequentTools.length >= 4, 'frequent tools must be shown before the categories');
    assert.equal(order.frequentTools[0], 'trend', 'first frequent tool must follow the persisted favorite order');
    assert.ok(order.frequent <= order.categories + 1, 'frequent section must sit above the category grid');
    assert.equal(order.groups, 5, 'all five categories remain reachable');
    assert.equal(order.utilityTools, 3, 'cursor, ruler and delete remain available once');
  });

  await test('phone one-tap favorite arms the tool and keeps the category icon in sync', async () => {
    await phone.click('#mobile-frequent-tools [data-tool="horizontal"]');
    await phone.waitForFunction(() => document.querySelector('#chart')?.dataset.drawingTool === 'horizontal', null, { timeout: 4000 });
    assert.equal(await phone.getAttribute('#mobile-frequent-tools [data-tool="horizontal"]', 'aria-pressed'), 'true',
      'frequent tool must show the armed state');
    await phone.click('#mobile-all-tools [data-group="lines"]');
    const toolIcon = await phone.locator('#mobile-all-tools [data-tool="ray"] svg').innerHTML();
    await phone.click('#mobile-all-tools [data-tool="ray"]');
    await phone.click('#mobile-tools-back');
    const group = phone.locator('#mobile-all-tools [data-group="lines"]');
    assert.equal(await group.getAttribute('data-tool'), 'ray', 'phone category must mirror the armed tool');
    assert.equal(await group.getAttribute('aria-pressed'), 'true');
    assert.equal(await group.locator('svg').innerHTML(), toolIcon, 'phone category icon must mirror the armed tool');
    assert.equal(await phone.locator('#mobile-frequent-tools [data-tool]').count() > 0, true,
      'returning from a category must restore favorites-first order');
    await closeTools(phone);
  });

  await test('five phone favorites form balanced rows instead of one orphan card', async () => {
    const fiveFavs = ['trend', 'horizontal', 'fibonacci', 'brush', 'rectangle'];
    const context = await browser.newContext({ ...devices['iPhone 13'], viewport: { width: 390, height: 844 },
      deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    await context.addInitScript({ content: `localStorage.setItem('alfa-draw-fav:v1', ${JSON.stringify(JSON.stringify(fiveFavs))})` });
    try {
      const page = await context.newPage();
      page.on('pageerror', error => errors.push(`five-favs: ${error.message}`));
      await page.goto(origin + '/alfa-charts.html?debug=1', { waitUntil: 'domcontentloaded' });
      await ready(page);
      await openTools(page);
      const layout = await page.evaluate(() => {
        const box = document.querySelector('#mobile-frequent-tools');
        const buttons = [...box.querySelectorAll('[data-tool]')].map(button => {
          const r = button.getBoundingClientRect();
          return { tool: button.dataset.tool, y: Math.round(r.y), w: Math.round(r.width) };
        });
        const ys = [...new Set(buttons.map(button => button.y))];
        return { columns: getComputedStyle(box).gridTemplateColumns.split(' ').length,
          counts: ys.map(y => buttons.filter(button => button.y === y).length),
          minWidth: Math.min(...buttons.map(button => button.w)), tools: buttons.map(button => button.tool) };
      });
      assert.deepEqual(layout.tools, fiveFavs, 'favorite order must stay unchanged');
      assert.equal(layout.counts.length, 2, `five favorites should use two rows: ${JSON.stringify(layout)}`);
      assert.ok(layout.counts.every(count => count >= 2), `no favorite should sit alone: ${JSON.stringify(layout)}`);
      assert.ok(layout.minWidth >= 100, `favorite targets should use the wider grid: ${JSON.stringify(layout)}`);
    } finally {
      await context.close();
    }
  });

  await test('phone FAB follows the active theme and never overlaps the watchlist or pair strip', async () => {
    const colors = async () => phone.evaluate(() => {
      const button = document.querySelector('#mobile-draw-fab-button');
      const parse = value => (value.match(/\d+/g) || []).slice(0, 3).map(Number);
      return { bg: parse(getComputedStyle(button).backgroundColor), fg: parse(getComputedStyle(button).color) };
    });
    const dark = await colors();
    assert.ok(dark.bg.length === 3 && dark.bg.every(v => v <= 90), `dark FAB must use the dark palette: ${dark.bg}`);
    assert.ok(dark.fg.length === 3 && dark.fg.every(v => v >= 180), `dark FAB needs a light icon: ${dark.fg}`);
    await phone.evaluate(() => document.body.classList.add('mobile-light'));
    // Button colors transition; wait for the settled theme instead of a fixed
    // delay so a loaded QA runner cannot sample an intermediate frame.
    await phone.waitForFunction(() => {
      const button = document.querySelector('#mobile-draw-fab-button');
      const parse = value => (value.match(/\d+/g) || []).slice(0, 3).map(Number);
      const style = getComputedStyle(button);
      return parse(style.backgroundColor).every(v => v >= 200) && parse(style.color).every(v => v <= 90);
    }, null, { timeout: 3000 });
    const light = await colors();
    assert.ok(light.bg.length === 3 && light.bg.every(v => v >= 200), `light theme FAB must adapt: ${light.bg}`);
    assert.ok(light.fg.length === 3 && light.fg.every(v => v <= 90), `light theme FAB needs a dark icon: ${light.fg}`);
    await phone.evaluate(() => document.body.classList.remove('mobile-light'));
    await phone.waitForTimeout(180);

    const strip = await rect(phone, '#mobile-market-strip');
    const fab = await rect(phone, '#mobile-draw-fab');
    assert.equal(overlap(fab, strip), 0, 'FAB must clear the bottom pair strip');

    await phone.click('#mobile-menu-open');
    await phone.click('#menu-watchlist');
    await phone.waitForFunction(() => !document.querySelector('.workspace')?.classList.contains('no-list'), null, { timeout: 5000 });
    assert.equal(await phone.evaluate(() => getComputedStyle(document.querySelector('#mobile-draw-fab')).display), 'none',
      'FAB must step aside while the watchlist sheet is open');
    await phone.click('#watch-mobile-close');
    await phone.waitForFunction(() => document.querySelector('.workspace')?.classList.contains('no-list'), null, { timeout: 5000 });
    assert.equal(await phone.evaluate(() => getComputedStyle(document.querySelector('#mobile-draw-fab')).display), 'flex',
      'FAB must return when the watchlist closes');
  });

  await openTools(phone);
  await phone.click('#mobile-all-tools [data-group="shapes"]');
  await phone.click('#mobile-all-tools [data-tool="rectangle"]');
  await closeTools(phone);
  const chart = await rect(phone, '#chart');
  await phone.mouse.click(chart.x + chart.w * 0.28, chart.y + chart.h * 0.32);
  await phone.mouse.click(chart.x + chart.w * 0.66, chart.y + chart.h * 0.52);
  await phone.waitForFunction(() => !document.querySelector('#mobile-draw-actions')?.hidden, null, { timeout: 6000 });

  await test('phone edit controls stay compact without losing actions or touch targets', async () => {
    const bar = await phone.evaluate(() => {
      const el = document.querySelector('#mobile-draw-actions'), r = el.getBoundingClientRect();
      const buttons = [...el.querySelectorAll('button')];
      const labelsVisible = buttons.some(b => [...b.querySelectorAll('span')].some(s =>
        s.textContent.trim() && getComputedStyle(s).display !== 'none' && parseFloat(getComputedStyle(s).fontSize) > 0));
      return { w: Math.round(r.width), h: Math.round(r.height), bottom: Math.round(r.bottom), top: Math.round(r.top),
        labelsVisible, keys: buttons.map(b => b.dataset.quick),
        thumbSized: buttons.every(b => b.getBoundingClientRect().width >= 44 && b.getBoundingClientRect().height >= 44) };
    });
    assert.ok(bar.w <= 350, `edit bar must not span the full plot, got ${bar.w}px`);
    assert.ok(bar.h <= 50, `edit bar must stay one compact row, got ${bar.h}px`);
    assert.equal(bar.labelsVisible, false, 'edit bar must drop repeated text labels');
    assert.equal(bar.thumbSized, true, 'compact controls must still be thumb-sized');
    for (const key of ['settings', 'undo', 'redo', 'lock', 'hide', 'copy', 'remove']) {
      assert.ok(bar.keys.includes(key), `edit action ${key} must remain reachable`);
    }
    assert.equal(overlap(await rect(phone, '#mobile-draw-actions'), await rect(phone, '#mobile-market-strip')), 0,
      'edit bar must not cover the pair strip');
    const hint = await rect(phone, '#mobile-draw-hint');
    assert.ok(hint && hint.bottom <= bar.top + 1, 'drawing hint must stay above the compact edit bar');
    assert.ok(hint.h <= 24, `drawing hint must stay compact, got ${hint.h}px`);
  });

  await test('landscape keeps the favorites-first sheet and compact FAB reachable', async () => {
    await phone.setViewportSize({ width: 844, height: 390 });
    await phone.waitForTimeout(400);
    const fab = await rect(phone, '#mobile-draw-fab');
    assert.ok(fab && fab.w >= 44 && fab.h >= 44, 'landscape FAB must stay thumb-sized');
    await openTools(phone);
    assert.ok(await phone.locator('#mobile-frequent-tools [data-tool]').count() >= 4,
      'landscape must expose frequent tools before categories');
    assert.equal(await phone.locator('#mobile-all-tools [data-group]').count(), 5,
      'landscape must keep every category reachable');
    await closeTools(phone);
  });
  await phoneContext.close();

  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ passed: true, tests: PASS.length, pageErrors: errors }));
} catch (error) {
  console.error(JSON.stringify({ result: 'FAIL', error: String(error?.message || error), passed: PASS, errors }, null, 2));
  process.exitCode = 1;
} finally {
  await browser.close();
}
