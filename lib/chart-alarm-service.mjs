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

// Binance blocks Cloudflare Worker egress with HTTP 403, so scheduled alarms
// quote the same pair from a second free venue when the primary request fails.
// Chart data in the browser still comes from the original feed.
export function quoteFallbacks(ref) {
  if (!ref.base || !ref.quote) return [];
  if (ref.feed !== 'binance' && ref.feed !== 'binance-perp') return [];
  const perp = ref.feed === 'binance-perp' || ref.marketType === 'perp';
  return ['OKX', 'BYBIT'].map(venue => `${venue}:${ref.base}${ref.quote}${perp ? '.P' : ''}`);
}

function fresh(tick, now) {
  return Number.isFinite(tick?.price) && tick.price > 0 && Number.isFinite(tick?.at) && tick.at >= now - 20 * 60_000;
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
  const samples = await Promise.allSettled([...groups.values()].map(async group => {
    const request = (market) => quote(market, (url, options) => fetcher(url, { ...options, signal: AbortSignal.timeout(8000) }));
    let tick;
    try {
      tick = await request(group.ref);
    } catch (primaryError) {
      const fallbacks = quoteFallbacks(group.parsed);
      for (const fallback of fallbacks) {
        try {
          tick = await request(fallback);
          console.warn('chart-alarm quote fallback', group.ref, fallback, primaryError.message);
          break;
        } catch { /* Try the next venue. */ }
      }
      if (!tick) throw primaryError;
    }
    if (!fresh(tick, now)) {
      console.warn('chart-alarm quote rejected', group.ref, tick?.price, tick?.at);
      return [];
    }
    return group.markets.map(market => ({ market, at: tick.at, price: tick.price }));
  }));
  for (const sample of samples) {
    if (sample.status === 'rejected') console.warn('chart-alarm quote failed', sample.reason?.message ?? sample.reason);
  }
  const quotes = samples.flatMap(item => item.status === 'fulfilled' ? item.value : []);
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
