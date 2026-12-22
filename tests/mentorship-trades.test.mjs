import test from 'node:test';
import assert from 'node:assert/strict';
import handler, { parseMentorResults, resultRecords, postRecords, isMentorMessage, sealTrade, openTrade, ingestMentorUpdate, parseMentorWidget, saveMentorResult, publishMentorResults, mentorDailyPick } from '../lib/mentorship-trades.mjs';
import { memberPurchaseId, sealRecord } from '../lib/education-crm.mjs';
import { classifyMentorPost, cleanMentorText, mentorDescription, completedMentorResults, publicMentorResults, mentorResultSummary } from '../assets/mentor-feed-model.mjs';
import { signedR } from '../assets/mentor-curve.mjs';
import webhook from '../lib/telegram-webhook.mjs';
const msg = overrides => ({
  message_id: 946, date: 1795019005, message_thread_id: 6,
  chat: { id: -1004496172434, username: 'alfakasim', type: 'supergroup' },
  from: { id: 12345, username: 'traderahmetd' }, text: 'BTC +2.3R',
  reply_to_message: { message_id: 889, date: 1794933244, from: { id: 12345, username: 'traderahmetd' },
    text: 'BTC işlem', photo: [{ file_id: 'original', file_size: 1000 }] }, ...overrides,
});
function fixture(t) {
  t.mock.method(Date, 'now', () => Date.parse('2026-11-20T12:00:00Z'));
  const before = {};
  for (const [name, value] of Object.entries({ SUPABASE_SERVICE_ROLE: 'unit-test-service-key', TELEGRAM_WEBHOOK_SECRET: 'test-webhook', TG_BOT_TOKEN: 'unit-token' })) {
    before[name] = process.env[name]; process.env[name] = value;
  }
  t.after(() => { for (const [name, value] of Object.entries(before)) { if (value === undefined) delete process.env[name]; else process.env[name] = value; } });
  const rows = new Map(), calls = []; let conflict = false, outage = false, verified = true;
  let hook = { url: '', allowed_updates: [], pending_update_count: 0 };
  t.mock.method(globalThis, 'fetch', async (url, options = {}) => {
    const u = new URL(url), method = options.method || 'GET'; calls.push({ url, method, options });
    if (u.hostname === 'api.telegram.org') {
      const name = u.pathname.split('/').at(-1);
      const results = { getMe: { id: 1, username: 'synthetic_bot' }, getChat: { id: -1001, title: 'Synthetic' },
        getChatMember: { status: 'administrator' }, getWebhookInfo: hook };
      if (!(name in results)) throw new Error('Unexpected Telegram method');
      return Response.json({ ok: true, result: results[name] });
    }
    if (u.pathname === '/auth/v1/user') {
      const token = options.headers.Authorization;
      if (token === 'Bearer admin') return Response.json({ id: 'admin-id', email: 'ahmetnuman20@gmail.com' });
      if (token === 'Bearer member') return Response.json({ id: 'member-id', email: 'member@example.com' });
      return Response.json({}, { status: 401 });
    }
    if (u.pathname === '/rest/v1/site_access') return Response.json(verified ? [{ status: 'verified' }] : [], { status: outage ? 404 : 200 });
    if (u.pathname === '/rest/v1/edu_shared') {
      assert.equal(options.headers.apikey, 'unit-test-service-key');
      if (outage) return Response.json({}, { status: 503 });
      const query = u.searchParams.get('id'), id = query?.replace(/^eq\./, '');
      if (method === 'GET') return Response.json(query?.startsWith('like.') ? [...rows.values()].filter(row => row.id.startsWith(query.slice(5).replace(/[*%]$/, ''))) : rows.has(id) ? [rows.get(id)] : []);
      const body = JSON.parse(options.body);
      if (method === 'POST') {
        if (rows.has(body.id) && u.searchParams.get('on_conflict') !== 'id') return Response.json({}, { status: 409 });
        rows.set(body.id, body); return Response.json([body]);
      }
      const old = rows.get(id), rev = u.searchParams.get('updated_at')?.replace(/^eq\./, '');
      if (conflict || !old || old.updated_at !== rev) return Response.json([]);
      const next = { ...old, ...body }; rows.set(id, next); return Response.json([next]);
    }
    throw new Error('Unexpected network: ' + u.hostname + u.pathname);
  });
  async function request(token = '', query = {}, body) {
    let data;
    const h = {}, res = { statusCode: 200, setHeader(k,v) { h[k] = v; }, status(n) { this.statusCode = n; return this; }, json(d) { data = d; return this; }, end(d) { data = d; } };
    await handler({ method: body ? 'POST' : 'GET', headers: token ? { authorization: 'Bearer ' + token } : {}, query, body }, res);
    return { status: res.statusCode, data, headers: h };
  }
  // 'member' tokenı varsayılan olarak fonu onaylanmış üyedir; f.funded(false|'cash')
  // ile günlük sınıra düşürülebilir. CRM kaydı aynı edu_shared tablosunda saklanır.
  function funded(mode = 'breakout') {
    const id = memberPurchaseId('member-id', 'video', mode === 'cash' ? 'cash' : 'breakout');
    rows.delete(memberPurchaseId('member-id', 'video', 'breakout'));
    rows.delete(memberPurchaseId('member-id', 'video', 'cash'));
    if (!mode) return;
    const record = mode === 'cash'
      ? { memberId: 'member-id', contact: 'member@example.com', plan: 'video', route: 'cash', stage: 'verified', evidence: { kind: 'trc20', txid: 'a'.repeat(64) } }
      : { memberId: 'member-id', contact: 'member@example.com', plan: 'video', route: 'breakout', stage: 'verified', firstPurchaseConfirmed: true, evidence: { kind: 'breakout', accountSize: '10K', accountType: 'classic', accountDescription: '10K classic', requestedAccountSize: '10K' } };
    rows.set(id, { id, data: sealRecord(id, record) });
  }
  funded();
  return { rows, calls, request, funded, hook: value => { hook = value; }, conflict: value => { conflict = value; }, outage: value => { outage = value; }, verified: value => { verified = value; } };
}
test('explicit BTC TP annotations are results but bare TP or planned targets never invent R', () => {
  for (const text of ['BTC +2R TP', 'BTC +2R tp oldu', 'BTC TP +2R', 'BTC tp oldu +2R']) {
    assert.deepEqual(parseMentorResults(text), [{ coin: 'BTC', r: 2 }], text);
    assert.equal(resultRecords(msg({ text }))[0]?.r, 2, text);
  }
  for (const text of ['BTC TP oldu', 'BTC TP +2R hedef', 'BTC +2R TP hedef', 'BTC TP -1R', 'BTC belki +2R']) {
    assert.deepEqual(parseMentorResults(text), [], text);
  }
});
test('BTC photo-caption result replying to its original chart reaches feed and cumulative projection', async t => {
  const f = fixture(t);
  t.mock.method(Date, 'now', () => Date.parse('2026-12-05T12:00:00Z'));
  const update = { message: msg({ message_id: 1592, date: Date.parse('2026-12-04T17:54:19Z') / 1000, text: undefined, caption: 'BTC +1R',
    photo: [{ file_id: 'synthetic-after', file_size: 1000 }],
    reply_to_message: { message_id: 1564, date: Date.parse('2026-12-04T09:59:09Z') / 1000,
      from: { id: 12345, username: 'traderahmetd' }, caption: 'Btc',
      photo: [{ file_id: 'synthetic-before', file_size: 1000 }] } }) };
  const result = await ingestMentorUpdate(update);
  assert.equal(result.count, 1);
  const feed = await f.request('admin');
  assert.equal(feed.data.records.length, 1);
  assert.equal(feed.data.records[0].r, 1);
  assert.equal(feed.data.records[0].rootId, 1564);
  assert.equal(feed.data.records[0].imageCount, 2);
  const summary = await f.request('', { summary: '1' });
  assert.equal(summary.data.summary.netR, 0.88);
  assert.equal(summary.data.summary.count, 1);
});
test('all history is the default and month filters preserve the net all-time curve', async t => {
  const f = fixture(t);
  const now = Date.parse('2026-12-05T12:00:00Z');
  t.mock.method(Date, 'now', () => now);
  for (const [message_id, days, text] of [[100, 30, 'BTC +3R'], [200, 14, 'BTC -1R'], [300, 1, 'BTC +1R']]) {
    await ingestMentorUpdate({ message: msg({ message_id, date: now / 1000 - days * 86400, text,
      reply_to_message: { ...msg().reply_to_message, message_id: message_id - 1 } }) });
  }
  for (const token of ['admin', 'member']) {
    for (const query of [{}, { results: '1' }]) {
      const out = await f.request(token, query);
      assert.equal(out.status, 200);
      assert.equal(out.data.month, 'all');
      assert.deepEqual(out.data.months, ['2026-12', '2026-11']);
      assert.deepEqual(out.data.records.map(record => record.r), [1, -1, 3]);
      assert.equal(out.data.summary.netR, 2.64);
      assert.equal(out.data.summary.count, 3);
      assert.equal(out.data.allTimeSummary.grossR, 3);
      assert.equal(out.data.allTimeSummary.count, 3);
      assert.equal(out.data.more, false);
      assert.deepEqual(out.data.monthly, [
        { month: '2026-12', netR: 0.88, count: 1, wins: 1, losses: 0, flat: 0 },
        { month: '2026-11', netR: 1.76, count: 2, wins: 1, losses: 1, flat: 0 },
      ], 'ay ay net R özeti');
    }
    const november = await f.request(token, { month: '2026-11' });
    assert.equal(november.status, 200);
    assert.deepEqual(november.data.records.map(record => record.r), [-1, 3], 'past month trades stay visible as proof');
    assert.equal(november.data.summary.netR, 1.76);
    assert.equal(november.data.allTimeSummary.netR, 2.64);
    const all = await f.request(token, { month: 'all' });
    assert.deepEqual(all.data.records.map(record => record.r), [1, -1, 3]);
    assert.equal(all.data.summary.netR, 2.64);
    const invalid = await f.request(token, { month: '2026-13' });
    assert.equal(invalid.status, 400);
    assert.equal(invalid.data.error, 'invalid_month');
  }
  assert.equal([...f.rows.keys()].filter(id => id.startsWith('mentortrade_')).length, 3, 'archive must not delete source records');
  const summary = await f.request('', { summary: '1' });
  assert.equal(summary.data.summary.netR, 2.64);
});
test('bot status never calls a foreign webhook connected and exposes delivery blockers', async t => {
  const f = fixture(t);
  f.hook({ url: 'https://other.example/api/telegram-webhook', allowed_updates: ['message'],
    pending_update_count: 7, last_error_date: 1796400000, last_error_message: 'synthetic error' });
  const out = await f.request('admin', {}, { op: 'status' });
  assert.equal(out.status, 200);
  assert.equal(out.data.connected, false);
  assert.equal(out.data.webhookConflict, true);
  assert.equal(out.data.messagesEnabled, true);
  assert.equal(out.data.editsEnabled, false);
  assert.equal(out.data.pendingUpdates, 7);
  assert.equal(out.data.lastDeliveryErrorAt, 1796400000);
  assert.equal(JSON.stringify(out.data).includes('other.example'), false, 'do not leak webhook URLs');
  assert.equal(JSON.stringify(out.data).includes('synthetic error'), false, 'do not leak raw Telegram error descriptions');
});
test('trusted skipped messages have a durable admin-only receipt instead of disappearing silently', async t => {
  const f = fixture(t);
  const outcome = await ingestMentorUpdate({ message: msg({ text: 'BTC TP oldu', reply_to_message: undefined }) });
  assert.equal(outcome.handled, false);
  const raw = f.rows.get('mentor_ingest_status');
  assert.ok(raw, 'record why an eligible source update was not published');
  assert.equal(raw.data.enc, 'mt1');
  const out = await f.request('admin', {}, { op: 'status' });
  assert.equal(out.data.lastIngest.messageId, 946);
  assert.equal(out.data.lastIngest.reason, 'missing_chart');
  assert.equal(out.data.lastIngest.count, 0);
  assert.equal(JSON.stringify(out.data.lastIngest).includes('BTC TP oldu'), false);
  const member = await f.request('member', {}, { op: 'status' });
  assert.equal(member.status, 403);
  const summary = await f.request('', { summary: '1' });
  assert.equal(JSON.stringify(summary.data).includes('lastIngest'), false);
});
test('saved TP receipts expose the processed result count and untrusted sources do not overwrite them', async t => {
  const f = fixture(t);
  await ingestMentorUpdate({ message: msg({ text: 'BTC +2R TP' }) });
  await ingestMentorUpdate({ message: msg({ message_id: 947, from: { id: 8, username: 'someone' } }) });
  const out = await f.request('admin', {}, { op: 'status' });
  assert.equal(out.data.lastIngest.messageId, 946);
  assert.equal(out.data.lastIngest.reason, 'result_saved');
  assert.equal(out.data.lastIngest.count, 1);
  const publicRows = [...f.rows.keys()].filter(id => id.startsWith('mentortrade_'));
  assert.equal(publicRows.length, 1);
});
test('explicit result lines support signed decimals and multiple symbols without manufacturing target outcomes', () => {
  assert.deepEqual(parseMentorResults('BTC +2.3R\nGOLD +2R\nnzdcad +2,8r\nTebrikler.'), [{ coin: 'BTC', r: 2.3 }, { coin: 'GOLD', r: 2 }, { coin: 'NZDCAD', r: 2.8 }]);
  assert.deepEqual(parseMentorResults('BTC -1R'), [{ coin: 'BTC', r: -1 }]);
  assert.deepEqual(parseMentorResults('GOLD -1R 0.001'), [{ coin: 'GOLD', r: -1 }], 'stray 0.001 is not a result');
  assert.deepEqual(parseMentorResults('BTC +2.002R ✅'), [{ coin: 'BTC', r: 2 }], '2.002 küsüratı +2 olur');
  assert.deepEqual(parseMentorResults('BTC +2R 0.002'), [{ coin: 'BTC', r: 2 }]);
  for (const value of ['BTC +2R hedef', 'BTC hedef 3R', 'BTC 2R', 'RR 1:3', 'BTC +2R\nBTC -1R']) assert.deepEqual(parseMentorResults(value), []);
});
test('R labels drop floating-point crumbs but keep real one-decimal results', () => {
  assert.equal(signedR(1.001), '+1R');
  assert.equal(signedR(23.001), '+23R');
  assert.equal(signedR(-1.001), '-1R');
  assert.equal(signedR(0.001), '0R');
  assert.equal(signedR(2.3), '+2,3R');
  assert.equal(signedR(2.35), '+2,35R');
  assert.equal(signedR(-2.3), '-2,3R');
});
test('cumulative summary subtracts a fee even on flat trades and retains hundredths', () => {
  const [base] = resultRecords(msg());
  const summary = mentorResultSummary([
    { ...base, id: 'art-a', r: 1.001, date: base.date },
    { ...base, id: 'art-b', r: 2.004, date: base.date },
    { ...base, id: 'art-c', r: -0.003, date: base.date },
  ]);
  assert.equal(summary.grossR, 3);
  assert.equal(summary.commissionR, 0.36);
  assert.equal(summary.netR, 2.64);
  assert.equal(summary.count, 3);
  assert.deepEqual(summary.series.map(point => point.cumulativeR), [2.64]);
});
test('only the exact mentorship author and topic are eligible; Public and forwarded/member messages are ignored', () => {
  assert.equal(isMentorMessage(msg()), true);
  for (const changes of [
    { message_thread_id: 7 }, { chat: { username: 'alfatraderspublic', type: 'supergroup' } },
    { from: { id: 7, username: 'someone', first_name: 'Trader Ahmet' } },
    { sender_chat: { id: 123 } }, { forward_origin: { type: 'user' } }, { forward_date: 123 },
  ]) assert.equal(isMentorMessage(msg(changes)), false);
});
test('reply image and signed R become one deterministic result, without invented direction/price/profit', () => {
  const [row] = resultRecords(msg());
  assert.equal(row.coin, 'BTC'); assert.equal(row.r, 2.3); assert.equal(row.rootId, 889);
  assert.equal(row.originalPhotoId, 'original'); assert.equal(row.needsReview, false);
  assert.equal(row.id, resultRecords(msg())[0].id);
  assert.equal(Object.hasOwn(row, 'entry'), false); assert.equal(Object.hasOwn(row, 'profit'), false);
});
test('a multi-coin summary does not attach one coin chart to every result', () => {
  const records = resultRecords(msg({ text: 'BTC +2.3R\nGOLD +2R\nnzdcad +2.8r' }));
  assert.equal(records.length, 3); assert.equal(records[0].needsReview, false);
  assert.equal(records[1].needsReview, true); assert.equal(records[1].originalPhotoId, '');
  assert.equal(records[2].needsReview, true);
  const [standalone] = resultRecords(msg({ reply_to_message: undefined, photo: [{ file_id: 'standalone', file_size: 1000 }] }));
  assert.equal(standalone.needsReview, true);
});
test('a result that names only its pair links the nearest earlier chart of the same pair', async t => {
  const f = fixture(t);
  await ingestMentorUpdate({ message: msg({ message_id: 700, date: 1794000000, text: 'BTC short girdim',
    reply_to_message: undefined, photo: [{ file_id: 'before-btc', file_size: 1000 }] }) });
  await ingestMentorUpdate({ message: msg({ message_id: 946, date: 1795019005, text: 'BTC +2.3R',
    reply_to_message: undefined, photo: [{ file_id: 'after-btc', file_size: 1000 }] }) });
  const stored = [...f.rows.values()].filter(row => row.id.startsWith('mentortrade_'))
    .map(row => openTrade(row.id, row.data)).filter(record => record.category === 'result');
  assert.equal(stored.length, 1);
  assert.equal(stored[0].originalPhotoId, 'before-btc');
  assert.equal(stored[0].photoId, 'after-btc');
  assert.equal(stored[0].needsReview, false);
  assert.equal(stored[0].rootId, 700);
  assert.equal(stored[0].pairMatched, true);
  f.verified(false);
  const list = await f.request('member', { results: '1' });
  assert.equal(list.data.records.find(record => record.id === stored[0].id).imageCount, 2);
});

