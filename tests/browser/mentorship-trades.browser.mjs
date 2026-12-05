import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const arg = key => process.argv.find(s => s.startsWith(`--${key}=`))?.slice(key.length + 3);
const { chromium } = await import(pathToFileURL(path.resolve(arg('playwright'))));
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1100 } });
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  const id = 'mentortrade_' + 'a'.repeat(64); let reads = 0;
  const summary = { count: 1, netR: 2.3, wins: 1, losses: 0, flat: 0, series: [{ day: '2026-11-18', cumulativeR: 2.3 }], from: '2026-11-18', to: '2026-11-18' };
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
      if (url.searchParams.get('image')) return route.fulfill({ contentType: 'image/png', body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aU1sAAAAASUVORK5CYII=', 'base64') });
      return route.fulfill({ json: { ok: true, more: false, summary, records: [{ id, coin: 'BTC', r: 1.001, date: 1795019005, text: 'BTC +1R', rootText: '<img src=x onerror=alert(1)>', hasImage: true, imageCount: 1, needsReview: false, link: 'https://t.me/alfakasim/6/946' }] } });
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
  await page.locator('[data-mentor-trade]').waitFor();
  assert.match(await page.locator('.mentor-trade-title').innerText(), /BTC[\s\S]*Sonuç[\s\S]*\+1R/);
  assert.doesNotMatch(await page.locator('.mentor-trade-title').innerText(), /1,001R/);
  const cumulative = page.locator('.mentor-trades-cumulative');
  assert.equal(await cumulative.count(), 1, 'premium trade feed shows the cumulative result');
  assert.match(await cumulative.innerText(), /\+2,3R/);
  assert.equal(await page.locator('.mentor-trades').evaluate(el => el.lastElementChild?.classList.contains('mentor-trades-cumulative')), true, 'cumulative result sits at the bottom');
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
  await page.setViewportSize({ width: 360, height: 900 });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  await page.evaluate(() => { AUTH.user = null; SITE.tier = 'free'; AlfaMentorTrades.refreshContext(); });
  assert.equal(await page.locator('.mentor-trades').textContent(), '');
  assert.equal(await page.locator('.mentor-trades').isVisible(), false);
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ passed: true, signedR: true, authenticatedImages: true, escapedSourceText: true, mobile: true, logoutClearsPrivateData: true, productionWrites: false }));
} finally { await browser.close(); }
