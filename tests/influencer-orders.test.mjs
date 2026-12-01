import test from 'node:test';
import assert from 'node:assert/strict';
import { influencerHandler as handler, INF_PACKAGE_PRICES } from '../api/ai.mjs';

const txid = 'a'.repeat(64);
async function call(req = {}) {
  let output;
  const res = { statusCode: 0, setHeader() {}, end(s) { output = JSON.parse(s); } };
  await handler({ method: 'GET', headers: { authorization: 'Bearer test' }, query: {}, ...req }, res);
  return { status: res.statusCode, body: output };
}
function fake(t, { admin = false, orders = [], storage = true } = {}) {
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (url, opts = {}) => {
    calls.push({ url, opts });
    if (url.includes('/auth/v1/user')) return Response.json({ id: '00000000-0000-0000-0000-000000000001', email: admin ? 'ahmetnuman20@gmail.com' : 'member@example.com' });
    if (url.includes('/rest/v1/')) {
      if (!storage) return Response.json({}, { status: 404 });
      if (opts.method === 'POST') return Response.json([{ id: '00000000-0000-0000-0000-000000000002', ...JSON.parse(opts.body) }]);
      if (opts.method === 'PATCH') return Response.json([{ id: 'updated' }]);
      return Response.json(orders);
    }
    if (url.includes('api.telegram.org')) return Response.json({ ok: true });
    throw new Error('Unexpected fetch');
  });
  for (const [key, value] of Object.entries({
    SUPABASE_SERVICE_ROLE: 'test', SITE_ADMIN_EMAILS: 'ahmetnuman20@gmail.com',
    TG_BOT_TOKEN: 'test', TG_ADMIN_CHAT_ID: '12345'
  })) {
    const old = process.env[key];
    process.env[key] = value;
    t.after(() => { if (old === undefined) delete process.env[key]; else process.env[key] = old; });
  }
  return calls;
}
test('anonymous requests are denied before database access', async () => {
  assert.equal((await call({ headers: {} })).status, 401);
});
test('private prices require login even when FX is unavailable', async t => {
  t.mock.method(globalThis, 'fetch', async url => url.includes('/auth/v1/user') ? Response.json({ id: 'fixture-owner', email: 'ahmetnuman20@gmail.com' }) : Response.json({}, { status: 503 }));
  assert.equal((await call({ headers: {}, query: { op: 'prices' } })).status, 401);
  const r = await call({ query: { op: 'prices' } });
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.prices, { video: 50, guided: 90, growth: 175 });
  assert.equal(r.body.currency, 'USDT');
  assert.equal(r.body.fx, null);
  assert.deepEqual(r.body.prices, INF_PACKAGE_PRICES);
});
test('public FX rejects malformed rates without inventing a TRY equivalent', async t => {
  t.mock.method(globalThis, 'fetch', async url => url.includes('/auth/v1/user') ? Response.json({ id: 'fixture-owner', email: 'ahmetnuman20@gmail.com' }) : Response.json({ base: 'USD', amount: 1, date: new Date().toISOString().slice(0, 10), rates: { TRY: -1 } }));
  const r = await call({ query: { op: 'prices' } });
  assert.equal(r.body.fx, null);
});
test('public prices include a dated source for valid FX estimates', async t => {
  const date = new Date().toISOString().slice(0, 10);
  t.mock.method(globalThis, 'fetch', async url => url.includes('/auth/v1/user') ? Response.json({ id: 'fixture-owner', email: 'ahmetnuman20@gmail.com' }) : Response.json({ base: 'USD', amount: 1, date, rates: { TRY: 50 } }));
  const r = await call({ query: { op: 'prices' } });
  assert.deepEqual(r.body.fx, { usdTry: 50, date, source: 'Frankfurter / ECB' });
  assert.equal(r.body.prices.video, 50);
});
test('premium member cannot read outline, list orders or approve payments', async t => {
  const calls = fake(t);
  assert.equal((await call({ query: { op: 'outline' } })).status, 403);
  assert.equal((await call({ query: { op: 'list' } })).status, 403);
  assert.equal((await call({ method: 'POST', body: { op: 'approve', id: '0'.repeat(36) } })).status, 403);
  assert.equal(calls.filter(c => c.url.includes('/rest/v1/')).length, 0);
});
test('admin alone receives private outline even before migration', async t => {
  fake(t, { admin: true, storage: false });
  const r = await call({ query: { op: 'outline' } });
  assert.equal(r.status, 200);
  assert.equal(r.body.outline.length, 10);
});
test('a non-owner pending payment never unlocks private content', async t => {
  fake(t, { orders: [{ status: 'pending' }] });
  assert.equal((await call()).status, 403);
});
test('even a non-owner approved payment no longer unlocks owner-only content', async t => {
  fake(t, { orders: [{ status: 'approved' }] });
  assert.equal((await call()).status, 403);
});
test('invalid txid or package is rejected, not sent to Telegram', async t => {
  const calls = fake(t, { admin: true });
  assert.equal((await call({ method: 'POST', body: { op: 'submit', package: 'video', txid: 'no' } })).status, 400);
  assert.equal((await call({ method: 'POST', body: { op: 'submit', package: '__proto__', txid } })).status, 400);
  assert.equal(calls.filter(c => c.url.includes('api.telegram.org')).length, 0);
});
test('valid request is persisted pending, notifies admin privately without topic fallback', async t => {
  const calls = fake(t, { admin: true });
  const r = await call({ method: 'POST', body: { op: 'submit', package: 'guided', txid, status: 'approved', user_id: 'attacker' } });
  assert.equal(r.status, 200);
  assert.equal(r.body.status, 'pending');
  const insert = JSON.parse(calls.find(c => c.opts.method === 'POST' && c.url.includes('/rest/v1/')).opts.body);
  assert.equal(insert.user_id, '00000000-0000-0000-0000-000000000001');
  assert.ok(!insert.status);
  const message = JSON.parse(calls.find(c => c.url.includes('api.telegram.org')).opts.body);
  assert.equal(message.chat_id, '12345');
  assert.ok(!message.message_thread_id);
  assert.match(message.text, /henüz doğrulanmadı/);
  assert.match(message.text, /90 USDT/);
});
test('storage failures do not falsely report payment success or notify admin', async t => {
  const calls = fake(t, { admin: true, storage: false });
  assert.equal((await call({ method: 'POST', body: { op: 'submit', package: 'video', txid } })).status, 503);
  assert.equal(calls.filter(c => c.url.includes('api.telegram.org')).length, 0);
});

