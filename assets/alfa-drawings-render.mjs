import { fibPrice, positionStats, normalizeStyle, isExtensionLevel } from './alfa-drawings-model.mjs?v=20';
const NS = 'http://www.w3.org/2000/svg';
const fmt = n => Number(n).toLocaleString('tr-TR', { maximumFractionDigits: 4 });
function el(tag, attrs, text) {
  const node = document.createElementNS(NS, tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, String(value));
  if (text != null) node.textContent = text;
  return node;
}
export function renderDrawing(d, project, width, height, selected, draft = false, showHandles = true, currentPrice, phone = false, bars = []) {
  const p = d.points.map(project);
  if (p.some(v => !v || !Number.isFinite(v.x) || !Number.isFinite(v.y))) return null;
  const g = el('g', { 'data-id': d.id, role: 'group', 'aria-label': d.type + ' çizimi', class: 'drawing' + (selected ? ' selected' : ''), opacity: draft ? .65 : 1 });
  const style = normalizeStyle(d);
  const color = style.color, stroke = style.width;
  const dash = style.lineStyle === 'dashed' ? '9 6' : style.lineStyle === 'dotted' ? '2 5' : null;
  const stats = ['long', 'short'].includes(d.type) ? positionStats(d, currentPrice) : null;
  const hasLive = stats?.current != null && stats.valid;
  const live = style.dynamicColors && hasLive;
  const append = node => { g.append(node); return node; };
  function line(x1, y1, x2, y2, c = color, handle, dashOverride) {
    const useDash = dashOverride === undefined ? dash : dashOverride;
    append(el('line', { x1, y1, x2, y2, stroke: c, 'stroke-width': Math.max(12, stroke), 'stroke-opacity': 0,
      ...(handle ? { 'data-handle': handle } : {}), class: 'drawing-hit' }));
    append(el('line', { x1, y1, x2, y2, stroke: c, 'stroke-width': stroke, 'pointer-events': 'none',
      ...(useDash ? { 'stroke-dasharray': useDash, 'stroke-linecap': style.lineStyle === 'dotted' ? 'round' : 'butt' } : {}) }));
  }
  function label(x, y, text, c = color, size = 11) {
    if (!style.showLabels) return;
    append(el('text', { x: Math.max(4, Math.min(width - 12, x)), y: Math.max(14, Math.min(height - 4, y)), fill: c,
      'font-size': size, 'paint-order': 'stroke', stroke: '#10141c', 'stroke-width': 3, class: 'drawing-label' }, text));
  }
  function rect(x, y, w, h, fill = style.fillColor, opacity = style.fillOpacity, radius = style.cornerRadius, strokeColor = fill, attrs = {}) {
    const r = Math.max(0, Math.min(40, Number(radius) || 0));
    append(el('rect', { x, y, width: Math.max(1, w), height: Math.max(1, h), fill, 'fill-opacity': opacity,
        stroke: strokeColor, 'stroke-width': stroke, 'stroke-opacity': style.strokeOpacity, ...(dash ? { 'stroke-dasharray': dash } : {}),
        rx: r, ry: r, class: 'drawing-area', ...attrs }));
  }
  const a = p[0], b = p[1] || a;
  const left = Math.min(a.x, b.x), right = Math.max(a.x, b.x), top = Math.min(a.y, b.y), bottom = Math.max(a.y, b.y);
  // User text (TradingView-style) lives at the line's top-right end: the
  // rendered text sits above that endpoint, and an invisible click area
  // there (no button, no glyph) opens the Metin editor on a single click.
  let rayEnd = b;
  function topRightEnd() {
    const end = d.type === 'ray' ? rayEnd : b;
    return end.y < a.y || (end.y === a.y && end.x >= a.x) ? end : a;
  }
  function textAnchor() {
    if (d.type === 'horizontal') return { x: width - 10, y: a.y - 9, anchor: 'end' };
    if (d.type === 'vertical') return { x: a.x + 8, y: 38, anchor: 'start' };
    const end = topRightEnd();
    const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1;
    let nx = -dy / len, ny = dx / len;
    if (ny > 0) { nx = -nx; ny = -ny; }
    const x = Math.max(8, end.x + nx * 14);
    return { x, y: Math.max(14, end.y + ny * 14 - 6), anchor: x > width - 160 ? 'end' : 'middle' };
  }
  function userText() {
    if (!d.text || !style.showLabels) return;
    const { x, y, anchor } = textAnchor();
    const size = d.fontSize || 14;
    const lines = String(d.text).split('\n');
    const node = el('text', { x, y, fill: d.textColor || color, 'font-size': size, 'text-anchor': anchor,
      'paint-order': 'stroke', stroke: '#10141c', 'stroke-width': 3, class: 'drawing-user-text' });
    lines.forEach((lineText, index) => node.append(el('tspan', { x,
      dy: index ? size * 1.25 : -(lines.length - 1) * size * .62 }, lineText)));
    append(node);
  }
  if (d.type === 'horizontal') { line(0, a.y, width, a.y); label(20, a.y - 7, fmt(d.points[0].price)); userText(); }
  if (d.type === 'vertical') { line(a.x, 0, a.x, height); label(a.x + 6, 16, new Date(d.points[0].time * 1000).toISOString().slice(0, 16).replace('T', ' ')); userText(); }
  if (d.type === 'trend' || d.type === 'ray') {
    let end = b;
    if (d.type === 'ray') {
      const dx = b.x - a.x, dy = b.y - a.y;
      if (Math.abs(dx) > .001) { const x = dx > 0 ? width : 0; end = { x, y: a.y + (x - a.x) * dy / dx }; }
      else end = { x: a.x, y: dy > 0 ? height : 0 };
      rayEnd = end;
    }
    line(a.x, a.y, end.x, end.y);
    userText();
  }
  if (d.type === 'rectangle') {
    rect(left, top, right - left, bottom - top, style.fillColor, style.fillOpacity, style.cornerRadius, color);
    if (d.text && style.showLabels) {
      const size = d.fontSize || 14;
      const text = el('text', { x: (left + right) / 2, y: (top + bottom) / 2, fill: d.textColor || color,
        'font-size': size, 'text-anchor': 'middle', 'dominant-baseline': 'middle', 'pointer-events': 'none' });
      const lines = d.text.split('\n');
      lines.forEach((line, index) => text.append(el('tspan', { x: (left + right) / 2,
        dy: index ? size * 1.2 : -(lines.length - 1) * size * .6 }, line)));
      append(text);
    }
  }
  if (d.type === 'profile') {
    append(el('title', {}, 'Hacim, grafik mumlarının fiyat aralığına dağıtılarak yaklaşık hesaplanır. Renkler yükselen ve düşen mum hacmini gösterir.'));
    const t0 = Math.min(d.points[0].time, d.points[1].time), t1 = Math.max(d.points[0].time, d.points[1].time);
    const rangeBars = bars.filter(bar => bar.time >= t0 && bar.time <= t1);
    let low = Infinity, high = -Infinity;
    for (const bar of rangeBars) { low = Math.min(low, bar.low); high = Math.max(high, bar.high); }
    const rangeWidth = right - left;
    const priceY = price => project({ time: t0, price })?.y;
    if (high > low) {
      const rows = Array.from({ length: 30 }, () => ({ up: 0, down: 0 }));
      const step = (high - low) / rows.length;
      for (const bar of rangeBars) {
        if (!(bar.volume > 0)) continue;
        const side = bar.close >= bar.open ? 'up' : 'down';
        const span = bar.high - bar.low;
        if (!span) {
          rows[Math.min(rows.length - 1, Math.floor((bar.low - low) / step))][side] += bar.volume;
          continue;
        }
        rows.forEach((row, index) => {
          const rowLow = low + index * step;
          const overlap = Math.max(0, Math.min(bar.high, rowLow + step) - Math.max(bar.low, rowLow));
          row[side] += bar.volume * overlap / span;
        });
      }
      const totals = rows.map(row => row.up + row.down);
      const peak = Math.max(...totals);
      const poc = totals.indexOf(peak);
      let vaLow = poc, vaHigh = poc, covered = peak;
      const target = totals.reduce((sum, volume) => sum + volume, 0) * .7;
      while (covered < target && (vaLow > 0 || vaHigh < rows.length - 1)) {
        if ((totals[vaHigh + 1] ?? -1) >= (totals[vaLow - 1] ?? -1)) covered += totals[++vaHigh];
        else covered += totals[--vaLow];
      }
      rows.forEach((row, index) => {
        if (!totals[index]) return;
        const y1 = priceY(low + (index + 1) * step), y2 = priceY(low + index * step);
        if (!Number.isFinite(y1) || !Number.isFinite(y2)) return;
        const scale = rangeWidth * .38 / peak;
        const opacity = index >= vaLow && index <= vaHigh ? .86 : .36;
        const attrs = { y: Math.min(y1, y2), height: Math.max(.5, Math.abs(y2 - y1) - .5),
          'fill-opacity': opacity, class: 'drawing-area profile-row' };
        if (row.up) append(el('rect', { ...attrs, x: left, width: row.up * scale, fill: '#26a69a' }));
        if (row.down) append(el('rect', { ...attrs, x: left + row.up * scale, width: row.down * scale, fill: '#ef5350' }));
      });
      if (peak > 0) {
        const price = low + (poc + .5) * step, y = priceY(price);
        if (Number.isFinite(y)) {
          line(left, y, right, y, color);
          label(left + 4, y - 5, `POC ${fmt(price)}`, color);
        }
        for (const [name, price] of [['VAH', low + (vaHigh + 1) * step], ['VAL', low + vaLow * step]]) {
          const y = priceY(price);
          if (!Number.isFinite(y)) continue;
          line(left, y, right, y, '#8b929e', null, '4 4');
          label(left + 4, y - 5, `${name} ${fmt(price)}`, '#c1c7d0');
        }
      }
    }
    if (selected || draft) {
      line(left, 0, left, height, color, null, '3 5');
      line(right, 0, right, height, color, null, '3 5');
    }
  }
  if (d.type === 'anchoredVwap') {
    let weighted = 0, volume = 0, path = '', last = null;
    for (const bar of bars) {
      if (bar.time < d.points[0].time || !(bar.volume > 0)) continue;
      weighted += ((bar.high + bar.low + bar.close) / 3) * bar.volume;
      volume += bar.volume;
      const point = project({ time: bar.time, price: weighted / volume });
      if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y)) continue;
      if (point.x < -20) { last = point; continue; }
      if (!path && last) path = `M${last.x},${last.y}`;
      path += `${path ? 'L' : 'M'}${point.x},${point.y}`;
      last = point;
      if (point.x > width + 20) break;
    }
    if (path) {
      append(el('path', { d: path, fill: 'none', stroke: color, 'stroke-width': Math.max(12, stroke), 'stroke-opacity': 0, class: 'drawing-hit' }));
      append(el('path', { d: path, fill: 'none', stroke: color, 'stroke-width': stroke, 'stroke-dasharray': dash || '', 'pointer-events': 'none' }));
      label(Math.min(last.x, width - 106), last.y - 8, 'Sabitlenmiş VWAP', color);
    }
    append(el('circle', { cx: a.x, cy: a.y, r: 4, fill: color, class: 'drawing-area' }));
  }
  if (d.type === 'fibonacci') {
    const x1 = d.fibExtendLeft ? Math.min(left, 0) : left;
    const x2 = d.fibExtendRight ? Math.max(right, width) : right;
    const rows = d.levels.map(level => {
      const price = fibPrice(d.points[0].price, d.points[1].price, level, d.reversed, d.fibLog);
      const pos = Number.isFinite(price) && project({ time: d.points[0].time, price });
      return {level, price, pos};
    }).filter(row => Number.isFinite(row.pos?.y)).sort((a,b) => a.pos.y - b.pos.y);
    if (d.fibBackground) {
      for (let index = 1; index < rows.length; index++) {
        const previous = rows[index - 1], current = rows[index];
        append(el('rect', { x: x1, y: previous.pos.y, width: x2 - x1, height: current.pos.y - previous.pos.y,
          fill: d.fibColors?.[current.level] ?? color, 'fill-opacity': d.fibOpacity ?? .12, 'pointer-events': 'none' }));
      }
    }
    let lastLabel = -Infinity;
    for (const {level, price, pos} of rows) {
      // Extensions beyond the swing are visually distinct but use the same
      // numeric label format as the original retracement levels.
      const extension = isExtensionLevel(level);
      const deep = level === .886;
      const levelColor = d.fibColors?.[level] ?? (extension ? '#c792ea' : deep ? '#7fd1c1' : color);
      line(x1, pos.y, x2, pos.y, levelColor, null, dash || (extension ? '8 4' : deep ? '2 4' : undefined));
      const ratio = d.fibFormat === 'none' ? '' : d.fibFormat === 'percent' ? `${Number((level*100).toFixed(6))}%` : String(level);
      const quote = Math.abs(price) >= 1 ? fmt(price) : price.toLocaleString('tr-TR',{maximumSignificantDigits:8});
      const text = [d.fibNotes?.[level], ratio, d.showPrices ? `(${quote})` : ''].filter(Boolean).join('  ');
      const x = d.fibAlign === 'right' ? x2-5 : d.fibAlign === 'center' ? (x1+x2)/2 : x1+5;
      if (text && x2 >= 0 && x1 <= width && style.showLabels) {
        const size = d.fibSize ?? 11;
        // Let the SVG clip out-of-view extensions rather than piling them at the edges.
        const visible = pos.y >= 0 && pos.y <= height;
        const y = visible ? Math.max(size+2, pos.y-5, lastLabel+size+2) : pos.y-5;
        append(el('text', {x, y, fill:levelColor, 'font-size':size, class:'drawing-label',
          'paint-order':'stroke', stroke:'#10141c', 'stroke-width':3,
          'text-anchor': d.fibAlign === 'right' ? 'end' : d.fibAlign === 'center' ? 'middle' : 'start'}, text));
        if (visible) lastLabel = y;
      }
    }
    if (d.fibTrend !== false) line(a.x, a.y, b.x, b.y, color, null, '4 4');
  }
  if (d.type === 'long' || d.type === 'short') {
    const s = stats;
    const { lossColor, profitColor } = style;
    const entryY = a.y, stopY = b.y, targetY = project({ time: d.points[0].time, price: d.target })?.y;
    if (targetY == null) return null;
    // TradingView-style position: flat TP/SL zones, one subtle outer border,
    // labels inside zones, and a live progress fill whose inner texture follows
    // the current price as the candle moves.
    const boxTop = Math.min(stopY, targetY), boxBottom = Math.max(stopY, targetY);
    const currentY = hasLive ? project({ time: d.points[0].time, price: s.current })?.y : null;
    const clampedY = currentY == null ? null : Math.max(boxTop, Math.min(boxBottom, currentY));
    const inside = hasLive && s.current > Math.min(s.stop, s.target) && s.current < Math.max(s.stop, s.target);
    const activeZone = inside && s.phase !== 'entry' ? (s.phase === 'profit' ? 'reward' : 'risk') : '';
    const baseOpacity = Math.max(.08, Math.min(.45, Number(style.fillOpacity) || 0.25));
    const activeOpacity = Math.min(.58, baseOpacity + .1);
    const dynamic = style.dynamicColors;
    const radius = Math.max(0, Math.min(40, Number(style.cornerRadius) || 0));
    const posW = Math.max(1, right - left);
    const posH = Math.max(1, Math.abs(stopY - targetY));
    const clipId = `pos-clip-${d.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24)}`;
    const defs = el('defs', {});
    const clip = el('clipPath', { id: clipId });
    clip.append(el('rect', { x: left, y: boxTop, width: posW, height: posH, rx: radius, ry: radius }));
    defs.append(clip);
    g.append(defs);
    const body = el('g', { 'clip-path': `url(#${clipId})` });
    g.append(body);
    const addBody = node => { body.append(node); return node; };

    for (const [zone, y, zoneColor] of [['risk', stopY, lossColor], ['reward', targetY, profitColor]]) {
      const active = dynamic && zone === activeZone;
      addBody(el('rect', { x: left, y: Math.min(entryY, y), width: posW, height: Math.max(1, Math.abs(entryY - y)),
        fill: zoneColor, 'fill-opacity': active ? activeOpacity : baseOpacity, class: 'drawing-area',
        rx: radius, ry: radius,
        'data-position-zone': zone, 'data-active': String(active) }));
    }
    // Live progress follows current price (last candle close) so the inner
    // texture grows/shrinks as price moves. Color reflects P/L.
    if (hasLive && clampedY != null) {
      const progressColor = s.pl >= 0 ? profitColor : lossColor;
      const progressHeight = Math.abs(clampedY - entryY);
      if (progressHeight >= 1) {
        const progressTop = Math.min(entryY, clampedY);
        addBody(el('rect', { x: left, y: progressTop, width: posW,
          height: progressHeight, fill: progressColor, 'fill-opacity': dynamic ? .18 : .1,
          class: 'drawing-position-progress', 'data-position-progress': s.phase || '',
          'pointer-events': 'none' }));
        const patternId = `pos-fill-${d.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24)}`;
        // Texture follows price movement by anchoring pattern offset to the live edge.
        const pattern = el('pattern', { id: patternId, width: 8, height: 8, patternUnits: 'userSpaceOnUse', patternTransform: `rotate(45) translate(0 ${Math.round(clampedY)})` });
        pattern.append(el('line', { x1: 0, y1: 0, x2: 0, y2: 8, stroke: progressColor, 'stroke-width': 1.5, 'stroke-opacity': dynamic ? .32 : .22 }));
        defs.append(pattern);
        addBody(el('rect', { x: left, y: progressTop, width: posW,
          height: progressHeight, fill: `url(#${patternId})`, 'fill-opacity': 1,
          class: 'drawing-position-progress-texture', 'pointer-events': 'none' }));
        if (inside && progressHeight >= 18) {
          addBody(el('line', { x1: left, y1: clampedY, x2: right, y2: clampedY,
            stroke: progressColor, 'stroke-width': 1, 'stroke-opacity': .5, 'pointer-events': 'none' }));
        }
        if (style.showLabels && progressHeight >= 30) {
          const labelY = clampedY + Math.sign(entryY - clampedY) * 15;
          append(el('text', { x: right - 8, y: labelY, 'text-anchor': 'end',
            fill: progressColor, 'font-size': 11, 'font-weight': 600, 'paint-order': 'stroke',
            stroke: '#10141c', 'stroke-width': 3, class: 'drawing-position-live-label', 'pointer-events': 'none' },
            `${s.pl >= 0 ? '+' : ''}%${s.plPercent.toFixed(2)}`));
        }
      }
    }
    // Outer border sits above clipped body for clean rounded corners.
    append(el('rect', { x: left, y: boxTop, width: posW, height: posH,
      fill: 'none', stroke: '#8b93a7', 'stroke-width': 1, 'stroke-opacity': .55,
      rx: radius, ry: radius, 'pointer-events': 'none' }));
    line(left, entryY, right, entryY, color, 'entry'); line(left, stopY, right, stopY, lossColor, 'stop');
    line(left, targetY, right, targetY, profitColor, 'target');
    const zoneText = (edgeY, text) => {
      if (!style.showLabels || Math.abs(edgeY - entryY) < 26) return;
      const y = edgeY + Math.sign(entryY - edgeY) * 15;
      append(el('text', { x: right - 8, y, 'text-anchor': 'end', fill: '#d9deea', 'font-size': 11,
        'paint-order': 'stroke', stroke: '#10141c', 'stroke-width': 3, class: 'drawing-label' }, text));
    };
    zoneText(targetY, `TP ${fmt(s.target)} · +%${s.gainPercent.toFixed(2)}`);
    zoneText(stopY, `SL ${fmt(s.stop)} · −%${s.riskPercent.toFixed(2)}`);
    if (style.showLabels && right - left >= 200 && Math.abs(targetY - entryY) >= 20) {
      const dir = Math.sign(targetY - entryY) || -1;
      append(el('text', { x: left + 8, y: entryY + dir * 15, fill: '#d9deea', 'font-size': 11,
        'paint-order': 'stroke', stroke: '#10141c', 'stroke-width': 3, class: 'drawing-label' },
        `${d.type === 'long' ? 'Long' : 'Short'} · ${fmt(s.entry)} · R/R 1:${s.rr.toFixed(2)}`));
    }
    if (hasLive && currentY != null && currentY >= boxTop && currentY <= boxBottom) {
      append(el('line', { x1: left, y1: currentY, x2: right, y2: currentY,
        stroke: '#f0f3fa', 'stroke-width': 1, 'stroke-dasharray': '6 4', 'stroke-opacity': .9,
        class: 'drawing-position-live', 'pointer-events': 'none' }));
      append(el('rect', { x: right - 2, y: currentY - 7, width: 4, height: 14, rx: 2, ry: 2,
        fill: s.pl >= 0 ? profitColor : lossColor, 'fill-opacity': .95, 'pointer-events': 'none' }));
    }
    append(el('title', {}, 'Yalnızca analiz · emir açılmaz'));
  }
  if (d.type === 'text') {
    const size = d.fontSize || 14;
    d.text.split('\n').forEach((text, i) => label(a.x, a.y + i * (size + 3), text, d.textColor || color, size));
  }
  if (d.type === 'label') {
    const size = d.fontSize || 14;
    const lines = d.text.split('\n');
    const w = Math.max(...lines.map(t => t.length)) * size * .62 + 12;
    const h = lines.length * (size + 3) + 8;
    rect(a.x - 4, a.y - size - 2, w, h, style.fillColor, style.fillOpacity, style.cornerRadius, color);
    lines.forEach((text, i) => label(a.x + 2, a.y + i * (size + 3), text, d.textColor || color, size));
  }
  if (d.type === 'arrow') {
    line(a.x, a.y, b.x, b.y);
    const ang = Math.atan2(b.y - a.y, b.x - a.x), sz = 10 + d.width * 2;
    const p1 = { x: b.x - sz * Math.cos(ang - .45), y: b.y - sz * Math.sin(ang - .45) };
    const p2 = { x: b.x - sz * Math.cos(ang + .45), y: b.y - sz * Math.sin(ang + .45) };
    append(el('polygon', { points: `${b.x},${b.y} ${p1.x},${p1.y} ${p2.x},${p2.y}`, fill: color, 'pointer-events': 'none' }));
    userText();
  }
  if (d.type === 'brush') {
    const pts = d.points.map(project).filter(Boolean);
    if (pts.length >= 2) {
      const path = pts.map((p, i) => `${i ? 'L' : 'M'}${p.x},${p.y}`).join(' ');
      // Wide invisible hit path so freehand strokes can be click-selected and deleted.
      append(el('path', { d: path, fill: 'none', stroke: color, 'stroke-width': Math.max(14, stroke), 'stroke-opacity': 0,
        'stroke-linecap': 'round', 'stroke-linejoin': 'round', class: 'drawing-hit' }));
      append(el('path', { d: path, fill: 'none', stroke: color, 'stroke-width': stroke, 'stroke-opacity': style.strokeOpacity, 'stroke-linecap': 'round', 'stroke-linejoin': 'round',
        ...(dash ? { 'stroke-dasharray': dash } : {}), 'pointer-events': 'none' }));
    }
  }
  if (d.type === 'ruler') {
    rect(left, top, right - left, bottom - top, style.fillColor, style.fillOpacity, style.cornerRadius, color);
    line(a.x, a.y, b.x, b.y);
    const diff = d.points[1].price - d.points[0].price;
    const hours = Math.abs(d.points[1].time - d.points[0].time) / 3600;
    label(left + 5, top - 8, `${diff >= 0 ? '+' : ''}${fmt(diff)} (${(diff / d.points[0].price * 100).toFixed(2)}%) · ${hours.toFixed(2)} saat`);
  }
  // Invisible text-entry area at the line's top-right end (no button, no
  // glyph): a single click there opens the Metin editor. Rendered before
  // the selection handles so the visible endpoint handle keeps its centre.
  if (!draft && !d.locked && !d.text && ['trend', 'ray', 'horizontal', 'vertical', 'arrow'].includes(d.type)) {
    const spot = d.type === 'horizontal' ? { x: width - 10, y: a.y }
      : d.type === 'vertical' ? { x: a.x + 8, y: 38 }
      : topRightEnd();
    append(el('circle', { cx: spot.x, cy: spot.y, r: 15, fill: '#ffffff', 'fill-opacity': 0,
      stroke: 'none', 'data-handle': 'text', role: 'img', 'aria-label': 'Yazı ekle',
      class: 'drawing-text-hit' }));
    append(el('title', {}, 'Yazı eklemek için tıklayın'));
  }
  if (selected && !d.locked && !draft && showHandles) {
    function handle(x, y, name) {
      append(el('circle', { cx: x, cy: y, r: 6, fill: '#10141c', stroke: '#c3d0ff', 'stroke-width': 2, 'data-handle': name,
        role: 'img', 'aria-label': 'Çizim tutamacı ' + name, class: 'drawing-handle' }));
    }
    if (d.type === 'brush') { handle(a.x, a.y, 'p0'); handle(p[p.length - 1].x, p[p.length - 1].y, 'p' + (p.length - 1)); }
    else if (!['long', 'short', 'horizontal'].includes(d.type)) p.forEach((point, i) => handle(point.x, point.y, 'p' + i));
    if (d.type === 'horizontal') handle(7, a.y, 'p0');

    if (d.type === 'rectangle') {
      const midX = (a.x + b.x) / 2, midY = (a.y + b.y) / 2;
      handle(a.x, b.y, 'r01'); handle(b.x, a.y, 'r10');
      handle(a.x, midY, 'r0-'); handle(b.x, midY, 'r1-');
      handle(midX, a.y, 'r-0'); handle(midX, b.y, 'r-1');
    }
    if (['long', 'short'].includes(d.type)) {
      handle(left, a.y, 'entry'); handle(left, b.y, 'stop');
      handle(left, project({ time: d.points[0].time, price: d.target }).y, 'target');
      handle(right, a.y, 'width');
    }
  }
  if (d.locked && selected) label(a.x + 8, a.y - 16, '🔒 Kilitli');
  return g;
}
