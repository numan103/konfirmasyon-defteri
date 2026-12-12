export const TIMEFRAMES = Object.freeze({
  '1M': '1m', '3M': '3m', '5M': '5m', '15M': '15m', '30M': '30m',
  '1H': '1h', '2H': '2h', '4H': '4h', '6H': '6h', '12H': '12h',
  '1D': '1d', '3D': '3d', '1W': '1w'
});
export const SYMBOLS = Object.freeze(['BTCUSDT', 'ETHUSDT', 'BNBUSDT', 'SOLUSDT']);
export const REST_ORIGINS = ['https://data-api.binance.vision', 'https://api.binance.com'];
export const STREAM_ORIGINS = ['wss://data-stream.binance.vision', 'wss://stream.binance.com:9443'];

// A bare symbol is always a Binance Spot pair. Everything else carries its
// venue, so a TradingView symbol keeps its own exchange and market type.
const BARE = /^[A-Z0-9]{5,24}$/;
const QUALIFIED = /^([A-Z][A-Z0-9_]{1,15}):([A-Z0-9][A-Z0-9._!\-/]{0,39})$/;
const CRYPTO_QUOTES = ['USDT', 'USDC', 'FDUSD', 'TUSD', 'BTC', 'ETH', 'BNB', 'TRY', 'EUR'];
const FX_VENUES = new Set(['FX', 'FX_IDC', 'OANDA', 'FOREXCOM', 'FPMARKETS']);
const MARKET_DATA_OP = 'chart-market-data';
const QUOTE_OP = 'chart-market-quotes';
const MARKET_DATA_FREE_OP = 'chart-market-data-free';
const QUOTE_FREE_OP = 'chart-market-quotes-free';

const YAHOO = {
  'COMEX:GC1!': ['GC=F', 'Altın · GC=F vadeli (spot değil)', 'USD', 'Vadeli'],
  'CME:BTC1!': ['BTC=F', 'CME BTC', 'USD', 'Vadeli'],
  'CBOE:VIX': ['^VIX', 'VIX', 'USD', 'Endeks'],
  'BIST:XU100': ['XU100.IS', 'XU100', 'TRY', 'Endeks'],
  'TVC:DXY': ['DX-Y.NYB', 'DXY', 'USD', 'Endeks'],
  'FPMARKETS:US100': ['^NDX', 'US100', 'USD', 'Endeks'],
  'OANDA:XAGUSD': ['SI=F', 'XAG/USD', 'USD', 'Vadeli yaklaşık'],
  // Spot gold has no matching free candle feed; GC=F (Yahoo, 10dk gecikmeli
  // vadeli) is the proper delayed series the product owner asked for. The
  // label stays honest: these refs never claim to be broker spot OHLC.
  'TVC:GOLD': ['GC=F', 'Altın · GC=F vadeli (10dk gecikmeli)', 'USD', 'Vadeli'],
  'FX:XAUUSD': ['GC=F', 'XAU/USD · GC=F vadeli (10dk gecikmeli)', 'USD', 'Vadeli'],
  'FOREXCOM:XAUUSD': ['GC=F', 'XAU/USD · GC=F vadeli (10dk gecikmeli)', 'USD', 'Vadeli'],
  'OANDA:XAUUSD': ['GC=F', 'XAU/USD · GC=F vadeli (10dk gecikmeli)', 'USD', 'Vadeli'],
  'FX_IDC:XAUTRYG': ['XAU-TRY-GRAM', 'XAU/TRY gram', 'TRY', 'Türetilmiş'],
  'FX_IDC:XAUTRY': ['XAU-TRY', 'XAU/TRY ons · türetilmiş (GC=F × USDTRY)', 'TRY', 'Türetilmiş'],
};
const MARKET_INDEXES = new Map([
  ['CRYPTOCAP:TOTAL', ['TOTAL', 'Toplam kripto piyasası', 'USD']],
  ['CRYPTOCAP:TOTAL2', ['TOTAL2', 'Toplam kripto (BTC hariç)', 'USD']],
  ['CRYPTOCAP:TOTAL3', ['TOTAL3', 'Toplam kripto (BTC ve ETH hariç)', 'USD']],
  ['CRYPTOCAP:BTC.D', ['BTC.D', 'BTC dominansı', '%']]
]);
export const isMarketIndexRef = ref => MARKET_INDEXES.has(ref);
const TV_ONLY = {
  'CRYPTOCAP:USDT.D': 'USDT dominansı',
};
const splitQuote = symbol => {
  const quote = CRYPTO_QUOTES.find(q => symbol.length > q.length && symbol.endsWith(q));
  return quote ? { base: symbol.slice(0, -quote.length), quote } : { base: symbol, quote: '' };
};
const descriptor = (key, feed, feedSymbol, venue, marketType, label, base, quote, chartable = true) =>
  Object.freeze({ key, feed, feedSymbol, venue, marketType, label, base, quote, chartable });

