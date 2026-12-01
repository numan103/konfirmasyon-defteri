// Phase 3 regression: personal tools use the approved identity without touching
// local-only data, functional PnL colours or the separate chart palette.
// Anonymous local harness; upstream calls are stubbed with empty read-only data.
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import path from 'node:path';

const arg = key => process.argv.find(s => s.startsWith(`--${key}=`))?.split('=').slice(1).join('=');
const origin = arg('url');
assert.ok(origin && /^https?:\/\//.test(origin), '--url=http(s)://<origin> is required');
const { chromium } = await import(pathToFileURL(path.resolve(arg('playwright') || 'node_modules/playwright/index.mjs')).href);
const browser = await chromium.launch({
  executablePath: arg('chrome') || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  headless: true,
});
const routes = ['portfoy', 'defter', 'butce', 'zaman', 'strateji', 'ayna', 'calc', 'apps', 'ek', 'sosyalmetre', 'uyap', 'alfa', 'alfatrading'];
const GOLD = 'rgb(184, 154, 100)';
const LINE = 'rgb(48, 54, 64)';

async function open(width, height) {
  const context = await browser.newContext({ viewport: { width, height }, isMobile: width === 390, hasTouch: width === 390 });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', err => errors.push(err.message));
  await page.addInitScript(() => { try { localStorage.setItem('alfa-lang', 'tr'); } catch {} });
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin === origin || url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') return route.continue();
    return route.abort();
  });
  await page.route('**/api/**', route => {
    const url = new URL(route.request().url());
    if (url.pathname.startsWith('/api/access')) {
      return route.fulfill({ json: { ok: true, admin: true, tier: 'admin', status: 'active', user: { id: 'p3-probe' }, features: {} } });
    }
    if (url.searchParams.get('kind') === 'portfolio') {
      return route.fulfill({ json: { ok: true, data: { positions: [], total: 0 } } });
    }
    return route.fulfill({ json: { ok: true, data: null, items: [] } });
  });
  await page.goto(origin + '/?page=home', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => typeof showPage === 'function' && typeof hideLanding === 'function', null, { timeout: 30000 });
  await page.evaluate(() => {
    hideLanding();
    if (typeof SITE !== 'undefined') { SITE.admin = true; SITE.tier = 'admin'; SITE.loaded = true; }
    siteIsOwner = () => true; // Synthetic owner role exercises the owner-only Ek layout.
    if (typeof applyTierUi === 'function') applyTierUi();
  });
  return { context, page, errors };
}

