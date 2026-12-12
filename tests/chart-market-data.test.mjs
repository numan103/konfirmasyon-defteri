import test from 'node:test';
import assert from 'node:assert/strict';
import { marketHistory, marketQuotes, allowMarketData, allowPublicMarketData } from '../lib/chart-market-data.mjs';
import handler from '../api/access.mjs';
import { LEGACY_TV_LIST } from '../assets/alfa-watchlist-model.mjs';
import { parseMarketRef, isFreeMarketRef } from '../assets/alfa-charts-data.mjs';
import { foreignMarkets } from '../assets/alfa-watchlist-model.mjs';

test('gold spot refs use explicit delayed GC=F futures with an honest label', async () => {
  const futures = parseMarketRef('COMEX:GC1!');
  assert.equal(futures.feedSymbol, 'GC=F');
  assert.equal(futures.chartable, true);
  assert.equal(isFreeMarketRef('COMEX:GC1!'), true);
  assert.ok(foreignMarkets().some(m => m.key === 'COMEX:GC1!'));
  // Product decision (2026-12-11): spot gold has no free candle feed, so the
  // FX gold refs deliberately read Yahoo GC=F (10dk gecikmeli vadeli) and the
  // label says so; they never claim broker spot OHLC.
  for (const ref of ['TVC:GOLD', 'FX:XAUUSD', 'FOREXCOM:XAUUSD', 'OANDA:XAUUSD']) {
    const spot = parseMarketRef(ref);
    assert.equal(spot.feedSymbol, 'GC=F', `${ref} must use the explicit GC=F series`);
    assert.equal(spot.feed, 'yahoo');
    assert.equal(spot.chartable, true, `${ref} must produce real candles`);
    assert.match(spot.label, /vadeli \(10dk gecikmeli\)/, `${ref} label must stay honest`);
    assert.equal(isFreeMarketRef(ref), true, `${ref} stays on the anonymous path`);
  }
  const xau = await marketHistory('FX:XAUUSD', '1h', null, null, async url => {
    assert.match(url, /finance\/chart\/GC%3DF\?/);
    return response({ chart: { result: [{ timestamp: [1794751200],
      indicators: { quote: [{ open: [3600], high: [3602], low: [3599], close: [3601], volume: [10] }] } }] } });
  });
  assert.equal(xau.chartable, true);
  assert.equal(xau.candles[0].close, 3601);
  const result = await marketHistory('COMEX:GC1!', '1h', null, null, async url => {
    assert.match(url, /finance\/chart\/GC%3DF\?/);
    return response({ chart: { result: [{ timestamp: [1794751200],
      indicators: { quote: [{ open: [3600], high: [3602], low: [3599], close: [3601], volume: [10] }] } }] } });
  });
  assert.equal(result.chartable, true);
  assert.equal(result.candles[0].close, 3601);
});

const bar = (ms, open, high, low, close, volume = 5) => [ms, String(open), String(high), String(low), String(close), String(volume)];
const response = value => ({ ok: true, json: async () => value, text: async () => JSON.stringify(value), headers: { get: () => null } });

test('non-Binance venues read only their allowlisted public upstreams and return validated candles', async () => {
  const calls = [];
  const okx = await marketHistory('OKX:BTCUSDT.P', '1h', null, null, async url => {
    calls.push(url);
    return response({ code: '0', data: [bar(1794751200000, 10, 12, 9, 11)] });
  });
  assert.match(calls[0], /^https:\/\/www\.okx\.com\/api\/v5\/market\/candles\?/);
  assert.match(calls[0], /instId=BTC-USDT-SWAP/);
  assert.equal(okx.chartable, true);
  assert.equal(okx.candles[0].close, 11);

  const bybit = await marketHistory('BYBIT:ETHUSDT.P', '1h', null, null, async url => {
    calls.push(url);
    return response({ retCode: 0, result: { list: [bar(1794751200000, 2, 2.2, 1.9, 2.1, 3)] } });
  });
  assert.match(calls[1], /^https:\/\/api\.bybit\.com\/v5\/market\/kline\?/);
  assert.match(calls[1], /symbol=ETHUSDT/);
  assert.equal(bybit.candles[0].high, 2.2);

  const yahoo = await marketHistory('CBOE:VIX', '1d', null, null, async url => {
    calls.push(url);
    return response({ chart: { result: [{ timestamp: [1794751200], meta: { regularMarketPrice: 20 },
      indicators: { quote: [{ open: [19], high: [21], low: [18], close: [20], volume: [100] }] } }] } });
  });
  assert.match(calls[2], /^https:\/\/query1\.finance\.yahoo\.com\/v8\/finance\/chart\/%5EVIX\?/);
  assert.equal(yahoo.candles[0].close, 20);
});

