// Coinalyze gunluk BTC ozeti.
//
// Resmi Coinalyze API'sinden (COINALYZE_API_KEY) su uc veriyi ceker:
//   - Spot CVD (24s): BTC spot marketlerinin alim-satim hacim farki (base coin)
//   - Long/Short orani: BTC perp marketlerinin long/short hesap orani ortalamasi
//   - Acik pozisyon (OI): BTC perp marketlerinin USD cinsinden toplami
//
// Gunde bir kez, Istanbul 11:00'de website bildirim konusuna (/434) tek mesaj gonderir.
// Ayni gun icin ikinci mesaj atilmaz; durum edu_shared/coinalyze_daily satirinda
// tutulur. Veri eksikse mesaj gonderilmez (uydurma/partial veri yok).
import { istanbul, dayKey } from './macro/core.mjs';
import { timingSafeEqual } from 'node:crypto';
import { requestUser, adminEmails } from './auth.mjs';
import { sendTelegram, sendTelegramPhoto } from './telegram.mjs';
import { websiteNotifyTarget } from './website-notify.mjs';
import { renderCoinalyzePng } from './coinalyze-worker-image.mjs';

const API = 'https://api.coinalyze.net/v1';
const SUPABASE_URL = process.env.SUPABASE_URL || 'https://fssrtlpjqbavzomynwmg.supabase.co';
const FALLBACK_PUB = 'sb_publishable_Zo8BS0jA6f0RBY0DIRUmvg_WsXngIx-';
const ROW_ID = 'coinalyze_daily';
// Each symbol consumes one API call and the key allows 40 calls/minute.
// 19 spot + 15 OI + 5 LSR + 1 market-list call = 40 calls per run.
const OI_LIMIT = 15;
const LSR_LIMIT = 5;
const MAX = 20;
// Coinalyze BTC spot CVD sayfasinin varsayilan 19 marketi.
const SPOT_SYMBOLS = [
  'BTCUD.A', 'BTCUSDC.A', 'BTCUSD.A',
  'BTCUSD.F', 'BTCUSDT.F',
  'BTCUSD.B', 'BTCUSDC.B', 'BTCUSDT.B',
  'sBTCUSD.6', 'sBTCUSDC.6', 'sBTCUSDT.6',
  'BTCUSD.C', 'BTCUSDT.C',
  'BTCUSD.G',
  'BTCUSD.K', 'BTCUSDC.K', 'BTCUSDT.K',
  'BTCUSDC.P', 'BTCUSD.P',
];
const EXCHANGE_PRIORITY = { Binance: 0, Bitfinex: 1, Bybit: 2, Deribit: 3, Huobi: 4, Hyperliquid: 5, Kraken: 6, OKX: 7, 'WOO X': 8, dYdX: 9 };
// API borsayi kodla dondurebilir (A = Binance, .6 = Bybit ...).
const EXCHANGE_CODE = { A: 'Binance', F: 'Bitfinex', 6: 'Bybit', 2: 'Deribit', 4: 'Huobi', H: 'Hyperliquid', K: 'Kraken', 3: 'OKX', W: 'WOO X', 8: 'dYdX' };
// Coinalyze'nin BTC OI sayfasindaki varsayilan kontrat seti bu borsalardan olusur.
const OI_EXCHANGES = new Set(Object.keys(EXCHANGE_PRIORITY));

function exchangeKey(market) {
  const raw = String((market && market.exchange) || '');
  return EXCHANGE_CODE[raw] || raw;
}
function exchangeRank(market) {
  const rank = EXCHANGE_PRIORITY[exchangeKey(market)];
  return rank == null ? 50 : rank;
}
function quoteRank(market) {
  const quote = String((market && market.quote_asset) || '').toUpperCase();
  if (quote === 'USD') return 0;
  if (quote === 'USDT') return 1;
  if (quote === 'USDC') return 2;
  return 3;
}
function byPriority(a, b) {
  return exchangeRank(a) - exchangeRank(b) || quoteRank(a) - quoteRank(b) || String(a.symbol).localeCompare(String(b.symbol));
}
function byOiPriority(a, b) {
  return (b.is_perpetual === true ? 1 : 0) - (a.is_perpetual === true ? 1 : 0)
    || exchangeRank(a) - exchangeRank(b)
    || quoteRank(a) - quoteRank(b)
    || String(a.symbol).localeCompare(String(b.symbol));
}
// Coinalyze LSR sayfasinin varsayilan bes marketi.
const LSR_SYMBOLS = ['BTCUSD_PERP.A', 'BTCUSDC_PERP.A', 'BTCUSDT_PERP.A', 'BTCUSD.6', 'BTCUSDT.6'];

