import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const arg = key => process.argv.find(s => s.startsWith(`--${key}=`))?.slice(key.length + 3);
const { chromium } = await import(pathToFileURL(path.resolve(arg('playwright'))));
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1100 } });
  const errors = []; page.on('pageerror', error => errors.push(error.message));
  let mode = 'member', images = 0;
  const summary = { count: 2, netR: 1.3, wins: 1, losses: 1, flat: 0, from: '2026-11-18', to: '2026-11-19', series: [{ day: '2026-11-18', cumulativeR: 2.3 }, { day: '2026-11-19', cumulativeR: 1.3 }] };
  const safe = [{ id: 'mentortrade_' + 'a'.repeat(64), coin: 'BTC', r: 2.3, date: 1795019005 }, { id: 'mentortrade_' + 'd'.repeat(64), coin: 'ETH', r: -1, date: 1795105405 }];
  const records = [
    { ...safe[0], category: 'result', text: 'BTC +2.3R\nRisk azaltıldı.', rootText: 'BTC', imageCount: 2, hasImage: true, link: 'https://t.me/alfakasim/6/946' },
    { id: 'mentortrade_' + 'b'.repeat(64), category: 'bias', coin: 'GOLD', text: 'GOLD bias yukarı SECRET_BIAS', date: 1795019004, r: null, imageCount: 0 },
    { id: 'mentortrade_' + 'c'.repeat(64), category: 'trade', coin: 'NZDCAD', text: 'NZDCAD long entry SECRET_PLAN', date: 1795019003, r: null, imageCount: 0 },
  ];
  await page.route('**/api/**', async route => {
    const u = new URL(route.request().url());
    if (u.searchParams.get('mentorTrades') === '1') {
      if (u.searchParams.get('summary')) return route.fulfill({ json: { ok: true, summary } });
      if (u.searchParams.get('image')) {
        images++;
        assert.equal(mode, 'member', 'free client must not request protected media');
        return route.fulfill({ contentType: 'image/png', body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aU1sAAAAASUVORK5CYII=', 'base64') });
      }
      if (mode === 'daily' && !u.searchParams.get('results') && !u.searchParams.get('image')) return route.fulfill({ json: { ok: true, access: 'daily', funded: false, dailyLimit: 1, records: [records[2]], summary, more: false, month: '2026-11', months: ['2026-11'] } });
      if (mode === 'free' || u.searchParams.get('results')) return route.fulfill({ json: { ok: true, access: mode === 'free' ? 'results' : 'member', records: safe, summary, more: false } });
      const category = u.searchParams.get('category');
      return route.fulfill({ json: { ok: true, access: 'member', records: !category || category === 'all' ? records : records.filter(r => r.category === category), summary, more: false, counts: { trade: 1, bias: 1, result: 1, post: 0 } } });
    }
    if (u.pathname === '/api/contrib') return route.fulfill({ json: { posts: [] } });
    return route.fulfill({ json: { ok: true, tier: 'free', admin: false, episode: null } });
  });
  await page.goto((arg('url') || 'http://127.0.0.1:4186') + '/?page=eduplans');
  await page.locator('#lp-live-trades .mentor-curve-svg').waitFor({ state: 'attached' });
  assert.match(await page.locator('#lp-live-trades').innerText(), /1 eksi/);
  assert.equal(await page.locator('#lp-live-trades img').count(), 0);
  await page.evaluate(() => {
    AUTH.user = { id: 'preview-member', email: 'member@example.com' }; SITE.tier = 'ref'; SITE.admin = false;
    hideLanding(); showLanding = () => {}; siteIsAdmin = () => false; window.siteFetch = (url, init = {}) => fetch(url, init);
    showPage('alfatrading', true); AlfaMentorTrades.refreshContext(); AlfaMentorPreview.refresh();
  });
  const root = page.locator('.mentor-trades');
  await root.locator('[data-mentor-trade]').first().waitFor();
  assert.equal(await root.locator('[data-mentor-trade]').count(), 3);
  assert.equal(await root.locator('.mentor-trades-cumulative').count(), 1, 'member trade feed shows the cumulative curve');
  assert.equal(await root.evaluate(el => el.lastElementChild?.classList.contains('mentor-trades-cumulative')), true, 'member cumulative curve sits at the bottom');
  const result = root.locator('[data-mentor-trade]').first();
  assert.equal(await result.locator('.mentor-trade-text').innerText(), 'Risk azaltıldı.');
  await result.scrollIntoViewIfNeeded();
  await page.waitForFunction(() => !!document.querySelector('.mentor-trade-media img')?.complete);
  assert.equal(images, 1, 'original image stays deferred in closed details');
  await result.locator('details summary').click();
  await page.waitForFunction(() => document.querySelectorAll('.mentor-trade-media img').length === 2);
  await root.getByRole('button', { name: /^Bias/ }).click();
  await page.waitForFunction(() => document.querySelectorAll('[data-mentor-trade]').length === 1 && document.querySelector('[data-mentor-trade] h3')?.textContent === 'GOLD');
  mode = 'free';
  await page.evaluate(() => { SITE.tier = 'free'; AlfaMentorTrades.refreshContext(); AlfaMentorPreview.refresh(); });
  await page.waitForFunction(() => document.body.dataset.mentorAccess === 'results');
  assert.equal(await root.locator('[data-mentor-trade]').count(), 2);
  assert.equal(await root.locator('.mentor-trades-cumulative').count(), 1, 'free members still see the curve in the trade feed');
  assert.equal(await root.evaluate(el => el.lastElementChild?.classList.contains('mentor-trades-cumulative')), true, 'free cumulative curve sits at the bottom');
  assert.equal(await root.locator('img').count(), 0);
  assert.equal(await root.locator('a[href*="t.me"]').count(), 0);
  assert.ok(!(await root.innerText()).includes('SECRET'));
  assert.equal(await root.getByRole('button', { name: /^Bias/ }).isDisabled(), true);
  mode = 'daily';
  await page.evaluate(() => { SITE.tier = 'daily-fixture'; AlfaMentorTrades.refreshContext(); });
  await page.waitForFunction(() => document.body.dataset.mentorAccess === 'daily');
  assert.equal(await root.locator('[data-mentor-trade]').count(), 1, 'daily view shows exactly one trade');
  assert.match(await root.innerText(), /Günde ücretsiz 1 işlem/, 'daily limit is explained');
  assert.match(await root.innerText(), /10K ve üzeri fon/, 'funded full access is offered');
  assert.ok((await root.innerText()).includes('NZDCAD long entry'), 'daily trade shows its full text');
  assert.equal(await root.locator('input[placeholder="Sembol ara"]').count(), 0, 'daily view has no symbol search');
  assert.equal(await root.getByRole('button', { name: /^Bias/ }).isDisabled(), true, 'daily categories stay locked');
  assert.doesNotMatch(await root.innerText(), /Liste sayfası/, 'daily view has no pager');
  mode = 'free';
  // Home uses the same daily renderer: reproduce two separate same-day BTC results.
  safe.splice(0, safe.length,
    { id: 'mentortrade_' + 'e'.repeat(64), coin: 'BTC', r: 1.001, date: 1796029200 },
    { id: 'mentortrade_' + 'f'.repeat(64), coin: 'BTC', r: 1, date: 1796029260 });
  Object.assign(summary, { count: 2, netR: 2, wins: 2, losses: 0, flat: 0,
    from: '2026-11-30', to: '2026-11-30', series: [{ day: '2026-11-30', cumulativeR: 2 }] });
  await page.evaluate(() => {
    AUTH.user = { id: 'home-rounding-fixture' }; showPage('home', true); AlfaMentorPreview.refresh();
  });
  const home = page.locator('#home-results-panel');
  await home.locator('.mentor-eval-totals > strong').waitFor();
  assert.equal(await home.locator('.mentor-eval-totals > strong').innerText(), '+2R');
  assert.equal(await home.locator('.mentor-eval-totals > small').innerText(), 'kümülatif +2R');
  assert.deepEqual(await home.locator('.mentor-eval-chip em').allTextContents(), ['+1R', '+1R']);
  assert.doesNotMatch(await home.innerText(), /999R|1[.,]001R/);
  for (const width of [390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    for (const theme of ['light', 'dark']) {
      await page.evaluate(theme => document.documentElement.setAttribute('data-theme', theme), theme);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `${width}px ${theme}: no overflow`);
      assert.equal(await home.locator('.mentor-eval-totals > strong').innerText(), '+2R');
    }
  }
  mode = 'member';
  await page.evaluate(() => {
    AUTH.user = { id: 'admin-fixture' }; SITE.admin = true; SITE.tier = 'admin'; siteIsAdmin = () => true;
    showPage('alfatrading', true); AlfaMentorTrades.refreshContext();
  });
  await root.locator('.mentor-trades-admin').waitFor();
  assert.equal(await root.evaluate(el => el.lastElementChild?.classList.contains('mentor-trades-cumulative')), true, 'admin cumulative result follows admin controls too');
  await page.evaluate(() => { AUTH.user = null; AlfaMentorTrades.refreshContext(); AlfaMentorPreview.refresh(); });
  assert.equal(await root.textContent(), '');
  assert.equal(await page.locator('#lp-live-results').count(), 0, 'landing results tab removed');
  await page.waitForFunction(() => document.querySelector('#home-results-panel .mentor-curve-svg'));
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ passed: true, categories: true, cleanDescriptions: true, lossInCurve: true, deferredOriginalImage: true, freeResultsOnly: true, downgradeClearsPlans: true, mobile: true, productionWrites: false }));
} finally { await browser.close(); }
