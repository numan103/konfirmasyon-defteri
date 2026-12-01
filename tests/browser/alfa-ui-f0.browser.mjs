// F0 regression: final fixes on top of the approved Rev2 pilot.
// Anonymous local harness; portfolio data is a synthetic read-only fixture.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const arg = key => process.argv.find(s => s.startsWith(`--${key}=`))?.split('=').slice(1).join('=');
const origin = arg('url');
assert.ok(origin && /^https?:\/\//.test(origin), '--url=http(s)://<origin> is required');
const { chromium } = await import(pathToFileURL(path.resolve(arg('playwright') || 'node_modules/playwright/index.mjs')).href);
const saved = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'tests/browser/fixtures/portfolio-recovered.snapshot.json'), 'utf8'));
const fixture = saved.data || saved;
const LONG_TITLE = 'Piyasa açılışı: BTC, XAU ve altın emtia fiyatlarında bugünün kritik seviyeleri ve risk yönetimi notları';
const browser = await chromium.launch({
  executablePath: arg('chrome') || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  headless: true,
});

async function open(width, height, admin = true) {
  const context = await browser.newContext({ viewport: { width, height }, isMobile: width === 390, hasTouch: width === 390 });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', err => errors.push(err.message));
  await page.addInitScript(() => {
    for (const key of ['alfa-morning-checkin-v1', 'alfa-morning-checkin-seen-v1', 'alfa-morning-checkin-config-v1']) {
      try { localStorage.removeItem(key); } catch {}
    }
    try { localStorage.setItem('alfa-lang', 'tr'); } catch {}
  });
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin === origin) return route.continue();
    if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') return route.continue();
    return route.abort();
  });
  await page.route('**/api/**', route => {
    const url = new URL(route.request().url());
    if (url.pathname.startsWith('/api/access')) {
      return route.fulfill({ json: { ok: true, admin, tier: admin ? 'admin' : 'free', status: 'active', user: admin ? { id: 'f0-probe' } : null, features: {} } });
    }
    if (url.pathname === '/api/edu-shared' && url.searchParams.get('kind') === 'portfolio') {
      return route.fulfill({ json: { ok: true, data: fixture, ideas: fixture.ideas || [], history: fixture.history || [] } });
    }
    if (url.pathname === '/api/edu-shared' && url.searchParams.get('kind') === 'podcast') {
      return route.fulfill({ json: { episode: { id: 'f0-title', title: LONG_TITLE, description: 'Özet', audioUrl: 'https://example.com/a.mp3', cadence: 'daily', publishedAt: new Date().toISOString(), durationSeconds: 600 } } });
    }
    return route.fulfill({ json: { ok: true, data: null, items: [] } });
  });
  await page.goto(origin + '/?page=home', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => typeof showPage === 'function' && typeof hideLanding === 'function', null, { timeout: 30000 });
  await page.evaluate(isAdmin => {
    hideLanding();
    if (typeof SITE !== 'undefined') { SITE.admin = isAdmin; SITE.tier = isAdmin ? 'admin' : 'free'; SITE.loaded = true; }
    if (typeof applyTierUi === 'function') applyTierUi();
    showPage('home');
  }, admin);
  await page.waitForTimeout(200);
  return { context, page, errors };
}

// 1. Günaydın kanka paneli masaüstü/tablette içeriğin üstüne binmesin.
for (const [label, width, height] of [['768', 768, 1024], ['1024', 1024, 768], ['1440', 1440, 900]]) {
  const { context, page, errors } = await open(width, height);
  await page.evaluate(() => window.AlfaMorningCheckin?.reset());
  await page.waitForTimeout(150);
  const m = await page.evaluate(() => {
    const nav = document.querySelector('.navbar').getBoundingClientRect();
    const card = document.querySelector('#morning-checkin .mc-card');
    const cardRect = card.getBoundingClientRect();
    const focus = document.querySelector('#home-focus').getBoundingClientRect();
    return {
      position: getComputedStyle(card).position,
      navBottom: nav.bottom,
      cardTop: cardRect.top,
      cardBottom: cardRect.bottom,
      focusTop: focus.top,
    };
  });
  assert.notEqual(m.position, 'fixed', `${label}: check-in is still a floating overlay`);
  assert.ok(m.cardTop >= m.navBottom - 1, `${label}: check-in overlaps the nav (${m.cardTop} < ${m.navBottom})`);
  assert.ok(m.cardBottom <= m.focusTop + 1, `${label}: check-in covers the workspace (${m.cardBottom} > ${m.focusTop})`);
  assert.deepEqual(errors, [], `${label}: page errors ${errors}`);
  console.log(`PASS ${label} check-in stays in flow`);
  await context.close();
}

