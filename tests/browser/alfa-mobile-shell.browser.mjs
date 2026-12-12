// Phone-shell smoke test for alfa-charts.html. Anonymous; no credentials or mutations.
// node tests/browser/alfa-mobile-shell.browser.mjs --url=http(s)://<origin> --playwright=<path/to/playwright/index.mjs>
import assert from 'node:assert/strict';
import fs from 'node:fs';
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
try {
  await page.goto(origin + '/alfa-charts.html?debug=1', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => document.querySelectorAll('#timeframes button').length > 0, { timeout: 30000 });
  await page.waitForFunction(() => !!document.querySelector('#chart canvas'), { timeout: 30000 });
  await page.waitForFunction(() => document.querySelectorAll('#drawing-tools button').length > 0, { timeout: 30000 });
  await page.waitForFunction(() => !!document.querySelector('#chart-data-state') && document.querySelector('#chart-loading')?.hidden, { timeout: 30000 });

  const read = () => page.evaluate(() => {
    const box = selector => {
      const el = document.querySelector(selector);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) };
    };
    const display = selector => {
      const el = document.querySelector(selector);
      return el ? getComputedStyle(el).display : 'missing';
    };
    const checked = selector => document.querySelector(selector)?.getAttribute('aria-pressed') === 'true';
    return {
      viewport: { w: innerWidth, h: innerHeight },
      doc: { w: document.documentElement.scrollWidth, h: document.documentElement.scrollHeight },
      toolbar: box('.toolbar'),
      chart: box('#chart'),
      legend: box('.legend'),
      legendPosition: getComputedStyle(document.querySelector('.legend')).position,
      chartTitle: document.querySelector('#market-title')?.textContent || '',
      marketStrip: box('#mobile-market-strip'),
      menuButton: box('#mobile-menu-open'),
      pairButton: box('#mobile-market-pick'),
      tools: box('#drawing-tools'),
      toolGrid: box('#mobile-all-tools'),
      starButton: box('#mobile-tools-star'),
      timeframeButton: box('#mobile-timeframe'),
      grip: box('#price-scale-grip'),
      menu: box('#mobile-menu-sheet'),
      toolbarDisplay: display('.toolbar'),
      chartNavDisplay: display('.chart-navigation'),
      dataStateDisplay: display('#chart-data-state'),
      watchFilterHidden: (() => { const el = document.querySelector('#watch-filter'); return !el || el.getClientRects().length === 0; })(),
      drawingSpaceDisplay: display('.drawing-space'),
      marketPrice: document.querySelector('#mobile-market-price') ? display('#mobile-market-price') : 'missing',
      stripHint: document.querySelector('#mobile-strip-hint') ? display('#mobile-strip-hint') : 'missing',
      stripArrows: document.querySelectorAll('.market-strip-arrow,[data-strip-step],.market-strip-commit').length,
      menuInStrip: document.querySelector('#mobile-market-strip')?.contains(document.querySelector('#mobile-menu-open')) === true,
      focusButtonMissing: !document.querySelector('#menu-focus'),
      timeframeCount: document.querySelectorAll('#timeframes button').length,
      topTimeframesDisplay: display('#timeframes'),
      actionsDisplay: display('.actions'),
      studyChipCount: document.querySelectorAll('#study-legend .study-chip').length,
      chartTouchAction: getComputedStyle(document.querySelector('#chart')).touchAction,
      toolsOpen: document.body.classList.contains('tools-open'),
      settingsOpen: document.body.classList.contains('settings-open'),
      shareOpen: document.body.classList.contains('share-open'),
      menuOpen: document.body.classList.contains('menu-open'),
      timeframesOpen: document.body.classList.contains('timeframes-open'),
      toolsHidden: document.body.classList.contains('tools-hidden'),
      starPressed: checked('#mobile-tools-star'),
      toolsInSheet: document.querySelector('#mobile-tools-sheet')?.contains(document.querySelector('#drawing-tools')),
      toolButtonCount: document.querySelectorAll('#mobile-tools-sheet #drawing-tools button').length,
      allToolTabs: document.querySelectorAll('#mobile-tools-tabs [data-tool-category]').length,
      allToolButtons: document.querySelectorAll('#mobile-all-tools [data-tool]').length,
      chartLoadingHidden: document.querySelector('#chart-loading')?.hidden === true,
      dataState: document.querySelector('#chart-data-state')?.dataset.state || '',
      menuButtons: document.querySelectorAll('#mobile-menu-sheet .menu-grid button').length,
      paletteControls: document.querySelectorAll('#mobile-palette-form input').length,
      stripSymbol: document.querySelector('#mobile-market-symbol')?.textContent || '',
      overlayActive: document.body.classList.contains('strip-preview'),
      swipePrev: document.querySelector('#mobile-swipe-prev')?.textContent || '',
      swipeCurrent: document.querySelector('#mobile-swipe-symbol')?.textContent || '',
      swipeNext: document.querySelector('#mobile-swipe-next')?.textContent || '',
      swipeCount: document.querySelector('#mobile-swipe-count')?.textContent || '',
      activeSymbol: document.querySelector('#symbol')?.value || '',
      mobileTimeframe: document.querySelector('#mobile-timeframe-label')?.textContent || '',
      tfRows: document.querySelectorAll('#mobile-tf-list [data-tf]').length,
      tfStars: document.querySelectorAll('#mobile-tf-list [data-tf-fav]').length,
      listVisible: document.querySelector('.workspace')?.classList.contains('no-list') === false,
      watchPressed: checked('#menu-watchlist'),
      range1dPressed: checked('#menu-range-1d')
    };
  });

  const before = await read();
  assert.equal(before.toolbarDisplay, 'none', 'top toolbar must be removed on phones');
  assert.equal(before.chartNavDisplay, 'none', 'range/UTC/Log/Oto row must be hidden on phones');
  assert.equal(before.dataStateDisplay, 'none', 'data-state badge must be hidden on phones');
  assert.equal(before.watchFilterHidden, true, 'watchlist search must not cover the screen');
  assert.equal(before.marketPrice, 'missing', 'strip must not show a price next to the pair');
  assert.equal(before.stripHint, 'missing', 'strip must not show an extra hint');
  assert.equal(before.stripArrows, 0, 'strip must not show up/down arrows or commit chevron');
  assert.equal(before.menuInStrip, true, 'menu button must sit in the strip, left of the pair');
  assert.ok(before.menuButton && before.pairButton && before.starButton && before.timeframeButton);
  assert.ok(before.menuButton.x < before.pairButton.x && before.pairButton.x < before.starButton.x &&
    before.starButton.x < before.timeframeButton.x, 'strip order must be menu, pair, tools star, timeframe');
  assert.equal(before.legendPosition, 'absolute', 'market title must be inside the chart, not a separate row');
  assert.ok(before.legend && before.chart && before.legend.y >= before.chart.y - 2 && before.legend.y < before.chart.y + 75);
  assert.equal(await page.locator('#chart-home').getAttribute('href'), '/?page=home');
  assert.equal(await page.locator('#chart-home').isVisible(), true);
  assert.ok(before.viewport.h - before.marketStrip.y - before.marketStrip.h >= 24, 'strip must clear iOS home gestures');
  assert.ok(before.chartTitle.length > 0, 'in-chart title must show the active market');
  assert.equal(before.focusButtonMissing, true, 'old focus-mode menu item must be removed');
  assert.ok(before.timeframeCount > 4, 'timeframes must still render for the app state');
  assert.equal(before.topTimeframesDisplay, 'none', 'top timeframe row must be hidden on phones');
  assert.equal(before.actionsDisplay, 'none', 'top action cluster must be hidden on phones');
  assert.ok(before.chart.h > before.viewport.h * 0.6, 'chart must occupy most of the screen');
  assert.equal(before.doc.h, before.viewport.h, 'document must not scroll vertically');
  assert.equal(before.doc.w, before.viewport.w, 'document must not scroll horizontally');
  assert.equal(before.chartTouchAction, 'none', 'chart touch gestures must stay inside the chart');
  assert.equal(before.toolsOpen, false);
  assert.equal(before.toolsInSheet, false, 'the desktop rail must not be duplicated inside the mobile sheet');
  assert.equal(before.toolButtonCount, 0, 'the mobile sheet must use its own single tool surface');
  assert.equal(before.allToolTabs, 7, 'favorites and supported tool categories must use the tabbed sheet');
  assert.ok(before.marketStrip && before.marketStrip.h >= 36, 'compact strip must be visible');
  assert.ok(before.studyChipCount > 0, 'indicator chips must be embedded in the legend');
  assert.equal(before.chartLoadingHidden, true, 'loading overlay must clear after data arrives');
  assert.ok(['live', 'ready'].includes(before.dataState), 'chart state must still be tracked internally');
  assert.equal(before.allToolTabs, 7, 'all drawing tool categories must render as tabs');
  assert.ok(before.mobileTimeframe.length > 0, 'bottom-right timeframe chip must show the active interval');

  await page.click('#mobile-menu-open');
  await page.waitForFunction(() => document.body.classList.contains('menu-open') &&
    document.querySelectorAll('#mobile-menu-sheet .menu-grid button').length >= 18, { timeout: 5000 });
  const menu = await read();
  assert.equal(menu.menuOpen, true);
  assert.ok(menu.menuButtons >= 18, 'menu must expose tools, lists, share and range/scale controls');
  assert.ok(menu.menu && menu.menu.y > before.viewport.h * 0.25, 'menu must anchor to the bottom of the screen');

  await page.click('#menu-tools');
  await page.waitForFunction(() => document.body.classList.contains('tools-open'), { timeout: 5000 });
  const opened = await read();
  assert.ok(opened.toolGrid.w > 250, 'tool grid must be wide enough to tap');
  assert.ok(opened.allToolButtons >= 3, 'favorite tool cards must render in the default tab');
  await page.click('#mobile-tools-tabs [data-tool-category="shapes"]');
  await page.waitForFunction(() =>
    document.querySelectorAll('#mobile-all-tools [data-tool]').length >= 3, { timeout: 5000 });
  const grouped = await read();
  assert.ok(grouped.allToolButtons >= 3, 'category tabs must expose their full tool list');
  assert.equal(await page.evaluate(() => document.body.classList.contains('tools-open')), true,
    'switching category must not close the sheet');
  await page.click('#mobile-tools-close');
  await page.waitForFunction(() => !document.body.classList.contains('tools-open'));

  await page.click('#mobile-menu-open');
  await page.waitForFunction(() => document.body.classList.contains('menu-open'));
  await page.click('#menu-settings');
  await page.waitForFunction(() => document.body.classList.contains('settings-open') &&
    document.querySelectorAll('#mobile-palette-form input').length >= 8, { timeout: 5000 });
  assert.ok((await read()).paletteControls >= 8);
  await page.click('[data-mobile-theme="light"]');
  await page.waitForFunction(() => document.body.classList.contains('mobile-light'));
  const lightBackground = await page.evaluate(() => document.querySelector('#chart').style.background || getComputedStyle(document.querySelector('#chart')).backgroundColor);
  assert.match(lightBackground, /247|f7f9fc/i, 'light theme must repaint the canvas');
  await page.evaluate(() => {
    const input = document.querySelector('#mobile-palette-form [name="background"]');
    input.value = '#123456';
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('alfa-chart-palette:v2')).background), '#123456');
  assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('#chart')).backgroundColor), 'rgb(18, 52, 86)');
  await page.click('[data-mobile-theme="dark"]');
  assert.equal(await page.inputValue('#mobile-palette-form [name="background"]'), '#000000');
  await page.click('[data-mobile-theme="light"]');
  await page.click('#mobile-settings-done');
  await page.waitForFunction(() => !document.body.classList.contains('settings-open'));

  await page.click('#mobile-menu-open');
  await page.waitForFunction(() => document.body.classList.contains('menu-open'));
  await page.click('#menu-indicators');
  await page.waitForFunction(() => !!document.querySelector('dialog.chart-dialog[open]'), { timeout: 5000 });
  const dialogTop = await page.evaluate(() => document.querySelector('dialog.chart-dialog').getBoundingClientRect().top);
  assert.ok(dialogTop > before.viewport.h * 0.15, 'indicator dialog must anchor to the bottom on phones');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('dialog.chart-dialog[open]'));

  // Hidden range controls remain reachable from the menu.
  await page.click('#mobile-menu-open');
  await page.waitForFunction(() => document.body.classList.contains('menu-open'));
  await page.click('#menu-range-1d');
  await page.waitForFunction(() => document.querySelector('#menu-range-1d')?.getAttribute('aria-pressed') === 'true', { timeout: 5000 });
  assert.equal((await read()).range1dPressed, true);
  assert.equal((await read()).chartNavDisplay, 'none');

  // The star next to the timeframe only toggles the drawing tools.
  await page.click('#mobile-tools-star');
  await page.waitForFunction(() => document.body.classList.contains('tools-hidden'), { timeout: 5000 });
  const hidden = await read();
  assert.equal(hidden.starPressed, true);
  assert.equal(hidden.drawingSpaceDisplay, 'none');
  assert.equal(hidden.chartNavDisplay, 'none', 'tools star must not hide chart chrome');
  await page.click('#mobile-tools-star');
  await page.waitForFunction(() => !document.body.classList.contains('tools-hidden'));

  await page.click('#mobile-market-pick');
  await page.waitForFunction(() => !!document.querySelector('dialog[open].pair-explorer-dialog'), { timeout: 5000 });
  const pairs = await page.evaluate(() => ({
    rows: document.querySelectorAll('#pair-results .pair-explorer-row').length,
    head: document.querySelector('.pair-explorer-head')?.textContent.replace(/\s+/g, ' ').trim() || '',
    suggestions: document.querySelectorAll('#pair-suggestion-chips button').length
  }));
  assert.ok(pairs.rows > 0, 'pair explorer must list all pairs');
  assert.match(pairs.head, /Borsa/);
  assert.equal(pairs.suggestions, 0, 'pair explorer shows matches without duplicate suggestion chips');
  await page.click('#pair-close');
  await page.waitForFunction(() => !document.querySelector('dialog[open]'));

  // Swiping the middle of the chart is not a pair switcher.
  const beforeMiddle = await read();
  const chartBox = beforeMiddle.chart;
  await page.mouse.move(chartBox.x + chartBox.w * 0.55, chartBox.y + chartBox.h * 0.5);
  await page.mouse.down();
  await page.mouse.move(chartBox.x + chartBox.w * 0.55, chartBox.y + chartBox.h * 0.5 + 60, { steps: 6 });
  await page.mouse.up();
  await page.waitForTimeout(250);
  const middle = await read();
  assert.equal(middle.activeSymbol, beforeMiddle.activeSymbol, 'middle-screen swipe must not change pairs');
  assert.equal(middle.overlayActive, false, 'middle-screen swipe must not show the pair carousel');
  const pricePan = await page.evaluate(() => {
    const host = document.querySelector('#chart'), debug = window.__alfaDebug;
    const r = host.getBoundingClientRect(), x = r.left + r.width * .5, y = r.top + r.height * .5;
    host.dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'touch', pointerId: 81, clientX: x, clientY: y, bubbles: true }));
    host.dispatchEvent(new PointerEvent('pointermove', { pointerType: 'touch', pointerId: 81, clientX: x, clientY: y + 300, bubbles: true }));
    host.dispatchEvent(new PointerEvent('pointerup', { pointerType: 'touch', pointerId: 81, clientX: x, clientY: y + 300, bubbles: true }));
    return debug.chart.priceScale('right').options();
  });
  assert.equal(pricePan.autoScale, true);
  assert.ok(pricePan.scaleMargins.top <= .32 && pricePan.scaleMargins.bottom >= .06);
  await page.evaluate(() => {
    const debug = window.__alfaDebug;
    debug.chart.timeScale().setVisibleLogicalRange({ from: 0, to: 30 });
  });
  // A touch hold keeps the date readout but never opens the desktop context menu.
  await page.dispatchEvent('#chart', 'pointerdown', { pointerType: 'touch', pointerId: 82, clientX: 180, clientY: 300 });
  await page.waitForTimeout(700);
  const holdState = await page.evaluate(() => ({
    dateVisible: document.querySelector('#mobile-date-label')?.hidden === false,
    menus: document.querySelectorAll('.chart-context-menu').length
  }));
  assert.equal(holdState.dateVisible, true, 'touch hold must still show the date readout');
  assert.equal(holdState.menus, 0, 'touch hold must not open the right-click menu');
  await page.dispatchEvent('#chart', 'pointerup', { pointerType: 'touch', pointerId: 82, clientX: 180, clientY: 300 });
  await page.keyboard.press('Alt+R');
  await page.waitForFunction(() => {
    const range = window.__alfaDebug.chart.timeScale().getVisibleLogicalRange();
    return range && range.to >= window.__alfaDebug.history.length - 1;
  }, null, { timeout: 5000 });
  const reset = await page.evaluate(() => {
    const debug = window.__alfaDebug;
    return { range: debug.chart.timeScale().getVisibleLogicalRange(), length: debug.history.length,
      scale: debug.chart.priceScale('right').options() };
  });
  assert.ok(reset.range.to >= reset.length - 1 && reset.range.to - reset.range.from < 80, 'reset must show recent candles');
  assert.equal(reset.scale.autoScale, true);

  // Pair navigation lives in the bottom strip with a smooth prev/current/next carousel.
  const strip = await page.$('#mobile-market-pick');
  const stripBox = await strip.boundingBox();
  const sx = stripBox.x + stripBox.width / 2;
  const sy = stripBox.y + stripBox.height / 2;
  await page.mouse.move(sx, sy);
  await page.mouse.down();
  await page.mouse.move(sx, sy + 56, { steps: 6 });
  await page.waitForFunction(() => document.body.classList.contains('strip-preview'), { timeout: 5000 });
  const swipePreview = await read();
  assert.equal(swipePreview.activeSymbol, beforeMiddle.activeSymbol, 'strip drag previews without changing the active pair');
  assert.ok(swipePreview.swipeCurrent.length > 0, 'carousel must show the upcoming pair');
  assert.ok(swipePreview.swipePrev.length > 0 && swipePreview.swipeNext.length > 0, 'carousel must show previous and next pairs');
  assert.match(swipePreview.swipeCount, /\d+\s*\/\s*\d+/, 'carousel must show list position');
  await page.mouse.up();
  // Revised phone requirement: a swipe only previews. No timer or release may
  // navigate; an explicit tap on the strip confirms the previewed pair.
  await page.waitForTimeout(900);
  assert.equal((await read()).activeSymbol, beforeMiddle.activeSymbol, 'release keeps the preview without a timed commit');
  await page.tap('#mobile-market-pick');
  await page.waitForFunction(symbol => document.querySelector('#symbol')?.value === symbol,
    swipePreview.swipeCurrent, { timeout: 6000 });
  const afterSwipe = await read();
  assert.equal(afterSwipe.overlayActive, false, 'commit must clear the carousel');

  const tfBefore = (await read()).mobileTimeframe;
  const tfChip = await page.$('#mobile-timeframe');
  const tfBox = await tfChip.boundingBox();
  const tx = tfBox.x + tfBox.width / 2;
  const ty = tfBox.y + tfBox.height / 2;
  await page.mouse.move(tx, ty);
  await page.mouse.down();
  await page.mouse.move(tx, ty + 48, { steps: 6 });
  await page.mouse.up();
  await page.waitForFunction(label => document.querySelector('#mobile-timeframe-label')?.textContent !== label,
    tfBefore, { timeout: 5000 });
  assert.equal((await read()).timeframesOpen, false, 'timeframe swipe must not open the picker');
  await page.click('#mobile-timeframe');
  await page.waitForFunction(() => document.body.classList.contains('timeframes-open') &&
    document.querySelectorAll('#mobile-tf-list [data-tf]').length === 13, { timeout: 5000 });
  const tfSheet = await read();
  assert.equal(tfSheet.tfStars, 13, 'every timeframe must have a favorite star');
  await page.click('#mobile-tf-list [data-tf-fav="3m"]');
  await page.waitForFunction(() => document.querySelector('#mobile-tf-list [data-tf-fav="3m"]')?.getAttribute('aria-pressed') === 'true', { timeout: 5000 });
  await page.click('#mobile-tf-list [data-tf="3d"]');
  await page.waitForFunction(() => !document.body.classList.contains('timeframes-open') &&
    document.querySelector('#mobile-timeframe-label')?.textContent === '3D', { timeout: 5000 });

  await page.click('#mobile-menu-open');
  await page.waitForFunction(() => document.body.classList.contains('menu-open'));
  await page.click('#menu-drawings');
  await page.waitForFunction(() => {
    const panel = document.querySelector('#drawing-manager');
    return panel && !panel.hidden;
  }, { timeout: 5000 });
  await page.click('#drawing-close');
  await page.waitForFunction(() => document.querySelector('#drawing-manager')?.hidden === true);
  await page.click('#mobile-menu-open');
  await page.waitForFunction(() => document.body.classList.contains('menu-open'));
  await page.click('#menu-share');
  await page.waitForFunction(() => document.body.classList.contains('share-open') &&
    document.querySelectorAll('#mobile-share-sheet button').length >= 5, { timeout: 5000 });
  assert.equal((await read()).shareOpen, true);
  await page.click('#mobile-share-close');
  await page.waitForFunction(() => !document.body.classList.contains('share-open'));
  // The 3D switch can clear history while market data reloads; wait for bars
  // before measuring price-scale coordinates.
  await page.waitForFunction(() => window.__alfaDebug?.history?.length > 0, null, { timeout: 10000 });

  const grip = await page.$('#price-scale-grip');
  assert.ok(grip, 'price scale grip must exist');
  const box = await grip.boundingBox();
  const startX = box.x + box.width / 2;
  const startY = box.y + box.height / 2;
  // The timeframe label updates before the new market request completes.
  // Axis assertions must use the incoming 3D candles, not an empty transition
  // array or the outgoing market's still-painted series.
  await page.waitForFunction(() => {
    const d = window.__alfaDebug;
    return d?.interval === '3d' && d.ready && d.history.length > 0 &&
      d.candles.data().length === d.history.length && document.querySelector('#chart-loading')?.hidden;
  }, null, { timeout: 30000 });
  const priceDistance = () => page.evaluate(async () => {
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const d = window.__alfaDebug, last = d.history.at(-1);
    return Math.abs(d.candles.priceToCoordinate(last.close * 1.01) - d.candles.priceToCoordinate(last.close));
  });
  const distanceBefore = await priceDistance();
  const cdp = await context.newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: startX, y: startY }] });
  for (let step = 1; step <= 6; step++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: startX, y: startY + step * 10 }] });
  }
  const scaling = await page.evaluate(() => document.body.classList.contains('price-scaling'));
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await cdp.detach();
  assert.equal(scaling, true, 'vertical price-scale drag must engage');
  const distanceAfter = await priceDistance();
  assert.ok(Math.abs(distanceAfter - distanceBefore) > .5, 'touch axis drag must change actual price spacing, not just margins');

  const shotDir = path.resolve(arg('shots') || '.qa-reports/mobile-shell');
  fs.mkdirSync(shotDir, { recursive: true });
  const shot = path.join(shotDir, 'alfa-mobile-shell.png');
  await page.screenshot({ path: shot, fullPage: false });
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ passed: true, origin, viewport: before.viewport, document: before.doc,
    toolbarHidden: before.toolbarDisplay === 'none', chartNavHidden: before.chartNavDisplay === 'none',
    chartHeight: before.chart.h, inChartTitle: before.legendPosition === 'absolute', chartTitle: before.chartTitle,
    timeframeCount: before.timeframeCount, studyChipCount: before.studyChipCount,
    toolButtonCount: before.toolButtonCount, allToolGroups: before.allToolGroups, allToolButtons: before.allToolButtons,
    dataState: before.dataState, loadingOverlayCleared: before.chartLoadingHidden,
    menuInStrip: before.menuInStrip, menuButtons: menu.menuButtons, stripArrows: before.stripArrows,
    marketPriceHidden: before.marketPrice === 'missing', dataStateHidden: before.dataStateDisplay === 'none',
    watchFilterHidden: before.watchFilterHidden, toolsStarChecked: true, rangeMenuChecked: true,
    pairBefore: beforeMiddle.activeSymbol, carouselCurrent: swipePreview.swipeCurrent,
    carouselPrev: swipePreview.swipePrev, carouselNext: swipePreview.swipeNext, carouselCount: swipePreview.swipeCount,
    pairAfter: afterSwipe.activeSymbol, middleSwipeIgnored: middle.activeSymbol === beforeMiddle.activeSymbol,
    timeframeBefore: tfBefore, timeframeRows: tfSheet.tfRows, timeframeStars: tfSheet.tfStars,
    toolsChecked: true, settingsChecked: true, indicatorsChecked: true, pairListChecked: true,
    carouselChecked: true, explicitTapCommitChecked: true, timeframeFavoriteChecked: true,
    homeLinkChecked: true, iosGestureClearanceChecked: true, proportionalPanChecked: true, touchHoldResetChecked: true,
    customCanvasPaletteChecked: true,
    drawingsChecked: true, shareChecked: true, priceScaleDragChecked: true,
    axisTouchSpacingBefore: distanceBefore, axisTouchSpacingAfter: distanceAfter,
    screenshot: shot, pageErrors: errors }, null, 2));
} finally {
  await browser.close();
}
