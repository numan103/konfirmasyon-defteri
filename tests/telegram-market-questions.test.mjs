import test from 'node:test';
import assert from 'node:assert/strict';
import { requestedMetrics, formatRequestedMarketData } from '../lib/telegram-market-questions.mjs';
import { renderWorkerBiasChart } from '../lib/telegram-bias-worker-image.mjs';
import { buildBiasChartModel } from '../lib/telegram-bias-chart.mjs';
import fs from 'node:fs';
import zlib from 'node:zlib';

const now = Date.parse('2026-12-05T12:15:00Z');
const snapshot = { fetchedAt: new Date(now).toISOString(), coinalyze: {
  at: Math.floor(now / 3600000) * 3600,
  oi: { total: 3000000000, count: 2 }, oiPrev: { total: 2500000000, count: 2 },
  cvd: { coin: -1234, usd: -100000000, bars: 48 }, lsr: { ratio: 1.25, longPct: 55.6, shortPct: 44.4, markets: 2 }
} };
test('natural OI/CVD questions identify requested live metrics without hijacking definitions', () => {
  assert.deepEqual(requestedMetrics('BTC open interest ve CVD kaç?'), ['oi', 'cvd']);
  assert.deepEqual(requestedMetrics('açık pozisyon, long/short oranı, fonlama ve likidasyon'), ['oi', 'lsr', 'funding', 'liquidations']);
  assert.deepEqual(requestedMetrics('CVD ne demek, nasıl hesaplanır?'), []);
});
test('data answers contain real source values, scope and data time instead of model guesses', () => {
  const text = formatRequestedMarketData('BTC OI ve CVD kaç?', snapshot, now);
  assert.match(text, /3[,.]00.*milyar/i);
  assert.match(text, /20[,.]0.*%/);
  assert.match(text, /-1[.,]234/);
  assert.match(text, /Coinalyze|BTC|TSİ/);
  assert.match(text, /saatlik|24 saat/);
});
test('missing, stale and wrong-symbol data never turn into zero or mislabelled ETH values', () => {
  assert.match(formatRequestedMarketData('OI kaç?', { coinalyzeError: 'coinalyze_key_missing' }, now), /API anahtarı/);
  const stale = structuredClone(snapshot); stale.coinalyze.at -= 86400;
  assert.doesNotMatch(formatRequestedMarketData('BTC OI kaç?', stale, now), /3[,.]00/);
  assert.match(formatRequestedMarketData('ETH CVD kaç?', snapshot, now), /ETH.*kaynak|BTC.*ETH/s);
  assert.doesNotMatch(formatRequestedMarketData('ETH CVD kaç?', snapshot, now), /1[.,]234/);
  const missing = structuredClone(snapshot); missing.coinalyze.oi = { total: 0, count: 0 };
  assert.match(formatRequestedMarketData('BTC OI kaç?', missing, now), /veri yok|alınamadı/);
  assert.match(formatRequestedMarketData('funding kaç?', snapshot, now), /bağlı.*kaynak|kaynak.*bağlı/);
});
test('Worker bias PNG is deterministic, decodable and paints both conditional scenarios', () => {
  const history = JSON.parse(fs.readFileSync(new URL('./fixtures/alpha-v16/btc-2025-01.json', import.meta.url)));
  const model = buildBiasChartModel({ detail: history.detail, asOf: history.end });
  const before = structuredClone(model), image = renderWorkerBiasChart(model);
  assert.equal(image.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
  assert.deepEqual(image, renderWorkerBiasChart(model));
  let idat = [];
  for (let offset = 8; offset < image.length;) {
    const len = image.readUInt32BE(offset), type = image.toString('ascii', offset + 4, offset + 8);
    if (type === 'IDAT') idat.push(image.subarray(offset + 8, offset + 8 + len));
    offset += len + 12;
  }
  const pixels = zlib.inflateSync(Buffer.concat(idat));
  assert.equal(pixels.length, 1125 * (1 + 900 * 3));
  const countColor = rgb => {
    let count = 0;
    for (let y = 0; y < 1125; y++) for (let x = 0; x < 900; x++) {
      const i = y * 2701 + 1 + x * 3;
      if (pixels[i] === rgb[0] && pixels[i + 1] === rgb[1] && pixels[i + 2] === rgb[2]) count++;
    }
    return count;
  };
  assert.ok(countColor([239, 83, 80]) > 100);
  assert.ok(countColor([38, 166, 154]) > 100);
  assert.ok(countColor([232, 238, 247]) > 500, 'bitmap labels must be painted without system fonts');
  assert.deepEqual(model, before);
});
