import test from 'node:test';
import assert from 'node:assert/strict';
import { parseMarketRef, fetchMarketQuotes } from '../assets/alfa-charts-data.mjs';
import { marketQuotes } from '../lib/chart-market-data.mjs';
import { ChartWatchlist, sparklinePoints, formatCompactVolume } from '../assets/alfa-watchlist.mjs';
import { bindMobileTap } from '../assets/alfa-charts-mobile.mjs';

const response = value => ({ ok: true, headers: { get: () => null }, text: async () => JSON.stringify(value) });
test('spot/broker gold references never masquerade as GC futures', () => {
  for (const symbol of ['FX:XAUUSD', 'FOREXCOM:XAUUSD', 'OANDA:XAUUSD', 'TVC:GOLD']) {
    const ref = parseMarketRef(symbol);
    assert.notEqual(ref.feedSymbol, 'GC=F', symbol);
    assert.equal(ref.feed, 'tv', 'quote must use the requested provider reference');
    assert.equal(ref.chartable, false, 'do not invent broker candle history without a matching feed');
  }
});
test('Bybit fractional change is converted to percent and exchange timestamp survives', async () => {
  const at = Date.now() - 90000;
  const quotes = await marketQuotes(['BYBIT:XAUTUSDT'], async () => response({
    retCode: 0, time: at, result: { list: [{ symbol: 'XAUTUSDT', lastPrice: '3600', price24hPcnt: '.025' }] }
  }));
  assert.equal(quotes['BYBIT:XAUTUSDT'].change, 2.5);
  assert.equal(quotes['BYBIT:XAUTUSDT'].at, at);
});

test('Binance direct quotes carry 24h volume, high and low for watchlist rows', async () => {
  const quotes = await fetchMarketQuotes(['BTCUSDT'], null, async () => ({
    ok: true, json: async () => [{
      symbol: 'BTCUSDT', lastPrice: '65000.5', priceChangePercent: '1.25',
      quoteVolume: '1987654321.75', highPrice: '66000', lowPrice: '63000', closeTime: Date.now()
    }]
  }));
  assert.equal(quotes.BTCUSDT.volume, 1987654321.75);
  assert.equal(quotes.BTCUSDT.high, 66000);
  assert.equal(quotes.BTCUSDT.low, 63000);
});

test('Bybit server quotes carry turnover volume and day range', async () => {
  const quotes = await marketQuotes(['BYBIT:BTCUSDT'], async () => response({
    retCode: 0, time: Date.now(), result: { list: [{
      symbol: 'BTCUSDT', lastPrice: '65000', price24hPcnt: '.01',
      turnover24h: '123456789', highPrice: '66000', lowPrice: '64000'
    }] }
  }));
  assert.equal(quotes['BYBIT:BTCUSDT'].volume, 123456789);
  assert.equal(quotes['BYBIT:BTCUSDT'].high, 66000);
  assert.equal(quotes['BYBIT:BTCUSDT'].low, 64000);
});

test('sparkline geometry normalises closes and reports direction honestly', () => {
  const rising = sparklinePoints([100, 110, 120]);
  assert.equal(rising.up, true);
  const risingEnds = rising.points.split(' ').map(p => p.split(',').map(Number));
  assert.ok(risingEnds[0][1] > risingEnds[2][1], 'rising series ends higher on screen (smaller y)');
  const falling = sparklinePoints([120, 110, 100]);
  assert.equal(falling.up, false);
  const flat = sparklinePoints([50, 50, 50]);
  assert.equal(flat.up, true);
  assert.equal(sparklinePoints([100]), null);
  assert.equal(sparklinePoints([]), null);
  assert.equal(sparklinePoints(null), null);
  assert.equal(sparklinePoints([100, Number.NaN, 105]).up, true);
});

