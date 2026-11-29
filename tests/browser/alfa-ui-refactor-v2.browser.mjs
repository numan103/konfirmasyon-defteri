// Revision 2 regression: common navigation, brand, layout and accessibility.
// Anonymous local harness: no credentials, no real account or order data.
import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const arg = key => process.argv.find(s => s.startsWith(`--${key}=`))?.split('=').slice(1).join('=');
const origin = arg('url');
assert.ok(origin && /^https?:\/\//.test(origin), '--url=http(s)://<origin> is required');
const { chromium } = await import(pathToFileURL(path.resolve(arg('playwright') || 'node_modules/playwright/index.mjs')));
const browser = await chromium.launch({
  executablePath: arg('chrome') || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  headless: true,
});

const VIEWPORTS = [
  ['390', 390, 844],
  ['768', 768, 1024],
  ['1024', 1024, 768],
  ['1440', 1440, 900],
];

function rgb(value) {
  const m = String(value).match(/(\d+(?:\.\d+)?)/g);
  return m ? m.slice(0, 3).map(Number) : [0, 0, 0];
}
function luminance(value) {
  const [r, g, b] = rgb(value).map(n => {
    const c = n / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a, b) {
  const x = luminance(a), y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
const EMOJI = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;

for (const [label, width, height] of VIEWPORTS) {
  const context = await browser.newContext({
    viewport: { width, height },
    isMobile: width === 390,
    hasTouch: width === 390,
    deviceScaleFactor: width === 390 ? 3 : 1,
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/api/**', route => {
    const url = new URL(route.request().url());
    if (url.pathname.startsWith('/api/access')) {
      return route.fulfill({ json: { ok: true, admin: true, tier: 'admin', status: 'active', user: { id: 'ui-v2-probe' } } });
    }
    return route.fulfill({ json: { ok: true, data: null, items: [] } });
  });
  await page.goto(origin + '/?page=home', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => typeof showPage === 'function' && typeof hideLanding === 'function', null, { timeout: 30000 });
  await page.evaluate(() => {
    if (typeof SITE !== 'undefined') { SITE.admin = true; SITE.tier = 'admin'; }
    hideLanding();
    showPage('home');
  });
  await page.waitForTimeout(350);

  const m = await page.evaluate(() => {
    const cs = el => el ? getComputedStyle(el) : null;
    const nav = document.querySelector('.navbar');
    const brand = document.querySelector('.navbar .nav-brand span');
    const topLinks = [...document.querySelectorAll('.nav-links > .nav-link, .nav-links > .nav-drop > .drop-btn')];
    const support = document.querySelector('#chat-btn');
    const logo = document.querySelector('.nav-brand .logo-mark');
    const adminLinks = [...document.querySelectorAll('#tab-edustudio, #tab-erisim, #tab-analitik')];
    const navText = [...document.querySelectorAll('.nav-links .nav-link, .mnav-link, .mnav-group, .drop-btn')]
      .map(el => el.textContent.trim()).join(' ');
    return {
      scrollW: document.documentElement.scrollWidth,
      clientW: document.documentElement.clientWidth,
      navH: nav?.getBoundingClientRect().height,
      navWrap: cs(nav)?.flexWrap,
      topLinkWhitespace: topLinks.map(el => cs(el).whiteSpace),
      brandClientW: brand?.clientWidth,
      brandScrollW: brand?.scrollWidth,
      brandTextOverflow: cs(brand)?.textOverflow,
      accountInTopNav: !!(nav?.querySelector('#lang-btn-app, #nav-login-app, #user-badge')),
      accountInDrawer: !!document.querySelector('.nav-mobile #lang-btn-app, .nav-mobile #nav-login-app, .nav-mobile #user-badge'),
      navText,
      supportText: support?.textContent.trim(),
      supportSvg: !!support?.querySelector('svg'),
      supportBgImage: cs(support)?.backgroundImage,
      logoW: logo?.getBoundingClientRect().width,
      logoH: logo?.getBoundingClientRect().height,
      logoRadius: cs(logo)?.borderTopLeftRadius,
      logoBgImage: cs(logo)?.backgroundImage,
      adminGrouped: adminLinks.every(el => !!el.closest('#nav-admin-menu, .nav-admin-menu')),
      navColor: cs(nav)?.backgroundColor,
      linkColor: topLinks.length ? cs(topLinks.find(el => el.textContent.trim()))?.color : null,
    };
  });

  assert.ok(m.scrollW <= m.clientW + 1, `${label}: horizontal overflow ${m.scrollW} > ${m.clientW}`);
  if (width >= 768) {
    assert.ok(m.navH <= 110, `${label}: navbar height ${m.navH} exceeds 110px`);
    assert.ok(m.topLinkWhitespace.every(v => v.includes('nowrap')), `${label}: top nav links wrap: ${m.topLinkWhitespace}`);
  } else {
    assert.equal(m.brandScrollW, m.brandClientW, `${label}: brand name is truncated (${m.brandScrollW}/${m.brandClientW})`);
    assert.ok(!m.brandTextOverflow.includes('ellipsis'), `${label}: brand uses ellipsis`);
    assert.equal(m.accountInTopNav, false, `${label}: account/language controls still crowd the top nav`);
    assert.equal(m.accountInDrawer, true, `${label}: account/language controls missing from mobile drawer`);
  }
  assert.ok(!EMOJI.test(m.navText), `${label}: decorative emoji remain in nav labels: ${m.navText}`);
  assert.equal(m.supportSvg, true, `${label}: support FAB has no Lucide icon`);
  assert.ok(!EMOJI.test(m.supportText), `${label}: support FAB still uses emoji`);
  assert.ok(!m.supportBgImage.includes('gradient'), `${label}: support FAB still uses a gradient`);
  assert.ok(!m.logoBgImage.includes('gradient'), `${label}: logo still uses a purple gradient`);
  assert.equal(Math.round(m.logoW), width <= 680 ? 30 : 36, `${label}: logo width changed`);
  assert.equal(Math.round(m.logoH), width <= 680 ? 30 : 36, `${label}: logo height changed`);
  assert.equal(m.logoRadius, width <= 680 ? '8px' : '10px', `${label}: logo geometry changed`);
  assert.equal(m.adminGrouped, true, `${label}: admin tools are not grouped`);
  const linkContrast = contrast(m.linkColor, m.navColor);
  assert.ok(linkContrast >= 4.5, `${label}: nav link contrast ${linkContrast.toFixed(2)} is below 4.5`);

  const states = {};
  for (const id of ['home', 'defter', 'eduplans', 'portfoy', 'edustudio']) {
    await page.evaluate(p => showPage(p), id);
    await page.waitForTimeout(150);
    states[id] = await page.evaluate(() => {
      const visible = el => !!(el.offsetWidth || el.offsetHeight || el.getBoundingClientRect().width);
      const active = [...document.querySelectorAll('.nav-link.on, .mnav-link.on')].filter(visible);
      const current = [...document.querySelectorAll('[aria-current="page"]')].filter(visible);
      const brand = document.querySelector('.nav-brand span');
      return {
        page: document.body.dataset.page,
        active: active.map(el => el.id || el.getAttribute('data-mnav') || el.textContent.trim()),
        current: current.map(el => el.id || el.getAttribute('data-mnav') || el.textContent.trim()),
        pc: getComputedStyle(document.body).getPropertyValue('--pc').trim(),
        brandBg: brand ? getComputedStyle(brand).backgroundImage : '',
      };
    });
    assert.equal(states[id].page, id, `${label}: showPage(${id}) landed on ${states[id].page}`);
    assert.ok(states[id].active.length <= 2, `${label}/${id}: ${states[id].active.length} active nav items: ${states[id].active}`);
    assert.equal(states[id].current.length, 1, `${label}/${id}: expected one aria-current, got ${states[id].current}`);
    if (id === 'defter') {
      assert.equal(states[id].pc, '#B89A64', `${label}: defter --pc became ${states[id].pc}`);
      assert.ok(!states[id].brandBg.includes('52, 211, 153'), `${label}: brand turned green on defter`);
    }
  }

  assert.deepEqual(errors, [], `${label}: page errors ${errors}`);
  console.log(`PASS ${label} nav/brand/layout`);
  await context.close();
}
await browser.close();
