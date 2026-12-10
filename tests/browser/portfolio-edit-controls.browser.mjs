// Portfolio edit-controls regression: a signed-in admin must see the
// add/edit/delete controls on the shared Alfa Portfolio. The hydrate path
// used to fall into the read-only recovery preview whenever the local copy's
// lastUpdate stamp was newer than the cloud copy's — even when both copies
// held identical positions (e.g. after one failed save during the auth
// outage, or a cloud record restored from an older version). That locked
// editing on every reload while positions still showed.
// All APIs are mocked; the session is a synthetic local fixture.
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
const arg = key => process.argv.find(s => s.startsWith(`--${key}=`))?.slice(key.length + 3);
const { chromium } = await import(pathToFileURL(arg('playwright')));
const origin = arg('url') || 'http://127.0.0.1:8787';
const KEY = 'sb-fssrtlpjqbavzomynwmg-auth-token';
const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
const exp = Math.floor(Date.now() / 1000) + 3600;
const session = {
  access_token: b64({ alg: 'HS256', typ: 'JWT' }) + '.' + b64({ sub: 'seeded-user-1', aud: 'authenticated', role: 'authenticated', exp, iat: exp - 3600, email: 'ahmetnuman20@gmail.com' }) + '.sig',
  token_type: 'bearer', expires_in: 3600, expires_at: exp, refresh_token: 'fake-refresh-token',
  user: { id: 'seeded-user-1', aud: 'authenticated', role: 'authenticated', email: 'ahmetnuman20@gmail.com', app_metadata: { provider: 'email' }, user_metadata: { name: 'Fixture' } },
};
const POS = { id: 'seed-pos-1', symbol: 'ETH', type: 'kripto', side: 'LONG', qty: 1, cost: 300, price: 350, date: '2026-11-01' };
const EXTRA = { id: 'local-only-1', symbol: 'SOL', type: 'kripto', side: 'LONG', qty: 2, cost: 100, price: null, date: '2026-12-09' };
const BASE = { v: 2, positions: [POS], sells: [], ideas: [], history: [{ d: '2026-11-01', v: 1000 }], cash: 700, startBalance: 1000, lastUpdate: '2026-12-01T10:00:00.000Z' };

async function openScenario(browser, cloudData, localData) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, serviceWorkers: 'block' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message.slice(0, 160)));
  await page.route('**/api/**', async route => {
    const req = route.request(), url = new URL(req.url());
    if (url.pathname.includes('/edu-shared')) {
      if (req.method() === 'POST') { await route.fulfill({ json: { ok: true, revision: '2026-12-10T02:00:00Z', backedUp: true, versionId: 42 } }); return; }
      if (url.searchParams.has('versions') || url.searchParams.has('version')) { await route.fulfill({ json: { versions: [], version: { id: 1, revision: '2026-12-05T00:00:00Z', data: cloudData } } }); return; }
      await route.fulfill({ json: { data: cloudData, revision: '2026-12-05T00:00:00Z' } });
      return;
    }
    if (url.pathname.includes('/api/access')) { await route.fulfill({ json: { ok: true, admin: true, tier: 'admin', user_id: 'seeded-user-1', features: {}, status: 'active' } }); return; }
    await route.fulfill({ json: { ok: true, admin: true, tier: 'admin', data: null, applications: [], entries: [], records: [], rows: [], prices: {}, items: [], positions: [], versions: [] } });
  });
  await page.route('**://*.supabase.co/**', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
  await page.addInitScript(({ KEY, session, localData }) => {
    try {
      localStorage.setItem(KEY, JSON.stringify(session));
      if (localData) localStorage.setItem('alfa-fund-v1', JSON.stringify(localData));
    } catch (e) {}
  }, { KEY, session, localData });
  await page.goto(origin + '/?page=portfoy', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => typeof AUTH !== 'undefined' && AUTH.user && AUTH.user.id === 'seeded-user-1', null, { timeout: 20000 });
  await page.evaluate(() => { hideLanding(); try { hideGate(); } catch (e) {} showPage('portfoy', true); });
  await page.waitForTimeout(3000);
  const state = await page.evaluate(() => ({
    admin: siteIsAdmin(),
    ready: ap2CloudReady,
    preview: ap2LocalPreview,
    viewer: document.getElementById('page-portfoy').classList.contains('ap2-viewer'),
    addDisplay: document.getElementById('ap2-add')?.style.display,
    editButtons: document.querySelectorAll('[data-ap2edit]').length,
    notice: !!document.getElementById('ap2-recovery-notice'),
    canEdit: ap2CanEdit(),
    symbols: ap2Data.positions.map(p => p.symbol),
  }));
  return { ctx, page, errors, state };
}

const browser = await chromium.launch({ executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', headless: true });
try {
  // A) Same positions on both sides; only the local stamp is newer.
  //    Editing controls must come back (no recovery lock), add form opens.
  {
    const { ctx, page, errors, state } = await openScenario(browser,
      { ...BASE },
      { ...BASE, lastUpdate: '2026-12-09T15:30:00.000Z' });
    assert.equal(state.admin, true);
    assert.equal(state.preview, false, 'A: stamp-only mismatch must not enter recovery preview');
    assert.equal(state.viewer, false, 'A: page must not keep ap2-viewer');
    assert.notEqual(state.addDisplay, 'none', 'A: add button visible');
    assert.equal(state.canEdit, true, 'A: editing allowed');
    assert.deepEqual(errors, []);
    await page.locator('#ap2-add').click();
    await page.waitForTimeout(500);
    assert.equal(await page.evaluate(() => document.getElementById('ap2-form').classList.contains('hidden')), false, 'A: add form opens');
    await ctx.close();
  }
  // B) Local copy genuinely differs (unsynced local position) and is newer:
  //    safety lock stays, with the recovery notice explaining it.
  {
    const { ctx, errors, state } = await openScenario(browser,
      { ...BASE },
      { ...BASE, positions: [POS, EXTRA], lastUpdate: '2026-12-09T15:30:00.000Z' });
    assert.equal(state.preview, true, 'B: differing newer local copy stays in recovery preview');
    assert.equal(state.notice, true, 'B: recovery notice is shown');
    assert.deepEqual(state.symbols, ['ETH', 'SOL'], 'B: local positions are preserved');
    assert.deepEqual(errors, []);
    await ctx.close();
  }
  // C) Cloud record has no lastUpdate stamp; local same content is recent.
  {
    const cloud = { ...BASE }; delete cloud.lastUpdate;
    const { ctx, errors, state } = await openScenario(browser,
      cloud,
      { ...BASE, lastUpdate: '2026-12-09T15:30:00.000Z' });
    assert.equal(state.preview, false, 'C: missing cloud stamp must not lock editing');
    assert.equal(state.canEdit, true, 'C: editing allowed');
    assert.deepEqual(errors, []);
    await ctx.close();
  }
  // D) Control: identical stamps.
  {
    const { ctx, errors, state } = await openScenario(browser,
      { ...BASE, lastUpdate: '2026-12-05T00:00:00.000Z' },
      { ...BASE, lastUpdate: '2026-12-05T00:00:00.000Z' });
    assert.equal(state.ready, true);
    assert.equal(state.canEdit, true);
    assert.deepEqual(errors, []);
    await ctx.close();
  }
  console.log(JSON.stringify({ passed: true, stampOnlyMismatchUnlocked: true, differingCopyStillLocked: true, missingCloudStampUnlocked: true, controlOk: true }));
} finally { await browser.close(); }