test('quote-only TradingView symbols stay quote-only; derived gram gold aligns both legs', async () => {
  const tv = await marketHistory('CRYPTOCAP:USDT.D', '1h', null, null, async url => {
    assert.match(url, /^https:\/\/scanner\.tradingview\.com\/symbol\?symbol=CRYPTOCAP%3AUSDT\.D/);
    return response({ close: 100, change: 1 });
  });
  assert.equal(tv.chartable, false);
  assert.equal(tv.quote.price, 100);

  // Derived TRY gram (2026-12-11): candles come only from buckets present in
  // BOTH legs — GC=F (10dk gecikmeli vadeli) and Yahoo USDTRY=X.
  const derived = await marketHistory('FX_IDC:XAUTRYG', '1d', null, null, async url => {
    const gold = url.includes('GC%3DF');
    const price = gold ? 3600 : 40;
    return response({ chart: { result: [{ timestamp: [1794751200],
      meta: { regularMarketPrice: price, chartPreviousClose: price },
      indicators: { quote: [{ open: [price], high: [price + 2], low: [price - 1], close: [price + 1], volume: [0] }] } }] } });
  });
  assert.equal(derived.chartable, true);
  assert.equal(derived.candles.length, 1);
  assert.ok(Math.abs(derived.candles[0].close - 3601 * 41 / 31.1034768) < 0.01, 'gram close = GC close x USDTRY close / 31.1034768');
  assert.ok(Math.abs(derived.candles[0].open - 3600 * 40 / 31.1034768) < 0.01);
});

test('market index history uses one shared snapshot feed and preserves the requested cutoff', async () => {
  const time = Date.parse('2025-01-01T00:00:00Z') / 1000;
  const snapshot = at => ({ timestamp: new Date(at * 1000).toISOString(), btcDominance: 50, ethDominance: 10,
    quote: [{ name: 'USD', totalMarketCap: 1000 }] });
  let requests = 0;
  const results = [];
  for (const ticker of ['TOTAL', 'TOTAL2', 'TOTAL3', 'BTC.D']) {
    results.push(await marketHistory(`CRYPTOCAP:${ticker}`, '1h', time * 1000, (time - 3600) * 1000, async url => {
      requests++;
      const parsed = new URL(url);
      assert.equal(parsed.origin, 'https://api.coinmarketcap.com');
      assert.equal(parsed.searchParams.get('timeEnd'), String(time));
      return response({ status: { error_code: 0 }, data: { quotes: [snapshot(time), snapshot(time + 3600)] } });
    }));
  }
  assert.equal(requests, 1);
  assert.deepEqual(results, [1000, 500, 400, 50].map(value => ({ chartable: true, samples: [{ time, value }] })));
});

test('quotes isolate venue failures and market data is rate limited per account', async () => {
  const quotes = await marketQuotes(['CRYPTOCAP:USDT.D', 'UNKNOWN:X'], async url => {
    assert.match(url, /CRYPTOCAP%3AUSDT\.D/);
    return response({ close: 100, change: 1 });
  });
  assert.equal(quotes['CRYPTOCAP:USDT.D'].price, 100);
  assert.equal(quotes['UNKNOWN:X'], undefined);
  for (let i = 0; i < 120; i++) assert.equal(allowMarketData('market-rate-unit', 100000), true);
  assert.equal(allowMarketData('market-rate-unit', 100000), false);
  assert.equal(allowMarketData('another-market-user', 100000), true);
  assert.equal(allowMarketData('market-rate-unit', 160001), true);
});

