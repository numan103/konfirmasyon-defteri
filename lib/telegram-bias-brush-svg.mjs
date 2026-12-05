// The former SVG/Inter visual language, with evidence-bound brushes only.
import { biasChartViewport } from './telegram-bias-chart.mjs';
const esc = value => String(value).replace(/[&<>"']/g, ch => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&apos;' }[ch]));

export function biasBrushSvg(model) {
  const W = 1600, H = 1000, L = 65, R = 1430, T = 135, B = 755, X = 1370;
  const { bottom, top, ticks } = biasChartViewport(model);
  const y = price => T + (top - price) / (top - bottom) * (B - T);
  const x = index => L + (X - L) * index / (model.bars.length - 1);
  const fmt = price => Number(price).toLocaleString('tr-TR', { maximumFractionDigits: price < 100 ? 3 : 0 });
  const text = (xx, yy, value, size = 17, color = '#a1a1aa', extra = '') =>
    `<text x="${xx}" y="${yy}" fill="${color}" font-family="Inter" font-size="${size}" ${extra}>${esc(value)}</text>`;
  const timeframe = (model.timeframe || '15m').toUpperCase(), anchor = model.anchorPrice ?? model.price;
  const parts = [`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">`,
    `<defs><clipPath id="plot"><rect x="${L}" y="${T}" width="${R-L}" height="${B-T}"/></clipPath></defs>`,
    `<rect width="${W}" height="${H}" fill="#101012"/>`,
    `<rect x="24" y="24" width="1552" height="952" rx="18" stroke="#28282d" fill="none"/>`,
    text(60, 66, `ALFA / ${model.symbol === 'XAUUSD' ? 'XAUT-USDT' : model.symbol + 'USDT'} · ${timeframe}`, 27, '#f4f4f5', 'font-weight="600"'),
    text(60, 99, `${model.source} · ${new Date(model.lastClosedAt).toLocaleString('tr-TR', {
      timeZone:'Europe/Istanbul', day:'2-digit', month:'2-digit', hour:'2-digit', minute:'2-digit'
    })} TSİ`, 16, '#8b8b96')];
  for (const tick of ticks) {
    parts.push(`<path d="M${L} ${y(tick)} H${R}" stroke="#323238" stroke-dasharray="2 7"/>`);
    if (Math.abs(y(tick)-y(anchor)) > 30) parts.push(text(R+18, y(tick)+7, fmt(tick), 21, '#d4d4d8'));
  }
  const volMax = Math.max(1, ...model.bars.map(bar => bar.v || 0));
  model.bars.forEach((bar, i) => {
    const xx = x(i), color = bar.c >= bar.o ? '#c4c4c8' : '#696970';
    const width = Math.min(11, (X-L)/model.bars.length*.65), volume = (bar.v || 0)/volMax*90;
    parts.push(`<path d="M${xx} ${y(bar.h)} V${y(bar.l)}" stroke="${color}" stroke-width="1.2"/>`,
      `<rect x="${xx-width/2}" y="${y(Math.max(bar.o,bar.c))}" width="${width}" height="${Math.max(1.4,Math.abs(y(bar.o)-y(bar.c)))}" fill="${color}"/>`,
      `<rect x="${xx-width/2}" y="${895-volume}" width="${width}" height="${volume}" fill="${color}" opacity=".6"/>`);
    if (i % 16 === 0) parts.push(text(xx, 923, new Date(bar.t).toLocaleString('tr-TR', {
      timeZone:'Europe/Istanbul', day:'2-digit', month:'2-digit', hour:'2-digit', minute:'2-digit'
    }), 15, '#a1a1aa', 'text-anchor="middle"'));
  });
  parts.push(`<path d="${model.ema.map((bar,i)=>`${i?'L':'M'}${x(i)} ${y(bar.price)}`).join(' ')}" clip-path="url(#plot)" stroke="#c98b31" stroke-width="1.6" fill="none"/>`);
  for (const mark of model.brushMarks || []) {
    const from = model.bars.findIndex(bar => bar.t === mark.startTime);
    const to = model.bars.findIndex(bar => bar.t === mark.endTime);
    if (from < 0 || to <= from || !mark.candidateOnly || !(mark.bodyRatio >= .6)) continue;
    const a = x(from), b = x(to), yy = y(mark.level), cy = y(mark.endPrice);
    const color = mark.direction === 'long' ? '#43d6a1' : '#ff3656';
    // Restore the old continuous, round-capped hand brush, not a polyline.
    parts.push(`<path data-brush="level" d="M${a} ${yy+2} C${a+(b-a)*.3} ${yy-6},${a+(b-a)*.7} ${yy+5},${b} ${yy}" fill="none" stroke="${color}" stroke-width="3.2" stroke-linecap="round"/>`,
      `<path data-brush="circle" d="M${b-22} ${cy-19} C${b+3} ${cy-41},${b+33} ${cy-14},${b+20} ${cy+12} C${b+6} ${cy+34},${b-30} ${cy+18},${b-22} ${cy-19} M${b-18} ${cy-23} C${b+14} ${cy-36},${b+34} ${cy-2},${b+12} ${cy+20}" fill="${color}" fill-opacity=".08" stroke="${color}" stroke-width="2.5" stroke-linecap="round"/>`);
  }
  parts.push(`<path d="M${L} ${y(anchor)} H${R}" stroke="#55bde8" stroke-dasharray="3 6" opacity=".55"/>`,
    `<rect x="${R+4}" y="${y(anchor)-17}" width="118" height="34" rx="4" fill="#24627c"/>`,
    text(R+63, y(anchor)+7, fmt(anchor), 22, '#fff', 'text-anchor="middle" font-weight="600"'),
    text(60, 952, 'Fırçalar gözlemi gösterir; tek başına giriş sinyali değildir.', 14, '#77717a'), '</svg>');
  return parts.join('\n');
}