test('pair-name fallback never crosses pairs or reuses one chart for two results', async t => {
  const f = fixture(t);
  await ingestMentorUpdate({ message: msg({ message_id: 710, date: 1794000000, text: 'ETH long girdim',
    reply_to_message: undefined, photo: [{ file_id: 'before-eth', file_size: 1000 }] }) });
  await ingestMentorUpdate({ message: msg({ message_id: 711, date: 1794000100, text: 'BTC long girdim',
    reply_to_message: undefined, photo: [{ file_id: 'before-btc', file_size: 1000 }] }) });
  await ingestMentorUpdate({ message: msg({ message_id: 946, date: 1795019005, text: 'BTC +2.3R',
    reply_to_message: undefined, photo: [{ file_id: 'after-1', file_size: 1000 }] }) });
  await ingestMentorUpdate({ message: msg({ message_id: 947, date: 1795019105, text: 'BTC -1R',
    reply_to_message: undefined, photo: [{ file_id: 'after-2', file_size: 1000 }] }) });
  const results = [...f.rows.values()].filter(row => row.id.startsWith('mentortrade_'))
    .map(row => openTrade(row.id, row.data)).filter(record => record.category === 'result');
  const first = results.find(record => record.messageId === 946);
  const second = results.find(record => record.messageId === 947);
  assert.equal(first.originalPhotoId, 'before-btc');
  assert.equal(first.needsReview, false);
  assert.equal(second.originalPhotoId, '');
  assert.equal(second.needsReview, true, 'a used chart is not attached to a second result');
});

