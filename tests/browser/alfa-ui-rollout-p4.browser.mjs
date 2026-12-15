// Phase 4 regression: admin and access-gate surfaces use the approved identity.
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
const routes = ['edustudio', 'designer', 'chat-admin', 'analitik', 'erisim'];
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
      return route.fulfill({ json: { ok: true, admin: true, tier: 'admin', status: 'active', user: { id: 'p4-probe' }, features: {} } });
    }
    return route.fulfill({ json: { ok: true, data: null, items: [] } });
  });
  await page.goto(origin + '/?page=home', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => typeof showPage === 'function' && typeof hideLanding === 'function', null, { timeout: 30000 });
  await page.evaluate(() => {
    hideLanding();
    if (typeof SITE !== 'undefined') { SITE.admin = true; SITE.tier = 'admin'; SITE.loaded = true; }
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
      const surface = [...(section?.querySelectorAll('.panel, .eg-brand, .ds-body-panel, .ds-detail, .ana-note, .acc-steps') || [])].find(shown);
      const surfaceCs = surface ? getComputedStyle(surface) : null;
      const solid = section?.querySelector('.btn.solid');
      const kicker = section?.querySelector('.edu-kicker');
      return {
        routeVisible: shown(section),
        bg: body.getPropertyValue('--bg').trim(),
        pc: body.getPropertyValue('--pc').trim(),
        glowA: body.getPropertyValue('--glow-a').trim(),
        font: body.fontFamily,
        bodyImage: body.backgroundImage,
        surfaceImage: surfaceCs?.backgroundImage ?? null,
        surfaceBorder: surfaceCs?.borderTopColor ?? null,
        solidColor: solid ? getComputedStyle(solid).backgroundColor : null,
        kickerColor: kicker ? getComputedStyle(kicker).color : null,
        overflow: document.documentElement.scrollWidth - innerWidth,
        navHeight: document.querySelector('.navbar').getBoundingClientRect().height,
        text: (section?.textContent || '').replace(/\s+/g, ' '),
      };
    }, route);

    assert.equal(m.routeVisible, true, `${label}/${route}: page container is hidden`);
    assert.equal(m.bg, '#101318', `${label}/${route}: background token is ${m.bg}`);
    assert.equal(m.pc, '#B89A64', `${label}/${route}: accent token is ${m.pc}`);
    assert.ok(m.glowA === 'transparent' || m.glowA === 'rgba(0, 0, 0, 0)', `${label}/${route}: decorative glow is ${m.glowA}`);
    assert.match(m.font, /Inter/, `${label}/${route}: body font is ${m.font}`);
    assert.equal(m.bodyImage, 'none', `${label}/${route}: body still has a decorative gradient`);
    if (m.surfaceImage !== null) {
      assert.equal(m.surfaceImage, 'none', `${label}/${route}: surface still has a gradient`);
      assert.equal(m.surfaceBorder, LINE, `${label}/${route}: surface border is ${m.surfaceBorder}`);
    }
    assert.ok(m.overflow <= 1, `${label}/${route}: horizontal overflow ${m.overflow}px`);
    assert.ok(m.navHeight <= (width >= 768 ? 110 : 60), `${label}/${route}: nav height ${m.navHeight}px`);

    if (route === 'edustudio') {
      assert.equal(m.kickerColor, GOLD, `${label}/edustudio: kicker colour is ${m.kickerColor}`);
      assert.equal(m.solidColor, GOLD, `${label}/edustudio: primary action colour is ${m.solidColor}`);
      assert.match(m.text, /Yazdıkların hesabına özel cihaz taslağı olarak korunur/, `${label}/edustudio: trust copy changed`);
    }
    if (route === 'analitik') {
      assert.match(m.text, /ham IP adresi saklanmaz/, `${label}/analitik: privacy copy changed`);
    }
    if (route === 'erisim') {
      assert.match(m.text, /Site bölümleri ücretsiz kayıtla açılır\./, `${label}/erisim: member access copy changed`);
      assert.doesNotMatch(m.text, /Referansla Erişim|Referansla açılır/, `${label}/erisim: referral gate copy stays removed`);
    }
  }
  assert.deepEqual(errors, [], `${label}: page errors ${errors}`);
  console.log(`PASS ${label} phase 4 admin surfaces`);
  await context.close();
}

await browser.close();
