// UX round regression: eight mobile-first chart improvements. Anonymous only.
// node tests/browser/alfa-ux-eight.browser.mjs --url=http://127.0.0.1:8787 --playwright=<path/to/playwright/index.mjs> --shots=<dir>
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const arg = key => process.argv.find(s => s.startsWith(`--${key}=`))?.split('=').slice(1).join('=');
const origin = arg('url');
assert.ok(origin && /^https?:\/\//.test(origin), '--url=http(s)://<origin> is required');
const shotDir = path.resolve(arg('shots') || 'docs/upgrade-screenshots');
fs.mkdirSync(shotDir, { recursive: true });

const { chromium, devices } = await import(pathToFileURL(path.resolve(arg('playwright') || 'node_modules/playwright/index.mjs')));
const browser = await chromium.launch({
  executablePath: arg('chrome') || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  headless: true
});
const errors = [], passed = [];
let step = 'boot';

const display = (doc, selector) => doc.querySelector(selector) ? getComputedStyle(doc.querySelector(selector)).display : 'missing';
const ready = page => page.waitForFunction(
  () => window.__alfaDebug?.ready === true && document.querySelector('#chart-loading')?.hidden === true && window.__alfaDebug?.history?.length > 30,
  null, { timeout: 30000 });

async function run(name, fn) {
  step = name;
  await fn();
  passed.push(name);
  console.log('PASS', name);
}

try {
  // ---------------------------------------------------------------- mobile
  const mobileContext = await browser.newContext({
    ...devices['iPhone 13'], viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true
  });
  const mobile = await mobileContext.newPage();
  mobile.on('pageerror', error => errors.push(`mobile: ${error.message}`));
  await mobile.goto(origin + '/alfa-charts.html?debug=1', { waitUntil: 'domcontentloaded' });
  await ready(mobile);

  await run('Mobil tek araç yüzeyi ve sürükleme sırasında tarih etiketi', async () => {
    const surface = await mobile.evaluate(() => {
      const fab = document.querySelector('#mobile-draw-fab');
      const buttons = [...(fab?.querySelectorAll('button') || [])];
      return {
        favsStripDisplay: document.querySelector('#drawing-favs') ? getComputedStyle(document.querySelector('#drawing-favs')).display : 'missing',
        desktopRail: getComputedStyle(document.querySelector('.drawing-space')).display,
        quick: !!document.querySelector('#mobile-draw-quick'),
        fab: fab ? getComputedStyle(fab).display : 'missing',
        buttonCount: buttons.length,
        minHeight: Math.min(...buttons.map(b => Math.round(b.getBoundingClientRect().height))),
        groups: document.querySelectorAll('#mobile-tools-tabs [data-tool-category]').length
      };
    });
    assert.equal(surface.favsStripDisplay, 'none', 'desktop favorites bar stays hidden on phones');
    assert.equal(surface.desktopRail, 'none', 'desktop tool rail must not leak into the phone shell');
    assert.equal(surface.quick, false, 'the old quick bar must stay removed');
    assert.equal(surface.fab, 'flex', 'the single thumb-reachable pencil FAB must be visible');
    assert.equal(surface.buttonCount, 1, 'the FAB must have one brush button; the brush itself is the drag handle');
    assert.ok(surface.groups >= 7, 'the FAB must open every drawing category');
    assert.ok(surface.minHeight >= 44, `FAB targets too small: ${surface.minHeight}`);

    const chart = await mobile.locator('#chart').boundingBox();
    const x = chart.x + chart.width * 0.45, y = chart.y + chart.height * 0.4;
    await mobile.dispatchEvent('#chart', 'pointerdown', { pointerType: 'touch', pointerId: 41, clientX: x, clientY: y, bubbles: true });
    await mobile.waitForFunction(() => {
      const node = document.querySelector('#mobile-date-label');
      return node && !node.hidden && /\d/.test(node.textContent);
    }, null, { timeout: 5000 });
    const date = (await mobile.textContent('#mobile-date-label')).trim();
    assert.match(date, /\d{1,2}:\d{2}/, `date chip needs a time: ${date}`);
    await mobile.screenshot({ path: path.join(shotDir, 'ux-01-mobile-date-label.png'), fullPage: false });
    await mobile.dispatchEvent('#chart', 'pointerup', { pointerType: 'touch', pointerId: 41, clientX: x, clientY: y, bubbles: true });
  });

  await run('mobil zaman dilimi oval ve gradyanlı', async () => {
    const tf = await mobile.evaluate(() => {
      const el = document.querySelector('#mobile-timeframe'), style = getComputedStyle(el), box = el.getBoundingClientRect();
      return { text: el.textContent.replace(/\s+/g, ' ').trim(), radius: style.borderRadius, background: style.backgroundImage,
        width: Math.round(box.width), height: Math.round(box.height) };
    });
    // Phones boot on 15m unless the user saved another interval.
    assert.match(tf.text, /15M/i, `timeframe label must show the mobile default 15M: ${tf.text}`);
    assert.ok(parseFloat(tf.radius) >= 20 || tf.radius.includes('999px'), `timeframe must be oval: ${tf.radius}`);
    assert.match(tf.background, /linear-gradient/, 'timeframe needs the 1h gradient treatment');
    assert.ok(tf.height >= 44 && tf.width >= 60, `timeframe target too small: ${tf.width}x${tf.height}`);
  });

  await run('Açıklama panelleri gizli', async () => {
    await mobile.click('#mobile-menu-open');
    await mobile.waitForFunction(() => document.body.classList.contains('menu-open'), null, { timeout: 5000 });
    const notes = await mobile.evaluate(() => ({
      body: document.body.innerText,
      savePresent: !!document.querySelector('#mobile-save-state'),
      alarmPresent: !!document.querySelector('.mobile-alarm-note'),
      installPresent: !!document.querySelector('#mobile-install-hint'),
      advancedNotes: document.querySelectorAll('#mobile-advanced-sheet .advanced-note').length
    }));
    for (const phrase of [
      'MİSAFİR · yalnızca yerel kayıt',
      'Yerel alarm · yalnızca seçili sembol',
      'Test araçları simülasyondur; gerçek emir gönderilmez',
      'iOS Safari kurulumu bu çalışmada doğrulanmadı'
    ]) assert.equal(notes.body.includes(phrase), false, `removed explanation still visible: ${phrase}`);
    assert.equal(notes.savePresent, false);
    assert.equal(notes.alarmPresent, false);
    assert.equal(notes.installPresent, false);
    assert.equal(notes.advancedNotes, 0);
    await mobile.screenshot({ path: path.join(shotDir, 'ux-02-mobile-menu-clean.png'), fullPage: false });
    // Use the visible close control; a synthetic Escape can be swallowed by a
    // focused element after a screenshot and made this assertion flaky.
    await mobile.click('#mobile-menu-close');
    await mobile.waitForFunction(() => !document.body.classList.contains('menu-open'), null, { timeout: 5000 });
  });
  await mobileContext.close();

  // ---------------------------------------------------------------- desktop
  const desktopContext = await browser.newContext({ viewport: { width: 1440, height: 950 } });
  const desktop = await desktopContext.newPage();
  desktop.on('pageerror', error => errors.push(`desktop: ${error.message}`));
  await desktop.goto(origin + '/alfa-charts.html?debug=1', { waitUntil: 'domcontentloaded' });
  await ready(desktop);

  await run('Web grafik tam ekranı dolduruyor', async () => {
    const before = await desktop.evaluate(() => ({
      chartFirst: document.body.classList.contains('chart-first'),
      toolbar: getComputedStyle(document.querySelector('.toolbar')).display,
      watchlist: getComputedStyle(document.querySelector('#watchlist')).display
    }));
    assert.equal(before.chartFirst, true, 'desktop must start in chart-first mode');
    assert.notEqual(before.toolbar, 'none');
    assert.notEqual(before.watchlist, 'none');

    // Headless Chrome can disable the real Fullscreen API, so verify the action
    // route and the chart-full layout independently.
    const routed = await desktop.evaluate(() => {
      const button = document.getElementById('fullscreen');
      let clicks = 0;
      const original = button.click;
      button.click = () => { clicks++; };
      try { window.__alfaDebug.handleChartAction('fullscreen'); } finally { button.click = original; }
      return clicks;
    });
    assert.equal(routed, 1, 'fullscreen chart action must route to the fullscreen control');
    await desktop.evaluate(() => document.body.classList.add('chart-full'));
    const full = await desktop.evaluate(() => {
      const rect = document.querySelector('#chart').getBoundingClientRect();
      const rail = document.querySelector('.drawing-space').getBoundingClientRect();
      return {
        toolbar: getComputedStyle(document.querySelector('.toolbar')).display,
        watchlist: getComputedStyle(document.querySelector('#watchlist')).display,
        width: Math.round(rect.width), height: Math.round(rect.height), left: Math.round(rect.left),
        railRight: Math.round(rail.right), viewport: { w: innerWidth, h: innerHeight }
      };
    });
    assert.equal(full.toolbar, 'none', 'fullscreen must hide the toolbar');
    assert.equal(full.watchlist, 'none', 'fullscreen must hide the watchlist');
    assert.ok(full.left >= full.railRight - 2, `chart must start right of the docked rail in fullscreen: ${JSON.stringify(full)}`);
    assert.ok(full.width >= full.viewport.w - 56, `chart must fill the width beside the rail: ${full.width}/${full.viewport.w}`);
    assert.ok(full.height >= full.viewport.h - 40, `chart must fill height: ${full.height}/${full.viewport.h}`);
    await desktop.screenshot({ path: path.join(shotDir, 'ux-03-web-fullscreen.png'), fullPage: false });
    await desktop.evaluate(() => document.body.classList.remove('chart-full'));
  });

  await run('Web indikatör çipleri sembol altında ve sade', async () => {
    await desktop.click('#indicators-manage');
    await desktop.waitForSelector('[data-add="ema"]', { state: 'visible', timeout: 5000 });
    await desktop.click('[data-add="ema"]');
    await desktop.keyboard.press('Escape');
    await desktop.waitForFunction(() => document.querySelectorAll('#study-legend .study-chip[data-study-chip]').length >= 2, null, { timeout: 5000 });
    const panel = await desktop.evaluate(() => {
      const legend = document.getElementById('study-legend'), chart = document.getElementById('chart'), title = document.getElementById('market-title');
      const legendRect = legend.getBoundingClientRect(), chartRect = chart.getBoundingClientRect(), titleRect = title.getBoundingClientRect();
      const chips = [...legend.querySelectorAll('.study-chip[data-study-chip]')];
      const bulk = [...legend.querySelectorAll('[data-study-collapse-all],[data-study-expand-all],[data-study-remove-all]')]
        .filter(button => getComputedStyle(button).display !== 'none');
      return {
        underSymbol: legendRect.top >= titleRect.bottom - 4 && legendRect.left >= titleRect.left - 4,
        overlaysChart: legendRect.top >= chartRect.top && legendRect.bottom < chartRect.bottom &&
          legendRect.left >= chartRect.left - 4,
        legendText: legend.textContent.trim(),
        heights: chips.map(chip => Math.round(chip.getBoundingClientRect().height)),
        bulkButtons: bulk.length,
        bodyText: document.body.innerText
      };
    });
    assert.equal(panel.underSymbol, true, 'overlay indicator chips must sit under the symbol label');
    assert.equal(panel.overlaysChart, true, 'compact legend must overlay the plot instead of shrinking its height');
    assert.equal(panel.legendText.includes('İndikatörler'), false, 'the old legend heading must stay removed');
    assert.ok(panel.heights.length >= 2 && panel.heights.every(h => h <= 24), `indicator rows must stay compact: ${panel.heights}`);
    assert.equal(panel.bulkButtons, 0, 'bulk +/- controls must stay hidden in the legend');
    assert.equal(panel.bodyText.includes('+ İndikatör ekle'), false, 'old + label must not reappear');
  });

  await run('Parite arama sonuçları ve borsa sütunu', async () => {
    await desktop.click('#market-title');
    await desktop.waitForFunction(() => !!document.querySelector('dialog[open].pair-explorer-dialog'), null, { timeout: 5000 });
    await desktop.fill('#pair-query', 'EURUSD');
    await desktop.waitForFunction(() => document.querySelectorAll('#pair-results .pair-explorer-row').length > 0, null, { timeout: 5000 });
    const explorer = await desktop.evaluate(() => ({
      head: document.querySelector('.pair-explorer-head')?.textContent.replace(/\s+/g, ' ').trim() || '',
      suggestions: document.querySelectorAll('#pair-suggestion-chips button').length,
      rows: document.querySelectorAll('#pair-results .pair-explorer-row').length,
      venues: [...document.querySelectorAll('#pair-results .pair-explorer-row > small:first-of-type')].map(el => el.textContent.trim())
    }));
    assert.match(explorer.head, /Borsa/);
    assert.equal(explorer.suggestions, 0, 'search returns results without duplicate suggestion chips');
    assert.ok(explorer.rows > 0, 'pair list is empty');
    assert.ok(explorer.venues.some(v => /OANDA|FX/.test(v)), `expected FX venues, got ${explorer.venues.join(',')}`);
    await desktop.screenshot({ path: path.join(shotDir, 'ux-04-pair-explorer.png'), fullPage: false });
    await desktop.click('#pair-close');
    await desktop.waitForFunction(() => !document.querySelector('dialog[open]'));
  });

  await run('Web araç çubuğu solda sabit panel (TV gibi): tutamak yok, sürüklenemez', async () => {
    const readRail = () => desktop.evaluate(() => {
      const el = document.querySelector('.drawing-space'), rect = el.getBoundingClientRect();
      const work = document.querySelector('.workarea').getBoundingClientRect();
      return { x: Math.round(rect.x), y: Math.round(rect.y), w: Math.round(rect.width), h: Math.round(rect.height),
        workX: Math.round(work.x), workH: Math.round(work.height), grip: !!document.querySelector('#drawing-rail-grip') };
    });
    const before = await readRail();
    assert.equal(before.grip, false, 'docked rail must not expose a drag grip');
    assert.ok(Math.abs(before.x - before.workX) <= 2, `rail must sit flush with the workarea left edge: ${JSON.stringify(before)}`);
    assert.ok(before.h >= before.workH - 4, `rail must span the full workarea height: ${JSON.stringify(before)}`);
    const cx = before.x + before.w / 2, cy = before.y + Math.min(200, before.h / 2);
    await desktop.mouse.move(cx, cy);
    await desktop.mouse.down();
    await desktop.mouse.move(cx + 220, cy + 40, { steps: 10 });
    await desktop.mouse.up();
    const after = await readRail();
    assert.ok(Math.abs(after.x - before.x) <= 2 && Math.abs(after.y - before.y) <= 2,
      `rail must not move after a drag attempt: ${JSON.stringify({ before, after })}`);
    const railScroll = await desktop.evaluate(() => {
      const rail = document.querySelector('.drawing-space');
      const spacer = document.createElement('div');
      spacer.style.height = '900px';
      rail.append(spacer);
      rail.scrollTop = 600;
      const top = rail.scrollTop;
      spacer.remove();
      rail.scrollTop = 0;
      const cs = getComputedStyle(rail);
      return { scrollbar: cs.scrollbarWidth, overflowY: cs.overflowY, top };
    });
    assert.equal(railScroll.scrollbar, 'none', 'rail must hide its scrollbar (wheel scroll only)');
    assert.ok(railScroll.overflowY === 'auto' || railScroll.overflowY === 'scroll', `rail must be wheel-scrollable: ${JSON.stringify(railScroll)}`);
    assert.ok(railScroll.top > 100, `rail content must move up/down: ${JSON.stringify(railScroll)}`);
    await desktop.screenshot({ path: path.join(shotDir, 'ux-05-tool-rail-docked.png'), fullPage: false });
  });

  await run('Efsane: parite üst köşede, altında OHLC/hacim ve indikatörler', async () => {
    const box = await desktop.evaluate(() => {
      const t = document.getElementById('market-title').getBoundingClientRect();
      const o = document.getElementById('ohlc').getBoundingClientRect();
      const s = document.getElementById('study-legend').getBoundingClientRect();
      return { titleTop: Math.round(t.top), titleLeft: Math.round(t.left), ohlcTop: Math.round(o.top), ohlcLeft: Math.round(o.left), studiesTop: Math.round(s.top) };
    });
    assert.ok(box.ohlcTop >= box.titleTop + 10, `OHLC/volume must sit under the pair: ${JSON.stringify(box)}`);
    assert.ok(Math.abs(box.ohlcLeft - box.titleLeft) <= 4, `OHLC row must align under the pair corner: ${JSON.stringify(box)}`);
    assert.ok(box.studiesTop >= box.ohlcTop, 'indicator chips stay below the OHLC row');
  });

  await run('Sol alt Alfa Charts logosu üstüne gelince açılır', async () => {
    const brand = desktop.locator('#chart-brand-bl');
    const before = await brand.boundingBox();
    assert.ok(before && before.width < 60, `brand logo must start collapsed to the mark: ${JSON.stringify(before)}`);
    await desktop.mouse.move(before.x + before.width / 2, before.y + before.height / 2);
    await desktop.waitForFunction(() => document.querySelector('.chart-brand-bl-text')?.getBoundingClientRect().width > 40, null, { timeout: 3000 });
    const after = await brand.boundingBox();
    assert.ok(after.width > before.width + 40, `brand must expand to reveal its text on hover: ${JSON.stringify({ before, after })}`);
    await desktop.screenshot({ path: path.join(shotDir, 'ux-07-brand-expand.png'), fullPage: false });
  });

  await run('Grafik sol rayın sağından başlıyor, pane etiketi ray altında kalmıyor', async () => {
    await desktop.click('#indicators-manage');
    await desktop.waitForSelector('[data-add="rsi"]', { state: 'visible', timeout: 5000 });
    await desktop.click('[data-add="rsi"]');
    await desktop.keyboard.press('Escape');
    await desktop.waitForSelector('.pane-study-label', { state: 'visible', timeout: 5000 });
    const geo = await desktop.evaluate(() => {
      const rail = document.querySelector('.drawing-space').getBoundingClientRect();
      const chart = document.getElementById('chart').getBoundingClientRect();
      const label = document.querySelector('.pane-study-label').getBoundingClientRect();
      return { railRight: Math.round(rail.right), chartLeft: Math.round(chart.left), labelLeft: Math.round(label.left), labelText: document.querySelector('.pane-study-label').textContent };
    });
    assert.ok(geo.chartLeft >= geo.railRight - 2, `chart must start immediately right of the rail: ${JSON.stringify(geo)}`);
    assert.ok(geo.labelLeft >= geo.railRight - 2 && geo.labelText.trim().length > 0,
      `pane indicator name must start clear of the rail: ${JSON.stringify(geo)}`);
    await desktop.screenshot({ path: path.join(shotDir, 'ux-08-pane-label.png'), fullPage: false });
  });

  await run('İmleç çeşitleri: haç, nokta, ok — okuma satırı noktada da ilerliyor', async () => {
    const state = () => desktop.evaluate(() => ({
      mode: window.__alfaDebug.cursorMode, body: document.body.dataset.cursorMode,
      dotHidden: document.getElementById('crosshair-dot').hidden
    }));
    const chartBox = await desktop.locator('#chart').boundingBox();
    const moveAndExpectReadout = async frac => {
      const before = await desktop.evaluate(() => document.getElementById('ohlc').textContent);
      await desktop.mouse.move(chartBox.x + chartBox.width * frac, chartBox.y + chartBox.height * 0.42, { steps: 6 });
      await desktop.waitForFunction(prev => document.getElementById('ohlc').textContent !== prev, before, { timeout: 4000 });
      return desktop.evaluate(() => ({
        ohlc: document.getElementById('ohlc').textContent,
        studyValues: [...document.querySelectorAll('[data-study-values]')].map(node => node.textContent.trim())
      }));
    };
    await desktop.evaluate(() => window.__alfaDebug.setCursorMode('dot'));
    let s = await state();
    assert.equal(s.mode, 'dot');
    assert.equal(s.body, 'dot');
    const dotReadout = await moveAndExpectReadout(0.32);
    const dot = await desktop.evaluate(() => {
      const d = document.getElementById('crosshair-dot');
      return { hidden: d.hidden, left: parseFloat(d.style.left) || 0 };
    });
    assert.equal(dot.hidden, false, 'dot cursor must follow the pointer');
    assert.ok(dot.left > 50, `dot cursor must track inside the chart: ${JSON.stringify(dot)}`);
    assert.ok(dotReadout.studyValues.some(v => v && v !== '—'),
      `indicator legend values must follow dot-mode hover: ${dotReadout.studyValues.join(' | ')}`);
    await desktop.evaluate(() => window.__alfaDebug.setCursorMode('arrow'));
    s = await state();
    assert.equal(s.body, 'arrow');
    assert.equal(s.dotHidden, true, 'arrow mode hides the custom dot');
    const arrowReadout = await moveAndExpectReadout(0.62);
    assert.notEqual(arrowReadout.ohlc, dotReadout.ohlc, 'arrow-mode hover must keep updating the OHLC readout');
    await desktop.evaluate(() => window.__alfaDebug.setCursorMode('cross'));
    s = await state();
    assert.equal(s.body, 'cross');
    await desktop.mouse.click(chartBox.x + chartBox.width * 0.5, chartBox.y + chartBox.height * 0.5, { button: 'right' });
    await desktop.waitForSelector('.chart-context-menu button', { state: 'visible', timeout: 4000 });
    const items = await desktop.locator('.chart-context-menu .context-label').allTextContents();
    assert.ok(items.some(t => t.includes('İmleç: nokta')), `context menu must offer cursor kinds: ${items.join(' | ')}`);
    await desktop.keyboard.press('Escape');
  });

  await run('Üst bar: profil menüsü, ikonlu grafik türü, siyah varsayılan, Alarm yazısı yok', async () => {
    const head = await desktop.evaluate(() => ({
      brand: !!document.querySelector('.toolbar .brand'),
      tabs: !!document.querySelector('#chart-tabs'),
      avatar: !!document.querySelector('#account-button .account-avatar'),
      alarmText: document.querySelector('#alarm-toggle')?.textContent.trim(),
      typeButtonLabel: document.querySelector('#chart-type-button')?.getAttribute('aria-label'),
      typeButtonText: document.querySelector('#chart-type-button')?.textContent.trim(),
      paletteBg: JSON.parse(localStorage.getItem('alfa-chart-palette:v2') || '{}').background,
      workspaceBg: getComputedStyle(document.querySelector('.workspace')).backgroundColor
    }));
    assert.equal(head.brand, false, 'top-left A brand stays removed');
    assert.equal(head.tabs, false, 'duplicate symbol tab stays removed');
    assert.ok(head.avatar, 'top-left account avatar must exist');
    assert.equal(head.alarmText, '', 'alarm button keeps only its bell icon');
    assert.equal(head.typeButtonText, '', 'chart-type button shows a glyph, not the word');
    assert.match(head.typeButtonLabel, /Mum/);
    assert.equal(head.paletteBg, '#000000', 'default chart palette is true black');
    assert.equal(head.workspaceBg, 'rgb(0, 0, 0)', 'workspace chrome is black, not blue');
    await desktop.click('#account-button');
    await desktop.waitForSelector('#account-menu[open] .account-popover', { state: 'visible', timeout: 4000 });
    const menu = await desktop.textContent('#account-menu .account-popover');
    assert.match(menu, /Koyu tema/);
    assert.match(menu, /Türkçe/);
    assert.match(menu, /Klavye kısayolları/);
    await desktop.click('#account-shortcuts');
    await desktop.waitForSelector('dialog.chart-dialog[open] .shortcut-list', { state: 'visible', timeout: 4000 });
    assert.match(await desktop.textContent('.shortcut-list'), /Alt\+R/);
    await desktop.keyboard.press('Escape');
    await desktop.click('#chart-type-button');
    await desktop.waitForSelector('#chart-type-panel', { state: 'visible', timeout: 4000 });
    await desktop.click('#chart-type-panel [data-chart-type="line"]');
    await desktop.waitForFunction(() => document.querySelector('#chart-type').value === 'line' &&
      document.querySelector('#chart-type-panel').hidden, null, { timeout: 4000 });
    await desktop.click('#chart-type-button');
    await desktop.click('#chart-type-panel [data-chart-type="candles"]');
    await desktop.waitForFunction(() => document.querySelector('#chart-type').value === 'candles', null, { timeout: 4000 });
    // The type panel must open fully below its button (fixed placement, never
    // clipped by the scrolling market-controls strip) and have a chevron.
    assert.ok(await desktop.locator('#chart-type-button .chart-type-chevron').count(), 'chart-type button carries a down chevron');
    await desktop.click('#chart-type-button');
    await desktop.waitForSelector('#chart-type-panel', { state: 'visible', timeout: 4000 });
    const geo = await desktop.evaluate(() => {
      const p = document.querySelector('#chart-type-panel').getBoundingClientRect();
      const b = document.querySelector('#chart-type-button').getBoundingClientRect();
      return { panelTop: p.y, btnBottom: b.bottom, panelLeft: p.x, btnLeft: b.x };
    });
    assert.ok(geo.panelTop >= geo.btnBottom - 1 && geo.panelTop > 0, `type panel must sit below the button: ${JSON.stringify(geo)}`);
    assert.ok(Math.abs(geo.panelLeft - geo.btnLeft) <= 2, 'type panel aligns with its button');
    await desktop.keyboard.press('Escape');
    assert.equal(await desktop.locator('#mobile-tools-toggle').isVisible(), false, 'no brush button in the desktop top bar');
  });

  await run('Sağ panel simge rayı, sol kenar ayırıcı ve yazarak parite arama', async () => {
    const rail = await desktop.locator('#right-panel-modes button').evaluateAll(nodes => nodes.map(n => n.id));
    assert.deepEqual(rail, ['right-mode-watch', 'right-mode-alarms', 'right-mode-objects', 'right-mode-data', 'right-mode-script'],
      'right panel switches from a vertical icon rail, not text tabs');
    await desktop.click('#right-mode-alarms');
    assert.equal(await desktop.evaluate(() => document.querySelector('#right-panel').dataset.mode), 'alarms');
    assert.equal(await desktop.locator('#right-alarms').isVisible(), true, 'alarms section shows in alarms mode');
    assert.equal(await desktop.locator('#right-watchlist').isVisible(), false, 'watchlist hides outside watch mode');
    await desktop.click('#right-mode-watch');
    assert.equal(await desktop.locator('#right-watchlist').isVisible(), true);
    // Panel width drags from its left edge and survives reload.
    const handle = await desktop.locator('#watchlist-resize').boundingBox();
    assert.ok(handle, 'resize handle must have geometry');
    const beforeW = await desktop.evaluate(() => document.querySelector('#watchlist').getBoundingClientRect().width);
    await desktop.mouse.move(handle.x + 2, handle.y + 200);
    await desktop.mouse.down();
    await desktop.mouse.move(handle.x - 90, handle.y + 200, { steps: 8 });
    await desktop.mouse.up();
    await desktop.waitForFunction(w => Math.abs(document.querySelector('#watchlist').getBoundingClientRect().width - w) > 40, beforeW, { timeout: 4000 });
    const widened = await desktop.evaluate(() => document.querySelector('#watchlist').getBoundingClientRect().width);
    await desktop.reload(); await ready(desktop);
    await desktop.waitForFunction(w => Math.abs(document.querySelector('#watchlist').getBoundingClientRect().width - w) < 4, widened, { timeout: 5000 });
    // Typing on the clicked chart opens the centered symbol search.
    const chart = await desktop.locator('#chart').boundingBox();
    await desktop.mouse.click(chart.x + chart.width * 0.5, chart.y + chart.height * 0.4);
    await desktop.keyboard.type('xau', { delay: 50 });
    await desktop.waitForSelector('.pair-explorer-dialog[open]', { state: 'visible', timeout: 5000 });
    const query = await desktop.inputValue('#pair-query');
    assert.match(query, /xau/i, 'typed letters seed the search');
    const dlg = await desktop.evaluate(() => {
      const r = document.querySelector('.pair-explorer-dialog').getBoundingClientRect();
      return { cx: r.x + r.width / 2, cy: r.y + r.height / 2, vw: innerWidth, vh: innerHeight, h: r.height };
    });
    assert.ok(Math.abs(dlg.cx - dlg.vw / 2) < 12 && Math.abs(dlg.cy - dlg.vh / 2) < 12, `explorer must be centered: ${JSON.stringify(dlg)}`);
    assert.ok(dlg.h <= dlg.vh * 0.82, 'explorer stays a centered modal, not a full-height sheet');
    await desktop.keyboard.press('Escape');
  });

  await run('İzleme listesi sağ tık ile bölme/aktarma', async () => {
    const symbols = await desktop.locator('#watch-rows .watch-row[data-symbol]').evaluateAll(rows => rows.map(row => row.dataset.symbol));
    assert.ok(symbols.length >= 3, 'watchlist rows are missing');
    const splitRef = symbols.find(s => s !== symbols[0]);
    await desktop.locator(`.watch-row[data-symbol="${splitRef}"]`).click({ button: 'right' });
    await desktop.waitForSelector('#watch-context-menu', { state: 'visible', timeout: 5000 });
    const menuText = await desktop.textContent('#watch-context-menu');
    assert.match(menuText, /Yeni panede böl/);
    assert.match(menuText, /Aktif pane aktar/);
    await desktop.click('[data-watch-action="split"]');
    await desktop.waitForFunction(() => {
      const state = window.__alfaDebug.multiState;
      return state.open === true && state.panes.length >= 2;
    }, null, { timeout: 8000 });
    const splitState = await desktop.evaluate(() => window.__alfaDebug.multiState);
    assert.ok(splitState.panes.some(pane => pane.symbol === splitRef), `split pane missing ${splitRef}`);

    const transferRef = symbols.find(s => s !== splitRef && s !== symbols[0]) || symbols[0];
    await desktop.locator(`.watch-row[data-symbol="${transferRef}"]`).click({ button: 'right' });
    await desktop.waitForSelector('#watch-context-menu', { state: 'visible', timeout: 5000 });
    await desktop.click('[data-watch-action="transfer"]');
    await desktop.waitForFunction(ref => {
      const state = window.__alfaDebug.multiState, pane = state.panes.find(p => p.id === state.active);
      return pane?.symbol === ref;
    }, transferRef, { timeout: 8000 });
    await desktop.screenshot({ path: path.join(shotDir, 'ux-06-watchlist-split.png'), fullPage: false });
  });

  assert.deepEqual(errors, [], `page errors: ${errors.join(' | ')}`);
  await desktopContext.close();
  console.log(JSON.stringify({ result: 'PASS', steps: passed, shots: 6, pageErrors: [] }, null, 2));
} catch (error) {
  console.log(JSON.stringify({ result: 'FAIL', step, error: error.message, steps: passed, pageErrors: errors }, null, 2));
  process.exitCode = 1;
} finally {
  await browser.close();
}
