// Synthetic identities and API fixtures only. No login, payment or real submission.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
const origin = process.argv.find(v => v.startsWith('--url='))?.slice(6) || 'http://127.0.0.1:4199';
const { chromium } = await import(pathToFileURL('C:/Users/Pc/AppData/Local/Temp/opencode/alfa-chart-browser-tests/node_modules/playwright/index.mjs'));
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, serviceWorkers: 'block' });
const errors = [];
page.on('pageerror', error => errors.push(error.message));
await page.route('**/api/**', route => {
  const url = new URL(route.request().url());
  if (url.searchParams.get('kind') === 'channel') return route.fulfill({ json: { ok: true, data: { order: ['fixture'], traders: {
    fixture: { id: 'fixture', name: 'Fixture Academy', secMeta: [{ id: 'teknik', title: 'Teknik Analiz', access: 'free' }],
      sections: { teknik: [{ id: 'topic', title: 'Market yapısı', videos: [{ id: 'lesson', title: 'Ücretsiz temel ders',
        access: 'free', locked: false, body: 'Sentetik ücretsiz içerik', type: 'note' }] }] } },
  } } } });
  return route.fulfill({ json: { ok: true, admin: false, tier: 'free', data: null, applications: [], rows: [],
    records: [], entries: [], episode: null, summary: { count: 0, netR: 0, series: [] } } });
});
fs.mkdirSync('.qa-reports/education-simple', { recursive: true });
try {
  await page.goto(origin + '/?page=eduplans');
  await page.locator('.edu-simple .eduplan').first().waitFor();
  for (const width of [390, 768, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    for (const role of ['owner', 'admin', 'free', 'ref', 'guest']) {
      await page.evaluate(role => {
        AUTH.user = role === 'guest' ? null : { id: 'fixture-' + role, email: role + '@example.test' };
        SITE.admin = ['owner', 'admin'].includes(role); SITE.tier = role === 'ref' ? 'ref' : 'free'; SITE.loaded = true;
        siteIsAdmin = () => !!SITE.admin; siteIsOwner = () => AUTH.user?.id === 'fixture-owner';
        hideLanding(); showLanding = () => {}; applyTierUi(); showPage('eduplans', true);
      }, role);
      const state = await page.evaluate(() => ({
        ek: document.getElementById('tab-ek').style.display !== 'none',
        mobileEk: document.querySelector('[data-mnav="ek"]').style.display !== 'none',
        influencer: !!document.getElementById('tab-influencer'),
        canInfluencer: siteCanOpen('influencer'),
        portfolio: document.getElementById('tab-portfoy').tagName,
      }));
      assert.equal(state.ek, role !== 'guest', `${width}/${role}: Ek follows Charts access`);
      assert.equal(state.mobileEk, role !== 'guest');
      assert.equal(state.influencer, false, 'influencer left the main nav for every role; it lives in the Ek hub');
      assert.equal(state.canInfluencer, role === 'owner');
      assert.equal(state.portfolio, 'A');
      assert.equal(await page.locator('#tab-portfoy').innerText(), 'Alfa Portföy');
      assert.equal(await page.locator('#navdrop-portfoy').count(), 0);
      assert.deepEqual(await page.locator('.eduplan-price').allTextContents(), ['$100']);
      assert.equal(await page.locator('.eduplan').count(), 1);
      assert.equal(await page.locator('.edu-free-card').count(), 4);
      assert.equal(await page.locator('#education-alumni blockquote').count(), 3);
      assert.equal(await page.locator('.edu-acc-item').count(), 7);
      assert.equal(await page.locator('#education-partners').count(), 0, 'the partner strip lives in the shared footer');
      assert.equal(await page.locator('[data-free-course]').count(), 4);
      assert.equal(await page.locator('article[data-plan="coaching"]').count(), 0);
      const mentorshipText = await page.locator('article[data-plan="mentorship"]').innerText();
      assert.match(mentorshipText, /NELER DAHİL\?/);
      assert.match(mentorshipText, /Haftada 1 canlı/);
      assert.match(mentorshipText, /30 video/);
      assert.match(mentorshipText, /İşlem kontrolü/);
      assert.match(mentorshipText, /İşlem grubuna katılım/);
      assert.match(mentorshipText, /25K\+/);
      assert.ok(mentorshipText.indexOf('Breakout') < mentorshipText.indexOf('$100'), 'Breakout headline precedes the fee');
      assert.equal(await page.locator('.edu-compare').count(), 0);
      assert.doesNotMatch(await page.locator('#eduplans-root').innerText(), /746\.58|50 USDT|99 USDT|250 USDT|toplam 4/);
      for (const theme of ['light', 'dark']) {
        await page.evaluate(theme => document.documentElement.setAttribute('data-theme', theme), theme);
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `${width}/${role}/${theme}: overflow`);
      }
      const images = await page.locator('.edu-partner-grid img').evaluateAll(nodes => nodes.map(node => node.getBoundingClientRect().height));
      assert.equal(images.length, 0, 'the partner strip lives in the shared footer');
    }
    await page.screenshot({ path: `.qa-reports/education-simple/education-${width}.png`, fullPage: true });
  }
  await page.evaluate(() => {
    AUTH.user = { id: 'fixture-owner', email: 'owner@example.test' }; SITE.admin = true;
    applyTierUi(); showPage('influencer', true);
    AUTH.user = { id: 'fixture-admin', email: 'admin@example.test' };
    applyTierUi();
  });
  assert.notEqual(await page.evaluate(() => document.body.dataset.page), 'influencer', 'switching away from the owner closes the private page');
  await page.evaluate(() => {
    AUTH.user = { id: 'fixture-free', email: 'free@example.test' }; SITE.admin = false; SITE.tier = 'free'; applyTierUi(); showPage('eduplans', true);
  });
  await page.locator('[data-plan="mentorship"] .eduplan-cta').click();
  await page.locator('.eduplans-route-selector [data-edu-route="cash"]').click();
  await page.locator('.edu-checkout-payment').waitFor();
  assert.match(await page.locator('.edu-checkout-payment').innerText(), /100 USDT/);
  await page.locator('.edu-checkout-close').click();
  await page.locator('[data-plan="mentorship"] .eduplan-cta').click();
  await page.locator('.eduplans-route-selector [data-edu-route="propr"]').click();
  await page.locator('.edu-checkout-payment').waitFor();
   assert.match(await page.locator('.edu-checkout-scroll').innerText(), /25K/s);
  assert.match(await page.locator('.edu-checkout-payment').innerText(), /25K/);
  await page.locator('.edu-checkout-close').click();
  await page.locator('[data-free-course="teknik"]').first().click();
  await page.waitForFunction(() => document.body.dataset.page === 'egitim' && document.querySelector('#edu-grid [data-course="free"]'));
  assert.match(await page.locator('#edu-grid').innerText(), /Alfa Edu/);
  assert.match(await page.locator('#edu-grid').innerText(), /Teknik Analiz/);
  await page.evaluate(() => showPage('home', true));
  assert.match(await page.locator('#home-education-entry').innerText(), /Eğitim sayfası \(önerilen\)/);
  assert.match(await page.locator('#home-education-entry').innerText(), /Ücretsiz eğitimle başla|Ücretsiz videolar doğrudan/i);
  assert.equal(await page.locator('#home-education-entry a.btn.primary').getAttribute('href'), '?page=egitim');
  assert.match(await page.locator('#home-trading-conditions').innerText(), /400\.000 USD.*10K.*Breakout.*Propr/s);
  assert.equal(await page.locator('.site-partners-footer [data-partner="propr"]').first().getAttribute('href'), 'https://app.propr.xyz/r/TRADERAHMET');
  await page.screenshot({ path: '.qa-reports/education-simple/home.png', fullPage: true });
  await page.evaluate(() => document.getElementById('tab-portfoy').click());
  await page.waitForFunction(() => document.body.dataset.page === 'portfoy');
  assert.equal(await page.locator('#ap2-panel-mine').isVisible(), false);
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ passed: true, singleOffer: true, freeCourses: true, ownerInfluencer: true, memberCharts: true, directPortfolio: true, compactPartners: true, homeConditions: true }));
} finally { await browser.close(); }
