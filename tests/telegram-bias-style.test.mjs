import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { buildBiasChartModel, compactBiasReply, biasChartContext, biasScenarioGeometry, biasChartViewport } from '../lib/telegram-bias-chart.mjs';
import { biasBrushSvg } from '../lib/telegram-bias-brush-svg.mjs';
import { initializeBiasRenderer, biasRendererReady } from '../lib/telegram-bias-wasm.mjs';
import { renderWorkerBiasChart } from '../lib/telegram-bias-worker-image.mjs';

const history = JSON.parse(fs.readFileSync(new URL('./fixtures/alpha-v16/btc-2025-01.json', import.meta.url)));
const model = buildBiasChartModel({ detail: history.detail, asOf: history.end, view: 'compact' });
test('approved M2 renders its actual coordinates and hides speculative brushes', () => {
  const swing = model.bars.at(-8), breakout = model.bars.at(-4);
  const entry = model.anchorPrice;
  const plan = { levels: { entry, stop: entry - 100, tp: entry + 250 }, evidence: { swing },
    msb: { t: breakout.t, level: swing.h } };
  const svg = biasBrushSvg({ ...model, strategy: { approved: true, plan } });
  assert.match(svg, /Teyitli kırılım/);
  assert.match(svg, /data-m2-brush="entry"[^>]+ C/);
  assert.match(svg, /0\.382.*Limit bekliyor/);
  assert.match(svg, /0\.805 stop/);
  assert.doesNotMatch(svg,/KAPANIŞ|data-price-tag="CANLI"/);
  const live = biasBrushSvg({ ...model, liveQuote:{price:entry}, strategy:{approved:true,plan} });
  const tags = [...live.matchAll(/data-price-tag="([^"]+)" x="[\d.]+" y="([\d.]+)"/g)];
  assert.deepEqual(tags.map(m => m[1]), ['TP','CANLI','ENTRY','STOP']);
  assert.ok(tags.slice(1).every((m,i) => Number(m[2])-Number(tags[i][2]) >= 28), 'equal entry and last price must remain readable');
  assert.match(live,/data-price-tag="CANLI"/);
  assert.doesNotMatch(live,/data-price-tag="KAPANIŞ"/);
  assert.doesNotMatch(svg, /data-scenario=/);
});
test('bias explanation is short natural Turkish, not an internal strategy report', () => {
  const text = compactBiasReply(model);
  assert.ok(text.length < 420, 'plain bias caption must stay short');
  assert.ok(text.split(/\n/).filter(Boolean).length <= 5);
  assert.doesNotMatch(text, /NEEDS_REVIEW|anchor|MSB adayı|gözlenen aralığı|HTF zone|kapanmış mumlardaki/i);
  assert.match(text, /15M/);
  assert.match(text, /teyi[dt]|sinyal/);
});
test('potential long and short brush paths remain visible even without approved 0.382 or historical marks', () => {
  const potential = { ...model, brushMarks: [], strategy: { ...model.strategy, approved: false } };
  const svg = biasBrushSvg(potential);
  for (const direction of ['long', 'short']) {
    assert.match(svg, new RegExp(`data-scenario="${direction}"[^>]+ C`));
    assert.match(svg, new RegExp(`data-potential-circle="${direction}"`));
  }
  const text = compactBiasReply(potential);
  assert.match(text, /Long:.*korunursa/);
  assert.match(text, /Short:.*satılırsa/);
  assert.match(text, /Potansiyel.*teyi[dt]/);
  assert.doesNotMatch(biasChartContext(potential), /Geleceğe fiyat yolu.*çizilmedi/);
  assert.equal(potential.executionAuthorized, false);
  for (const short of [true, false]) {
    const geometry = biasScenarioGeometry(potential, short);
    const { top, bottom } = biasChartViewport(potential);
    const reference = short ? potential.lower : potential.upper;
    assert.equal(geometry.cy, 135 + (top-reference)/(top-bottom)*620);
    assert.ok(geometry.knots.every(([x,y]) => x >= 920 && x <= 1430 && y >= 135 && y <= 755));
    assert.equal(geometry.illustrationOnly, true);
  }
});
test('old continuous Bezier brush and hand-circle language is kept with conditional paths, not numeric targets', () => {
  const svg = biasBrushSvg(model);
  assert.match(svg, /width="1600" height="1000"/);
  assert.match(svg, /font-family="Inter"/);
  assert.match(svg, /data-brush="level"[^>]+ C/);
  assert.match(svg, /data-brush="circle"[^>]+ C/);
  assert.match(svg, /stroke-linecap="round"/);
  assert.doesNotMatch(svg, /NEEDS_REVIEW|MSB ADAYI|TP\s*\$/);
  assert.ok(svg.includes('Potansiyel yollar'));
});
test('fresh extremes keep both potential paths without claiming missing-side pivots or approving trades', () => {
  for (const side of ['low', 'high']) {
    const price = side === 'low' ? Math.min(...model.bars.map(b => b.l))*.99 :
      Math.max(...model.bars.map(b => b.h))*1.01;
    const extreme = buildBiasChartModel({ detail: history.detail, asOf: history.end, view:'compact',
      quote:{ price, at:history.end, source:history.detail['15m'].source } });
    assert.equal(extreme.executionAuthorized, false);
    assert.equal(extreme.scenarios[side === 'low' ? 'short' : 'long'].continuationReference, null);
    assert.match(biasBrushSvg(extreme), /data-scenario="long"/);
    assert.match(biasBrushSvg(extreme), /data-scenario="short"/);
    assert.doesNotMatch(biasBrushSvg(extreme), /NaN|Infinity/);
    assert.match(compactBiasReply(extreme), side === 'low' ? /geri alınamaz/ : /tutunma korunursa/);
  }
});
test('Worker WASM paints a high-quality 1600x1000 PNG with the embedded original font', async () => {
  const wasm = fs.readFileSync(new URL(import.meta.resolve('@resvg/resvg-wasm/index_bg.wasm')));
  await initializeBiasRenderer(await WebAssembly.compile(wasm));
  assert.equal(biasRendererReady(), true);
  const image = renderWorkerBiasChart(model);
  assert.equal(image.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
  assert.equal(image.readUInt32BE(16), 1600);
  assert.equal(image.readUInt32BE(20), 1000);
  assert.ok(image.length > 20000, 'the chart must not be an empty PNG');
  assert.ok(image.equals(renderWorkerBiasChart({ ...model, upperBreak:1e9, lowerBreak:1,
    scenarios:{long:{target:1e9},short:{target:1}} })), 'WASM must also ignore invented numeric targets');
});