function apiKey() { return String(process.env.COINALYZE_API_KEY || '').trim(); }
function supabaseKey(write) {
  const secret = String(process.env.SUPABASE_SERVICE_ROLE || '').trim();
  if (write && secret) return secret;
  return String(process.env.SUPABASE_PUBLISHABLE || FALLBACK_PUB).trim();
}
function sbHeaders(key) {
  const h = { apikey: key, 'Content-Type': 'application/json' };
  if (!key.startsWith('sb_secret_')) h.Authorization = 'Bearer ' + key;
  return h;
}
function target() {
  return websiteNotifyTarget();
}

async function apiGet(path, params, key) {
  const qs = new URLSearchParams(params || {}).toString();
  const url = API + path + (qs ? '?' + qs : '');
  const r = await fetch(url, { headers: { api_key: key }, signal: AbortSignal.timeout(9000) });
  if (!r.ok) {
    let detail = '';
    try { detail = (await r.text()).slice(0, 120); } catch { /* ignore */ }
    throw new Error('coinalyze_' + path.replace(/[^a-z]/gi, '') + '_' + r.status + (detail ? '_' + detail : ''));
  }
  return r.json();
}

function chunk(list, size) {
  const out = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}
function hourCutoff(now) {
  const sec = Math.floor(Number(now) / 1000);
  return Math.floor(sec / 3600) * 3600;
}
function lastAtOrBefore(history, at) {
  const rows = Array.isArray(history) ? history : [];
  let found = null;
  for (const row of rows) {
    if (Number(row.t) <= at) found = row;
    else break; // API ascending
  }
  return found;
}

export function computeCvd(series, at) {
  const from = at - 24 * 3600;
  let coin = 0, usd = 0, bars = 0, volume = 0;
  for (const item of series || []) {
    for (const row of item.history || []) {
      const t = Number(row.t);
      if (!(t > from && t <= at)) continue;
      const v = Number(row.v), bv = Number(row.bv);
      if (!Number.isFinite(v) || !Number.isFinite(bv) || v <= 0 || bv < 0 || bv > v) continue;
      const delta = bv - (v - bv); // alim - satim (base coin)
      coin += delta;
      usd += delta * (Number(row.c) || 0);
      bars++;
      volume += v;
    }
  }
  return { coin, usd, bars, volume };
}

export function sumOi(series, at) {
  let total = 0, count = 0;
  for (const item of series || []) {
    const row = lastAtOrBefore(item.history, at);
    if (!row) continue;
    const c = Number(row.c);
    if (!Number.isFinite(c)) continue;
    total += c;
    count++;
  }
  return { total, count };
}

export function averageLsr(series, at) {
  let l = 0, s = 0, n = 0;
  for (const item of series || []) {
    const row = lastAtOrBefore(item.history, at);
    if (!row) continue;
    const lv = Number(row.l), sv = Number(row.s);
    if (!Number.isFinite(lv) || !Number.isFinite(sv)) continue;
    l += lv; s += sv; n++;
  }
  if (!n) return null;
  const longPct = l / n, shortPct = s / n;
  return { longPct, shortPct, ratio: shortPct > 0 ? longPct / shortPct : null, markets: n };
}

// Turkce sayi bicimi: binlik ".", ondalik "," ve negatif icin "−".
export function trNumber(value, digits = 0) {
  const n = Number(value);
  if (!Number.isFinite(n)) return '—';
  const abs = Math.abs(n).toFixed(digits);
  const parts = abs.split('.');
  const grouped = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return (n < 0 ? '−' : '') + grouped + (digits > 0 ? ',' + parts[1] : '');
}
function signedUsd(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return '—';
  const abs = Math.abs(n);
  if (abs >= 1e9) return trNumber(n / 1e9, 2) + ' mlr$';
  if (abs >= 1e6) return trNumber(n / 1e6, 1) + ' mn$';
  if (abs >= 1e3) return trNumber(n / 1e3, 1) + ' bin$';
  return trNumber(n, 0) + '$';
}

