import test from 'node:test';
import assert from 'node:assert/strict';
import { explicitPublicResults, importMentorHistory, isMentorMessage, MENTOR_SOURCE, openTrade, parseMentorWidget, PUBLIC_TRADE_SOURCE, tradeId } from '../lib/mentorship-trades.mjs';

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0]);
const PHOTO = 'https://cdn4.telesco.pe/file/' + 'A'.repeat(24) + '.jpg';

function widgetHtml(chat, id, { text = '', reply = 0, photo = true, author = 'traderahmetd', date = '2026-12-17T14:00:00+00:00' } = {}) {
  const replyBlock = reply ? `<a class="tgme_widget_message_reply" href="https://t.me/${chat}/${reply}">reply</a>` : '';
  const photoBlock = photo ? `<div class="tgme_widget_message_photo_wrap" style="background-image:url('${PHOTO}')"></div>` : '';
  return `<div data-post="${chat}/${id}">` +
    `<a class="tgme_widget_message_author_name" href="https://t.me/${author}">${author}</a>` +
    replyBlock + `<div class="tgme_widget_message_text js-message_text">${text}</div>` +
    photoBlock + `<time datetime="${date}"></time></div>`;
}
function publicMsg(overrides = {}) {
  return { message_id: 2491, date: Date.parse('2026-12-17T14:18:04Z') / 1000, message_thread_id: 4,
    chat: { id: -1002222222222, username: 'alfatraderspublic', type: 'channel' },
    from: { id: 12345, username: 'traderahmetd' }, text: '+GOLD 1.26R',
    reply_to_message: { message_id: 2471, date: Date.parse('2026-12-17T12:43:19Z') / 1000,
      from: { id: 12345, username: 'traderahmetd' }, text: 'gold / poz aktif',
      photo: [{ file_id: 'root', file_size: 1000 }] }, ...overrides };
}
function fixture(t, widgets) {
  const before = {};
  for (const name of ['SUPABASE_SERVICE_ROLE', 'MENTOR_TRADES_SECRET', 'TELEGRAM_WEBHOOK_SECRET']) {
    before[name] = process.env[name];
    process.env[name] = name === 'MENTOR_TRADES_SECRET' ? 'public-backfill-unit-secret' : 'unit-' + name.toLowerCase();
  }
  t.after(() => { for (const [name, value] of Object.entries(before)) { if (value === undefined) delete process.env[name]; else process.env[name] = value; } });
  const rows = new Map();
  t.mock.method(globalThis, 'fetch', async (url, options = {}) => {
    const target = String(url);
    if (/^https:\/\/t\.me\/(?:alfatraderspublic|alfakasim)\//.test(target)) {
      const id = Number(new URL(target).pathname.split('/').pop());
      return new Response(widgets[id] || '', { status: widgets[id] ? 200 : 404 });
    }
    if (target === PHOTO) return new Response(JPEG, { status: 200 });
    if (target.includes('/rest/v1/edu_shared')) {
      const u = new URL(target), method = options.method || 'GET';
      const id = u.searchParams.get('id')?.replace(/^eq\./, '');
      if (method === 'GET') {
        const like = u.searchParams.get('id')?.match(/^like\.(mentor[a-z]+)_\*$/)?.[1];
        const found = like ? [...rows.values()].filter(row => row.id.startsWith(like + '_')) : rows.has(id) ? [rows.get(id)] : [];
        return Response.json(found);
      }
      const body = JSON.parse(options.body || '{}');
      if (method === 'POST') {
        if (u.searchParams.get('on_conflict') === 'id' && rows.has(body.id)) {
          const merged = { ...rows.get(body.id), ...body }; rows.set(body.id, merged); return Response.json([merged]);
        }
        if (rows.has(body.id)) return Response.json({}, { status: 409 });
        rows.set(body.id, body); return Response.json([body]);
      }
      const old = rows.get(id), rev = u.searchParams.get('updated_at')?.replace(/^eq\./, '');
      if (!old || old.updated_at !== rev) return Response.json([]);
      const next = { ...old, ...body }; rows.set(id, next); return Response.json([next]);
    }
    throw new Error('Unexpected network: ' + target.slice(0, 120));
  });
  return rows;
}
function published(rows) {
  return openTrade('mentor_results_public', rows.get('mentor_results_public').data).results;
}

