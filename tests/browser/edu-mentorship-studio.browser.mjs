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

  // --- Student catalogue: the four free sections are ONE Alfa Edu course. ---
  await page.evaluate(() => {
    AUTH.user = { id: 'fixture-member', email: 'member@example.test' };
    SITE.admin = false; SITE.tier = 'free'; SITE.loaded = true;
    hideLanding(); showPage('egitim', true);
  });
  await page.locator('#edu-grid [data-course="free"]').waitFor();
  const sequence = await page.evaluate(() => [...document.querySelectorAll('#edu-grid [data-course]')].map(node => 'CARD:' + node.dataset.course));
  assert.deepEqual(sequence, ['CARD:free', 'CARD:islem'], 'tek Alfa Edu kartı önde, İşlem & Backtest ayrı');
  assert.deepEqual((await page.locator('#edu-chips .edu-chip').allTextContents()).map(s => s.trim()), ['Tümü', 'Alfa Edu', 'İşlem & Backtest'], 'üstte ayrı teknik/temel/psikoloji/onchain çipleri yok');
  const alfaEduCard = await page.locator('#edu-grid [data-course="free"]').innerText();
  assert.match(alfaEduCard, /Alfa Edu/);
  assert.match(alfaEduCard, /Teknik Analiz/);
  assert.match(alfaEduCard, /Onchain Analizi/);
  await page.locator('#edu-chips .edu-chip', { hasText: 'Alfa Edu' }).click();
  await page.waitForFunction(() => !!document.querySelector('#edu-grid [data-course="free"]') && !document.querySelector('#edu-grid [data-course="islem"]'));
  assert.equal(await page.locator('#edu-grid [data-course="islem"]').count(), 0, 'Alfa Edu çipi İşlem bölümünü gizler');

  // Newcomer area: visual hero + guide + benefits + starter videos; magazine text moved below the catalogue.
  assert.equal(await page.locator('#edu-hero .edu-hero-img').count(), 1, 'hero görseli var');
  assert.match(await page.locator('#edu-hero .edu-hero-img').getAttribute('src'), /edu-technical/);
  assert.equal(await page.locator('#edu-start').isVisible(), true, 'yeni başlayan alanı görünür');
  const startText = await page.locator('#edu-start').innerText();
  assert.match(startText, /buradan başla/, 'yol haritası başlığı');
  assert.match(startText, /ne kazandırır/, 'faydalar/hedefler başlığı');
  assert.equal(await page.evaluate(() => document.getElementById('edu-magazine-reading')?.parentElement?.id), 'edu-catalog', 'dergi yazısı artık katalog üstünde değil');
  const starterCount = await page.locator('#edu-starter-grid .edu-starter-card').count();
  assert.ok(starterCount >= 3, 'başlangıç videosu kartları: ' + starterCount);
  assert.match(await page.locator('#edu-starter-grid').innerText(), /Likidite dersi/);
  await page.locator('#edu-starter-grid .edu-starter-card', { hasText: 'Likidite dersi' }).click();
  await page.waitForFunction(() => document.querySelector('#ch-view-name')?.textContent.includes('Alfa Edu'));
  assert.equal(await page.evaluate(() => chVid), 'v1', 'başlangıç kartı ilk dersi açar');
  assert.equal(await page.evaluate(() => chTopic), 't-tek');
  assert.equal(await page.locator('#edu-start').isVisible(), false, 'kursta yol haritası gizli');
  await page.evaluate(() => closeChannel());
  await page.locator('#edu-grid [data-course="free"]').waitFor();

  // Interest matcher: a need filters the free starter videos and persists.
  assert.equal(await page.locator('#edu-hero .edu-hero-plans').count(), 0, 'Mentorship hero eylemlerinde değil');
  await page.locator('#edu-interest-chips [data-interest="onchain"]').click();
  await page.waitForFunction(() => document.querySelector('#edu-interest-chips [data-interest="onchain"]')?.getAttribute('aria-pressed') === 'true');
  assert.match(await page.locator('#edu-interest-note').innerText(), /Onchain/);
  assert.equal(await page.locator('#edu-starter-grid .edu-starter-card').count(), 1, 'ilgi alanı yalnız eşleşen videoyu gösterir');
  assert.match(await page.locator('#edu-starter-grid').innerText(), /Akışlar/);
  assert.equal(await page.evaluate(() => localStorage.getItem('alfa-edu-interest:v1')), 'onchain');
  assert.equal(await page.evaluate(() => {
    const cta = document.getElementById('edu-mentorship-cta'), catalog = document.getElementById('edu-catalog');
    return !!(cta && catalog && cta.getBoundingClientRect().top > catalog.getBoundingClientRect().top);
  }), true, 'Mentorship katalogdan sonra gelir');
  await page.locator('#edu-interest-chips [data-interest="all"]').click();
  await page.waitForFunction(() => document.querySelectorAll('#edu-starter-grid .edu-starter-card').length > 1);
  await page.setViewportSize({ width: 390, height: 900 });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'eğitim sayfası mobilde taşmaz');
  assert.equal(await page.locator('#edu-interest-chips [data-interest="onchain"]').isVisible(), true, 'ilgi düğmeleri mobilde görünür');
  await page.setViewportSize({ width: 1440, height: 1000 });

  // Opening Alfa Edu shows one combined topic list (no per-section tabs for the free four).
  await page.locator('#edu-grid [data-course="free"]').click();
  await page.waitForFunction(() => document.querySelector('#ch-view-name')?.textContent.includes('Alfa Edu'));
  assert.deepEqual((await page.locator('#ch-sec-seg .pair-tab').allTextContents()).map(s => s.trim().replace(/×$/, '')), ['Alfa Edu', 'İşlem & Backtest'], 'kursta da tek Alfa Edu sekmesi');
  const topicListText = await page.locator('#ch-topic-list').innerText();
  for (const title of ['Market Yapısı', 'Makro Veriler', 'Disiplin', 'Zincir Verisi']) assert.ok(topicListText.includes(title), 'Alfa Edu listesinde: ' + title);
  assert.ok(!topicListText.includes('Backtest'), 'İşlem konusu Alfa Edu listesinde değil');
  await page.locator('#ch-topic-list .eg-item', { hasText: 'Zincir Verisi' }).click();
  await page.locator('#ch-vid-list .eg-vid-row', { hasText: 'Akışlar' }).waitFor();
  await page.locator('#ch-vid-list .eg-vid-row .eg-check').first().click();
  assert.equal(await page.evaluate(() => chIsDone('fixture', 'onchain', 't-onc', 'v5')), true, 'ilerleme gerçek bölüm anahtarıyla yazılır');
  assert.equal(await page.evaluate(() => chIsDone('fixture', 'free', 't-onc', 'v5')), false, 'sahte free anahtarıyla yazılmaz');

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