export function formatCoinalyzeMessage(data, now = Date.now()) {
  const lines = ['📊 BTC türev görünümü', istanbul(now) + ' TSİ', ''];
  if (data.cvd) {
    lines.push('Spot CVD (24s): ' + trNumber(data.cvd.coin, 0) + ' BTC · ' + signedUsd(data.cvd.usd));
  }
  if (data.lsr) {
    lines.push('Long/Short: ' + trNumber(data.lsr.ratio, 2)
      + ' · Long %' + trNumber(data.lsr.longPct, 1)
      + ' / Short %' + trNumber(data.lsr.shortPct, 1));
  }
  if (data.oi) {
    let line = 'Açık pozisyon: ' + signedUsd(data.oi.total);
    if (data.oiPrev && data.oiPrev.total > 0) {
      const pct = (data.oi.total / data.oiPrev.total - 1) * 100;
      line += ' · 24s ' + (pct >= 0 ? '+' : '') + trNumber(pct, 1) + '%';
    }
    lines.push(line);
  }
  if (data.verdict) {
    const v = data.verdict;
    const tag = v.bias === 'BULLISH' ? '🟢 BULLISH' : v.bias === 'BEARISH' ? '🔴 BEARISH' : '⚪ NÖTR';
    let extra = v.reasons.slice(0, 2).join(' · ');
    if (Number.isFinite(v.priceChangePct)) extra = 'fiyat 24s ' + (v.priceChangePct >= 0 ? '+' : '') + trNumber(v.priceChangePct, 1) + '% · ' + extra;
    lines.push('Yön: ' + tag + (extra ? ' — ' + extra : ''));
  }
  lines.push('', 'Coinalyze agregasyonu.');
  return lines.join('\n');
}

function verdictOf(data) {
  const cvd = Number(data?.cvd?.coin);
  const pricePct = data?.priceChangePct;
  const ratio = Number(data?.lsr?.ratio);
  let score = 0;
  const reasons = [];
  if (Number.isFinite(cvd)) {
    if (cvd < 0) { score -= 1; reasons.push('Spot CVD negatif (satış baskısı)'); }
    else if (cvd > 0) { score += 1; reasons.push('Spot CVD pozitif (alış baskısı)'); }
  }
  if (Number.isFinite(pricePct)) {
    if (pricePct < -0.5) { score -= 1; reasons.push('fiyat 24s düşüşte'); }
    else if (pricePct > 0.5) { score += 1; reasons.push('fiyat 24s yükselişte'); }
  }
  if (Number.isFinite(ratio)) {
    if (ratio > 1.2) { score += 0.5; reasons.push('Long/Short long ağırlıklı'); }
    else if (ratio < 0.8) { score -= 0.5; reasons.push('Long/Short short ağırlıklı'); }
  }
  let bias = 'NÖTR';
  if (score >= 1) bias = 'BULLISH';
  else if (score <= -1) bias = 'BEARISH';
  return { bias, score, reasons, priceChangePct: pricePct ?? null };
}

export function coinalyzePressure(data, now = Date.now()) {
  const age = now / 1000 - data?.at;
  const { priceChangePct, flowShare, oiGrowthPct, lsr } = data || {};
  if (!Number.isFinite(age) || age < 0 || age >= 7200 ||
      !Number.isFinite(priceChangePct) || Math.abs(priceChangePct) < .5 ||
      !Number.isFinite(flowShare) || Math.abs(flowShare) < .03 ||
      Math.sign(priceChangePct) !== Math.sign(flowShare) ||
      !Number.isFinite(oiGrowthPct) || oiGrowthPct < 1 ||
      !Number.isFinite(lsr?.ratio) || lsr.ratio <= 0 || !(lsr.markets >= 2)) return null;
  return { direction: flowShare > 0 ? 'long' : 'short', priceChangePct, flowShare, oiGrowthPct, ratio: lsr.ratio };
}

