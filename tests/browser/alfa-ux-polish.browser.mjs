// Deterministic chart-first layout regressions for Replay / Paper / Strategy Lab.
// Anonymous local state only; no trading-engine assertions are duplicated here.
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
const arg = k => process.argv.find(a => a.startsWith('--' + k + '='))?.slice(k.length + 3);
const { chromium } = await import(pathToFileURL(arg('playwright')));
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const url = (arg('url') || 'http://127.0.0.1:8787') + '/alfa-charts.html?debug=1';
const errors = [];

const rect = (page, selector) => page.evaluate(s => {
  const el = document.querySelector(s);
  if (!el || el.hidden || getComputedStyle(el).display === 'none' || getComputedStyle(el).visibility === 'hidden') return null;
  const r = el.getBoundingClientRect();
  return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) };
}, selector);
const overlaps = (a, b) => {
  if (!a || !b) return 0;
  return Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) *
    Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
};
const unobscured = (page, overlays) => page.evaluate(sels => {
  const chart = document.querySelector('#chart').getBoundingClientRect();
  const area = chart.width * chart.height;
  let covered = 0;
  for (const sel of sels) {
    const el = document.querySelector(sel);
    if (!el || el.hidden || getComputedStyle(el).display === 'none') continue;
    const r = el.getBoundingClientRect();
    covered += Math.max(0, Math.min(chart.right, r.right) - Math.max(chart.left, r.left)) *
      Math.max(0, Math.min(chart.bottom, r.bottom) - Math.max(chart.top, r.top));
  }
  return Number(((area - covered) / area).toFixed(3));
}, overlays);
const ready = page => page.waitForFunction(() => document.querySelectorAll('#timeframes button').length > 0 &&
  !!document.querySelector('#chart canvas') && document.querySelector('#chart-loading')?.hidden,
  null, { timeout: 60000 });
async function startReplay(page, mobile) {
  const time = await page.evaluate(() => {
    const h = window.__alfaDebug?.history || [];
    return h.length ? h[Math.min(600, h.length - 1)].time : Math.floor(Date.now() / 1000) - 90000;
  });
  if (mobile) {
    await page.click('#mobile-menu-open');
    await page.waitForFunction(() => document.body.classList.contains('menu-open'));
    await page.click('#menu-replay');
  } else {
    await page.click('#lab-menu summary');
    await page.click('#replay-toggle');
  }
  await page.waitForSelector('#replay-date-start');
  await page.fill('#replay-date', new Date(time * 1000).toISOString().slice(0, 16));
  await page.click('#replay-date-start');
  await page.waitForFunction(() => document.body.classList.contains('replay-mode') &&
    document.getElementById('replay-bar')?.hidden === false, null, { timeout: 30000 });
}
async function open(page, viewport, mobile) {
  const context = await browser.newContext({ viewport, isMobile: mobile, hasTouch: mobile });
  page = await context.newPage();
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await ready(page);
  if (mobile && await page.locator('#watch-mobile-close').isVisible()) {
    await page.click('#watch-mobile-close');
    await page.waitForFunction(() => document.querySelector('.workspace')?.classList.contains('no-list'));
  }
  return { context, page };
}

