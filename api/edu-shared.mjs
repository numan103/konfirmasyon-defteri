// Alfa Edu paylaşılan içerik — Supabase üzerinden paylaşım.
// Strateji 1: edu_shared tablosu (SQL ile oluşturulmalı, RLS açık).
// Strateji 2: journals tablosuna sabit satır + SUPABASE_SERVICE_ROLE (RLS atlar).
//
// İki veri kategorisi aynı uçtan servis edilir (Hobby plan 12 fonksiyon limiti):
//  - ?kind=channel  => trader kanalları (id='channels', journals ...e002)
//  - varsayılan     => Alfa Edu kurs içeriği (id='v1', journals ...e000)
import portfolio from '../lib/portfolio.mjs';
import landing from '../lib/landing.mjs';
import podcast from '../lib/podcast.mjs';
import youtubeLatest from '../lib/youtube-latest.mjs';
import eduFeedback from '../lib/edu-feedback.mjs';
import influencerContent from '../lib/influencer-content.mjs';
import { sendTelegram } from '../lib/telegram.mjs';
import { websiteNotifyTarget } from '../lib/website-notify.mjs';
import { FEATURES, isNew } from '../assets/site-features.mjs';
import { bearer, requestUser } from '../lib/auth.mjs';
import { sealChannels, openChannels } from '../lib/edu-channel-storage.mjs';
import { PAID_PLAN_IDS, isPaidItem, itemPlans, verifiedEduPlans, projectChannels, channelEditor } from '../lib/edu-access.mjs';
import eduTelegramInbox from '../lib/edu-telegram-inbox.mjs';
import eduProgress from '../lib/edu-progress.mjs';
import { readMagazineSnapshot, LEGACY_MAGAZINE_MESSAGES } from '../lib/telegram-magazine-source.mjs';
import { groupMagazineArticles } from '../assets/magazine-articles.mjs';
import { cleanPDF } from '../lib/edu-pdf.mjs';
import { chartShareHandler } from '../lib/chart-share.mjs';
const SUPABASE_URL = process.env.SUPABASE_URL || 'https://fssrtlpjqbavzomynwmg.supabase.co';
const SUPABASE_KEY = process.env.SUPABASE_PUBLISHABLE || 'sb_publishable_Zo8BS0jA6f0RBY0DIRUmvg_WsXngIx-';
const ROWS = {
  shared: { rowId: 'v1', journalUid: '00000000-0000-0000-0000-00000000e000' },
  channel: { rowId: 'channels', journalUid: '00000000-0000-0000-0000-00000000e002' },
  short: { rowId: 'shortlinks', journalUid: '00000000-0000-0000-0000-00000000e003' },
  features: { rowId: 'site-features' },
};

// Kanal yazımı kendi owner/editor kurallarını aşağıda uygular. Diğer yazma
// rotaları (shortlink, legacy section sync, feature announcement) buradan geçer.
async function requireEduWriter(req, res, adminOnly = false) {
  const user = await requestUser(req);
  if (!user) { res.status(401).json({ ok: false, error: 'unauthorized' }); return null; }
  if (adminOnly && !user.admin) { res.status(403).json({ ok: false, error: 'forbidden' }); return null; }
  return user;
}

const sbHeaders = (key) => ({
  apikey: key,
  ...(String(key).startsWith('sb_secret_') ? {} : { Authorization: 'Bearer ' + key }),
  'Content-Type': 'application/json',
});

async function readEduShared(rowId, key = SUPABASE_KEY) {
  const url = `${SUPABASE_URL}/rest/v1/edu_shared?id=eq.${rowId}&select=data`;
  const res = await fetch(url, { headers: sbHeaders(key) });
  if (res.status === 404) return { missing: true };
  if (!res.ok) return { error: `Supabase read ${res.status}: ${(await res.text()).slice(0, 160)}` };
  const rows = await res.json();
  return { data: (rows && rows[0] && rows[0].data) || null };
}

