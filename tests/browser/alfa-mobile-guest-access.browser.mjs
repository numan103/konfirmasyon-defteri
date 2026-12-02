// Mobile staging access: clean guest chart, safe recovery from raw auth errors.
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';

const arg = key => process.argv.find(s => s.startsWith(`--${key}=`))?.slice(key.length + 3);
const { chromium, devices } = await import(pathToFileURL(arg('playwright')));
const base = arg('url') || 'http://127.0.0.1:8787';
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });

const mockSupabase = route => route.fulfill({ contentType: 'text/javascript', body: `
  window.supabase={createClient(){return {auth:{
    onAuthStateChange(){return {data:{subscription:{unsubscribe(){}}}}},
    async getSession(){return {data:{session:null}}},
    async signInWithPassword(){return {error:{message:'Invalid JWT'}}},
    async signUp(){return {error:{message:'Invalid JWT'}}},
    async resetPasswordForEmail(){return {error:{message:'Invalid JWT'}}},
    async resend(){return {error:{message:'Invalid JWT'}}},
    async updateUser(){return {error:{message:'Invalid JWT'}}}
  },async rpc(){return {data:[],error:null}},from(){const q=new Proxy({},{get(_,name){if(name==='then')return fn=>Promise.resolve({data:[],error:null}).then(fn);return ()=>q;}});return q}}}};
` });

const clean = await browser.newContext({ ...devices['iPhone 13'] });
const chart = await clean.newPage();
const cleanErrors = [];
chart.on('pageerror', error => cleanErrors.push(error.message));
await chart.goto(base + '/alfa-charts.html', { waitUntil: 'domcontentloaded' });
await chart.waitForFunction(() => !!document.getElementById('chart'), null, { timeout: 30000 });
await chart.waitForTimeout(1500);
assert.match(chart.url(), /\/alfa-charts(\.html)?/, 'clean phone must stay on the chart, not a login redirect');
assert.equal(await chart.locator('#chart').isVisible(), true, 'clean phone must see the chart immediately');
assert.equal(await chart.evaluate(() => window.__alfaDebug?.drawings?.context?.owner ?? 'guest'), 'guest');
assert.deepEqual(cleanErrors, []);
await clean.close();

const context = await browser.newContext({ ...devices['iPhone 13'] });
const page = await context.newPage();
const errors = [];
page.on('pageerror', error => errors.push(error.message));
await page.route(/cdn\.jsdelivr\.net\/npm\/@supabase\/supabase-js/, mockSupabase);
await page.route('**/auth/v1/**', route => route.fulfill({ status: 401, contentType: 'application/json', body: '{"message":"Invalid JWT"}' }));
await page.route('**/api/**', route => route.fulfill({ contentType: 'application/json', body: '{"ok":true,"admin":false,"tier":"free","status":"none","data":null,"summary":{"count":0},"orders":[],"posts":[],"reviews":[],"applications":[]}' }));
try {
  await page.goto(base + '/?page=home', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => typeof AUTH !== 'undefined' && AUTH.client && document.getElementById('landing').classList.contains('open'), null, { timeout: 30000 });
  await page.locator('#hero-login').click();
  await page.locator('#auth-gate.open').waitFor();
  await page.locator('#au-email').fill('fixture@example.invalid');
  await page.locator('#au-pass').fill('fixture-password');
  await page.locator('#au-submit').click();
  await page.waitForFunction(() => {
    const msg = document.getElementById('au-msg')?.textContent || '';
    return msg.length > 0 && !/Invalid JWT/i.test(msg);
  }, null, { timeout: 10000 });
  const message = (await page.locator('#au-msg').textContent()).trim();
  assert.doesNotMatch(message, /Invalid JWT/i, 'raw backend wording must not reach the user');
  assert.match(message, /doğrulanamadı|giriş yap|misafir/i, 'auth failure must explain the recovery path');
  assert.equal(await page.locator('#auth-guest').isVisible(), true, 'login gate must offer a guest path');
  assert.equal(await page.locator('#auth-guest').getAttribute('href'), '/alfa-charts.html');
  await page.locator('#auth-guest').click();
  await page.waitForFunction(() => !!document.getElementById('chart'), null, { timeout: 30000 });
  assert.match(page.url(), /\/alfa-charts(\.html)?/, 'guest CTA must open the anonymous chart');
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ passed: true, cleanGuest: true, safeAuthMessage: message }));
} finally {
  await context.close();
  await browser.close();
}
