import { buildPushPayload } from '@block65/webcrypto-web-push';
import { marketQuote } from './chart-market-data.mjs';
import { parseMarketRef } from '../assets/alfa-charts-data.mjs';

const timedFeeds = new Set(['binance', 'binance-perp', 'okx', 'bybit', 'yahoo']);

export function pushEndpoint(value) {
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.port || url.username || url.password || url.hash || url.pathname === '/') return null;
    return /^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9-]+\.push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com)$/.test(url.hostname)
      ? url.href : null;
  } catch { return null; }
}

function createRpc(env, fetcher) {
  const base = env.SUPABASE_URL;
  const secret = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!base || !secret) throw new Error('chart alarm database bindings missing');
  const headers = { apikey: secret, 'Content-Type': 'application/json' };
  // Supabase's opaque secret keys are API keys, not bearer JWTs.
  if (!secret.startsWith('sb_secret_')) headers.Authorization = `Bearer ${secret}`;
  return async (name, args = {}) => {
    const res = await fetcher(`${base.replace(/\/$/, '')}/rest/v1/rpc/${name}`, {
      method: 'POST', headers,
      body: JSON.stringify(args), signal: AbortSignal.timeout(9000), redirect: 'error'
    });
    if (!res.ok) throw new Error(`${name}: ${res.status}`);
    const json = await res.text();
    return json ? JSON.parse(json) : null;
  };
}

// Binance blocks Cloudflare Worker egress with HTTP 403. Scheduled alarms use
// free public venues as fallbacks for the same pair; chart data in the browser
// still comes from the original feed.
const FALLBACK_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

export function quoteFallbacks(ref) {
  if (!ref.base || !ref.quote) return [];
  if (ref.feed !== 'binance' && ref.feed !== 'binance-perp') return [];
  const perp = ref.feed === 'binance-perp' || ref.marketType === 'perp';
  return ['BYBIT', 'OKX'].map(venue => `${venue}:${ref.base}${ref.quote}${perp ? '.P' : ''}`);
}

function fresh(tick, now) {
  return Number.isFinite(tick?.price) && tick.price > 0 && Number.isFinite(tick?.at) && tick.at >= now - 20 * 60_000;
}

async function fallbackJSON(fetcher, url) {
  const res = await fetcher(url, {
    headers: { Accept: 'application/json', 'User-Agent': FALLBACK_UA },
    signal: AbortSignal.timeout(8000)
  });
  if (!res.ok) throw new Error(`fallback_http_${res.status}`);
  return res.json();
}

// Venues without a chart adapter: simple public tickers for USDT spot pairs.
async function spotFallback(fetcher, ref) {
  if (ref.quote !== 'USDT') throw new Error('unsupported_pair');
  const base = ref.base === 'BTC' ? 'XBT' : ref.base;
  const kraken = await fallbackJSON(fetcher, `https://api.kraken.com/0/public/Ticker?pair=${base}USDT`)
    .then(data => {
      if (Array.isArray(data?.error) && data.error.length) throw new Error('kraken_empty');
      const price = Number(Object.values(data?.result || {})[0]?.c?.[0]);
      if (!Number.isFinite(price) || price <= 0) throw new Error('kraken_empty');
      return { price, at: Date.now(), source: `Kraken · ${base}USDT` };
    }).catch(error => { throw new Error(`kraken:${error.message}`); });
  return kraken;
}

async function mexcFallback(fetcher, ref) {
  if (ref.quote !== 'USDT') throw new Error('unsupported_pair');
  const symbol = ref.base + ref.quote;
  const data = await fallbackJSON(fetcher, `https://api.mexc.com/api/v3/ticker/24hr?symbol=${symbol}`)
    .catch(error => { throw new Error(`mexc:${error.message}`); });
  const price = Number(data?.lastPrice), at = Number(data?.closeTime);
  if (!Number.isFinite(price) || price <= 0) throw new Error('mexc:mexc_empty');
  return { price, at: Number.isFinite(at) ? at : Date.now(), source: `MEXC · ${symbol}` };
}

