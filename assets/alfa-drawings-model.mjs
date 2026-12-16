// Drawing documents contain only UTC epoch seconds and market prices, never pixels.
// LEVELS is the original retracement set and stays frozen for old documents.
export const LEVELS = Object.freeze([0, .236, .382, .5, .618, .705, .786, 1]);
// Deep retracement and extension levels are appended only to new drawings so
// previously saved documents keep their exact level list and rendering.
export const EXTENSION_LEVELS = Object.freeze([.886, 1.272, 1.618, 2.618]);
export const FIB_LEVELS = Object.freeze([...LEVELS, ...EXTENSION_LEVELS].sort((a, b) => a - b));
export const isExtensionLevel = level => Number.isFinite(level) && level > 1;
export const TOOLS = Object.freeze({
  cursor: ['⌖', 'İmleç / Crosshair'], horizontal: ['━', 'Horizontal Line'],
  vertical: ['┃', 'Vertical Line'], trend: ['╱', 'Trend Line'], ray: ['↗', 'Ray'],
  rectangle: ['▭', 'Rectangle'], fibonacci: ['≋', 'Fibonacci Retracement'],
  long: ['L', 'Long Position'], short: ['S', 'Short Position'],
  text: ['T', 'Text'], label: ['🏷', 'Label'], arrow: ['➤', 'Arrow'], brush: ['🖌', 'Brush / Freehand'], ruler: ['↔', 'Ruler / Price Range'], delete: ['⌫', 'Delete Drawing'],
  profile: ['▤', 'Fixed Range Volume Profile'], anchoredVwap: ['∿', 'Anchored VWAP']
});
const TYPES = Object.keys(TOOLS).filter(t => !['cursor', 'delete'].includes(t));
export const clone = value => structuredClone(value);
export const emptyDocument = () => ({ version: 1, drawings: [], templates: [] });
export function fibPrice(a, b, level, reversed = false, logarithmic = false) {
  // 0 = second anchor, 1 = first anchor (retracement from the swing end).
  if (logarithmic && a > 0 && b > 0 && level !== 0 && level !== 1) {
    return Math.exp(fibPrice(Math.log(a), Math.log(b), level, reversed));
  }
  return reversed ? a + (b - a) * level : b + (a - b) * level;
}
// Optional style fields stay optional on disk so documents saved before this
// release keep loading. normalizeStyle() supplies the visual defaults.
export const STYLE_FIELDS = Object.freeze(['color', 'width', 'lineStyle', 'strokeOpacity', 'fillColor', 'fillOpacity', 'cornerRadius', 'dynamicColors', 'profitColor', 'lossColor', 'showLabels']);
export const STYLE_DEFAULTS = Object.freeze({
  color: '#2962ff', width: 1, lineStyle: 'solid', strokeOpacity: 1, fillColor: '#2962ff', fillOpacity: 0.25,
  cornerRadius: 0, dynamicColors: false, profitColor: '#26c89c', lossColor: '#ef6677', showLabels: true
});
export function normalizeStyle(d = {}) {
  const out = { ...STYLE_DEFAULTS };
  for (const key of STYLE_FIELDS) if (d[key] != null) out[key] = d[key];
  return out;
}
export function positionStats(d, currentPrice) {
  const entry = d.points[0].price, stop = d.points[1].price, target = d.target;
  const sign = d.type === 'long' ? 1 : -1;
  const risk = (entry - stop) * sign, reward = (target - entry) * sign;
  const stats = { entry, stop, target, risk, reward, rr: reward / risk, riskPercent: risk / entry * 100, gainPercent: reward / entry * 100,
    valid: [entry, stop, target, risk, reward].every(Number.isFinite) && risk > 0 && reward > 0 && Math.min(entry, stop, target) > 0 };
  // Advanced risk fields are optional. Derive the missing side of the
  // risk/position-size pair so a user can plan from either input.
  if (Number.isFinite(d.riskAmount) && d.riskAmount >= 0 && Math.abs(risk) > 0) {
    stats.riskAmount = d.riskAmount;
    stats.positionSize = d.riskAmount / Math.abs(risk);
  }
  if (Number.isFinite(d.positionSize) && d.positionSize >= 0) {
    stats.positionSize = d.positionSize;
    stats.riskAmount = d.positionSize * Math.abs(risk);
  }
  if (Number.isFinite(d.accountRiskPercent) && d.accountRiskPercent >= 0) {
    stats.accountRiskPercent = d.accountRiskPercent;
  }
  if (Number.isFinite(currentPrice)) {
    stats.current = currentPrice;
    stats.pl = (currentPrice - entry) * sign;
    stats.plPercent = stats.pl / entry * 100;
    stats.phase = currentPrice >= target && sign > 0 || currentPrice <= target && sign < 0 ? 'target'
      : currentPrice <= stop && sign > 0 || currentPrice >= stop && sign < 0 ? 'stop'
        : currentPrice > entry && sign > 0 || currentPrice < entry && sign < 0 ? 'profit'
          : currentPrice < entry && sign > 0 || currentPrice > entry && sign < 0 ? 'loss' : 'entry';
  }
  return stats;
}
export function makeDrawing(type, points, template) {
  if (!TYPES.includes(type)) throw new Error('Geçersiz araç');
  const d = { id: crypto.randomUUID(), type, points: clone(points), ...STYLE_DEFAULTS, hidden: false, locked: false };
  if (type === 'fibonacci') Object.assign(d, { levels: [...FIB_LEVELS], reversed: false, showPrices: true }, clone(template || {}));
  if (type === 'text' || type === 'label') { d.text = type === 'label' ? 'Etiket' : 'Metin'; d.fontSize = 14; }
  if (type === 'long' || type === 'short') {
    d.dynamicColors = true;
    const entry = points[0].price;
    const sign = type === 'long' ? 1 : -1;
    // Keep the user's stop distance instead of silently clamping it. A tiny
    // floor only avoids a zero-width risk band on coincident anchors.
    const rawRisk = Math.abs(entry - points[1].price);
    const risk = rawRisk > 0 ? rawRisk : entry * .001;
    d.points[1].price = entry - sign * risk;
    d.target = entry + sign * risk * 2.5;
  }
  return d;
}
export function validDrawing(d) {
  if (!d || typeof d.id !== 'string' || d.id.length > 100 || !TYPES.includes(d.type) ||
      !Array.isArray(d.points) || (d.type === 'brush' ? (d.points.length < 2 || d.points.length > 2000) : d.points.length !== (['horizontal', 'vertical', 'text', 'label', 'anchoredVwap'].includes(d.type) ? 1 : 2)) ||
      !d.points.every(p => p && Number.isFinite(p.time) && p.time > 0 && Number.isFinite(p.price) && p.price > 0) ||
      !/^#[0-9a-f]{6}$/i.test(d.color) || !Number.isFinite(d.width) || d.width < 1 || d.width > 6 ||
      typeof d.hidden !== 'boolean' || typeof d.locked !== 'boolean') return false;
  const style = normalizeStyle(d);
  if (!['solid', 'dashed', 'dotted'].includes(style.lineStyle) ||
      !/^#[0-9a-f]{6}$/i.test(style.fillColor) || !/^#[0-9a-f]{6}$/i.test(style.profitColor) || !/^#[0-9a-f]{6}$/i.test(style.lossColor) ||
      !Number.isFinite(style.fillOpacity) || style.fillOpacity < 0 || style.fillOpacity > 1 ||
      !Number.isFinite(style.strokeOpacity) || style.strokeOpacity < 0 || style.strokeOpacity > 1 ||
      !Number.isFinite(style.cornerRadius) || style.cornerRadius < 0 || style.cornerRadius > 40 ||
      typeof style.dynamicColors !== 'boolean' || typeof style.showLabels !== 'boolean') return false;
  if (d.name != null && (typeof d.name !== 'string' || d.name.length > 80)) return false;
  if (d.group != null && (typeof d.group !== 'string' || !d.group.trim() || d.group.length > 60)) return false;
  if (['text', 'label'].includes(d.type) && (typeof d.text !== 'string' || d.text.length > 500 ||
    !Number.isFinite(d.fontSize ?? 14) || (d.fontSize ?? 14) < 8 || (d.fontSize ?? 14) > 48)) return false;
  if (['rectangle', 'trend', 'ray', 'horizontal', 'vertical', 'arrow'].includes(d.type) && d.text != null && (typeof d.text !== 'string' || d.text.length > 500 ||
    !Number.isFinite(d.fontSize ?? 14) || (d.fontSize ?? 14) < 8 || (d.fontSize ?? 14) > 48)) return false;
  if (d.textColor != null && !/^#[0-9a-f]{6}$/i.test(d.textColor)) return false;
  if (d.type === 'fibonacci' && (!Array.isArray(d.levels) || !d.levels.length || d.levels.length > 30 ||
    !d.levels.every(n => Number.isFinite(n) && Math.abs(n) <= 20) || typeof d.reversed !== 'boolean' || typeof d.showPrices !== 'boolean' ||
    (d.fibTrend != null && typeof d.fibTrend !== 'boolean') ||
    (d.fibBackground != null && typeof d.fibBackground !== 'boolean') ||
    ['fibLog', 'fibExtendLeft', 'fibExtendRight'].some(key => d[key] != null && typeof d[key] !== 'boolean') ||
    (d.fibFormat != null && !['value','percent','none'].includes(d.fibFormat)) ||
    (d.fibAlign != null && !['left','center','right'].includes(d.fibAlign)) ||
    (d.fibOpacity != null && (!Number.isFinite(d.fibOpacity) || d.fibOpacity < 0 || d.fibOpacity > 1)) ||
    (d.fibSize != null && (!Number.isInteger(d.fibSize) || d.fibSize < 8 || d.fibSize > 24)) ||
    (d.fibIntervals != null && (!Array.isArray(d.fibIntervals) || d.fibIntervals.length > 4 ||
      d.fibIntervals.some(unit => !['m','h','d','w'].includes(unit)))) ||
    (d.fibNotes != null && (typeof d.fibNotes !== 'object' || Array.isArray(d.fibNotes) ||
      Object.entries(d.fibNotes).some(([level, note]) => !d.levels.includes(Number(level)) || typeof note !== 'string' || note.length > 40))) ||
    (d.fibColors != null && (typeof d.fibColors !== 'object' || Array.isArray(d.fibColors) ||
      Object.entries(d.fibColors).some(([level, color]) => !d.levels.includes(Number(level)) || !/^#[0-9a-f]{6}$/i.test(color)))))) return false;
  if (['long', 'short'].includes(d.type)) {
    if (!positionStats(d).valid) return false;
    const sign = d.type === 'long' ? 1 : -1;
    const entry = d.points[0].price, stop = d.points[1].price, target = d.target;
    // Explicitly reject wrong-side or coincident stop/target levels.
    if (sign > 0 && !(stop < entry && target > entry)) return false;
    if (sign < 0 && !(stop > entry && target < entry)) return false;
    for (const key of ['riskAmount', 'positionSize', 'accountRiskPercent']) {
      if (d[key] != null && (!Number.isFinite(d[key]) || d[key] < 0)) return false;
    }
  }
  return true;
}
// Drawing templates carry the source tool in `type` (legacy Fibonacci
// templates have no type and stay Fibonacci). Only style keys travel in a
// template — never geometry, points or text content.
export const templateType = t => t?.type ?? 'fibonacci';
const TEMPLATE_TEXT_TYPES = ['text', 'label', 'rectangle', 'trend', 'ray', 'horizontal', 'vertical', 'arrow'];
const FIB_FIELDS = ['levels', 'reversed', 'showPrices', 'fibColors', 'fibTrend', 'fibBackground',
  'fibExtendLeft', 'fibExtendRight', 'fibLog', 'fibFormat', 'fibAlign', 'fibSize', 'fibOpacity', 'fibIntervals', 'fibNotes'];
export function drawingStyleOf(d) {
  const keys = [...STYLE_FIELDS];
  if (d.type === 'fibonacci') keys.push(...FIB_FIELDS);
  if (TEMPLATE_TEXT_TYPES.includes(d.type)) keys.push('fontSize', 'textColor');
  return Object.fromEntries(keys.filter(k => d[k] != null).map(k => [k, clone(d[k])]));
}
export function applyTemplateStyle(d, style = {}) {
  const next = clone(d);
  if (d.type === 'fibonacci' && style.levels && !style.fibColors) delete next.fibColors;
  if (d.type === 'fibonacci' && style.levels && !style.fibNotes) delete next.fibNotes;
  for (const [key, value] of Object.entries(clone(style))) {
    if (STYLE_FIELDS.includes(key)) next[key] = value;
    else if (d.type === 'fibonacci' && FIB_FIELDS.includes(key)) next[key] = value;
    else if (TEMPLATE_TEXT_TYPES.includes(d.type) && ['fontSize', 'textColor'].includes(key)) next[key] = value;
  }
  return next;
}
export function validateDocument(doc) {
  if (!doc || doc.version !== 1 || !Array.isArray(doc.drawings) || doc.drawings.length > 300 ||
    !doc.drawings.every(validDrawing) || new Set(doc.drawings.map(d => d.id)).size !== doc.drawings.length ||
    !Array.isArray(doc.templates) || doc.templates.length > 30) throw new Error('Çizim belgesi doğrulanamadı');
  for (const t of doc.templates) {
    const type = templateType(t);
    const probePoints = ['horizontal', 'vertical', 'text', 'label', 'anchoredVwap'].includes(type)
      ? [{ time: 1, price: 10 }]
      : ['long', 'short'].includes(type) ? [{ time: 1, price: 10 }, { time: 2, price: 9 }]
      : [{ time: 1, price: 10 }, { time: 2, price: 12 }];
    if (!t || !TYPES.includes(type) || typeof t.name !== 'string' || !t.name.trim() || t.name.length > 60 || !t.style || typeof t.style !== 'object' ||
      Object.keys(t.style).some(k => ![...STYLE_FIELDS, ...FIB_FIELDS, 'fontSize', 'textColor'].includes(k)) ||
      !validDrawing(applyTemplateStyle(makeDrawing(type, probePoints), t.style))) {
      throw new Error('Geçersiz çizim şablonu');
    }
  }
  return clone(doc);
}
export function timeToLogical(time, bars, step) {
  if (!bars.length) return null;
  if (time <= bars[0].time) return (time - bars[0].time) / step;
  const last = bars.length - 1;
  if (time >= bars[last].time) return last + (time - bars[last].time) / step;
  let lo = 0, hi = last;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (bars[m].time <= time) lo = m; else hi = m; }
  return lo + (time - bars[lo].time) / (bars[hi].time - bars[lo].time);
}
export function logicalToTime(logical, bars, step) {
  if (!bars.length) return null;
  const last = bars.length - 1;
  if (logical <= 0) return bars[0].time + logical * step;
  if (logical >= last) return bars[last].time + (logical - last) * step;
  const i = Math.floor(logical);
  return bars[i].time + (logical - i) * (bars[i + 1].time - bars[i].time);
}
// LWC 5.0.9's public logicalToCoordinate accepts integers only (fractional -> 0).
// Never feed fractional indices to it: interpolate between integer bar centers.
export function logicalToPixel(logical, coordinateOfInteger) {
  const i = Math.floor(logical), a = coordinateOfInteger(i), b = coordinateOfInteger(i + 1);
  return a == null || b == null ? null : a + (logical - i) * (b - a);
}
export function pixelToLogical(x, coordinateOfInteger) {
  const a = coordinateOfInteger(0), b = coordinateOfInteger(1);
  return a == null || b == null || a === b ? null : (x - a) / (b - a);
}
export function translateSelection(doc, ids, dt, dp) {
  if (!Number.isFinite(dt) || !Number.isFinite(dp)) throw new Error('Geçersiz taşıma');
  const selected = new Set(ids), next = clone(doc);
  for (const d of next.drawings) if (selected.has(d.id) && !d.locked) {
    d.points = d.points.map(p => ({ time: p.time + dt, price: p.price + dp }));
    if (['long', 'short'].includes(d.type)) d.target += dp;
    if (!validDrawing(d)) throw new Error('Seçim grafik sınırlarının dışına taşınamaz');
  }
  return next;
}
export class DrawingHistory {
  constructor(doc = emptyDocument()) { this.reset(doc); }
  reset(doc) { this.doc = validateDocument(doc); this.past = []; this.future = []; }
  commit(next) {
    const clean = validateDocument(next);
    if (JSON.stringify(clean) === JSON.stringify(this.doc)) return false;
    this.past.push(clone(this.doc)); if (this.past.length > 100) this.past.shift();
    this.doc = clean; this.future = []; return true;
  }
  undo() { if (!this.past.length) return false; this.future.push(this.doc); this.doc = this.past.pop(); return true; }
  redo() { if (!this.future.length) return false; this.past.push(this.doc); this.doc = this.future.pop(); return true; }
}
