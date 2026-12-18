// Statically bundled Cloudflare renderer: no native modules, filesystem or fonts.
import { createWorkerCanvas } from './coinalyze-worker-image.mjs';
import { biasChartViewport, biasScenarioGeometry } from './telegram-bias-chart.mjs';
import { biasBrushSvg } from './telegram-bias-brush-svg.mjs';
import { renderBiasSvgPng } from './telegram-bias-wasm.mjs';

export function renderWorkerBiasChart(model) {
  if (!Array.isArray(model?.bars) || model.bars.length < 2) throw new Error('chart_candles_missing');
  const qualityImage = renderBiasSvgPng(biasBrushSvg(model));
  if (qualityImage) return qualityImage;
  if (model.strategy?.plan || model.strategy?.candidate) throw new Error('m2_chart_renderer_unavailable');
  const c = createWorkerCanvas(), sx = c.width / 1600, sy = c.height / 1000;
  const { bottom, top, ticks } = biasChartViewport(model);
  const X = x => x * sx, Y = y => y * sy;
  const y = price => 135 + (top - price) / (top - bottom) * 620;
  const x = i => 65 + 855 * i / (model.bars.length - 1);
  const line = (x1, y1, x2, y2, color, width = 1) => c.line(X(x1), Y(y1), X(x2), Y(y2), color, width);
  const fmt = price => Number(price).toLocaleString('tr-TR', { maximumFractionDigits: price < 100 ? 3 : 0 });
  c.rect(0, 0, c.width, c.height, '#101012');
  c.rect(0, 0, c.width, 4, '#2962ff');
  const timeframe = (model.timeframe || '15m').toUpperCase();
  c.text('ALFA / ' + (model.symbol === 'XAUUSD' ? 'XAUT - ALTIN PROXY' : model.symbol + 'USDT') + ' / ' + timeframe, 32, 32, 3);
  const when = new Date(model.lastClosedAt).toLocaleString('tr-TR', {
    timeZone: 'Europe/Istanbul', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit'
  });
  c.text(String(model.source).slice(0, 32) + ' / ' + when + ' TSI', 32, 76, 2, '#8b9aad');
  c.text('HTF 1H: ' + (model.htf?.h1 || 'VERI YOK') + ' / 4H: ' + (model.htf?.h4 || 'VERI YOK'), 32, 112, 2, '#8b9aad');
  c.text('EMA50 / ' + timeframe, 32, 138, 1, '#c98b31');
  const anchor = model.anchorPrice ?? model.price;
  for (const price of ticks) {
    line(65, y(price), 1430, y(price), '#293038');
    if (Math.abs(Y(y(price)) - Y(y(anchor))) > 20)
      c.text(fmt(price), X(1445), Y(y(price)) - 7, 2, '#d4d4d8');
  }
  const maxVolume = Math.max(1, ...model.bars.map(bar => bar.v || 0));
  model.bars.forEach((bar, i) => {
    const xx = x(i), color = bar.c >= bar.o ? '#26a69a' : '#ef5350';
    const width = Math.max(1, Math.min(8, X(1300 / model.bars.length) * .65));
    line(xx, y(bar.h), xx, y(bar.l), color);
    c.rect(X(xx) - width / 2, Y(y(Math.max(bar.o, bar.c))), width,
      Math.max(1.5, Math.abs(Y(y(bar.o) - y(bar.c)))), color);
    const volume = (bar.v || 0) / maxVolume * 75;
    c.rect(X(xx) - width / 2, Y(895 - volume), width, Y(volume), color);
  });
  for (let i = 1; i < model.ema.length; i++) {
    line(x(i - 1), y(model.ema[i - 1].price), x(i), y(model.ema[i].price), '#c98b31');
  }
  const last = model.bars.at(-1);
  for (const reference of [last.l, last.h]) line(x(model.bars.length - 8), y(reference), 1430, y(reference), '#7b8fa1');
  // Brush-style annotations follow observed candles only. They are local MSB
  // candidates, not generated price forecasts or approved strategy anchors.
  for (const mark of model.brushMarks || []) {
    const from = model.bars.findIndex(bar => bar.t === mark.startTime);
    const to = model.bars.findIndex(bar => bar.t === mark.endTime);
    if (from < 0 || to <= from || !mark.candidateOnly || !(mark.bodyRatio >= .6)) continue;
    const color = mark.direction === 'long' ? '#26a69a' : '#ef5350';
    const startX = x(from), endX = x(to), levelY = y(mark.level);
    for (let step = 1; step <= 24; step++) {
      const a = (step - 1) / 24, b = step / 24;
      line(startX + (endX - startX) * a, levelY + Math.sin(a * Math.PI * 2) * 2,
        startX + (endX - startX) * b, levelY + Math.sin(b * Math.PI * 2) * 2, color, 2);
    }
    const cy = y(mark.endPrice);
    for (let step = 1; step <= 32; step++) {
      const a = (step - 1) / 32 * Math.PI * 2, b = step / 32 * Math.PI * 2;
      line(endX + Math.cos(a) * 18, cy + Math.sin(a) * 13,
        endX + Math.cos(b) * 18, cy + Math.sin(b) * 13, color, 2);
    }
  }
  // Same conditional geometry as the SVG if WASM is unavailable.
  for (const short of [true, false]) {
    const { knots, cx, cy } = biasScenarioGeometry(model, short);
    const color = short ? '#ef5350' : '#26a69a';
    for (let i = 0; i < knots.length - 1; i++) {
      const a = knots[Math.max(0, i-1)], b = knots[i], d = knots[i+1], e = knots[Math.min(knots.length-1,i+2)];
      const point = t => b.map((value, axis) => {
        const p = value+(d[axis]-a[axis])/6, q = d[axis]-(e[axis]-value)/6;
        return (1-t)**3*value+3*(1-t)**2*t*p+3*(1-t)*t*t*q+t**3*d[axis];
      });
      let previous = b;
      for (let step = 1; step <= 24; step++) {
        const next = point(step/24);
        line(...previous, ...next, color, 2);
        previous = next;
      }
    }
    for (let step = 1; step <= 32; step++) {
      const a = (step-1)/32*Math.PI*2, b = step/32*Math.PI*2;
      line(cx+Math.cos(a)*22,cy+Math.sin(a)*25,cx+Math.cos(b)*22,cy+Math.sin(b)*25,color,2);
    }
    c.text(short ? 'SHORT / KOSULLU' : 'LONG / KOSULLU', X(cx+30), Y(cy-20), 1, color);
  }
  line(65, y(anchor), 1430, y(anchor), '#55bde8');
  c.text(fmt(anchor), X(1445), Y(y(anchor)) - 7, 2, '#55bde8');
  for (const i of [0, Math.floor(model.bars.length / 2), model.bars.length - 1]) {
    const label = new Date(model.bars[i].t).toLocaleString('tr-TR', {
      timeZone: 'Europe/Istanbul', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit'
    });
    c.text(label, Math.max(32, X(x(i)) - 28), Y(910), 1, '#8b9aad');
  }
  c.text('SON ' + timeframe + ' MUM: ' + fmt(last.l) + ' - ' + fmt(last.h), 32, Y(925), 2);
  c.text('LONG / SHORT POTANSIYEL YOLLAR', 32, Y(950), 2, '#8b9aad');
  c.text('KOSULLU CIZIM / KESIN HEDEF VEYA ONAYLI ISLEM DEGIL.', 32, Y(975), 1, '#8b9aad');
  return c.png();
}