// AlfaNews — haftalık dergi. Salt okunur, herkese açık, kişisel veri taşımaz.
async function alfaNews(req, res) {
  if (req.method !== 'GET') return res.status(405).json({ ok: false, error: 'read_only' });
  try {
    const url = `${SUPABASE_URL}/rest/v1/alfanews?id=eq.1&select=data,updated_at`;
    const response = await fetch(url, { headers: sbHeaders(SUPABASE_KEY), cache: 'no-store' });
    if (!response.ok) return res.status(200).json({ ok: false, data: null, _warn: `Supabase read ${response.status}` });
    const rows = await response.json();
    const raw = rows && rows[0] && rows[0].data;
    if (!raw || typeof raw !== 'object') return res.status(200).json({ ok: true, data: null });
    const text = (value, max) => String(value == null ? '' : value).slice(0, max);
    // Dergi haftası ISO yıl-hafta anahtarıdır (2026-W50); yayın tarihinden ayrıdır.
    const weekKey = value => {
      const key = String(value == null ? '' : value).trim().toUpperCase();
      return /^\d{4}-W(0[1-9]|[1-4]\d|5[0-3])$/.test(key) ? key : '';
    };
    // data:image URL'leri 600 karaktere kırpılırsa bozulur (ERR_INVALID_URL).
    // Yalnızca eksiksiz base64 veri URI'lerini koru, kırıkları boş kabul et.
    const media = (value, max = 500000, stalePhoto = '') => {
      const s = String(value == null ? '' : value);
      // Telegram CDN hotlink'i zaten yasak; eski cdn*.telesco.pe adresleri
      // süresi dolduğu için 404 verir. Yalnızca arşivlenmiş dergi mesajının
      // doğrulanmış same-origin proxy adresine geçişe izin verilir.
      if (/^https?:\/\/cdn\d*\.telesco\.pe\//i.test(s)) {
        return /^\/api\/tg\?magPhoto=publicmag_\d+_\d+$/.test(stalePhoto) ? stalePhoto : '';
      }
      if (/^data:image\/(?:png|jpe?g|webp|gif);base64,/i.test(s)) {
        const payload = s.slice(s.indexOf(',') + 1);
        if (s.length <= max && /^[A-Za-z0-9+/]+={0,2}$/.test(payload) && payload.length % 4 === 0) return s;
        return '';
      }
      return text(s, 600);
    };
    // Telegram provenance is reduced to a numeric message id. Mentorship readers
    // must never receive a link back into the private Telegram source.
    const sourceMessageId = e => {
      const direct = Number(e && e.sourceMessageId);
      if (Number.isSafeInteger(direct) && direct > 0) return direct;
      const match = String(e && e.sourceLink || '').match(/^https:\/\/t\.me\/alfakasim\/977\/(\d+)$/);
      return match ? Number(match[1]) : 0;
    };
    // Magazine-channel posts and entries written by hand both belong in the reader.
    // Forum replies and undated seeds stay stored for the editor only.
    const channelEntries = (Array.isArray(raw.entries) ? raw.entries : []).filter(e =>
      e && !String(e.id || '').startsWith('alfa_news_') && !e.newsEventKey &&
      e.type !== 'update' && e.publishedAt &&
      ((Number(e.sourceThread) === 977 || sourceMessageId(e) > 0) ||
        (e.sourceKind === 'manual' && !!(text(e.title).trim() || text(e.body).trim())))
    );
    const parentIds = new Set(channelEntries.map(e => e.id));
    channelEntries.push(...(Array.isArray(raw.entries) ? raw.entries : []).filter(e =>
      e && e.type === 'update' && parentIds.has(e.relId) &&
      !String(e.id || '').startsWith('alfa_news_') && !e.newsEventKey));
    const entries = channelEntries.slice(-200).map(e => {
      const manual = !!(e && e.sourceKind === 'manual');
      return {
        id: text(e && e.id, 80),
        title: text(e && e.title, 200),
        body: text(e && e.body, 200000),
        pdf: cleanPDF(e && e.pdf),
        type: e && e.type === 'update' ? 'update' : '',
        relId: text(e && e.relId, 80),
        result: text(e && e.result, 200),
        authorId: text(e && e.authorId, 80),
        images: (function () {
          const msg = sourceMessageId(e);
          const legacy = LEGACY_MAGAZINE_MESSAGES.includes(msg);
          const own = Array.isArray(e && e.images) ? e.images.slice(0, 12)
            .map((u, i) => media(u, 500000, legacy ? '/api/tg?magPhoto=publicmag_' + msg + '_' + i : ''))
            .filter(Boolean) : [];
          const tg = Array.isArray(e && e.photoIds)
            ? (e.mediaGroupId ? e.photoIds.slice(0, 12) : e.photoIds.slice(-1)).map(id => text(id, 250)).filter(Boolean)
              .map(id => '/api/tg?magPhoto=' + encodeURIComponent(id))
            : [];
          return own.concat(tg).slice(0, 12);
        })(),
        beforeImg: media(e && e.beforeImg),
        afterImg: media(e && e.afterImg),
        ctaUrl: text(e && e.ctaUrl, 600),
        category: ['Haber', 'BTC Bias', 'Makro', 'Teknik Analiz'].includes(e && e.category) ? e.category : '',
        section: ['macro', 'btc', 'alt', 'gold', 'forex', 'edu'].includes(e && e.section) ? e.section : '',
        sourceMessageId: manual ? 0 : sourceMessageId(e),
        sourceKind: manual ? 'manual' : 'mentorship-magazine', sourceThread: manual ? 0 : 977,
        publishedAt: text(e && e.publishedAt, 40),
        weekKey: weekKey(e && e.weekKey),
      };
    });
    const publicEntries = await readMagazineSnapshot();
    for (const entry of publicEntries) {
      if (!entries.some(existing => existing.id === entry.id ||
          (sourceMessageId(existing) && sourceMessageId(existing) === sourceMessageId(entry)))) entries.push(entry);
    }
    const authors = Array.isArray(raw.authors) ? raw.authors.slice(0, 20).map(a => ({
      id: text(a && a.id, 80),
      name: text(a && a.name, 120),
      specialty: text(a && a.specialty, 120),
      photo: media(a && a.photo),
    })) : [];
    if (!authors.some(a => a.id === 'traderahmetd')) authors.push({ id: 'traderahmetd', name: 'Trader Ahmet', specialty: 'Piyasa analizi', photo: '' });
        const homeSections = {};
    const hs = raw.homeSections && typeof raw.homeSections === 'object' ? raw.homeSections : {};
    ['macro','btc','alt','gold','forex','edu'].forEach(id => {
      const v = hs[id] && typeof hs[id] === 'object' ? hs[id] : {};
      const title = text(v.title, 120);
      const note = text(v.note, 4000);
      const sectionWeekKey = weekKey(v.weekKey);
      const images = Array.isArray(v.images) ? v.images.slice(0, 12).map(u => media(u)).filter(Boolean) : [];
      const updates = (Array.isArray(v.updates) ? v.updates : []).slice(-50).filter(u => u && typeof u === 'object').map(u => ({
        id: text(u.id,80), title: text(u.title,120), body: text(u.body,4000),
        publishedAt: text(u.publishedAt,40), weekKey: weekKey(u.weekKey),
        images: (Array.isArray(u.images) ? u.images : []).slice(0,12).map(url => media(url)).filter(Boolean),
      })).filter(u => u.id && (u.body.trim() || u.images.length));
      if (title || note || images.length || updates.length) homeSections[id] = { ...(sectionWeekKey ? { weekKey: sectionWeekKey } : {}), ...(title ? { title } : {}), ...(note ? { note } : {}), ...(images.length ? { images } : {}), ...(updates.length ? { updates } : {}) };
    });
    return res.status(200).json({ ok: true, updatedAt: rows[0].updated_at || null, data: {
      issueNo: Number.isFinite(raw.issueNo) ? raw.issueNo : 1,
      weekLabel: text(raw.weekLabel, 120),
      coverBg: media(raw.coverBg),
      coverTheme: raw.coverTheme === 'custom' ? 'custom' : 'editorial',
      ctaLabel: text(raw.ctaLabel, 120),
      ctaUrl: text(raw.ctaUrl, 600),
      rosterVer: 2,
      authorsSeeded: true,
      authors,
      homeSections,
      entries: groupMagazineArticles(entries).sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt)).slice(0, 60),
    } });
  } catch (error) {
    console.error('edu-shared hatası:', error);
    return res.status(200).json({ ok: false, data: null, _warn: 'alfanews hatası: ' + (error.message || 'bilinmeyen hata') });
  }
}

