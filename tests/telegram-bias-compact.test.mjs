import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { buildBiasChartModel, biasChartViewport, compactBiasReply, biasTimeframe } from '../lib/telegram-bias-chart.mjs';
import { renderWorkerBiasChart } from '../lib/telegram-bias-worker-image.mjs';
import { closedBars } from '../lib/alpha-strategy-v16.mjs';

const history = JSON.parse(fs.readFileSync(new URL('./fixtures/alpha-v16/btc-2025-01.json', import.meta.url)));
test('bias defaults to the taught 15M strategy and caption cannot invent an unrelated profit target', () => {
  assert.equal(biasTimeframe('BTC bias'), '15m');
  assert.equal(biasTimeframe('BTC 15m bias'), '15m');
  assert.equal(biasTimeframe('BTC 4h bias'), '4h');
  const model = buildBiasChartModel({ detail: history.detail, asOf: history.end, timeframe: '1h', view: 'compact' });
  const text = compactBiasReply(model);
  assert.match(text, /1H/);
  assert.ok(text.includes(Number(model.bars.at(-1).h).toLocaleString('tr-TR', { maximumFractionDigits: 0 })));
  assert.ok(text.includes(Number(model.bars.at(-1).l).toLocaleString('tr-TR', { maximumFractionDigits: 0 })));
  assert.match(text, /destek\/direnç veya HTF zone teyidi değildir/);
  assert.doesNotMatch(text, /hedefleyebilirim|kar al|kâr al|Çember|çember/);
});
test('brush marks reference observed closed 15M candles, not speculative future paths', () => {
  const model = buildBiasChartModel({ detail: history.detail, asOf: history.end, timeframe: '15m', view: 'compact' });
  assert.equal(model.strategy.name, 'M2 BTC 15M 0.382');
  assert.equal(model.strategy.status, 'NEEDS_REVIEW');
  assert.equal(model.strategy.approved, false);
  assert.ok(model.brushMarks.length > 0, 'fixture contains observable local MSB candidates');
  for (const mark of model.brushMarks) {
    assert.ok(model.bars.some(bar => bar.t === mark.endTime));
    assert.ok(mark.startTime < mark.endTime && mark.endTime <= history.end);
    assert.equal(mark.candidateOnly, true);
    assert.ok(mark.bodyRatio >= .6);
  }
});
test('compact bias chart uses requested OHLC timeframe and matching local reference pivots', () => {
  for (const timeframe of ['15m', '1h', '4h']) {
    const model = buildBiasChartModel({ detail: history.detail, asOf: history.end, timeframe, view: 'compact' });
    assert.equal(model.timeframe, timeframe);
    assert.equal(model.lastClosedAt, closedBars(history.detail[timeframe].candles, timeframe, history.end).at(-1).closeTime);
    assert.ok(model.bars.length <= 64);
    assert.equal(model.upperTf, timeframe.toUpperCase());
    assert.equal(model.lowerTf, timeframe.toUpperCase());
  }
});
test('compact viewport cannot turn illustrative extremes into far-away target space', () => {
  const model = buildBiasChartModel({ detail: history.detail, asOf: history.end, view: 'compact' });
  const lo = Math.min(...model.bars.map(b => b.l), model.lower, model.anchorPrice);
  const hi = Math.max(...model.bars.map(b => b.h), model.upper, model.anchorPrice);
  const v = biasChartViewport(model);
  assert.ok(v.top - v.bottom <= (hi - lo) * 1.3, 'chart must fit observed data, not speculative future arrows');
  assert.deepEqual(v, biasChartViewport({ ...model, above: 1e9, below: 1, upperBreak: 1e9, lowerBreak: 1 }));
});
test('Worker image ignores hypothetical future target/path inputs entirely', () => {
  const model = buildBiasChartModel({ detail: history.detail, asOf: history.end, view: 'compact' });
  assert.ok(renderWorkerBiasChart(model).equals(renderWorkerBiasChart({
    ...model, upperBreak: 1e9, lowerBreak: 1,
    scenarios: { long: { target: 1e9 }, short: { target: 1 } },
  })), 'hypothetical targets must not change the rendered chart');
});
