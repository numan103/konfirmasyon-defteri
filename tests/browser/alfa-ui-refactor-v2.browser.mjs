// Revision 2 regression: common navigation, brand, layout and accessibility.
// Anonymous local harness: no credentials, no real account or order data.
// Portfolio checks use a synthetic, read-only client-side fixture.
import assert from 'node:assert/strict';
import fs from 'node:fs';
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
const LONG_TITLE = 'Piyasa açılışı: BTC, XAU ve altın emtia fiyatlarında bugünün kritik seviyeleri ve risk yönetimi notları';
const fixturePath = path.join(process.cwd(), 'tests', 'browser', 'fixtures', 'portfolio-recovered.snapshot.json');
const saved = JSON.parse(fs.readFileSync(fixturePath, 'utf8'));
const portfolioFixture = saved.data || saved;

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

async function openPilot(origin, width, height) {
  const context = await browser.newContext({
    viewport: { width, height },
    isMobile: width === 390,
    hasTouch: width === 390,
    deviceScaleFactor: width === 390 ? 3 : 1,
    serviceWorkers: 'block',
  });
  const page = await context.newPage();
  const errors = [], portfolioWrites = [];
  await page.addInitScript(() => {
    window.__v2Visible = el => {
      if (!el) return false;
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden' || cs.opacity === '0') return false;
      const r = el.getBoundingClientRect();
      return !!((r.width || r.height) && r.right > 0 && r.left < innerWidth && r.bottom > 0 && r.top < innerHeight);
    };
  });
  page.on('pageerror', error => errors.push(error.message));
  page.on('request', req => {
    if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method()) && req.url().includes('kind=portfolio')) {
      portfolioWrites.push(req.method() + ' ' + req.url());
    }
  });
  await page.route('**/api/**', route => {
    const url = new URL(route.request().url());
    if (url.pathname === '/api/edu-shared' && url.searchParams.get('kind') === 'podcast') {
      return route.fulfill({ json: { episode: {
        id: 'ui-v2-long-title', title: LONG_TITLE,
        description: 'Kısa özet', audioUrl: 'https://example.com/alfa-episode.mp3',
        cadence: 'daily', publishedAt: new Date().toISOString(), durationSeconds: 600,
      } } });
    }
    if (url.pathname.startsWith('/api/access')) {
      return route.fulfill({ json: { ok: true, admin: true, tier: 'admin', status: 'active', user: { id: 'ui-v2-probe' } } });
    }
    return route.fulfill({ json: { ok: true, data: null, items: [] } });
  });
  await page.goto(origin + '/?page=home', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => typeof showPage === 'function' && typeof hideLanding === 'function', null, { timeout: 30000 });
  await page.evaluate(() => {
    if (typeof SITE !== 'undefined') { SITE.admin = true; SITE.tier = 'admin'; }
    if (typeof applyTierUi === 'function') applyTierUi();
    hideLanding();
    showPage('home');
    try { window.AlfaPodcast?.refreshContext(); } catch (e) {}
  });
  // Podcast is an asynchronous module. Never swallow its readiness failure
  // and proceed to measure a partially mounted home tree.
  await page.waitForFunction(title => !!window.AlfaPodcast &&
    document.querySelector('.ap-title')?.textContent === title, LONG_TITLE, { timeout: 5000 });
  return { context, page, errors, portfolioWrites };
}

