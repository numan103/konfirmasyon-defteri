// BTC 15M published-setup outcome tracker (Bybit Perpetual, closed candles only).
// - Records levels at publication time (btc_signal_<messageId>) and tracks only status='tracking'.
// - Outcomes follow altcOutcome (entry must be touched before TP/STOP; 1M resolves same-bar order).
// - Unfilled-before-entry and unresolved-ambiguous setups are never published as TP/STOP.
// - Telegram result replies are claimed atomically (btc_result_<messageId>) before sendPhoto and never retried.
import { altcOutcome } from './altcoin-outcome.mjs';
import { buildAltcoinResultModel, renderAltcoinResultSvg } from './altcoin-result-chart.mjs';
import { renderBiasSvgPng } from './telegram-bias-wasm.mjs';

export const BTC_TF = 900000;
const MAX_AGE_MS = 14 * 86400000;
const TARGET_CHAT = '@alfatraderspublic';
const TARGET_THREAD = 4;

export const btcSignalRowId = messageId => `btc_signal_${messageId}`;
export const btcResultRowId = messageId => `btc_result_${messageId}`;

export function validBtcLevels(levels = {}) {
  const dir = levels.dir ?? levels.direction;
  const { entry, stop, tp } = levels;
  if (!['long', 'short'].includes(dir) || ![entry, stop, tp].every(Number.isFinite)) return false;
  if (entry <= 0 || stop <= 0 || tp <= 0) return false;
  return dir === 'long' ? stop < entry && tp > entry : tp < entry && entry < stop;
}

function defaultStore(env = process.env) {
  const key = String(env.SUPABASE_SERVICE_ROLE || '').trim();
  const base = env.SUPABASE_URL || 'https://fssrtlpjqbavzomynwmg.supabase.co';
  const headers = { apikey: key, 'Content-Type': 'application/json',
    ...(key.startsWith('sb_secret_') ? {} : { Authorization: 'Bearer ' + key }) };
  return { base, key, headers };
}

export async function recordBtcSignal(signal, { request = fetch, env = process.env, nowMs = Date.now() } = {}) {
  if (!validBtcLevels(signal) || !Number.isSafeInteger(signal.messageId) || signal.messageId <= 0 ||
      !Number.isFinite(signal.signalAt)) return { ok: false, skipped: 'invalid_signal' };
  const { base, key, headers } = defaultStore(env);
  if (!key) return { ok: false, skipped: 'store_not_configured' };
  const data = {
    symbol: 'BTCUSDT', venue: 'Bybit', state: 'sent', status: 'tracking', thread: TARGET_THREAD,
    messageId: signal.messageId, dir: signal.dir, entry: signal.entry, stop: signal.stop, tp: signal.tp,
    signalAt: signal.signalAt, publishedAt: signal.publishedAt || signal.signalAt,
    kind: signal.kind === 'plan' ? 'plan' : 'candidate',
  };
  const res = await request(base + '/rest/v1/edu_shared', {
    method: 'POST', headers: { ...headers, Prefer: 'resolution=ignore-duplicates' },
    signal: AbortSignal.timeout(8000),
    body: JSON.stringify({ id: btcSignalRowId(signal.messageId), data, updated_at: new Date(nowMs).toISOString() }),
  });
  return { ok: !!res.ok, status: res.status };
}

export async function seedBtcSignals(signals, { request = fetch, base, headers, nowMs = Date.now() } = {}) {
  if (!Array.isArray(signals) || !signals.length || signals.length > 20) throw new Error('invalid_seed_batch');
  const rows = signals.map(s => {
    if (!s || !validBtcLevels(s) || !Number.isSafeInteger(s.messageId) || s.messageId <= 0 ||
        !Number.isFinite(s.signalAt) || s.signalAt < nowMs - 30 * 86400000 || s.signalAt > nowMs + 60000)
      throw new Error('invalid_seed_signal');
    const data = {
      symbol: 'BTCUSDT', venue: 'Bybit', state: 'sent', status: 'tracking', thread: TARGET_THREAD,
      messageId: s.messageId, dir: s.dir, entry: s.entry, stop: s.stop, tp: s.tp,
      signalAt: s.signalAt, publishedAt: Number.isFinite(s.publishedAt) ? s.publishedAt : s.signalAt,
      kind: s.kind === 'plan' ? 'plan' : 'candidate',
    };
    return { id: btcSignalRowId(s.messageId), data, updated_at: new Date(nowMs).toISOString() };
  });
  const res = await request(base + '/rest/v1/edu_shared', {
    method: 'POST', headers: { ...headers, Prefer: 'resolution=ignore-duplicates' },
    signal: AbortSignal.timeout(8000), body: JSON.stringify(rows),
  });
  if (!res.ok) throw new Error('seed_failed');
  return { ok: true, requested: rows.length };
}

