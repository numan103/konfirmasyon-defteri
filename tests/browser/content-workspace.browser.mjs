// All identities, purchases and API responses are local synthetic fixtures.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
const origin = process.argv.find(arg => arg.startsWith('--url='))?.slice(6) || 'http://127.0.0.1:4199';
const { chromium } = await import(pathToFileURL('C:/Users/Pc/AppData/Local/Temp/opencode/alfa-chart-browser-tests/node_modules/playwright/index.mjs'));
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, serviceWorkers: 'block' });
const errors = [], submissions = [];
page.on('pageerror', error => errors.push(error.message));
await page.route('**/api/**', async route => {
  const url = new URL(route.request().url());
  let body = {}; try { body = route.request().postDataJSON() || {}; } catch {}
  if (body.op === 'submitPurchase') {
    submissions.push(body);
    return route.fulfill({ json: { ok: true, status: 'pending_review', reference: 'FIXTURE-ONLY' } });
  }
  if (url.searchParams.get('kind') === 'channel') return route.fulfill({ json: { ok: true, data: {
    order: ['fixture'], traders: { fixture: { id: 'fixture', name: 'Fixture Academy', canEdit: true,
      secMeta: [{ id: 'teknik', title: 'Teknik Analiz', access: 'free' }],
      sections: { teknik: [{ id: 'fixture-topic', title: 'Trend ve risk planı',
        videos: [{ id: 'fixture-lesson', type: 'note', title: 'İşlem öncesi hazırlık', body: 'Sentetik eğitim notu', access: 'free', locked: false }] }] } },
    },
  } } });
  return route.fulfill({ json: { ok: true, admin: false, tier: 'free', data: null,
    applications: [], entries: [], records: [], rows: [],
    summary: { count: 0, netR: 0, wins: 0, losses: 0, flat: 0, series: [] } } });
});
fs.mkdirSync('.qa-reports/content-workspace', { recursive: true });
try {
  await page.goto(origin + '/?page=eduplans');
  await page.locator('#education-free').waitFor();
  await page.evaluate(() => {
    AUTH.user = { id: 'fixture-owner', email: 'owner@example.test' };
    SITE.admin = true; SITE.tier = 'admin'; SITE.loaded = true;
    siteIsAdmin = () => !!SITE.admin;
    siteIsOwner = () => AUTH.user?.id === 'fixture-owner';
    hideLanding(); showLanding = () => {}; applyTierUi(); showPage('edustudio', true);
  });
  for (const width of [390, 768, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    assert.equal(await page.locator('[data-author-mode]').count(), 0, 'günlük/kurs mod sekmeleri kaldırılmalı');
    assert.equal(await page.locator('#edu-telegram-inbox').count(), 0, 'Telegram kutusu kaldırılmalı');
    assert.equal(await page.locator('#edu-course-manager').isVisible(), true, 'kurs yöneticisi her zaman görünür');
    await page.locator('#edu-author-tree').waitFor();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    await page.screenshot({ path: `.qa-reports/content-workspace/studio-${width}.png` });
  }
  await page.evaluate(() => showPage('portfoy', true));
  for (const id of ['tab-portfoy-mine', 'mnav-portfoy-mine', 'ap2-tab-mine', 'ap2-panel-mine']) {
    assert.equal(await page.locator('#' + id).isVisible(), false, id);
  }
  await page.evaluate(() => window.AlfaMyPortfolio.activate('mine'));
  assert.equal(await page.locator('#ap2-panel-mine').isVisible(), false);
  await page.evaluate(() => { SITE.admin = false; SITE.tier = 'free'; applyTierUi(); showPage('eduplans', true); });
  await page.locator('.eduplan[data-plan="mentorship"] .eduplan-cta').click();
  await page.locator('.eduplans-route-selector [data-edu-route="propr"]').click();
  await page.locator('.edu-checkout-form').waitFor();
  assert.equal(await page.locator('.edu-checkout-payment a').getAttribute('href'), 'https://app.propr.xyz/r/TRADERAHMET');
  assert.match(await page.locator('.edu-checkout-payment').innerText(), /traderahmet/);
  await page.locator('[name="accountDescription"]').fill('25K Propr');
  await page.locator('[name="breakoutEmail"]').fill('fixture@example.test');
  await page.locator('[name="accountId"]').fill('PROP-123');
  await page.locator('[name="orderId"]').fill('ORDER-123');
  for (const name of ['firstPurchaseClaim', 'consent', 'acknowledgePending']) await page.locator(`[name="${name}"]`).check();
  await page.locator('.edu-checkout-form [type="submit"]').click();
  await page.waitForFunction(() => document.querySelector('.edu-checkout-status')?.textContent.includes('FIXTURE-ONLY'));
  assert.equal(submissions.length, 1);
  assert.equal(submissions[0].route, 'propr');
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ passed: true, studioFilters: true, portfolioRetired: true, proprSubmission: true, syntheticOnly: true }));
} finally { await browser.close(); }