async function writeEduShared(rowId, data, key = SUPABASE_KEY) {
  const url = `${SUPABASE_URL}/rest/v1/edu_shared`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { ...sbHeaders(key), Prefer: 'resolution=merge-duplicates' },
    body: JSON.stringify({ id: rowId, data }),
  });
  if (res.status === 404) return { missing: true };
  if (!res.ok) return { error: `Supabase write ${res.status}: ${(await res.text()).slice(0, 160)}` };
  return { ok: true };
}

async function readJournal(journalUid) {
  const key = process.env.SUPABASE_SERVICE_ROLE;
  if (!key) return { missing: true };
  const url = `${SUPABASE_URL}/rest/v1/journals?user_id=eq.${journalUid}&select=data`;
  const res = await fetch(url, { headers: sbHeaders(key) });
  if (!res.ok) return { error: `Journal read ${res.status}` };
  const rows = await res.json();
  return { data: (rows && rows[0] && rows[0].data) || null };
}

async function writeJournal(journalUid, data) {
  const key = process.env.SUPABASE_SERVICE_ROLE;
  if (!key) return { missing: true };
  const url = `${SUPABASE_URL}/rest/v1/journals`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { ...sbHeaders(key), Prefer: 'resolution=merge-duplicates' },
    body: JSON.stringify({ user_id: journalUid, data, updated_at: new Date().toISOString() }),
  });
  if (!res.ok) return { error: `Journal write ${res.status}: ${(await res.text()).slice(0, 160)}` };
  return { ok: true };
}

