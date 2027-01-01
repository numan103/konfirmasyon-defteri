import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BTC_TF, validBtcLevels, computeBtcOutcome, runBtcOutcomeTracking, buildBtcResultCaption,
  recordBtcSignal, seedBtcSignals,
} from '../lib/telegram-bias-outcome.mjs';

const T0 = Date.UTC(2026, 11, 30, 12, 0, 0); // 15M aligned
const LONG = { dir: 'long', entry: 100, stop: 95, tp: 110, signalAt: T0 };
const SHORT = { dir: 'short', entry: 100, stop: 105, tp: 90, signalAt: T0 };

function makeStore(initial = {}) {
  const rows = new Map(Object.entries(initial).map(([id, data]) => [id, { id, data: { ...data } }]));
  const request = async (url, opts = {}) => {
    const method = opts.method || 'GET';
    const u = String(url);
    if (method === 'GET') {
      if (u.includes('id=like.btc_signal_'))
        return Response.json([...rows.values()].filter(r => r.id.startsWith('btc_signal_') && u.includes('select=id,data') ? true : true)
          .map(r => ({ id: r.id, data: r.data })));
      if (u.includes('id=like.btc_result_'))
        return Response.json([...rows.values()].filter(r => r.id.startsWith('btc_result_')).map(r => ({ id: r.id })));
      const m = /id=eq\.([^&]+)/.exec(u);
      if (m) { const r = rows.get(decodeURIComponent(m[1])); return Response.json(r ? [{ id: r.id, data: r.data }] : []); }
      return Response.json([]);
    }
    if (method === 'POST') {
      const body = JSON.parse(opts.body);
      const list = Array.isArray(body) ? body : [body];
      const ignore = String(opts.headers?.Prefer || '').includes('ignore-duplicates');
      if (!ignore && list.some(r => rows.has(r.id))) return Response.json({ message: 'dup' }, { status: 409 });
      for (const r of list) if (!rows.has(r.id)) rows.set(r.id, structuredClone(r));
      return Response.json(list);
    }
    if (method === 'PATCH') {
      const m = /id=eq\.([^&]+)/.exec(u);
      const r = rows.get(decodeURIComponent(m[1]));
      if (r) Object.assign(r, JSON.parse(opts.body));
      return Response.json(r ? [r] : []);
    }
    throw new Error('unexpected method ' + method);
  };
  return { rows, request };
}

function signalRow(messageId, levels, overrides = {}) {
  return { symbol: 'BTCUSDT', venue: 'Bybit', state: 'sent', status: 'tracking', thread: 4,
    messageId, kind: 'candidate', publishedAt: levels.signalAt, ...levels, ...overrides };
}

function fakePng() {
  return Buffer.concat([Buffer.from('iVBORw0KGgo=', 'base64'), Buffer.alloc(40000, 7)]);
}

function klinesFrom15(fifteen, oneMinuteByBar = {}) {
  return async (intervalMin, fromMs, toMs) => {
    if (intervalMin === 15) return fifteen.filter(b => b.at >= fromMs && b.at < toMs);
    const out = [];
    for (const [barAt, arr] of Object.entries(oneMinuteByBar)) {
      const base = Number(barAt);
      for (let i = 0; i < arr.length; i++) {
        const at = base + i * 60000;
        if (at >= fromMs && at < toMs) out.push({ at, ...arr[i] });
      }
    }
    return out.sort((a, b) => a.at - b.at);
  };
}

function flatBars(fromMs, toMs, mid = 97.5) {
  const out = [];
  for (let t = fromMs; t < toMs; t += BTC_TF) out.push({ at: t, o: mid, h: mid + 0.4, l: mid - 0.4, c: mid });
  return out;
}

test('validBtcLevels enforces direction-consistent 0.382 geometry', () => {
  assert.equal(validBtcLevels(LONG), true);
  assert.equal(validBtcLevels(SHORT), true);
  assert.equal(validBtcLevels({ dir: 'long', entry: 100, stop: 101, tp: 110 }), false);
  assert.equal(validBtcLevels({ dir: 'short', entry: 100, stop: 105, tp: 105 }), false);
  assert.equal(validBtcLevels({ dir: 'up', entry: 100, stop: 95, tp: 110 }), false);
});