export async function collectCoinalyzeData(now = Date.now(), key = apiKey()) {
  if (!key) throw new Error('coinalyze_key_missing');
  const at = hourCutoff(now);
  const from = at - 26 * 3600;
  const futures = await apiGet('/future-markets', {}, key);
  const spotSymbols = SPOT_SYMBOLS.slice();
  const perps = (futures || []).filter(m => m && m.base_asset === 'BTC' && m.is_perpetual === true).sort(byPriority);
  const nowSec = Math.floor(Number(now) / 1000);
  const oiMarkets = (futures || [])
    .filter(m => m && m.base_asset === 'BTC' && m.oi_lq_vol_denominated_in && OI_EXCHANGES.has(exchangeKey(m))
      && quoteRank(m) < 3 && (!m.expire_at || Number(m.expire_at) > nowSec))
    .sort(byOiPriority);
  const oiSymbols = oiMarkets.slice(0, OI_LIMIT).map(m => m.symbol);
  const lsrCandidates = perps.filter(m => m.has_long_short_ratio_data);
  const bySymbol = new Map(lsrCandidates.map(m => [m.symbol, m]));
  const lsrChosen = LSR_SYMBOLS.map(symbol => bySymbol.get(symbol)).filter(Boolean);
  for (const market of lsrCandidates) {
    if (lsrChosen.length >= LSR_LIMIT) break;
    if (!lsrChosen.includes(market)) lsrChosen.push(market);
  }
  const lsrSymbols = lsrChosen.slice(0, LSR_LIMIT).map(m => m.symbol);

  const common = { interval: '1hour', from, to: at };
  const [cvdRes, oiRes, lsrRes] = await Promise.all([
    spotSymbols.length
      ? apiGet('/ohlcv-history', { ...common, symbols: spotSymbols.join(',') }, key)
      : Promise.resolve([]),
    (async () => {
      const out = [];
      for (const group of chunk(oiSymbols, MAX)) {
        out.push(...await apiGet('/open-interest-history', { ...common, symbols: group.join(','), convert_to_usd: 'true' }, key));
      }
      return out;
    })(),
    lsrSymbols.length
      ? apiGet('/long-short-ratio-history', { ...common, symbols: lsrSymbols.join(',') }, key)
      : Promise.resolve([]),
  ]);

  const cvd = computeCvd(cvdRes, at);
  const oi = sumOi(oiRes, at);
  const oiPrev = sumOi(oiRes, at - 24 * 3600);
  const lsr = averageLsr(lsrRes, at);
  const denom = new Map(oiMarkets.map(m => [m.symbol, m.oi_lq_vol_denominated_in]));
  const oiDetail = oiRes.map(item => {
    const row = lastAtOrBefore(item.history, at);
    return { symbol: item.symbol, denom: denom.get(item.symbol) || null, value: row ? Number(row.c) : null };
  });
  const oiSelected = oiSymbols.map(symbol => {
    const market = oiMarkets.find(m => m.symbol === symbol) || {};
    return { symbol, exchange: market.exchange || null, perpetual: market.is_perpetual === true };
  });
  const cvdSeries = [];
  {
    const from = at - 24 * 3600;
    const hourly = new Map();
    for (const item of cvdRes || []) {
      for (const row of item.history || []) {
        const t = Number(row.t);
        if (!(t > from && t <= at)) continue;
        const v = Number(row.v), bv = Number(row.bv);
        if (!Number.isFinite(v) || !Number.isFinite(bv)) continue;
        const delta = bv - (v - bv);
        const agg = hourly.get(t) || { coin: 0, usd: 0 };
        agg.coin += delta;
        agg.usd += delta * (Number(row.c) || 0);
        hourly.set(t, agg);
      }
    }
    const ts = [...hourly.keys()].sort((a, b) => a - b);
    let c = 0, u = 0;
    for (const t of ts) {
      const d = hourly.get(t);
      c += d.coin;
      u += d.usd;
      cvdSeries.push({ t, coin: c, usd: u });
    }
  }
  const oiSeries = [];
  {
    const from = at - 24 * 3600;
    const tsSet = new Set();
    for (const item of oiRes || []) {
      for (const row of item.history || []) {
        const t = Number(row.t);
        if (t >= from && t <= at) tsSet.add(t);
      }
    }
    const ts = [...tsSet].sort((a, b) => a - b);
    for (const t of ts) {
      let total = 0, count = 0;
      for (const item of oiRes || []) {
        const row = lastAtOrBefore(item.history, t);
        if (row && Number.isFinite(Number(row.c))) {
          total += Number(row.c);
          count++;
        }
      }
      if (count > 0) oiSeries.push({ t, total, count });
    }
  }
  // 24s fiyat degisimi (spot barlarindan).
  let priceChangePct = null;
  for (const item of cvdRes || []) {
    const rows = (item.history || []).filter(r => {
      const t = Number(r.t);
      return t > at - 24 * 3600 && t <= at && Number.isFinite(Number(r.c));
    });
    if (rows.length >= 2) {
      const first = Number(rows[0].c);
      const last = Number(rows[rows.length - 1].c);
      if (first > 0) priceChangePct = (last / first - 1) * 100;
      break;
    }
  }
  const verdict = verdictOf({ cvd: { coin: cvd.coin }, priceChangePct, lsr });
  // For publication use only completed hourly bars and compare the same OI contracts.
  const closedAt = at - 3600;
  const closedSpot = cvdRes.filter(item => {
    const rows = item.history || [];
    return rows.filter(row => Number(row.t) > closedAt - 86400 && Number(row.t) <= closedAt).length === 24
      && rows.some(row => Number(row.t) === closedAt);
  });
  const flow = computeCvd(closedSpot, closedAt);
  const matchedOi = oiRes.flatMap(item => {
    const recent = Number(item.history?.find(row => Number(row.t) === closedAt)?.c);
    const prior = Number(item.history?.find(row => Number(row.t) === closedAt - 86400)?.c);
    return recent > 0 && prior > 0 ? [{ recent, prior }] : [];
  });
  const priorOi = matchedOi.reduce((sum, row) => sum + row.prior, 0);
  const benchmark = closedSpot.find(item => item.history.some(row => Number(row.t) === closedAt - 86400));
  const first = Number(benchmark?.history.find(row => Number(row.t) === closedAt - 86400)?.c);
  const last = Number(benchmark?.history.find(row => Number(row.t) === closedAt)?.c);
  const pressureData = {
    at: at,
    priceChangePct: first > 0 && last > 0 ? (last / first - 1) * 100 : null,
    flowShare: closedSpot.length >= 3 && flow.volume > 0 ? flow.coin / flow.volume : null,
    oiGrowthPct: matchedOi.length >= 3 ? (matchedOi.reduce((sum, row) => sum + row.recent, 0) / priorOi - 1) * 100 : null,
    lsr: averageLsr(lsrRes.filter(item => item.history?.some(row => Number(row.t) === closedAt)), closedAt),
  };
  return { at, cvd, oi, oiPrev, lsr, oiDetail, oiSelected, cvdSeries, oiSeries, priceChangePct, verdict, pressureData };
}

