// Canonical 1600x1000 after-chart renderer for OKX altcoin 0.382 outcomes.
// Product owner rules (2026-12-31):
// - NO brush, freehand curve, arrowhead or circles on after charts (brush covered TP).
// - Style B (chosen by owner): neutral dark-gray TP base (#313131) and maroon stop base (#3C171A),
//   a straight dashed path from the entry candle to the TP/STOP hit candle, and a rectangular band
//   along that path whose color transitions to green (TP) or red (STOP) toward the outcome.
// - TP / STOP / ENTRY right-side pills stay price-aligned (connectors if displaced) and never overlap.

const esc = value => String(value).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[ch]));
const trNum = s => String(s).replace('.', ',');
const clock = at => new Date(at + 10800000).toISOString().slice(5, 16).replace('T', ' ');

export function altcoinPriceDigits(price) {
  const a = Math.abs(price);
  return a >= 10 ? 2 : a >= 1 ? 4 : a >= 0.01 ? 5 : 6;
}

// Screen y grows downward: sort ascending by y (highest price first).
// Two forward/backward passes keep >= minGap separation and stay inside [top, bottom].
export function layoutResultTags(levels, y, minGap = 46, top = 24, bottom = 920) {
  const tags = [
    { key: 'tp', label: 'TP', price: levels.tp, color: '#26a69a', badge: '#1d8a72' },
    { key: 'entry', label: 'ENTRY', price: levels.entry, color: '#9aa0a8', badge: '#6f737b' },
    { key: 'stop', label: 'STOP', price: levels.stop, color: '#ef5350', badge: '#d8394b' },
  ].map(t => ({ ...t, y: y(t.price), cy: y(t.price) })).sort((a, b) => a.y - b.y);
  let floor = top - minGap;
  for (const t of tags) floor = t.cy = Math.max(t.y, floor + minGap);
  let ceiling = bottom + minGap;
  for (let i = tags.length - 1; i >= 0; i--) ceiling = tags[i].cy = Math.min(tags[i].cy, ceiling - minGap);
  return tags;
}

export function buildAltcoinResultModel({ receipt, outcome, bars, digits }) {
  const { symbol, dir, entry, stop, tp, signalAt, messageId } = receipt;
  if (!['tp', 'stop'].includes(outcome?.state)) throw new Error(`no confirmed outcome: ${outcome?.state}`);
  if (!Number.isFinite(outcome.entryAt) || !Number.isFinite(outcome.at)) throw new Error('outcome timestamps missing');
  const eIdx = bars.findIndex(b => b.at === outcome.entryAt);
  const hIdx = bars.findIndex(b => b.at === outcome.at);
  if (eIdx < 0 || hIdx < 0 || hIdx < eIdx) throw new Error('entry/hit bar missing in window data');
  // Fixed 136-slot grid so the hit candle and path never sit on the right axis / TP pill.
  const wStart = Math.max(0, Math.min(hIdx - 124, eIdx - 4));
  const wEnd = Math.min(bars.length - 1, wStart + 135);
  const data = bars.slice(wStart, wEnd + 1);
  const ePos = eIdx - wStart, hPos = hIdx - wStart;
  const hitLevel = outcome.state === 'tp' ? tp : stop;
  const risk = Math.abs(entry - stop);
  const rr = outcome.state === 'tp' ? Math.abs(tp - entry) / risk : -1;
  const dec = digits ?? altcoinPriceDigits(entry);
  const fmt = p => trNum(Number(p).toFixed(dec));

  const vals = data.flatMap(b => [b.h, b.l]).concat([entry, stop, tp]);
  const rawHi = Math.max(...vals), rawLo = Math.min(...vals);
  const pad = Math.max((rawHi - rawLo) * 0.08, rawLo * 1e-6);
  const hi = rawHi + pad, lo = rawLo - pad, range = hi - lo;
  const L = 20, R = 1380, T = 96, B = 914;
  const x = i => L + i * 10; // max i=135 -> 1370, always clear of R=1380
  const y = v => B - (v - lo) * (B - T) / range;

  const mag = Math.pow(10, Math.floor(Math.log10(range / 22)));
  const step = [1, 2, 2.5, 5, 10].map(m => m * mag).find(v => v * (B - T) / range >= 38) ?? 10 * mag;
  const stepDec = [0, 1, 2, 3, 4, 5, 6, 7, 8].find(d => Math.abs(step * 10 ** d - Math.round(step * 10 ** d)) < 1e-6) ?? dec;
  const fmtAxis = p => trNum(p.toFixed(Math.max(dec, stepDec)));

  const tags = layoutResultTags({ entry, stop, tp }, y);
  const levelTicks = [];
  for (let p = Math.ceil(lo / step) * step; p <= hi; p += step) {
    if (tags.every(t => Math.abs(y(p) - t.cy) >= 32)) levelTicks.push({ price: p, y: y(p), label: fmtAxis(p) });
  }

  const axisLabels = [...tags.map(t => t.cy), ...levelTicks.map(t => t.y)].sort((a, b) => a - b);
  const minGap = axisLabels.length > 1
    ? Math.min(...axisLabels.slice(1).map((v, i) => v - axisLabels[i]))
    : 999;

  const boxX = x(ePos);
  const pathStart = [boxX, y(entry)];
  const pathEnd = hPos > ePos ? [x(hPos), y(hitLevel)] : [boxX + 16, y(hitLevel)];
  const bandLeft = boxX;
  const bandWidth = Math.max(8, pathEnd[0] - boxX);
  const bandTop = Math.min(y(entry), y(hitLevel));
  const bandHeight = Math.abs(y(hitLevel) - y(entry));

  const rrText = (rr >= 0 ? '+' : '−') + Math.abs(rr).toFixed(2).replace('.', ',');
  return {
    symbol, dir, entry, stop, tp, signalAt, messageId,
    outcome: outcome.state, hitAt: outcome.at, entryAt: outcome.entryAt,
    rr, rrText, digits: dec, fmt, fmtAxis,
    data, ePos, hPos, eIdx, hIdx, boxX, pathStart, pathEnd, bandLeft, bandWidth, bandTop, bandHeight,
    tags, levelTicks, L, R, T, B, hi, lo, range, step, x, y, minGap, clock: clock(outcome.at),
  };
}