// Closed Bybit USDT-perpetual klines only. Chunked so each request spans <=1000 bars.
export async function bybitKlines(intervalMin, fromMs, toMs, { nowMs = Date.now(), request = fetch } = {}) {
  const stepMs = intervalMin * 60000;
  const out = new Map();
  let calls = 0;
  for (let cursor = Math.floor(fromMs / stepMs) * stepMs; cursor < toMs; cursor += 1000 * stepMs) {
    if (++calls > 12) throw new Error('bybit_pagination_limit');
    const chunkEnd = Math.min(toMs - 1, cursor + 999 * stepMs);
    const url = `https://api.bybit.com/v5/market/kline?category=linear&symbol=BTCUSDT&interval=${intervalMin}` +
      `&start=${cursor}&end=${chunkEnd}&limit=1000`;
    const res = await request(url, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw new Error('bybit_unavailable');
    const body = await res.json();
    if (body.retCode !== 0 || !Array.isArray(body.result?.list)) throw new Error('bybit_unavailable');
    for (const row of body.result.list) {
      const at = +row[0], o = +row[1], h = +row[2], l = +row[3], c = +row[4];
      if (at >= fromMs && at < toMs && at + stepMs <= nowMs && [o, h, l, c].every(Number.isFinite))
        out.set(at, { at, o, h, l, c, closed: true });
    }
  }
  return [...out.values()].sort((a, b) => a.at - b.at);
}

export async function computeBtcOutcome(signal, nowMs, loadKlines) {
  const load = loadKlines || ((intervalMin, fromMs, toMs) => bybitKlines(intervalMin, fromMs, toMs, { nowMs }));
  const { dir, entry, stop, tp, signalAt } = signal;
  if (!validBtcLevels({ dir, entry, stop, tp }) || !Number.isFinite(signalAt)) throw new Error('invalid_setup');
  const contextStart = Math.floor((signalAt - 145 * BTC_TF) / BTC_TF) * BTC_TF;
  const raw15 = await load(15, contextStart, nowMs);
  const bars = (raw15 || []).map(b => ({ at: b.at, o: b.o, h: b.h, l: b.l, c: b.c, closed: true }))
    .filter(b => b.closed && b.at >= contextStart && b.at + BTC_TF <= nowMs)
    .sort((a, b) => a.at - b.at);
  if (bars.some((b, i) => i && b.at - bars[i - 1].at !== BTC_TF)) throw new Error('incomplete_15m_history');
  const evalBars = bars.filter(b => b.at >= signalAt);
  if (evalBars.length && (evalBars[0].at - signalAt >= BTC_TF || evalBars[0].at + BTC_TF > nowMs))
    throw new Error('incomplete_15m_history');
  const lastClose = bars.length ? bars.at(-1).at + BTC_TF : signalAt;

  const base = { dir, entry, stop, tp, signalAt };
  let outcome = altcOutcome(base, bars);
  if (outcome.state === 'ambiguous') {
    const raw1 = await load(1, outcome.at, outcome.at + BTC_TF);
    const minutes = (raw1 || []).map(b => ({ at: b.at, h: b.h, l: b.l, closed: true }))
      .filter(b => b.at >= outcome.at && b.at < outcome.at + BTC_TF && b.closed)
      .sort((a, b) => a.at - b.at);
    if (minutes.length !== 15 || minutes.some((b, i) => b.at !== outcome.at + i * 60000))
      throw new Error('missing_1m_candles');
    if (outcome.reason === 'same_entry_bar') {
      const sub = altcOutcome({ ...base, signalAt: outcome.at }, minutes);
      if (sub.state === 'ambiguous') outcome = { state: 'ambiguous', reason: 'one_minute_both_levels' };
      else if (sub.state === 'open' || (sub.state === 'unfilled' && !sub.reason))
        outcome = { state: 'open', entryAt: Math.floor(outcome.entryAt / BTC_TF) * BTC_TF };
      else if (sub.state === 'unfilled') outcome = { state: 'unfilled', reason: sub.reason, at: Math.floor(sub.at / BTC_TF) * BTC_TF };
      else outcome = { state: sub.state, entryAt: Math.floor(sub.entryAt / BTC_TF) * BTC_TF, at: Math.floor(sub.at / BTC_TF) * BTC_TF, resolved1m: true };
    } else {
      const first = minutes.find(b => dir === 'long' ? b.h >= tp || b.l <= stop : b.l <= tp || b.h >= stop);
      if (!first) throw new Error('unresolved_ambiguous_bar');
      const both = dir === 'long' ? first.h >= tp && first.l <= stop : first.l <= tp && first.h >= stop;
      outcome = both ? { state: 'ambiguous', reason: 'one_minute_both_levels' } : {
        state: (dir === 'long' ? first.h >= tp : first.l <= tp) ? 'tp' : 'stop',
        entryAt: outcome.entryAt, at: Math.floor(first.at / BTC_TF) * BTC_TF, resolved1m: true,
      };
    }
  }
  return { outcome, bars, lastClose };
}

export function buildBtcResultCaption({ model, outcome, messageId, symbol = 'BTCUSDT' }) {
  const word = outcome.state === 'tp' ? 'TP oldu' : 'STOP oldu';
  return `${symbol} | ${word} · ${model.rrText}R · ${model.clock} TSİ\n\n` +
    `Önceki paylaşım: t.me/alfatraderspublic/4/${messageId}\n\n` +
    'Takip senaryosu sonucu · yatırım tavsiyesi değildir.';
}

async function patchRow(request, base, headers, id, data, nowMs) {
  const res = await request(base + '/rest/v1/edu_shared?id=eq.' + encodeURIComponent(id), {
    method: 'PATCH', headers, signal: AbortSignal.timeout(8000),
    body: JSON.stringify({ data, updated_at: new Date(nowMs).toISOString() }),
  });
  return !!res.ok;
}

export async function runBtcOutcomeTracking({
  nowMs = Date.now(), request = fetch, sendPhoto, loadKlines, renderPng = svg => renderBiasSvgPng(svg),
  base, headers, limit = 4, target = { chat: TARGET_CHAT, thread: TARGET_THREAD },
} = {}) {
  const store = base && headers ? { base, headers } : defaultStore();
  base = store.base; headers = store.headers || headers;
  const summary = { ok: true, checked: 0, sent: [], unfilled: [], ambiguous: [], pending: [],
    alreadyClaimed: [], expired: [], uncertain: [], errors: [] };
  if (!headers?.apikey) { summary.ok = false; summary.errors.push({ error: 'store_missing' }); return summary; }

  const [sigRes, resRes] = await Promise.all([
    request(base + '/rest/v1/edu_shared?id=like.btc_signal_%25&select=id,data&limit=100',
      { method: 'GET', headers, signal: AbortSignal.timeout(8000) }),
    request(base + '/rest/v1/edu_shared?id=like.btc_result_%25&select=id&limit=1000',
      { method: 'GET', headers, signal: AbortSignal.timeout(8000) }),
  ]);
  if (!sigRes.ok || !resRes.ok) { summary.ok = false; summary.errors.push({ error: 'store_read_failed' }); return summary; }
  const claimedIds = new Set((await resRes.json()).map(r => r.id));
  const rows = (await sigRes.json())
    .map(r => ({ id: r.id, data: r.data || {} }))
    .filter(({ data: d }) => d.status === 'tracking' && d.symbol === 'BTCUSDT' && d.thread === target.thread &&
      Number.isSafeInteger(d.messageId) && d.messageId > 0 && validBtcLevels(d) && Number.isFinite(d.signalAt) &&
      !claimedIds.has(btcResultRowId(d.messageId)))
    .sort((a, b) => a.data.signalAt - b.data.signalAt)
    .slice(0, limit);

  summary.checked = rows.length;
  for (const { data: d } of rows) {
    try {
      if (nowMs - (d.publishedAt || d.signalAt) > MAX_AGE_MS) {
        await patchRow(request, base, headers, btcSignalRowId(d.messageId), { ...d, status: 'expired' }, nowMs);
        summary.expired.push(d.messageId);
        continue;
      }
      const { outcome, bars, lastClose } = await computeBtcOutcome(d, nowMs, loadKlines);
      if (outcome.state === 'tp' || outcome.state === 'stop') {
        const receipt = { symbol: 'BTCUSDT', dir: d.dir, entry: d.entry, stop: d.stop, tp: d.tp,
          signalAt: d.signalAt, messageId: d.messageId, venue: d.venue || 'Bybit' };
        const cleanOutcome = { state: outcome.state, entryAt: outcome.entryAt, at: outcome.at };
        const model = buildAltcoinResultModel({ receipt, outcome: cleanOutcome, bars });
        const png = renderPng(renderAltcoinResultSvg(model));
        if (!png || png.length < 30000 || png.length > 740000 ||
            Buffer.from(png).subarray(0, 8).toString('base64') !== 'iVBORw0KGgo=')
          throw new Error('result_render_unavailable');
        const buffer = Buffer.from(png);
        const caption = buildBtcResultCaption({ model, outcome, messageId: d.messageId });

        const claimId = btcResultRowId(d.messageId);
        const claim = await request(base + '/rest/v1/edu_shared', {
          method: 'POST', headers, signal: AbortSignal.timeout(8000),
          body: JSON.stringify({ id: claimId, data: { state: 'claimed', symbol: 'BTCUSDT', replyTo: d.messageId, result: outcome.state },
            updated_at: new Date(nowMs).toISOString() }),
        });
        if (claim.status === 409) { summary.alreadyClaimed.push(d.messageId); continue; }
        if (!claim.ok) throw new Error('result_claim_failed');

        const sent = await sendPhoto(buffer, caption, target.chat, target.thread,
          { filename: 'BTCUSDT-after.png', replyTo: d.messageId });
        const msg = sent?.result;
        const confirmed = sent?.ok === true && Number.isSafeInteger(msg?.message_id) &&
          msg.message_thread_id === target.thread && '@' + msg.chat?.username === target.chat &&
          !!msg.photo?.length && msg.reply_to_message?.message_id === d.messageId;
        if (!confirmed) {
          await patchRow(request, base, headers, claimId,
            { state: 'uncertain', symbol: 'BTCUSDT', replyTo: d.messageId, result: outcome.state }, nowMs);
          summary.uncertain.push(d.messageId);
          continue;
        }
        await patchRow(request, base, headers, claimId, {
          state: 'sent', symbol: 'BTCUSDT', replyTo: d.messageId, messageId: msg.message_id,
          result: outcome.state, hitAt: outcome.at, entryAt: outcome.entryAt, chartAt: lastClose,
        }, nowMs);
        await patchRow(request, base, headers, btcSignalRowId(d.messageId),
          { ...d, status: outcome.state, resultMessageId: msg.message_id, hitAt: outcome.at, entryAt: outcome.entryAt }, nowMs);
        summary.sent.push({ replyTo: d.messageId, messageId: msg.message_id, result: outcome.state, rr: model.rrText });
      } else if (outcome.state === 'unfilled' && outcome.reason) {
        await patchRow(request, base, headers, btcSignalRowId(d.messageId),
          { ...d, status: 'unfilled', unfilledReason: outcome.reason, unfilledAt: outcome.at }, nowMs);
        summary.unfilled.push(d.messageId);
      } else if (outcome.state === 'ambiguous') {
        await patchRow(request, base, headers, btcSignalRowId(d.messageId),
          { ...d, status: 'ambiguous' }, nowMs);
        summary.ambiguous.push(d.messageId);
      } else {
        summary.pending.push(d.messageId);
      }
    } catch (error) {
      summary.errors.push({ replyTo: d.messageId, error: String(error?.message || 'outcome_error').slice(0, 80) });
    }
  }
  summary.ok = summary.errors.length === 0;
  return summary;
}