test('computeBtcOutcome ignores unclosed bars and resolves 1M order on ambiguous bars', async () => {
  const nowMs = T0 + 3 * BTC_TF + 60000;
  // 1) TP on second 15M bar
  {
    const bars = [...flatBars(T0 - 145 * BTC_TF, T0),
      { at: T0, o: 99, h: 101, l: 99, c: 100.5 }, { at: T0 + BTC_TF, o: 100.5, h: 111, l: 100, c: 110.5 },
      { at: T0 + 2 * BTC_TF, o: 110, h: 500, l: 1, c: 110 }];
    const { outcome } = await computeBtcOutcome(LONG, nowMs, klinesFrom15(bars));
    assert.deepEqual(outcome, { state: 'tp', entryAt: T0, at: T0 + BTC_TF });
  }
  // 2) Still open after entry -> never published
  {
    const bars = [...flatBars(T0 - 145 * BTC_TF, T0), { at: T0, o: 99, h: 101, l: 99, c: 100.5 },
      ...flatBars(T0 + BTC_TF, nowMs, 102)];
    const { outcome } = await computeBtcOutcome(LONG, nowMs, klinesFrom15(bars));
    assert.equal(outcome.state, 'open');
  }
  // 3) Short invalidated before entry (3025 pattern): 15M bar exceeds stop without touching entry
  {
    const bars = [...flatBars(T0 - 145 * BTC_TF, T0), { at: T0, o: 101, h: 106, l: 100.2, c: 105.5 },
      { at: T0 + BTC_TF, o: 105, h: 106, l: 88, c: 89 }];
    const { outcome } = await computeBtcOutcome(SHORT, nowMs, klinesFrom15(bars));
    assert.equal(outcome.state, 'unfilled');
    assert.equal(outcome.reason, 'invalidated_before_entry');
    assert.equal(outcome.at, T0);
  }
  // 4) same_entry_bar ambiguity resolved by 1M to TP
  {
    const bars = [...flatBars(T0 - 145 * BTC_TF, T0), { at: T0, o: 99, h: 111, l: 99, c: 110 }];
    const m1 = Array.from({ length: 15 }, (_, i) => i < 5
      ? { h: 100.5, l: 99.5, o: 100, c: 100 }
      : i === 5 ? { h: 111, l: 99.6, o: 100, c: 110 } : { h: 110.5, l: 109, o: 110, c: 110 });
    const { outcome } = await computeBtcOutcome(LONG, nowMs, klinesFrom15(bars, { [T0]: m1 }));
    assert.equal(outcome.state, 'tp');
    assert.equal(outcome.entryAt, T0);
    assert.equal(outcome.at, T0); // mapped to the 15M bar open for chart lookup
    assert.equal(outcome.resolved1m, true);
  }
  // 5) Ambiguous on 1M too stays ambiguous and never claims
  {
    const bars = [...flatBars(T0 - 145 * BTC_TF, T0), { at: T0, o: 99, h: 111, l: 99, c: 110 }];
    const m1 = Array.from({ length: 15 }, () => ({ h: 111, l: 94, o: 100, c: 100 }));
    const { outcome } = await computeBtcOutcome(LONG, nowMs, klinesFrom15(bars, { [T0]: m1 }));
    assert.deepEqual(outcome, { state: 'ambiguous', reason: 'one_minute_both_levels' });
  }
  // 6) Incomplete 15M series throws rather than guessing
  {
    const bars = [...flatBars(T0 - 145 * BTC_TF, T0).filter((_, i) => i !== 20),
      ...flatBars(T0, nowMs)];
    await assert.rejects(() => computeBtcOutcome(LONG, nowMs, klinesFrom15(bars)), /incomplete_15m_history/);
  }
});

