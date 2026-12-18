// The former SVG/Inter visual language, with evidence-bound brushes only.
import { biasChartViewport, biasScenarioGeometry } from './telegram-bias-chart.mjs';
const esc = value => String(value).replace(/[&<>"']/g, ch => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&apos;' }[ch]));

export function biasBrushSvg(model) {
  const candidate = model.strategy?.candidate;
  const plan = model.strategy?.plan || candidate;
  if (plan && model.chartHistory) model = { ...model, ...model.chartHistory };
  const W = 1600, H = 1000, L = plan ? 10 : 65, R = 1430, T = plan ? 48 : 135, B = plan ? 949 : 755, X = plan ? 960 : 920;
  const { bottom, top, ticks } = biasChartViewport(model);
  const y = price => T + (top - price) / (top - bottom) * (B - T);
  const x = index => L + (X - L) * index / (model.bars.length - 1);
  const fmt = price => Number(price).toLocaleString('tr-TR', { maximumFractionDigits: price < 100 ? 3 : 0 });
  const text = (xx, yy, value, size = 17, color = '#a1a1aa', extra = '') =>
    `<text x="${xx}" y="${yy}" fill="${color}" font-family="Inter" font-size="${size}" ${extra}>${esc(value)}</text>`;
  const timeframe = (model.timeframe || '15m').toUpperCase(), anchor = model.anchorPrice ?? model.price;
  const tags = model.liveQuote ? [{ label:'CANLI', price:anchor, color:'#359bf5' }] : [];
  if (plan) {
    const { entry, stop, tp } = plan.levels;
    tags.push({label:'TP', price:tp, color:'#26a69a'}, {label:'ENTRY', price:entry, color:'#f2bf50'},
      {label:'STOP', price:stop, color:'#ef5350'});
  }
  // Offset only the badge; the connector starts at the exact price.
  tags.sort((a,b) => b.price-a.price);
  let floor = T-30;
  for (const tag of tags) floor = tag.cy = Math.max(y(tag.price), floor+30);
  let ceiling = B+30;
  for (const tag of [...tags].reverse()) ceiling = tag.cy = Math.min(tag.cy, ceiling-30);
  const last = model.bars.at(-1);
  const priceText = p => p.toLocaleString('tr-TR', { minimumFractionDigits:1, maximumFractionDigits:p < 100 ? 3 : 1 });
  const parts = [`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">`,
    `<defs><clipPath id="plot"><rect x="${L}" y="${T}" width="${X-L+6}" height="${B-T}"/></clipPath>
    <marker id="long-arrow" markerWidth="12" markerHeight="12" refX="10" refY="5" orient="auto" markerUnits="userSpaceOnUse"><path d="M1 1 L10 5 L1 9" fill="none" stroke="#43d6a1" stroke-width="2"/></marker>
    <marker id="short-arrow" markerWidth="12" markerHeight="12" refX="10" refY="5" orient="auto" markerUnits="userSpaceOnUse"><path d="M1 1 L10 5 L1 9" fill="none" stroke="#ff3656" stroke-width="2"/></marker></defs>`,
    `<rect width="${W}" height="${H}" fill="#0e0e0e"/>`,
    `<path d="M${R} 0 V${H} M0 955 H${W}" fill="none" stroke="#282828"/>`,
    text(16, 29, `${model.symbol === 'XAUUSD' ? 'XAUT-USDT' : model.symbol + 'USDT'} · ${timeframe} · ${model.source}`, 18, '#dedede'),
    text(16, 55, `A ${priceText(last.o)}   Y ${priceText(last.h)}   D ${priceText(last.l)}   K ${priceText(last.c)}`, 15, '#999'),
    text(1410, 28, `${new Date(model.liveQuote?.at || model.lastClosedAt).toLocaleString('tr-TR', {
      timeZone:'Europe/Istanbul', day:'2-digit', month:'2-digit', hour:'2-digit', minute:'2-digit'
    })} TSİ`, 15, '#999','text-anchor="end"')];
  const tickStep = (ticks[1]-ticks[0]) / (plan ? 4 : 2);
  for (let tick = Math.ceil(bottom/tickStep)*tickStep; tick <= top && tickStep > 0; tick+=tickStep) {
    if (tags.every(tag => Math.abs(y(tick)-tag.cy) > 26)) parts.push(text(1589, y(tick)+6, priceText(tick), 17, '#bdbdbd','text-anchor="end"'));
  }
  const volMax = Math.max(1, ...model.bars.map(bar => bar.v || 0));
  for (const [level, side, color] of plan ? [] : [[model.upper, 'h', '#43d6a1'], [model.lower, 'l', '#ff3656']]) {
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
      plan ? '' : `<rect x="${xx-width/2}" y="${895-volume}" width="${width}" height="${volume}" fill="${color}" opacity=".6"/>`);
    if (!plan && i % 16 === 0) parts.push(text(xx, 923, new Date(bar.t).toLocaleString('tr-TR', {
      timeZone:'Europe/Istanbul', day:'2-digit', month:'2-digit', hour:'2-digit', minute:'2-digit'
    }), 15, '#a1a1aa', 'text-anchor="middle"'));
  });
  parts.push(`<path d="${model.ema.map((bar,i)=>`${i?'L':'M'}${x(i)} ${y(bar.price)}`).join(' ')}" clip-path="url(#plot)" stroke="#c98b31" stroke-width="1.6" fill="none"/>`);
  if (plan) {
    for (let i=0; x(i)<R-35; i++) {
      const date = new Date(model.bars[0].t + i*900000 + 10800000);
      const h = date.getUTCHours();
      if (x(i)>35 && !date.getUTCMinutes() && h%3===0)
        parts.push(text(x(i),983,h ? `${String(h).padStart(2,'0')}:00` : date.getUTCDate(),16,h ? '#aaa' : '#fff','text-anchor="middle"'));
    }
  }
  for (const mark of plan ? [] : model.brushMarks || []) {
    const from = model.bars.findIndex(bar => bar.t === mark.startTime);
    const to = model.bars.findIndex(bar => bar.t === mark.endTime);
    if (from < 0 || to <= from || !mark.candidateOnly || !(mark.bodyRatio >= .6)) continue;
    const a = x(from), b = x(to), yy = y(mark.level), cy = y(mark.endPrice);
    const color = mark.direction === 'long' ? '#43d6a1' : '#ff3656';
    // Restore the old continuous, round-capped hand brush, not a polyline.
    parts.push(`<path data-brush="level" d="M${a} ${yy+2} C${a+(b-a)*.3} ${yy-6},${a+(b-a)*.7} ${yy+5},${b} ${yy}" fill="none" stroke="${color}" stroke-width="3.2" stroke-linecap="round"/>`,
      `<path data-brush="circle" d="M${b-22} ${cy-19} C${b+3} ${cy-41},${b+33} ${cy-14},${b+20} ${cy+12} C${b+6} ${cy+34},${b-30} ${cy+18},${b-22} ${cy-19} M${b-18} ${cy-23} C${b+14} ${cy-36},${b+34} ${cy-2},${b+12} ${cy+20}" fill="${color}" fill-opacity=".08" stroke="${color}" stroke-width="2.5" stroke-linecap="round"/>`);
  }
  if (!plan) parts.push(text(X+35, T-14, 'KOŞULLU FIRSATLAR', 15, '#a1a1aa'));
  if (plan) {
    const { entry, stop, tp } = plan.levels;
    const entryY = y(entry), stopY = y(stop), targetY = y(tp);
    const toolX = X + 96, cx = toolX + 110;
    const msbIndex = model.bars.findIndex(bar => bar.t === plan.msb.t);
    const swingIndex = model.bars.findIndex(bar => bar.t === plan.evidence.swing.t);
    if (msbIndex >= 0) {
      const msbX = x(msbIndex), msbY = y(plan.msb.level);
      parts.push(`<path d="M${x(Math.max(0, swingIndex))} ${msbY} H${msbX}" stroke="#929292" stroke-dasharray="3 4"><title>${candidate ? 'Yerel MSB' : 'Teyitli kırılım'}</title></path>`);
    }
    for (const [level, color] of [[tp, '#aaaaaa'], [stop, '#c32a40']]) {
      const yy = y(level);
      parts.push(`<rect x="${toolX}" y="${Math.min(entryY, yy)}" width="145" height="${Math.abs(entryY-yy)}" fill="${color}" fill-opacity="${level===tp ? .18 : .26}"/>`,
        `<path d="M${toolX} ${yy} h145" stroke="${color}" stroke-opacity=".65"/>`);
    }
    const { start, end } = plan.evidence;
    const from = start ? x(model.bars.findIndex(b=>b.t===start.t)) : X;
    const fib = start && end ? [['0',end.price],['0.5',(start.price+end.price)/2],['1',start.price]] : [];
    for (const [label, value, color='#bdbdbd'] of [...fib,['0.382',entry,'#e8a43b'],['0.805',stop,'#ec515c']]) {
      const xx = Math.max(80, from-8);
      parts.push(`<path d="M${xx} ${y(value)} H1350" stroke="${color}" stroke-width="${label==='0.382'?1.6:1}"/>`,
        text(xx-8, y(value)-4, label, 15, color, 'text-anchor="end" stroke="#0e0e0e" stroke-width="3" paint-order="stroke"'));
    }
    const ay = y(anchor), wave = Math.sign(targetY-entryY) * Math.min(17, Math.abs(ay-entryY)*.38);
    const approach = `M${X+9} ${ay} q20 ${wave*1.6} 40 0 t37 0 t43 0 C${X+152} ${ay+wave*1.6},${cx-18} ${entryY},${cx} ${entryY}`;
    parts.push(`<path data-m2-brush="entry" d="${approach}" fill="none" stroke="#eee" stroke-width="2.5" stroke-linecap="round"/>`,
      text(16, 81, `${tp>entry?'Long':'Short'} · 0.382 · ${candidate?.retestWatch ? 'Yeniden test adayı' : candidate ? 'Aday' : 'Limit bekliyor'} · 0.805 stop · 2,5R`, 15, '#aaa'));
    const dy = targetY - entryY;
    const tip = cx+124, sign = Math.sign(dy);
    parts.push(`<path d="M${cx} ${entryY} c12 0 14 ${dy*.19} 30 ${dy*.16} s18 ${dy*-.05} 31 ${dy*.04} s23 ${dy*-.04} 29 ${dy*.05} C${cx+108} ${entryY+dy*.38},${tip-3} ${targetY-dy*.32},${tip} ${targetY} m-12 ${-sign*13} l12 ${sign*13} l12 ${-sign*13}" fill="none" stroke="#eee" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>`);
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
  const badge = R+1;
  if (model.liveQuote) parts.push(`<path d="M0 ${y(anchor)} H${R}" stroke="#888" stroke-opacity=".55" stroke-dasharray="1 3"/>`);
  for (const {label, price, cy, color} of tags) {
    const fill = label==='ENTRY' ? '#d69026' : label==='STOP' ? '#ce3447' : label==='TP' ? '#188673' : '#51565e';
    parts.push(`<path d="M${R-15} ${y(price)} L${badge} ${cy}" stroke="${color}" stroke-width="1.2"/>`,
      `<rect data-price-tag="${label}" x="${badge}" y="${cy-14}" width="${W-badge}" height="28" fill="${fill}"/>`,
      text(badge+6,cy+5,label,13,'#fff','font-weight="600"'),
      text(W-10,cy+6,priceText(price),18,'#fff','text-anchor="end" font-weight="600"'));
  }
  if (!plan) parts.push(text(60, 949, 'Potansiyel yollar · çemberler beklenen teyit · kesin hedef veya onaylı işlem değil.', 14, '#a1a1aa'));
  parts.push(text(1588,982,'ALFA CHARTS',14,'#999','text-anchor="end" font-weight="600"'), '</svg>');
  return parts.join('\n');
}
