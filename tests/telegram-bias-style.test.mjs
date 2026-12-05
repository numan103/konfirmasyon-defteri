import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { buildBiasChartModel, compactBiasReply } from '../lib/telegram-bias-chart.mjs';
import { biasBrushSvg } from '../lib/telegram-bias-brush-svg.mjs';
import { initializeBiasRenderer, biasRendererReady } from '../lib/telegram-bias-wasm.mjs';
import { renderWorkerBiasChart } from '../lib/telegram-bias-worker-image.mjs';

const history = JSON.parse(fs.readFileSync(new URL('./fixtures/alpha-v16/btc-2025-01.json', import.meta.url)));
const model = buildBiasChartModel({ detail: history.detail, asOf: history.end, view: 'compact' });
test('bias explanation is short natural Turkish, not an internal strategy report', () => {
  const text = compactBiasReply(model);
  assert.ok(text.length < 420, 'plain bias caption must stay short');
  assert.ok(text.split(/\n/).filter(Boolean).length <= 4);
  assert.doesNotMatch(text, /NEEDS_REVIEW|anchor|MSB adayı|gözlenen aralığı|HTF zone|kapanmış mumlardaki/i);
  assert.match(text, /15M/);
  assert.match(text, /teyi[dt]|sinyal/);
});
test('old continuous Bezier brush and hand-circle language is kept without future target paths', () => {
  const svg = biasBrushSvg(model);
  assert.match(svg, /width="1600" height="1000"/);
  assert.match(svg, /font-family="Inter"/);
  assert.match(svg, /data-brush="level"[^>]+ C/);
  assert.match(svg, /data-brush="circle"[^>]+ C/);
  assert.match(svg, /stroke-linecap="round"/);
  assert.doesNotMatch(svg, /data-scenario|GELECEK|HEDEF|NEEDS_REVIEW|MSB ADAYI/);
  assert.ok(svg.includes('Fırçalar gözlemi gösterir'));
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
});