test('runBtcOutcomeTracking sends TP/STOP once with canonical receipt and never retries uncertain sends', async () => {
  const nowMs = T0 + 4 * BTC_TF;
  const tpBars = [...flatBars(T0 - 145 * BTC_TF, T0),
    { at: T0, o: 99, h: 101, l: 99, c: 100.5 }, { at: T0 + BTC_TF, o: 100.5, h: 111, l: 100, c: 110.5 },
    { at: T0 + 2 * BTC_TF, ...flatBars(T0 + 2 * BTC_TF, T0 + 3 * BTC_TF)[0] }];
  const store = makeStore({
    btc_signal_3001: signalRow(3001, LONG),
    btc_signal_3002: signalRow(3002, { ...LONG, signalAt: T0 + 2 * BTC_TF }),
    btc_signal_3003: signalRow(3003, { ...LONG }, { status: 'archived' }),
    btc_signal_3004: signalRow(3004, { dir: 'short', entry: 48369.03, stop: 47891.8, tp: 49562.1, signalAt: T0 }),
  });
  // 3004 has invalid short geometry -> filtered out by validBtcLevels
  const sends = [];
  const summary = await runBtcOutcomeTracking({
    nowMs, base: 'https://mock.local', headers: { apikey: 'k' }, request: store.request,
    loadKlines: klinesFrom15(tpBars), renderPng: () => fakePng(),
    sendPhoto: async (buf, caption, chat, thread, opts) => {
      sends.push({ caption, chat, thread, opts });
      return { ok: true, result: { message_id: 3100 + sends.length, message_thread_id: 4,
        chat: { username: 'alfatraderspublic' }, photo: [{}], reply_to_message: { message_id: opts.replyTo } } };
    },
  });
  assert.equal(summary.ok, true);
  assert.deepEqual(summary.errors, []);
  assert.equal(sends.length, 1, 'only filled TP setup 3001 sends; open 3002 and archived 3003 stay silent');
  assert.equal(sends[0].chat, '@alfatraderspublic');
  assert.equal(sends[0].thread, 4);
  assert.equal(sends[0].opts.replyTo, 3001);
  assert.match(sends[0].caption, /^BTCUSDT \| TP oldu · \+2,00R · /);
  assert.match(sends[0].caption, /t\.me\/alfatraderspublic\/4\/3001/);
  assert.match(sends[0].caption, /Takip senaryosu sonucu/);
  assert.equal(store.rows.get('btc_result_3001').data.state, 'sent');
  assert.equal(store.rows.get('btc_signal_3001').data.status, 'tp');
  assert.equal(store.rows.get('btc_signal_3002').data.status, 'tracking');

  // Second cron tick sends nothing new.
  const again = await runBtcOutcomeTracking({
    nowMs: nowMs + BTC_TF, base: 'https://mock.local', headers: { apikey: 'k' }, request: store.request,
    loadKlines: klinesFrom15(tpBars), renderPng: () => fakePng(),
    sendPhoto: async () => { throw new Error('must not send twice'); },
  });
  assert.equal(again.checked, 1); // only still-open 3002 remains under tracking
  assert.equal(again.sent.length, 0);

  // Uncertain Telegram acknowledgement locks the claim and never retries.
  const store2 = makeStore({ btc_signal_3005: signalRow(3005, LONG) });
  let uncertainSends = 0;
  const opts2 = {
    nowMs, base: 'https://mock.local', headers: { apikey: 'k' }, request: store2.request,
    loadKlines: klinesFrom15(tpBars), renderPng: () => fakePng(),
    sendPhoto: async () => { uncertainSends++; return { ok: false, http: 502 }; },
  };
  const first = await runBtcOutcomeTracking(opts2);
  assert.deepEqual(first.uncertain, [3005]);
  assert.equal(store2.rows.get('btc_result_3005').data.state, 'uncertain');
  const second = await runBtcOutcomeTracking(opts2);
  assert.equal(second.checked, 0);
  assert.equal(uncertainSends, 1);
});

test('unfilled terminal outcomes are recorded without TP/STOP posts and 14-day expiry retires old setups', async () => {
  const nowMs = T0 + 4 * BTC_TF;
  const unfilledBars = [...flatBars(T0 - 145 * BTC_TF, T0),
    { at: T0, o: 101, h: 106, l: 100.2, c: 105.5 }, { at: T0 + BTC_TF, o: 105, h: 106, l: 88, c: 89 }];
  const store = makeStore({
    btc_signal_3010: signalRow(3010, SHORT),
    btc_signal_3011: signalRow(3011, LONG, { publishedAt: nowMs - 15 * 86400000 }),
  });
  const out = await runBtcOutcomeTracking({
    nowMs, base: 'https://mock.local', headers: { apikey: 'k' }, request: store.request,
    loadKlines: klinesFrom15(unfilledBars), renderPng: () => fakePng(),
    sendPhoto: async () => { throw new Error('unfilled must not send a TP/STOP photo'); },
  });
  assert.equal(out.ok, true);
  assert.deepEqual(out.unfilled, [3010]);
  assert.deepEqual(out.expired, [3011]);
  assert.equal(store.rows.get('btc_signal_3010').data.status, 'unfilled');
  assert.equal(store.rows.has('btc_result_3010'), false);
  assert.equal(store.rows.get('btc_signal_3011').data.status, 'expired');
});

test('recordBtcSignal and seedBtcSignals validate payloads and use ignore-duplicates', async () => {
  const store = makeStore();
  const bad = await recordBtcSignal({ ...LONG, messageId: 0 }, { request: store.request });
  assert.equal(bad.ok, false);
  const ok = await recordBtcSignal({ ...LONG, messageId: 3100 }, {
    request: async (url, opts) => {
      assert.equal(opts.headers.Prefer, 'resolution=ignore-duplicates');
      return store.request(url, opts);
    },
    env: { SUPABASE_SERVICE_ROLE: 'test-key' }, nowMs: T0 + 1000,
  });
  assert.equal(ok.ok, true);
  assert.equal(store.rows.get('btc_signal_3100').data.status, 'tracking');
  await assert.rejects(() => seedBtcSignals([{ ...LONG, messageId: -1 }], {
    request: store.request, base: 'https://mock.local', headers: { apikey: 'k' }, nowMs: T0 + 1000,
  }), /invalid_seed_signal/);
});


