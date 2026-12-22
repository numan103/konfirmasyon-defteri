import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { requestUser } from './auth.mjs';
import { hasFundedAccess } from './edu-access.mjs';
import { telegramWebhookUrl } from './telegram-webhook-url.mjs';
import { parseMentorResults, normalizeMentorR, hasPairPrefix, classifyMentorPost, mentorCategory, mentorCoin, completedMentorResults, publicMentorResults, mentorResultSummary } from '../assets/mentor-feed-model.mjs';
export { parseMentorResults } from '../assets/mentor-feed-model.mjs';

export const MENTOR_SOURCE = Object.freeze({ username: 'alfakasim', thread: 6, author: 'traderahmetd' });
export const PUBLIC_TRADE_SOURCE = Object.freeze({ username: 'alfatraderspublic', thread: 4, author: 'traderahmetd' });
const TRADE_SOURCES = Object.freeze([MENTOR_SOURCE, PUBLIC_TRADE_SOURCE]);
function sourceFromChat(chat) {
  const username = String(chat?.username || '').toLowerCase();
  return TRADE_SOURCES.find(source => source.username === username) || null;
}
function sourceLink(source, id) {
  return 'https://t.me/' + source.username + '/' + source.thread + '/' + id;
}
const PREFIX = 'mentortrade_';
const ID_RE = /^(?:(?:mentortrade|mentormeta)_[a-f0-9]{64}|mentor_results_public|mentor_ingest_status)$/;
const PUBLIC_ROW = 'mentor_results_public';
// Ay seçimi yalnızca listeyi filtreler; ana eğri tüm geçmişi kapsar.
const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
function mentorMonthKey(dateSec) {
  if (!Number.isFinite(dateSec)) return null;
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul', year: 'numeric', month: '2-digit' }).format(new Date(dateSec * 1000));
}
function mentorMonths(records) {
  return [...new Set((records || []).map(record => mentorMonthKey(record.date)).filter(Boolean))].sort((a, b) => b.localeCompare(a));
}
function mentorMonthly(records) {
  return mentorMonths(records).map(month => {
    const summary = mentorResultSummary((records || []).filter(record => mentorMonthKey(record.date) === month));
    return { month, netR: summary.netR, count: summary.count, wins: summary.wins, losses: summary.losses, flat: summary.flat };
  });
}
function mentorMonthLabel(key) {
  const [y, m] = key.split('-').map(Number);
  return new Intl.DateTimeFormat('tr-TR', { timeZone: 'Europe/Istanbul', month: 'long', year: 'numeric' }).format(new Date(Date.UTC(y, m - 1, 15)));
}
function mentorMonthBasis(month) {
  return month === 'all' ? null : mentorMonthLabel(month) + ' · ay başlangıcı 0R. Yalnızca aktarılan ve eşleşmesi teyitli sonuçlar; eksiksiz işlem geçmişi veya doğrulanmış getiri değildir.';
}
function resolveMentorMonth(raw) {
  if (raw == null || raw === '') return 'all';
  const value = String(raw);
  if (value === 'all') return 'all';
  return MONTH_RE.test(value) ? value : null;
}
// Tam akışın ay/kategori filtresiz görünür listesi. Tamamlanan işlemin eski
// "trade/post" kaydı akıştan düşer; günlük tekil kayıt da aynı listeden seçilir.
export function visibleMentorFeed(records) {
  const all = (records || []).filter(record => record && !record.retracted && Number.isFinite(record.date) && record.date > 0);
  const completedRoots = new Set(all.filter(record => mentorCategory(record) === 'result' && !record.needsReview).map(record => record.rootId));
  return all.filter(record => !(['trade', 'post'].includes(mentorCategory(record)) && completedRoots.has(record.messageId)))
    .sort((a, b) => b.date - a.date || b.id.localeCompare(a.id));
}
export function mentorDailyPick(records) {
  return visibleMentorFeed(records)[0] || null;
}