test('explicit public results keep signed R, tolerate trailing notes, and never read plans or summaries', () => {
  assert.deepEqual(explicitPublicResults('gold -1r güzel s*ktiler\n+GOLD 1.26R'),
    [{ coin: 'GOLD', r: -1 }, { coin: 'GOLD', r: 1.26 }]);
  assert.deepEqual(explicitPublicResults('-1r', 'BTC - Kaşınıyoruz'), [{ coin: 'BTC', r: -1 }]);
  assert.deepEqual(explicitPublicResults('-1r'), []);
  assert.deepEqual(explicitPublicResults('btc şuna +1r yazmak vardı'), []);
  assert.deepEqual(explicitPublicResults('Bu hafta aldığım işlemler: -0.74R'), []);
});
test('only the verified public author and forum topic are eligible', () => {
  assert.equal(isMentorMessage(publicMsg(), PUBLIC_TRADE_SOURCE), true);
  assert.equal(isMentorMessage(publicMsg({ message_thread_id: 6 }), PUBLIC_TRADE_SOURCE), false);
  assert.equal(isMentorMessage(publicMsg({ from: { id: 9, username: 'other' } }), PUBLIC_TRADE_SOURCE), false);
  assert.equal(isMentorMessage(publicMsg({ chat: { id: 1, username: 'alfakasim', type: 'supergroup' }, message_thread_id: 6 }), PUBLIC_TRADE_SOURCE), false);
});
test('public widget parsing verifies channel, author and reply chain without trusting page text', () => {
  const html = widgetHtml('alfatraderspublic', 2491, { text: '+GOLD 1.26R', reply: 2471 });
  const parsed = parseMentorWidget(html, 2491, PUBLIC_TRADE_SOURCE);
  assert.equal(parsed.reply, 2471);
  assert.equal(parsed.source, 'alfatraderspublic');
  assert.match(parsed.text, /\+GOLD 1\.26R/);
  assert.equal(parseMentorWidget(html.replace('traderahmetd', 'other'), 2491, PUBLIC_TRADE_SOURCE), null);
  assert.equal(parseMentorWidget(html, 2492, PUBLIC_TRADE_SOURCE), null);
});
test('verified public reply chain imports a signed R result into the same projection', async t => {
  const rows = fixture(t, {
    2491: widgetHtml('alfatraderspublic', 2491, { text: '+GOLD 1.26R', reply: 2471 }),
    2471: widgetHtml('alfatraderspublic', 2471, { text: 'gold / poz aktif', reply: 4 }),
  });
  const out = await importMentorHistory(2491, PUBLIC_TRADE_SOURCE);
  assert.equal(out.skipped, undefined);
  assert.equal(out.count, 1);
  assert.equal(out.outcomes[0], 'saved');
  const results = published(rows);
  assert.deepEqual(results.map(({ coin, r }) => ({ coin, r })), [{ coin: 'GOLD', r: 1.26 }]);
});
test('bare public R uses only the verified reply pair, never a guessed symbol', async t => {
  const rows = fixture(t, {
    2142: widgetHtml('alfatraderspublic', 2142, { text: '-1r', reply: 2131 }),
    2131: widgetHtml('alfatraderspublic', 2131, { text: 'BTC - Kaşınıyoruz', reply: 4 }),
  });
  const out = await importMentorHistory(2142, PUBLIC_TRADE_SOURCE);
  assert.equal(out.outcomes[0], 'saved');
  assert.deepEqual(published(rows).map(({ coin, r }) => ({ coin, r })), [{ coin: 'BTC', r: -1 }]);
});
test('a bare public R without a verified pair is not guessed from an empty chart post', async t => {
  fixture(t, {
    2413: widgetHtml('alfatraderspublic', 2413, { text: '-1R', reply: 2270 }),
    2270: widgetHtml('alfatraderspublic', 2270, { text: '', reply: 4 }),
  });
  assert.deepEqual(await importMentorHistory(2413, PUBLIC_TRADE_SOURCE), { id: 2413, skipped: 'not_an_author_result' });
});
test('direct public result with its own chart is accepted without a reply chain', async t => {
  const rows = fixture(t, {
    2451: widgetHtml('alfatraderspublic', 2451, { text: 'gold +1r' }),
  });
  const out = await importMentorHistory(2451, PUBLIC_TRADE_SOURCE);
  assert.equal(out.outcomes[0], 'saved');
  assert.deepEqual(published(rows).map(({ coin, r }) => ({ coin, r })), [{ coin: 'GOLD', r: 1 }]);
});
test('duplicate public reposts of one result keep a single chart and R record', async t => {
  const widgets = {
    2491: widgetHtml('alfatraderspublic', 2491, { text: '+GOLD 1.26R', reply: 2471, date: '2026-12-17T14:18:04+00:00' }),
    2492: widgetHtml('alfatraderspublic', 2492, { text: '+GOLD 1.26R', reply: 2471, date: '2026-12-17T14:18:04+00:00' }),
    2471: widgetHtml('alfatraderspublic', 2471, { text: 'gold / poz aktif', reply: 4 }),
  };
  const rows = fixture(t, widgets);
  const first = await importMentorHistory(2491, PUBLIC_TRADE_SOURCE);
  const second = await importMentorHistory(2492, PUBLIC_TRADE_SOURCE);
  assert.equal(first.outcomes[0], 'saved');
  assert.ok(['saved', 'duplicate'].includes(second.outcomes[0]));
  assert.equal(published(rows).length, 1);
});
test('reviewed stop needs the exact setup, topic and caption; casual messages are ignored', async t => {
  const w = (id, text, date) => widgetHtml('alfatraderspublic', id, { text, date, reply: 4, photo: id === 2525 });
  const rows = fixture(t, {
    2525: w(2525, 'GOLD - Hızlı ölüm sevenlere', '2026-12-18T13:17:08Z'),
    2526: w(2526, 'Malesef :(', '2026-12-18T13:34:44Z'),
    2527: w(2527, 'Malesef :(', '2026-12-18T13:35:44Z'),
    2422: w(2422, 'üzdü ama döndü', '2026-12-16T11:03:56Z'),
  });
  for (const id of [2527, 2422]) assert.ok((await importMentorHistory(id, PUBLIC_TRADE_SOURCE)).skipped);
  await importMentorHistory(2526, PUBLIC_TRADE_SOURCE);
  assert.deepEqual(published(rows).map(({ coin, r }) => [coin, r]), [['GOLD', -1]]);
});
test('AUDCHF loss uses the original chart when the reply is text only', async t => {
  const rows = fixture(t, {
    2219: widgetHtml('alfakasim', 2219, { text: 'AUDCHF -1R', reply: 2197, photo: false }),
    2197: widgetHtml('alfakasim', 2197, { text: 'AUDCHF', reply: 6 }),
  });
  await importMentorHistory(2219, MENTOR_SOURCE);
  assert.deepEqual(published(rows).map(({ coin, r, imageCount }) => [coin, r, imageCount]), [['AUDCHF', -1, 1]]);
});
test('the verified November Gold result is kept with its original topic link', async t => {
  const rows = fixture(t, {
    1311: widgetHtml('alfakasim', 1311, { text: 'Gold +2R', reply: 1310, date: '2026-11-25T11:37:59+00:00' }),
    1310: widgetHtml('alfakasim', 1310, { text: 'Erken ölmeyi seven varsa goldu deneyebilir', reply: 6, date: '2026-11-25T11:11:57+00:00' }),
  });
  const out = await importMentorHistory(1311, MENTOR_SOURCE);
  assert.equal(out.count, 1);
  const [publicRecord] = published(rows);
  assert.deepEqual({ coin: publicRecord.coin, r: publicRecord.r }, { coin: 'GOLD', r: 2 });
  const stored = openTrade(tradeId('alfakasim', 1310, 'GOLD'), rows.get(tradeId('alfakasim', 1310, 'GOLD')).data);
  assert.deepEqual({ rootId: stored.rootId, link: stored.link }, { rootId: 1310, link: 'https://t.me/alfakasim/6/1311' });
});