// Pure symbol resolution shared by the browser and the API. Never produces a
// URL from user input: each venue maps to a fixed, allowlisted upstream.
export function parseMarketRef(raw) {
  const value = String(raw ?? '').trim();
  if (value !== value.toUpperCase()) throw new Error('Geçersiz sembol');
  const ref = value.toUpperCase();
  if (BARE.test(ref)) {
    const { base, quote } = splitQuote(ref);
    return descriptor(ref, 'binance', ref, 'BINANCE', 'spot', `${base}/${quote || '?'} · Binance Spot`, base, quote);
  }
  const match = QUALIFIED.exec(ref);
  if (!match) throw new Error('Geçersiz sembol');
  const [, venue, rawSymbol] = match;
  const perp = rawSymbol.endsWith('.P');
  const symbol = perp ? rawSymbol.slice(0, -2) : rawSymbol;
  if (venue === 'BINANCE') {
    if (!BARE.test(symbol)) throw new Error('Geçersiz Binance sembolü');
    if (perp) { const { base, quote } = splitQuote(symbol); return descriptor(ref, 'binance-perp', symbol, venue, 'perp', `${base}/${quote || '?'} · Binance Vadeli`, base, quote); }
    return parseMarketRef(symbol);
  }
  if (venue === 'OKX' || venue === 'BYBIT') {
    if (!BARE.test(symbol)) throw new Error('Geçersiz sembol');
    const { base, quote } = splitQuote(symbol);
    if (!quote) throw new Error('Geçersiz parite');
    const feedSymbol = venue === 'OKX' ? `${base}-${quote}${perp ? '-SWAP' : ''}` : symbol;
    const label = `${base}/${quote} · ${venue} ${perp ? 'Vadeli' : 'Spot'}`;
    return descriptor(ref, venue.toLowerCase(), feedSymbol, venue, perp ? 'perp' : 'spot', label, base, quote);
  }
  if (isMarketIndexRef(ref)) {
    const [ticker, label, quote] = MARKET_INDEXES.get(ref);
    return descriptor(ref, 'cmc-index', ticker, venue, 'index', `${ticker} · ${label} · CoinMarketCap`, ticker, quote);
  }
  if (TV_ONLY[ref]) {
    const label = TV_ONLY[ref];
    const gold = /XAU|GOLD/.test(ref);
    return descriptor(ref, 'tv', ref, venue, gold ? 'spot' : 'index',
      `${label} · ${venue}`, gold ? 'XAU' : ref, gold ? (ref.endsWith('TRY') ? 'TRY' : 'USD') : '', false);
  }
  if (YAHOO[ref]) {
    const [feedSymbol, label, quote, marketType] = YAHOO[ref];
    const derived = marketType === 'Türetilmiş';
    return descriptor(ref, derived ? 'derived' : 'yahoo', feedSymbol, venue, derived ? 'derived' : marketType,
      `${label} · ${venue}`, ref, quote, true);
  }
  if (FX_VENUES.has(venue) && /^[A-Z]{6}$/.test(symbol)) {
    return descriptor(ref, 'yahoo', symbol + '=X', venue, 'forex', `${symbol.slice(0, 3)}/${symbol.slice(3)} · ${venue}`, symbol.slice(0, 3), symbol.slice(3));
  }
  throw new Error(`${venue} için veri kaynağı yok`);
}
export const isSpotSymbol = symbol => typeof symbol === 'string' && BARE.test(symbol);
export const isMarketRef = value => { try { parseMarketRef(value); return true; } catch { return false; } };
// Backward-compatible name used by research/drawing validation.
export const isMarketSymbol = isMarketRef;