// 2. Mobil portföy KPI alanı okunabilir; 3. yükleme hatası fixture kaynaklı değil.
{
  const { context, page, errors } = await open(390, 844);
  await page.evaluate(() => showPage('portfoy'));
  await page.waitForFunction(() => document.querySelectorAll('#page-portfoy .ap2-card').length >= 3, null, { timeout: 10000 });
  await page.waitForTimeout(150);
  const m = await page.evaluate(() => {
    const row = document.querySelector('#page-portfoy .ap2-sum-row');
    const vals = [...document.querySelectorAll('#page-portfoy .ap2-sum-sm-val')];
    return {
      columns: getComputedStyle(row).gridTemplateColumns.split(/\s+/).filter(Boolean).length,
      fonts: vals.map(el => parseFloat(getComputedStyle(el).fontSize)),
      clipped: vals.filter(el => el.scrollWidth > el.clientWidth + 1).length,
      status: document.querySelector('#page-portfoy .ap2-hd-sub')?.textContent || '',
      cards: document.querySelectorAll('#page-portfoy .ap2-card').length,
    };
  });
  assert.equal(m.columns, 2, `390: portfolio KPI grid collapsed to ${m.columns} column(s)`);
  assert.ok(m.fonts.every(v => v >= 16), `390: KPI font too small: ${m.fonts}`);
  assert.equal(m.clipped, 0, `390: ${m.clipped} KPI values are clipped`);
  assert.ok(!/yüklenemedi|bulunamadı|hata/i.test(m.status), `390: stale loading error with visible data: ${m.status}`);
  assert.ok(m.cards >= 3, `390: synthetic portfolio did not render (${m.cards})`);
  assert.deepEqual(errors, [], `390: page errors ${errors}`);
  console.log('PASS 390 portfolio KPI readability and fixture status');
  await context.close();
}

// 4. Ana Menü dikey boşlukları; 6. mobil edu afişi.
{
  const { context, page, errors } = await open(390, 844);
  await page.click('#nav-mobile-btn');
  await page.waitForTimeout(150);
  const menu = await page.evaluate(() => {
    const group = document.querySelector('.mnav-group');
    const body = document.querySelector('.nav-mobile-body');
    const cs = getComputedStyle(group);
    return { top: parseFloat(cs.paddingTop), bottom: parseFloat(cs.paddingBottom), bodyBottom: parseFloat(getComputedStyle(body).paddingBottom) };
  });
  assert.ok(menu.top <= 12, `390: menu group top padding ${menu.top}px is too loose`);
  assert.ok(menu.bottom <= 6, `390: menu group bottom padding ${menu.bottom}px is too loose`);
  assert.ok(menu.bodyBottom <= 20, `390: menu body bottom padding ${menu.bodyBottom}px is too loose`);
  await page.evaluate(() => showPage('eduplans'));
  await page.waitForTimeout(100);
  const poster = await page.evaluate(() => {
    const img = document.querySelector('.eduplans-art img');
    const r = img.getBoundingClientRect();
    return { w: r.width, h: r.height, max: parseFloat(getComputedStyle(img).maxHeight), overflow: img.scrollWidth > img.clientWidth + 1 };
  });
  assert.ok(poster.max >= 150 && poster.max <= 220, `390: edu poster max-height ${poster.max}px is unbalanced`);
  assert.ok(poster.h >= 140 && poster.h <= 220, `390: edu poster rendered ${poster.h}px tall`);
  assert.ok(poster.w >= 110 && !poster.overflow, `390: edu poster width ${poster.w}px is not balanced`);
  assert.deepEqual(errors, [], `390: page errors ${errors}`);
  console.log('PASS 390 menu density and edu poster');
  await context.close();
}

