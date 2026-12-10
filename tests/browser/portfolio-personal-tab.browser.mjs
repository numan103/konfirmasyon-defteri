// Personal portfolio regression: the "Portföyüm" tab must stay reachable and editable.
// Identity and API responses are local synthetic fixtures; nothing is written to a server.
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
const arg = key => process.argv.find(s => s.startsWith(`--${key}=`))?.slice(key.length + 3);
const { chromium } = await import(pathToFileURL(arg('playwright')));
const origin = arg('url') || 'http://127.0.0.1:8787';
const browser = await chromium.launch({ executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, serviceWorkers: 'block' });
const errors = [];
page.on('pageerror', e => errors.push(e.message));
await page.route('**/api/**', route => route.fulfill({ json: {
  ok: true, admin: false, tier: 'free', data: null, applications: [], entries: [], records: [], rows: [],
  prices: {}, items: [], positions: [], versions: [],
} }));
const signIn = () => page.evaluate(() => {
  siteIsAdmin = () => true; ap2IsMember = () => true; refUnlocked = () => true;
  AUTH.user = { id: 'synthetic-personal', email: 'fixture@example.test' };
  document.dispatchEvent(new Event('visibilitychange'));
  hideLanding(); hideGate();
  showPage('portfoy', true);
});
try {
  await page.goto(origin + '/?page=portfoy');
  await page.waitForFunction(() => !!window.AlfaMyPortfolio);
  await signIn();
  assert.equal(await page.locator('#ap2-tab-mine').isVisible(), true, 'Portföyüm sekmesi görünür olmalı');
  await page.locator('#ap2-tab-mine').click();
  assert.equal(await page.locator('#ap2-panel-mine').isVisible(), true, 'Portföyüm paneli açılır');
  assert.equal(await page.locator('#ap2-panel-alpha').isVisible(), false);
  assert.equal(await page.locator('#ap2-tab-mine').getAttribute('aria-selected'), 'true');
  assert.match(await page.locator('#mp-title').innerText(), /Portföyüm/);

  await page.locator('#mp-add').click();
  await page.locator('#mp-form').waitFor({ state: 'visible' });
  await page.locator('#mp-f-sym').fill('BTC');
  await page.locator('#mp-f-amount').fill('20000');
  await page.locator('#mp-f-cost').fill('40000');
  await page.locator('#mp-f-price').fill('42000');
  await page.locator('#mp-f-save').click();
  await page.waitForFunction(() => document.querySelectorAll('#mp-grid .ap2-card').length === 1);
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('alfa_my_portfolios_synthetic-personal')));
  const saved = stored.items[stored.active].positions[0];
  assert.equal(saved.symbol, 'BTC');
  assert.equal(saved.side, 'LONG');
  assert.ok(Math.abs(saved.qty - 0.5) < 1e-9, 'tutar / giriş fiyatı = adet');

  await page.reload();
  await page.waitForFunction(() => !!window.AlfaMyPortfolio);
  await signIn();
  await page.locator('#ap2-tab-mine').click();
  assert.equal(await page.locator('#mp-grid .ap2-card').count(), 1, 'cihazdaki portföy yeniden yüklenir');
  await page.locator('#ap2-tab-alpha').click();
  assert.equal(await page.locator('#ap2-panel-alpha').isVisible(), true, 'Alfa Portföy sekmesine dönülür');

  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ passed: true, personalTabVisible: true, addPosition: true, persistsLocally: true }));
} finally { await browser.close(); }
