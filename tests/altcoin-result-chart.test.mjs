import test from 'node:test';
import assert from 'node:assert/strict';
import {
  altcoinPriceDigits, layoutResultTags, buildAltcoinResultModel, renderAltcoinResultSvg,
} from '../lib/altcoin-result-chart.mjs';

function sampleBars(signalAt, n = 160) {
  const out = [];
  let price = 100;
  for (let i = 0; i < n; i++) {
    const o = price, c = price + Math.sin(i / 3) * 0.6 + (i > 80 ? -0.25 : 0.05);
    out.push({ at: signalAt + i * 900000, o, h: Math.max(o, c) + 0.3, l: Math.min(o, c) - 0.3, c, closed: true });
    price = c;
  }
  return out;
}

test('price precision adapts to magnitude so small-cap TP labels stay distinct', () => {
  assert.equal(altcoinPriceDigits(97.57), 2);
  assert.equal(altcoinPriceDigits(7.694), 4);
  assert.equal(altcoinPriceDigits(0.576), 5);
  assert.equal(altcoinPriceDigits(0.0068), 6);
});

test('right-side ENTRY/STOP/TP tags never overlap and stay in price order', () => {
  const y = v => 500 - v * 100;
  const tags = layoutResultTags({ tp: 100.01, entry: 100, stop: 99.99 }, y, 46);
  for (let i = 1; i < tags.length; i++) assert.ok(tags[i].cy - tags[i - 1].cy >= 46);
  assert.ok(tags.every(t => t.cy >= 24 && t.cy <= 920));
  for (let i = 1; i < tags.length; i++) assert.ok(tags[i].price < tags[i - 1].price);
  const shortTags = layoutResultTags({ tp: 93.10, entry: 97.58, stop: 99.37 }, v => 914 - (v - 92) * 80, 46);
  assert.deepEqual(shortTags.map(t => t.label), ['STOP', 'ENTRY', 'TP']);
  assert.ok(shortTags.every(t => Math.abs(t.cy - t.y) < 1), 'well-separated levels stay exact');
  const edge = layoutResultTags({ tp: 110, entry: 100, stop: 90 }, v => 500 - v * 20, 46, 24, 920);
  assert.ok(edge.every(t => t.cy >= 24 && t.cy <= 920));
  for (let i = 1; i < edge.length; i++) assert.ok(edge[i].cy - edge[i - 1].cy >= 46);
});

function outcomeFixture(kind, dir) {
  const signalAt = Date.parse('2026-12-30T12:00:00Z');
  const bars = sampleBars(signalAt, 160);
  const entry = 100, stop = dir === 'long' ? 98 : 102, tp = dir === 'long' ? 105 : 95;
  const entryIdx = 100, hitIdx = 120;
  const isTp = kind === 'tp';
  bars[entryIdx] = dir === 'long'
    ? { at: signalAt + entryIdx * 900000, o: entry, h: entry + 0.5, l: entry - 0.4, c: entry + 0.1, closed: true }
    : { at: signalAt + entryIdx * 900000, o: entry, h: entry + 0.4, l: entry - 0.5, c: entry - 0.1, closed: true };
  for (let i = entryIdx + 1; i < hitIdx; i++) {
    const prog = (i - entryIdx) / (hitIdx - entryIdx);
    const mid = entry + ((isTp ? tp : stop) - entry) * prog * 0.8;
    const loB = dir === 'long' ? Math.min(stop + 0.4, mid - 0.2) : Math.max(tp + 0.2, mid - 0.2);
    const hiB = dir === 'long' ? Math.min(tp - 0.2, mid + 0.2) : Math.max(stop - 0.4, mid + 0.2);
    bars[i] = { at: signalAt + i * 900000, o: mid, h: hiB, l: loB, c: mid, closed: true };
  }
  const hitPrice = isTp ? tp : stop;
  bars[hitIdx] = {
    at: signalAt + hitIdx * 900000, o: bars[hitIdx - 1].c,
    h: dir === 'long' ? Math.max(hitPrice, entry + 0.2) : (isTp ? entry + 0.3 : stop),
    l: dir === 'long' ? (isTp ? entry - 0.2 : stop) : Math.min(hitPrice, entry - 0.2),
    c: hitPrice, closed: true,
  };
  const receipt = { symbol: 'TESTUSDT', dir, entry, stop, tp, signalAt, messageId: 1234 };
  const outcome = { state: kind, entryAt: bars[entryIdx].at, at: bars[hitIdx].at };
  return { receipt, outcome, bars, hitPrice };
}