// 5. Tablet navigasyonundaki tüm bağlantılar erişilebilir (yönetici ve ziyaretçi görünümü).
async function probeNav(page) {
  return page.evaluate(() => {
    const row = document.querySelector('.nav-links');
    const broken = [];
    let total = 0;
    const check = el => {
      if (el?.id === 'tab-portfoy-mine') return; // Deliberately retired; asserted hidden separately.
      if (!el || !el.isConnected || el.hidden || el.style.display === 'none' || el.closest('[hidden]')) return;
      total++;
      el.scrollIntoView({ block: 'nearest', inline: 'center' });
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden' || r.width <= 0 || r.height <= 0
        || r.left < -1 || r.right > innerWidth + 1 || r.top < -1 || r.bottom > innerHeight + 1) {
        broken.push({
          id: el.id || el.textContent.trim(),
          display: cs.display,
          rect: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)],
          rowScroll: row.scrollLeft,
        });
      }
    };
    // Dropdown links are only reachable while their menu is open; open each one before probing.
    row.querySelectorAll('.nav-drop').forEach(drop => {
      if (drop.hidden) return;
      check(drop.querySelector('.drop-btn'));
      drop.classList.add('open');
      drop.querySelector('.drop-btn')?.scrollIntoView({ block: 'nearest', inline: 'center' });
      drop.querySelectorAll('.drop-menu .nav-link').forEach(check);
      drop.classList.remove('open');
    });
    [...row.children].filter(el => !el.classList.contains('nav-drop')).forEach(el => check(el.querySelector('.nav-link') || el));
    const eduplans = document.getElementById('tab-eduplans');
    return {
      total,
      broken,
      adminVisible: !document.getElementById('nav-admin-menu')?.hidden,
      eduplansVisible: !!eduplans && eduplans.style.display !== 'none',
      siteAdmin: SITE?.admin,
      isAdminFn: typeof siteIsAdmin === 'function' ? siteIsAdmin() : null,
      adminLinks: ['tab-edustudio', 'tab-erisim', 'tab-analitik'].map(id => document.getElementById(id)?.style.display),
      scrollable: row.scrollWidth >= row.clientWidth,
      retired: [...row.querySelectorAll('a')].filter(el =>
        ['butce', 'defter', 'calc', 'review', 'pano', 'zaman', 'strateji'].includes(new URL(el.href).searchParams.get('page'))).length,
    };
  });
}
// Ek is owner-only and Portföyüm is retired: neither is a generic-admin navigation target.
for (const [view, isAdmin, minLinks] of [['admin', true, 10], ['guest', false, 6]]) {
  const { context, page, errors } = await open(768, 1024, isAdmin);
  const nav = await probeNav(page);
  assert.equal(await page.locator('#tab-portfoy-mine').evaluate(el => getComputedStyle(el).display), 'none', 'retired personal portfolio stays hidden');
  assert.ok(nav.total >= minLinks, `768/${view}: too few nav links found (${nav.total})`);
  assert.equal(nav.retired, 0, 'secondary modules no longer inflate the primary navigation');
  assert.deepEqual(nav.broken, [], `768/${view}: unreachable nav links ${JSON.stringify(nav.broken)}`);
  // Access enrollment remains available from the banner, not an admin-labelled menu.
  assert.equal(nav.adminVisible, isAdmin, `768/${view}: admin menu visibility is wrong ${JSON.stringify(nav)}`);
  assert.deepEqual(nav.adminLinks, isAdmin ? ['', '', ''] : ['none', 'none', 'none'], `768/${view}: admin dropdown access rules changed`);
  // Admins see İçerik Stüdyosu instead of the public packages link; visitors must see it.
  assert.equal(nav.eduplansVisible, !isAdmin, `768/${view}: edu packages link visibility is wrong`);
  assert.deepEqual(errors, [], `768/${view}: page errors ${errors}`);
  console.log(`PASS 768 tablet nav link reachability (${view})`);
  await context.close();
}

await browser.close();