test('compact volume formatting stays short and rejects bad values', () => {
  assert.match(formatCompactVolume(1234567), /1[.,]2/);
  assert.equal(formatCompactVolume(-5), '—');
  assert.equal(formatCompactVolume(Number.NaN), '—');
});
test('Yahoo prices retain observation time instead of being stamped live on receipt', async () => {
  const at = Math.floor((Date.now() - 900000) / 1000);
  const quotes = await marketQuotes(['FX:EURCAD'], async () => response({ chart: { result: [{
    timestamp: [at], meta: { regularMarketPrice: 1.5, chartPreviousClose: 1.4, regularMarketTime: at },
    indicators: { quote: [{ open: [1.5], high: [1.5], low: [1.5], close: [1.5], volume: [0] }] }
  }] } }));
  assert.equal(quotes['FX:EURCAD'].at, at * 1000);
});
test('quote fanout is concurrent but bounded, isolating a failing venue', async () => {
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  let active = 0, maximum = 0, started = 0;
  const refs = ['OKX:BTCUSDC', 'OKX:ETHUSDC', 'OKX:SOLUSDC', 'OKX:XRPUSDC', 'OKX:DOGEUSDC', 'OKX:AVAXUSDC', 'OKX:LINKUSDC', 'OKX:LTCUSDC'];
  const pending = marketQuotes(refs, async url => {
    active++; started++; maximum = Math.max(maximum, active);
    await gate; active--;
    if (url.includes('LTC-')) throw Error('fixture venue down');
    return response({ code: '0', data: [{ last: '100', open24h: '99', ts: String(Date.now()) }] });
  });
  await new Promise(resolve => setImmediate(resolve));
  try { assert.ok(started > 1 && maximum <= 6, `started=${started}, maximum=${maximum}`); }
  finally { release(); }
  const quotes = await pending;
  assert.equal(Object.keys(quotes).length, 7);
});

test('watchlist quote acceptance rejects out-of-order updates', () => {
  const w = Object.create(ChartWatchlist.prototype);
  const now = Date.now();
  w.quotes = new Map([['BTCUSDT', { price: 100, change: 2, at: now }]]);
  w.paintQuotes = () => {};
  w.updateQuote('BTCUSDT', 90, now - 60000);
  assert.equal(w.quotes.get('BTCUSDT').price, 100);
  w.updateQuote('BTCUSDT', 101, now + 1);
  assert.equal(w.quotes.get('BTCUSDT').price, 101);
});

test('a failed Binance perpetual does not discard successful sibling quotes', async () => {
  const quotes = await fetchMarketQuotes(['BINANCE:BTCUSDT.P', 'BINANCE:ETHUSDT.P'], null, async url => {
    if (url.includes('BTCUSDT')) return { ok: false, status: 503 };
    return { ok: true, json: async () => ({ symbol: 'ETHUSDT', lastPrice: '200', priceChangePercent: '2', closeTime: Date.now() }) };
  });
  assert.equal(quotes['BINANCE:ETHUSDT.P'].price, 200);
  assert.equal(quotes['BINANCE:BTCUSDT.P'], undefined);
});

test('a failed spot gold source never falls back to a different instrument', async () => {
  const calls = [];
  const quotes = await marketQuotes(['FOREXCOM:XAUUSD'], async url => {
    calls.push(url); throw Error('fixture source unavailable');
  });
  assert.deepEqual(quotes, {});
  assert.equal(calls.length, 1);
  assert.match(calls[0], /symbol=FOREXCOM%3AXAUUSD/);
  assert.ok(calls.every(url => !url.includes('GC%3DF')));
});

