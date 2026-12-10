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
  if (url.searchParams.get('kind') === 'channel') {
    if (route.request().method() === 'POST') return route.fulfill({ json: { ok: true, trader: body.trader } });
    return route.fulfill({ json: { ok: true, data: {
      order: ['fixture'], traders: { fixture: { id: 'fixture', name: 'Fixture Academy', canEdit: true,
        secMeta: [{ id: 'teknik', title: 'Teknik Analiz', access: 'free' }, { id: 'psiko', title: 'Psikoloji', access: 'free' }],
        sections: { teknik: [{ id: 'fixture-topic', title: 'Trend ve risk planı',
          videos: [{ id: 'fixture-lesson', type: 'note', title: 'İşlem öncesi hazırlık', body: 'Sentetik eğitim notu', access: 'free', locked: false }] }],
          psiko: [{ id: 'psiko-topic', title: 'Disiplin', videos: [] }] } },
      },
    } } });
  }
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
    assert.equal(await page.locator('.edu-author-sidebar').count(), 0, 'sol sabit kenar çubuğu kaldırılmalı');
    assert.equal(await page.locator('.edu-student-inspector').isVisible(), true, `öğrenci görünümü paneli ${width}px'te görünür`);
    assert.equal(await page.locator('#edu-student-full').isVisible(), true);
    await page.locator('#edu-author-tree').waitFor();
    const geometry = await page.evaluate(() => {
      const shell = document.querySelector('.edu-studio-shell').getBoundingClientRect();
      const host = document.getElementById('page-edustudio').getBoundingClientRect();
      return { center: shell.left + shell.width / 2, hostCenter: host.left + host.width / 2, width: shell.width };
    });
    assert.ok(Math.abs(geometry.center - geometry.hostCenter) <= 2, `stüdyo ${width}px'te ortalanır`);
    assert.ok(geometry.width <= 921, `stüdyo okunabilir genişlikte kalır (${width}px)`);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    await page.screenshot({ path: `.qa-reports/content-workspace/studio-${width}.png` });
  }
  await page.locator('.edu-studio-section').first().waitFor();
  assert.equal(await page.locator('.edu-studio-section').count(), 2, 'her bölüm ağaçta görünür');
  assert.equal(await page.locator('.edu-studio-add-section button').innerText(), '+ Yeni bölüm', 'bölüm ekleme ağacın içinde');
  assert.match(await page.locator('.edu-studio-section-head .edu-author-actions').first().innerText(), /\+ Yeni konu/, 'konu ekleme bölüm başlığında');
  assert.doesNotMatch(await page.locator('.edu-studio-section-head').first().innerText(), /[↑↓]/, 'bölüm sıralama düğmeleri kaldırılmalı');
  assert.match(await page.locator('#edu-student-stage').innerText(), /İşlem öncesi hazırlık/, 'öğrenci görünümü panel içinde');
  await page.locator('.edu-studio-lesson-title').first().click();
  await page.locator('#ch-form').waitFor({ state: 'visible' });
  assert.match(await page.locator('.edu-student-preview').innerText(), /Sentetik eğitim notu/, 'seçili ders öğrenci gözüyle önizlenir');
  await page.locator('.edu-studio-lesson .edu-studio-move').first().selectOption('psiko::psiko-topic');
  await page.waitForFunction(() => document.querySelectorAll('.edu-studio-section')[1]?.textContent.includes('İşlem öncesi hazırlık'));
  assert.deepEqual(await page.evaluate(() => ({
    from: channelsData.traders.fixture.sections.teknik[0].videos.length,
    to: channelsData.traders.fixture.sections.psiko[0].videos.map(v => v.id),
  })), { from: 0, to: ['fixture-lesson'] }, 'ders başka konuya taşınır');
  assert.match(await page.locator('#edu-student-stage').innerText(), /Psikoloji/, 'öğrenci görünümü taşınan konuyu izler');
  await page.locator('.edu-studio-section .edu-studio-topic-head .edu-studio-move').first().selectOption('psiko');
  await page.waitForFunction(() => document.querySelector('.edu-studio-section .edu-studio-topics')?.textContent.includes('Bu bölümde henüz konu yok'));
  assert.deepEqual(await page.evaluate(() => ({
    from: channelsData.traders.fixture.sections.teknik.length,
    to: channelsData.traders.fixture.sections.psiko.map(t => t.id),
  })), { from: 0, to: ['psiko-topic', 'fixture-topic'] }, 'konu başka bölüme taşınır');
  assert.equal(await page.locator('.edu-studio-section .edu-studio-topic').count(), 2, 'taşınan konu hedef bölümde görünür');
  await page.evaluate(() => showPage('portfoy', true));
  assert.equal(await page.locator('#tab-portfoy-mine').count(), 0, 'ayrı üst menü girişi yok');
  assert.equal(await page.locator('#mnav-portfoy-mine').count(), 0, 'ayrı mobil menü girişi yok');
  assert.equal(await page.locator('#ap2-tab-mine').isVisible(), true, 'Portföyüm sekmesi görünür');
  await page.locator('#ap2-tab-mine').click();
  assert.equal(await page.locator('#ap2-panel-mine').isVisible(), true, 'Portföyüm paneli açılır');
  assert.equal(await page.locator('#ap2-panel-alpha').isVisible(), false);
  assert.equal(await page.locator('#ap2-tab-mine').getAttribute('aria-selected'), 'true');
  assert.match(await page.locator('#mp-title').innerText(), /Portföyüm/);
  await page.locator('#ap2-tab-alpha').click();
  assert.equal(await page.locator('#ap2-panel-alpha').isVisible(), true, 'Alfa Portföy sekmesine dönülür');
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
  console.log(JSON.stringify({ passed: true, studioFilters: true, personalPortfolioTab: true, proprSubmission: true, syntheticOnly: true }));
} finally { await browser.close(); }
