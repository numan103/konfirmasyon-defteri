import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import test from 'node:test';
import { pushEndpoint, runChartAlarms } from '../lib/chart-alarm-service.mjs';
import { CloudChartAlarms } from '../assets/alfa-cloud-alarms.mjs';

test('browser accepts PostgREST no-content responses after saving alarms', async t => {
  t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 204 }));
  const session = { access_token: 'synthetic', user: { id: 'owner' } };
  const client = { supabaseUrl: 'https://example.invalid', supabaseKey: 'public', auth: { getSession: async () => ({ data: { session } }) } };
  assert.equal(await CloudChartAlarms.prototype.rpc.call({ getClient: () => client, getOwner: () => 'owner' },
    'chart_alarm_change', { p_changes: [] }), null);
});

test('scheduler requests each active market once and only delivers to an allowed push service', async () => {
  const now = Date.now(), quoted = [], calls = [], posted = [];
  const event = { id: '12345678-1234-1234-1234-123456789012', market: 'BTCUSDT', title: 'Alarm', message: 'Test' };
  const delivery = (endpoint, device) => ({ event, device, attempt: 1, subscription: { endpoint } });
  const rpc = async (name, args) => {
    calls.push([name, args]);
    if (name === 'chart_alarm_markets_due') return ['BTCUSDT', 'ETHUSDT', 'BTCUSDT', 'SOLUSDT', 'BINANCE:BTCUSDT', 'CRYPTOCAP:TOTAL'];
    if (name === 'chart_alarm_push_claim') return [
      delivery('https://fcm.googleapis.com/fcm/send/synthetic', 'one'),
      delivery('https://fcm.googleapis.com@127.0.0.1/private', 'two')
    ];
  };
  const result = await runChartAlarms({
    CHART_ALARMS_VAPID_SUBJECT: 'mailto:test@example.invalid',
    CHART_ALARMS_VAPID_PUBLIC_KEY: 'public', CHART_ALARMS_VAPID_PRIVATE_KEY: 'private'
  }, {
    now, rpc, quote: async market => {
      quoted.push(market);
      return { price: 100, at: market === 'SOLUSDT' ? now - 2_000_000 : now };
    },
    buildPush: async message => ({ method: 'POST', body: message.data }),
    fetcher: async (url, opts) => { posted.push([url, opts]); return new Response(null, { status: 201 }); }
  });
  assert.deepEqual(quoted, ['BTCUSDT', 'ETHUSDT', 'SOLUSDT']);
  assert.deepEqual(result, { markets: 5, quotes: 3, deliveries: 2 });
  assert.deepEqual(calls.filter(([name]) => name === 'chart_alarm_push_finish').map(([, args]) => args.p_status).sort(), [201, 400]);
  assert.equal(posted[0][1].redirect, 'error');
  assert.equal(posted.length, 1);
  assert.equal(pushEndpoint('https://web.push.apple.com/push/synthetic'), 'https://web.push.apple.com/push/synthetic');
  assert.equal(pushEndpoint('https://web.push.apple.com.evil.invalid/push'), null);
});

test('scheduler falls back to another free venue when the primary quote is blocked', async () => {
  const now = Date.now(), quoted = [], calls = [];
  const rpc = async (name, args) => {
    calls.push([name, args]);
    if (name === 'chart_alarm_markets_due') return ['BTCUSDT'];
  };
  const result = await runChartAlarms({}, {
    now, rpc,
    quote: async market => {
      quoted.push(market);
      if (market === 'BTCUSDT') throw new Error('upstream_http_403');
      return { price: 101, at: now };
    }
  });
  assert.deepEqual(quoted, ['BTCUSDT', 'BYBIT:BTCUSDT']);
  assert.deepEqual(result, { markets: 1, quotes: 1, deliveries: 0 });
  assert.deepEqual(calls.find(([name]) => name === 'chart_alarm_prices')[1],
    { p_quotes: [{ market: 'BTCUSDT', at: now, price: 101 }] });
});

test('scheduler falls back to the Kraken ticker when market adapters are blocked', async () => {
  const now = Date.now(), calls = [];
  const rpc = async (name, args) => {
    calls.push([name, args]);
    if (name === 'chart_alarm_markets_due') return ['BTCUSDT'];
  };
  const result = await runChartAlarms({}, {
    now, rpc, quote: async () => { throw new Error('blocked'); },
    fetcher: async url => String(url).includes('api.kraken.com')
      ? Response.json({ error: [], result: { XBTUSDT: { c: ['48000.5'] } } })
      : new Response(null, { status: 403 })
  });
  assert.deepEqual(result, { markets: 1, quotes: 1, deliveries: 0 });
  const prices = calls.find(([name]) => name === 'chart_alarm_prices')[1].p_quotes;
  assert.equal(prices.length, 1);
  assert.equal(prices[0].price, 48000.5);
  assert.ok(prices[0].at >= now);
});