// These are the references that failed to open because they needed a Charts
// session. They keep their original venue/market type but use a public,
// rate-limited data path, so the whole imported list opens without a login.
// Bare Binance Spot pairs stay on the direct Binance feed and are excluded.
export const FREE_REF_SEEDS = [
  'COMEX:GC1!',
  'CME:BTC1!', 'OKX:USDTTRY', 'CBOE:VIX', 'FX_IDC:XAUTRYG', 'OKX:XAUTUSDT', 'BIST:XU100',
  'CRYPTOCAP:TOTAL', 'CRYPTOCAP:TOTAL2', 'CRYPTOCAP:TOTAL3', 'CRYPTOCAP:BTC.D', 'CRYPTOCAP:USDT.D',
  'BINANCE:BTCUSDT.P', 'BINANCE:ETHUSDT.P', 'OKX:ETHUSDT.P', 'TVC:GOLD', 'BYBIT:BTCUSDT.P', 'BYBIT:ETHUSDT.P',
  'FX:XAUUSD', 'FPMARKETS:US100', 'OKX:SOLUSDT', 'OKX:PEPEUSDT.P', 'OKX:BNBUSDT.P',
  'OANDA:XAUUSD', 'FX_IDC:XAUTRY',
  'BYBIT:BTCUSDT', 'BYBIT:SOLUSDT.P', 'OKX:AVAXUSDT', 'OKX:BTCUSDT', 'OKX:BTCUSDT.P',
  'OKX:ETHUSDT', 'OKX:XRPUSDT',
  'OKX:DOGEUSDT', 'OKX:AVAXUSDT.P', 'OKX:LTCUSDT.P', 'OKX:XRPUSDT.P', 'OKX:SUIUSDT.P',
  'OKX:LINKUSDT.P', 'OKX:NEARUSDT.P', 'OKX:INJUSDT', 'OKX:AAVEUSDT.P', 'OKX:PYTHUSDT',
  'OKX:HYPEUSDT.P', 'OKX:ZECUSDT.P', 'TVC:DXY', 'OANDA:EURUSD', 'OANDA:NZDUSD',
  'OANDA:USDJPY', 'FX_IDC:GBPAUD', 'OANDA:AUDUSD', 'FOREXCOM:XAUUSD', 'FX:GBPUSD',
  'OANDA:XAGUSD', 'FX:USDCHF', 'OANDA:USDCAD', 'FX:NZDCAD', 'FX:AUDCHF', 'FX:AUDCAD',
  // Legacy 44-list venues that use the same allowlisted Yahoo/OKX adapters.
  'FX:EURUSD', 'FX:USDJPY', 'FX:AUDUSD', 'FX:USDCAD', 'FX:USDTRY', 'OANDA:GBPUSD', 'BYBIT:BTCUSDT', 'BYBIT:ETHUSDT', 'BYBIT:SOLUSDT',
  'OKX:HBARUSDT.P', 'OKX:UNIUSDT.P', 'OKX:TRXUSDT.P', 'OKX:WIFUSDT', 'OKX:BONKUSDT',
  'OKX:POPCATUSDT.P', 'OKX:RENDERUSDT', 'OKX:XLMUSDT.P', 'OKX:ADAUSDT.P', 'OKX:BCHUSDT.P', 'OKX:DOTUSDT.P'
];
const FREE_MARKET_REFS = new Set(FREE_REF_SEEDS.map(ref => {
  try { return parseMarketRef(ref).feed === 'binance' ? null : parseMarketRef(ref).key; }
  catch { return null; }
}).filter(Boolean));
export const isFreeMarketRef = value => { try { return FREE_MARKET_REFS.has(parseMarketRef(value).key); } catch { return false; } };
// Binance Spot history stays on the direct public REST feed, but its quotes use
// the same public proxy as every other allowlisted watchlist reference. Anonymous
// users must not get a 401 for rows that are already visible in the default list.
export const isFreeQuoteRef = value => {
  try { const ref = parseMarketRef(value); return isFreeMarketRef(value) || ref.feed === 'binance'; }
  catch { return false; }
};

