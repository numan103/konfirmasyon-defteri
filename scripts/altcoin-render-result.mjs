// Render a verified 1600x1000 after chart for an already-sent altcoin 0.382 idea.
// Usage: node scripts/altcoin-render-result.mjs --receipt .qa-reports/altcoin-reservations/<file>.json
// Never sends anything to Telegram. Writes result-after-<messageId>.png/.svg + caption-result-<messageId>.txt in .qa-reports.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { altcOutcome } from '../lib/altcoin-outcome.mjs';
import { buildAltcoinResultModel, renderAltcoinResultSvg } from '../lib/altcoin-result-chart.mjs';
import { initializeBiasRenderer, renderBiasSvgPng } from '../lib/telegram-bias-wasm.mjs';

const root = path.resolve(import.meta.dirname, '..'), reports = path.join(root, '.qa-reports');
const args = process.argv.slice(2);
const getArg = name => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : null; };
const receiptArg = getArg('--receipt');
if (!receiptArg) throw new Error('required: --receipt .qa-reports/altcoin-reservations/<file>.json');
const receiptPath = path.resolve(root, receiptArg);
if (!receiptPath.startsWith(path.join(reports, 'altcoin-reservations') + path.sep) || !fs.existsSync(receiptPath))
  throw new Error('receipt must be an existing file inside .qa-reports/altcoin-reservations');

const receipt = JSON.parse(fs.readFileSync(receiptPath, 'utf8'));
const { symbol, dir, entry, stop, tp, signalAt, messageId } = receipt;
if (receipt.state !== 'sent' || !Number.isSafeInteger(messageId) || !['long', 'short'].includes(dir) ||
    ![entry, stop, tp, signalAt].every(Number.isFinite))
  throw new Error('receipt is not a valid sent idea');

const require = createRequire(import.meta.url);
await initializeBiasRenderer(fs.readFileSync(require.resolve('@resvg/resvg-wasm/index_bg.wasm')));

const market = 'https://www.okx.com/api/v5/market/';
const inst = `instId=${symbol.slice(0, -4)}-USDT-SWAP&bar=15m&limit=300`;
const load = async url => {
  const r = await fetch(url, { signal: AbortSignal.timeout(10000) });
  const b = await r.json();
  if (!r.ok || b.code !== '0' || !b.data?.length) throw new Error('OKX history unavailable');
  return b.data;
};
const map = new Map();
const add = rows => rows.filter(r => r[8] === '1').forEach(r => map.set(Number(r[0]), {
  at: Number(r[0]), o: Number(r[1]), h: Number(r[2]), l: Number(r[3]), c: Number(r[4]), closed: true,
}));
let rows = await load(`${market}candles?${inst}`);
add(rows);
let oldest = Number(rows.at(-1)[0]);
const wantedFrom = signalAt - 140 * 900000; // context candles before the entry for the 136-slot window
for (let page = 0; oldest > wantedFrom && page < 20; page++) {
  rows = await load(`${market}history-candles?${inst}&after=${oldest}`);
  const next = Number(rows.at(-1)[0]);
  if (next >= oldest) throw new Error('OKX history did not advance');
  add(rows); oldest = next;
  await new Promise(r => setTimeout(r, 100));
}
const allBars = [...map.values()].sort((a, b) => a.at - b.at);
const sinceBars = allBars.filter(b => b.at >= signalAt);
if (!sinceBars.length || sinceBars[0].at !== signalAt || sinceBars.some((b, i) => i && b.at - sinceBars[i - 1].at !== 900000))
  throw new Error('incomplete 15M history since publication');

let outcome = altcOutcome({ dir, entry, stop, tp, signalAt }, sinceBars);
if (outcome.state === 'ambiguous') {
  const one = await load(`${market}history-candles?instId=${symbol.slice(0, -4)}-USDT-SWAP&bar=1m&limit=100&after=${outcome.at + 900000}`);
  const minutes = one.filter(r => r[8] === '1' && Number(r[0]) >= outcome.at && Number(r[0]) < outcome.at + 900000)
    .map(r => ({ at: Number(r[0]), h: Number(r[2]), l: Number(r[3]), closed: true })).sort((a, b) => a.at - b.at);
  if (minutes.length !== 15 || minutes.some((b, i) => b.at !== outcome.at + i * 60000))
    throw new Error('same-bar sequence unresolved: missing 1M candles');
  if (outcome.reason === 'same_entry_bar') outcome = altcOutcome({ dir, entry, stop, tp, signalAt: outcome.at }, minutes);
  else {
    const first = minutes.find(b => dir === 'long' ? b.h >= tp || b.l <= stop : b.l <= tp || b.h >= stop);
    if (!first) throw new Error('1M result level not found');
    const both = dir === 'long' ? first.h >= tp && first.l <= stop : first.l <= tp && first.h >= stop;
    outcome = both ? { state: 'ambiguous' } : {
      state: (dir === 'long' ? first.h >= tp : first.l <= tp) ? 'tp' : 'stop',
      entryAt: outcome.entryAt, at: first.at,
    };
  }
}
if (!['tp', 'stop'].includes(outcome.state)) throw new Error(`no confirmed outcome: ${outcome.state}`);

const model = buildAltcoinResultModel({ receipt, outcome, bars: allBars });
const svg = renderAltcoinResultSvg(model);
const png = renderBiasSvgPng(svg);
if (png.length < 30000 || png.length > 740000) throw new Error(`PNG size out of sender range: ${png.length}`);

const outcomeWord = outcome.state === 'tp' ? 'TP oldu' : 'STOP oldu';
const caption = `${symbol} | ${outcomeWord} · ${model.rrText}R · ${model.clock} TSİ\n\nÖnceki paylaşım: t.me/alfatraderspublic/4/${messageId}\n\nTakip senaryosu sonucu · yatırım tavsiyesi değildir.`;
const pngRel = `.qa-reports/result-after-${messageId}.png`;
const svgRel = `.qa-reports/result-after-${messageId}.svg`;
const captionRel = `.qa-reports/caption-result-${messageId}.txt`;
fs.writeFileSync(path.join(root, pngRel), png);
fs.writeFileSync(path.join(root, svgRel), svg, 'utf8');
fs.writeFileSync(path.join(root, captionRel), caption, 'utf8');

const lastClose = allBars.at(-1).at + 900000;
if (Date.now() - lastClose > 60 * 60000) throw new Error('latest closed 15M candle is stale');

console.log(JSON.stringify({
  ok: true, messageId, symbol, result: outcome.state, rr: model.rrText,
  entryAt: outcome.entryAt, hitAt: outcome.at, chartAt: lastClose,
  minGap: +model.minGap.toFixed(1), bars: model.data.length, pngBytes: png.length,
  png: pngRel, svg: svgRel, caption: captionRel, hasBrush: /data-brush|marker-end|<circle|<path[^>]*[CQ]/.test(svg),
}));
