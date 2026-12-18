// "-1R 0.001" gibi eklenen küsüratlar sonuç değildir. R tremayı (±2.3 / ±2,8)
// korur; 0.001 / 0.002 gibi binlik artıkları atar, imzayı bozmaz.
const RESULT_RE = /^[#$]?([a-z][a-z0-9]{1,14}(?:\/(?:usdt|usd))?)\s*[:：]?\s+([+\-−]\s*\d{1,3}(?:[.,]\d{1,3})?)\s*r(?!\w)(.*)$/i;
// Only an explicit realised-loss phrase may sit between symbol and signed R.
// Do not treat plans ("hedef -1R", "belki -1R") as completed trades.
const LOSS_PHRASE_RE = /^([#$]?[a-z][a-z0-9]{1,14}(?:\/(?:usdt|usd))?\s*[:：]?)\s+üzdü(?:\s+üzdü)?\s+(?=[\-−]\s*\d)/iu;
const TP_PHRASE_RE = /^([#$]?[a-z][a-z0-9]{1,14}(?:\/(?:usdt|usd))?\s*[:：]?)\s+tp(?:\s+oldu(?:k|m)?)?\s+(?=\+\s*\d)/iu;
const TP_RESULT_RE = /^\s*(?:[-–—:·|]\s*)?tp(?:\s+oldu(?:k|m)?)?\s*[.!✅]*\s*$/iu;
const R_NOISE_RE = /^(?:\s|[.!✅❌🛑]|\s*[+\-−]?\s*0[.,]0{1,2}\d)*$/u;
const LEADING_DECORATION_RE = /^[\s💹📊📈📉✅❌🛑🔴🔔⚠️]+/u;
const STOP_RESULT_RE = /^\s*(?:[-–—:·|]\s*)?(?:stop|sl|stop olduk|stop oldum|stoplandı|stoplandi|stoplandık|stoplandik|stopped out)\s*[.!✅❌]*\s*$/iu;

export function normalizeMentorR(value) {
  const raw = String(value == null ? '' : value).replace(/\s/g, '').replace('−', '-').replace(',', '.');
  const n = Number(raw);
  if (!Number.isFinite(n)) return null;
  const frac = Math.abs(n % 1);
  return frac > 0 && frac < 0.01 ? Math.trunc(n) : n;
}

export function parseMentorResults(text) {
  const out = [], seen = new Set();
  for (const line of String(text || '').slice(0, 4000).split(/\r?\n/)) {
    const match = line.trim().replace(LEADING_DECORATION_RE,'').replace(LOSS_PHRASE_RE,'$1 ').replace(TP_PHRASE_RE,'$1 ').match(RESULT_RE);
    if (!match) continue;
    const coin = match[1].toUpperCase().replace(/\/(USDT|USD)$/, '');
    if (seen.has(coin)) return [];
    const r = normalizeMentorR(match[2]);
    if (r === null || Math.abs(r) > 100) continue;
    if (!R_NOISE_RE.test(match[3]) && !(r < 0 && STOP_RESULT_RE.test(match[3])) &&
        !(r > 0 && TP_RESULT_RE.test(match[3]))) continue;
    seen.add(coin); out.push({ coin, r });
  }
  return out;
}

const PAIR_SYMBOLS = new Set(('BTC ETH SOL GOLD XAUUSD XAU NZDCAD USDCHF EURUSD GBPUSD GBPAUD USDJPY AUDUSD AUDCHF USDCAD NZDUSD ' +
  'DXY NASDAQ NAS100 SPX XRP BNB DOGE ADA AVAX LINK TON TRX LTC DOT MATIC US30 US500 EUR GBP JPY AUD CAD CHF').split(' '));
// Yalnızca başta parite/sembol olan resimli paylaşımlar işlem sayılır.
// "GOLD & BTC analyze", "BTC -1R", "XAUUSD long" geçerli; "Bugün ne yapalım" hayır.
export function hasPairPrefix(text) {
  const line = String(text || '').split(/\r?\n/).map(s => s.trim()).find(Boolean) || '';
  const cleaned = line.replace(LEADING_DECORATION_RE, '').replace(/^[#$]/, '').trim();
  const first = cleaned.split(/[\s,&+|/]+/)[0].replace(/[.:!✅]+$/, '').toUpperCase();
  return PAIR_SYMBOLS.has(first);
}
export function mentorCategory(record) {
  return ['trade', 'bias', 'post', 'result'].includes(record.category) ? record.category :
    Number.isFinite(record.r) ? 'result' : 'post';
}
export function classifyMentorPost(text) {
  const value = String(text || '');
  if (parseMentorResults(value).length) return 'result';
  if (/(?:#bias\b|\bbias\b|yön görüş|yon gorus|piyasa görüş|market outlook)/i.test(value)) return 'bias';
  if (/(?:#(?:işlem|islem|trade)\b|\b(?:long|short|entry|stop|pozisyon|aldım|açtım|girdik|girdim|tp|sl)\b|işleme gird|isleme gird)/i.test(value)) return 'trade';
  return 'post';
}
export function mentorCoin(text) {
  return String(text || '').toUpperCase().match(/\b(?:BTC|ETH|SOL|GOLD|XAUUSD|XAU|NZDCAD|USDCHF|EURUSD|GBPUSD|GBPAUD|USDJPY|AUDUSD|AUDCHF|USDCAD|NZDUSD|DXY|NASDAQ|NAS100|SPX|XRP|BNB)\b/)?.[0] || 'GENEL';
}
export function cleanMentorText(text, coin = '') {
  const seen = new Set(), symbol = String(coin).toUpperCase();
  return String(text || '').slice(0, 4000).split(/\r?\n/).map(line => line.trim()).filter(line => {
    if (!line || parseMentorResults(line).length || /^#(?:bias|işlem|islem|trade|sonuç|sonuc|post)$/i.test(line)) return false;
    const bare = line.replace(/^[#$]/, '').replace(/[.!:]+$/, '').toUpperCase();
    if (bare === symbol || bare === symbol + 'USDT' || bare === symbol + '/USDT') return false;
    if (seen.has(line)) return false;
    seen.add(line); return /[\p{L}]{3}/u.test(line);
  }).join('\n');
}
export function mentorDescription(record) {
  return [...new Set([cleanMentorText(record.rootText, record.coin), cleanMentorText(record.text, record.coin)].filter(Boolean))].join('\n\n');
}
export function completedMentorResults(records) {
  const unique = new Map();
  for (const record of records) {
    if (mentorCategory(record) !== 'result' || record.retracted || record.needsReview ||
        !Number.isFinite(record.r) || Math.abs(record.r) > 100 || !/^[A-Z][A-Z0-9]{1,14}$/.test(record.coin || '') ||
        !Number.isFinite(record.date) || record.date <= 0) continue;
    const old = unique.get(record.id);
    if (!old || (record.version || 0) >= (old.version || 0)) unique.set(record.id, record);
  }
  // Explicit allowlist: no text, image bytes, links, source message IDs or trade plans.
  // imageCount is only a small capability flag for the safe same-origin proxy.
  return [...unique.values()].sort((a,b) => a.date - b.date || a.id.localeCompare(b.id))
    .map(({ id, coin, r, date, imageCount }) => ({ id, coin, r, date,
      imageCount: Math.min(2, Math.max(0, Number(imageCount) || 0)) }));
}

// Public feed görünürlüğü: teyitli sonuçların yanı sıra, yanıtsız gelen tek
// sembollü bir sonuç yalnızca "sonra" fotoğrafıyla yayımlanır. Böyle bir kayıt
// `needsReview: true` taşır; kümülatif eğriye ve performans özetine girmez.
// Çok sembollü özetler tek görseli her sembole bağlamadığı için bu yolun dışındadır.
export function publicMentorResults(records, { projected = false } = {}) {
  const unique = new Map();
  for (const record of records) {
    if (mentorCategory(record) !== 'result' || record.retracted ||
        !Number.isFinite(record.r) || Math.abs(record.r) > 100 || !/^[A-Z][A-Z0-9]{1,14}$/.test(record.coin || '') ||
        !Number.isFinite(record.date) || record.date <= 0) continue;
    const imageCount = Math.min(2, Math.max(0, Number(record.imageCount) || 0));
    const review = !!record.needsReview;
    if (review && imageCount < 1) continue;
    if (review && !projected && record.singleResult !== true) continue;
    const old = unique.get(record.id);
    if (old && (record.version || 0) < (old.version || 0)) continue;
    const next = { id: record.id, coin: record.coin, r: record.r, date: record.date, imageCount };
    if (review) next.needsReview = true;
    unique.set(record.id, next);
  }
  return [...unique.values()].sort((a,b) => a.date - b.date || a.id.localeCompare(b.id));
}
export const mentorFeeR = 0.12;
export function roundMentorR(value) {
  const rounded = Math.round((Number(value) || 0) * 100) / 100;
  return Object.is(rounded, -0) ? 0 : rounded;
}
export function mentorResultSummary(results) {
  const byDay = new Map(); let total = 0, gross = 0;
  const fee = Math.round(mentorFeeR * 100);
  for (const result of results) {
    // Teyit bekleyen görseller performans eğrisine ve sayımlara katılmaz.
    if (result.needsReview) continue;
    const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(result.date * 1000));
    const cents = Math.round(roundMentorR(result.r) * 100);
    gross += cents;
    byDay.set(day, (byDay.get(day) || 0) + cents - fee);
  }
  const series = [...byDay].sort(([a],[b]) => a.localeCompare(b)).map(([day, delta]) => {
    total += delta; return { day, cumulativeR: total / 100 };
  });
  const confirmed = results.filter(result => !result.needsReview);
  return { count: confirmed.length, grossR: gross / 100, feePerTradeR: mentorFeeR,
    commissionR: confirmed.length * fee / 100, netR: total / 100,
    wins: confirmed.filter(r => roundMentorR(r.r) > 0).length,
    losses: confirmed.filter(r => roundMentorR(r.r) < 0).length,
    flat: confirmed.filter(r => roundMentorR(r.r) === 0).length,
    series, from: series[0]?.day || null, to: series.at(-1)?.day || null,
    basis: 'Aktarılan ve eşleşmesi teyitli sonuçlar · tüm kayıtlı dönem · başlangıç 0R. Eksiksiz işlem geçmişi veya bağımsız doğrulanmış getiri değildir.' };
}