function emptyChannels() { return { traders: {}, order: [] }; }

// Erişim/gating yardımcıları: lib/edu-access.mjs

function channelCapacityError(c) {
  if (!c || typeof c !== 'object') return '';
  if ((c.secMeta?.length || 0) > 50 || Object.keys(c.sections || {}).length > 50) return 'En fazla 50 bölüm saklanabilir.';
  for (const [sid, topics] of Object.entries(c.sections || {})) {
    if (!Array.isArray(topics)) continue;
    const journal = Array.isArray(c.secMeta) && c.secMeta.some(s => s?.id === sid && s.kind === 'journal');
    if (topics.length > (journal ? 1000 : 200)) return journal ? 'Günlükte en fazla 1000 gün saklanabilir; yeni bir günlük bölümü aç.' : 'Bir bölümde en fazla 200 konu saklanabilir.';
    for (const topic of topics) {
      if ((topic?.videos?.length || 0) > 200) return 'Bir konu/günde en fazla 200 içerik saklanabilir.';
      for (const item of Array.isArray(topic?.videos) ? topic.videos : []) {
        if ((item?.photos?.length || 0) > 10 || (item?.vids?.length || 0) > 30) return 'Bir içerikte en fazla 10 görsel ve 30 ek video saklanabilir.';
        if (String(item?.body || '').length > 40000 || String(item?.tricks || '').length > 12000) return 'Açıklama 40.000, trick metni 12.000 karakteri aşamaz.';
      }
    }
  }
  return '';
}