test('Yahoo backfills use a long interval-scaled window and keep full candle depth', async () => {
  const nowSeconds = Math.floor(Date.now() / 1000);
  const daysBack = n => Array.from({ length: n }, (_, i) => {
    const time = (nowSeconds - (n - 1 - i) * 86400) * 1000;
    return [time, '1', '2', '0.5', '1.5', '3'];
  });
  const payloadFor = rows => ({
    chart: { result: [{ timestamp: rows.map(r => r[0]), meta: { regularMarketPrice: 1.5 }, indicators: { quote: [{ open: rows.map(r => r[1]), high: rows.map(r => r[2]), low: rows.map(r => r[3]), close: rows.map(r => r[4]), volume: rows.map(r => r[5]) }] } }] }
  });
  const backfill = await marketHistory('FX:EURGBP', '1d', null, null, async url => {
    const params = new URL(url).searchParams;
    const period1 = Number(params.get('period1'));
    assert.ok(period1 < nowSeconds - 3000 * 86400 && period1 > nowSeconds - 4000 * 86400, 'daily backfill looks back about a decade');
    assert.equal(params.get('interval'), '1d');
    return response(payloadFor(daysBack(1200)));
  });
  assert.equal(backfill.candles.length, 1200, 'backfilled history keeps full depth instead of a 1000-candle tail');
  const live = await marketHistory('FX:EURUSD', '1d', nowSeconds - 60, null, async url => {
    const params = new URL(url).searchParams;
    const period2 = Number(params.get('period2'));
    const period1 = Number(params.get('period1'));
    assert.ok(period1 >= period2 - 1100 * 86400 && period1 <= period2, 'live polls keep a short window');
    return response({ chart: { result: [{ timestamp: [period2], meta: { regularMarketPrice: 1.5 },
      indicators: { quote: [{ open: [1.5], high: [2], low: [0.5], close: [1.5], volume: [3] }] } }] } });
  });
  assert.equal(live.candles.length, 1);

  // Yahoo serves 15m only to ~30 days back; wider windows 422 and would
  // empty the chart, so backfill and explicit ranges clamp to the ceiling.
  const intraday = await marketHistory('FX:EURUSD', '15m', null, null, async url => {
    const params = new URL(url).searchParams;
    const period1 = Number(params.get('period1'));
    assert.ok(period1 >= nowSeconds - 31 * 86400 && period1 <= nowSeconds - 29 * 86400, '15m window clamped to Yahoo-supported 30d');
    assert.equal(params.get('interval'), '15m');
    return response({ chart: { result: [{ timestamp: [nowSeconds], meta: { regularMarketPrice: 1.5 },
      indicators: { quote: [{ open: [1.5], high: [2], low: [1], close: [1.5], volume: [3] }] } }] } });
  });
  assert.equal(intraday.candles.length, 1);
});