test('a result that replies to a non-chart post is not re-linked to an older chart by name', async t => {
  const f = fixture(t);
  await ingestMentorUpdate({ message: msg({ message_id: 720, date: 1794000000, text: 'BTC short girdim',
    reply_to_message: undefined, photo: [{ file_id: 'before-btc', file_size: 1000 }] }) });
  await ingestMentorUpdate({ message: msg({ message_id: 947, date: 1795019105, text: 'BTC +2.3R',
    reply_to_message: { message_id: 721, date: 1794003600, from: { id: 12345, username: 'traderahmetd' },
      text: 'Bu işlemde grafik paylaşmadım' }, photo: [{ file_id: 'after-btc', file_size: 1000 }] }) });
  const result = [...f.rows.values()].filter(row => row.id.startsWith('mentortrade_'))
    .map(row => openTrade(row.id, row.data)).find(record => record.category === 'result');
  assert.equal(result.rootId, 721);
  assert.equal(result.originalPhotoId, '');
  assert.equal(result.needsReview, false, 'an explicit reply to the trade stays attached to that trade');
  assert.equal(result.photoId, 'after-btc');
});

test('premium records are encrypted with row AAD and cannot be read as plaintext', t => {
  fixture(t); const [row] = resultRecords(msg()), encrypted = sealTrade(row.id, row);
  assert.ok(!JSON.stringify(encrypted).includes('BTC'));
  assert.equal(openTrade(row.id, encrypted).r, 2.3);
  assert.throws(() => openTrade('mentortrade_' + 'a'.repeat(64), encrypted));
  assert.throws(() => openTrade(row.id, row));
});
test('duplicate Telegram deliveries produce one result; corrections replace rather than sum R', async t => {
  const f = fixture(t);
  assert.equal((await ingestMentorUpdate({ message: msg() })).results[0], 'saved');
  assert.equal((await ingestMentorUpdate({ message: msg() })).results[0], 'duplicate');
  await ingestMentorUpdate({ edited_message: msg({ text: 'BTC +2.5R', edit_date: 1795019100 }) });
  assert.equal([...f.rows.keys()].filter(id => id.startsWith('mentortrade_')).length, 1);
  const row = [...f.rows.values()].find(row => row.id.startsWith('mentortrade_')); assert.equal(openTrade(row.id, row.data).r, 2.5);
  assert.equal((await ingestMentorUpdate({ message: msg() })).results[0], 'stale');
});
test('removing a result in an edit retracts it rather than showing the old R', async t => {
  const f = fixture(t); await ingestMentorUpdate({ message: msg() });
  await ingestMentorUpdate({ edited_message: msg({ text: 'Sonuç teyit ediliyor', edit_date: 1795019200 }) });
  f.verified(false);
  const out = await f.request('member'); assert.deepEqual(out.data.records, []);
});
test('database failure and CAS conflict are retryable; they never acknowledge a fake success', async t => {
  const f = fixture(t); f.outage(true);
  await assert.rejects(ingestMentorUpdate({ message: msg() }), /storage_unavailable/);
  f.outage(false); await ingestMentorUpdate({ message: msg() }); f.conflict(true);
  await assert.rejects(ingestMentorUpdate({ edited_message: msg({ text: 'BTC -1R', edit_date: 1795019300 }) }), /conflict/);
});
test('anonymous requests cannot read results; signed-in members cannot import', async t => {
  const f = fixture(t);
  assert.equal((await f.request()).status, 401);
  f.verified(false);
  const safe = await f.request('member');
  assert.equal(safe.status, 200); assert.equal(safe.data.access, 'member');
  // An unsaved record has no image to serve; members get a clean 404, never a guess.
  assert.equal((await f.request('member', { image: resultRecords(msg())[0].id })).status, 404);
  assert.equal((await f.request('member', {}, { op: 'import', ids: [946] })).status, 403);
  f.outage(true);
  assert.equal((await f.request('member', { image: resultRecords(msg())[0].id })).status, 502, 'missing table must fail closed, not grant photo access');
});
test('authorized feed is private/no-store and never leaks Telegram file identifiers', async t => {
  const f = fixture(t); await ingestMentorUpdate({ message: msg() });
  const out = await f.request('member');
  assert.equal(out.status, 200); assert.equal(out.data.records[0].coin, 'BTC');
  assert.equal(Object.hasOwn(out.data.records[0], 'photoId'), false);
  assert.equal(Object.hasOwn(out.data.records[0], 'originalPhotoId'), false);
  assert.equal(out.headers['Cache-Control'], 'private, no-store');
});
test('signed-in members get before/after bytes only where a safe image exists', async t => {
  const f = fixture(t); f.verified(false);
  const jpeg = 'data:image/jpeg;base64,' + Buffer.from([255, 216, 255, 224, 0, 16, 74, 70, 73, 70, 0, 1]).toString('base64');
  const pair = resultRecords(msg({ photo: [{ file_id: 'after', file_size: 1000 }] }))[0];
  pair.images = [jpeg, jpeg];
  await saveMentorResult(pair);
  const single = resultRecords(msg({ message_id: 948, text: 'ETH +1R', photo: [{ file_id: 'after2', file_size: 1000 }] }))[0];
  single.images = [jpeg];
  await saveMentorResult(single);
  await publishMentorResults();
  const list = await f.request('member', { results: '1' });
  const byId = new Map(list.data.records.map(record => [record.id, record]));
  assert.equal(byId.get(pair.id).imageCount, 2);
  assert.equal(byId.get(single.id).imageCount, 1);
  for (const index of [0, 1]) {
    const image = await f.request('member', { image: pair.id, index: String(index) });
    assert.equal(image.status, 200);
    assert.equal(image.headers['Content-Type'], 'image/jpeg');
    assert.equal(image.headers['X-Content-Type-Options'], 'nosniff');
  }
  assert.equal((await f.request('member', { image: single.id, index: '1' })).status, 404);
  const lone = resultRecords(msg({ message_id: 950, text: 'SOL -1R', reply_to_message: undefined,
    photo: [{ file_id: 'lone-after', file_size: 1000 }] }))[0];
  lone.images = [jpeg];
  await saveMentorResult(lone);
  await publishMentorResults();
  const refreshed = await f.request('member', { results: '1' });
  const lonePublic = refreshed.data.records.find(record => record.id === lone.id);
  assert.equal(lonePublic.needsReview, true);
  assert.equal(lonePublic.imageCount, 1);
  assert.equal((await f.request('member', { image: lone.id, index: '0' })).status, 200);
  assert.equal((await f.request('member', { image: lone.id, index: '1' })).status, 404);
  const unknown = resultRecords(msg({ message_id: 949, text: 'ADA +1R', photo: [{ file_id: 'ada', file_size: 1000 }],
    reply_to_message: { message_id: 890, from: { id: 12345, username: 'traderahmetd' }, text: 'ADA işlem' } }))[0];
  assert.equal((await f.request('member', { image: unknown.id })).status, 404);
  assert.ok(!JSON.stringify(refreshed.data).includes('t.me'));
});
test('widget imports require exact author provenance and parse only chart images, not avatars', () => {
  const html = '<div data-post="alfakasim/946"><a class="tgme_widget_message_author_name" href="https://t.me/traderahmetd">Trader Ahmet</a>' +
    '<a class="tgme_widget_message_reply x" href="https://t.me/alfakasim/889"></a>' +
    '<div class="tgme_widget_message_text js-message_text" dir="auto">BTC +2.3R<br>Tebrikler</div>' +
    '<time datetime="2026-11-18T16:23:25Z"></time></div>';
  assert.equal(parseMentorWidget(html, 946).reply, 889);
  assert.match(parseMentorWidget(html, 946).text, /BTC \+2.3R\nTebrikler/);
  assert.equal(parseMentorWidget(html.replace('traderahmetd', 'other'), 946), null);
  assert.equal(parseMentorWidget(html, 947), null);
});
test('forged webhook requests cannot ingest even a matching source message', async t => {
  const f = fixture(t);
  let status, data;
  const res = { status(n) { status = n; return this; }, json(body) { data = body; } };
  await webhook({ method: 'POST', headers: { 'x-telegram-bot-api-secret-token': 'forged' }, body: { message: msg() } }, res);
  assert.equal(status, 403); assert.equal(data.error, 'forbidden');
  assert.equal([...f.rows.keys()].filter(id => id.startsWith('mentortrade_') || id.startsWith('mentormeta_')).length, 0); assert.equal(f.calls.length, 0);
});
test('Telegram posts are categorized conservatively; trade targets never become outcomes', () => {
  assert.equal(classifyMentorPost('BTC bias yukarı'), 'bias');
  assert.equal(classifyMentorPost('BTC long entry 90000 stop 89000 hedef +2R'), 'trade');
  assert.equal(classifyMentorPost('Piyasa üzerine bir not'), 'post');
  assert.equal(postRecords(msg({ text: '/help' })).length, 0);
  const photo = [{ file_id: 'chart', file_size: 1000 }];
  const [post] = postRecords(msg({ text: 'GOLD & BTC short girdim', photo }));
  assert.equal(post.category, 'trade'); assert.equal(post.r, null);
  const [target] = postRecords(msg({ text: 'BTC +2R hedef', photo }));
  assert.equal(target.category, 'post'); assert.equal(target.r, null, 'unclear target remains a private post, never a realized result');
  assert.equal(postRecords(msg({ text: 'BTC +2R\nBTC -1R', photo })).length, 0);
});
test('plain chat and images without a leading pair never enter the trade feed', () => {
  const photo = [{ file_id: 'chart', file_size: 1000 }];
  for (const changes of [
    { text: 'Bugün nasıl gidiyorsunuz?', photo },
    { text: 'GOLD & BTC hakkında rastgele sohbet', photo: undefined, reply_to_message: undefined },
    { text: 'Resimsiz GOLD analizi', reply_to_message: undefined },
    { text: 'GOLD short girdim', photo: [{ file_id: 'too-big', file_size: 10000001 }], reply_to_message: undefined },
  ]) assert.equal(postRecords(msg(changes)).length, 0);
  assert.equal(postRecords(msg({ text: 'GOLD & BTC analiz', photo })).length, 1);
});
test('redundant symbols and R lines are removed while meaningful notes stay intact', () => {
  assert.equal(cleanMentorText('gold\ngold +2.2r', 'GOLD'), '');
  assert.equal(mentorDescription({ coin: 'GOLD', rootText: 'GOLD', text: 'GOLD +2.2R\nHızlı bir TP oldu.' }), 'Hızlı bir TP oldu.');
  assert.equal(mentorDescription({ coin: 'BTC', rootText: 'Riskimi düşürdüm', text: 'BTC +2R\nRiskimi düşürdüm' }), 'Riskimi düşürdüm');
});
test('public projections whitelist completed results and include negative and flat outcomes in the curve', () => {
  const [base] = resultRecords(msg());
  const data = completedMentorResults([
    { ...base, text: 'SECRET_PLAN', images: ['secret'], photoId: 'secret', r: 2.3 },
    { ...base, id: 'loss', r: -1, date: base.date + 86400 },
    { ...base, id: 'flat', r: 0, date: base.date + 172800 },
    { ...base, id: 'active', r: 8, category: 'trade' },
    { ...base, id: 'pending', needsReview: true },
    { ...base, id: 'removed', retracted: true },
  ]);
  assert.equal(data.length, 3); assert.deepEqual(Object.keys(data[0]).sort(), ['coin','date','id','imageCount','r']);
  assert.ok(!JSON.stringify(data).includes('secret'));
  const summary = mentorResultSummary(data);
  assert.equal(summary.netR, 0.94); assert.equal(summary.wins, 1); assert.equal(summary.losses, 1); assert.equal(summary.flat, 1);
  assert.deepEqual(summary.series.map(point => point.cumulativeR), [2.18,1.06,0.94]);
});
test('public feed shows a lone after photo but keeps it out of the confirmed curve', () => {
  const [base] = resultRecords(msg());
  const data = publicMentorResults([
    { ...base, id: 'confirmed', r: 2.3 },
    { ...base, id: 'after-only', r: -1, needsReview: true, singleResult: true, imageCount: 1, date: base.date + 86400 },
    { ...base, id: 'multi-coin', r: 4, needsReview: true, singleResult: false, imageCount: 1, date: base.date + 90000 },
    { ...base, id: 'no-photo', r: 5, needsReview: true, singleResult: true, imageCount: 0, date: base.date + 95000 },
  ]);
  assert.deepEqual(data.map(record => record.id), ['confirmed', 'after-only']);
  assert.equal(data[0].needsReview, undefined);
  assert.equal(data[1].needsReview, true);
  assert.equal(data[1].imageCount, 1);
  const summary = mentorResultSummary(data);
  assert.equal(summary.count, 1); assert.equal(summary.netR, 2.18);
  assert.deepEqual(summary.series.map(point => point.cumulativeR), [2.18]);
});
test('signed-in member API returns the full feed without Telegram file identifiers', async t => {
  const f = fixture(t);
  await ingestMentorUpdate({ message: msg() });
  await ingestMentorUpdate({ message: msg({ message_id: 1000, text: 'BTC bias yukarı SECRET', reply_to_message: undefined, photo: [{ file_id: 'bias-chart', file_size: 1000 }] }) });
  f.verified(false);
  const out = await f.request('member');
  assert.equal(out.status, 200); assert.equal(out.data.access, 'member'); assert.equal(out.data.records.length, 2);
  const result = out.data.records.find(record => record.category === 'result') || out.data.records[0];
  assert.ok(!Object.hasOwn(result, 'photoId') && !Object.hasOwn(result, 'originalPhotoId'));
  assert.ok(!JSON.stringify(out.data).includes('bias-chart'));
  const aggregate = await f.request('', { summary: '1' });
  assert.equal(aggregate.status, 200); assert.equal(aggregate.data.summary.count, 1);
  assert.equal(Object.hasOwn(aggregate.data, 'records'), false);
  assert.ok(!JSON.stringify(aggregate.data).includes('BTC'));
  const stored = f.rows.get('mentor_results_public');
  assert.equal(stored.data.enc, 'mt1', 'projection is encrypted at rest too');
});
test('member lists use small encrypted metadata, not image-heavy source rows', async t => {
  const f = fixture(t);
  await ingestMentorUpdate({ message: msg() });
  const start = f.calls.length;
  const out = await f.request('member');
  assert.equal(out.status, 200); assert.equal(out.data.access, 'member');
  assert.ok(!f.calls.slice(start).some(call => call.url.includes('id=like.mentortrade_')));
});
test('a closing result removes its original trade from active lists and a loss updates the public curve', async t => {
  const f = fixture(t);
  await ingestMentorUpdate({ message: msg({ message_id: 889, text: 'BTC short girdim', date: 1794933244, reply_to_message: undefined, photo: [{ file_id: 'active-chart', file_size: 1000 }] }) });
  await ingestMentorUpdate({ message: msg() });
  const closed = await f.request('member', { category: 'trade' });
  assert.equal(closed.data.records.length, 0); assert.equal(closed.data.counts.trade, 0);
  const loss = msg({ message_id: 1001, text: 'ETH -1R 0.002', date: 1795105405,
    photo: [{ file_id: 'loss-chart', file_size: 1000 }],
    reply_to_message: { message_id: 900, text: 'ETH long entry', from: { id: 12345, username: 'traderahmetd' } } });
  await ingestMentorUpdate({ message: loss });
  const summary = await f.request('', { summary: '1' });
  assert.equal(summary.data.summary.netR, 1.06);
  assert.equal(summary.data.summary.count, 2); assert.equal(summary.data.summary.losses, 1);
});
test('funded members see the full flow; other signed-in members see only the daily single trade', async t => {
  const f = fixture(t);
  const jpeg = 'data:image/jpeg;base64,' + Buffer.from([255, 216, 255, 224, 0, 16, 74, 70, 73, 70, 0, 1]).toString('base64');
  const base = Date.parse('2026-11-18T10:00:00Z') / 1000;
  await ingestMentorUpdate({ message: msg({ message_id: 940, date: base, text: 'BTC +1R', photo: [{ file_id: 'btc-after', file_size: 1000 }],
    reply_to_message: { message_id: 939, date: base - 3600, from: { id: 12345, username: 'traderahmetd' }, text: 'BTC işlem', photo: [{ file_id: 'btc-before', file_size: 1000 }] } }) });
  const oldTrade = postRecords(msg({ message_id: 950, date: base + 86400, text: 'ETH long girdim', reply_to_message: undefined, photo: [{ file_id: 'eth-chart', file_size: 1000 }] }))[0];
  oldTrade.images = [jpeg];
  await saveMentorResult(oldTrade);
  const latestTrade = postRecords(msg({ message_id: 960, date: base + 2 * 86400, text: 'SOL long girdim', reply_to_message: undefined, photo: [{ file_id: 'sol-chart', file_size: 1000 }] }))[0];
  latestTrade.images = [jpeg];
  await saveMentorResult(latestTrade);
  await publishMentorResults();

  const funded = await f.request('member');
  assert.equal(funded.status, 200); assert.equal(funded.data.access, 'member');
  assert.equal(funded.data.records.length, 3, '10K+ fonu onaylı üye tam akışı görür');
  assert.equal(mentorDailyPick([...f.rows.values()].filter(row => row.id.startsWith('mentormeta_')).map(row => openTrade(row.id, row.data)))?.id, latestTrade.id);

  f.funded(false);
  const daily = await f.request('member');
  assert.equal(daily.status, 200); assert.equal(daily.data.access, 'daily');
  assert.equal(daily.data.funded, false); assert.equal(daily.data.dailyLimit, 1);
  assert.deepEqual(daily.data.records.map(record => record.id), [latestTrade.id], 'fonsuz üye yalnızca en güncel tek işlemi görür');
  for (const query of [{ month: '2026-10' }, { month: 'all' }, { category: 'bias' }, { coin: 'ETH' }, { page: '3' }]) {
    const out = await f.request('member', query);
    assert.deepEqual(out.data.records.map(record => record.id), [latestTrade.id], 'ay/kategori/arama/sayfa günlük sınırı aşamaz: ' + JSON.stringify(query));
  }
  assert.equal((await f.request('member', { image: latestTrade.id, index: '0' })).status, 200, 'günlük işlemin görseli açılır');
  assert.equal((await f.request('member', { image: oldTrade.id, index: '0' })).status, 403, 'diğer işlemlerin görseli kapalıdır');
  const results = await f.request('member', { results: '1' });
  assert.equal(results.data.access, 'results'); assert.equal(Object.hasOwn(results.data.records[0], 'text'), false, 'sonuç projeksiyonu metin sızdırmaz');

  f.funded('cash');
  const cash = await f.request('member');
  assert.equal(cash.data.access, 'daily', 'nakit eğitim ödemesi fon kapısını açmaz');
  assert.deepEqual(cash.data.records.map(record => record.id), [latestTrade.id]);

  f.funded('breakout');
  assert.equal((await f.request('member')).data.records.length, 3, 'fon onayı geri gelince tam akış açılır');
});
