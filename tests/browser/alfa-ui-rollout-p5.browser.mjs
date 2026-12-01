// Phase 5 regression: the landing shell and standalone HTML pages use the
// approved identity. Anonymous local harness; no account, write or production call.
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
const GOLD = 'rgb(184, 154, 100)';
const LINE = 'rgb(48, 54, 64)';
const standalonePages = [
  ['index-local.html', 'Alfa Traders'],
  ['kullanim.html', 'Kullanım'],
  ['kvkk.html', 'KVKK'],
  ['gizlilik.html', 'Gizlilik'],
  ['portfoy-kurtarma.html', 'Portföy kurtarma'],
];

async function newPage(width, height, colorScheme = 'dark') {
  const context = await browser.newContext({ viewport: { width, height }, isMobile: width === 390, hasTouch: width === 390, colorScheme });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', err => errors.push(err.message));
  await page.addInitScript(() => { try { localStorage.setItem('alfa-lang', 'tr'); } catch {} });
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin === origin || url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') return route.continue();
    if (url.hostname === 'cdn.jsdelivr.net') return route.fulfill({ contentType: 'application/javascript', body: '' });
    return route.abort();
  });
  await page.route('**/api/**', route => route.fulfill({ json: { ok: true, data: null, items: [] } }));
  return { context, page, errors };
}

async function purpleHits(page, scope = 'body') {
  return page.evaluate(selector => {
    const host = document.querySelector(selector) || document.body;
    const hits = [];
    const isPurple = (r, g, b) => b > 190 && b - r > 55 && b - g > 55 && g < 220;
    const check = (el, key) => {
      const value = getComputedStyle(el)[key] || '';
      const m = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(value);
      if (m && isPurple(Number(m[1]), Number(m[2]), Number(m[3]))) {
        hits.push((typeof el.className === 'string' ? el.className : el.tagName) + ':' + key);
      }
    };
    let checked = 0;
    for (const el of [host, ...host.querySelectorAll('*')]) {
      if (checked++ > 1600) break;
      const cs = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      if (cs.display === 'none' || cs.visibility === 'hidden' || !(r.width || r.height)) continue;
      check(el, 'color');
      check(el, 'backgroundColor');
      check(el, 'borderTopColor');
      check(el, 'backgroundImage');
    }
    return hits.slice(0, 12);
  }, scope);
}

function assertShell(m, label, context) {
  assert.equal(m.bg, '#101318', `${label}/${context}: background token is ${m.bg}`);
  assert.equal(m.accent, '#B89A64', `${label}/${context}: gold token is ${m.accent}`);
  assert.match(m.font, /Inter/, `${label}/${context}: body font is ${m.font}`);
  assert.equal(m.bodyImage, 'none', `${label}/${context}: body still has a decorative gradient`);
  assert.ok(m.overflow <= 1, `${label}/${context}: horizontal overflow ${m.overflow}px`);
}