const MAX_PHOTO_BYTES = 10000000;
const BASE = process.env.SUPABASE_URL || 'https://fssrtlpjqbavzomynwmg.supabase.co';
const clip = (s, max = 4000) => String(s || '').slice(0, max);
function headers(extra = {}) {
  const key = process.env.SUPABASE_SERVICE_ROLE;
  if (!key) throw new Error('storage_not_configured');
  return { apikey: key, ...(key.startsWith('sb_secret_') ? {} : { Authorization: 'Bearer ' + key }), 'Content-Type': 'application/json', ...extra };
}
function key() {
  const secret = process.env.MENTOR_TRADES_SECRET || process.env.SUPABASE_SERVICE_ROLE;
  if (!secret) throw new Error('storage_not_configured');
  return createHash('sha256').update('mentor-trades-v1:' + secret).digest();
}
export function sealTrade(id, data) {
  const iv = randomBytes(12), cipher = createCipheriv('aes-256-gcm', key(), iv);
  cipher.setAAD(Buffer.from(id));
  const ct = Buffer.concat([cipher.update(JSON.stringify(data), 'utf8'), cipher.final()]);
  return { enc: 'mt1', iv: iv.toString('base64'), tag: cipher.getAuthTag().toString('base64'), ct: ct.toString('base64') };
}
export function openTrade(id, data) {
  if (!ID_RE.test(id) || data?.enc !== 'mt1') throw new Error('invalid_private_record');
  const decipher = createDecipheriv('aes-256-gcm', key(), Buffer.from(data.iv, 'base64'));
  decipher.setAAD(Buffer.from(id));
  decipher.setAuthTag(Buffer.from(data.tag, 'base64'));
  return JSON.parse(Buffer.concat([decipher.update(Buffer.from(data.ct, 'base64')), decipher.final()]).toString('utf8'));
}
export function isMentorMessage(msg, source) {
  if (!msg || !Number.isSafeInteger(msg.message_id) || msg.message_id <= 0) return false;
  const candidate = source || sourceFromChat(msg.chat);
  if (!candidate || String(msg.chat?.username || '').toLowerCase() !== candidate.username ||
      !['supergroup', 'group', 'channel'].includes(msg.chat?.type) || Number(msg.message_thread_id) !== candidate.thread) return false;
  // Never trust display names, anonymous group admins, forwarded messages or members.
  if (msg.sender_chat || msg.forward_origin || msg.forward_from || msg.forward_from_chat || msg.forward_date || msg.from?.is_bot) return false;
  const configuredId = process.env.TG_MENTOR_TRADE_AUTHOR_ID;
  return configuredId ? String(msg.from?.id) === String(configuredId) :
    String(msg.from?.username || '').toLowerCase() === candidate.author;
}
export function tradeId(chat, root, coin) {
  const source = sourceFromChat({ username: chat }) || MENTOR_SOURCE;
  return PREFIX + createHash('sha256').update([chat, source.thread, root, coin].join(':')).digest('hex');
}
function photoId(msg) {
  const photos = Array.isArray(msg?.photo) ? msg.photo : [];
  return clip(photos.filter(p => p.file_id && (!p.file_size || p.file_size <= MAX_PHOTO_BYTES)).at(-1)?.file_id, 250);
}
function tradeVisual(msg) {
  const own = photoId(msg);
  if (own) return own;
  const reply = msg?.reply_to_message;
  const source = sourceFromChat(msg.chat) || MENTOR_SOURCE;
  const validReply = reply && reply.message_id !== source.thread && isMentorMessage({
    ...reply, chat: reply.chat || msg.chat, message_thread_id: reply.message_thread_id ?? msg.message_thread_id,
  }, source);
  return validReply ? photoId(reply) : '';
}
// Public kanal sonuçları bazen "gold -1r güzel..." veya "+GOLD 1.26R" biçiminde
// gelir; yalnızca açık R içeren satırlar alınır. Bare "-1r" yalnızca doğrulanmış
// yanıtın paritesi varsa kullanılır. Haftalık özet ve koşullu cümleler hariçtir.
const PUBLIC_LEAD_DECOR_RE = /^[\s💹📊📈📉✅❌🛑🔴🔔⚠️]+/u;
const PUBLIC_RESULT_RE = /^[#$]?([a-z][a-z0-9]{1,14}(?:\/(?:usdt|usd))?)\s*[:：]?\s+([+\-−]\s*\d{1,3}(?:[.,]\d{1,3})?)\s*r(?!\w)/i;
const PUBLIC_LEAD_SIGN_RE = /^([+\-−])\s*([a-z][a-z0-9]{1,14}(?:\/(?:usdt|usd))?)\s+(\d{1,3}(?:[.,]\d{1,3})?)\s*r(?!\w)/i;
const PUBLIC_BARE_RE = /^([+\-−]\s*\d{1,3}(?:[.,]\d{1,3})?)\s*r(?!\w)(?:$|[\s.!✅❌])/i;
export function explicitPublicResults(text, rootText = '') {
  const value = String(text || '');
  // Haftalık özet çok sayıda işlemi tek mesajda sıralar; tek grafikle eşleştirilemez.
  if (/bu\s+hafta\s+aldığım\s+işlemler/i.test(value)) return [];
  const out = [], seen = new Set();
  for (const raw of value.slice(0, 4000).split(/\r?\n/)) {
    const line = raw.trim().replace(PUBLIC_LEAD_DECOR_RE, '');
    let coin = '', signed = '';
    let match = line.match(PUBLIC_RESULT_RE);
    if (match) { coin = match[1]; signed = match[2]; }
    else if ((match = line.match(PUBLIC_LEAD_SIGN_RE))) {
      coin = match[2];
      signed = (match[1] === '-' ? '-' : '+') + match[3];
    } else if ((match = line.match(PUBLIC_BARE_RE)) && rootText) {
      coin = mentorCoin(rootText);
      signed = match[1];
      if (coin === 'GENEL') continue;
    } else continue;
    const r = normalizeMentorR(signed);
    coin = String(coin).toUpperCase().replace(/\/(USDT|USD)$/, '');
    const key = coin + ':' + r;
    if (r === null || Math.abs(r) > 100 || !/^[A-Z][A-Z0-9]{1,14}$/.test(coin) || seen.has(key)) continue;
    seen.add(key);
    out.push({ coin, r });
  }
  return out;
}
export function hasExplicitPublicResult(text) {
  return explicitPublicResults(text).length > 0 || PUBLIC_BARE_RE.test(String(text || '').trim());
}
export function resultRecords(msg, historyImages = []) {
  if (!isMentorMessage(msg)) return [];
  const source = sourceFromChat(msg.chat) || MENTOR_SOURCE;
  const isPublic = source.username === PUBLIC_TRADE_SOURCE.username;
  const text = msg.text || msg.caption || '';
  const reply = msg.reply_to_message;
  const rootTextFromReply = clip(reply ? reply.text || reply.caption : '');
  // Reviewed BTCUSDT chart on the captionless public reply. A replaced image
  // must be reviewed again; never infer the pair from a message number alone.
  const reviewedPair = isPublic && msg.message_id === 2413 && reply?.message_id === 2270 &&
    !rootTextFromReply && historyImages.length === 1 &&
    createHash('sha256').update(Buffer.from(historyImages[0].split(',')[1] || '', 'base64')).digest('hex') ===
      '02bf833e2ddd5bf86dc48261cbb7dffc6271bfa3e66cf171123dc6fd4d0c942d' ? 'BTC' : '';
  const results = isPublic ? explicitPublicResults(text, rootTextFromReply || reviewedPair) : parseMentorResults(text);
  if (!results.length) return [];
  const validReply = reply && reply.message_id !== source.thread && isMentorMessage({
    ...reply, chat: reply.chat || msg.chat, message_thread_id: reply.message_thread_id ?? msg.message_thread_id,
  }, source);
  // Mentor kanalında yalnızca parite ile başlayan resimli paylaşımlar işlem/sonuç
  // olur. Public kanalda doğrulanmış yazarın açık R satırı, yanıt paritesinden
  // veya kendi sembolünden eşleştirilir; haftalık özet/koşullu cümle alınmaz.
  if (!isPublic && !hasPairPrefix(text)) return [];
  const visual = tradeVisual(msg);
  // Only the server's verified history importer supplies downloaded JPEG bytes.
  // They are image evidence, not Telegram file IDs; never manufacture a file ID.
  const historicalVisual = Array.isArray(historyImages) && historyImages.length <= 2 &&
    historyImages.some(image => typeof image === 'string' && /^data:image\/jpeg;base64,\/9j\//.test(image));
  if (!visual && !historicalVisual) return [];
  return results.map(({ coin, r }) => {
    const rootId = validReply ? reply.message_id : msg.message_id;
    // A multi-coin summary does not prove that one chart belongs to every coin.
    const rootText = clip(validReply ? reply.text || reply.caption : '');
    const rootCoins = results.filter(item => new RegExp('(?:^|[^A-Z0-9])' + item.coin + '(?:[^A-Z0-9]|$)', 'i').test(rootText));
    const matched = isPublic ? !!validReply || results.length === 1 :
      !!validReply && (results.length === 1 || (rootCoins.length === 1 && rootCoins[0].coin === coin));
    const image = matched ? photoId(reply) || (results.length === 1 ? photoId(msg) : '') : results.length === 1 ? photoId(msg) : '';
    return {
      id: tradeId(source.username, rootId, coin), coin, r, category: 'result',
      source: isPublic ? 'public' : 'mentorship',
      rootId, messageId: msg.message_id, chatId: String(msg.chat.id), threadId: source.thread,
      text: clip(text), rootText: matched ? rootText : '', photoId: photoId(msg) || image || visual,
      originalPhotoId: matched ? photoId(reply) : '',
      needsReview: !matched, date: Number(msg.date) || 0, version: Number(msg.edit_date || msg.date) || 0,
      singleResult: results.length === 1,
      link: sourceLink(source, msg.message_id),
      rootLink: matched ? sourceLink(source, rootId) : '',
      authorId: String(msg.from.id),
    };
  });
}
export function postRecords(msg) {
  if (!isMentorMessage(msg)) return [];
  const source = sourceFromChat(msg.chat) || MENTOR_SOURCE;
  const isPublic = source.username === PUBLIC_TRADE_SOURCE.username;
  const text = clip(msg.text || msg.caption);
  const visual = tradeVisual(msg);
  if (isPublic) {
    // Public kanal yalnızca açık sonuçlar için kullanılır; sohbet/grafik paylaşımları
    // özel mentor akışına karışmaz.
    return resultRecords(msg);
  }
  if (/^\//.test(text) || !visual || !hasPairPrefix(text)) return [];
  if (parseMentorResults(text).length) return resultRecords(msg);
  // Conflicting result lines are not converted into an active trade or result.
  if (text.split(/\r?\n/).some(line => parseMentorResults(line).length)) return [];
  return [{ id: tradeId(source.username, msg.message_id, 'POST'), category: classifyMentorPost(text),
    coin: mentorCoin(text), r: null, source: 'mentorship', rootId: msg.message_id, messageId: msg.message_id,
    text, rootText: '', photoId: visual, originalPhotoId: '', needsReview: false,
    date: Number(msg.date) || 0, version: Number(msg.edit_date || msg.date) || 0,
    link: sourceLink(source, msg.message_id), rootLink: '', authorId: String(msg.from.id), threadId: source.thread }];
}
const PAIR_MATCH_WINDOW_SEC = 21 * 86400;

// Bir sonuç mesajı yalnızca parite adıyla gelmişse (Telegram yanıtı yoksa),
// aynı paritenin en yakın önceki görselli paylaşımı "önce" grafiği olarak
// eşleştirilir. Eşleşme muhafazakârdır: tek sonuç satırı, aynı coin, daha eski
// mesaj, başka bir sonuç tarafından kullanılmamış grafik ve 21 gün sınırı.
export function pairBeforeCandidate(record, records) {
  if (!record || mentorCategory(record) !== 'result' || !record.needsReview) return null;
  // Açık bir yanıt varsa (rootId farklı) isim benzerliğiyle eski grafik eklenmez;
  // yalnızca yanıtsız, tek satırlık sonuçlar parite adıyla eşleşir.
  if (Number(record.rootId) !== Number(record.messageId)) return null;
  const coin = String(record.coin || '').toUpperCase();
  if (!/^[A-Z][A-Z0-9]{1,14}$/.test(coin)) return null;
  const date = Number(record.date) || 0;
  if (date <= 0) return null;
  const claimed = new Set();
  for (const item of records) {
    if (!item || item.id === record.id || mentorCategory(item) !== 'result' ||
        item.retracted || item.needsReview) continue;
    const root = Number(item.rootId);
    if (Number.isSafeInteger(root) && root > 0) claimed.add(root);
  }
  let best = null;
  for (const item of records) {
    if (!item || item.id === record.id || item.retracted || mentorCategory(item) === 'result') continue;
    if (String(item.coin || '').toUpperCase() !== coin || !item.hasImage) continue;
    const at = Number(item.date) || 0;
    if (!(at > 0) || at > date || date - at > PAIR_MATCH_WINDOW_SEC) continue;
    if (claimed.has(Number(item.messageId))) continue;
    if (!best || at > (Number(best.date) || 0) ||
        (at === Number(best.date) && Number(item.messageId) > Number(best.messageId))) best = item;
  }
  return best;
}

async function pairBeforeRecord(record) {
  await ensureMetadata();
  const candidate = pairBeforeCandidate(record, await scanMetadata());
  if (!candidate) return null;
  const row = await read(candidate.id);
  const raw = row?.record;
  if (!raw || raw.retracted) return null;
  const photo = String(raw.photoId || '');
  if (!photo || photo === record.photoId) return null;
  const messageId = Number(candidate.messageId) || Number(record.rootId);
  const source = sourceFromChat({ username: record.chatId }) || sourceFromChat({ username: record.source }) || MENTOR_SOURCE;
  return {
    ...record,
    originalPhotoId: photo,
    rootId: messageId,
    rootText: clip(raw.text || candidate.text),
    rootLink: sourceLink(source, messageId),
    needsReview: false,
    pairMatched: true,
  };
}

async function read(id) {
  const r = await fetch(BASE + '/rest/v1/edu_shared?id=eq.' + id + '&select=id,data,updated_at', { headers: headers(), signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error('storage_unavailable');
  const rows = await r.json();
  if (!Array.isArray(rows)) throw new Error('storage_unavailable');
  return rows[0] ? { record: openTrade(id, rows[0].data), revision: rows[0].updated_at } : null;
}
async function writeRecord(record, rowId = record.id) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const previous = await read(rowId), old = previous?.record;
    if (old && (old.version > record.version || (old.version === record.version && old.messageId > record.messageId))) return { outcome: 'stale', record: old };
    if (old?.images?.length && !record.images && !record.photoId && old.rootId === record.rootId) record = { ...record, images: old.images };
    const mediaFields = ['photoId','originalPhotoId','images','rootId','rootText','rootLink','needsReview','pairMatched','singleResult','imageCount','hasImage','category','reason','count'];
    if (old && old.version === record.version && old.messageId === record.messageId && old.r === record.r && old.text === record.text &&
        !!old.retracted === !!record.retracted && mediaFields.every(field => JSON.stringify(old[field]) === JSON.stringify(record[field]))) return { outcome: 'duplicate', record: old };
    // A later reply to the result itself is not silently linked to another chart.
    const stamp = new Date(Math.max(Date.now(), Date.parse(previous?.revision || '') + 1 || 0)).toISOString();
    const r = await fetch(BASE + '/rest/v1/edu_shared' + (previous ? '?id=eq.' + rowId + '&updated_at=eq.' + encodeURIComponent(previous.revision) : ''), {
      method: previous ? 'PATCH' : 'POST', headers: headers({ Prefer: 'return=representation' }),
      body: JSON.stringify({ ...(previous ? {} : { id: rowId }), data: sealTrade(rowId, record), updated_at: stamp }),
      signal: AbortSignal.timeout(8000),
    });
    if (r.status === 409) continue;
    if (!r.ok) throw new Error('storage_unavailable');
    const changed = await r.json();
    if (Array.isArray(changed) && changed.length === 1) return { outcome: 'saved', record };
  }
  throw new Error('conflict');
}
export function mentorMetadata(record) {
  const { photoId, originalPhotoId, images, authorId, chatId, ...meta } = record;
  return { ...meta, category: mentorCategory(record), hasImage: !!photoId || !!images?.length,
    imageCount: images?.length || (photoId ? 1 : 0) + (originalPhotoId && originalPhotoId !== photoId ? 1 : 0) };
}
export async function saveMentorResult(record) {
  const result = await writeRecord(record);
  await writeRecord(mentorMetadata(result.record), record.id.replace('mentortrade_', 'mentormeta_'));
  return result.outcome;
}
async function sharedRow(id) {
  const r = await fetch(BASE + '/rest/v1/edu_shared?id=eq.' + id + '&select=id,data,updated_at', { headers: headers(), signal: AbortSignal.timeout(10000) });
  if (!r.ok) throw new Error('storage_unavailable');
  const rows = await r.json(); if (!Array.isArray(rows)) throw new Error('storage_unavailable');
  return rows[0] || null;
}
async function scanMetadata() {
  const r = await fetch(BASE + '/rest/v1/edu_shared?id=like.mentormeta_*&select=id,data&limit=1001', { headers: headers(), signal: AbortSignal.timeout(10000) });
  if (!r.ok) throw new Error('storage_unavailable');
  const rows = await r.json();
  if (!Array.isArray(rows) || rows.length >= 1000) throw new Error('record_limit_requires_pagination');
  return rows.map(row => openTrade(row.id, row.data));
}
async function ensureMetadata() {
  if ((await sharedRow('mentor_metadata_ready'))?.data?.version === 1) return;
  const r = await fetch(BASE + '/rest/v1/edu_shared?id=like.mentortrade_*&select=id,data&limit=1001', { headers: headers(), signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error('storage_unavailable');
  const rows = await r.json();
  if (!Array.isArray(rows) || rows.length >= 1000) throw new Error('migration_incomplete');
  for (const row of rows) await writeRecord(mentorMetadata(openTrade(row.id, row.data)), row.id.replace('mentortrade_', 'mentormeta_'));
  const saved = await fetch(BASE + '/rest/v1/edu_shared?on_conflict=id', { method: 'POST', headers: headers({ Prefer: 'resolution=merge-duplicates' }),
    body: JSON.stringify({ id: 'mentor_metadata_ready', data: { version: 1 }, updated_at: new Date().toISOString() }), signal: AbortSignal.timeout(8000) });
  if (!saved.ok) throw new Error('migration_incomplete');
}
export async function publishMentorResults() {
  await ensureMetadata();
  for (let attempt = 0; attempt < 3; attempt++) {
    // Read projection revision BEFORE metadata so a concurrent newer projection
    // cannot be overwritten by a stale snapshot.
    const previous = await sharedRow(PUBLIC_ROW);
    const results = publicMentorResults(await scanMetadata());
    const r = await fetch(BASE + '/rest/v1/edu_shared' + (previous ? '?id=eq.' + PUBLIC_ROW + '&updated_at=eq.' + encodeURIComponent(previous.updated_at) : ''), {
      method: previous ? 'PATCH' : 'POST', headers: headers({ Prefer: 'return=representation' }),
      body: JSON.stringify({ ...(previous ? {} : { id: PUBLIC_ROW }), data: sealTrade(PUBLIC_ROW, { version: 1, results }),
        updated_at: new Date(Math.max(Date.now(), Date.parse(previous?.updated_at || '') + 1 || 0)).toISOString() }),
      signal: AbortSignal.timeout(10000),
    });
    if (r.status === 409) continue;
    if (!r.ok) throw new Error('projection_unavailable');
    const rows = await r.json(); if (Array.isArray(rows) && rows.length === 1) return results;
  }
  throw new Error('projection_conflict');
}
async function publicResults() {
  const row = await sharedRow(PUBLIC_ROW);
  if (!row) return publishMentorResults();
  const projection = openTrade(PUBLIC_ROW, row.data);
  if (!Array.isArray(projection?.results)) throw new Error('projection_unavailable');
  // Whitelist again even if the underlying row is corrupt.
  return publicMentorResults(projection.results, { projected: true });
}
export async function ingestMentorUpdate(update) {
  const msg = update?.message || update?.edited_message;
  // Public history is an explicit admin import, not a second live feed.
  if (!isMentorMessage(msg, MENTOR_SOURCE)) return { handled: false };
  const records = postRecords(msg);
  // Never allow an unauthenticated webhook to inject a result.
  if (!process.env.TELEGRAM_WEBHOOK_SECRET) throw new Error('webhook_secret_required');
  const receipt = (reason, count) => writeRecord({
    messageId: msg.message_id, date: Number(msg.date) || 0,
    version: Number(msg.edit_date || msg.date) || 0, receivedAt: Math.floor(Date.now() / 1000),
    reason, count,
  }, 'mentor_ingest_status');
  const skipReason = () => !hasPairPrefix(msg.text || msg.caption || '') ? 'missing_pair_prefix' :
    !tradeVisual(msg) ? 'missing_chart' : 'unrecognized_format';
  if (!records.length && !update.edited_message) {
    await receipt(skipReason(), 0);
    return { handled: false };
  }
  if (update.edited_message) {
    // A removed/changed result must not leave its old published R behind. This
    // bounded scan only runs on edits in this one author/topic, before upserts.
    await ensureMetadata();
    for (const old of await scanMetadata()) {
      if (old.messageId !== msg.message_id || records.some(record => record.id === old.id)) continue;
      await saveMentorResult({ ...old, retracted: true, version: Number(msg.edit_date || msg.date) || 0 });
    }
    if (!records.length) {
      await publishMentorResults(); await receipt(skipReason(), 0);
      return { handled: true, count: 0, results: [] };
    }
  }
  const results = [];
  for (const record of records) {
    let next = record;
    // Adıyla gelen tek sonuç, yanıtlasa da yanıtlamasa da aynı paritenin en
    // yakın önceki grafiğine bağlanabilir. Çok sembollü özet asla otomatik bağlanmaz.
    if (records.length === 1 && mentorCategory(record) === 'result' && record.needsReview) {
      try { next = (await pairBeforeRecord(record)) || record; }
      catch (e) { console.warn('mentor_pair_lookup_failed', String(e?.message || e).slice(0, 120)); }
    }
    results.push(await saveMentorResult(next));
  }
  if (records.some(record => mentorCategory(record) === 'result') || update.edited_message) await publishMentorResults();
  await receipt(records.some(record => mentorCategory(record) === 'result') ? 'result_saved' : 'post_saved', records.length);
  return { handled: true, count: records.length, results };
}
export function parseMentorWidget(html, id, source = MENTOR_SOURCE) {
  if (!html.includes('data-post="' + source.username + '/' + id + '"')) return null;
  const author = html.match(/class="tgme_widget_message_author_name" href="https:\/\/t\.me\/([^"]+)"/)?.[1];
  if (author?.toLowerCase() !== source.author) return null;
  const decode = value => value.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&amp;/g, '&');
  const text = decode(html.match(/class="tgme_widget_message_text js-message_text"[^>]*>([\s\S]*?)<\/div>/)?.[1] || '');
  const date = Date.parse(html.match(/<time datetime="([^"]+)"/)?.[1] || '');
  const reply = Number(html.match(new RegExp('class="tgme_widget_message_reply[^"]*" href="https:\\/\\/t\\.me\\/' + source.username + '\\/(\\d+)"'))?.[1] || 0);
  const photo = html.match(/class="tgme_widget_message_photo_wrap[^"]*"[^>]*background-image:url\('([^']+)'\)/)?.[1] || '';
  return { id: Number(id), text, date: Number.isFinite(date) ? Math.floor(date / 1000) : 0, reply,
    source: source.username,
    photo: /^https:\/\/cdn\d*\.telesco\.pe\/file\/[A-Za-z0-9_-]+\.jpg$/.test(photo) ? photo : '' };
}
async function widget(id, source = MENTOR_SOURCE) {
  if (!Number.isSafeInteger(id) || id < 1) throw new Error('invalid_message');
  for (const query of ['?embed=1&mode=tme', '?embed=1&single=1']) {
    const r = await fetch('https://t.me/' + source.username + '/' + id + query, { signal: AbortSignal.timeout(12000), redirect: 'manual' });
    if (!r.ok) throw new Error('telegram_unavailable');
    const html = await r.text();
    if (html.length > 200000) throw new Error('invalid_message');
    const parsed = parseMentorWidget(html, id, source);
    if (parsed) return parsed;
  }
  return null;
}
async function downloadImage(url) {
  const r = await fetch(url, { signal: AbortSignal.timeout(12000), redirect: 'manual' });
  if (!r.ok || Number(r.headers.get('content-length')) > 2000000) throw new Error('image_unavailable');
  const reader = r.body.getReader(), chunks = []; let size = 0;
  while (true) {
    const { done, value } = await reader.read(); if (done) break;
    size += value.length;
    if (size > 2000000) { await reader.cancel(); throw new Error('image_unavailable'); }
    chunks.push(Buffer.from(value));
  }
  const bytes = Buffer.concat(chunks);
  if (!(bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255)) throw new Error('image_unavailable');
  return 'data:image/jpeg;base64,' + bytes.toString('base64');
}
// Author-confirmed shorthand stops, reconciled with the weekly list (2532).
// Neither phrase is a general trading signal or a Telegram reply.
const reviewedStops = new Map([
  [2422, { root: 2418, text: 'üzdü üzdü', setup: 'GOLD ile başlayalım' }],
  [2526, { root: 2525, text: 'Malesef :(', setup: 'GOLD - Hızlı ölüm sevenlere' }],
]);
export async function importMentorHistory(id, source = MENTOR_SOURCE) {
  const result = await widget(id, source);
  if (!result) return { id, skipped: 'not_an_author_result' };
  const isPublic = source.username === PUBLIC_TRADE_SOURCE.username;
  const hasResult = item => isPublic ? hasExplicitPublicResult(item.text) : parseMentorResults(item.text).length > 0;
  const stop = isPublic && reviewedStops.get(id);
  if (stop) {
    if (result.text.trim() !== stop.text || result.reply !== source.thread) return { id, skipped: 'stop_not_verified' };
  } else if (!hasResult(result)) return { id, skipped: 'not_an_author_result' };
  const chain = [], seen = new Set([id]);
  let current = result;
  if (stop) {
    current = await widget(stop.root, source);
    if (!current?.photo || current.text.trim() !== stop.setup || !(result.date > current.date && result.date - current.date < 3600))
      return { id, skipped: 'setup_not_verified' };
    chain.push(current);
  }
  while (current.reply && current.reply !== source.thread && chain.length < 6) {
    if (seen.has(current.reply)) break;
    seen.add(current.reply);
    current = await widget(current.reply, source);
    if (!current) break;
    chain.push(current);
  }
  // Public kanalda yanıtsız, açık sembol+R içeren tek gönderi kendi grafiğiyle
  // yayımlanabilir; diğer tüm yollar topic zinciriyle doğrulanmalıdır.
  const topicVerified = current?.reply === source.thread ||
    (isPublic && !result.reply && !!result.photo && explicitPublicResults(result.text).length === 1);
  if (!topicVerified) return { id, skipped: 'topic_not_verified' };
  const root = chain.find(item => !hasResult(item)) || chain[0] || null;
  const message = item => ({ message_id: item.id, text: item.text, date: item.date, message_thread_id: source.thread,
    chat: { id: source.username, username: source.username, type: isPublic ? 'channel' : 'supergroup' },
    from: { id: process.env.TG_MENTOR_TRADE_AUTHOR_ID || 'widget:' + source.author, username: source.author } });
  // Public Telegram widgets cannot retrieve private history. Only independently
  // verified author/topic chains are imported; no client-supplied text/images.
  const msg = message(result);
  if (root) msg.reply_to_message = message(root);
  let images = [];
  for (const url of [...new Set([result.photo, root?.photo].filter(Boolean))]) images.push(await downloadImage(url));
  if (!images.length) return { id, skipped: 'result_photo_missing' };
  const records = resultRecords(stop ? { ...msg, text: 'GOLD -1R' } : msg, images);
  if (!records.length) return { id, skipped: 'not_an_author_result' };
  const outcomes = [];
  for (const record of records) {
    if (stop) {
      record.text = result.text;
      record.reviewedStop = true;
    }
    record.chatId = source.username; // Stable across widget and webhook imports.
    record.id = tradeId(source.username, record.rootId, record.coin);
    record.history = true;
    record.images = record.needsReview && records.length > 1 ? [] : images;
    outcomes.push(await saveMentorResult(record));
  }
  await publishMentorResults();
  return { id, source: source.username, count: records.length, images: images.length, outcomes };
}
async function telegram(method, body) {
  const token = process.env.TG_BOT_TOKEN;
  if (!token) throw new Error('telegram_not_configured');
  const r = await fetch('https://api.telegram.org/bot' + token + '/' + method, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}),
    signal: AbortSignal.timeout(12000),
  });
  const out = await r.json();
  if (!r.ok || !out.ok) throw Object.assign(new Error('telegram_unavailable'), { upstreamStatus: Number(out.error_code) || r.status });
  return out.result;
}
async function feedAccess(user) {
  // Tam akış yalnızca yöneticiye ve Breakout/Propr'dan 10K+ fonu onaylanmış
  // üyeye açılır. Diğer kayıtlı üyeler günde tek işlemlik günlük görünümü alır.
  // Misafir bu işleyiciye zaten ulaşamaz (401); admin/import kapıları ayrıdır.
  if (!user) return 'none';
  if (user.admin || await hasFundedAccess(user)) return 'member';
  return 'daily';
}
export default async function mentorTradesHandler(req, res) {
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('Vary', 'Authorization');
  if (req.method === 'GET' && req.query?.summary === '1') {
    try { return res.status(200).json({ ok: true, summary: mentorResultSummary(await publicResults()) }); }
    catch { return res.status(503).json({ ok: false, error: 'summary_unavailable' }); }
  }
  const user = await requestUser(req);
  if (!user) return res.status(401).json({ ok: false, error: 'unauthorized' });
  if (!['GET', 'POST'].includes(req.method)) return res.status(405).json({ ok: false, error: 'method_not_allowed' });
  let imageStage = 'access';
  try {
    if (req.method === 'POST') {
      if (!user.admin) return res.status(403).json({ ok: false, error: 'admin_required' });
      const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {};
      if (body.op === 'import') {
        if (!Array.isArray(body.ids) || body.ids.length > 4 || !body.ids.length || !body.ids.every(id => Number.isSafeInteger(id) && id > 6 && id < 10000000)) return res.status(400).json({ ok: false, error: 'invalid_messages' });
        const sources = { mentorship: MENTOR_SOURCE, alfatraderspublic: PUBLIC_TRADE_SOURCE, public: PUBLIC_TRADE_SOURCE };
        const source = Object.hasOwn(sources, body.source || 'mentorship') && sources[body.source || 'mentorship'];
        if (!source) return res.status(400).json({ ok: false, error: 'invalid_source' });
        const results = [];
        for (const id of [...new Set(body.ids)]) {
          try { results.push(await importMentorHistory(id, source)); }
          catch (error) {
            const known = ['image_unavailable','telegram_unavailable','storage_unavailable','projection_unavailable','projection_conflict','migration_incomplete'];
            return res.status(503).json({ ok: false, id, results, error: known.includes(error.message) ? error.message : 'import_failed' });
          }
        }
        return res.status(200).json({ ok: true, results });
      }
      if (!['status', 'connect'].includes(body.op)) return res.status(400).json({ ok: false, error: 'invalid_operation' });
      const [me, chat, hook] = await Promise.all([telegram('getMe'), telegram('getChat', { chat_id: '@alfakasim' }), telegram('getWebhookInfo')]);
      const member = await telegram('getChatMember', { chat_id: chat.id, user_id: me.id });
      const readable = ['administrator', 'creator'].includes(member.status) || (member.status === 'member' && me.can_read_all_group_messages === true);
      if (body.op === 'connect') {
        if (!readable) return res.status(409).json({ ok: false, error: 'bot_cannot_read_topic' });
        if (!process.env.TELEGRAM_WEBHOOK_SECRET || !process.env.SUPABASE_SERVICE_ROLE) return res.status(503).json({ ok: false, error: 'configuration_missing' });
        const url = telegramWebhookUrl();
        if (hook.url && hook.url !== url) return res.status(409).json({ ok: false, error: 'different_webhook' });
        await telegram('setWebhook', { url, secret_token: process.env.TELEGRAM_WEBHOOK_SECRET,
          allowed_updates: [...new Set([...(hook.allowed_updates || []), 'message', 'edited_message', 'callback_query', 'my_chat_member', 'chat_member'])],
          drop_pending_updates: false });
      }
      const allowed = Array.isArray(hook.allowed_updates) ? hook.allowed_updates : [];
      const connected = body.op === 'connect' || hook.url === telegramWebhookUrl();
      return res.status(200).json({ ok: true, readable, connected,
        webhookConflict: !!hook.url && hook.url !== telegramWebhookUrl(),
        messagesEnabled: body.op === 'connect' || !allowed.length || allowed.includes('message'),
        editsEnabled: body.op === 'connect' || !allowed.length || allowed.includes('edited_message'),
        pendingUpdates: Math.max(0, Number(hook.pending_update_count) || 0),
        lastDeliveryErrorAt: Number(hook.last_error_date) || null,
        lastIngest: (await read('mentor_ingest_status'))?.record || null,
        bot: me.username, chat: chat.title, thread: MENTOR_SOURCE.thread });
    }
    const access = await feedAccess(user);
    const member = access === 'member';
    // Guests cannot reach this handler; tagged/private media still stays behind
    // exact-id checks so no file IDs or private records leak through guesses.
    const imageId = req.query?.image ? String(req.query.image) : '';
    const index = Number(req.query?.index || 0);
    let publicAllowed = null, dailyAllowed = false;
    if (imageId) {
      if (!/^mentortrade_[a-f0-9]{64}$/.test(imageId)) return res.status(400).json({ ok: false, error: 'invalid_id' });
      if (![0, 1].includes(index)) return res.status(400).json({ ok: false, error: 'invalid_image' });
      if (!member) {
        let publicOk = false;
        try {
          publicAllowed = (await publicResults()).find(item => item.id === imageId) || null;
          // Teyit bekleyen kayıt yalnızca "sonra" görselini paylaşır; eski grafik yoktur.
          publicOk = !!publicAllowed && index < (publicAllowed.imageCount || 0) && !(publicAllowed.needsReview && index !== 0);
        } catch { publicAllowed = null; }
        if (!publicOk) {
          // Günlük görünümde yalnızca o günün tekil işleminin görseli açılır.
          // Depolama hatası burada yukarı fırlayıp 502 ile fail-closed davranır.
          await ensureMetadata();
          dailyAllowed = mentorDailyPick(await scanMetadata())?.id === imageId;
          if (!dailyAllowed) return res.status(403).json({ ok: false, error: 'access_required' });
        }
      }
    }
    if (imageId) {
      const id = imageId;
      imageStage = 'record';
      const row = await read(id);
      if (row?.record?.retracted) return res.status(404).json({ ok: false, error: 'image_missing' });
      if (!member && !dailyAllowed && (!publicAllowed || publicAllowed.id !== id)) {
        return res.status(403).json({ ok: false, error: 'access_required' });
      }
      const stored = row?.record?.images?.[index];
      // Records with an explicit stored image list have no further image to
      // fall back to on Telegram; guessing would surface the wrong chart.
      if (!stored && Array.isArray(row?.record?.images)) return res.status(404).json({ ok: false, error: 'image_missing' });
      if (stored && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(stored)) {
        res.setHeader('Content-Type', 'image/jpeg'); res.setHeader('X-Content-Type-Options', 'nosniff');
        return res.status(200).end(Buffer.from(stored.split(',')[1], 'base64'));
      }
      const photo = index === 1 ? row?.record?.originalPhotoId : row?.record?.photoId;
      if (!photo) return res.status(404).json({ ok: false, error: 'image_missing' });
      imageStage = 'telegram_file';
      const file = await telegram('getFile', { file_id: photo });
      imageStage = 'file_metadata';
      const imageFault = code => Object.assign(new Error('image_unavailable'), { imageCode: code });
      // getFile's trusted relative path is not guaranteed to be one flat
      // photos/*.jpg filename. Keep it same-origin and reject traversal instead.
      const path = typeof file.file_path === 'string' ? file.file_path : '';
      const segments = path.split('/');
      if (!path || path.length > 2048 || segments.some(part => !/^[a-zA-Z0-9_.-]+$/.test(part) || part === '.' || part === '..')) {
        throw imageFault('telegram_file_path_invalid');
      }
      if (file.file_size > MAX_PHOTO_BYTES) throw imageFault('telegram_image_too_large');
      imageStage = 'file_download';
      let downloadUrl = 'https://api.telegram.org/file/bot' + process.env.TG_BOT_TOKEN + '/' + segments.map(encodeURIComponent).join('/');
      let response;
      for (let hop = 0; hop <= 2; hop++) {
        response = await fetch(downloadUrl, { signal: AbortSignal.timeout(12000), redirect: 'manual' });
        if (![301, 302, 303, 307, 308].includes(response.status)) break;
        const location = response.headers.get('location');
        await response.body?.cancel();
        if (!location || hop === 2) throw imageFault('telegram_redirect_invalid');
        const target = new URL(location, downloadUrl);
        if (target.origin !== 'https://api.telegram.org' || target.username || target.password || !target.pathname.startsWith('/file/')) {
          throw imageFault('telegram_redirect_blocked');
        }
        downloadUrl = target.href;
      }
      if (!response.ok) throw Object.assign(new Error('image_unavailable'), { upstreamStatus: response.status });
      if (Number(response.headers.get('content-length')) > MAX_PHOTO_BYTES) throw imageFault('telegram_image_too_large');
      imageStage = 'file_bytes';
      const reader = response.body.getReader(), chunks = []; let size = 0;
      while (true) {
        const { done, value } = await reader.read(); if (done) break;
        size += value.length;
        if (size > MAX_PHOTO_BYTES) { await reader.cancel(); throw imageFault('telegram_image_too_large'); }
        chunks.push(Buffer.from(value));
      }
      const bytes = Buffer.concat(chunks);
      const jpeg = bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
      const png = bytes.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
      const webp = bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP';
      if (!jpeg && !png && !webp) throw new Error('image_unavailable');
      res.setHeader('Content-Type', jpeg ? 'image/jpeg' : png ? 'image/png' : 'image/webp');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      return res.status(200).end(bytes);
    }
    const month = resolveMentorMonth(req.query?.month);
    if (!month) return res.status(400).json({ ok: false, error: 'invalid_month' });
    const page = Number(req.query?.page || 0);
    if (!Number.isInteger(page) || page < 0 || page > 1000) return res.status(400).json({ ok: false, error: 'invalid_page' });
    if (req.query?.results === '1') {
      const results = await publicResults();
      const scoped = results.filter(record => month === 'all' || mentorMonthKey(record.date) === month);
      const summary = mentorResultSummary(scoped);
      const basis = mentorMonthBasis(month); if (basis) summary.basis = basis;
      return res.status(200).json({ ok: true, access: 'results',
        records: [...scoped].reverse().slice(page * 50, (page + 1) * 50), page, more: scoped.length > (page + 1) * 50,
        month, months: mentorMonths(results), monthly: mentorMonthly(results), summary, allTimeSummary: mentorResultSummary(results) });
    }
    if (access === 'daily') {
      // Fonsuz kayıtlı üye: ay/kategori/arama/sayfa ne olursa olsun yalnızca
      // en güncel tek işlem döner. Yeni işlem geldikçe günlük kayıt yenilenir;
      // aynı istekte birden fazla işlem asla dönmez.
      await ensureMetadata();
      const pick = mentorDailyPick(await scanMetadata());
      const results = await publicResults();
      const summary = mentorResultSummary(results);
      const pickMonth = pick ? mentorMonthKey(pick.date) : month;
      return res.status(200).json({ ok: true, access: 'daily', funded: false, dailyLimit: 1,
        records: pick ? [pick] : [], page: 0, more: false,
        month: pickMonth, months: pickMonth ? [pickMonth] : [], summary,
        allTimeSummary: mentorResultSummary(results) });
    }
    await ensureMetadata();
    const all = (await scanMetadata()).filter(record => !record.retracted);
    const scopedAll = month === 'all' ? all : all.filter(record => mentorMonthKey(record.date) === month);
    const completedRoots = new Set(all.filter(record => mentorCategory(record) === 'result' && !record.needsReview).map(record => record.rootId));
    const category = String(req.query?.category || 'all'), search = clip(req.query?.coin, 20).toUpperCase();
    if (!['all', 'trade', 'bias', 'result', 'post'].includes(category)) return res.status(400).json({ ok: false, error: 'invalid_category' });
    const filtered = scopedAll.filter(record => !(['trade','post'].includes(mentorCategory(record)) && completedRoots.has(record.messageId)) &&
      (category === 'all' || mentorCategory(record) === category) &&
      (!search || record.coin.includes(search))).sort((a,b) => b.date - a.date || b.id.localeCompare(a.id));
    const summary = mentorResultSummary(completedMentorResults(scopedAll));
    const basis = mentorMonthBasis(month); if (basis) summary.basis = basis;
    return res.status(200).json({ ok: true, access: 'member', funded: true, records: filtered.slice(page * 50, (page + 1) * 50),
      page, more: filtered.length > (page + 1) * 50, month, months: mentorMonths(all),
      monthly: mentorMonthly(completedMentorResults(all)), summary,
      allTimeSummary: mentorResultSummary(completedMentorResults(all)),
      counts: Object.fromEntries(['trade','bias','result','post'].map(kind => [kind, scopedAll.filter(record => mentorCategory(record) === kind && !(['trade','post'].includes(kind) && completedRoots.has(record.messageId))).length])) });
  } catch (error) {
    if (req.method === 'GET' && req.query?.image) {
      const codes = { access: 'image_access_unavailable', record: 'image_record_unreadable',
        telegram_file: 'telegram_file_unavailable', file_metadata: 'telegram_file_metadata_invalid',
        file_download: 'telegram_download_failed', file_bytes: 'telegram_image_bytes_invalid' };
      const detail = { ok: false, error: error.imageCode || codes[imageStage], stage: imageStage,
        upstreamStatus: Number(error.upstreamStatus) || null };
      // Never log tokens, file IDs, URLs, JWTs, raw Telegram descriptions or bytes.
      console.warn('mentor_image_failed', JSON.stringify(detail));
      return res.status(502).json(detail);
    }
    return res.status(503).json({ ok: false, error: 'mentor_trades_unavailable' });
  }
}