async function readDaily() {
  const key = supabaseKey(true);
  const r = await fetch(SUPABASE_URL + '/rest/v1/edu_shared?id=eq.' + ROW_ID + '&select=data', {
    headers: sbHeaders(key), signal: AbortSignal.timeout(5000),
  });
  if (!r.ok) return null;
  const rows = await r.json();
  return (rows && rows[0] && rows[0].data) || null;
}
async function saveDaily(data) {
  const key = String(process.env.SUPABASE_SERVICE_ROLE || '').trim();
  if (!key) return false;
  const r = await fetch(SUPABASE_URL + '/rest/v1/edu_shared', {
    method: 'POST',
    headers: { ...sbHeaders(key), Prefer: 'resolution=merge-duplicates' },
    body: JSON.stringify({ id: ROW_ID, data }),
    signal: AbortSignal.timeout(5000),
  });
  return r.ok;
}
async function isAdmin(req) {
  try {
    const user = await requestUser(req);
    return !!(user && user.admin);
  } catch {
    return false;
  }
}

async function tryRenderImage(data, now) {
  try {
    // Statik, saf JS PNG ureticisi Pages Worker paketine dahil edilir.
    // Native resvg/dynamic import Worker icinde bulunmadigi icin fotoğraf
    // gonderimi Node'a özel eski yolu kullanmiyoruz.
    const buffer = renderCoinalyzePng(data, now);
    if (!buffer || !buffer.length) return { error: 'empty_image' };
    return { buffer };
  } catch (e) {
    console.error('coinalyze image error:', e?.stack || e?.message || e);
    return { error: String(e?.stack || e?.message || e).slice(0, 500) };
  }
}