test('legacy owner order flow remains intact while outsiders are denied before and after approval', async t => {
  const state = { orders: [] };
  const calls = [];
  const orderId = '00000000-0000-0000-0000-0000000000aa';
  const user = token => token === 'admin'
    ? { id: '00000000-0000-0000-0000-00000000000a', email: 'ahmetnuman20@gmail.com' }
    : { id: '00000000-0000-0000-0000-00000000000b', email: 'member@example.com' };

  t.mock.method(globalThis, 'fetch', async (url, opts = {}) => {
    const u = new URL(String(url));
    calls.push({ url: String(url), method: opts.method || 'GET', body: opts.body });
    if (u.hostname === 'api.frankfurter.dev') return Response.json({}, { status: 503 });
    if (u.pathname === '/auth/v1/user') {
      const token = /^Bearer (.+)$/i.exec(opts.headers?.authorization || opts.headers?.Authorization || '')?.[1];
      return token === 'admin' || token === 'member'
        ? Response.json(user(token)) : Response.json({}, { status: 401 });
    }
    if (u.pathname === '/rest/v1/influencer_orders') {
      if (opts.method === 'POST') {
        const body = JSON.parse(opts.body);
        const row = { id: orderId, user_id: body.user_id, email: body.email, package: body.package,
          txid: body.txid, status: 'pending', created_at: new Date().toISOString() };
        state.orders.push(row);
        return Response.json([row]);
      }
      if (opts.method === 'PATCH') {
        const id = String(u.searchParams.get('id') || '').replace(/^eq\./, '');
        const expected = String(u.searchParams.get('status') || '').replace(/^eq\./, '');
        const patch = JSON.parse(opts.body);
        const matched = state.orders.filter(o => o.id === id && o.status === expected);
        matched.forEach(o => Object.assign(o, patch));
        return Response.json(matched);
      }
      const owner = String(u.searchParams.get('user_id') || '').replace(/^eq\./, '');
      const rows = state.orders.filter(o => !owner || o.user_id === owner);
      const select = String(u.searchParams.get('select') || '');
      const projected = select === 'id,package,status,created_at'
        ? rows.map(({ id, package: pkg, status, created_at }) => ({ id, package: pkg, status, created_at }))
        : rows;
      return Response.json(projected);
    }
    if (u.hostname === 'api.telegram.org') return Response.json({ ok: true, result: { message_id: 1 } });
    throw new Error('unexpected fetch ' + url);
  });
  for (const [key, value] of Object.entries({
    SUPABASE_SERVICE_ROLE: 'test', SITE_ADMIN_EMAILS: 'ahmetnuman20@gmail.com',
    TG_BOT_TOKEN: 'test', TG_ADMIN_CHAT_ID: '12345',
  })) {
    const old = process.env[key];
    process.env[key] = value;
    t.after(() => { if (old === undefined) delete process.env[key]; else process.env[key] = old; });
  }
  const member = { authorization: 'Bearer member' };
  const admin = { authorization: 'Bearer admin' };

  const prices = await call({ headers: admin, query: { op: 'prices' } });
  assert.equal(prices.body.prices.guided, INF_PACKAGE_PRICES.guided);
  assert.equal(INF_PACKAGE_PRICES.guided, 90);

  const before = await call({ headers: member });
  assert.equal(before.status, 403);

  const submitted = await call({ method: 'POST', headers: admin,
    body: { op: 'submit', package: 'guided', txid, priceUsdt: 1, status: 'approved', user_id: 'attacker' } });
  assert.equal(submitted.status, 200);
  assert.equal(submitted.body.status, 'pending');
  const insert = JSON.parse(calls.find(c => c.method === 'POST' && c.url.includes('/rest/v1/influencer_orders')).body);
  assert.equal(insert.package, 'guided');
  assert.equal(insert.user_id, user('admin').id);
  assert.ok(!insert.priceUsdt && !insert.status, 'client price/status must never be persisted');

  const pending = await call({ headers: admin });
  assert.equal(pending.body.unlocked, true, 'owner access is independent of an order status');
  assert.equal(pending.body.orders[0].status, 'pending');
  assert.equal(pending.body.orders[0].priceUsdt, 90, 'history must carry the fixed package price');

  const list = await call({ headers: admin, query: { op: 'list' } });
  assert.equal(list.body.orders[0].email, 'ahmetnuman20@gmail.com');
  assert.equal(list.body.orders[0].priceUsdt, 90);
  const notice = JSON.parse(calls.find(c => c.url.includes('api.telegram.org')).body);
  assert.match(notice.text, /90 USDT/);

  const approved = await call({ method: 'POST', headers: admin, body: { op: 'approve', id: orderId } });
  assert.equal(approved.status, 200);
  assert.equal(approved.body.ok, true);

  assert.equal((await call({ headers: member })).status, 403);
  const after = await call({ headers: admin });
  assert.equal(after.body.unlocked, true);
  assert.equal(after.body.orders[0].status, 'approved');
  assert.equal(after.body.orders[0].priceUsdt, 90);
  assert.ok(!after.body.orders[0].txid, 'member history projection stays minimal');
});
