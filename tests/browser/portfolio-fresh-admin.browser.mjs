// Fresh admin with no saved cloud portfolio. All API responses are synthetic.
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
const arg = key => process.argv.find(s => s.startsWith(`--${key}=`))?.slice(key.length + 3);
const { chromium } = await import(pathToFileURL(arg('playwright')));
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const page = await browser.newPage({ serviceWorkers: 'block', viewport: { width: 1440, height: 1000 } });
const errors = [], posts = [];
let data = null;
let revision = '2026-11-16T01:00:00Z';
const initialRevision = revision;
page.on('pageerror', e => errors.push(e.message));
page.on('dialog', d => d.accept());
await page.route('**/api/**', async route => {
  const req = route.request(), url = new URL(req.url());
  if (url.searchParams.get('kind') !== 'portfolio') return route.fulfill({ json: { ok: true, data: null } });
  if (req.method() === 'POST') {
    const body = req.postDataJSON();
    posts.push(body);
    if (!body.revision) return route.fulfill({ status: 409, json: { error: 'revision_required' } });
    data = body.data;
    revision = new Date(Date.parse(revision) + 60000).toISOString();
    return route.fulfill({ json: { ok: true, revision, backedUp: true, versionId: posts.length, cash: data.cash } });
  }
  return route.fulfill({ json: { data, revision } });
});
try {
  await page.goto((arg('url') || 'http://127.0.0.1:8787') + '/?page=home');
  await page.waitForFunction(() => typeof ap2Hydrate === 'function' && typeof AUTH !== 'undefined' && AUTH.client);
  await page.evaluate(({ revision }) => {
    siteIsAdmin = () => true; ap2IsMember = () => true; refUnlocked = () => true; ap2LoadPrices = () => {}; ap2TgNotify = () => {};
    siteFetch = (url, init) => fetch(url, init);
    ap2Data = { v: 2, positions: [], sells: [], ideas: [], history: [], cash: 1000, startBalance: 1000 };
    ap2Ideas = []; ap2Revision = revision; ap2CloudData = null; ap2CloudReady = false;
    ap2SyncBlocked = false; ap2Dirty = false; ap2LocalPreview = false; ap2Hydrating = false;
    ap2ReadOnlyLoaded = false; ap2ReadOnly = false;
    try { localStorage.clear(); } catch (e) {}
    hideLanding(); currentPage = 'portfoy'; document.body.dataset.page = 'portfoy';
    document.getElementById('page-home').classList.add('hidden');
    document.getElementById('page-portfoy').classList.remove('hidden');
    renderAlfaPortfoy2();
  }, { revision });
  await page.waitForFunction(() => ap2CloudReady && !ap2Hydrating);
  assert.equal(await page.evaluate(() => ap2CanEdit()), true, 'fresh admin must be able to edit');
  assert.equal(await page.locator('#page-portfoy').evaluate(el => el.classList.contains('ap2-viewer')), false);
  assert.equal(await page.locator('#ap2-add').isVisible(), true, 'add control must be visible without cloud data');
  assert.equal(await page.locator('#ap2-form').evaluate(el => el.classList.contains('hidden')), true);
  await page.locator('#ap2-add').click();
  await page.locator('#ap2-f-sym').fill('BTC');
  await page.locator('#ap2-f-amount').fill('500');
  await page.locator('#ap2-f-cost').fill('100');
  await page.locator('#ap2-f-price').fill('110');
  await page.locator('#ap2-f-save').click();
  await page.waitForFunction(() => ap2PendingWrites === 0 && !ap2Dirty && ap2Data.positions.length === 1);
  assert.equal(posts.length, 1);
  assert.equal(posts[0].revision, initialRevision, 'first save must reuse the revision returned with the empty document');
  assert.equal(posts[0].data.positions[0].symbol, 'BTC');
  assert.equal(await page.locator('[data-ap2id]').count(), 1);
  assert.equal(await page.locator('#ap2-add').isVisible(), true);
  const created = await page.evaluate(() => ap2Data.positions[0].id);
  await page.locator(`[data-ap2del="${created}"]`).click();
  await page.waitForFunction(() => ap2PendingWrites === 0 && !ap2Dirty && ap2Data.positions.length === 0);
  assert.equal(posts.at(-1).action, 'delete_position');
  assert.equal(posts.at(-1).data.positions.length, 0);
  assert.equal(await page.locator('#ap2-add').isVisible(), true, 'deleting the last position keeps the empty editor usable');
  assert.equal(await page.locator('[data-ap2id]').count(), 0);
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ passed: true, freshAdminEditable: true, emptyCloudCreatesOnFirstSave: true, emptyAfterDelete: true, mockedAPI: true }));
} finally { await browser.close(); }