function sanitizeChannel(c) {
  if (!c || typeof c !== 'object') return null;
  const id = String(c.id || '').trim().slice(0, 120);
  if (!/^[a-zA-Z0-9_-]+$/.test(id) || ['__proto__', 'constructor', 'prototype'].includes(id)) return null;
  const name = String(c.name || '').trim().slice(0, 80);
  if (!name) return null;
  const bio = String(c.bio || '').trim().slice(0, 500);
  const editors = Array.isArray(c.editors)
    ? Array.from(new Set(c.editors.map(e => String(e || '').trim().toLowerCase().slice(0, 120)).filter(Boolean))).slice(0, 20)
    : [];
  const clean = {
    id,
    name,
    bio,
    editors,
    owner: String(c.owner || '').trim().toLowerCase().slice(0, 120),
    seeded: c.seeded === true,
    createdAt: typeof c.createdAt === 'number' ? c.createdAt : Date.now(),
    sections: {},
    secMeta: Array.isArray(c.secMeta)
      ? c.secMeta.slice(0, 50).map(s => ({ id: String((s && s.id) || '').slice(0, 60), title: String((s && s.title) || '').slice(0, 120), kind: s?.kind === 'journal' ? 'journal' : 'course', access: isPaidItem(s) ? 'paid' : 'free', plans: isPaidItem(s) ? itemPlans(s) : [] })).filter(s => s.id && !['__proto__', 'constructor', 'prototype'].includes(s.id))
      : null,
  };
  const secs = (c.sections && typeof c.sections === 'object') ? c.sections : {};
  Object.keys(secs).forEach(sid => {
    if (['__proto__', 'constructor', 'prototype'].includes(sid)) return;
    const arr = Array.isArray(secs[sid]) ? secs[sid] : [];
    clean.sections[String(sid).slice(0, 60)] = arr.map(t => ({
      id: String((t && t.id) || '').slice(0, 60),
      title: String((t && t.title) || '').slice(0, 200),
      level: String((t && t.level) || '').slice(0, 30),
      videos: Array.isArray(t && t.videos)
        ? t.videos.slice(0, 200).map(v => {
            const vtype = String((v && v.type) || 'video').toLowerCase();
            // video dışındaki tüm içerik türleri (article/post/foto) zengin "not"a normalleştirilir;
            // foto kayıtları URL'sini notun foto listesinin ilk fotoğrafı olarak taşır.
            const isNote = (vtype === 'article' || vtype === 'post' || vtype === 'not' || vtype === 'foto');
            const photos = [];
            if (vtype === 'foto' && v && v.url && !v.photos?.length) photos.push({ url: String(v.url).trim().slice(0, 500000), caption: '' });
            if (Array.isArray(v && v.photos)) {
              v.photos.slice(0, 10).forEach(p => {
                const u = String((p && p.url) || '').trim().slice(0, 500000);
                if (!u) return;
                photos.push({ url: u, caption: String((p && p.caption) || '').trim().slice(0, 500) });
              });
            }
            return {
              id: String((v && v.id) || '').slice(0, 60),
              title: String((v && v.title) || '').slice(0, 200),
              url: String((v && v.url) || '').slice(0, 600),
              type: isNote ? 'not' : 'video',
              access: isPaidItem(v) ? 'paid' : 'free',
              plans: isPaidItem(v) ? itemPlans(v) : [],
              body: String((v && v.body) || '').slice(0, 40000),
              tricks: String((v && v.tricks) || '').slice(0, 12000),
              publishedAt: Number.isFinite(v?.publishedAt) ? v.publishedAt : null,
              journalDate: /^\d{4}-\d{2}-\d{2}$/.test(v?.journalDate || '') ? v.journalDate : '',
              photos,
              // içeriğe gömülü ek videolar ({{video:N}} işaretleri bunlara bakar)
              vids: Array.isArray(v && v.vids)
                ? v.vids.slice(0, 30).map(x => {
                    const vu = String((typeof x === 'string' ? x : (x && x.url)) || '').trim().slice(0, 600);
                    return vu ? { url: vu } : null;
                  }).filter(Boolean)
                : [],
            };
          })
        : [],
    })).filter(t => t.id);
  });
  return clean;
}