for (const [label, width, height] of VIEWPORTS) {
  const { context, page, errors, portfolioWrites } = await openPilot(origin, width, height);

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
      brandWhiteSpace: cs(brand)?.whiteSpace,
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
      logoGeometry: logo?.querySelector('svg')?.innerHTML || '',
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
    assert.ok(m.brandWhiteSpace.includes('nowrap'), `${label}: brand wraps to two lines`);
    assert.equal(m.accountInTopNav, false, `${label}: account/language controls still crowd the top nav`);
    assert.equal(m.accountInDrawer, true, `${label}: account/language controls missing from mobile drawer`);
  }
  assert.ok(!EMOJI.test(m.navText), `${label}: decorative emoji remain in nav labels: ${m.navText}`);
  assert.equal(m.supportSvg, true, `${label}: support FAB has no Lucide icon`);
  assert.ok(!EMOJI.test(m.supportText), `${label}: support FAB still uses emoji`);
  assert.ok(!m.supportBgImage.includes('gradient'), `${label}: support FAB still uses a gradient`);
  assert.ok(!m.logoBgImage.includes('gradient'), `${label}: logo still uses a purple gradient`);
  assert.ok(m.logoGeometry.includes('M8.5 26 16 6.5 23.5 26'), `${label}: logo geometry changed`);
  assert.equal(Math.round(m.logoW), width <= 680 ? 30 : 36, `${label}: logo width changed`);
  assert.equal(Math.round(m.logoH), width <= 680 ? 30 : 36, `${label}: logo height changed`);
  assert.equal(m.logoRadius, width <= 680 ? '8px' : '10px', `${label}: logo geometry changed`);
  assert.equal(m.adminGrouped, true, `${label}: admin tools are not grouped`);
  const linkContrast = contrast(m.linkColor, m.navColor);
  assert.ok(linkContrast >= 4.5, `${label}: nav link contrast ${linkContrast.toFixed(2)} is below 4.5`);

  for (const id of ['home', 'defter', 'eduplans', 'portfoy', 'edustudio']) {
    await page.evaluate(p => showPage(p), id);
    await page.waitForTimeout(150);
    const state = await page.evaluate(() => {
      const visible = window.__v2Visible;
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
    assert.equal(state.page, id, `${label}: showPage(${id}) landed on ${state.page}`);
    assert.ok(state.active.length <= 2, `${label}/${id}: ${state.active.length} active nav items: ${state.active}`);
    assert.equal(state.current.length, 1, `${label}/${id}: expected one aria-current, got ${state.current}`);
    if (id === 'defter') {
      assert.equal(state.pc, '#B89A64', `${label}: defter --pc became ${state.pc}`);
      assert.ok(!state.brandBg.includes('52, 211, 153'), `${label}: brand turned green on defter`);
    }
  }

  await page.evaluate(() => {
    showPage('home');
    window.AlfaPodcast.refreshContext();
  });
  // showPage changes the observed body state; let the real module finish
  // mounting in the home slot before taking an atomic, read-only snapshot.
  await page.waitForFunction(title => {
    const card = document.querySelector('#home-podcast-slot .ap-podcast');
    return card && !card.hidden && card.querySelector('.ap-title')?.textContent === title;
  }, LONG_TITLE, { timeout: 5000 });
  const home = await page.evaluate(() => {
    const visible = window.__v2Visible;
    const rect = sel => document.querySelector(sel)?.getBoundingClientRect();
    const nav = rect('.navbar'), focus = rect('#home-focus');
    const podcast = rect('.ap-podcast'), magazine = rect('#home-mag-reader');
    const checkin = document.querySelector('#morning-checkin');
    const card = document.querySelector('#morning-checkin .mc-card');
    const checkinVisible = visible(checkin) && visible(card);
    const cardRect = card?.getBoundingClientRect();
    const title = document.querySelector('.ap-title'), ts = title ? getComputedStyle(title) : null;
    return {
      badgeVisible: visible(document.querySelector('.home-status .hs-badge')),
      heroFont: parseFloat(getComputedStyle(document.querySelector('.home-hero h1')).fontSize),
      order: [focus?.top, podcast?.top, magazine?.top].filter(Number.isFinite),
      missing: ['#home-focus', '.ap-podcast', '#home-mag-reader'].filter(sel => !document.querySelector(sel)),
      podcastModuleReady: !!window.AlfaPodcast,
      checkinOverlapsNav: checkinVisible && cardRect && nav && cardRect.top < nav.bottom,
      checkinToggle: !!document.querySelector('#morning-checkin .mc-compact-toggle'),
      checkinCollapsed: checkin?.classList.contains('mc-collapsed'),
      titleText: title?.textContent || '',
      titleClipped: title ? title.scrollWidth > title.clientWidth + 1 : false,
      titleWhiteSpace: ts?.whiteSpace,
      titleOverflow: ts?.textOverflow,
    };
  });
  assert.equal(home.badgeVisible, true, `${label}: logged-in workspace badge is not visible`);
  assert.ok(home.heroFont <= 28, `${label}: repeated home logo/hero still oversized (${home.heroFont}px)`);
  assert.equal(home.order.length, 3, `${label}: home focus/podcast/content hierarchy is missing: ${JSON.stringify({ missing: home.missing, podcastModuleReady: home.podcastModuleReady, errors })}`);
  assert.deepEqual(home.order, [...home.order].sort((a, b) => a - b), `${label}: home focus/podcast/content are out of order`);
  assert.equal(home.checkinOverlapsNav, false, `${label}: morning check-in covers the nav`);
  assert.equal(home.checkinToggle, true, `${label}: mobile prep has no compact toggle`);
  assert.equal(home.titleText, LONG_TITLE, `${label}: podcast title is not shown in full`);
  assert.equal(home.titleClipped, false, `${label}: podcast title is clipped`);
  assert.ok(home.titleWhiteSpace.includes('normal'), `${label}: podcast title uses nowrap`);
  assert.ok(!home.titleOverflow.includes('ellipsis'), `${label}: podcast title uses ellipsis`);
  if (width <= 680) assert.equal(home.checkinCollapsed, true, `${label}: mobile check-in does not start compact`);

  const checklist = await page.evaluate(() => {
    showPage('defter');
    const shown = el => {
      if (!el) return false;
      const cs = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      return cs.display !== 'none' && cs.visibility !== 'hidden' && cs.opacity !== '0' && !!(r.width || r.height);
    };
    const donut = document.querySelector('#score-donut');
    const longBtn = document.querySelector('#btn-long'), shortBtn = document.querySelector('#btn-short');
    return {
      donutW: donut?.getBoundingClientRect().width,
      donutFont: parseFloat(getComputedStyle(document.querySelector('#donut-num')).fontSize),
      stats: [...document.querySelectorAll('.score-stats .sstat')].filter(shown).length,
      longH: longBtn?.getBoundingClientRect().height,
      shortH: shortBtn?.getBoundingClientRect().height,
      longShadow: getComputedStyle(longBtn).boxShadow,
      shortShadow: getComputedStyle(shortBtn).boxShadow,
      criteriaCount: document.querySelectorAll('#page-defter input[type="range"], #page-defter .crit-range').length,
      aiChecklist: !!document.querySelector('#ai-wrap'),
    };
  });
  assert.ok(checklist.donutW <= (width <= 680 ? 124 : 150), `${label}: score donut still oversized (${checklist.donutW})`);
  assert.ok(checklist.donutFont <= 34, `${label}: score number still oversized (${checklist.donutFont})`);
  assert.equal(checklist.stats, 3, `${label}: compact score summary lost thresholds`);
  assert.ok(checklist.criteriaCount > 0, `${label}: Check List criteria disappeared`);
  assert.equal(checklist.aiChecklist, true, `${label}: AI checklist disappeared`);
  if (width <= 680) {
    assert.ok(checklist.longH >= 36 && checklist.shortH >= 36, `${label}: mobile direction controls are too small`);
  }
  assert.ok(!/rgba?\((?:22, ?163, ?74|220, ?38, ?38)/.test(checklist.longShadow + checklist.shortShadow), `${label}: trading-direction glow is too strong`);

  const edu = await page.evaluate(() => {
    showPage('eduplans');
    const visible = window.__v2Visible;
    const grid = document.querySelector('.eduplans-grid');
    const intro = document.querySelector('#education-paid h2');
    const hero = document.querySelector('.eduplans-hero');
    const prices = [...document.querySelectorAll('.eduplan-price')].map(el => el.textContent.trim());
    const shown = el => {
      if (!el) return false;
      const cs = getComputedStyle(el);
      return cs.display !== 'none' && cs.visibility !== 'hidden' && cs.opacity !== '0';
    };
    const primary = [...document.querySelectorAll('.eduplan-buttons > button.btn.solid')].filter(shown);
    return {
      heading: document.querySelector('.eduplans h1')?.textContent.trim(),
      curriculumCount: document.querySelectorAll('.edu-curriculum-grid article').length,
      heroPad: parseFloat(getComputedStyle(hero).paddingTop),
      h1Font: parseFloat(getComputedStyle(document.querySelector('.eduplans h1')).fontSize),
      gridTop: grid?.getBoundingClientRect().top,
      introTop: intro?.getBoundingClientRect().top,
      prices,
      primaryCount: primary.length,
    };
  });
  assert.equal(edu.heading, 'Öğren. Uygula. Birlikte geliştir.', `${label}: Alfa Edu headline changed`);
  assert.equal(edu.curriculumCount, 7, `${label}: programme contents are missing`);
  assert.deepEqual(edu.prices, ['$100', '$350'], `${label}: approved offer prices changed`);
  assert.equal(edu.primaryCount, 2, `${label}: package primary CTAs disappeared`);
  if (width <= 680) {
    assert.ok(edu.heroPad <= 24, `${label}: mobile Edu hero is still tall (${edu.heroPad}px padding)`);
    assert.ok(edu.h1Font <= 30, `${label}: mobile Edu hero title is oversized (${edu.h1Font}px)`);
    assert.ok(edu.introTop < edu.gridTop, `${label}: the short comparison heading should precede prices in reading order`);
  }

  const partners = await page.evaluate(() => {
    const visible = window.__v2Visible;
    const shownLogo = el => {
      if (!el) return false;
      const cs = getComputedStyle(el);
      return cs.display !== 'none' && cs.visibility !== 'hidden' && cs.opacity !== '0';
    };
    const logos = [...document.querySelectorAll('.site-partners-footer .edu-partner-logo')].filter(shownLogo);
    const hrefs = [...document.querySelectorAll('.site-partners-footer .edu-partner-logo')].map(el => el.href || '');
    return {
      count: logos.length,
      firstW: logos[0]?.getBoundingClientRect().width,
      firstH: logos[0]?.getBoundingClientRect().height,
      breakout: hrefs.some(h => h.includes('breakoutprop.com')),
      okx: hrefs.some(h => h.includes('okx.com')),
      bybit: hrefs.some(h => h.includes('bybit.com')),
      affiliateCopy: /referans/i.test(document.querySelector('.site-partners-footer')?.textContent || ''),
    };
  });
  assert.ok(partners.count >= 3, `${label}: fewer than three partner logos are visible`);
  assert.ok(partners.firstW <= 132, `${label}: partner logos are not compact (${partners.firstW})`);
  assert.ok(partners.firstH <= 54, `${label}: partner logos are not compact (${partners.firstH})`);
  assert.equal(partners.breakout, true, `${label}: Breakout link is missing`);
  assert.equal(partners.okx, true, `${label}: OKX link is missing`);
  assert.equal(partners.bybit, true, `${label}: Bybit link is missing`);
  assert.equal(partners.affiliateCopy, true, `${label}: affiliate explanation is missing`);

  await page.evaluate(snapshot => {
    siteIsAdmin = () => true;
    ap2IsMember = () => true;
    ap2LoadPrices = () => {};
    ap2Data = snapshot;
    ap2Ideas = snapshot.ideas || [];
    ap2CloudReady = true;
    ap2LocalPreview = false;
    ap2ReadOnly = false;
    ap2ReadOnlyLoaded = true;
    showPage('portfoy');
  }, portfolioFixture);
  await page.waitForTimeout(250);
  const portfolio = await page.evaluate(() => {
    // Portfolio cards legitimately sit below the fold on a phone; assert rendered state, not viewport position.
    const shown = el => {
      if (!el) return false;
      const cs = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      return cs.display !== 'none' && cs.visibility !== 'hidden' && cs.opacity !== '0' && !!(r.width || r.height);
    };
    const probe = document.createElement('input');
    probe.placeholder = 'Ara';
    document.querySelector('#page-portfoy').append(probe);
    const placeholderColor = getComputedStyle(probe, '::placeholder').color;
    probe.remove();
    return {
      layout: shown(document.querySelector('#page-portfoy .ap2-layout')),
      cards: [...document.querySelectorAll('#page-portfoy .ap2-card')].filter(shown).length,
      summaries: [...document.querySelectorAll('#page-portfoy .ap2-sum-sm')].filter(shown).length,
      donut: shown(document.querySelector('#ap2-donut-panel')),
      chart: shown(document.querySelector('#ap2-chart-panel')),
      placeholderColor,
    };
  });
  assert.equal(portfolio.layout, true, `${label}: portfolio workspace is not visible`);
  assert.ok(portfolio.cards >= 3, `${label}: portfolio cards are not visible (${portfolio.cards})`);
  assert.ok(portfolio.summaries >= 3, `${label}: performance indicators are not visible (${portfolio.summaries})`);
  assert.equal(portfolio.donut, true, `${label}: allocation chart is not visible`);
  assert.equal(portfolio.chart, true, `${label}: performance chart is not visible`);
  assert.ok(!/rgb\((?:1[2-9]\d|2[0-4]\d),\s*(?:8\d|9\d|1\d\d),\s*(?:2[0-5]\d)\)/.test(portfolio.placeholderColor), `${label}: purple placeholder remains: ${portfolio.placeholderColor}`);
  assert.deepEqual(portfolioWrites, [], `${label}: synthetic portfolio rendering wrote to the server`);

  assert.deepEqual(errors, [], `${label}: page errors ${errors}`);
  console.log(`PASS ${label} nav/brand/layout/pages`);
  await context.close();
}

// Common nav effects must not break a non-pilot page; no new page design is applied there.
for (const [label, width, height] of [['390', 390, 844], ['1440', 1440, 900]]) {
  const { context, page, errors } = await openPilot(origin, width, height);
  await page.evaluate(() => showPage('butce'));
  await page.waitForTimeout(150);
  const other = await page.evaluate(() => {
    const visible = window.__v2Visible;
    const current = [...document.querySelectorAll('[aria-current="page"]')].filter(visible);
    const support = document.querySelector('#chat-btn');
    return {
      page: document.body.dataset.page,
      current: current.map(el => el.id || el.getAttribute('data-mnav') || el.textContent.trim()),
      supportSvg: !!support?.querySelector('svg'),
      scrollW: document.documentElement.scrollWidth,
      clientW: document.documentElement.clientWidth,
      navText: [...document.querySelectorAll('.nav-links .nav-link, .mnav-link, .mnav-group, .drop-btn')]
        .map(el => el.textContent.trim()).join(' '),
    };
  });
  assert.equal(other.page, 'butce', `${label}: non-pilot page did not open`);
  assert.equal(other.current.length, 1, `${label}: non-pilot page has ${other.current.length} current nav items`);
  assert.equal(other.supportSvg, true, `${label}: non-pilot page lost the solid support icon`);
  assert.ok(other.scrollW <= other.clientW + 1, `${label}: non-pilot page overflows horizontally`);
  assert.ok(!EMOJI.test(other.navText), `${label}: non-pilot nav still has emoji`);
  assert.deepEqual(errors, [], `${label}: non-pilot page errors ${errors}`);
  console.log(`PASS ${label} common nav on non-pilot page`);
  await context.close();
}
await browser.close();