test('public market upstreams send a browser-compatible User-Agent', async () => {
  const calls = [];
  const history = await marketHistory('FX:EURUSD', '1d', null, null, async (url, opts = {}) => {
    calls.push(opts);
    return response({ chart: { result: [{ timestamp: [1794751200], meta: { regularMarketPrice: 1.1 },
      indicators: { quote: [{ open: [1.1], high: [1.1], low: [1.1], close: [1.1], volume: [0] }] } }] } });
  });
  assert.equal(calls[0].headers['User-Agent'], 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36');
  assert.equal(history.chartable, true);
  assert.equal(history.candles[0].close, 1.1);

  const quotes = await marketQuotes(['FX:EURUSD'], async (url, opts = {}) => {
    calls.push(opts);
    return response({ chart: { result: [{ timestamp: [1794751200], meta: { regularMarketPrice: 1.1, chartPreviousClose: 1.0 }, indicators: { quote: [{ open: [1.1], high: [1.1], low: [1.1], close: [1.1], volume: [0] }] } }] } });
  });
  assert.equal(calls[1].headers['User-Agent'], 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36');
  assert.equal(quotes['FX:EURUSD'].price, 1.1);
});

test('market ops accept any signed-in member and keep responses private/no-store', async () => {
  const saved = globalThis.fetch;
  let granted = false;
  const calls = [];
  globalThis.fetch = async (url, opts = {}) => {
    calls.push({ url, opts });
    if (url.includes('/auth/v1/user')) return response({ id: 'market-api-test', email: 'tester@example.test', email_confirmed_at: '2026-01-01', app_metadata: { alfa_charts: granted } });
    if (url.includes('scanner.tradingview.com')) return response({ close: 100, change: 1 });
    throw new Error('unexpected upstream ' + url);
  };
  const invoke = async (auth, op, body = {}) => {
    const res = { headers: {}, setHeader(k, v) { this.headers[k] = v; }, end(text) { this.body = JSON.parse(text); } };
    await handler({ method: 'POST', headers: auth ? { authorization: 'Bearer fixture' } : {}, body: { op, ...body } }, res);
    return res;
  };
  try {
    assert.equal((await invoke(false, 'chart-market-data', { ref: 'CRYPTOCAP:USDT.D', interval: '1h' })).statusCode, 401);
    assert.equal((await invoke(true, 'chart-market-data', { ref: 'CRYPTOCAP:USDT.D', interval: '1h' })).statusCode, 200);
    granted = true;
    const history = await invoke(true, 'chart-market-data', { ref: 'CRYPTOCAP:USDT.D', interval: '1h' });
    assert.equal(history.statusCode, 200);
    assert.equal(history.body.chartable, false);
    const quotes = await invoke(true, 'chart-market-quotes', { refs: ['CRYPTOCAP:USDT.D'] });
    assert.equal(quotes.statusCode, 200);
    assert.equal(quotes.body.quotes['CRYPTOCAP:USDT.D'].price, 100);
    assert.equal(quotes.headers['Cache-Control'], 'private, no-store');
    assert.equal(quotes.headers.Vary, 'Authorization');
    assert.ok(calls.every(c => !c.url.includes('/rest/v1/') && (c.opts.method || 'GET') === 'GET'), 'no database writes');
  } finally { globalThis.fetch = saved; }
});

test('anonymous free market ops are allowlisted, private/no-store and rate limited per IP', async () => {
  const saved = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url, opts = {}) => {
    calls.push({ url, opts });
    if (url.includes('scanner.tradingview.com')) return response({ close: 100, change: 1 });
    if (url.includes('/api/v5/market/candles')) return response({ code: '0', data: [bar(1794751200000, 10, 12, 9, 11)] });
    throw new Error('unexpected upstream ' + url);
  };
  const invoke = async (op, body, ip) => {
    const res = { headers: {}, setHeader(k, v) { this.headers[k] = v; }, end(text) { this.body = JSON.parse(text); } };
    await handler({ method: 'POST', headers: ip ? { 'x-forwarded-for': ip } : {}, body: { op, ...body } }, res);
    return res;
  };
  const tag = `free-op-test-${Date.now()}`;
  try {
    assert.equal((await invoke('chart-market-data', { ref: 'CRYPTOCAP:TOTAL2', interval: '1h' }, `${tag}-gated`)).statusCode, 401);
    assert.equal((await invoke('chart-market-data-free', { ref: 'OKX:ADAUSDT', interval: '1h' }, `${tag}-bad`)).statusCode, 400);
    assert.equal((await invoke('chart-market-data-free', { ref: 'UNKNOWN:X', interval: '1h' }, `${tag}-bad2`)).statusCode, 400);
    assert.equal((await invoke('chart-market-quotes-free', { refs: ['CRYPTOCAP:TOTAL2', 'UNKNOWN:X'] }, `${tag}-bad3`)).statusCode, 400);

    const history = await invoke('chart-market-data-free', { ref: 'OKX:BTCUSDT.P', interval: '1h' }, `${tag}-history`);
    assert.equal(history.statusCode, 200);
    assert.equal(history.body.candles[0].close, 11);
    assert.equal(history.headers['Cache-Control'], 'private, no-store');
    assert.equal(history.headers.Vary, 'Authorization');

    const quotes = await invoke('chart-market-quotes-free', { refs: ['CRYPTOCAP:USDT.D'] }, `${tag}-quotes`);
    assert.equal(quotes.statusCode, 200);
    assert.equal(quotes.body.quotes['CRYPTOCAP:USDT.D'].price, 100);
    assert.equal(quotes.headers['Cache-Control'], 'private, no-store');
    assert.equal(quotes.headers.Vary, 'Authorization');

    const rateIp = `${tag}-rate`;
    for (let i = 0; i < 60; i++) assert.equal((await invoke('chart-market-quotes-free', { refs: ['CRYPTOCAP:USDT.D'] }, rateIp)).statusCode, 200);
    assert.equal((await invoke('chart-market-quotes-free', { refs: ['CRYPTOCAP:USDT.D'] }, rateIp)).statusCode, 429);

    const resetAt = Date.now() + 60001;
    assert.equal(allowPublicMarketData(`${tag}-direct`, resetAt), true);
    assert.ok(calls.every(c => !c.url.includes('/rest/v1/') && c.opts.method === 'GET'), 'free ops do not access the database');
  } finally { globalThis.fetch = saved; }
});

test('anonymous free quotes cover every default watchlist reference', async () => {
  const saved = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url, opts = {}) => {
    calls.push({ url, opts });
    if (url.includes('/ticker/24hr')) return response({ lastPrice: '100', priceChangePercent: '1' });
    if (url.includes('www.okx.com/api/v5/market/ticker')) return response({ data: [{ last: '100', open24h: '99' }] });
    if (url.includes('api.bybit.com/v5/market/tickers')) return response({ result: { list: [{ lastPrice: '100', priceChangePercent: '1' }] } });
    if (url.startsWith('https://api.coinmarketcap.com/')) {
      const time = Number(new URL(url).searchParams.get('timeEnd'));
      return response({ status: { error_code: 0 }, data: { quotes: [{
        timestamp: new Date(time * 1000).toISOString(), btcDominance: 50, ethDominance: 10,
        quote: [{ name: 'USD', totalMarketCap: 1000 }]
      }] } });
    }
    if (url.includes('scanner.tradingview.com')) return response({ close: 100, change: 1 });
    if (url.includes('query1.finance.yahoo.com')) return response({ chart: { result: [{ timestamp: [1794751200], indicators: { quote: [{ close: [100], open: [99], high: [101], low: [98], volume: [1] }] }, meta: { regularMarketPrice: 100, chartPreviousClose: 99 } }] } });
    throw new Error('unexpected upstream ' + url);
  };
  const res = { headers: {}, setHeader(k, v) { this.headers[k] = v; }, end(text) { this.body = JSON.parse(text); } };
  try {
    await handler({ method: 'POST', headers: { 'x-forwarded-for': `default-quotes-${Date.now()}` }, body: { op: 'chart-market-quotes-free', refs: [...LEGACY_TV_LIST] } }, res);
    assert.equal(res.statusCode, 200);
    assert.equal(Object.keys(res.body.quotes || {}).length, LEGACY_TV_LIST.length);
    assert.ok(calls.every(c => !c.url.includes('/rest/v1/') && (c.opts.method || 'GET') === 'GET'), 'no database writes');
  } finally { globalThis.fetch = saved; }
});
