import test from 'node:test';
import assert from 'node:assert/strict';
import { makeBiasScheduledHandler } from '../lib/telegram-bias-scheduled.mjs';

test('scheduled BTC bias requires its own secret, uses Public Charts and claims each slot once', async t => {
  const keys = ['BIAS_CRON_SECRET', 'TG_BOT_TOKEN', 'SUPABASE_SERVICE_ROLE', 'TG_THREAD', 'BIAS_M2_EVIDENCE'];
  const old = Object.fromEntries(keys.map(key => [key, process.env[key]]));
  delete process.env.BIAS_M2_EVIDENCE;
  Object.assign(process.env, { BIAS_CRON_SECRET: 'unit-cron', TG_BOT_TOKEN: 'unit-bot', SUPABASE_SERVICE_ROLE: 'unit-store', TG_THREAD: '434' });
  t.after(() => { for (const key of keys) { if (old[key] === undefined) delete process.env[key]; else process.env[key] = old[key]; } });
  const claimed = new Set();
  let sends = 0, writes = 0, recordedState, failStore = false, instant = new Date('2026-12-06T06:00:00Z');
  const handler = makeBiasScheduledHandler({
    now: () => instant,
    request: async (url, opts) => {
      assert.ok(String(url).includes('/rest/v1/edu_shared'));
      writes++;
      if (failStore) return Response.json({}, { status: 503 });
      if (opts.method === 'POST') {
        const body = JSON.parse(opts.body);
        if (claimed.has(body.id)) return Response.json({}, { status: 409 });
        claimed.add(body.id); return Response.json([body]);
      }
      recordedState = JSON.parse(opts.body).data.state;
      return Response.json([]);
    },
    run: async opts => {
      sends++;
      assert.ok(['09:00', '16:00', '18:30'].includes(opts.slot));
      assert.deepEqual(opts.symbols, ['BTC']);
      assert.equal(opts.scan, true);
      assert.equal(opts.target.chat, '@alfatraderspublic');
      assert.equal(opts.target.thread, 4);
      return opts.slot === '09:00'
        ? { ok: true, sent: [{ symbol: 'BTC', messageId: 1 }] }
        : { ok: true, sent: [], skipped: [{ symbol: 'BTC', reason: 'm2_not_confirmed' }] };
    },
  });
  const call = async (secret, method = 'POST', query = {}) => {
    let status, body;
    const res = { setHeader() {}, status(n) { status = n; return this; }, json(data) { body = data; return this; } };
    await handler({ method, query, headers: { 'x-bias-cron-secret': secret } }, res);
    return { status, body };
  };
  assert.equal((await call('wrong')).status, 403);
  assert.equal((await call('ş'.repeat(9))).status, 403);
  assert.equal(writes, 0);
  const status = await call('unit-cron', 'GET', { status: '1' });
  assert.equal(status.body.ready, true);
  assert.equal(writes, 0);
  assert.equal((await call('unit-cron')).status, 200);
  assert.equal(recordedState, 'sent');
  assert.equal((await call('unit-cron')).body.skipped, 'already_claimed');
  assert.equal(sends, 1);
  instant = new Date('2026-12-06T13:00:00Z');
  assert.equal((await call('unit-cron')).status, 200);
  assert.equal(recordedState, 'skipped');
  assert.equal(sends, 2);
  instant = new Date('2026-12-06T15:32:00Z');
  assert.equal((await call('unit-cron')).status, 200);
  assert.equal((await call('unit-cron')).body.skipped, 'already_claimed');
  instant = new Date('2026-12-06T07:11:00Z');
  assert.equal((await call('unit-cron')).body.skipped, 'outside_slot');
  instant = new Date('2026-12-07T06:26:00Z');
  assert.equal((await call('unit-cron')).body.skipped, 'outside_slot');
  instant = new Date('2026-12-07T06:00:00Z'); failStore = true;
  assert.equal((await call('unit-cron')).status, 503);
  assert.equal(sends, 3, 'database claim failure must not send or duplicate a message');
});