const watchlistFixture = refs => {
  const w = Object.create(ChartWatchlist.prototype);
  Object.defineProperty(w, 'symbols', { value: refs });
  Object.assign(w, { owner: 'guest', abort: new AbortController(), quotes: new Map(),
    allSymbols: () => refs, paintQuotes() {}, getAccessToken: async () => '' });
  return w;
};
test('all 200 watchlist symbols refresh in bounded batches, not only the first 60', async () => {
  const refs = Array.from({ length: 200 }, (_, i) => `COIN${i}USDT`), w = watchlistFixture(refs);
  const saved = globalThis.fetch, sizes = [];
  let active = 0, maximum = 0;
  globalThis.fetch = async url => {
    active++; maximum = Math.max(maximum, active);
    const batch = JSON.parse(new URL(url).searchParams.get('symbols')); sizes.push(batch.length);
    await new Promise(resolve => setImmediate(resolve)); active--;
    return { ok: true, json: async () => batch.map(symbol => ({ symbol, lastPrice: '100', priceChangePercent: '1', closeTime: Date.now() })) };
  };
  try {
    await w.refreshQuotes();
    assert.equal(w.quotes.size, 200);
    assert.ok(sizes.every(size => size <= 20));
    assert.ok(maximum <= 3 && maximum > 1);
    assert.equal(w.quoteRefreshing, false);
  } finally { globalThis.fetch = saved; }
});
test('late outgoing-owner quotes cannot populate a new watchlist owner', async () => {
  const w = watchlistFixture(['BTCUSDT']), saved = globalThis.fetch;
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  globalThis.fetch = async () => {
    await gate;
    return { ok: true, json: async () => [{ symbol: 'BTCUSDT', lastPrice: '100', priceChangePercent: '1', closeTime: Date.now() }] };
  };
  try {
    const pending = w.refreshQuotes();
    await new Promise(resolve => setImmediate(resolve));
    w.owner = 'different-anonymous-fixture';
    release(); await pending;
    assert.equal(w.quotes.size, 0);
  } finally { release(); globalThis.fetch = saved; }
});
test('embedded charts do not start hidden full-watchlist quote polling', async () => {
  const saved = globalThis.document, savedFetch = globalThis.fetch;
  let calls = 0;
  globalThis.document = { body: { classList: { contains: name => name === 'embed-chart' } } };
  globalThis.fetch = async () => { calls++; throw Error('hidden watchlist must not request'); };
  try {
    await watchlistFixture(['BTCUSDT']).refreshQuotes();
    assert.equal(calls, 0);
  } finally {
    if (saved === undefined) delete globalThis.document; else globalThis.document = saved;
    globalThis.fetch = savedFetch;
  }
});
test('a fresh mobile action binding accepts its first mouse click', () => {
  const button = new EventTarget();
  let calls = 0;
  bindMobileTap(button, () => calls++);
  const click = new Event('click', { cancelable: true });
  Object.defineProperty(click, 'detail', { value: 1 });
  button.dispatchEvent(click);
  assert.equal(calls, 1);
});

test('cold watchlist quotes start before a slow full symbol catalogue completes', async () => {
  const w = watchlistFixture(['BTCUSDT', 'FX:XAUUSD']);
  const previousLocation = globalThis.location;
  globalThis.location = { href: 'http://fixture.test/alfa-charts.html' };
  let release, calls = 0;
  const catalogue = new Promise(resolve => { release = resolve; });
  w.loadCatalog = () => catalogue;
  w.refreshQuotes = () => { calls++; };
  w.render = () => {};
  const pending = w.start();
  await new Promise(resolve => setImmediate(resolve));
  try { assert.ok(calls > 0, 'known symbols must not wait for exchangeInfo'); }
  finally {
    release(); await pending;
    if (previousLocation === undefined) delete globalThis.location; else globalThis.location = previousLocation;
  }
});

test('BTC and FXCM gold get dedicated first batches, without losing other pairs', async () => {
  const refs = [...Array.from({ length: 45 }, (_, i) => `COIN${i}USDT`), 'BTCUSDT', 'FX:XAUUSD'];
  const w = watchlistFixture(refs), saved = globalThis.fetch, calls = [];
  w.getSelected = () => 'BTCUSDT';
  globalThis.fetch = async (url, init) => {
    if (String(url).startsWith('/api/')) {
      const body = JSON.parse(init.body);
      calls.push(body.refs);
      return { ok: true, json: async () => ({ ok: true, quotes: Object.fromEntries(body.refs.map(ref => [ref, { price: 3600, at: Date.now() }])) }) };
    }
    const symbols = JSON.parse(new URL(url).searchParams.get('symbols'));
    calls.push(symbols);
    return { ok: true, json: async () => symbols.map(symbol => ({ symbol, lastPrice: '100', closeTime: Date.now() })) };
  };
  try {
    await w.refreshQuotes();
    assert.ok(calls.slice(0, 2).some(batch => batch.length === 1 && batch[0] === 'BTCUSDT'));
    assert.ok(calls.slice(0, 2).some(batch => batch.length === 1 && batch[0] === 'FX:XAUUSD'));
    assert.equal(w.quotes.size, refs.length);
    assert.deepEqual(refs, w.allSymbols(), 'priority must not reorder/delete the saved list');
  } finally { globalThis.fetch = saved; }
});
