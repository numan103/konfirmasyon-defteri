// Session restore regression: a signed-in admin must stay signed in across a
// page reload, whichever storage the "Beni hatırla" choice wrote the session
// to, and the shared portfolio must show its editing controls again.
// The session is a local synthetic fixture; all APIs are mocked, nothing is
// written to a server.
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
const arg = key => process.argv.find(s => s.startsWith(`--${key}=`))?.slice(key.length + 3);
const { chromium } = await import(pathToFileURL(arg('playwright')));
const origin = arg('url') || 'http://127.0.0.1:8787';
const KEY = 'sb-fssrtlpjqbavzomynwmg-auth-token';
const LEGACY_KEY = 'sb-zvnjslmptwmnuhftgqsr-auth-token';
const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
const exp = Math.floor(Date.now() / 1000) + 3600;
const session = {
  access_token: b64({ alg: 'HS256', typ: 'JWT' }) + '.' + b64({ sub: 'seeded-user-1', aud: 'authenticated', role: 'authenticated', exp, iat: exp - 3600, email: 'ahmetnuman20@gmail.com' }) + '.sig',
  token_type: 'bearer', expires_in: 3600, expires_at: exp, refresh_token: 'fake-refresh-token',
  user: { id: 'seeded-user-1', aud: 'authenticated', role: 'authenticated', email: 'ahmetnuman20@gmail.com', app_metadata: { provider: 'email' }, user_metadata: { name: 'Fixture' } },
};
const PORTFOLIO = { v: 2, positions: [], sells: [], ideas: [], history: [], cash: 1000, startBalance: 1000, lastUpdate: new Date().toISOString() };

async function openSeeded(browser, seed) {
  const ctx = await browser.newContext({ viewport: seed.mobile ? { width: 390, height: 844 } : { width: 1280, height: 900 }, isMobile: !!seed.mobile, hasTouch: !!seed.mobile, serviceWorkers: 'block' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message.slice(0, 160)));
  await page.route('**/api/**', r => {
    const u = r.request().url();
    if (u.includes('/api/edu-shared')) return r.fulfill({ json: { ok: true, revision: 7, data: PORTFOLIO, ideas: [] } });
    if (u.includes('/api/access')) return r.fulfill({ json: { ok: true, admin: true, tier: 'admin', user_id: 'seeded-user-1', features: {}, status: 'active' } });
    return r.fulfill({ json: { ok: true, admin: true, tier: 'admin', data: null, applications: [], entries: [], records: [], rows: [], prices: {}, items: [], positions: [], versions: [] } });
  });
  await page.route('**://*.supabase.co/**', r => {
    if (r.request().url().includes('/auth/v1/token') && seed.expired) {
      return r.fulfill({ status: 400, json: { code: 'refresh_token_not_found', msg: 'Invalid Refresh Token' } });
    }
    return r.fulfill({ json: {} });
  });
  await page.addInitScript(({ KEY, LEGACY_KEY, session, seed }) => {
    try {
      const cached = seed.expired ? { ...session, expires_at: 1 } : session;
      if (seed.where === 'session') sessionStorage.setItem(KEY, JSON.stringify(cached));
      if (seed.where === 'local') localStorage.setItem(KEY, JSON.stringify(cached));
      if (seed.quotaFallback) {
        localStorage.setItem(KEY, JSON.stringify({ ...session, refresh_token: 'stale-refresh', expires_at: 1 }));
        sessionStorage.setItem(KEY, JSON.stringify({ ...session, refresh_token: 'fresh-refresh' }));
        sessionStorage.setItem('alfa-auth-quota-fallback:v1', '1');
        localStorage.setItem('alfa-login-rem', JSON.stringify({ email: 'ahmetnuman20@gmail.com' }));
      }
      if (seed.legacy) localStorage.setItem(LEGACY_KEY, JSON.stringify({ access_token: 'stale-old-project-token' }));
    } catch (e) {}
    window.__createClientCalls = 0;
    let library;
    Object.defineProperty(window, 'supabase', {
      configurable: true,
      get() { return library; },
      set(value) {
        library = new Proxy(value, {
          get(target, prop, receiver) {
            if (prop === 'createClient') return (...args) => {
              window.__createClientCalls++;
              return Reflect.apply(target.createClient, target, args);
            };
            return Reflect.get(target, prop, receiver);
          }
        });
      }
    });
  }, { KEY, LEGACY_KEY, session, seed });
  return { ctx, page, errors };
}

async function waitAuthed(page) {
  await page.waitForFunction(() => typeof AUTH !== 'undefined' && AUTH.user && AUTH.user.id === 'seeded-user-1', null, { timeout: 20000 });
}

