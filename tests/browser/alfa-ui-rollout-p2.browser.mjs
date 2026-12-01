// Phase 2 regression: education, content and community surfaces use the approved
// identity without changing prices, referral links or protected trust copy.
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
const routes = ['egitim', 'news', 'influencer', 'mentoring', 'eduplans', 'basvuru'];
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
      return route.fulfill({ json: { ok: true, admin: true, tier: 'admin', status: 'active', user: { id: 'p2-probe' }, features: {} } });
    }
    return route.fulfill({ json: { ok: true, data: null, items: [], lessons: [], courses: [] } });
  });
  await page.goto(origin + '/?page=home', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => typeof showPage === 'function' && typeof hideLanding === 'function', null, { timeout: 30000 });
  await page.evaluate(() => {
    hideLanding();
    AUTH.user = { id: 'p2-owner', email: 'owner@example.test' }; siteIsOwner = () => true;
    if (typeof SITE !== 'undefined') { SITE.admin = true; SITE.tier = 'admin'; SITE.loaded = true; }
    // Mentoring is gated by a mentor allowlist; the anonymous probe stubs that check.
    if (typeof window.mtAllowed === 'function') window.mtAllowed = () => true;
    if (typeof applyTierUi === 'function') applyTierUi();
  });
  return { context, page, errors };
}

for (const [label, width, height] of [['1440', 1440, 900], ['768', 768, 1024], ['390', 390, 844]]) {
  const { context, page, errors } = await open(width, height);
  for (const route of routes) {
    await page.evaluate(id => showPage(id), route);
    await page.waitForTimeout(80);
    const m = await page.evaluate(id => {
      const body = getComputedStyle(document.body);
      const section = document.getElementById('page-' + id);
      const shown = el => {
        if (!el) return false;
        const cs = getComputedStyle(el);
        const r = el.getBoundingClientRect();
        return cs.display !== 'none' && cs.visibility !== 'hidden' && !!(r.width || r.height);
      };
      const surface = [...(section?.querySelectorAll('.panel, .eg-brand, .edu-hero, .inf-card, .inf-plan, .bas-hero, .eduplans-hero') || [])].find(shown);
      const surfaceCs = surface ? getComputedStyle(surface) : null;
      const previewExit = document.getElementById('mag-preview-exit');
      const kicker = section?.querySelector('.edu-kicker');
      const price = section?.querySelector('.inf-plan-price');
      const cum = section?.querySelector('.cum-pnl-val');
      return {
        routeVisible: shown(section),
        bg: body.getPropertyValue('--bg').trim(),
        pc: body.getPropertyValue('--pc').trim(),
        glowA: body.getPropertyValue('--glow-a').trim(),
        font: body.fontFamily,
        surfaceImage: surfaceCs?.backgroundImage ?? null,
        surfaceBorder: surfaceCs?.borderTopColor ?? null,
        overflow: document.documentElement.scrollWidth - innerWidth,
        navHeight: document.querySelector('.navbar').getBoundingClientRect().height,
        previewExitImage: previewExit ? getComputedStyle(previewExit).backgroundImage : null,
        previewExitColor: previewExit ? getComputedStyle(previewExit).backgroundColor : null,
        kickerColor: kicker ? getComputedStyle(kicker).color : null,
        priceFont: price ? getComputedStyle(price).fontFamily : null,
        cumFont: cum ? getComputedStyle(cum).fontFamily : null,
        text: (section?.textContent || '').replace(/\s+/g, ' '),
        curriculumCount: section?.querySelectorAll('.edu-curriculum-grid article').length || 0,
      };
    }, route);

    assert.equal(m.routeVisible, true, `${label}/${route}: page container is hidden`);
    assert.equal(m.bg, '#101318', `${label}/${route}: background token is ${m.bg}`);
    assert.equal(m.pc, '#B89A64', `${label}/${route}: accent token is ${m.pc}`);
    assert.ok(m.glowA === 'transparent' || m.glowA === 'rgba(0, 0, 0, 0)', `${label}/${route}: decorative glow is ${m.glowA}`);
    assert.match(m.font, /Inter/, `${label}/${route}: body font is ${m.font}`);
    assert.equal(m.surfaceImage, 'none', `${label}/${route}: surface still has a gradient`);
    assert.equal(m.surfaceBorder, LINE, `${label}/${route}: surface border is ${m.surfaceBorder}`);
    assert.ok(m.overflow <= 1, `${label}/${route}: horizontal overflow ${m.overflow}px`);
    assert.ok(m.navHeight <= (width >= 768 ? 110 : 60), `${label}/${route}: nav height ${m.navHeight}px`);

    if (route === 'news') {
      assert.equal(m.previewExitImage, 'none', `${label}/news: preview-exit still has a gradient`);
      assert.equal(m.previewExitColor, GOLD, `${label}/news: preview-exit colour is ${m.previewExitColor}`);
    }
    if (route === 'egitim') {
      assert.equal(m.kickerColor, GOLD, `${label}/egitim: kicker colour is ${m.kickerColor}`);
    }
    if (route === 'influencer') {
      assert.match(m.priceFont || '', /IBM Plex Mono/, `${label}/influencer: price font is ${m.priceFont}`);
    }
    if (route === 'eduplans') {
      for (const price of ['$100', '$350']) {
        assert.ok(m.text.includes(price), `${label}/eduplans: protected price ${price} is missing`);
      }
      assert.match(m.text, /Öğren\. Uygula\. Birlikte geliştir\./, `${label}/eduplans: education headline missing`);
      assert.match(m.text, /Partner bağlantılarından komisyon kazanabiliriz\./, `${label}/eduplans: disclosure removed`);
      assert.equal(m.curriculumCount, 7, `${label}/eduplans: programme contents missing`);
    }
  }
  assert.deepEqual(errors, [], `${label}: page errors ${errors}`);
  console.log(`PASS ${label} phase 2 education/content/community surfaces`);
  await context.close();
}

await browser.close();