// The server proxy is required for feeds without CORS (Yahoo, derived gold).
// These public feeds also allow the browser directly, which keeps the imported
// perpetual futures open when a serverless region cannot reach their exchange.
const DIRECT_BAR = { '1m': '1m', '3m': '3m', '5m': '5m', '15m': '15m', '30m': '30m', '1h': '1H', '2h': '2H', '4h': '4H', '6h': '6H', '12h': '12H', '1d': '1D', '3d': '3D', '1w': '1W' };
const DIRECT_BYBIT = { '1m': '1', '3m': '3', '5m': '5', '15m': '15', '30m': '30', '1h': '60', '2h': '120', '4h': '240', '6h': '360', '12h': '720', '1d': 'D', '3d': '3D', '1w': 'W' };
function directHistoryURL(ref, interval, endTime, startTime) {
  const ms = value => value == null ? null : Math.floor(Number(value) > 1e12 ? Number(value) : Number(value) * 1000);
  const end = ms(endTime), start = ms(startTime);
  if (ref.feed === 'binance-perp') {
    const params = new URLSearchParams({ symbol: ref.feedSymbol, interval, limit: '1000' });
    if (end != null) params.set('endTime', String(end));
    if (start != null) params.set('startTime', String(start));
    return 'https://fapi.binance.com/fapi/v1/klines?' + params;
  }
  if (ref.feed === 'okx') {
    const params = new URLSearchParams({ instId: ref.feedSymbol, bar: DIRECT_BAR[interval], limit: '300' });
    if (end != null) params.set('after', String(end));
    if (start != null) params.set('before', String(start));
    return 'https://www.okx.com/api/v5/market/candles?' + params;
  }
  if (ref.feed === 'bybit') {
    const params = new URLSearchParams({ category: ref.marketType === 'perp' ? 'linear' : 'spot', symbol: ref.feedSymbol, interval: DIRECT_BYBIT[interval], limit: '1000' });
    if (end != null) params.set('end', String(end));
    if (start != null) params.set('start', String(start));
    return 'https://api.bybit.com/v5/market/kline?' + params;
  }
  return null;
}
function parseDirectRows(rows, feed) {
  const unique = new Map();
  for (const row of rows || []) {
    try {
      const c = candle(row[0], row[1], row[2], row[3], row[4], row[5] ?? 0);
      unique.set(c.time, c);
    } catch { /* Skip malformed ticks from a third party. */
    }
  }
  const result = [...unique.values()].sort((a, b) => a.time - b.time);
  if (!result.length) throw new Error('Geçersiz mum verisi');
  return result;
}
async function directHistory(ref, interval, endTime, startTime, signal, fetcher) {
  const url = directHistoryURL(ref, interval, endTime, startTime);
  if (!url) return null;
  const response = await fetcher(url, { signal, cache: 'no-store' });
  if (!response.ok) throw new Error('upstream_http_' + response.status);
  const json = await response.json();
  if (ref.feed === 'okx') {
    if (json?.code !== '0') throw new Error('upstream_empty');
    return parseDirectRows(json.data, 'okx');
  }
  if (ref.feed === 'bybit') {
    if (json?.retCode !== 0) throw new Error('upstream_empty');
    return parseDirectRows(json.result?.list, 'bybit');
  }
  return parseHistory(json);
}