export default async function coinalyzeHandler(req, res) {
  const url = new URL(req.url || '/api/ai', 'http://localhost');
  const secret = String(process.env.CRON_SECRET || process.env.MACRO_CRON_SECRET || '').trim();
  const auth = Buffer.from(String(req.headers?.authorization || ''));
  const secretOk = [process.env.COINALYZE_CRON_SECRET?.trim(), secret].some(key => {
    if (!key) return false;
    const expected = Buffer.from('Bearer ' + key);
    return auth.length === expected.length && timingSafeEqual(auth, expected);
  });
  let oidcOk = false;
  let oidcReason = null;
  const oidcToken = String(req.headers?.['x-github-oidc-token'] || '').trim();
  if (!secretOk && oidcToken) {
    try {
      const { verifyGithubOidc } = await import('./github-oidc.mjs');
      const oidc = await verifyGithubOidc(oidcToken, { onError: (r) => { oidcReason = r; }, workflows: ['.github/workflows/cron-jobs.yml'], audiences: ['alfa-trader-cron'] });
      oidcOk = !!oidc;
    } catch (e) { oidcReason = 'verify_exception:' + String(e?.message || e).slice(0, 60); }
  }
  const admin = !secretOk && !oidcOk ? await isAdmin(req) : false;
  if (!secretOk && !oidcOk && !admin) {
    if (oidcReason) console.warn('coinalyze oidc rejected:', oidcReason);
    return res.status(401).json({ error: 'unauthorized' });
  }

  const dryRun = url.searchParams.get('dryRun') === '1';
  const now = Date.now();
  const today = dayKey(new Date(now));

  const t = target();
  if (!t.ready) return res.status(503).json({ error: 'telegram_not_configured' });

  let data;
  try {
    data = await collectCoinalyzeData(now);
  } catch (e) {
    return res.status(502).json({ error: e?.message === 'coinalyze_key_missing' ? e.message : 'coinalyze_unavailable' });
  }
  if (!data || !data.cvd || !data.oi || !data.oi.total || !data.lsr) {
    return res.status(502).json({ error: 'coinalyze_incomplete', data });
  }

  const pressure = coinalyzePressure(data.pressureData, now);
  const direction = pressure?.direction === 'long' ? 'Alış' : 'Satış';
  const text = pressure ? [
    `BTC · ${direction} baskısı (24 saat)`,
    `Fiyat %${trNumber(pressure.priceChangePct, 2)} · Spot CVD / hacim %${trNumber(pressure.flowShare * 100, 2)}`,
    `USD açık pozisyon %${trNumber(pressure.oiGrowthPct, 2)} · Long/Short ${trNumber(pressure.ratio, 2)}`,
    'Kapanmış saatlik Coinalyze verisi. Long/Short kalabalık ölçüsüdür; bu paylaşım işlem sinyali değildir.',
  ].join('\n') : formatCoinalyzeMessage(data, now);
  const link = 'https://alfa-trader.com/?page=onchain';
  const message = text + '\n\n' + link;
  if (dryRun) return res.status(200).json({ ok: true, dryRun: true, text: message, target: t, data });
  if (!pressure) return res.status(200).json({ ok: true, skipped: 'pressure_not_confirmed' });
  const prev = await readDaily().catch(() => null);
  if (prev?.direction === pressure.direction) return res.status(200).json({ ok: true, skipped: 'same_pressure' });
  const key = String(process.env.SUPABASE_SERVICE_ROLE || '').trim();
  if (!key) return res.status(503).json({ error: 'state_unavailable' });
  const claim = await fetch(SUPABASE_URL + '/rest/v1/edu_shared', {
    method: 'POST', headers: sbHeaders(key), signal: AbortSignal.timeout(5000),
    body: JSON.stringify({ id: `${ROW_ID}_${today}_${pressure.direction}`, data: { phase: 'claimed', at: now } }),
  }).catch(() => null);
  if (claim?.status === 409) return res.status(200).json({ ok: true, skipped: 'already_claimed' });
  if (!claim?.ok) return res.status(503).json({ error: 'state_unavailable' });
  const marked = await saveDaily({ day: today, direction: pressure.direction, phase: 'sending', at: now }).catch(() => false);
  if (!marked) return res.status(503).json({ error: 'state_unavailable' });
  const image = await tryRenderImage(data, now);
  let out;
  try {
    if (image && image.buffer) out = await sendTelegramPhoto(image.buffer, message, t.chat, t.thread, { preview: false });
    else out = await sendTelegram(message, t.chat, t.thread, null, { preview: true });
  } catch (e) {
    console.error('coinalyze telegram error:', e?.stack || e?.message || e);
    await saveDaily({ day: today, direction: pressure.direction, phase: 'unknown', at: Date.now() }).catch(() => {});
    return res.status(502).json({ error: 'telegram_network' });
  }
  if (out && out.ok && out.result && out.result.message_id) {
    const state = { day: today, direction: pressure.direction, phase: 'sent', messageId: out.result.message_id, at: Date.now() };
    await saveDaily(state).catch(() => {});
    return res.status(200).json({ ok: true, messageId: state.messageId, text: message, hasPhoto: !!(out.result.photo), imageBytes: image && image.buffer ? image.buffer.length : 0, data });
  }
  const state = { day: today, direction: pressure.direction, phase: 'failed', at: Date.now(), error: 'telegram_rejected' };
  await saveDaily(state).catch(() => {});
  return res.status(502).json({ error: 'telegram_rejected', state });
}
