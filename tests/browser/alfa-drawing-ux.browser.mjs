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

  await test('desktop rail plus horizontal favorites strip mirror the same list and armed category icon', async () => {
    assert.equal(await desktop.locator('#drawing-tools button').count(), 8, 'desktop rail keeps one compact control set');
    assert.equal(await desktop.locator('#drawing-favs').count(), 1, 'desktop gets one horizontal favorites strip');
    assert.equal(await desktop.locator('#drawing-favs>button:not([data-toolbar-grip])').count(), FAVS.length, 'strip mirrors every favorite');
    assert.equal(await desktop.locator('#drawing-favs').isVisible(), true, 'favorites strip must be visible on desktop');
    const stripFit = await desktop.evaluate(() => {
      const strip = document.getElementById('drawing-favs'), bar = strip.getBoundingClientRect();
      const buttons = [...strip.querySelectorAll('button')];
      const last = buttons.at(-1)?.getBoundingClientRect();
      return { stripW: Math.round(bar.width), contentW: last ? Math.round(last.right - bar.x) : 0, count: buttons.length };
    });
    assert.ok(stripFit.count >= 1 && stripFit.stripW <= stripFit.contentW + 20 && stripFit.stripW < 600,
      `favorites strip must shrink-wrap its buttons, not span the chart: ${JSON.stringify(stripFit)}`);
    const railIcons = await desktop.evaluate(() => ({
      allTools: document.querySelector('#drawing-all-tools svg')?.innerHTML || '',
      brush: document.querySelector('#drawing-favs [data-tool="brush"] svg')?.innerHTML || ''
    }));
    assert.ok(railIcons.allTools && railIcons.brush && railIcons.allTools !== railIcons.brush,
      `all-tools rail button must not reuse the brush tool icon: ${JSON.stringify(railIcons)}`);
    const grip = await desktop.locator('#drawing-favs .drawing-favs-grip').boundingBox();
    assert.ok(grip && grip.width >= 20, 'favorites strip needs a left-edge drag grip');
    const stripBefore = await desktop.evaluate(() => {
      const r = document.getElementById('drawing-favs').getBoundingClientRect();
      return { x: Math.round(r.x), y: Math.round(r.y) };
    });
    const gx = grip.x + grip.width / 2, gy = grip.y + grip.height / 2;
    await desktop.mouse.move(gx, gy);
    await desktop.mouse.down();
    await desktop.mouse.move(gx + 170, gy + 60, { steps: 10 });
    await desktop.mouse.up();
    const stripMoved = await desktop.evaluate(() => {
      const r = document.getElementById('drawing-favs').getBoundingClientRect();
      let stored = null;
      try { stored = JSON.parse(localStorage.getItem('alfa-drawing-favs-offset:v1') || 'null'); } catch {}
      return { x: Math.round(r.x), y: Math.round(r.y), stored };
    });
    assert.ok(stripMoved.x > stripBefore.x + 100 && stripMoved.y > stripBefore.y + 30,
      `strip must follow the grip drag: ${JSON.stringify({ stripBefore, stripMoved })}`);
    assert.ok(stripMoved.stored && stripMoved.stored.x > 100, 'strip offset must persist across reloads');
    const gripAgain = await desktop.locator('#drawing-favs .drawing-favs-grip').boundingBox();
    await desktop.mouse.dblclick(gripAgain.x + gripAgain.width / 2, gripAgain.y + gripAgain.height / 2);
    await desktop.waitForFunction(() => !document.getElementById('drawing-favs').style.transform, null, { timeout: 3000 });
    await desktop.click('#drawing-tools [data-group="lines"]');
    const rayIcon = await desktop.locator('.tool-flyout [data-tool="ray"] svg').innerHTML();
    const arrowIcon = await desktop.locator('.tool-flyout [data-tool="arrow"] svg').innerHTML();
    assert.notEqual(rayIcon, arrowIcon, 'ray and arrow tools must not share the same icon');
    const flyoutGeo = await desktop.evaluate(() => {
      const menu = document.querySelector('.tool-flyout').getBoundingClientRect();
      const rail = document.querySelector('.drawing-space').getBoundingClientRect();
      const anchor = document.querySelector('#drawing-tools [data-group="lines"]').getBoundingClientRect();
      return { menuLeft: Math.round(menu.left), railRight: Math.round(rail.right), menuTop: Math.round(menu.top), anchorTop: Math.round(anchor.top),
        expanded: document.querySelector('#drawing-tools [data-group="lines"]').getAttribute('aria-expanded') };
    });
    assert.ok(flyoutGeo.menuLeft >= flyoutGeo.railRight - 2 && Math.abs(flyoutGeo.menuTop - flyoutGeo.anchorTop) <= 4 && flyoutGeo.expanded === 'true',
      `group flyout must open right of the rail at the anchor row: ${JSON.stringify(flyoutGeo)}`);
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
  await phone.waitForFunction(() => document.querySelectorAll('#mobile-tools-tabs [data-tool-category]').length === 7,
    null, { timeout: 10000 });

  const openTools = async page => {
    await page.click('#mobile-draw-fab-button');
    await page.waitForFunction(() => document.body.classList.contains('tools-open'), null, { timeout: 5000 });
  };
  const closeTools = async page => {
    await page.click('#mobile-tools-close');
    await page.waitForFunction(() => !document.body.classList.contains('tools-open'), null, { timeout: 5000 });
  };

  await test('phone sheet keeps one drawing surface with favorites as its first category tab', async () => {
    assert.equal(await phone.locator('#mobile-tools-sheet #drawing-tools button').count(), 0,
      'the desktop rail must not be appended into the phone sheet');
    assert.equal(await phone.evaluate(() => getComputedStyle(document.querySelector('.drawing-space')).display), 'none',
      'the desktop rail must stay hidden on phones');
    assert.equal(await phone.locator('#mobile-draw-quick').count(), 0,
      'the old quick bar must stay removed');
    assert.equal(await phone.locator('#drawing-favs').isHidden(), true,
      'the desktop favorites strip must stay hidden on phones (FAB sheet only)');
    await openTools(phone);
    const order = await phone.evaluate(() => {
      return {
        tabs: [...document.querySelectorAll('#mobile-tools-tabs [data-tool-category]')].map(b => b.dataset.toolCategory),
        active: document.querySelector('#mobile-tools-tabs [aria-selected="true"]')?.dataset.toolCategory,
        favorites: [...document.querySelectorAll('#mobile-all-tools [data-tool]')].map(b => b.dataset.tool)
      };
    });
    assert.deepEqual(order.tabs, ['favorites', 'tools', 'trend', 'fib', 'forecast', 'shapes', 'notes']);
    assert.equal(order.active, 'favorites');
    assert.deepEqual([...order.favorites].sort(), ['trend', 'horizontal', 'fibonacci', 'brush'].sort());
  });

  await test('phone one-tap favorites and category cards close the sheet and preserve armed state', async () => {
    await phone.click('#mobile-all-tools [data-tool="horizontal"]');
    await phone.waitForFunction(() => document.querySelector('#chart')?.dataset.drawingTool === 'horizontal', null, { timeout: 4000 });
    assert.equal(await phone.evaluate(() => document.body.classList.contains('tools-open')), false);
    await openTools(phone);
    assert.equal(await phone.getAttribute('#mobile-all-tools [data-tool="horizontal"]', 'aria-pressed'), 'true',
      'frequent tool must show the armed state');
    await phone.click('#mobile-tools-tabs [data-tool-category="trend"]');
    await phone.click('#mobile-all-tools [data-tool="ray"]');
    await openTools(phone);
    assert.equal(await phone.getAttribute('#mobile-tools-tabs [data-tool-category="trend"]', 'aria-selected'), 'true');
    assert.equal(await phone.getAttribute('#mobile-all-tools [data-tool="ray"]', 'aria-pressed'), 'true');
    assert.equal(await phone.evaluate(() => window.__alfaDebug.drawings.tool), 'ray');
    await phone.click('#mobile-tools-tabs [data-tool-category="favorites"]');
    assert.equal(await phone.locator('#mobile-all-tools [data-tool]').count(), 4);
    await phone.click('#mobile-tools-tabs [data-tool-category="tools"]');
    assert.equal(await phone.locator('#mobile-all-tools [data-tool="delete"]').count(), 1);
    assert.equal(await phone.locator('#mobile-all-tools [data-mobile-action]').count(), 6);
    await closeTools(phone);
  });

  await test('five phone favorites retain every tool in the grouped three-column layout', async () => {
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
        const box = document.querySelector('#mobile-all-tools');
        const buttons = [...box.querySelectorAll('[data-tool]')].map(button => {
          const r = button.getBoundingClientRect();
          return { tool: button.dataset.tool, y: Math.round(r.y), w: Math.round(r.width) };
        });
        const ys = [...new Set(buttons.map(button => button.y))];
        return { columns: getComputedStyle(box).gridTemplateColumns.split(' ').length,
          counts: ys.map(y => buttons.filter(button => button.y === y).length),
          minWidth: Math.min(...buttons.map(button => button.w)), tools: buttons.map(button => button.tool) };
      });
      assert.deepEqual([...layout.tools].sort(), [...fiveFavs].sort(), 'every persisted favorite stays reachable');
      assert.equal(layout.columns, 3, 'the current mobile contract uses three columns within named groups');
      assert.equal(await page.locator('.mobile-tools-fav-group').count(), 3);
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
  await phone.click('#mobile-tools-tabs [data-tool-category="shapes"]');
  await phone.click('#mobile-all-tools [data-tool="rectangle"]');
  await phone.waitForFunction(() => !document.body.classList.contains('tools-open'));
  const chart = await rect(phone, '#chart');
  await phone.mouse.click(chart.x + chart.w * 0.28, chart.y + chart.h * 0.32);
  await phone.mouse.click(chart.x + chart.w * 0.66, chart.y + chart.h * 0.52);
  await phone.waitForFunction(() => !document.querySelector('#mobile-draw-actions')?.hidden, null, { timeout: 6000 });

  await test('phone edit controls stay compact without losing actions or touch targets', async () => {
    const bar = await phone.evaluate(() => {
      const el = document.querySelector('#mobile-draw-actions'), r = el.getBoundingClientRect();
      const buttons = [...el.querySelectorAll('button:not([data-toolbar-grip])')];
      const labelsVisible = buttons.some(b => [...b.querySelectorAll('span')].some(s =>
        s.textContent.trim() && getComputedStyle(s).display !== 'none' && parseFloat(getComputedStyle(s).fontSize) > 0));
      return { w: Math.round(r.width), h: Math.round(r.height), bottom: Math.round(r.bottom), top: Math.round(r.top),
        labelsVisible, keys: buttons.map(b => b.dataset.quick),
        thumbSized: buttons.every(b => b.getBoundingClientRect().width >= 44 && b.getBoundingClientRect().height >= 44) };
    });
    assert.ok(bar.w <= 350, `edit bar must not span the full plot, got ${bar.w}px`);
    assert.ok(bar.h <= 56, `edit bar must stay one compact row, got ${bar.h}px`);
    assert.equal(bar.labelsVisible, false, 'edit bar must drop repeated text labels');
    assert.equal(bar.thumbSized, true, 'compact controls must still be thumb-sized');
    for (const key of ['settings', 'object-tree', 'remove']) {
      assert.ok(bar.keys.includes(key), `edit action ${key} must remain reachable`);
    }
    assert.equal(overlap(await rect(phone, '#mobile-draw-actions'), await rect(phone, '#mobile-market-strip')), 0,
      'edit bar must not cover the pair strip');
    const hint = await phone.locator('#mobile-draw-hint').evaluate(el => ({
      text: el.textContent, display: getComputedStyle(el).display, pointerEvents: getComputedStyle(el).pointerEvents
    }));
    assert.match(hint.text, /seçildi/, 'selected drawing guidance remains available to the shell state');
    assert.equal(hint.display, 'none', 'the current compact phone shell does not show an extra floating hint');
    assert.equal(hint.pointerEvents, 'none', 'hidden guidance must never intercept chart controls');
  });

  await test('landscape keeps the favorites-first sheet and compact FAB reachable', async () => {
    await phone.setViewportSize({ width: 844, height: 390 });
    await phone.waitForTimeout(400);
    const fab = await rect(phone, '#mobile-draw-fab');
    assert.ok(fab && fab.w >= 44 && fab.h >= 44, 'landscape FAB must stay thumb-sized');
    await openTools(phone);
    assert.equal(await phone.locator('#mobile-tools-tabs [data-tool-category]').count(), 7,
      'landscape must keep every supported category reachable');
    await phone.click('#mobile-tools-tabs [data-tool-category="favorites"]');
    assert.equal(await phone.locator('#mobile-all-tools [data-tool]').count(), 4);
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