export function validateMarket(symbol, interval) {
  if (!Object.values(TIMEFRAMES).includes(interval)) throw new Error('Desteklenmeyen zaman dilimi');
  const ref = parseMarketRef(symbol);
  if (!ref.chartable || isMarketIndexRef(ref.key)) throw new Error('Bu sembol için mum geçmişi yok');
}
function validateSpot(symbol, interval) {
  if (!isSpotSymbol(symbol) || !Object.values(TIMEFRAMES).includes(interval)) throw new Error('Desteklenmeyen piyasa');
}
function binanceFeedSymbol(symbol, interval) {
  const ref = parseMarketRef(symbol);
  if (ref.feed !== 'binance') throw new Error('Desteklenmeyen piyasa');
  const feedSymbol = ref.feedSymbol;
  validateSpot(feedSymbol, interval);
  return feedSymbol;
}
export function restURL(origin, symbol, interval) {
  const feedSymbol = binanceFeedSymbol(symbol, interval);
  return `${origin}/api/v3/klines?symbol=${feedSymbol}&interval=${interval}&limit=1000`;
}
export function streamURL(origin, symbol, interval) {
  const feedSymbol = binanceFeedSymbol(symbol, interval);
  return `${origin}/ws/${feedSymbol.toLowerCase()}@kline_${interval}`;
}
export function candle(time, open, high, low, close, volume = 0) {
  const result = {
    time: Number(time) / 1000,
    open: Number(open), high: Number(high), low: Number(low), close: Number(close),
    volume: Math.max(0, Number(volume) || 0)
  };
  const ohlc = [result.open, result.high, result.low, result.close];
  if (![result.time, ...ohlc, result.volume].every(Number.isFinite) || !Number.isInteger(result.time) || result.time <= 0 ||
      Math.min(...ohlc) <= 0 ||
      result.high < Math.max(result.open, result.close, result.low) || result.low > Math.min(result.open, result.close)) {
    throw new Error('Geçersiz mum verisi');
  }
  return result;
}
export function parseHistory(rows) {
  if (!Array.isArray(rows) || !rows.length) throw new Error('Mum verisi boş');
  const unique = new Map();
  for (const row of rows) {
    if (!Array.isArray(row) || row.length < 5) throw new Error('Geçersiz mum yanıtı');
    const c = candle(row[0], row[1], row[2], row[3], row[4], row[5] ?? 0); unique.set(c.time, c);
  }
  return [...unique.values()].sort((a, b) => a.time - b.time);
}
export function parseKline(raw, symbol, interval) {
  const message = typeof raw === 'string' ? JSON.parse(raw) : raw;
  if (message.e !== 'kline' || message.s !== symbol || message.k?.s !== symbol || message.k?.i !== interval) return null;
  return candle(message.k.t, message.k.o, message.k.h, message.k.l, message.k.c, message.k.v);
}
export function mergeCandles(history, updates, limit = 1000) {
  const merged = new Map(history.map(c => [c.time, c]));
  for (const c of updates) merged.set(c.time, c);
  return [...merged.values()].sort((a, b) => a.time - b.time).slice(-limit);
}