export function renderAltcoinResultSvg(model) {
  const m = model;
  const { x, y, data } = m;
  const isTp = m.outcome === 'tp';
  const accent = isTp ? '#26a69a' : '#ef5350';
  const dirWord = m.dir === 'long' ? 'Long' : 'Short';
  const boxX = m.boxX.toFixed(1), boxW = (1380 - m.boxX).toFixed(1);
  const stopTop = Math.min(y(m.entry), y(m.stop)), stopH = Math.abs(y(m.stop) - y(m.entry));
  const tpTop = Math.min(y(m.entry), y(m.tp)), tpH = Math.abs(y(m.tp) - y(m.entry));
  const parts = [];

  parts.push(`<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="1000">`);
  parts.push(`<defs>
    <linearGradient id="bandShift" gradientUnits="userSpaceOnUse" x1="${m.bandLeft.toFixed(1)}" y1="0" x2="${(m.bandLeft + m.bandWidth).toFixed(1)}" y2="0">
      <stop offset="0" stop-color="${accent}" stop-opacity="0.05"/>
      <stop offset="0.55" stop-color="${accent}" stop-opacity="0.20"/>
      <stop offset="1" stop-color="${accent}" stop-opacity="0.46"/>
    </linearGradient>
    <linearGradient id="pathStroke" gradientUnits="userSpaceOnUse" x1="${m.pathStart[0].toFixed(1)}" y1="${m.pathStart[1].toFixed(1)}" x2="${m.pathEnd[0].toFixed(1)}" y2="${m.pathEnd[1].toFixed(1)}">
      <stop offset="0" stop-color="#b5b9c2" stop-opacity=".85"/>
      <stop offset=".45" stop-color="${isTp ? '#5ccfa4' : '#e8757d'}"/>
      <stop offset="1" stop-color="${isTp ? '#2fd3a5' : '#ff5d6c'}"/>
    </linearGradient>
  </defs>`);
  parts.push(`<rect x="0" y="0" width="1600" height="1000" fill="#0e0e0e"/>`);
  parts.push(`<text x="20" y="36" font-family="Inter" font-size="25" fill="#eeeeee">${esc(`${m.symbol} Perpetual · 15M · OKX`)}</text>`);
  parts.push(`<text x="20" y="68" font-family="Inter" font-size="21" font-weight="600" fill="${accent}">${esc(`${dirWord} · ${isTp ? 'TP oldu' : 'STOP oldu'} · ${m.rrText}R · ${clock(m.hitAt)} TSİ`)}</text>`);
  parts.push(`<text x="20" y="92" font-family="Inter" font-size="15" fill="#9e9e9e">${esc(`Paylaşım: ${clock(m.signalAt)} TSİ · Giriş: ${clock(m.entryAt)} TSİ · Orijinal mesaja cevap: #${m.messageId}`)}</text>`);
  parts.push(`<rect x="1380" y="0" width="1" height="944" fill="#2e2e2e"/><rect x="0" y="944" width="1381" height="1" fill="#2e2e2e"/>`);

  // Position zones (neutral gray target base, maroon stop base) behind candles.
  parts.push(`<rect x="${boxX}" y="${stopTop.toFixed(1)}" width="${boxW}" height="${stopH.toFixed(1)}" fill="#3C171A"/>`);
  parts.push(`<rect x="${boxX}" y="${tpTop.toFixed(1)}" width="${boxW}" height="${tpH.toFixed(1)}" fill="#313131"/>`);
  // Color-shift band from entry candle to outcome candle (behind candles so candles stay crisp).
  parts.push(`<rect data-path-band="1" x="${m.bandLeft.toFixed(1)}" y="${m.bandTop.toFixed(1)}" width="${m.bandWidth.toFixed(1)}" height="${m.bandHeight.toFixed(1)}" fill="url(#bandShift)"/>`);

  // Right axis numeric labels (clear of pills).
  for (const t of m.levelTicks) {
    parts.push(`<text x="1590" y="${(t.y + 6).toFixed(1)}" text-anchor="end" font-family="Inter" font-size="18" fill="#a8a8a8">${esc(t.label)}</text>`);
  }

  // Time labels along bottom (Europe/Istanbul).
  for (let i = 0; i < data.length; i++) {
    const d = new Date(data[i].at + 10800000);
    if (d.getUTCMinutes() === 0 && d.getUTCHours() % 3 === 0) {
      const label = d.getUTCHours() ? `${String(d.getUTCHours()).padStart(2, '0')}:00` : String(d.getUTCDate());
      parts.push(`<text x="${x(i).toFixed(1)}" y="976" text-anchor="middle" font-family="Inter" font-size="16" fill="${d.getUTCHours() ? '#b0b0b0' : '#ffffff'}">${label}</text>`);
    }
  }

  // Monochrome candles (matches reference and before charts).
  for (let i = 0; i < data.length; i++) {
    const b = data[i], c = b.c >= b.o ? '#c4c4c8' : '#696970', xx = x(i);
    parts.push(`<path d="M${xx.toFixed(1)} ${y(b.h).toFixed(1)} V${y(b.l).toFixed(1)}" stroke="${c}" stroke-width="1.3"/>`);
    parts.push(`<rect x="${(xx - 3.8).toFixed(1)}" y="${y(Math.max(b.o, b.c)).toFixed(1)}" width="7.6" height="${Math.max(1.5, Math.abs(y(b.c) - y(b.o))).toFixed(1)}" fill="${c}"/>`);
  }

  // Exact level lines across the box to the axis.
  parts.push(`<path d="M${boxX} ${y(m.stop).toFixed(1)} H1380" stroke="#d8394b" stroke-width="1.6"/>`);
  parts.push(`<path d="M${boxX} ${y(m.tp).toFixed(1)} H1380" stroke="#26a69a" stroke-width="1.8"/>`);
  parts.push(`<path d="M${boxX} ${y(m.entry).toFixed(1)} H1380" stroke="#808080" stroke-width="1.3"/>`);

  // Straight dashed path with color-shift gradient from entry to exact TP/STOP level. No brush, no arrow.
  const [x1, y1] = m.pathStart, [x2, y2] = m.pathEnd;
  parts.push(`<path data-path-line="1" d="M${x1.toFixed(1)} ${y1.toFixed(1)} L${x2.toFixed(1)} ${y2.toFixed(1)}" fill="none" stroke="url(#pathStroke)" stroke-width="3" stroke-dasharray="8 5" stroke-linecap="butt"/>`);

  // Right-side price pills: sorted, non-overlapping, connector to exact level when displaced.
  for (const t of m.tags) {
    if (Math.abs(t.cy - t.y) > 1) {
      parts.push(`<path d="M1378 ${t.y.toFixed(1)} L1384 ${t.cy.toFixed(1)}" stroke="${t.color}" stroke-width="1.4"/>`);
    }
    parts.push(`<rect data-price-tag="${t.label}" x="1382" y="${(t.cy - 17).toFixed(1)}" width="218" height="34" rx="2" fill="${t.badge}"/>`);
    parts.push(`<text x="1392" y="${(t.cy + 6).toFixed(1)}" font-family="Inter" font-size="15" font-weight="600" fill="#ffffff">${t.label}</text>`);
    parts.push(`<text x="1592" y="${(t.cy + 7).toFixed(1)}" text-anchor="end" font-family="Inter" font-size="21" font-weight="600" fill="#ffffff">${esc(m.fmt(t.price))}</text>`);
  }

  parts.push(`<text x="1590" y="982" text-anchor="end" font-family="Inter" font-size="14" font-weight="600" fill="#8c8c8c">ALFA CHARTS</text>`);
  parts.push('</svg>');
  return parts.join('');
}