// Yeni özellik bildirimi: kayıt defterindeki "yeni" satırları Telegram'a gönderir.
// edu_shared içinde hangi id'lerin bildirildiği tutulur; aynı özellik iki kez haber olmaz.
async function siteFeatures(req, res) {
  if (req.method === 'GET') {
    return res.status(200).json({
      ok: true,
      features: FEATURES.filter(f => isNew(f)).map(f => ({ id: f.id, label: f.label, since: f.since })),
    });
  }
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'method_not_allowed' });
  if (!await requireEduWriter(req, res, true)) return;

  const token = (process.env.TG_BOT_TOKEN || '').trim();
  const target = websiteNotifyTarget();
  if (!token || !target.ready) return res.status(200).json({ ok: true, skipped: true, reason: 'telegram_not_configured' });

  let body = {};
  try { body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {}); } catch { /* boş gövde */ }
  const requested = Array.isArray(body && body.features)
    ? body.features.map(x => String(x || '').slice(0, 80))
    : null;

  // Bildirim durumu RLS'e takılmasın; service-role varsa onunla oku/yaz.
  const stateKey = (process.env.SUPABASE_SERVICE_ROLE || SUPABASE_KEY).trim();
  const cur = await readEduShared(ROWS.features.rowId, stateKey);
  if (cur.error) return res.status(200).json({ ok: false, error: cur.error });
  const data = cur.data && typeof cur.data === 'object' ? cur.data : {};
  const announced = Array.isArray(data.announced) ? data.announced.map(x => String(x)) : [];
  const pending = FEATURES.filter(f =>
    isNew(f) && !announced.includes(f.id) && (!requested || requested.includes(f.id))
  );
  if (!pending.length) return res.status(200).json({ ok: true, sent: 0, announced });

  const lines = pending.map(f => '• ' + (f.icon || '✦') + ' ' + f.label + ' — ' + (f.desc || '')).join('\n');
  const text = '🆕 Alfa Traders — yeni özellik\n\n' + lines + '\n\n#yeniözellik';
  const sent = await sendTelegram(text, target.chat, target.thread);
  if (sent.http !== 200 || !sent.ok) {
    return res.status(200).json({ ok: false, error: 'telegram_send_failed', status: sent.http });
  }

  const next = {
    announced: announced.concat(pending.map(f => f.id)).slice(-200),
    updatedAt: new Date().toISOString(),
  };
  const saved = await writeEduShared(ROWS.features.rowId, next, stateKey);
  if (!saved.ok) return res.status(200).json({ ok: true, sent: pending.length, warn: saved.error });
  return res.status(200).json({ ok: true, sent: pending.length, announced: next.announced });
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.query?.kind === 'chart') return chartShareHandler(req, res);
  if (req.query?.kind === 'channel' && ['telegram-inbox', 'daily-notes'].includes(req.query?.view)) return eduTelegramInbox(req, res);
  if (req.query?.kind === 'feedback') return eduFeedback(req, res);
  if (['influencer-content', 'influencer-progress'].includes(req.query?.kind)) return influencerContent(req, res);
  if (req.query?.kind === 'portfolio') return portfolio(req, res);
  if (req.query?.kind === 'landing') return landing(req, res);
  if (req.query?.kind === 'podcast') return podcast(req, res);
  if (req.query?.kind === 'youtube') return youtubeLatest(req, res);
  if (req.query?.kind === 'news') return alfaNews(req, res);
  if (req.query?.kind === 'site-features') return siteFeatures(req, res);
  if (req.query?.kind === 'progress') return eduProgress(req, res);

  const isChannel = String(req.query && req.query.kind) === 'channel';
  if (isChannel) { res.setHeader('Cache-Control', 'private, no-store'); res.setHeader('Vary', 'Authorization'); }
  const isShort = String(req.query && req.query.kind) === 'short';
  const meta = isShort ? ROWS.short : (isChannel ? ROWS.channel : ROWS.shared);

  // Ortak oku/yaz katmanı
  const load = async () => {
    const r = await readEduShared(meta.rowId);
    if (r.data) return { data: isChannel ? openChannels(r.data) : r.data, warn: '' };
    if (!r.error && !r.missing) return { data: isChannel ? emptyChannels() : null, warn: '' };
    const j = await readJournal(meta.journalUid);
    if (j.data) return { data: isChannel ? openChannels(j.data) : j.data, warn: '' };
    return { data: isChannel ? emptyChannels() : null, warn: r.error || (r.missing ? 'edu_shared tablosu yok (SQL kurulumu gerekli)' : '') || j.error || '' };
  };
  const store = async (data) => {
    if (isChannel && !process.env.SUPABASE_SERVICE_ROLE) return { ok: false, error: 'channel_storage_unavailable' };
    const payload = isChannel ? sealChannels(data) : data;
    const r = await writeEduShared(meta.rowId, payload, isChannel ? process.env.SUPABASE_SERVICE_ROLE : SUPABASE_KEY);
    if (r.ok) return { ok: true };
    if (!r.missing) return { ok: false, error: r.error };
    const j = await writeJournal(meta.journalUid, payload);
    if (j.ok) return { ok: true };
    return { ok: false, error: j.error || 'Paylaşım depolaması hazır değil.' };
  };

  if (req.method === 'GET') {
    if (isShort) {
      const code = String(req.query.code || '').trim().slice(0, 40);
      const cur = await load();
      const map = (cur.data && cur.data.links) || {};
      const target = code ? (map[code] || null) : null;
      return res.status(200).json({ ok: true, found: !!target, target });
    }
    if (isChannel) {
      let cur;
      try { cur = await load(); } catch { return res.status(503).json({ ok: false, error: 'channel_storage_unavailable' }); }
      if (cur.warn) return res.status(503).json({ ok: false, error: 'channel_storage_unavailable' });
      const base = cur.data && cur.data.traders ? cur.data : emptyChannels();
      const user = bearer(req) ? await requestUser(req) : null;
      // Site sections are open to every registered account. Paid EDU packages
      // remain tied to their own verified purchase; only admins see them all.
      const privileged = !!(user && user.admin);
      const plans = privileged ? PAID_PLAN_IDS : (user ? await verifiedEduPlans(user) : new Set());
      res.setHeader('Cache-Control', 'private, no-store');
      return res.status(200).json({ ok: true, data: projectChannels(base, { privileged, plans, user }), _warn: cur.warn || undefined });
    }
    const r = await load();
    if (r.data) return res.status(200).json(r.data);
    const warn = r.warn;
    return res.status(200).json({ sections: {}, sel: {}, selVid: {}, _warn: warn || undefined });
  }

  if (req.method === 'POST') {
    let body;
    try { body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {}); } catch (e) { return res.status(400).json({ error: 'Invalid JSON body' }); }

    if (isShort) {
      if (!await requireEduWriter(req, res)) return;
      const tgt = body && body.target;
      if (!tgt || !tgt.ch) return res.status(400).json({ error: 'target.ch gerekli' });
      const cleanT = {
        ch: String(tgt.ch).trim().slice(0, 120),
        sec: tgt.sec ? String(tgt.sec).trim().slice(0, 60) : null,
        t: tgt.t ? String(tgt.t).trim().slice(0, 60) : null,
        v: tgt.v ? String(tgt.v).trim().slice(0, 60) : null,
      };
      if (!cleanT.ch) return res.status(400).json({ error: 'target.ch gerekli' });
      const cur = await load();
      const map = (cur.data && cur.data.links && typeof cur.data.links === 'object') ? cur.data.links : {};
      let code = null;
      Object.keys(map).forEach(k => {
        if (code) return;
        const m = map[k];
        if (m && m.ch === cleanT.ch && (m.sec || null) === cleanT.sec && (m.t || null) === cleanT.t && (m.v || null) === cleanT.v) code = k;
      });
      if (!code) {
        do { code = Math.random().toString(36).slice(2, 8); } while (map[code]);
        map[code] = cleanT;
        const s = await store({ links: map });
        if (!s.ok) return res.status(500).json({ error: s.error });
      }
      return res.status(200).json({ ok: true, code, target: cleanT });
    }

    if (!isChannel && (body.trader || body.channel || body.remove || body.traders)) return res.status(400).json({ error: 'channel_route_required' });
    if (isChannel) {
      res.setHeader('Cache-Control', 'private, no-store');
      const user = await requestUser(req);
      if (!user) return res.status(401).json({ error: 'unauthorized' });
      if (Buffer.byteLength(JSON.stringify(body)) > 2800000) return res.status(413).json({ error: 'channel_too_large' });
      let cur;
      try { cur = await load(); } catch { return res.status(503).json({ error: 'channel_storage_unavailable' }); }
      if (cur.warn) return res.status(503).json({ error: 'channel_storage_unavailable' });
      const base = (cur.data && cur.data.traders) ? JSON.parse(JSON.stringify(cur.data)) : emptyChannels();
      if (!base.traders || typeof base.traders !== 'object') base.traders = {};
      if (!Array.isArray(base.order)) base.order = [];

      if (body.remove) {
        if (!user.admin) return res.status(403).json({ error: 'forbidden' });
        const id = String(body.remove);
        if (base.traders[id]) {
          delete base.traders[id];
          base.order = base.order.filter(x => x !== id);
          const s = await store(base);
          if (!s.ok) return res.status(500).json({ error: s.error });
        }
        return res.status(200).json({ ok: true });
      }

      const capacityError = channelCapacityError(body.trader || body.channel);
      if (capacityError) return res.status(413).json({ error: 'channel_limit_exceeded', detail: capacityError });
      const ch = sanitizeChannel(body.trader || body.channel);
      if (!ch) return res.status(400).json({ error: 'trader (id + name) gerekli' });
      const existing = Object.hasOwn(base.traders, ch.id) ? base.traders[ch.id] : null;
      if (existing ? !channelEditor(existing, user) : !user.admin) return res.status(403).json({ error: 'forbidden' });
      if (!user.admin) {
        ch.owner = existing.owner || '';
        ch.editors = existing.editors || [];
      }
      if (base.traders[ch.id]) {
        const old = base.traders[ch.id];
        ch.createdAt = old.createdAt || ch.createdAt;
      } else {
        base.order.push(ch.id);
      }
      base.traders[ch.id] = ch;
      const s = await store(base);
      if (!s.ok) return res.status(500).json({ error: s.error });
      return res.status(200).json({ ok: true, trader: ch });
    }

    if (!await requireEduWriter(req, res, true)) return;
    if (!body || !body.sections) return res.status(400).json({ error: 'Missing sections in body' });
    const clean = { sections: body.sections || {}, sel: body.sel || {}, selVid: body.selVid || {} };
    const r = await store(clean);
    if (r.ok) return res.status(200).json({ ok: true, via: 'edu_shared' });
    return res.status(500).json({ error: r.error || 'Paylaşım depolaması hazır değil. Supabase SQL kurulumu veya SUPABASE_SERVICE_ROLE env gerekli.' });
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
