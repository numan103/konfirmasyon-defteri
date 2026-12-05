// Statically bundled Cloudflare renderer: no native modules, filesystem or fonts.
import { createWorkerCanvas } from './coinalyze-worker-image.mjs';
import { biasChartViewport, biasScenarioGeometry } from './telegram-bias-chart.mjs';

export function renderWorkerBiasChart(model) {
  if (!Array.isArray(model?.bars) || model.bars.length < 2) throw new Error('chart_candles_missing');
  const c = createWorkerCanvas(), sx = c.width / 1600, sy = c.height / 1000;
  const { bottom, top, ticks } = biasChartViewport(model);
  const X = x => x * sx, Y = y => y * sy;
  const y = price => 135 + (top - price) / (top - bottom) * 620;
  const x = i => 65 + 855 * i / (model.bars.length - 1);
  const line = (x1, y1, x2, y2, color, width = 1) => c.line(X(x1), Y(y1), X(x2), Y(y2), color, width);
  const fmt = price => Number(price).toLocaleString('tr-TR', { maximumFractionDigits: price < 100 ? 3 : 0 });
  c.rect(0, 0, c.width, c.height, '#101012');
  c.rect(0, 0, c.width, 4, '#2962ff');
  c.text('ALFA / ' + (model.symbol === 'XAUUSD' ? 'XAUT - ALTIN PROXY' : model.symbol + 'USDT') + ' / 15M', 32, 32, 3);
  const when = new Date(model.lastClosedAt).toLocaleString('tr-TR', {
    timeZone: 'Europe/Istanbul', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit'
  });
  c.text(String(model.source).slice(0, 32) + ' / ' + when + ' TSI', 32, 76, 2, '#8b9aad');
  c.rect(X(932), Y(135), X(498), Y(620), '#191215');
  for (const price of ticks) {
    line(65, y(price), 1430, y(price), '#293038');
    c.text(fmt(price), X(1445), Y(y(price)) - 7, 2, '#d4d4d8');
  }
  const maxVolume = Math.max(1, ...model.bars.map(bar => bar.v || 0));
  model.bars.forEach((bar, i) => {
    const xx = x(i), color = bar.c >= bar.o ? '#c4c4c8' : '#696970';
    const width = Math.max(1, Math.min(4, X(855 / model.bars.length) * .65));
    line(xx, y(bar.h), xx, y(bar.l), color);
    c.rect(X(xx) - width / 2, Y(y(Math.max(bar.o, bar.c))), width,
      Math.max(1.5, Math.abs(Y(y(bar.o) - y(bar.c)))), color);
    const volume = (bar.v || 0) / maxVolume * 75;
    c.rect(X(xx) - width / 2, Y(895 - volume), width, Y(volume), color);
  });
  for (let i = 1; i < model.ema.length; i++) {
    line(x(i - 1), y(model.ema[i - 1].price), x(i), y(model.ema[i].price), '#c98b31');
  }
  const anchor = model.anchorPrice ?? model.price;
  line(65, y(anchor), 1430, y(anchor), '#55bde8');
  c.text(fmt(anchor), X(1445), Y(y(anchor)) - 7, 2, '#55bde8');
  for (const short of [true, false]) {
    const g = biasScenarioGeometry(model, short), color = short ? '#ef5350' : '#26a69a';
    for (let i = 1; i < g.knots.length; i++) {
      line(...g.knots[i - 1], ...g.knots[i], color, 2);
    }
    for (let i = 0; i < 24; i++) {
      const a = i / 24 * Math.PI * 2, b = (i + 1) / 24 * Math.PI * 2;
      line(g.cx + Math.cos(a) * 25, g.cy + Math.sin(a) * 20,
        g.cx + Math.cos(b) * 25, g.cy + Math.sin(b) * 20, color, 2);
    }
    const end = g.knots.at(-1), direction = short ? 1 : -1;
    line(end[0] - 15, end[1] - direction * 18, ...end, color, 2);
    line(end[0] + 15, end[1] - direction * 18, ...end, color, 2);
  }
  c.text('UST ' + fmt(model.upper) + ' / ALT ' + fmt(model.lower), 32, Y(925), 2);
  c.text('IKI KOSULLU SENARYO / SEMATIK GORSEL', 32, Y(950), 2, '#8b9aad');
  c.text('TEYIT, HEDEF VEYA ISLEM PLANI DEGILDIR.', 32, Y(975), 1, '#8b9aad');
  return c.png();
}