for (const [label, width, height] of [['1440', 1440, 900], ['768', 768, 1024], ['390', 390, 844]]) {
  const { context, page, errors } = await open(width, height);
  let surfacesChecked = 0;
  for (const route of routes) {
    await page.evaluate(id => showPage(id), route);
    await page.waitForTimeout(90);
    const m = await page.evaluate(id => {
      const body = getComputedStyle(document.body);
      const section = document.getElementById('page-' + id);
      const shown = el => {
        if (!el) return false;
        const cs = getComputedStyle(el);
        const r = el.getBoundingClientRect();
        return cs.display !== 'none' && cs.visibility !== 'hidden' && !!(r.width || r.height);
      };
      const candidates = [...(section?.querySelectorAll('.panel, .eg-brand, .ap2-donut-panel, .strat-head, .bd-toolbar, .ay-card, .ay-tabs, .ay-kpi, .calc-page, .tv-notes, .hd-kpis') || [])].filter(shown);
      const surface = candidates.find(el => {
        const cs = getComputedStyle(el);
        return cs.borderTopStyle === 'solid' && cs.borderTopWidth !== '0px';
      }) || candidates[0];
      const surfaceCs = surface ? getComputedStyle(surface) : null;
      const entry = document.querySelector('#page-portfoy .pf-entry-form');
      const preview = document.querySelector('#page-portfoy .pf-preview');
      const ayOn = document.querySelector('#page-ayna .ay-tabs button.ay-on');
      const rhythm = document.querySelector('#page-ayna .ay-rhythm');
      const longBtn = document.querySelector('#page-defter .seg button.on-long');
      return {
        routeVisible: shown(section),
        surfaceChecked: !!surfaceCs,
        surfaceId: surface ? surface.tagName.toLowerCase() + (surface.id ? '#' + surface.id : '') + (surface.className && typeof surface.className === 'string' ? '.' + surface.className.trim().split(/\s+/).join('.') : '') : null,
        bodyImage: body.backgroundImage,
        bg: body.getPropertyValue('--bg').trim(),
        pc: body.getPropertyValue('--pc').trim(),
        glowA: body.getPropertyValue('--glow-a').trim(),
        font: body.fontFamily,
        surfaceImage: surfaceCs?.backgroundImage ?? null,
        surfaceBorder: surfaceCs?.borderTopColor ?? null,
        overflow: document.documentElement.scrollWidth - innerWidth,
        navHeight: document.querySelector('.navbar').getBoundingClientRect().height,
        entryText: entry ? getComputedStyle(entry).getPropertyValue('--pc-text').trim() : null,
        previewImage: preview ? getComputedStyle(preview).backgroundImage : null,
        ayOnImage: ayOn ? getComputedStyle(ayOn).backgroundImage : null,
        ayOnColor: ayOn ? getComputedStyle(ayOn).backgroundColor : null,
        rhythmImage: rhythm ? getComputedStyle(rhythm).backgroundImage : null,
        longImage: longBtn ? getComputedStyle(longBtn).backgroundImage : null,
      };
    }, route);

    assert.equal(m.routeVisible, true, `${label}/${route}: page container is hidden`);
    assert.equal(m.bg, '#101318', `${label}/${route}: background token is ${m.bg}`);
    assert.equal(m.pc, '#B89A64', `${label}/${route}: accent token is ${m.pc}`);
    assert.ok(m.glowA === 'transparent' || m.glowA === 'rgba(0, 0, 0, 0)', `${label}/${route}: decorative glow is ${m.glowA}`);
    assert.match(m.font, /Inter/, `${label}/${route}: body font is ${m.font}`);
    assert.equal(m.bodyImage, 'none', `${label}/${route}: body still has a decorative gradient`);
    if (m.surfaceChecked) {
      assert.equal(m.surfaceImage, 'none', `${label}/${route}: surface ${m.surfaceId} still has a gradient`);
      assert.equal(m.surfaceBorder, LINE, `${label}/${route}: surface ${m.surfaceId} border is ${m.surfaceBorder}`);
    }
    assert.ok(m.overflow <= 1, `${label}/${route}: horizontal overflow ${m.overflow}px`);
    assert.ok(m.navHeight <= (width >= 768 ? 110 : 60), `${label}/${route}: nav height ${m.navHeight}px`);

    if (route === 'portfoy' && m.entryText) {
      assert.match(m.entryText, /^#B89A64$/i, `${label}/portfoy: entry form accent is ${m.entryText}`);
      assert.equal(m.previewImage, 'none', `${label}/portfoy: preview still has a gradient`);
    }
    if (route === 'ayna' && m.ayOnImage !== null) {
      assert.equal(m.ayOnImage, 'none', `${label}/ayna: active tab still has a gradient`);
      assert.equal(m.ayOnColor, GOLD, `${label}/ayna: active tab colour is ${m.ayOnColor}`);
      assert.equal(m.rhythmImage, 'none', `${label}/ayna: rhythm panel still has a gradient`);
    }
    if (route === 'defter' && m.longImage !== null) {
      assert.match(m.longImage, /linear-gradient/, `${label}/defter: functional LONG gradient was removed`);
    }
    if (m.surfaceChecked) surfacesChecked++;
  }
  assert.ok(surfacesChecked >= 4, `${label}: only ${surfacesChecked} pages had a measurable surface`);
  assert.deepEqual(errors, [], `${label}: page errors ${errors}`);
  console.log(`PASS ${label} phase 3 personal tools`);
  await context.close();
}

await browser.close();
