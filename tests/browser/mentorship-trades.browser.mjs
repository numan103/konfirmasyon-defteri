import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const arg = key => process.argv.find(s => s.startsWith(`--${key}=`))?.slice(key.length + 3);
const { chromium } = await import(pathToFileURL(path.resolve(arg('playwright'))));
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1100 } });
  const imageBytes = Buffer.from(await page.evaluate(() => {
    const canvas = document.createElement('canvas'); canvas.width = canvas.height = 4;
    canvas.getContext('2d').fillRect(0, 0, 4, 4);
    return canvas.toDataURL('image/png').split(',')[1];
  }), 'base64');
  let imageMode = 'ok';
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  const id = 'mentortrade_' + 'a'.repeat(64); let reads = 0;
  const decRecord = { id, coin: 'BTC', r: 1.001, date: Date.parse('2026-12-04T12:00:00Z') / 1000, text: 'BTC +1R', rootText: '<img src=x onerror=alert(1)>', hasImage: true, imageCount: 1, needsReview: false, link: 'https://t.me/alfakasim/6/946' };
  const novRecord = { id: 'mentortrade_' + 'b'.repeat(64), coin: 'GOLD', r: -1, date: Date.parse('2026-11-20T12:00:00Z') / 1000, text: 'GOLD -1R', imageCount: 0, needsReview: false };
  const summaryDec = { count: 1, netR: 1, wins: 1, losses: 0, flat: 0, series: [{ day: '2026-12-04', cumulativeR: 1 }], from: '2026-12-04', to: '2026-12-04' };
  const summaryNov = { count: 1, netR: -1, wins: 0, losses: 1, flat: 0, series: [{ day: '2026-11-20', cumulativeR: -1 }], from: '2026-11-20', to: '2026-11-20' };
  const summaryAll = { count: 2, netR: 0, wins: 1, losses: 1, flat: 0, series: [{ day: '2026-11-20', cumulativeR: -1 }, { day: '2026-12-04', cumulativeR: 0 }], from: '2026-11-20', to: '2026-12-04' };
  Object.assign(summaryAll, { grossR: 0, netR: -0.24, feePerTradeR: 0.12, commissionR: 0.24 });
  summaryAll.series[0].cumulativeR = -1.12;
  summaryAll.series[1].cumulativeR = -0.24;
  const summary = summaryAll;
  await page.route('**/api/**', async route => {
    const req = route.request(), url = new URL(req.url());
    if (url.searchParams.get('mentorTrades') === '1') {
      if (req.method() === 'POST') {
        assert.equal(req.postDataJSON().op, 'status', 'diagnostic check must not change the webhook');
        return route.fulfill({ json: { ok: true, readable: true, connected: false, webhookConflict: true,
          messagesEnabled: true, editsEnabled: false, pendingUpdates: 7, lastDeliveryErrorAt: 1796400000,
          lastIngest: { messageId: 946, reason: 'missing_chart', count: 0 } } });
      }
      if (url.searchParams.get('summary')) return route.fulfill({ json: { ok: true, summary } });
      reads++;
      if (url.searchParams.get('image')) {
        if (imageMode === 'stall') return;
        if (imageMode === 'unauthorized') return route.fulfill({ status: 401, json: { ok: false } });
        if (imageMode === 'broken') return route.fulfill({ contentType: 'image/png', body: 'not an image' });
        return route.fulfill({ contentType: 'image/png', body: imageBytes });
      }
      const m = url.searchParams.get('month');
      const scoped = m === '2026-11' ? [novRecord] : m === 'all' ? [decRecord, novRecord] : [decRecord];
      return route.fulfill({ json: { ok: true, access: 'member', more: false, month: m === '2026-11' ? '2026-11' : m === 'all' ? 'all' : '2026-12', months: ['2026-12', '2026-11'], summary: m === '2026-11' ? summaryNov : m === 'all' ? summaryAll : summaryDec, allTimeSummary: summaryAll, records: scoped, counts: { trade: 0, bias: 0, result: scoped.length, post: 0 } } });
    }
    if (url.pathname === '/api/contrib') return route.fulfill({ json: { posts: [] } });
    return route.fulfill({ json: { ok: true, admin: false, tier: 'free', episode: null } });
  });
  await page.goto((arg('url') || 'http://127.0.0.1:4186') + '/?page=eduplans');
  assert.equal(reads, 0);
  await page.evaluate(() => {
    AUTH.user = { id: 'mentor-test-user', email: 'user@example.com' }; SITE.tier = 'ref'; SITE.admin = false;
    hideLanding(); showLanding = () => {}; siteIsAdmin = () => false;
    window.siteFetch = (url, init = {}) => fetch(url, init);
    showPage('alfatrading', true);
    AlfaMentorTrades.refreshContext();
  });
  await page.locator('[data-mentor-trade]').first().waitFor();
  assert.match(await page.locator('.mentor-trade-title').first().innerText(), /BTC[\s\S]*Sonuç[\s\S]*\+1R/);
  assert.doesNotMatch(await page.locator('.mentor-trade-title').first().innerText(), /1,001R/);
  const cumulative = page.locator('.mentor-trades-cumulative');
  assert.equal(await cumulative.count(), 1, 'member trade feed shows the cumulative result');
  assert.equal(await page.locator('[data-mentor-trade]').count(), 2);
  assert.match(await cumulative.innerText(), /Tahmini net -0,24R.*Brüt 0R.*Komisyon -0,24R/);
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    assert.ok(await cumulative.isVisible());
    assert.ok(await cumulative.evaluate(n => n.scrollWidth <= n.clientWidth + 1));
    if (arg('shots')) await cumulative.screenshot({ path: path.join(arg('shots'), `mentor-net-${width}.png`) });
  }
  await page.setViewportSize({ width: 1440, height: 1100 });
  assert.equal(await page.locator('.mentor-trades').evaluate(el => el.lastElementChild?.classList.contains('mentor-trades-cumulative')), true, 'cumulative result sits at the bottom');
  await page.getByRole('button', { name: /Kasım 2026/ }).click();
  await page.waitForFunction(() => document.querySelector('.mentor-trade-title')?.textContent.includes('GOLD'));
  assert.equal(await page.locator('[data-mentor-trade]').count(), 1, 'past month trades remain visible as proof');
  assert.match(await cumulative.innerText(), /Tahmini net -0,24R/, 'month filter does not reset the curve');
  await page.getByRole('button', { name: /Aralık 2026/ }).click();
  await page.waitForFunction(() => document.querySelector('.mentor-trade-title')?.textContent.includes('BTC'));
  assert.match(await cumulative.innerText(), /Tahmini net -0,24R/);
  assert.equal(await page.locator('.mentor-trade-text img').count(), 0, 'source text is never HTML');
  await page.waitForFunction(() => document.querySelector('.mentor-trade-media img')?.complete);
  assert.ok((await page.locator('.mentor-trade-media img').getAttribute('src')).startsWith('blob:'));
  assert.equal(await page.locator('.mentor-trades-admin').count(), 0);
  await page.evaluate(() => {
    SITE.admin = true; window.siteIsAdmin = () => true; AlfaMentorTrades.refreshContext();
  });
  await page.getByRole('button', { name: 'Bot durumunu kontrol et', exact: true }).click();
  const diagnostic = page.locator('.mentor-trades-admin [role=status]');
  await page.waitForFunction(() => document.querySelector('.mentor-trades-admin [role=status]')?.textContent.includes('7'));
  assert.match(await diagnostic.innerText(), /başka bir webhook/);
  assert.match(await diagnostic.innerText(), /düzenlemeleri kapalı/);
  assert.match(await diagnostic.innerText(), /7/);
  assert.match(await diagnostic.innerText(), /#946/);
  assert.match(await diagnostic.innerText(), /Atlandı:.*grafik yok/);
  assert.doesNotMatch(await diagnostic.innerText(), /Bot bağlı/);
  for (const mode of ['unauthorized', 'broken']) {
    imageMode = mode;
    await page.locator('.mentor-trades-head').first().getByRole('button', { name: 'Yenile', exact: true }).click();
    await page.locator('.mentor-trade-media').getByRole('button', { name: 'Tekrar dene', exact: true }).waitFor();
    assert.match(await page.locator('.mentor-trade-media').first().innerText(), mode === 'unauthorized' ? /401/ : /geçerli bir görsel/);
    imageMode = 'ok';
    await page.locator('.mentor-trade-media').getByRole('button', { name: 'Tekrar dene', exact: true }).click();
    await page.locator('.mentor-trade-media img').evaluate(image => image.decode());
  }
  await page.clock.install();
  imageMode = 'stall';
  await page.locator('.mentor-trades-head').first().getByRole('button', { name: 'Yenile', exact: true }).click();
  await page.waitForFunction(() => document.querySelector('.mentor-trade-media')?.textContent.includes('Fotoğraf yükleniyor'));
  await page.clock.runFor(16000);
  await page.locator('.mentor-trade-media').getByRole('button', { name: 'Tekrar dene', exact: true }).waitFor();
  assert.match(await page.locator('.mentor-trade-media').first().innerText(), /zaman aşımına/);
  imageMode = 'ok';
  await page.locator('.mentor-trade-media').getByRole('button', { name: 'Tekrar dene', exact: true }).click();
  await page.locator('.mentor-trade-media img').evaluate(image => image.decode());
  await page.setViewportSize({ width: 360, height: 900 });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  await page.evaluate(() => { AUTH.user = null; SITE.tier = 'free'; AlfaMentorTrades.refreshContext(); });
  assert.equal(await page.locator('.mentor-trades').textContent(), '');
  assert.equal(await page.locator('.mentor-trades').isVisible(), false);
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ passed: true, signedR: true, authenticatedImages: true, escapedSourceText: true, mobile: true, logoutClearsPrivateData: true, productionWrites: false }));
} finally { await browser.close(); }