const browser = await chromium.launch({ executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', headless: true });
try {
  for (const mobile of [false, true]) {
    const { ctx, page } = await openSeeded(browser, { where: mobile ? 'session' : 'local', mobile });
    let releaseJournal;
    const journalBlocked = new Promise(resolve => { releaseJournal = resolve; });
    await page.route('**/rest/v1/journals?*', async route => {
      await journalBlocked;
      await route.fulfill({ json: {} });
    });
    try {
      await page.goto(origin + '/alfa-charts.html', { waitUntil: 'domcontentloaded' });
      const journal = page.waitForRequest('**/rest/v1/journals?*');
      await page.locator('#chart-brand-bl').evaluate(link => link.click());
      await journal;
      assert.equal(await page.locator('#nav-login-app').evaluate(el => getComputedStyle(el).display), 'none');
      assert.equal(await page.locator('#hero-login').isVisible(), false);
      releaseJournal();
      if (mobile) await page.locator('#nav-mobile-btn').click();
      await page.locator('#user-badge').waitFor({ state: 'visible' });
      assert.equal(await page.locator('#user-name').textContent(), 'Fixture');
      assert.equal(await page.locator('#nav-login-app').isVisible(), false);
    } finally {
      releaseJournal();
      await ctx.close();
    }
  }
  for (const expired of [false, true]) {
    const { ctx, page } = await openSeeded(browser, { where: expired ? 'local' : null, expired, mobile: expired });
    await page.goto(origin + '/?page=home');
    await page.locator('#hero-login').waitFor({ state: 'visible' });
    assert.equal(await page.locator('#user-badge').isVisible(), false);
    await ctx.close();
  }
  // 1) "Beni hatırla" kapalı: oturum sessionStorage'da; yenileme girişte kalmalı.
  {
    const { ctx, page, errors } = await openSeeded(browser, { where: 'session' });
    await page.goto(origin + '/?page=home', { waitUntil: 'domcontentloaded' });
    await waitAuthed(page);
    assert.equal(await page.evaluate(() => document.body.classList.contains('landed')), false, 'sessionStorage oturumu landingee düşmemeli');
    assert.deepEqual(errors, []);
    await ctx.close();
  }
  // 2) "Beni hatırla" açık: oturum localStorage'da; yine geri yüklenmeli.
  {
    const { ctx, page, errors } = await openSeeded(browser, { where: 'local' });
    await page.goto(origin + '/?page=home', { waitUntil: 'domcontentloaded' });
    await waitAuthed(page);
    assert.deepEqual(errors, []);
    await ctx.close();
  }
  // 3) Eski proje anahtarı duruyorsa yeni oturumu ezmemeli ve temizlenmeli.
  {
    const { ctx, page, errors } = await openSeeded(browser, { where: 'local', legacy: true });
    await page.goto(origin + '/?page=home', { waitUntil: 'domcontentloaded' });
    await waitAuthed(page);
    assert.equal(await page.evaluate(() => localStorage.getItem('sb-zvnjslmptwmnuhftgqsr-auth-token')), null, 'eski proje anahtarı temizlenir');
    assert.deepEqual(errors, []);
    await ctx.close();
  }
  // 4) Yönetici oturumuyla portföyde düzenleme kontrolleri görünür olmalı.
  {
    const { ctx, page, errors } = await openSeeded(browser, { where: 'session' });
    await page.goto(origin + '/?page=portfoy', { waitUntil: 'domcontentloaded' });
    await waitAuthed(page);
    await page.evaluate(() => { hideLanding(); try { hideGate(); } catch (e) {} showPage('portfoy', true); });
    await page.waitForFunction(() => {
      const add = document.getElementById('ap2-add');
      return typeof siteIsAdmin === 'function' && siteIsAdmin()
        && !document.getElementById('page-portfoy').classList.contains('ap2-viewer')
        && add && add.style.display !== 'none';
    }, null, { timeout: 20000 });
    assert.deepEqual(errors, []);
    await ctx.close();
  }
  // 5) Bir sayfada tek Supabase istemcisi olmalı. Birden fazla istemci aynı
  // refresh token'ı döndürünce diğeri oturumu geçersiz sayıp girişe atar.
  for (const path of ['/?page=home', '/alfa-charts.html']) {
    const { ctx, page, errors } = await openSeeded(browser, { where: 'local' });
    await page.goto(origin + path, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.__createClientCalls > 0, null, { timeout: 20000 });
    await page.waitForTimeout(800);
    assert.equal(await page.evaluate(() => window.__createClientCalls), 1, `${path} must create exactly one Supabase client`);
    assert.deepEqual(errors, []);
    await ctx.close();
  }
  // 6) Pane embedleri yerel çalışır; her iframe aynı refresh token'ı yenilemesin.
  {
    const { ctx, page, errors } = await openSeeded(browser, { where: 'local' });
    await page.goto(origin + '/alfa-charts.html?embed=1&pane=7&debug=1', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => !!window.__alfaDebug?.drawings, null, { timeout: 20000 });
    await page.waitForTimeout(800);
    assert.equal(await page.evaluate(() => window.__createClientCalls), 0, 'embed panes must not create Supabase clients');
    assert.equal(await page.evaluate(() => window.__alfaDebug.drawings.store.user?.id), 'seeded-user-1', 'embed panes keep the account owner');
    assert.deepEqual(errors, []);
    await ctx.close();
  }
  // 7) Site güncellemesi algılanınca otomatik yenileme oturumu düşürmemeli.
  {
    const { ctx, page, errors } = await openSeeded(browser, { where: 'local' });
    await ctx.addInitScript(() => {
      const original = window.setInterval.bind(window);
      window.__autoReloadTicks = [];
      window.setInterval = (fn, ms, ...rest) => {
        if (ms === 120000 && !window.__autoReloadTicks.includes(fn)) window.__autoReloadTicks.push(fn);
        return original(fn, ms, ...rest);
      };
      window.__runAutoReloadTick = () => {
        const tick = window.__autoReloadTicks.find(fn => String(fn).includes('defter-sw-last'));
        if (!tick) throw new Error('auto reload tick bulunamadı');
        return tick();
      };
    });
    await page.route('**/sw.js*', route => route.fulfill({
      contentType: 'application/javascript',
      body: "const CACHE = 'alfa-v999-update';\nconst BUILD_ID = 'b999-site-update';\n"
    }));
    try {
      await page.goto(origin + '/?page=home', { waitUntil: 'domcontentloaded' });
      await waitAuthed(page);
      await page.locator('#user-badge').waitFor({ state: 'visible' });
      assert.equal(await page.evaluate(() => window.__autoReloadTicks.length > 0), true, 'otomatik yenileme zamanlayıcısı yakalanmalı');
      await page.evaluate(() => {
        window.__beforeUpdateReload = true;
        window.__runAutoReloadTick();
      });
      await page.waitForFunction(() => !window.__beforeUpdateReload, null, { timeout: 20000 });
      await waitAuthed(page);
      await page.locator('#user-badge').waitFor({ state: 'visible' });
      assert.equal(await page.evaluate(() => document.body.classList.contains('landed')), false, 'güncelleme yenilemesi landing ekranına düşürmemeli');
      assert.equal(await page.evaluate(() => sessionStorage.getItem('defter-sw-last')), 'b999-site-update');
      await page.evaluate(() => {
        window.__secondUpdateReload = true;
        window.__runAutoReloadTick();
      });
      await page.waitForTimeout(400);
      assert.equal(await page.evaluate(() => window.__secondUpdateReload), true, 'aynı güncelleme için ikinci kez yenilenmemeli');
      assert.deepEqual(errors, []);
    } finally {
      await ctx.close();
    }
  }
  // 8) Kota nedeniyle sessionStorage'a düşen taze oturum, "Beni hatırla" açıksa
  // localStorage'a geri taşınır; eski localStorage kopyası taze sanılmaz.
  {
    const { ctx, page, errors } = await openSeeded(browser, { quotaFallback: true });
    await page.goto(origin + '/?page=home', { waitUntil: 'domcontentloaded' });
    await waitAuthed(page);
    const stored = await page.evaluate(({ KEY }) => ({
      local: localStorage.getItem(KEY), session: sessionStorage.getItem(KEY),
      marker: sessionStorage.getItem('alfa-auth-quota-fallback:v1')
    }), { KEY });
    assert.match(stored.local, /fresh-refresh/, 'taze oturum kalıcı depoya taşınır');
    assert.equal(stored.session, null);
    assert.equal(stored.marker, null);
    assert.deepEqual(errors, []);
    await ctx.close();
  }
  console.log(JSON.stringify({ passed: true, sessionStorageRestored: true, localStorageRestored: true, legacyKeyCleaned: true, portfolioEditControlsVisible: true, oneSupabaseClientPerPage: true, embedPanesLocalOnly: true, siteUpdateKeepsSession: true, quotaFallbackRecovered: true }));
} finally { await browser.close(); }
