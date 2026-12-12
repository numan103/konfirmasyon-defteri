import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { join, resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { buildPushPayload } from '@block65/webcrypto-web-push';
import { runChartAlarms } from '../../lib/chart-alarm-service.mjs';

const arg = name => process.argv.find(value => value.startsWith(`--${name}=`))?.slice(name.length + 3);
const { chromium } = await import(pathToFileURL(resolve(arg('playwright') || 'node_modules/playwright/index.mjs')));
const origin = arg('url') || 'http://127.0.0.1:8787';
const owner = randomUUID();
// Incognito Chromium contexts do not establish a real push subscription.
const profile = await mkdtemp(join(tmpdir(), 'alfa-push-browser-'));
let context;
async function sendFromServer(subscription, publicKey, privateKey) {
  const { PGlite } = await import(pathToFileURL(process.env.ALFA_ALARM_PGLITE));
  const db = new PGlite();
  try {
    await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth;
      create table auth.users(id uuid primary key);
      create function auth.uid() returns uuid language sql stable as
        $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;`);
    await db.query('insert into auth.users values ($1)', [owner]);
    await db.exec(await readFile(new URL('../../supabase/site/041_chart_alarms.sql', import.meta.url), 'utf8'));
    await db.query("select set_config('request.jwt.claim.sub',$1,false)", [owner]);
    await db.exec('set role authenticated');
    await db.query('select public.chart_alarm_device($1,$2::jsonb)', [randomUUID(), JSON.stringify(subscription)]);
    await db.query('select public.chart_alarm_change($1::jsonb)', [JSON.stringify([{
      id: randomUUID(), action: 'save',
      config: { symbol: 'BTCUSDT', cond: 'above', repeat: 'once', price: 1, basePrice: 1, pct: 1, volume: 0, name: 'Sentetik alarm' }
    }])]);
    await db.exec('reset role; set role service_role');
    const rpc = async (name, args) => {
      const parameters = Object.entries(args);
      const placeholders = parameters.map(([arg], i) => `${arg} => $${i + 1}`);
      const result = await db.query(`select public.${name}(${placeholders.join(',')}) as value`,
        parameters.map(([, value]) => Array.isArray(value) ? JSON.stringify(value) : value));
      return result.rows.map(row => row.value);
    };
    let status;
    const result = await runChartAlarms({
      CHART_ALARMS_VAPID_SUBJECT: 'mailto:qa@example.com',
      CHART_ALARMS_VAPID_PUBLIC_KEY: publicKey, CHART_ALARMS_VAPID_PRIVATE_KEY: privateKey
    }, { rpc, quote: async () => ({ price: 100, at: Date.now() + 100 }),
      fetcher: async (...args) => { const response = await fetch(...args); status = response.status; return response; } });
    assert.deepEqual(result, { markets: 1, quotes: 1, deliveries: 1 });
    assert.ok(status >= 200 && status < 300, `Provider response ${status}`);
    await db.exec('reset role');
    const { id, message } = (await db.query('select id,message from public.chart_alarm_events')).rows[0];
    console.log(`Postgres + scheduled alarm runner → encrypted provider push (${status})`);
    return { id, owner, title: 'Sentetik alarm', body: message, url: '/alfa-charts.html?symbol=BTCUSDT' };
  } finally { await db.close(); }
}
try {
  context = await chromium.launchPersistentContext(profile, {
    executablePath: arg('chrome') || 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    permissions: ['notifications'], ignoreDefaultArgs: ['--disable-background-networking']
  });
  const chart = context.pages()[0] || await context.newPage();
  await chart.goto(`${origin}/alfa-charts.html`);
  await chart.evaluate(async owner => {
    await navigator.serviceWorker.register('/sw.js');
    const { active } = await navigator.serviceWorker.ready;
    const channel = new MessageChannel();
    const bound = new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('Service worker alarm binding timed out')), 5000);
      channel.port1.onmessage = () => { clearTimeout(timeout); resolve(); };
    });
    active.postMessage({ type: 'alfa-chart-alarm-bind', owner }, [channel.port2]);
    await bound;
  }, owner);
  const keys = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const publicKey = Buffer.from(await crypto.subtle.exportKey('raw', keys.publicKey)).toString('base64url');
  const privateKey = (await crypto.subtle.exportKey('jwk', keys.privateKey)).d;
  let subscription;
  try {
    subscription = await chart.evaluate(async key => {
      const registration = await navigator.serviceWorker.ready;
      return (await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key })).toJSON();
    }, publicKey);
  } catch (error) {
    console.log(`Provider subscription unavailable: ${error.message.split('\n')[0]}`);
  }
  const probe = await context.newPage();
  await probe.goto(`${origin}/robots.txt`);
  const session = await context.newCDPSession(probe);
  const registered = new Promise(resolve => {
    session.on('ServiceWorker.workerRegistrationUpdated', ({ registrations }) => {
      const registration = registrations.find(r => r.scopeURL === `${origin}/` && !r.isDeleted);
      if (registration) resolve(registration.registrationId);
    });
  });
  await session.send('ServiceWorker.enable');
  const registrationId = await registered;
  await chart.close();
  assert.ok(context.pages().every(tab => !tab.url().includes('/alfa-charts')));
  let event = { id: randomUUID(), owner, title: 'Sentetik alarm', body: 'Grafik sekmesi kapalı', url: '/alfa-charts.html?symbol=BTCUSDT' };
  const deliver = alarm => session.send('ServiceWorker.deliverPushMessage', {
    origin, registrationId, data: JSON.stringify(alarm)
  });
  if (subscription && process.env.ALFA_ALARM_PGLITE) {
    event = await sendFromServer(subscription, publicKey, privateKey);
  } else if (subscription) {
    const payload = await buildPushPayload({ data: JSON.stringify(event), options: { ttl: 120 } }, subscription,
      { subject: 'mailto:qa@example.com', publicKey, privateKey });
    const response = await fetch(subscription.endpoint, { ...payload, signal: AbortSignal.timeout(10000), redirect: 'error' });
    assert.ok(response.ok, `Provider response ${response.status}`);
    console.log(`Provider accepted encrypted Web Push (${response.status})`);
  } else {
    await deliver(event);
  }
  await probe.waitForFunction(async id => {
    const reg = await navigator.serviceWorker.getRegistration('/');
    return (await reg.getNotifications()).some(n => n.tag === `alfa-alarm-${id}`);
  }, event.id, { timeout: 25000 });
  await probe.waitForFunction(async id => !!(await caches.match(`/__alfa_alarm_delivered__/${id}`)), event.id);
  await probe.evaluate(async () => {
    const reg = await navigator.serviceWorker.getRegistration('/');
    for (const n of await reg.getNotifications()) n.close();
  });
  await deliver(event);
  await deliver({ ...event, id: randomUUID(), owner: randomUUID() });
  await probe.waitForTimeout(500);
  assert.equal(await probe.evaluate(async () => {
    const reg = await navigator.serviceWorker.getRegistration('/');
    return (await reg.getNotifications()).length;
  }), 0, 'a retry and a different account cannot show a second notification');
  console.log(`PASS background notification with chart closed, owner isolation and dedup (${subscription ? 'real provider delivery' : 'CDP push event'})`);
} finally {
  await context?.close();
  await rm(profile, { recursive: true, force: true, maxRetries: 2 });
}