for (const [kind, dir] of [['tp', 'long'], ['tp', 'short'], ['stop', 'long'], ['stop', 'short']]) {
  test(`after chart: ${dir} ${kind} has zero brush/curves/arrowheads/dashed path, flat outcome band and clean tags`, () => {
    const { receipt, outcome, bars } = outcomeFixture(kind, dir);
    const model = buildAltcoinResultModel({ receipt, outcome, bars });
    const svg = renderAltcoinResultSvg(model);
    assert.ok(!/data-brush|stroke="#fff"|stroke="#ffffff"|stroke="#eee"|marker-end|<circle|stroke-dasharray|data-path-line/.test(svg), 'no brush, arrowhead, white stroke, circles or dashed path');
    assert.ok(!/<path[^>]*[CQ]/.test(svg.replace(/<path d="M[^"]+ [\d.]+ V[\d.]+"/g, '').replace(/<path d="M[\d.]+ [\d.]+ H1380"/g, '')), 'no curve paths');
    const expectedBand = kind === 'tp' ? '#4C4C4C' : '#5A242B';
    assert.ok(svg.includes(`data-path-band="1"`) && svg.includes(`fill="${expectedBand}"`), 'flat outcome band uses reference tone');
    assert.ok(svg.includes('fill="#3C171A"') && svg.includes('fill="#313131"'), 'maroon stop and neutral gray TP bases');
    const tags = [...svg.matchAll(/data-price-tag="(TP|ENTRY|STOP)" x="1382" y="([\d.]+)"/g)].map(t => ({ label: t[1], y: +t[2] })).sort((a, b) => a.y - b.y);
    assert.equal(tags.length, 3);
    assert.deepEqual(tags.map(t => t.label), model.tags.slice().sort((a, b) => a.y - b.y).map(t => t.label));
    for (let i = 1; i < tags.length; i++) assert.ok(tags[i].y - tags[i - 1].y >= 40);
    assert.ok(model.minGap >= 30, `axis labels well separated (${model.minGap})`);
    assert.ok(svg.includes(model.rrText + 'R'));
  });
}

test('venue defaults to OKX and honours receipt venue (Bybit for BTC)', () => {
  const { receipt, outcome, bars } = outcomeFixture('tp', 'long');
  const okx = buildAltcoinResultModel({ receipt, outcome, bars });
  assert.equal(okx.venue, 'OKX');
  assert.ok(renderAltcoinResultSvg(okx).includes('Perpetual · 15M · OKX'));
  const bybit = buildAltcoinResultModel({ receipt: { ...receipt, venue: 'Bybit' }, outcome, bars });
  assert.equal(bybit.venue, 'Bybit');
  assert.ok(renderAltcoinResultSvg(bybit).includes('Perpetual · 15M · Bybit'));
});

test('same-bar outcome renders a band and never crashes (no dashed path)', () => {
  const { receipt, outcome, bars } = outcomeFixture('tp', 'long');
  outcome.entryAt = outcome.at;
  const model = buildAltcoinResultModel({ receipt, outcome, bars });
  const svg = renderAltcoinResultSvg(model);
  assert.ok(svg.includes('data-path-band="1"'));
  assert.ok(!svg.includes('data-path-line="1"'));
});