try {
  // ---------- Desktop: compact replay dock, smaller Paper panel, scrollable Lab ----------
  {
    const { context, page } = await open(null, { width: 1440, height: 900 }, false);
    await page.locator('[data-interval="15m"]').click();
    await page.waitForFunction(() => document.getElementById('market-title').textContent.includes('15M'));
    const chartBefore = await rect(page, '#chart canvas');
    await startReplay(page, false);
    const bar = await rect(page, '#replay-bar');
    assert.ok(bar.h <= 48, `desktop replay dock must stay compact, got ${bar.h}px`);
    const chartReplay = await rect(page, '#chart canvas');
    assert.ok(chartReplay.h >= chartBefore.h - 8, 'replay must not shrink the plot beyond the dock itself');
    for (const id of ['replay-play', 'replay-pause', 'replay-next', 'replay-speed', 'replay-stop',
      'replay-prev', 'replay-save', 'paper-toggle', 'replay-restart']) {
      assert.equal(await page.locator('#' + id).isVisible(), true, `#${id} stays reachable in the desktop dock`);
    }
    assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('#replay-bar')).flexWrap), 'nowrap',
      'desktop replay controls must form one compact row');

    await page.click('#paper-toggle');
    await page.waitForFunction(() => document.getElementById('paper-panel')?.hidden === false);
    const paper = await rect(page, '#paper-panel');
    assert.ok(paper.w <= 560, `paper panel width must stay chart-first, got ${paper.w}px`);
    assert.ok(paper.h <= 380, `paper panel height must stay chart-first, got ${paper.h}px`);
    assert.ok(await unobscured(page, ['#paper-panel']) >= 0.91, 'paper panel must leave the plot mostly visible');
    assert.equal(await page.locator('.paper-sim-badge').isVisible(), true, 'simulation warning stays visible');
    assert.equal(await page.locator('#paper-help').getAttribute('open'), null, 'long explanation starts collapsed');
    assert.equal(await page.locator('#paper-panel [data-action="collapse"]').isVisible(), true, 'collapse control exists');
    assert.equal(await page.locator('#paper-panel .paper-resize-handle').isVisible(), true, 'resize handle exists');
    await page.click('#paper-panel [data-action="collapse"]');
    assert.equal(await page.locator('#paper-panel .paper-body').isVisible(), false, 'collapsed panel hides its body');
    assert.equal(await page.locator('.paper-sim-badge').isVisible(), true, 'warning survives collapse');
    await page.click('#paper-panel [data-action="collapse"]');
    assert.equal(await page.locator('#paper-panel .paper-body').isVisible(), true, 'collapse toggles back');

    const handle = await rect(page, '#paper-panel .paper-resize-handle');
    await page.mouse.move(handle.x + handle.w / 2, handle.y + handle.h / 2);
    await page.mouse.down();
    await page.mouse.move(handle.x + handle.w / 2 - 80, handle.y + handle.h / 2, { steps: 5 });
    await page.mouse.up();
    const resized = await rect(page, '#paper-panel');
    assert.ok(resized.w < paper.w - 40, `resize handle must narrow the panel, got ${resized.w}px`);

    const stableState = () => page.evaluate(() => {
      const state = window.__alfaDebug.paper.serialize();
      if (state.labSnapshot) delete state.labSnapshot.capturedAt;
      return state;
    });
    const beforeLab = await stableState();
    await page.click('#paper-panel [data-filter="lab"]');
    await page.waitForFunction(() => document.querySelectorAll('#strategy-lab .tester-metrics > div').length >= 6);
    const labPanel = await rect(page, '#paper-panel');
    assert.ok(labPanel.w <= 820, `lab panel must not cover the chart, got ${labPanel.w}px`);
    assert.ok(labPanel.h <= 580, `lab panel must remain scrollable, got ${labPanel.h}px`);
    assert.ok(await unobscured(page, ['#paper-panel']) >= 0.6, 'lab must leave the plot majority visible');
    assert.ok((await rect(page, '#strategy-lab .tester-metrics')).y < (await rect(page, '#strategy-lab .tester-filters')).y,
      'lab metrics come before advanced filters');
    assert.equal(await page.locator('#lab-methodology').getAttribute('open'), null, 'methodology starts collapsed');
    assert.equal(await page.locator('#lab-tabs button').count() >= 3, true, 'lab exposes section tabs');
    assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('#lab-tabs')).position), 'sticky',
      'lab tabs stay reachable while scrolling');
    assert.equal(await page.evaluate(() => {
      const n = document.querySelector('#strategy-lab');
      return n.scrollHeight > n.clientHeight + 40;
    }), true, 'lab content scrolls inside the panel');
    assert.deepEqual(await stableState(), beforeLab, 'layout changes must not alter paper/lab state');
    await context.close();
  }

  // ---------- Mobile / landscape: compact dock, expandable secondary controls ----------
  for (const [label, viewport] of [['phone', { width: 390, height: 844 }], ['landscape', { width: 844, height: 390 }]]) {
    const { context, page } = await open(null, viewport, true);
    await startReplay(page, true);
    const bar = await rect(page, '#replay-bar');
    const strip = await rect(page, '#mobile-market-strip');
    const fab = await rect(page, '#mobile-draw-fab');
    assert.ok(bar.h <= 56, `${label} replay dock must stay compact, got ${bar.h}px`);
    assert.equal(overlaps(bar, strip), 0, `${label} replay dock must not cover the market strip`);
    assert.equal(overlaps(bar, fab), 0, `${label} drawing FAB must not cover replay controls`);
    assert.ok(await unobscured(page, ['#replay-bar']) >= 0.86, `${label} replay must keep the plot visible`);
    for (const id of ['replay-play', 'replay-next', 'replay-speed', 'replay-more']) {
      assert.equal(await page.locator('#' + id).isVisible(), true, `${label} primary ${id} must be reachable`);
    }
    for (const id of ['replay-prev', 'replay-save']) {
      assert.equal(await page.locator('#' + id).isVisible(), false, `${label} secondary ${id} starts folded`);
    }
    await page.click('#replay-more');
    for (const id of ['replay-prev', 'replay-save', 'replay-restart']) {
      assert.equal(await page.locator('#' + id).isVisible(), true, `${label} secondary ${id} opens on demand`);
    }
    await page.click('#replay-more');
    assert.equal(await page.locator('#replay-save').isVisible(), false, `${label} secondary controls fold again`);
    await context.close();
  }
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ passed: true, desktop: true, phone: true, landscape: true, pageErrors: errors }));
} finally {
  await browser.close();
}