test('scheduler never prices a perpetual alarm from a spot-only venue', async () => {
  const now = Date.now(), quoted = [], fetched = [], calls = [];
  const rpc = async (name, args) => {
    calls.push([name, args]);
    if (name === 'chart_alarm_markets_due') return ['BINANCE:BTCUSDT.P'];
  };
  const result = await runChartAlarms({}, {
    now, rpc,
    quote: async market => { quoted.push(market); throw new Error('blocked'); },
    fetcher: async url => { fetched.push(String(url)); return new Response(null, { status: 403 }); }
  });
  assert.deepEqual(quoted, ['BINANCE:BTCUSDT.P', 'BYBIT:BTCUSDT.P', 'OKX:BTCUSDT.P']);
  assert.deepEqual(fetched, []);
  assert.deepEqual(result, { markets: 1, quotes: 0, deliveries: 0 });
});

const pgPath = process.env.ALFA_ALARM_PGLITE;
test('Postgres migration isolates accounts and claims foreground vs background delivery atomically', { skip: !pgPath }, async () => {
  const { PGlite } = await import(pathToFileURL(pgPath));
  const db = new PGlite();
  const alice = '10000000-0000-0000-0000-000000000000', bob = '20000000-0000-0000-0000-000000000000';
  const device = '30000000-0000-0000-0000-000000000000', offline = '40000000-0000-0000-0000-000000000000';
  const rpc = async (name, args, casts) => {
    const refs = casts.map((cast, i) => `$${i + 1}::${cast}`).join(',');
    return (await db.query(`select public.${name}(${refs}) as value`, args)).rows.map(row => row.value);
  };
  const login = async id => {
    await db.exec('reset role; set role authenticated');
    await db.query("select set_config('request.jwt.claim.sub',$1,false)", [id]);
  };
  const save = changes => rpc('chart_alarm_change', [JSON.stringify(changes)], ['jsonb']);
  const snapshot = async (since = null, visible = false) =>
    (await rpc('chart_alarm_snapshot', [device, since, visible], ['uuid','timestamptz','boolean']))[0];
  const alarm = (id, cond, repeat = 'once') => ({ id, action: 'import', config: {
    symbol: 'BTCUSDT', cond, repeat, price: 100, basePrice: 100, pct: 1, volume: .5, name: 'Test'
  } });
  try {
    await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth;
      create table auth.users(id uuid primary key);
      create function auth.uid() returns uuid language sql stable as
        $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
      grant usage on schema auth to authenticated;`);
    await db.query('insert into auth.users values ($1),($2)', [alice,bob]);
    await db.exec(await readFile(new URL('../supabase/site/041_chart_alarms.sql', import.meta.url), 'utf8'));
    await login(alice);
    await save([alarm('legacy', 'crossAbove'), alarm('repeat', 'above', 'always')]);
    const sub = name => JSON.stringify({ endpoint: `https://fcm.googleapis.com/fcm/send/${name}`,
      keys: { p256dh: 'A'.repeat(87), auth: 'A'.repeat(22) } });
    await rpc('chart_alarm_device',[device,sub('foreground')],['uuid','jsonb']);
    await rpc('chart_alarm_device',[offline,sub('offline')],['uuid','jsonb']);
    const before = (await snapshot(null, true)).at;
    await assert.rejects(rpc('chart_alarm_markets_due',[6],['int']), /permission denied/);
    await login(bob);
    assert.equal((await db.query('select id from public.chart_alarms')).rows.length, 0);
    await save([alarm('legacy', 'below')]);
    await db.exec('reset role; set role service_role');
    assert.deepEqual(await rpc('chart_alarm_markets_due',[6],['int']), ['BTCUSDT']);
    assert.deepEqual(await rpc('chart_alarm_markets_due',[6],['int']), []);
    const sample = async (price, at) => rpc('chart_alarm_prices',[JSON.stringify([{ market: 'BTCUSDT', price, at }])],['jsonb']);
    const now = Date.now() + 100;
    await sample(90,now);
    await sample(110,now + 1);
    await sample(110,now + 1);
    const batch = await rpc('chart_alarm_push_claim',[6],['int']);
    assert.equal(batch.length, 2);
    assert.ok(batch.every(row => row.device === offline));
    await rpc('chart_alarm_push_finish',[batch[0].event.id,offline,1,201],['uuid','uuid','int','int']);
    assert.deepEqual(await rpc('chart_alarm_push_claim',[6],['int']), []);
    await login(alice);
    const after = await snapshot(before, true);
    assert.equal(after.events.length, 2);
    assert.equal((await snapshot(after.at,true)).events.length,0);
    assert.ok(after.alarms.every(row => row.count === 1));
    await save([{ id:'legacy', action:'delete', revision:1 }]);
    await save([alarm('legacy','above')]);
    assert.ok(!(await snapshot()).alarms.some(a => a.id === 'legacy'));
    await assert.rejects(save([{ id:'repeat', action:'pause', revision:0 }]), /revision conflict/);
    await save([{ id:'repeat', action:'pause', revision:1 }]);
    assert.equal((await snapshot()).alarms.find(a => a.id === 'repeat').enabled, false);
    await login(bob);
    assert.equal((await snapshot()).alarms.find(a => a.id === 'legacy').count, 1);
  } finally { await db.close(); }
});
