// The former SVG/Inter visual language, with evidence-bound brushes only.
import { biasChartViewport, biasScenarioGeometry } from './telegram-bias-chart.mjs';
const esc = value => String(value).replace(/[&<>"']/g, ch => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&apos;' }[ch]));

export function biasBrushSvg(model) {
  const W = 1600, H = 1000, L = 65, R = 1430, T = 135, B = 755, X = 920;
  const { bottom, top, ticks } = biasChartViewport(model);
  const y = price => T + (top - price) / (top - bottom) * (B - T);
  const x = index => L + (X - L) * index / (model.bars.length - 1);
  const fmt = price => Number(price).toLocaleString('tr-TR', { maximumFractionDigits: price < 100 ? 3 : 0 });
  const text = (xx, yy, value, size = 17, color = '#a1a1aa', extra = '') =>
    `<text x="${xx}" y="${yy}" fill="${color}" font-family="Inter" font-size="${size}" ${extra}>${esc(value)}</text>`;
  const timeframe = (model.timeframe || '15m').toUpperCase(), anchor = model.anchorPrice ?? model.price;
  const candidate = model.strategy?.candidate;
  const plan = model.strategy?.plan || candidate;
  const tags = [{ label:model.liveQuote ? 'CANLI' : 'KAPANIŞ', price:anchor, color:'#359bf5' }];
  if (plan) {
    const { entry, stop, tp } = plan.levels;
    tags.push({label:'TP', price:tp, color:'#26a69a'}, {label:'ENTRY', price:entry, color:'#f2bf50'},
      {label:'STOP', price:stop, color:'#ef5350'});
  }
  // Offset only the badge; the connector starts at the exact price.
  tags.sort((a,b) => b.price-a.price);
  let floor = T-66;
  for (const tag of tags) floor = tag.cy = Math.max(y(tag.price), floor+66);
  let ceiling = B+66;
  for (const tag of [...tags].reverse()) ceiling = tag.cy = Math.min(tag.cy, ceiling-66);
  const parts = [`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">`,
    `<defs><clipPath id="plot"><rect x="${L}" y="${T}" width="${X-L+6}" height="${B-T}"/></clipPath>
    <marker id="long-arrow" markerWidth="12" markerHeight="12" refX="10" refY="5" orient="auto" markerUnits="userSpaceOnUse"><path d="M1 1 L10 5 L1 9" fill="none" stroke="#43d6a1" stroke-width="2"/></marker>
    <marker id="short-arrow" markerWidth="12" markerHeight="12" refX="10" refY="5" orient="auto" markerUnits="userSpaceOnUse"><path d="M1 1 L10 5 L1 9" fill="none" stroke="#ff3656" stroke-width="2"/></marker></defs>`,
    `<rect width="${W}" height="${H}" fill="#101012"/>`,
    `<rect x="24" y="24" width="1552" height="952" rx="18" stroke="#28282d" fill="none"/>`,
    text(60, 66, `ALFA / ${model.symbol === 'XAUUSD' ? 'XAUT-USDT' : model.symbol + 'USDT'} · ${timeframe}`, 27, '#f4f4f5', 'font-weight="600"'),
    text(60, 99, `${model.source} · ${new Date(model.lastClosedAt).toLocaleString('tr-TR', {
      timeZone:'Europe/Istanbul', day:'2-digit', month:'2-digit', hour:'2-digit', minute:'2-digit'
    })} TSİ`, 16, '#8b8b96')];
  for (const tick of ticks) {
    parts.push(`<path d="M${L} ${y(tick)} H${R}" stroke="#323238" stroke-dasharray="2 7"/>`);
    if (tags.every(tag => Math.abs(y(tick)-tag.cy) > 46)) parts.push(text(R+18, y(tick)+7, fmt(tick), 21, '#d4d4d8'));
  }
  const volMax = Math.max(1, ...model.bars.map(bar => bar.v || 0));
  for (const [level, side, color] of [[model.upper, 'h', '#43d6a1'], [model.lower, 'l', '#ff3656']]) {
    const i = model.bars.findLastIndex(bar => bar[side] === level);
    if (i < 0) continue;
    const bar = model.bars[i], body = side === 'h' ? Math.max(bar.o, bar.c) : Math.min(bar.o, bar.c);
    const topY = y(Math.max(body, level)), height = Math.abs(y(body) - y(level));
    parts.push(`<rect x="${x(i)}" y="${topY}" width="${X-x(i)}" height="${height}" fill="${color}" fill-opacity=".12"/>`,
      `<path d="M${x(i)} ${y(level)} H${X}" stroke="${color}" stroke-opacity=".55" stroke-dasharray="5 6"/>`);
  }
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
  for (const mark of model.strategy?.candidate ? [] : model.brushMarks || []) {
    const from = model.bars.findIndex(bar => bar.t === mark.startTime);
    const to = model.bars.findIndex(bar => bar.t === mark.endTime);
    if (from < 0 || to <= from || !mark.candidateOnly || !(mark.bodyRatio >= .6)) continue;
    const a = x(from), b = x(to), yy = y(mark.level), cy = y(mark.endPrice);
    const color = mark.direction === 'long' ? '#43d6a1' : '#ff3656';
    // Restore the old continuous, round-capped hand brush, not a polyline.
    parts.push(`<path data-brush="level" d="M${a} ${yy+2} C${a+(b-a)*.3} ${yy-6},${a+(b-a)*.7} ${yy+5},${b} ${yy}" fill="none" stroke="${color}" stroke-width="3.2" stroke-linecap="round"/>`,
      `<path data-brush="circle" d="M${b-22} ${cy-19} C${b+3} ${cy-41},${b+33} ${cy-14},${b+20} ${cy+12} C${b+6} ${cy+34},${b-30} ${cy+18},${b-22} ${cy-19} M${b-18} ${cy-23} C${b+14} ${cy-36},${b+34} ${cy-2},${b+12} ${cy+20}" fill="${color}" fill-opacity=".08" stroke="${color}" stroke-width="2.5" stroke-linecap="round"/>`);
  }
  parts.push(`<path d="M${X+12} ${T} V${B}" stroke="#4e343b" stroke-dasharray="3 9" opacity=".4"/>`,
    text(X+35, T-14, candidate ? 'M2 · ADAY / TEYİTSİZ' : plan ? 'M2 · BEKLEYEN LİMİT' : 'KOŞULLU FIRSATLAR', 15, '#a1a1aa'));
  if (plan) {
    const { entry, stop, tp } = plan.levels;
    const entryY = y(entry), stopY = y(stop), targetY = y(tp), cx = X + 130;
    const msbIndex = model.bars.findIndex(bar => bar.t === plan.msb.t);
    const swingIndex = model.bars.findIndex(bar => bar.t === plan.evidence.swing.t);
    if (msbIndex >= 0) {
      const msbX = x(msbIndex), msbY = y(plan.msb.level);
      parts.push(`<path d="M${x(Math.max(0, swingIndex))} ${msbY} H${msbX}" stroke="#9ebaf1" stroke-width="2"/>`,
        `<circle cx="${msbX}" cy="${y(model.bars[msbIndex].c)}" r="7" fill="none" stroke="#9ebaf1" stroke-width="2"/>`,
        text(msbX-8, msbY-9, candidate ? 'Yerel MSB' : 'Teyitli kırılım', 16, '#9ebaf1', 'text-anchor="end"'));
    }
    for (const [level, color] of [[tp, '#26a69a'], [stop, '#ef5350']]) {
      const yy = y(level);
      parts.push(`<rect x="${cx}" y="${Math.min(entryY, yy)}" width="280" height="${Math.abs(entryY-yy)}" fill="${color}" fill-opacity=".22"/>`,
        `<path d="M${cx} ${yy} H1330" stroke="${color}" stroke-width="2.5"/>`);
    }
    const ay = y(anchor), wave = Math.sign(targetY-entryY) * Math.min(17, Math.abs(ay-entryY)*.38);
    const approach = `M${X} ${ay} q12 ${wave*1.6} 24 0 t24 0 t24 0 C${X+98} ${ay+wave*2},${cx-18} ${entryY},${cx} ${entryY}`;
    parts.push(`<path data-m2-brush="entry" d="${approach}" fill="none" stroke="#f4f4f5" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round"/>`,
      `<ellipse cx="${cx}" cy="${entryY}" rx="16" ry="11" fill="none" stroke="#f2c575" stroke-width="3"/>`,
      `<path d="M${cx} ${entryY} H1330" stroke="#f2bf50" stroke-width="2.5"/>`,
      text(965, 807, `0.382 · ${candidate?.retestWatch ? 'Yeniden test' : candidate ? 'Aday' : 'Limit bekliyor'} · 0.805 stop · 2,5R`, 19, '#f2c575'));
    const dy = targetY - entryY;
    parts.push(`<path d="M${cx} ${entryY} c18 0 23 ${dy*.31} 46 ${dy*.27} s25 ${dy*-.1} 45 0 s24 ${dy*.15} 44 ${dy*.09} C${cx+205} ${entryY+dy*.22},${cx+235} ${targetY-dy*.06},${cx+267} ${targetY}" fill="none" stroke="#f4f4f5" stroke-width="3.5" stroke-linecap="round" marker-end="url(#long-arrow)"/>`);
    if (candidate) {
      const { start, end } = candidate.evidence;
      parts.push(text(965, 858, `Fib: ${fmt(start.price)} → ${fmt(end.price)} · ${plan.levels.direction === 'long' ? 'LONG' : 'SHORT'} · 2,5R senaryosu`, 20, '#f4f4f5'));
    }
  }
  for (const short of plan ? [] : [true, false]) {
    const direction = short ? 'short' : 'long', color = short ? '#ff3656' : '#43d6a1';
    const { path, cx, cy } = biasScenarioGeometry(model, short);
    parts.push(`<path d="M${X+14} ${cy} H${cx-18}" stroke="${color}" stroke-dasharray="4 6" opacity=".45"/>`,
      `<path data-scenario="${direction}" d="${path}" fill="none" stroke="${color}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" marker-end="url(#${direction}-arrow)"/>`,
      `<path data-potential-circle="${direction}" d="M${cx-16} ${cy-8} C${cx-8} ${cy-25},${cx+22} ${cy-17},${cx+17} ${cy+5} C${cx+13} ${cy+23},${cx-24} ${cy+19},${cx-16} ${cy-8} Z" fill="none" stroke="${color}" stroke-width="2.4" stroke-linecap="round"/>`,
      text(cx+35, cy-14, (short ? 'SHORT' : 'LONG') + ' · ' + fmt(short ? model.lower : model.upper), 17, color),
      text(cx+35, cy+9, short ? (anchor <= model.lower ? 'Geri alınamazsa' : 'Tepki satılırsa') :
        (anchor >= model.upper ? 'Üstünde kalırsa' : 'Geri alıp korursa'), 14, color));
  }
  const edge = plan ? 1330 : R, badge = plan ? 1372 : R+4;
  parts.push(`<path d="M${L} ${y(anchor)} H${edge}" stroke="#359bf5" stroke-width="2" stroke-dasharray="5 5"/>`);
  for (const {label, price, cy, color} of tags) {
    const amount = price.toLocaleString('tr-TR', { minimumFractionDigits: 1, maximumFractionDigits: price < 100 ? 3 : 2 });
    const center = (badge+1565)/2;
    parts.push(`<path d="M${edge} ${y(price)} L${badge} ${cy}" stroke="${color}" stroke-width="2.5"/>`,
      `<rect data-price-tag="${label}" x="${badge}" y="${cy-29}" width="${1565-badge}" height="58" rx="6" fill="#12171d" stroke="${color}" stroke-width="2"/>`,
      text(center, cy-7, label, 17, color, 'text-anchor="middle" font-weight="700"'),
      text(center, cy+19, amount, plan ? 25 : 21, '#fff', 'text-anchor="middle" font-weight="600"'));
  }
  parts.push(
    text(60, 952, candidate ? (candidate.touched ? '0.382 daha önce görüldü · Yeni giriş değil · Ana swing teyitsiz' : 'Yerel pivot adayı · Ana swing teyitsiz · İşlem sinyali değil') : plan ? 'İşlem açılmadı · Temas yoksa giriş yok · Dolum öncesi yapı bozulursa plan iptal.' :
      'Potansiyel yollar · çemberler beklenen teyit · kesin hedef veya onaylı işlem değil.', 14, '#a1a1aa'), '</svg>');
  return parts.join('\n');
}