// The existing API endpoint is reused; no separate function or database write.
let tokenProvider = async () => '';
export function setMarketTokenProvider(fn) { tokenProvider = typeof fn === 'function' ? fn : async () => ''; }
async function authHeaders(provided) {
  const token = provided || await tokenProvider();
  return token ? { Authorization: 'Bearer ' + token } : {};
}
async function proxyRequest(op, body, signal, fetcher, providedToken) {
  const headers = { 'Content-Type': 'application/json', ...await authHeaders(providedToken) };
  const response = await fetcher('/api/access', { method: 'POST', headers, cache: 'no-store', body: JSON.stringify({ op, ...body }), signal });
  let data;
  try { data = await response.json(); } catch { throw new Error('Geçersiz piyasa yanıtı'); }
  if (!response.ok || data?.ok === false) {
    if (response.status === 401 || data?.error === 'charts_access_required') throw new Error('Piyasa verisi için Alfa Charts oturumu gerekiyor');
    throw new Error(data?.error || 'Piyasa verisi alınamadı');
  }
  return data;
}
function quoteFromTicker(row) {
  const price = Number(row?.lastPrice);
  if (!Number.isFinite(price) || price <= 0) return null;
  const change = Number(row?.priceChangePercent);
  const changeAbs = Number(row?.priceChange);
  const rawAt = Number(row?.closeTime);
  const nonNegative = value => { const n = Number(value); return Number.isFinite(n) && n >= 0 ? n : null; };
  return { price, change: Number.isFinite(change) ? change : 0,
    changeAbs: Number.isFinite(changeAbs) ? changeAbs : (Number.isFinite(change) && change > -100 ? price * change / (100 + change) : null),
    volume: nonNegative(row?.quoteVolume), high: nonNegative(row?.highPrice), low: nonNegative(row?.lowPrice),
    at: rawAt > 0 && Number.isFinite(rawAt) ? Math.min(Date.now(), rawAt) : null,
    receivedAt: Date.now(), source: `BINANCE · ${row?.symbol || ''}` };
}
// Lightweight 24-point sparkline series for watchlist rows. Only Binance
// spot/perp feeds get a direct kline call; every other venue returns null so
// the row simply renders without a sparkline instead of guessing a source.
export async function fetchSparklineCloses(ref, signal, fetcher = fetch) {
  let parsed;
  try { parsed = parseMarketRef(ref); } catch { return null; }
  if (parsed.feed !== 'binance' && parsed.feed !== 'binance-perp') return null;
  const base = parsed.feed === 'binance'
    ? REST_ORIGINS.map(origin => `${origin}/api/v3/klines`)
    : ['https://fapi.binance.com/fapi/v1/klines'];
  const query = `symbol=${encodeURIComponent(parsed.feedSymbol)}&interval=1h&limit=24`;
  for (const urlBase of base) {
    try {
      const response = await fetcher(`${urlBase}?${query}`, { signal, cache: 'no-store' });
      if (!response.ok) continue;
      const rows = await response.json();
      if (!Array.isArray(rows) || !rows.length) continue;
      const closes = rows.map(row => Number(row[4])).filter(n => Number.isFinite(n) && n > 0);
      return closes.length >= 2 ? closes : null;
    } catch { if (signal?.aborted) throw new Error('aborted'); }
  }
  return null;
}
// Binance's public REST endpoints are CORS-enabled, so the browser reads those
// quotes directly. The shared /api/access proxy cannot reliably reach Binance
// from worker egress, which left the default Binance rows priced with "—".
async function directQuotes(feedSymbols, perp, signal, fetcher) {
  const quotes = new Map(), rows = [];
  if (perp) {
    const responses = await Promise.allSettled(feedSymbols.map(async symbol => {
      const response = await fetcher(`https://fapi.binance.com/fapi/v1/ticker/24hr?symbol=${encodeURIComponent(symbol)}`, { signal, cache: 'no-store' });
      if (!response.ok) throw new Error('upstream_http_' + response.status);
      return response.json();
    }));
    rows.push(...responses.filter(r => r.status === 'fulfilled').map(r => r.value));
    if (!rows.length) throw responses.find(r => r.status === 'rejected')?.reason || new Error('upstream_empty');
  } else {
    let error = null;
    for (const origin of REST_ORIGINS) try {
      const response = await fetcher(`${origin}/api/v3/ticker/24hr?symbols=${encodeURIComponent(JSON.stringify(feedSymbols))}`, { signal, cache: 'no-store' });
      if (!response.ok) { error = new Error('upstream_http_' + response.status); continue; }
      const data = await response.json();
      if (!Array.isArray(data)) throw new Error('upstream_empty');
      rows.push(...data);
      break;
    } catch (caught) { error = caught; if (signal?.aborted) throw caught; }
    if (!rows.length && error) throw error;
  }
  for (const row of rows) {
    const quote = quoteFromTicker(row);
    if (row?.symbol && quote) quotes.set(row.symbol, quote);
  }
  return quotes;
}
export async function fetchMarketQuotes(refs, signal, fetcher = fetch, providedToken) {
  const unique = [...new Set(refs.filter(isMarketRef))].slice(0, 60);
  if (!unique.length) return {};
  const quotes = {};
  let firstError = null;
  const binanceSpot = new Map(), binancePerp = [], others = [];
  for (const ref of unique) {
    const parsed = parseMarketRef(ref);
    if (parsed.feed === 'binance') {
      const mapped = binanceSpot.get(parsed.feedSymbol) || [];
      mapped.push(ref);
      binanceSpot.set(parsed.feedSymbol, mapped);
    } else if (parsed.feed === 'binance-perp') binancePerp.push({ ref, feedSymbol: parsed.feedSymbol });
    else others.push(ref);
  }
  const jobs = [];
  if (binanceSpot.size) jobs.push((async () => { try {
    const direct = await directQuotes([...binanceSpot.keys()], false, signal, fetcher);
    for (const [symbol, mapped] of binanceSpot) {
      const quote = direct.get(symbol);
      if (quote) for (const ref of mapped) quotes[ref] = quote;
    }
  } catch (error) { firstError ||= error; } })());
  if (binancePerp.length) jobs.push((async () => { try {
    const direct = await directQuotes([...new Set(binancePerp.map(item => item.feedSymbol))], true, signal, fetcher);
    for (const { ref, feedSymbol } of binancePerp) {
      const quote = direct.get(feedSymbol);
      if (quote) quotes[ref] = quote;
    }
  } catch (error) { firstError ||= error; } })());
  const free = others.filter(isFreeQuoteRef), gated = others.filter(ref => !isFreeQuoteRef(ref));
  if (free.length) jobs.push((async () => { try {
    Object.assign(quotes, (await proxyRequest(QUOTE_FREE_OP, { refs: free }, signal, fetcher, providedToken)).quotes || {});
  } catch (error) { firstError ||= error; } })());
  if (gated.length) jobs.push((async () => { try {
    Object.assign(quotes, (await proxyRequest(QUOTE_OP, { refs: gated }, signal, fetcher, providedToken)).quotes || {});
  } catch (error) { firstError ||= error; } })());
  await Promise.all(jobs);
  if (!Object.keys(quotes).length && firstError) throw firstError;
  return quotes;
}
export async function fetchHistory(symbol, interval, signal, fetcher = fetch, endTime = null, startTime = null, options = {}) {
  if (!Object.values(TIMEFRAMES).includes(interval)) throw new Error('Desteklenmeyen zaman dilimi');
  const ref = parseMarketRef(symbol);
  if (ref.feed !== 'binance') {
    const free = isFreeMarketRef(symbol);
    const op = free ? MARKET_DATA_FREE_OP : MARKET_DATA_OP;
    let data;
    try {
      data = await proxyRequest(op, { ref: symbol, interval, end: endTime, start: startTime }, signal, fetcher, options.token);
    } catch (error) {
      if (free) {
        try {
          const direct = await directHistory(ref, interval, endTime, startTime, signal, fetcher);
          if (direct) return direct;
        } catch { /* Fall back to the original proxy error below. */ }
      }
      throw error;
    }
    if (data.chartable === false) {
      const quote = data.quote || {};
      const price = Number(quote.price);
      if (!Number.isFinite(price) || price <= 0) throw new Error('Canlı değer alınamadı');
      return [{ time: Math.floor(Date.now() / 1000 / 60) * 60, open: price, high: price, low: price, close: price, volume: 0 }];
    }
    if (ref.feed === 'cmc-index') {
      if (!Array.isArray(data.samples)) throw new Error('Geçersiz endeks geçmişi');
      return data.samples.map(({ time, value }) => candle(time * 1000, value, value, value, value, 0));
    }
    if (!Array.isArray(data.candles)) throw new Error('Geçersiz mum yanıtı');
    // The server adapter already normalizes upstream timestamps to seconds;
    // keep accepting milliseconds so both the API and legacy fixtures validate.
    return data.candles.map(c => candle(Number(c.time) > 1e12 ? c.time : Number(c.time) * 1000, c.open, c.high, c.low, c.close, c.volume));
  }
  const load = async (origin, attemptSignal) => {
    let url = restURL(origin, ref.feedSymbol, interval);
    if (startTime) url += '&startTime=' + startTime;
    if (endTime) url += '&endTime=' + endTime;
    const response = await fetcher(url, { signal: attemptSignal, cache: 'no-store' });
    if (!response.ok) throw new Error('Binance HTTP ' + response.status);
    const rows = await response.json();
    if (!Array.isArray(rows)) throw new Error('invalid kline response');
    return rows.length ? parseHistory(rows) : [];
  };
  if (!options.raceOrigins) {
    let lastError;
    for (const origin of REST_ORIGINS) {
      if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
      try { return await load(origin, signal); }
      catch (error) {
        if (signal?.aborted) throw error;
        lastError = error;
      }
    }
    throw lastError;
  }
  // On first open a stalled primary must not delay a healthy alternate origin.
  const controller = new AbortController();
  const attemptSignal = signal ? AbortSignal.any([signal, controller.signal]) : controller.signal;
  try {
    return await Promise.any(REST_ORIGINS.map(async origin => {
      const bars = await load(origin, attemptSignal);
      if (!bars.length) throw new Error('Piyasa verisi boş');
      return bars;
    }));
  } finally {
    controller.abort();
  }
}