for (const [label, width, height] of [['1440', 1440, 900], ['1024', 1024, 768], ['768', 768, 1024], ['390', 390, 844]]) {
  const { context, page, errors } = await newPage(width, height);
  await page.goto(origin + '/?page=home', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => typeof showLanding === 'function', null, { timeout: 30000 });
  await page.evaluate(() => showLanding());
  await page.waitForTimeout(120);
  const landing = await page.evaluate(() => {
    const body = getComputedStyle(document.body);
    const badge = document.querySelector('#landing .lp-badge');
    const board = document.querySelector('#landing .lp-signal-board');
    const activeTab = document.querySelector('#landing .lp-signal-tabs button[aria-selected="true"]');
    const heroBand = document.querySelector('#landing .lp-hero-band');
    return {
      landingVisible: document.getElementById('landing').classList.contains('open'),
      bg: body.getPropertyValue('--bg').trim(),
      accent: body.getPropertyValue('--bg').trim() === '#101318' ? getComputedStyle(document.getElementById('landing')).getPropertyValue('--lp-accent').trim() : '',
      font: body.fontFamily,
      bodyImage: body.backgroundImage,
      badgeColor: badge ? getComputedStyle(badge).color : null,
      boardImage: board ? getComputedStyle(board).backgroundImage : null,
      tabColor: activeTab ? getComputedStyle(activeTab).backgroundColor : null,
      heroImage: heroBand ? getComputedStyle(heroBand).backgroundImage : null,
      overflow: document.documentElement.scrollWidth - innerWidth,
      text: (document.getElementById('landing').textContent || '').replace(/\s+/g, ' '),
    };
  });
  assert.equal(landing.landingVisible, true, `${label}/landing: overlay did not open`);
  assertShell(landing, label, 'landing');
  assert.match(landing.accent, /^#B89A64$/i, `${label}/landing: accent is ${landing.accent}`);
  assert.equal(landing.badgeColor, GOLD, `${label}/landing: badge colour is ${landing.badgeColor}`);
  assert.equal(landing.boardImage, 'none', `${label}/landing: signal board still has a gradient`);
  assert.equal(landing.heroImage, 'none', `${label}/landing: hero band still has a gradient`);
  if (landing.tabColor) assert.equal(landing.tabColor, GOLD, `${label}/landing: active tab colour is ${landing.tabColor}`);
  assert.match(landing.text, /Ürün akışını anlatan temsili çizimlerdir; canlı veri veya işlem sonucu göstermez/, `${label}/landing: illustrative-content disclosure changed`);
  const landingPurple = await purpleHits(page, '#landing');
  assert.deepEqual(landingPurple, [], `${label}/landing: legacy purple remains ${landingPurple}`);
  assert.deepEqual(errors, [], `${label}/landing: page errors ${errors}`);

  for (const [file, copy] of standalonePages) {
    const s = await newPage(width, height);
    // The rollout stylesheet overrides the inline legacy tokens, so wait for it
    // to apply instead of sampling computed colours during a slow stylesheet fetch.
    await s.page.goto(origin + '/' + file, { waitUntil: 'load' });
    await s.page.waitForTimeout(70);
    const m = await s.page.evaluate(() => {
      const body = getComputedStyle(document.body);
      const card = document.querySelector('.card, article');
      const link = document.querySelector('a');
      const heading = document.querySelector('h2, h1');
      return {
        scope: document.body.classList.contains('alfa-standalone') ? 'alfa-standalone' : document.body.dataset.page || null,
        bg: body.getPropertyValue('--bg').trim(),
        accent: body.getPropertyValue('--acc').trim(),
        font: body.fontFamily,
        bodyImage: body.backgroundImage,
        cardBg: card ? getComputedStyle(card).backgroundColor : null,
        cardBorder: card ? getComputedStyle(card).borderTopColor : null,
        linkColor: link ? getComputedStyle(link).color : null,
        headingColor: heading ? getComputedStyle(heading).color : null,
        overflow: document.documentElement.scrollWidth - innerWidth,
        text: (document.body.textContent || '').replace(/\s+/g, ' '),
      };
    });
    assert.equal(m.scope, 'alfa-standalone', `${label}/${file}: body scope is ${m.scope}`);
    assertShell(m, label, file);
    if (m.cardBg) assert.equal(m.cardBg, 'rgb(25, 30, 38)', `${label}/${file}: card background is ${m.cardBg}`);
    if (m.cardBorder) assert.equal(m.cardBorder, LINE, `${label}/${file}: card border is ${m.cardBorder}`);
    if (m.linkColor) assert.equal(m.linkColor, GOLD, `${label}/${file}: link colour is ${m.linkColor}`);
    if (m.headingColor) {
      const allowed = file === 'index-local.html'
        ? ['rgb(237, 234, 227)', 'rgb(255, 255, 255)']
        : ['rgb(237, 234, 227)'];
      assert.ok(allowed.includes(m.headingColor), `${label}/${file}: heading colour is ${m.headingColor}`);
    }
    assert.match(m.text, new RegExp(copy), `${label}/${file}: expected copy is missing`);
    if (file === 'index-local.html') {
      const standalonePurple = await purpleHits(s.page, 'body');
      assert.deepEqual(standalonePurple, [], `${label}/${file}: legacy purple remains ${standalonePurple}`);
    }
    assert.deepEqual(s.errors, [], `${label}/${file}: page errors ${s.errors}`);
    await s.context.close();
  }
  console.log(`PASS ${label} phase 5 landing + standalone surfaces`);
  await context.close();
}

{
  const { context, page, errors } = await newPage(1440, 900);
  await page.goto(origin + '/?page=home', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => typeof showPage === 'function' && typeof hideLanding === 'function', null, { timeout: 30000 });
  await page.evaluate(() => { hideLanding(); showPage('home'); });
  await page.waitForTimeout(120);
  const shellPurple = await purpleHits(page, 'body');
  assert.deepEqual(shellPurple, [], `home shell: legacy purple remains ${shellPurple}`);
  const tickerImage = await page.evaluate(() => {
    const ticker = document.querySelector('.home-ticker');
    return ticker ? getComputedStyle(ticker).backgroundImage : 'none';
  });
  assert.equal(tickerImage, 'none', `home shell: ticker background is ${tickerImage}`);
  assert.deepEqual(errors, [], `home shell: page errors ${errors}`);
  console.log('PASS home shell has no legacy purple');
  await context.close();
}

{
  const { context, page, errors } = await newPage(1440, 900);
  await page.goto(origin + '/?page=home', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => typeof showPage === 'function' && typeof showLanding === 'function', null, { timeout: 30000 });
  await page.evaluate(() => { showPage('erisim'); showLanding(); });
  await page.waitForTimeout(120);
  const crossPagePurple = await purpleHits(page, '#landing');
  assert.deepEqual(crossPagePurple, [], `landing opened from erisim: legacy purple remains ${crossPagePurple}`);
  assert.deepEqual(errors, [], `landing opened from erisim: page errors ${errors}`);
  console.log('PASS landing from another page has no legacy purple');
  await context.close();
}

{
  const { context, page, errors } = await newPage(1440, 900, 'light');
  await page.goto(origin + '/?page=home', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => typeof showPage === 'function' && typeof hideLanding === 'function', null, { timeout: 30000 });
  await page.evaluate(() => {
    document.documentElement.dataset.theme = 'light';
    hideLanding();
    showPage('portfoy');
  });
  await page.waitForTimeout(80);
  const spaLight = await page.evaluate(() => {
    const body = getComputedStyle(document.body);
    const panelEl = document.querySelector('#page-portfoy .ap2-donut-panel, #page-portfoy .ap2-form-preview');
    const panel = panelEl ? getComputedStyle(panelEl) : null;
    return {
      bg: body.getPropertyValue('--bg').trim(),
      card: body.getPropertyValue('--card').trim(),
      border: body.getPropertyValue('--border').trim(),
      accent: body.getPropertyValue('--acc').trim(),
      color: body.color,
      bodyImage: body.backgroundImage,
      panelBg: panel.backgroundColor,
    };
  });
  assert.equal(spaLight.bg, '#f4f5fa', `light SPA: background token is ${spaLight.bg}`);
  assert.equal(spaLight.card, '#ffffff', `light SPA: card token is ${spaLight.card}`);
  assert.equal(spaLight.border, '#e6e8f0', `light SPA: border token is ${spaLight.border}`);
  assert.equal(spaLight.accent, '#B89A64', `light SPA: accent token is ${spaLight.accent}`);
  assert.equal(spaLight.color, 'rgb(26, 29, 41)', `light SPA: text colour is ${spaLight.color}`);
  assert.equal(spaLight.bodyImage, 'none', `light SPA: body has a decorative gradient`);
  if (spaLight.panelBg) assert.equal(spaLight.panelBg, 'rgb(255, 255, 255)', `light SPA: panel background is ${spaLight.panelBg}`);
  assert.deepEqual(errors, [], `light SPA: page errors ${errors}`);
  console.log('PASS light SPA rollout tokens');

  for (const [file] of standalonePages) {
    // Same stylesheet race as the dark pass: sample tokens only after the
    // rollout stylesheet has actually loaded.
    await page.goto(origin + '/' + file, { waitUntil: 'load' });
    await page.waitForTimeout(60);
    const m = await page.evaluate(() => {
      const body = getComputedStyle(document.body);
      const card = document.querySelector('.card, article');
      const heading = document.querySelector('h1, h2');
      return {
        bg: body.getPropertyValue('--bg').trim(),
        cardBg: card ? getComputedStyle(card).backgroundColor : null,
        headingColor: heading ? getComputedStyle(heading).color : null,
      };
    });
    assert.equal(m.bg, '#F5F3EE', `light/${file}: background token is ${m.bg}`);
    if (m.cardBg) assert.equal(m.cardBg, 'rgb(255, 255, 255)', `light/${file}: card background is ${m.cardBg}`);
    if (m.headingColor) {
      const allowed = file === 'index-local.html'
        ? ['rgb(25, 30, 38)', 'rgb(255, 255, 255)']
        : ['rgb(25, 30, 38)'];
      assert.ok(allowed.includes(m.headingColor), `light/${file}: heading colour is ${m.headingColor}`);
    }
  }
  assert.deepEqual(errors, [], `light: page errors ${errors}`);
  console.log('PASS light phase 5 standalone surfaces');
  await context.close();
}

await browser.close();