async function sampleGroup(group, { quote, fetcher, now }) {
  const request = (market) => quote(market, (url, options) => fetcher(url, { ...options, signal: AbortSignal.timeout(8000) }));
  const rows = tick => group.markets.map(market => ({ market, at: tick.at, price: tick.price }));
  const perp = group.parsed.feed === 'binance-perp' || group.parsed.marketType === 'perp';
  const errors = [];
  try {
    const tick = await request(group.ref);
    if (fresh(tick, now)) return rows(tick);
    console.warn('chart-alarm quote rejected', group.ref, tick?.price, tick?.at);
    return null;
  } catch (error) { errors.push(`primary:${error.message}`); }
  for (const fallback of quoteFallbacks(group.parsed)) {
    try {
      const tick = await request(fallback);
      if (fresh(tick, now)) {
        console.warn('chart-alarm quote fallback', group.ref, fallback);
        return rows(tick);
      }
      errors.push(`${fallback}:stale`);
    } catch (error) { errors.push(`${fallback}:${error.message}`); }
  }
  // Spot tickers must not stand in for a perpetual contract price.
  for (const venue of perp ? [] : [spotFallback, mexcFallback]) {
    try {
      const tick = await venue(fetcher, group.parsed);
      if (fresh(tick, now)) {
        console.warn('chart-alarm quote fallback', group.ref, tick.source);
        return rows(tick);
      }
      errors.push(`${venue.name}:stale`);
    } catch (error) { errors.push(error.message); }
  }
  throw new Error(errors.join('; '));
}


export async function runChartAlarms(env, {
  fetcher = fetch, rpc = createRpc(env, fetcher), quote = marketQuote, buildPush = buildPushPayload, now = Date.now()
} = {}) {
  const markets = await rpc('chart_alarm_markets_due', { p_limit: 6 });
  const requested = [...new Set(markets)];
  const groups = new Map();
  for (const market of requested) {
    let ref;
    try { ref = parseMarketRef(market); } catch { continue; }
    if (!timedFeeds.has(ref.feed)) continue;
    const key = `${ref.feed}:${ref.feedSymbol}`;
    if (!groups.has(key)) groups.set(key, { ref: ref.key, parsed: ref, markets: [] });
    groups.get(key).markets.push(market);
  }
  const samples = await Promise.allSettled([...groups.values()].map(group => sampleGroup(group, { quote, fetcher, now })));
  for (const sample of samples) {
    if (sample.status === 'rejected') console.warn('chart-alarm quote failed', sample.reason?.message ?? sample.reason);
  }
  const quotes = samples.flatMap(item => item.status === 'fulfilled' && item.value ? item.value : []);
  const vapid = {
    subject: env.CHART_ALARMS_VAPID_SUBJECT,
    publicKey: env.CHART_ALARMS_VAPID_PUBLIC_KEY,
    privateKey: env.CHART_ALARMS_VAPID_PRIVATE_KEY
  };
  if (quotes.length) await rpc('chart_alarm_prices', { p_quotes: quotes });
  const deliveries = Object.values(vapid).every(Boolean)
    ? await rpc('chart_alarm_push_claim', { p_limit: 6 }) : [];
  await Promise.all(deliveries.map(async ({ event, subscription, device, attempt }) => {
    const endpoint = pushEndpoint(subscription.endpoint);
    let status = 400;
    if (endpoint) {
      try {
        const data = JSON.stringify({
          id: event.id, owner: event.user_id, title: event.title, body: event.message,
          url: `/alfa-charts.html?symbol=${encodeURIComponent(event.market)}`
        });
        const payload = await buildPush({ data, options: { ttl: 300, topic: event.id.replaceAll('-', '') } }, subscription, vapid);
        status = (await fetcher(endpoint, { ...payload, signal: AbortSignal.timeout(8000), redirect: 'error' })).status;
      } catch { status = 503; }
    }
    await rpc('chart_alarm_push_finish', { p_event: event.id, p_device: device, p_attempt: attempt, p_status: status });
  }));
  if (new Date(now).getUTCHours() === 3 && new Date(now).getUTCMinutes() === 0) await rpc('chart_alarm_prune');
  return { markets: requested.length, quotes: quotes.length, deliveries: deliveries.length };
}
