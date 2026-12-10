// Ücretsiz Eğitim grouping + single Mentorship offer + studio organizing.
// All identities and API responses are local synthetic fixtures; nothing is
// written to a server.
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
const origin = process.argv.find(arg => arg.startsWith('--url='))?.slice(6) || 'http://127.0.0.1:4199';
const pw = process.argv.find(arg => arg.startsWith('--playwright='))?.slice(13);
const { chromium } = await import(pathToFileURL(pw || 'C:/Users/Pc/AppData/Local/Temp/opencode/alfa-chart-browser-tests/node_modules/playwright/index.mjs'));
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, serviceWorkers: 'block' });
const errors = [], saves = [];
page.on('pageerror', error => errors.push(error.message));
const lesson = (id, title, extra = {}) => ({ id, title, access: 'free', ...extra });
const channelData = () => ({ order: ['fixture'], traders: { fixture: { id: 'fixture', name: 'Fixture Academy', canEdit: true,
  secMeta: [
    { id: 'teknik', title: 'Teknik Analiz' }, { id: 'temel', title: 'Temel Analiz' },
    { id: 'psikoloji', title: 'Trade Psikolojisi' }, { id: 'islem', title: 'İşlem & Backtest' },
    { id: 'onchain', title: 'Onchain Analizi' },
  ],
  sections: {
    teknik: [{ id: 't-tek', title: 'Market Yapısı', videos: [lesson('v1', 'Likidite dersi', { url: 'https://www.youtube.com/watch?v=fixture1' }), lesson('v2', 'Özel not dersi', { type: 'note' })] }],
    temel: [{ id: 't-temel', title: 'Makro Veriler', videos: [lesson('v3', 'Enflasyon verisi')] }],
    psikoloji: [{ id: 't-psik', title: 'Disiplin', videos: [lesson('v6', 'Odak dersi')] }],
    islem: [{ id: 't-islem', title: 'Backtest', videos: [lesson('v4', 'Backtest dersi')] }],
    onchain: [{ id: 't-onc', title: 'Zincir Verisi', videos: [lesson('v5', 'Akışlar')] }],
  },
} } });
await page.route('**/api/**', async route => {
  const url = new URL(route.request().url());
  let body = {}; try { body = route.request().postDataJSON() || {}; } catch {}
  if (url.searchParams.get('kind') === 'channel') {
    if (route.request().method() === 'POST') { saves.push(body.trader || body); return route.fulfill({ json: { ok: true, trader: body.trader } }); }
    return route.fulfill({ json: { ok: true, data: channelData() } });
  }
  return route.fulfill({ json: { ok: true, admin: false, tier: 'free', data: null, applications: [], entries: [], records: [], rows: [], prices: {}, items: [], positions: [], versions: [] } });
});
try {
  // --- Public offers: one Mentorship card, Breakout headline first. ---
  await page.goto(origin + '/?page=eduplans');
  await page.locator('.eduplan[data-plan="mentorship"]').waitFor();
  assert.equal(await page.locator('.eduplan').count(), 1, 'tek paket kartı');
  assert.equal(await page.locator('.eduplan[data-plan="coaching"]').count(), 0, 'Personal Coaching vitrinde yok');
  const cardText = await page.locator('.eduplan[data-plan="mentorship"]').innerText();
  assert.ok(cardText.indexOf('Breakout') < cardText.indexOf('$100'), 'Breakout ücretten önce öne çıkar');
  assert.match(cardText, /30 video/);
  assert.match(cardText, /Haftada 1 canlı/);
  assert.match(cardText, /İşlem kontrolü/);
  assert.doesNotMatch(cardText, /Personal Coaching|Birebir ders/);
  await page.locator('.eduplan[data-plan="mentorship"] .eduplan-cta').click();
  const firstRoute = await page.locator('.eduplans-route-selector [data-edu-route]').first().getAttribute('data-edu-route');
  assert.equal(firstRoute, 'breakout', 'katılımda ilk seçenek Breakout');
  await page.locator('.eduplans-route-selector [data-edu-route="cash"]').waitFor();

  // --- Student catalogue: Ücretsiz Eğitim group collects the four sections. ---
  await page.evaluate(() => {
    AUTH.user = { id: 'fixture-member', email: 'member@example.test' };
    SITE.admin = false; SITE.tier = 'free'; SITE.loaded = true;
    hideLanding(); showPage('egitim', true);
  });
  await page.locator('#edu-grid [data-course="teknik"]').waitFor();
  const sequence = await page.evaluate(() => [...document.querySelectorAll('#edu-grid .edu-group-head, #edu-grid [data-course]')].map(node => node.classList.contains('edu-group-head') ? 'HEAD:' + node.textContent.trim() : 'CARD:' + node.dataset.course));
  assert.deepEqual(sequence, ['HEAD:Ücretsiz Eğitim', 'CARD:teknik', 'CARD:temel', 'CARD:psikoloji', 'CARD:onchain', 'HEAD:Diğer bölümler', 'CARD:islem'], 'ücretsiz grup önce, İşlem & Backtest ayrı');
  await page.locator('#edu-chips .edu-chip', { hasText: 'Ücretsiz Eğitim' }).click();
  await page.waitForFunction(() => !!document.querySelector('#edu-grid [data-course="teknik"]') && !document.querySelector('#edu-grid [data-course="islem"]'));
  assert.equal(await page.locator('#edu-grid [data-course="islem"]').count(), 0, 'grup çipi İşlem bölümünü gizler');

  // --- Studio: group heading, collapse, search, drag & drop. ---
  await page.evaluate(() => {
    AUTH.user = { id: 'fixture-owner', email: 'owner@example.test' };
    SITE.admin = true; SITE.tier = 'admin'; SITE.loaded = true;
    siteIsAdmin = () => !!SITE.admin;
    hideLanding(); showLanding = () => {}; applyTierUi(); showPage('edustudio', true);
  });
  await page.locator('.edu-studio-section[data-sec="teknik"]').waitFor();
  assert.equal(await page.locator('.edu-studio-group-label').first().textContent(), 'Ücretsiz Eğitim', 'stüdyo ağacında grup başlığı');
  assert.equal(await page.locator('.edu-studio-section[data-sec="teknik"] .edu-studio-lesson[data-vid="v1"]').isVisible(), true, 'seçili bölüm açık başlar');
  assert.equal(await page.locator('.edu-studio-section[data-sec="islem"] .edu-studio-lesson[data-vid="v4"]').isVisible(), false, 'seçili olmayan bölüm kapalı başlar');
  await page.locator('.edu-studio-section[data-sec="islem"] .edu-studio-toggle').click();
  assert.equal(await page.locator('.edu-studio-section[data-sec="islem"] .edu-studio-lesson[data-vid="v4"]').isVisible(), true, 'bölüm açılabilir');

  await page.locator('#edu-author-search').fill('özel');
  await page.waitForFunction(() => document.querySelector('#edu-author-tree mark'));
  assert.match(await page.locator('#edu-author-tree mark').first().innerText(), /Özel/);
  assert.match(await page.locator('#edu-author-search-count').innerText(), /eşleş/);
  assert.equal(await page.locator('#edu-author-search-clear').isVisible(), true, 'temizle düğmesi görünür');
  await page.locator('#edu-author-search-clear').click();
  assert.equal(await page.locator('#edu-author-search').inputValue(), '');
  assert.equal(await page.locator('#edu-author-tree mark').count(), 0, 'temizleyince işaretleme gider');

  await page.locator('.edu-studio-section[data-sec="temel"] .edu-studio-toggle').click();
  const savesBefore = saves.length;
  await page.dragAndDrop('.edu-studio-lesson[data-vid="v2"] .edu-studio-grip', '.edu-studio-lesson[data-vid="v3"]');
  await page.waitForFunction(() => channelsData?.traders?.fixture?.sections?.temel?.[0]?.videos?.some(v => v.id === 'v2'), null, { timeout: 15000 });
  const moved = await page.evaluate(() => ({
    teknik: channelsData.traders.fixture.sections.teknik[0].videos.map(v => v.id),
    temel: channelsData.traders.fixture.sections.temel[0].videos.map(v => v.id).sort(),
  }));
  assert.deepEqual(moved.teknik, ['v1'], 'ders eski konusundan çıktı');
  assert.deepEqual(moved.temel, ['v2', 'v3'], 'ders sürüklenerek hedef konuya geldi');
  assert.ok(saves.length > savesBefore, 'taşıma kaydedildi');

  await page.locator('.edu-studio-section[data-sec="psikoloji"] .edu-studio-toggle').click();
  await page.dragAndDrop('.edu-studio-topic[data-topic="t-psik"] .edu-studio-grip', '.edu-studio-section[data-sec="onchain"] .edu-studio-section-head');
  await page.waitForFunction(() => channelsData?.traders?.fixture?.sections?.onchain?.some(t => t.id === 't-psik'), null, { timeout: 15000 });
  assert.equal(await page.evaluate(() => channelsData.traders.fixture.sections.onchain.map(t => t.id).includes('t-psik')), true, 'konu sürüklenerek bölüme taşındı');

  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ passed: true, singleMentorship: true, breakoutHeadline: true, freeGroupStudent: true, studioCollapse: true, studioSearch: true, studioDragDrop: true, syntheticOnly: true }));
} finally { await browser.close(); }
