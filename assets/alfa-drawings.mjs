import { TOOLS, STYLE_FIELDS, LEVELS, EXTENSION_LEVELS, normalizeStyle, clone, emptyDocument, makeDrawing, validDrawing, positionStats, DrawingHistory, timeToLogical, logicalToTime, logicalToPixel, pixelToLogical, translateSelection, templateType, drawingStyleOf, applyTemplateStyle } from './alfa-drawings-model.mjs?v=20';
import { renderDrawing } from './alfa-drawings-render.mjs?v=24';
import { DrawingStore } from './alfa-drawings-store.mjs?v=11';
import { icon as uiIcon, chartDialog } from './alfa-chart-ui.mjs?v=13';
import { ObjectTree } from './alfa-object-tree.mjs?v=5';

const DRAWING_COLORS = [
  '#ffffff', '#e0e3eb', '#b2b5be', '#787b86', '#565a66', '#363a45', '#131722', '#000000',
  '#ffd5da', '#ffe0bd', '#fff4b2', '#d6f4b7', '#b2dfdb', '#b2ebf2', '#c6d5ff', '#f0ccf8',
  '#ff8a95', '#ffb74d', '#fff176', '#aed581', '#4db6ac', '#4dd0e1', '#82b1ff', '#ce93d8',
  '#f23645', '#ff9800', '#ffeb3b', '#8bc34a', '#089981', '#00bcd4', '#2962ff', '#9c27b0',
  '#c62828', '#ef6c00', '#f9a825', '#4caf50', '#00796b', '#0097a7', '#1565c0', '#673ab7',
  '#7f1d1d', '#8d4111', '#795548', '#33691e', '#004d40', '#006064', '#1a237e', '#e91e63'
];
const $ = id => document.getElementById(id);
const onePoint = type => ['horizontal', 'vertical', 'text', 'label', 'anchoredVwap'].includes(type);
// Magnet strength levels: 0 off, 1 weak (close anchors only), 2 strong.
const MAGNET_LEVELS = { 1: { x: 10, y: 12 }, 2: { x: 24, y: 28 } };
const HORIZONTAL_WITH_SHIFT = new Set(['trend', 'ray', 'arrow']);
const LINE_STYLES = [['solid', 'Düz çizgi'], ['dashed', 'Kesik çizgi'], ['dotted', 'Noktalı çizgi']];
const TOOL_DESCRIPTIONS = {
  trend: 'İki nokta arasına çizgi', ray: 'İkinci noktadan ileriye uzanır',
  horizontal: 'Fiyat seviyesini işaretle', vertical: 'Bir mumu veya tarihi işaretle',
  rectangle: 'Fiyat ve zaman bölgesini kutula', brush: 'Basılı tutup serbestçe çiz',
  arrow: 'Grafikte bir yönü işaretle', fibonacci: 'İki nokta arasında geri çekilme seviyeleri',
  long: 'Yükseliş için risk ve hedef', short: 'Düşüş için risk ve hedef',
  ruler: 'Fiyat ve süre farkını ölç', profile: 'Seçili aralıkta fiyata göre hacim',
  anchoredVwap: 'Seçili mumdan başlayan hacim ağırlıklı ortalama',
  text: 'Grafiğe metin yaz', label: 'Grafiğe kutulu not ekle'
};
const menuTools = () => Object.keys(TOOLS).filter(tool => !['cursor', 'delete'].includes(tool));
const isPosition = d => ['long', 'short'].includes(d.type);
const supportsText = d => ['text', 'label', 'rectangle', 'trend', 'ray', 'horizontal', 'vertical', 'arrow'].includes(d.type);
const drawingGlyphs = {
  cursor: '<path d="M12 3v6m0 6v6M3 12h6m6 0h6"/><circle cx="12" cy="12" r="1.5"/>',
  trend: '<path d="m6 18 12-12"/><circle cx="4.5" cy="19.5" r="2"/><circle cx="19.5" cy="4.5" r="2"/>',
  fibonacci: '<path d="M3 4h15M6 9h15M3 15h15M6 20h15"/><circle cx="20" cy="4" r="2"/><circle cx="4" cy="20" r="2"/>',
  horizontal: '<path d="M3 12h6m6 0h6"/><circle cx="12" cy="12" r="2.5"/>',
  vertical: '<path d="M12 3v6m0 6v6"/><circle cx="12" cy="12" r="2.5"/>',
  ray: '<path d="m6 18 14-14"/><circle cx="4.5" cy="19.5" r="2"/>',
  arrow: '<path d="m4 20 15-15m-7 0h7v7"/>',
  rectangle: '<path d="M7 5h10m2 2v10m-2 2H7m-2-2V7"/><circle cx="5" cy="5" r="2"/><circle cx="19" cy="5" r="2"/><circle cx="5" cy="19" r="2"/><circle cx="19" cy="19" r="2"/>',
  brush: '<path d="M4 20c3.8.4 6.3-1.4 5.8-4.1-.3-2-3.1-2.6-4.1-.6C4.9 17 5.7 18 4 20Zm5.8-4.1 2.3-1.2 7.2-8.9a1.5 1.5 0 0 0-2.1-2.1l-8.9 7.2-1.2 2.5m2.8-2.3 3 3"/>',
  long: '<path d="M7 5h13M7 12h13M7 19h13m-7-8V6m-2 2 2-2 2 2"/><circle cx="5" cy="5" r="2"/><circle cx="5" cy="12" r="2"/><circle cx="5" cy="19" r="2"/>',
  short: '<path d="M7 5h13M7 12h13M7 19h13m-7-6v5m-2-2 2 2 2-2"/><circle cx="5" cy="5" r="2"/><circle cx="5" cy="12" r="2"/><circle cx="5" cy="19" r="2"/>',
  text: '<path d="M5 8V5h14v3M12 5v14m-4 0h8"/>',
  label: '<path d="M3 5h18v12H9l-6 4V5Z"/>',
  profile: '<path d="M4 3v18m0-16h12v3H4m0 2h16v3H4m0 2h9v3H4"/>'
};
export function drawingIcon(name) {
  const glyph = drawingGlyphs[name];
  return glyph ? `<svg class="ui-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${glyph}</svg>` : uiIcon(name);
}
const icon = drawingIcon;
const TOOL_STYLES_KEY = 'alfa-drawing-tool-styles:v1';
const SELECTION_POSITION_KEY = 'alfa-drawing-actions-position:v1';
function readPreference(key) {
  try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
}
function writePreference(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch {}
}
// Drawing templates are global (one list for every market), like the chart
// palette: they used to live inside the per-symbol drawing document, so
// switching pairs made saved templates vanish. Legacy per-document templates
// are merged in on load (see mergeDocTemplates).
const TEMPLATES_KEY = 'alfa-drawing-templates:v1';
function loadGlobalTemplates() {
  const raw = readPreference(TEMPLATES_KEY);
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(t => t && typeof t === 'object' && typeof t.name === 'string' && t.name.trim() &&
      t.style && typeof t.style === 'object' && !Array.isArray(t.style))
    .map(t => ({ name: t.name.trim().slice(0, 60), ...(typeof t.type === 'string' && t.type ? { type: t.type } : {}), style: t.style }))
    .slice(0, 30);
}
export const TOOL_GROUPS = [
  { id: 'lines', name: 'Çizgiler', tools: ['trend', 'ray', 'horizontal', 'vertical'] },
  { id: 'shapes', name: 'Şekiller, fırçalar ve oklar', defaultTool: 'rectangle', tools: ['rectangle', 'brush', 'arrow'],
    sections: { brush: 'Fırçalar', arrow: 'Oklar', rectangle: 'Şekiller' } },
  { id: 'fib', name: 'Fibonacci', tools: ['fibonacci'] },
  { id: 'positions', name: 'Tahmin ve ölçüm', tools: ['long', 'short', 'anchoredVwap', 'profile', 'ruler'],
    sections: { long: 'Tahmin', anchoredVwap: 'Hacim tabanlı', ruler: 'Ölçümler' } },
  { id: 'notes', name: 'Metin ve notlar', tools: ['text', 'label'] },
];
const toolNames = { cursor: 'İmleç', trend: 'Trend çizgisi', horizontal: 'Yatay çizgi', vertical: 'Dikey çizgi',
  ray: 'Işın', arrow: 'Ok', fibonacci: 'Fibonacci düzeltmesi', rectangle: 'Dikdörtgen', brush: 'Fırça',
  text: 'Metin', label: 'Etiket', long: 'Long pozisyon', short: 'Short pozisyon', ruler: 'Ölçüm cetveli', delete: 'Çizim sil',
  profile: 'Sabit aralıklı hacim profili', anchoredVwap: 'Sabitlenmiş VWAP' };
// Compact in batches at the storage limit. Triangle area ranks local curvature
// without mixing time and price units in a distance. Keep endpoints and avoid
// deleting neighbors together, so each retained segment spans at most one cut.
function compactBrush(points) {
  const candidates = [];
  for (let i = 1; i < points.length - 1; i++) {
    const a = points[i - 1], b = points[i], c = points[i + 1];
    const dx = b.time - a.time, dy = b.price - a.price;
    const ex = c.time - b.time, ey = c.price - b.price;
    const reversal = dx * ex < 0 || dy * ey < 0;
    candidates.push({ i, reversal, area: Math.abs(dx * ey - dy * ex) });
  }
  candidates.sort((a, b) => a.reversal - b.reversal || a.area - b.area);
  const removed = new Set();
  for (const { i } of candidates) {
    if (removed.has(i - 1) || removed.has(i + 1)) continue;
    removed.add(i);
    if (removed.size >= 500) break;
  }
  return points.filter((_, i) => !removed.has(i));
}

export class DrawingEngine {
  constructor({ chart, series, host, getBars, getInterval, onAlarm, onAlarmManager, onChartAction, getChartMenuState, getStudies, isPhone = () => false, drawingScope = '', localOnly = false }) {
    Object.assign(this, { chart, series, host, getBars, getInterval, onAlarm, onAlarmManager, onChartAction, getChartMenuState, getStudies, isPhone, drawingScope: drawingScope || '', localOnly });
    this.market = 'BTCUSDT'; this.tool = 'cursor'; this.selected = null; this.history = new DrawingHistory();
    this.magnet = false; this.magnetLevel = 0; this.drawingsVisible = true; this.brushing = false;
    this.context = null; this.epoch = 0; this.ready = false; this.histories = new Map(); this.lastTouchAt = 0;
    this.propertyDrafts = new Map(); this.propertyDraftId = null;
    this.templates = loadGlobalTemplates();
    this.actionBarPosition = readPreference(SELECTION_POSITION_KEY);
    this.toolStyles = readPreference(TOOL_STYLES_KEY) || {};
    // One-time migration: styles saved under the old 2px default become the
    // new 1px default, without overriding widths chosen after this release.
    try {
      if (!localStorage.getItem('alfa-drawing-tool-styles-width1:v1')) {
        for (const style of Object.values(this.toolStyles)) if (style?.width === 2) style.width = 1;
        writePreference(TOOL_STYLES_KEY, this.toolStyles);
        localStorage.setItem('alfa-drawing-tool-styles-width1:v1', '1');
      }
    } catch {}
    this.svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    this.svg.classList.add('drawing-overlay'); this.svg.setAttribute('aria-label', 'Fiyat ve zaman koordinatlı çizimler');
    host.append(this.svg);
    this.toolbar = $('drawing-tools'); this.manager = $('drawing-manager'); this.status = $('drawing-status');
    this.favs = this.loadFavs();
    this.abort = new AbortController();
    this.buildUI();
    this.tree = new ObjectTree(this, toolNames);
    this.store = new DrawingStore(() => this.openMarket(this.market, true), (ctx, text) => {
      if (!ctx || (ctx.symbol === this.market && ctx.owner === (this.store.user?.id || 'guest'))) this.status.textContent = text;
    }, localOnly);
    this.store.start();
    const options = { signal: this.abort.signal, capture: true };
    // A chart click commits the open settings panel (the X and Tamam do too).
    // Stop the same click from starting a new stroke or panning the chart.
    host.addEventListener('pointerdown', e => {
      if (!this.manager.hidden && !this.manager.contains(e.target)) {
        e.preventDefault(); e.stopImmediatePropagation();
        if (this.isPhone() && !this.current()?.locked && this.current() && !this.applySettings()) return;
        if (!this.isPhone()) this.applySettings();
        this.manager.hidden = true;
      }
    }, options);
    host.addEventListener('pointerdown', e => { if (e.pointerType === 'touch') this.lastTouchAt = performance.now(); }, options);
    host.addEventListener('pointerdown', e => this.down(e), options);
    host.addEventListener('pointermove', e => this.move(e), options);
    host.addEventListener('pointerup', e => this.up(e), options);
    host.addEventListener('pointercancel', () => this.cancel(), options);
    // Suppress only chart dragging initiated on a drawing, not wheel zoom/pan.
    host.addEventListener('mousedown', e => {
      if (e.target.closest?.('#chart-watermark,.pane-study-label,#mobile-swipe-overlay,.selection-toolbar,.drawing-favs')) return;
      if (this.drag || this.marquee || (this.tool !== 'cursor' && this.inPlot(e))) { e.preventDefault(); e.stopImmediatePropagation(); }
    }, options);
    host.addEventListener('touchstart', e => {
      if (e.target.closest?.('#chart-watermark,.pane-study-label,#mobile-swipe-overlay,.selection-toolbar,.drawing-favs')) return;
      if (this.drag || this.tool !== 'cursor') { e.preventDefault(); e.stopImmediatePropagation(); }
    }, { ...options, passive: false });
    this.svg.addEventListener('wheel', e => {
      const canvas = this.host.querySelector('canvas');
      if (!canvas) return;
      e.preventDefault(); e.stopPropagation();
      canvas.dispatchEvent(new WheelEvent('wheel', { bubbles: true, cancelable: true, clientX: e.clientX, clientY: e.clientY,
        deltaX: e.deltaX, deltaY: e.deltaY, deltaMode: e.deltaMode, ctrlKey: e.ctrlKey }));
    }, { signal: this.abort.signal, passive: false });
    host.addEventListener('dblclick', e => {
      // Pointer capture retargets dblclick to the host, so resolve the actual
      // element under the cursor instead of trusting e.target.
      const hit = document.elementFromPoint(e.clientX, e.clientY)?.closest?.('[data-id]');
      if (hit) {
        e.preventDefault(); e.stopImmediatePropagation();
        const d = this.history.doc.drawings.find(x => x.id === hit.dataset.id);
        if (d && ['text', 'label'].includes(d.type)) { this.selected = d.id; this.openTextEditor(d); }
        else this.openSettingsModal(document.elementFromPoint(e.clientX, e.clientY)?.closest?.('.drawing-user-text') ? 'text' : null);
      }
    }, options);
    // The selection toolbar appears on the first click of a double-click; a
    // button under the cursor must not fire on the second click (that could
    // delete the just-selected drawing). Swallow toolbar clicks briefly
    // after it becomes visible.
    $('drawing-selection')?.addEventListener('click', e => {
      // Only direct action buttons (ayarlar/kopyala/sil) are guarded; palette
      // summaries, sliders and menu choices inside <details> stay usable.
      if (this.toolbarShownAt && Date.now() - this.toolbarShownAt < 400 &&
          e.target.closest?.('button') && !e.target.closest?.('details')) {
        e.preventDefault(); e.stopImmediatePropagation();
      }
    }, { capture: true, signal: this.abort.signal });
    host.addEventListener('contextmenu', e => this.contextMenu(e), options);
    document.addEventListener('pointerdown', e => {
      if (this.menu && !this.menu.contains(e.target)) this.closeContextMenu();
      if (this.flyout && !this.flyout.contains(e.target) && !this.toolbar.contains(e.target)) this.closeToolMenu();
      const styleMenu = $('drawing-selection')?.querySelector('details[open]');
      if (styleMenu && !styleMenu.contains(e.target)) styleMenu.open = false;
    }, { signal: this.abort.signal, capture: true });
    document.addEventListener('keydown', e => this.keydown(e), { signal: this.abort.signal, capture: true });
    this.observer = new ResizeObserver(() => this.render());
    this.observer.observe(host);
    this.tick = () => {
      try {
        const ts = chart.timeScale(), bars = getBars();
        const signature = [ts.logicalToCoordinate(0), ts.logicalToCoordinate(1), this.series.priceToCoordinate(1),
          this.series.priceToCoordinate(100), ts.width(), this.dimensions().height, bars.length, bars.at(-1)?.time, bars.at(-1)?.close, bars.at(-1)?.volume].join(':');
        if (signature !== this.signature) { this.render(); this.signature = signature; }
      } catch {}
      this.frame = requestAnimationFrame(this.tick);
    };
    this.tick();
  }
  step() {
    const m = /^(\d+)([mhdw])$/.exec(this.getInterval() || '');
    return m ? Number(m[1]) * { m: 60, h: 3600, d: 86400, w: 604800 }[m[2]] : 3600;
  }
  project(point) {
    const logical = timeToLogical(point.time, this.getBars(), this.step());
    if (logical == null) return null;
    const x = logicalToPixel(logical, i => this.chart.timeScale().logicalToCoordinate(i)), y = this.series.priceToCoordinate(point.price);
    return x == null || y == null ? null : { x, y };
  }
  dimensions() { return { width: this.chart.timeScale().width(), height: this.series.getPane?.().getHeight() ?? this.host.clientHeight - this.chart.timeScale().height() }; }
  inPlot(e) {
    if (this.isPhone() && e.target?.closest?.('#mobile-crosshair-alarm,button,input,select,textarea')) return false;
    const r = this.host.getBoundingClientRect(), { width, height } = this.dimensions();
    return e.clientX >= r.left && e.clientX <= r.left + width && e.clientY >= r.top && e.clientY <= r.top + height;
  }
  setMagnet(on) { this.setMagnetLevel(on ? 2 : 0); }
  setMagnetLevel(level) {
    this.magnetLevel = [1, 2].includes(level) ? level : 0;
    this.magnet = this.magnetLevel > 0;
  }
  magnetTolerance() {
    const level = [1, 2].includes(this.magnetLevel) ? this.magnetLevel : (this.magnet ? 2 : 0);
    return level ? MAGNET_LEVELS[level] : null;
  }
  setDrawingsVisible(on) {
    this.drawingsVisible = !!on;
    this.svg.style.display = on ? '' : 'none';
    if ($('drawing-selection')) $('drawing-selection').hidden = !on || !this.current();
    try { localStorage.setItem('alfa-drawings-visible:v1', on ? '1' : '0'); } catch {}
  }
  snapPoint(point, pointer) {
    const tolerance = this.magnetTolerance();
    if (!tolerance || !point) return point;
    const { x: MAGNET_X_PX, y: MAGNET_Y_PX } = tolerance;
    const bars = this.getBars();
    if (!bars.length) return point;
    const y = pointer?.y ?? this.series.priceToCoordinate(point.price);
    if (y == null) return point;
    // Nearest candidate wins by true screen distance. The old search kept
    // the closest bar in X first, so a wick a few pixels farther along the
    // time axis but right under the pointer was silently skipped.
    const tool = this.drag?.handle ? this.drag.original.type : this.tool;
    const wickMode = this.magnetLevel === 2 && tool === 'fibonacci';
    let result = point, bestScore = Infinity;
    const consider = (bar, dx) => {
      const distanceX = Math.abs(dx);
      if (distanceX > MAGNET_X_PX) return;
      for (const price of [bar.high, bar.low, bar.open, bar.close]) {
        const candidateY = this.series.priceToCoordinate(price);
        if (candidateY == null) continue;
        const distanceY = Math.abs(candidateY - y);
        if (distanceY > MAGNET_Y_PX) continue;
        // For Fibonacci swing anchors favour a nearby wick when two candle
        // targets compete. Rectangles keep plain nearest-OHLC snapping so a
        // corner can stick to the candle close.
        const wick = price === bar.high || price === bar.low;
        const distance = Math.hypot(distanceX, distanceY);
        const score = distance + (wickMode && !wick && distance > 2 ? 6 : 0);
        if (score >= bestScore) continue;
        bestScore = score; result = { time: bar.time, price };
      }
    };
    if (!pointer) {
      const nearest = bars.reduce((best, bar) => Math.abs(bar.time - point.time) < Math.abs(best.time - point.time) ? bar : best);
      consider(nearest, 0);
      return result;
    }
    const scale = this.chart.timeScale();
    const nearestIndex = Math.max(0, Math.min(bars.length - 1, Math.round(pointer.logical)));
    for (const direction of [-1, 1]) {
      for (let index = nearestIndex + (direction === 1 ? 1 : 0); index >= 0 && index < bars.length; index += direction) {
        const x = scale.logicalToCoordinate(index);
        if (x == null || Math.abs(x - pointer.x) > MAGNET_X_PX) break;
        consider(bars[index], x - pointer.x);
      }
    }
    return result;
  }
  unproject(e, clamp = false) {
    if (!this.getBars().length || (!clamp && !this.inPlot(e))) return null;
    const r = this.host.getBoundingClientRect();
    const x = e.clientX - r.left, y = e.clientY - r.top;
    const logical = pixelToLogical(x, i => this.chart.timeScale().logicalToCoordinate(i));
    const price = this.series.coordinateToPrice(y);
    if (logical == null || price == null || price <= 0) return null;
    const time = logicalToTime(logical, this.getBars(), this.step());
    if (time <= 0) return null;
    const point = { time, price };
    // Freehand brush strokes follow the finger/pointer exactly; the magnet
    // must not bend them onto OHLC levels.
    const snapped = (this.tool === 'brush' || this.brushing) ? point : this.snapPoint(point, { x, y, logical });
    this.snapPreview = snapped !== point ? snapped : null;
    return snapped;
  }
  constrainAnchor(type, anchor, point, event) {
    return event.shiftKey && HORIZONTAL_WITH_SHIFT.has(type) ? { ...point, price: anchor.price } : point;
  }
  async openMarket(symbol, force = false) {
    if (this.disposed) return;
    this.cancel();
    if (symbol === this.market && !force) { this.render(); return; }
    if (this.context && this.ready) this.histories.set(this.context.owner + ':' + this.context.symbol, this.history);
    this.market = symbol; const epoch = ++this.epoch;
    this.status.textContent = 'Çizimler yükleniyor…';
    this.ready = false; this.context = null; this.selected = null;
    this.history = new DrawingHistory(emptyDocument()); this.refresh();
    const ctx = await this.store.load(symbol, this.drawingScope || '');
    if (epoch !== this.epoch) return;
    this.context = ctx; this.history = this.histories.get(ctx.owner + ':' + symbol) || new DrawingHistory(ctx.doc);
    this.mergeDocTemplates(this.history.doc);
    this.ready = true; this.refresh();
  }
  buildUI() {
    try { this.favsBarOpen = localStorage.getItem('alfa-favs-bar:v1') === '1'; } catch { this.favsBarOpen = false; }
    this.wireFavoritesGrip();
    this.renderToolbars();
    const favEdit = $('drawing-favorites-edit');
    favEdit.onclick = () => this.toggleFavsBar();
    favEdit.oncontextmenu = e => { e.preventDefault(); this.openFavoritesMenu(e.currentTarget); };
    favEdit.title = 'Favori araç çubuğunu göster/gizle · sağ tık: favorileri düzenle';
    $('drawing-undo').onclick = () => { this.cancel(); if (this.ready && this.history.undo()) this.changed(); };
    $('drawing-redo').onclick = () => { this.cancel(); if (this.ready && this.history.redo()) this.changed(); };
    $('drawing-manage').onclick = () => { this.manager.hidden = !this.manager.hidden; this.updatePanel(); };
    $('drawing-close').onclick = () => {
      const saved = this.applySettings();
      if (!this.isPhone() || saved || !this.current() || this.current().locked) this.manager.hidden = true;
    };
    $('drawing-settings').addEventListener('submit', e => {
      e.preventDefault();
      const saved = this.applySettings();
      if (this.settingsModal && saved) this.settingsModal.close();
      else if (this.settingsModal) {
        const error = this.settingsModal.box.querySelector('.drawing-dialog-error');
        error.textContent = this.status.textContent;
        error.hidden = false;
      }
    });
    // Color pickers apply immediately in the side panel (the centered dialog
    // still applies on submit, so its Cancel/Vazgeç keeps the old behavior).
    for (const id of ['drawing-color', 'drawing-fill-color', 'drawing-profit-color', 'drawing-loss-color', 'drawing-text-color']) {
      $(id)?.addEventListener('change', () => { if (!this.settingsModal && !this.current()?.locked) this.applySettings(); });
    }
    for (const [id, other] of [['position-risk-amount', 'position-size'], ['position-size', 'position-risk-amount']]) {
      $(id).addEventListener('input', () => { if (this.isPhone() && $(id).value !== '') $(other).value = ''; });
    }
    for (const action of ['hide', 'lock', 'copy', 'remove']) $('drawing-' + action).onclick = () => this.action(action);
    $('fib-advanced-toggle').onclick = () => this.toggleAdvancedFibLevels();
    for (const button of document.querySelectorAll('[data-fib-preset]')) button.onclick = () => {
      const levels = {classic: LEVELS, golden: [0,.5,.618,.65,.705,.786,1], extension: [0,1,1.272,1.618,2,2.618,3.618,4.236]}[button.dataset.fibPreset];
      const colors = Object.fromEntries([...$('fib-level-grid').children].filter(row => row.children[2].dataset.custom)
        .map(row => [row.children[1].value,row.children[2].value]));
      const notes = Object.fromEntries([...$('fib-level-grid').children].map(row => [row.children[1].value,row.children[3].value]));
      this.populateFibLevels({levels, fibColors:colors, fibNotes:notes, color:$('drawing-color').value});
    };
    $('fib-add').onclick = () => {
      const grid = $('fib-level-grid');
      if (grid.childElementCount >= 30) return;
      const row = grid.firstElementChild.cloneNode(true);
      row.children[0].checked = true;
      const value = row.children[1], color = row.children[2];
      value.value = ''; color.value = $('drawing-color').value;
      row.children[3].value = '';
      delete color.dataset.custom;
      color.oninput = () => { color.dataset.custom = '1'; };
      ['Yeni seviyeyi göster','Yeni seviye değeri','Yeni seviye rengi','Yeni seviye açıklaması'].forEach((name,i) => row.children[i].setAttribute('aria-label',name));
      grid.append(row); value.focus();
      $('fib-add').disabled = grid.childElementCount >= 30;
    };
    $('fib-template-save').onclick = () => this.saveTemplate();
    $('fib-template-load').onclick = () => this.loadTemplate();
    $('drawing-cloud-retry').onclick = () => this.store.retry(this.context);
    $('drawing-clear-all').onclick = () => {
      if (!this.ready || !this.history.doc.drawings.length) return;
      const locked = this.history.doc.drawings.filter(d => d.locked);
      if (locked.length) {
        if (!confirm(`Kilitli ${locked.length} çizim korunacak; diğerleri silinsin mi?`)) return;
      } else if (!confirm('Bu semboldeki tüm çizimler silinsin mi? (Ctrl+Z ile geri alabilirsiniz)')) return;
      const next = clone(this.history.doc); next.drawings = locked;
      this.selected = null; this.commit(next);
    };
    $('drawing-export').onclick = () => {
      const blob = new Blob([JSON.stringify({ symbol: this.market, ...this.history.doc }, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob), a = document.createElement('a');
      a.href = url; a.download = `alfa-drawings-${this.market}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
    };
    this.refresh();
  }
  loadFavs() {
    try {
      const v = JSON.parse(localStorage.getItem('alfa-draw-fav:v1') || 'null');
      if (Array.isArray(v)) return [...new Set(v.filter(t => Object.hasOwn(TOOLS, t)))];
    } catch {}
    return ['brush', 'rectangle', 'fibonacci', 'trend', 'horizontal'];
  }
  saveFavs() { try { localStorage.setItem('alfa-draw-fav:v1', JSON.stringify(this.favs)); } catch {} }
  toggleFav(tool) {
    if (this.favs.includes(tool)) this.favs = this.favs.filter(t => t !== tool);
    else this.favs.push(tool);
    this.saveFavs(); this.renderToolbars({ refreshRail: false });
    this.flyout?.querySelectorAll('[data-favorite]').forEach(b => b.setAttribute('aria-pressed', String(this.favs.includes(b.dataset.favorite))));
    // The phone sheet and the compact favorites menu both mirror this single
    // global list; neither keeps a second persisted copy.
    document.dispatchEvent(new CustomEvent('alfa-drawings-favorites-changed'));
    if (this.flyout?.classList.contains('favorites-flyout') && this.favoritesAnchor) {
      this.openFavoritesMenu(this.favoritesAnchor);
    }
    this.status.textContent = this.favs.includes(tool) ? `${TOOLS[tool][1]} favorilere eklendi` : `${TOOLS[tool][1]} favorilerden çıkarıldı`;
  }
  toggleFavsBar() {
    this.favsBarOpen = !this.favsBarOpen;
    try { localStorage.setItem('alfa-favs-bar:v1', this.favsBarOpen ? '1' : '0'); } catch {}
    this.syncFavsBar();
  }
  syncFavsBar() {
    const bar = $('drawing-favs');
    if (bar) bar.hidden = !this.favsBarOpen || !this.favs.length;
    $('drawing-favorites-edit')?.setAttribute('aria-pressed', String(!!this.favsBarOpen));
  }
  wireFavoritesGrip() {
    const bar = $('drawing-favs');
    if (!bar) return;
    const key = 'alfa-drawing-favs-position:v1';
    let x = 0, y = 0, drag;
    try {
      const saved = JSON.parse(localStorage.getItem(key));
      if (Number.isFinite(saved?.x) && Number.isFinite(saved?.y)) ({ x, y } = saved);
    } catch {}
    const place = (nextX, nextY) => {
      if (!bar.offsetWidth) return;
      const { offsetLeft, offsetTop, offsetWidth, offsetHeight } = bar;
      x = Math.max(-offsetLeft, Math.min(this.host.clientWidth - offsetLeft - offsetWidth, nextX));
      y = Math.max(-offsetTop, Math.min(this.host.clientHeight - offsetTop - offsetHeight, nextY));
      bar.style.transform = `translate(${x}px, ${y}px)`;
    };
    for (const [id, title] of Object.entries({
      'drawing-color': 'Çizgi paleti', 'drawing-fill-color': 'Dolgu paleti',
      'drawing-profit-color': 'Hedef paleti', 'drawing-loss-color': 'Stop paleti'
    })) {
      const input = $(id);
      const palette = document.createElement('details');
      palette.className = 'drawing-swatches';
      const summary = document.createElement('summary');
      summary.textContent = title;
      const swatches = document.createElement('div');
      swatches.className = 'drawing-preset-grid';
      for (const color of DRAWING_COLORS) {
        const swatch = document.createElement('button');
        swatch.type = 'button';
        swatch.style.backgroundColor = color;
        swatch.setAttribute('aria-label', `${title}: ${color}`);
        swatch.onclick = () => { input.value = color; input.dispatchEvent(new Event('change', { bubbles: true })); palette.open = false; summary.focus(); };
        swatches.append(swatch);
      }
      palette.append(summary, swatches);
      input.closest('label').after(palette);
    }
    const save = () => { try { localStorage.setItem(key, JSON.stringify({ x, y })); } catch {} };
    const observer = new ResizeObserver(() => place(x, y));
    observer.observe(bar);
    observer.observe(this.host);
    this.abort.signal.addEventListener('abort', () => observer.disconnect(), { once: true });
    const options = { signal: this.abort.signal };
    bar.addEventListener('pointerdown', event => {
      const grip = event.target.closest('[data-toolbar-grip]');
      if (event.button !== 0 || !grip) return;
      drag = { id: event.pointerId, x: event.clientX - x, y: event.clientY - y };
      grip.setPointerCapture(event.pointerId);
    }, options);
    bar.addEventListener('pointermove', event => {
      if (drag?.id === event.pointerId) place(event.clientX - drag.x, event.clientY - drag.y);
    }, options);
    bar.addEventListener('lostpointercapture', () => {
      drag = null;
      save();
    }, options);
    bar.addEventListener('dblclick', event => {
      event.stopPropagation();
      if (event.target.closest('[data-toolbar-grip]')) { place(0, 0); save(); }
    }, options);
    bar.addEventListener('keydown', event => {
      if (!event.target.closest('[data-toolbar-grip]')) return;
      const moves = { ArrowLeft: [-10, 0], ArrowRight: [10, 0], ArrowUp: [0, -10], ArrowDown: [0, 10] };
      const move = moves[event.key];
      if (!move && event.key !== 'Home') return;
      event.preventDefault();
      event.stopPropagation();
      if (move) place(x + move[0], y + move[1]);
      else place(0, 0);
      save();
    }, options);
  }
  toolButtons() { return [...this.toolbar.querySelectorAll('[data-tool]'), ...document.querySelectorAll('#drawing-rail-favorites [data-tool]'), ...document.querySelectorAll('#drawing-favs [data-tool]'), ...(this.flyout?.querySelectorAll('[data-tool]') || []),
    ...document.querySelectorAll('#mobile-all-tools [data-tool]'), ...document.querySelectorAll('#mobile-frequent-tools [data-tool]')]; }
  renderToolbars({ refreshRail = true } = {}) {
    const make = (tool, starred) => {
      const label = toolNames[tool] || TOOLS[tool][1];
      const b = document.createElement('button'); b.type = 'button'; b.innerHTML = icon(tool);
      b.title = `${label} · sağ tık: ${starred ? 'favorilerden çıkar' : 'favorilere ekle'}`;
      b.setAttribute('aria-label', label); b.dataset.tool = tool;
      b.setAttribute('aria-pressed', String(tool === this.tool));
      b.disabled = !this.ready;
      b.addEventListener('click', () => this.setTool(tool));
      b.addEventListener('contextmenu', e => { e.preventDefault(); this.toggleFav(tool); });
      return b;
    };
    if (refreshRail) {
      this.toolbar.replaceChildren(make('cursor', false));
      for (const group of TOOL_GROUPS) {
        const tool = group.tools.includes(this.tool) ? this.tool : group.defaultTool || group.tools[0];
        const groupButton = document.createElement('button'); groupButton.type = 'button'; groupButton.className = 'tool-group';
        // Keep the shapes group distinct from the one-click brush favorite.
        groupButton.innerHTML = icon(group.id === 'shapes' && tool === 'brush' ? 'rectangle' : tool); groupButton.dataset.tool = tool; groupButton.dataset.group = group.id;
        groupButton.disabled = !this.ready; groupButton.title = group.name;
        groupButton.setAttribute('aria-label', group.name); groupButton.setAttribute('aria-haspopup', 'dialog');
        groupButton.setAttribute('aria-pressed', String(group.tools.includes(this.tool)));
        groupButton.addEventListener('click', () => {
          if (this.flyoutAnchor === groupButton) this.closeToolMenu();
          else this.openToolMenu(group.tools, group.name, groupButton, group.sections);
        });
        this.toolbar.append(groupButton);
      }
      this.toolbar.append(make('ruler', false), make('delete', false));
    }
    // TradingView-like rail: the same global favorites list, but as one-click
    // buttons stacked under the groups instead of a separate overlay strip.
    const favorites = $('drawing-rail-favorites');
    if (favorites) {
      favorites.replaceChildren(...this.favs.map(tool => {
        const button = make(tool, true);
        button.draggable = true;
        button.title += ' · sürükle veya Alt+↑/↓ ile sırala';
        const move = (source, target) => {
          if (source < 0 || target < 0 || target >= this.favs.length || source === target) return;
          this.favs.splice(target, 0, ...this.favs.splice(source, 1));
          this.saveFavs(); this.renderToolbars({refreshRail:false});
          favorites.children[target]?.focus();
          document.dispatchEvent(new CustomEvent('alfa-drawings-favorites-changed'));
        };
        button.ondragstart = e => e.dataTransfer.setData('application/x-alfa-favorite', tool);
        button.ondragover = e => { if (e.dataTransfer.types.includes('application/x-alfa-favorite')) e.preventDefault(); };
        button.ondrop = e => {
          e.preventDefault();
          move(this.favs.indexOf(e.dataTransfer.getData('application/x-alfa-favorite')), this.favs.indexOf(tool));
        };
        button.onkeydown = e => {
          if (!e.altKey || !['ArrowUp','ArrowDown'].includes(e.key)) return;
          e.preventDefault(); e.stopPropagation();
          const i = this.favs.indexOf(tool);
          move(i, i + (e.key === 'ArrowUp' ? -1 : 1));
        };
        return button;
      }));
      favorites.hidden = !this.favs.length;
    }
    // The same global favorites list also mirrors into a floating bar over
    // the chart (TradingView-style). It starts hidden and toggles from the
    // rail star at the bottom; phones keep the single FAB sheet surface.
    const bar = $('drawing-favs');
    if (bar) {
      // The bar owns the pointer listeners so they survive rebuilding its buttons.
      const grip = document.createElement('button'); grip.type = 'button'; grip.className = 'drawing-favs-grip';
      grip.dataset.toolbarGrip = ''; grip.innerHTML = icon('grip');
      grip.title = 'Favori araç çubuğunu sürükle · çift tıkla sıfırla';
      grip.setAttribute('aria-label', 'Favori araç çubuğunu sürükle');
      const edit = bar.querySelector('[data-favs-edit]') || document.createElement('button');
      edit.type = 'button'; edit.innerHTML = icon('star');
      edit.title = 'Favorileri düzenle'; edit.setAttribute('aria-label', 'Favorileri düzenle'); edit.dataset.favsEdit = '1';
      edit.disabled = !this.ready;
      edit.onclick = () => this.openFavoritesMenu(edit);
      bar.replaceChildren(grip, ...this.favs.map(tool => make(tool, true)), edit);
    }
    this.syncFavsBar();
  }
  placeToolMenu(menu, anchor) {
    (document.fullscreenElement || document.body).append(menu);
    const r = anchor.getBoundingClientRect();
    menu.style.top = Math.max(8, Math.min(r.top, innerHeight - menu.offsetHeight - 10)) + 'px';
    this.flyout = menu;
    this.flyoutAnchor = anchor;
    anchor.setAttribute('aria-expanded', 'true');
    menu.addEventListener('keydown', e => {
      if (e.key === 'Escape') {
        e.preventDefault(); e.stopPropagation(); this.closeToolMenu(); anchor.focus();
      } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        const buttons = [...menu.querySelectorAll('button')], index = buttons.indexOf(document.activeElement);
        buttons[(index + (e.key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length].focus();
      }
    });
    menu.querySelector('button')?.focus();
  }
  openFavoritesMenu(anchor) {
    if (!this.ready) return;
    this.favoritesAnchor = anchor;
    this.closeToolMenu();
    const menu = document.createElement('div'); menu.className = 'tool-flyout favorites-flyout';
    menu.setAttribute('role', 'dialog'); menu.setAttribute('aria-label', 'Favori çizim araçları');
    const heading = document.createElement('div'); heading.className = 'menu-heading';
    heading.textContent = 'FAVORİLER · TEK TIK';
    menu.append(heading);
    if (!this.favs.length) {
      const empty = document.createElement('p'); empty.className = 'favorites-empty';
      empty.textContent = 'Henüz favori araç yok. Tümünü düzenle ile ekleyebilirsiniz.';
      menu.append(empty);
    }
    for (const tool of this.favs) {
      const row = document.createElement('div'); row.className = 'tool-row';
      const b = document.createElement('button'); b.type = 'button'; b.dataset.tool = tool;
      b.innerHTML = icon(tool) + `<span>${toolNames[tool] || TOOLS[tool][1]}</span>`;
      b.title = `${toolNames[tool] || TOOLS[tool][1]} · tek tıkla seç`;
      b.setAttribute('aria-pressed', String(tool === this.tool));
      b.addEventListener('click', () => this.setTool(tool));
      const star = document.createElement('button'); star.type = 'button'; star.dataset.favorite = tool;
      star.setAttribute('aria-label', `${toolNames[tool] || TOOLS[tool][1]} favorilerden çıkar`);
      star.setAttribute('aria-pressed', 'true'); star.title = 'Favorilerden çıkar';
      star.innerHTML = icon('star'); star.onclick = () => this.toggleFav(tool);
      row.append(b, star); menu.append(row);
    }
    const edit = document.createElement('button'); edit.type = 'button'; edit.className = 'favorites-edit-all';
    edit.dataset.action = 'edit-all'; edit.innerHTML = icon('settings') + '<span>Tümünü düzenle</span>';
    edit.setAttribute('aria-label', 'Tüm favori araçları düzenle');
    edit.onclick = () => this.openToolMenu(menuTools(), 'Favori araçlar', anchor);
    menu.append(edit);
    this.placeToolMenu(menu, anchor);
  }
  openToolMenu(tools, title, anchor, sections = null) {
    if (!this.ready) return;
    this.closeToolMenu();
    const menu = document.createElement('div'); menu.className = 'tool-flyout';
    menu.setAttribute('role', 'dialog'); menu.setAttribute('aria-label', title);
    const appendHeading = text => {
      const heading = document.createElement('div'); heading.className = 'menu-heading'; heading.textContent = text;
      menu.append(heading);
    };
    const header = document.createElement('header');
    header.className = 'tool-flyout-header';
    const heading = document.createElement('strong'); heading.textContent = title;
    const tip = document.createElement('small'); tip.textContent = 'Yıldız ile favorilere ekle';
    header.append(heading, tip);
    menu.append(header);
    for (const tool of tools) {
      if (sections?.[tool]) appendHeading(sections[tool]);
      const row = document.createElement('div'); row.className = 'tool-row';
      const b = document.createElement('button'); b.type = 'button'; b.dataset.tool = tool;
      b.innerHTML = icon(tool) + `<span class="tool-row-label">${toolNames[tool]}${TOOL_DESCRIPTIONS[tool] ? `<small>${TOOL_DESCRIPTIONS[tool]}</small>` : ''}</span>`;
      b.setAttribute('aria-label', toolNames[tool]);
      b.setAttribute('aria-pressed', String(tool === this.tool));
      b.addEventListener('click', () => this.setTool(tool));
      const star = document.createElement('button'); star.type = 'button'; star.dataset.favorite = tool;
      star.setAttribute('aria-label', `${toolNames[tool]} favori`); star.setAttribute('aria-pressed', String(this.favs.includes(tool)));
      star.innerHTML = icon('star'); star.onclick = () => this.toggleFav(tool);
      row.append(b, star); menu.append(row);
    }
    this.placeToolMenu(menu, anchor);
  }
  closeToolMenu() {
    this.flyout?.remove(); this.flyout = null;
    this.flyoutAnchor?.removeAttribute('aria-expanded'); this.flyoutAnchor = null;
  }
  contextMenu(e) {
    if (!this.ready || !this.inPlot(e)) return;
    // Phone touch uses the mobile action bar; the right-click menu stays desktop-only.
    if (this.isPhone() && (e.pointerType === 'touch' || performance.now() - this.lastTouchAt < 1500)) {
      e.preventDefault(); return;
    }
    e.preventDefault(); e.stopImmediatePropagation();
    if (this.tool === 'brush') this.cancel();
    this.closeContextMenu();
    const point = this.unproject(e);
    const id = e.target.closest?.('[data-id]')?.getAttribute('data-id');
    if (id) { if (!this.selection.has(id)) this.selected = id; else this.primary = id; this.refresh(); }
    const d = id ? this.history.doc.drawings.find(x => x.id === id) : null;
    const targets = d ? this.history.doc.drawings.filter(x => this.selection.has(x.id)) : [];
    const targetIds = targets.map(x => x.id);
    const targetLabel = targets.length > 1 ? `${targets.length} seçili çizimi` : 'Çizimi';
    const anyLocked = targets.some(x => x.locked);
    const allHidden = targets.length > 0 && targets.every(x => x.hidden);
    const menu = document.createElement('div'); menu.className = 'chart-context-menu';
    menu.setAttribute('role', 'menu'); menu.setAttribute('aria-label', 'Grafik menüsü');
    let destination = menu;
    const section = (text, glyph) => {
      const details = document.createElement('details');
      const summary = document.createElement('summary');
      summary.innerHTML = `${icon(glyph)}<span class="context-label">${text}</span>${icon('chevron')}`;
      details.append(summary);
      menu.append(details);
      destination = details;
    };
    const heading = text => {
      const h = document.createElement('div'); h.className = 'menu-heading'; h.textContent = text;
      menu.append(h);
    };
    const item = (text, fn, options = {}) => {
      const b = document.createElement('button'); b.type = 'button'; b.disabled = !!options.disabled;
      if (options.checked != null) {
        const mark = document.createElement('span'); mark.className = 'context-mark'; mark.textContent = options.checked ? '✓' : '';
        b.append(mark);
      } else {
        const mark = document.createElement('span'); mark.className = 'context-mark';
        if (options.icon) mark.innerHTML = icon(options.icon); else mark.textContent = options.symbol || '';
        b.append(mark);
      }
      const label = document.createElement('span'); label.className = 'context-label'; label.textContent = text;
      b.append(label);
      if (options.shortcut) {
        const key = document.createElement('span'); key.className = 'context-shortcut'; key.textContent = options.shortcut;
        b.append(key);
      }
      b.addEventListener('click', () => { this.closeContextMenu(); fn(); });
      destination.append(b);
    };
    const chartState = this.getChartMenuState?.() || {};
    const chartItem = (text, action, options = {}) => item(text, () => this.onChartAction?.(action), options);
    const fmtPrice = p => Number(p).toLocaleString('tr-TR', { maximumFractionDigits: 6 });
    // Resetting the view is the most common right-click intent, so it stays
    // the very first row of the chart menu (TradingView keeps it at top too).
    if (this.onChartAction) chartItem('Grafik görünümü sıfırla', 'reset-view', { icon: 'replay', shortcut: 'Alt+R' });
    if (point && this.onAlarm) {
      item(`Alarm: fiyat ≥ ${fmtPrice(point.price)}`, () => this.onAlarm(point.price, 'above'), { icon: 'bell' });
      item(`Alarm: fiyat ≤ ${fmtPrice(point.price)}`, () => this.onAlarm(point.price, 'below'), { icon: 'bell' });
      if (this.onAlarmManager) item('Bu fiyata alarm ekle…', () => this.onAlarmManager(point.price), { icon: 'bell' });
    }
    if (d) {
      heading('ÇİZİM');
      if (anyLocked) item(`${targetLabel} kilidini aç`, () => this.action('lock', targetIds), { icon: 'unlock' });
      else {
        item(`${targetLabel} sil`, () => this.action('remove', targetIds), { icon: 'delete' });
        item(`${targetLabel} kopyala`, () => this.action('copy', targetIds), { icon: 'layers' });
      }
      item(allHidden ? `${targetLabel} göster` : `${targetLabel} gizle`, () => this.action('hide', targetIds), { icon: allHidden ? 'eye' : 'eyeOff' });
      item(`${targetLabel} öne getir`, () => this.action('front', targetIds), { icon: 'front' });
      item(`${targetLabel} arkaya gönder`, () => this.action('back', targetIds), { icon: 'back' });
      if (targets.length > 1) item('Klasörde grupla…', () => this.groupSelection(), { icon: 'folder' });
      item('Çizim ayarları…', () => { this.selectObjects([d.id]); this.openSettingsModal(); }, { icon: 'settings' });
    }
    if (this.onChartAction) {
      menu.append(document.createElement('hr'));
      chartItem('İzleme listesine ekle', 'watch-add', { icon: 'plus', disabled: chartState.inWatchlist });
      chartItem('Mum ve zemin renkleri…', 'candle-settings', { icon: 'palette' });
      chartItem('Grafik ayarları…', 'settings', { icon: 'settings', shortcut: 'Alt+S' });
      if (this.onAlarmManager) item('Alarm yönetimi…', () => this.onAlarmManager(), { icon: 'bell' });
      section('Grafik görünümü', 'fit');
      chartItem('Görünümü sığdır', 'fit', { icon: 'fit', shortcut: 'Alt+F' });
      chartItem('Son muma dön', 'realtime', { icon: 'live', shortcut: 'Alt+L' });
      chartItem('Tam ekran', 'fullscreen', { icon: 'fullscreen' });
      chartItem('Izgara çizgileri', 'grid', { checked: chartState.grid });
      chartItem('Fiyat ekseni etiketleri', 'axisLabels', { checked: chartState.axisLabels });
      chartItem('Sade mod', 'clean', { checked: chartState.clean });
      chartItem('İmleç: haç', 'cursor-cross', { checked: chartState.cursorMode === 'cross' });
      chartItem('İmleç: nokta', 'cursor-dot', { checked: chartState.cursorMode === 'dot' });
      chartItem('İmleç: ok', 'cursor-arrow', { checked: chartState.cursorMode === 'arrow' });
      chartItem('Logaritmik fiyat ölçeği', 'logScale', { checked: chartState.logScale });
      chartItem('Otomatik fiyat ölçeği', 'autoScale');
      section('İndikatörler ve nesneler', 'layers');
      chartItem('Gösterge ekle / yönet…', 'indicators', { icon: 'indicators', shortcut: 'Alt+I' });
      chartItem('Nesne ağacı…', 'drawings', { icon: 'folder' });
      section('Görüntü ve paylaşım', 'camera');
      chartItem('Ekran görüntüsü indir', 'screenshot', { icon: 'camera' });
      chartItem('Görüntüyü kopyala', 'copy-image', { icon: 'layers' });
      chartItem('Bağlantıyı kopyala', 'copy-link', { icon: 'link' });
    }
    if (!menu.querySelector('button')) return;
    (document.fullscreenElement || document.body).append(menu);
    const place = () => {
      menu.style.left = Math.max(4, Math.min(e.clientX, innerWidth - menu.offsetWidth - 4)) + 'px';
      menu.style.top = Math.max(4, Math.min(e.clientY, innerHeight - menu.offsetHeight - 4)) + 'px';
    };
    place();
    for (const details of menu.querySelectorAll('details')) details.addEventListener('toggle', () => {
      if (details.open) for (const other of menu.querySelectorAll('details[open]')) if (other !== details) other.open = false;
      place();
    });
    this.menu = menu;
    menu.addEventListener('keydown', e => {
      const buttons = [...menu.querySelectorAll('button:not(:disabled),summary')].filter(el => el.getClientRects().length);
      if (e.key === 'Escape') {
        e.preventDefault(); e.stopPropagation(); this.closeContextMenu(); this.host.focus();
      } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        const index = buttons.indexOf(document.activeElement);
        buttons[(index + (e.key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length]?.focus();
      }
    });
    menu.querySelector('button')?.focus();
  }
  closeContextMenu() { if (this.menu) { this.menu.remove(); this.menu = null; } }
  setTool(tool) {
    if (this.routeTool?.(tool)) { this.closeToolMenu(); return; }
    if (!this.ready) return;
    this.cancel(); this.tool = tool;
    this.renderToolbars();
    this.host.focus({ preventScroll: true });
    this.host.dataset.drawingTool = tool;
    this.toolButtons().forEach(b => b.setAttribute('aria-pressed', String(b.dataset.tool === tool)));
    this.render();
  }
  cancel({ clearSelection = false } = {}) {
    this.closeContextMenu();
    this.closeToolMenu();
    if (clearSelection) { this.primary = null; this.selection = new Set(); }
    if (this.marquee && this.host.hasPointerCapture(this.marquee.id)) this.host.releasePointerCapture(this.marquee.id);
    this.marquee = null; this.draft = null; this.drag = null; this.pending = null; this.brushing = false; this.clickCandidate = null; this.mobilePlacement = null; this.tool = 'cursor';
    this.host.dataset.drawingTool = 'cursor';
    this.toolButtons().forEach(b => b.setAttribute('aria-pressed', String(b.dataset.tool === 'cursor')));
    if (clearSelection) this.refresh(); else this.render();
  }
  get selected() { return this.primary || null; }
  set selected(id) { this.primary = id || null; this.selection = new Set(id ? [id] : []); }
  current() { return this.history.doc.drawings.find(d => d.id === this.selected); }
  selectObjects(ids, { toggle = false } = {}) {
    const valid = ids.filter(id => this.history.doc.drawings.some(d => d.id === id));
    if (!toggle) this.selection = new Set(valid);
    else {
      const remove = valid.every(id => this.selection.has(id));
      for (const id of valid) remove ? this.selection.delete(id) : this.selection.add(id);
    }
    this.primary = valid.findLast(id => this.selection.has(id)) || [...this.selection].at(-1) || null;
    this.refresh();
  }
  selectAll() { this.cancel(); this.selectObjects(this.history.doc.drawings.map(d => d.id)); }
  down(e) {
    if (e.target.closest?.('#chart-watermark,.pane-study-label,#mobile-swipe-overlay,.selection-toolbar,.drawing-favs')) return;
    if (!this.ready || e.button !== 0 || !this.inPlot(e)) return;
    const hit = e.target.closest?.('[data-id]'), id = hit?.getAttribute('data-id');
    if (!this.isPhone() && (e.ctrlKey || e.metaKey)) {
      e.preventDefault(); e.stopImmediatePropagation(); this.host.focus({ preventScroll: true });
      if (this.tool !== 'cursor') this.cancel();
      if (id) { this.selectObjects([id], { toggle: true }); return; }
      const start = this.marqueePoint(e);
      this.marquee = { id: e.pointerId, start, end: start };
      this.host.setPointerCapture(e.pointerId);
      return;
    }
    const point = this.unproject(e); if (!point) return;
    if (this.tool === 'cursor' && !id) { this.selected = null; this.refresh(); return; }
    e.preventDefault(); e.stopImmediatePropagation(); this.host.focus({ preventScroll: true });
    if (this.tool === 'delete') {
      if (id) { this.selected = id; this.action('remove'); this.setTool('cursor'); }
      return;
    }
    if (this.tool !== 'cursor') {
      if (this.tool === 'brush') {
        this.draft = this.makeStyledDrawing('brush', [point]);
        this.brushing = true;
        this.host.setPointerCapture(e.pointerId);
        this.render(); return;
      }
      if (!this.draft) {
        this.draft = this.makeStyledDrawing(this.tool, onePoint(this.tool) ? [point] : [point, point]);
        if (['rectangle','fibonacci'].includes(this.tool) || (this.isPhone() && e.pointerType === 'touch' && isPosition(this.draft))) {
          this.mobilePlacement = { id: e.pointerId, x: e.clientX, y: e.clientY };
          this.host.setPointerCapture(e.pointerId);
        }
        if (onePoint(this.tool)) this.finish();
      } else {
        const type = this.draft.type, id = this.draft.id, a = this.draft.points[0];
        this.draft = this.makeStyledDrawing(type, [a, this.constrainAnchor(type, a, point, e)], this.draft); this.draft.id = id; this.finish();
      }
      this.render(); return;
    }
    if (!this.selection.has(id)) this.selected = id; else this.primary = id;
    const d = this.current(); this.refresh();
    // The invisible text area at a line's top-right end opens its text
    // editor directly (TradingView-style), instead of starting a drag.
    if (d && !d.locked && this.selection.size === 1 && supportsText(d) &&
        e.target.getAttribute?.('data-handle') === 'text') { this.openSettingsModal('text'); return; }
    // Pointer capture retargets the native dblclick to the host, so a rapid
    // second press on the same drawing is detected here: it opens settings
    // (Metin tab for rendered user text) instead of starting a drag, and it
    // never falls through to the chart-level pane toggle.
    if (d && !d.locked) {
      const now = Date.now(), last = this.lastDrawingPress;
      if (last?.id === d.id && now - last.at < 450 &&
          Math.hypot(e.clientX - last.x, e.clientY - last.y) < 24) {
        this.lastDrawingPress = null;
        if (['text', 'label'].includes(d.type)) this.openTextEditor(d);
        else this.openSettingsModal(e.target.closest?.('.drawing-user-text') ? 'text' : null);
        return;
      }
      this.lastDrawingPress = { id: d.id, at: now, x: e.clientX, y: e.clientY };
    }
    // Track an unmoved click so selection does not commit a history snapshot.
    this.clickCandidate = { id, target: e.target, x: e.clientX, y: e.clientY, pointer: e.pointerId, pointerType: e.pointerType };
    if (!d || d.locked) return;
    this.drag = { id, start: point, original: clone(d), doc: clone(this.history.doc), ids: [...this.selection],
      handle: this.selection.size === 1 ? e.target.getAttribute('data-handle') : null, pointer: e.pointerId };
    this.pending = clone(this.history.doc); this.host.setPointerCapture(e.pointerId);
  }
  marqueePoint(event) {
    const rect = this.host.getBoundingClientRect(), { width, height } = this.dimensions();
    return { x: Math.max(0, Math.min(width, event.clientX - rect.left)),
      y: Math.max(0, Math.min(height, event.clientY - rect.top)) };
  }
  marqueeBounds({ start, end }) {
    return { x: Math.min(start.x, end.x), y: Math.min(start.y, end.y),
      width: Math.abs(start.x - end.x), height: Math.abs(start.y - end.y) };
  }
  move(e) {
    if (this.marquee?.id === e.pointerId) {
      e.preventDefault(); e.stopImmediatePropagation();
      this.marquee.end = this.marqueePoint(e);
      this.render();
      return;
    }
    if (e.target.closest?.('#chart-watermark,.pane-study-label,#mobile-swipe-overlay,.selection-toolbar')) return;
    const c = this.clickCandidate;
    if (c && c.pointer === e.pointerId && Math.hypot(e.clientX - c.x, e.clientY - c.y) > 4) this.clickCandidate = null;
    if (!this.draft && !this.drag) return;
    const point = this.unproject(e, !!this.drag || !!this.brushing); if (!point) return;
    if (this.brushing && this.draft?.type === 'brush') {
      const last = this.draft.points.at(-1);
      if (!last || Math.abs(point.time - last.time) > 0 || Math.abs(point.price - last.price) > 0) {
        this.draft.points.push(point);
        if (this.draft.points.length > 2000) this.draft.points = compactBrush(this.draft.points);
        this.render();
      }
      return;
    }
    if (this.draft && !onePoint(this.draft.type) && this.draft.type !== 'brush') {
      const { id, type, points: [anchor] } = this.draft;
      this.draft = this.makeStyledDrawing(type, [anchor, this.constrainAnchor(type, anchor, point, e)], this.draft); this.draft.id = id;
      this.render();
    }
    if (!this.drag) return;
    e.preventDefault(); e.stopImmediatePropagation();
    const { original, start, handle } = this.drag, d = clone(original);
    if (this.drag.ids.length > 1) {
      try { this.pending = translateSelection(this.drag.doc, this.drag.ids, point.time - start.time, point.price - start.price); this.render(); } catch {}
      return;
    }
    if (!handle) {
      const dt = point.time - start.time, dp = point.price - start.price;
      d.points = d.points.map(p => ({ time: p.time + dt, price: p.price + dp }));
      if (isPosition(d)) d.target += dp;
    } else if (handle === 'target') d.target = point.price;
    else if (isPosition(d) && handle === 'width') d.points[1].time = point.time;
    else if (handle === 'entry') d.points[0].price = point.price;
    else if (handle === 'stop') d.points[1].price = point.price;
    else if (d.type === 'horizontal' && handle === 'p0') d.points[0].price = point.price;
    else if (d.type === 'rectangle' && handle.startsWith('r')) {
      const [, timeAnchor, priceAnchor] = handle;
      if (timeAnchor !== '-') d.points[timeAnchor].time = point.time;
      if (priceAnchor !== '-') d.points[priceAnchor].price = point.price;
    }
    else {
      const i = Number(handle.slice(1));
      d.points[i] = this.constrainAnchor(d.type, d.points[1 - i], point, e);
    }
    if (validDrawing(d)) {
      this.pending.drawings = this.pending.drawings.map(item => item.id === d.id ? d : item);
      this.render();
      if (isPosition(d)) this.showLiveStats(d);
    }
  }
  up(e) {
    if (this.marquee?.id === e.pointerId) {
      const box = this.marqueeBounds({ ...this.marquee, end: this.marqueePoint(e) });
      this.marquee = null;
      if (this.host.hasPointerCapture(e.pointerId)) this.host.releasePointerCapture(e.pointerId);
      if (Math.hypot(box.width, box.height) < 5) { this.render(); return; }
      const ids = new Set(this.selection);
      for (const group of this.svg.querySelectorAll('g[data-id]')) {
        const bounds = group.getBBox();
        if (bounds.x <= box.x + box.width && bounds.x + bounds.width >= box.x &&
            bounds.y <= box.y + box.height && bounds.y + bounds.height >= box.y) ids.add(group.dataset.id);
      }
      this.selectObjects([...ids]);
      return;
    }
    if (this.mobilePlacement?.id === e.pointerId) {
      const placement = this.mobilePlacement;
      this.mobilePlacement = null;
      if (this.host.hasPointerCapture(e.pointerId)) this.host.releasePointerCapture(e.pointerId);
      if (Math.hypot(e.clientX - placement.x, e.clientY - placement.y) >= (e.pointerType === 'touch' ? 10 : 5)) {
        const point = this.unproject(e, true);
        if (point && this.draft) {
          const id = this.draft.id;
          this.draft = this.makeStyledDrawing(this.draft.type, [this.draft.points[0], point], this.draft);
          this.draft.id = id; this.finish();
        }
      }
      return;
    }
    if (this.brushing) {
      this.brushing = false;
      if (this.host.hasPointerCapture(e.pointerId)) this.host.releasePointerCapture(e.pointerId);
      this.finish();
      return;
    }
    const candidate = this.clickCandidate;
    if (candidate && candidate.pointer === e.pointerId) {
      this.clickCandidate = null;
      if (this.host.hasPointerCapture(e.pointerId)) this.host.releasePointerCapture(e.pointerId);
      this.drag = null; this.pending = null;
      // Left-click selects and keeps the selection toolbar reachable. The
      // action menu is opened only by right-click / long-press.
      return;
    }
    if (!this.drag) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (this.host.hasPointerCapture(e.pointerId)) this.host.releasePointerCapture(e.pointerId);
    const next = this.pending; this.drag = null; this.pending = null;
    if (next) this.commit(next);
  }
  // Reset only the in-flight drawing. Unlike cancel(), the selected tool stays
  // active so a brush stroke (or a single click) does not silently switch to cursor.
  clearDraft() {
    this.draft = null; this.pending = null; this.brushing = false;
    this.host.dataset.drawingTool = this.tool;
    this.toolButtons().forEach(b => b.setAttribute('aria-pressed', String(b.dataset.tool === this.tool)));
    this.render();
  }
  makeStyledDrawing(type, points, previousDraft) {
    const drawing = makeDrawing(type, points);
    if (type === 'fibonacci') {
      const style = previousDraft ? drawingStyleOf(previousDraft) : this.toolStyles[type];
      if (style) {
        const styled = applyTemplateStyle(drawing, style);
        if (!previousDraft && Array.isArray(styled.fibIntervals) && !styled.fibIntervals.includes(this.getInterval().slice(-1))) {
          delete styled.fibIntervals;
        }
        if (validDrawing(styled)) return styled;
      }
    }
    if (previousDraft) return Object.assign(drawing, normalizeStyle(previousDraft));
    const style = this.toolStyles[type];
    if (!style) return drawing;
    const styled = { ...drawing };
    for (const field of STYLE_FIELDS) {
      if (style[field] != null) styled[field] = style[field];
    }
    // Coincident anchors and a one-point brush are valid drafts only.
    const sample = makeDrawing(type, [{ time: 1, price: 100 }, { time: 2, price: 98 }].slice(0, onePoint(type) ? 1 : 2));
    return validDrawing({ ...sample, ...normalizeStyle(styled) }) ? styled : drawing;
  }
  rememberStyle(draw, fields = STYLE_FIELDS) {
    const style = normalizeStyle(draw);
    const next = { ...readPreference(TOOL_STYLES_KEY) };
    next[draw.type] = { ...next[draw.type], ...Object.fromEntries(fields.map(key => [key, style[key]])) };
    if (draw.type === 'fibonacci') next[draw.type] = drawingStyleOf(draw);
    this.toolStyles = next;
    writePreference(TOOL_STYLES_KEY, next);
  }
  finish() {
    const d = this.draft; if (!d || !validDrawing(d)) return;
    if (d.type === 'brush' && d.points.length < 2) { this.clearDraft(); return; }
    if (!onePoint(d.type) && Math.abs(d.points[0].time - d.points[1].time) < .001 &&
      Math.abs(d.points[0].price - d.points[1].price) < .000001) return;
    const next = clone(this.history.doc); next.drawings.push(d);
    this.selected = d.id;
    // Brush stays armed for the next stroke; other tools return to cursor so a
    // finished line can be resized or moved immediately.
    if (d.type === 'brush') this.clearDraft(); else this.cancel();
    this.commit(next);
    if (d.type === 'text' || d.type === 'label') this.openTextEditor(d);
  }
  // Type directly on the chart instead of hunting through the properties
  // panel. Enter commits, Shift+Enter adds a line, Escape cancels.
  openTextEditor(d = this.current()) {
    if (!d || d.locked || !['text', 'label'].includes(d.type)) return false;
    this.closeTextEditor();
    const p = this.project(d.points[0]);
    if (!p) return false;
    const size = d.fontSize || 14;
    const editor = document.createElement('textarea');
    editor.id = 'drawing-inline-text';
    editor.className = 'drawing-inline-text';
    editor.value = d.text || '';
    editor.maxLength = 600;
    editor.rows = Math.max(1, Math.min(6, String(d.text || '').split('\n').length));
    editor.setAttribute('aria-label', 'Çizim metni');
    editor.style.left = Math.max(4, p.x) + 'px';
    editor.style.top = Math.max(4, p.y - size) + 'px';
    editor.style.fontSize = size + 'px';
    editor.style.color = d.textColor || '#e8eefc';
    this.host.appendChild(editor);
    this.textEditor = editor;
    editor.focus(); editor.select();
    let done = false;
    const finish = commit => {
      if (done) return; done = true;
      const value = editor.value.trim();
      editor.remove(); this.textEditor = null;
      if (!commit) return;
      const next = clone(this.history.doc);
      const target = next.drawings.find(x => x.id === d.id);
      if (!target) return;
      target.text = value || ({ label: 'Etiket', text: 'Metin' })[target.type] || '';
      this.selected = d.id;
      this.commit(next);
    };
    editor.addEventListener('keydown', e => {
      if (e.key === 'Escape') { e.preventDefault(); finish(false); }
      else if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); finish(true); }
    });
    editor.addEventListener('blur', () => finish(true));
    return true;
  }
  closeTextEditor() {
    if (!this.textEditor) return;
    const editor = this.textEditor;
    this.textEditor = null;
    editor.remove();
  }
  commit(next) {
    try { if (this.history.commit(next)) this.changed(); return true; }
    catch { this.status.textContent = 'Çizim kaydedilemedi · geçersiz değer veya çizim sınırı (300)'; this.refresh(); }
  }
  changed() {
    const ids = new Set(this.history.doc.drawings.map(d => d.id));
    this.selection = new Set([...this.selection].filter(id => ids.has(id)));
    if (!this.selection.has(this.primary)) this.primary = [...this.selection].at(-1) || null;
    if (this.context) this.store.save(this.context, this.history.doc);
    this.refresh();
  }
  action(action, ids = [...this.selection]) {
    if (!this.ready) return;
    this.cancel();
    const next = clone(this.history.doc), selected = next.drawings.filter(d => ids.includes(d.id)); if (!selected.length) return;
    if (action === 'lock') { const value = selected.some(d => !d.locked); for (const d of selected) d.locked = value; }
    if (action === 'hide') { const value = selected.some(d => !d.hidden); for (const d of selected) d.hidden = value; }
    if (action === 'remove') next.drawings = next.drawings.filter(d => !ids.includes(d.id) || d.locked);
    if (action === 'copy') {
      const copies = selected.map(d => {
        const copy = clone(d); copy.id = crypto.randomUUID(); copy.locked = false; copy.hidden = false;
        copy.points.forEach(p => { p.time += this.step() * 3; }); return copy;
      });
      next.drawings.push(...copies); this.selection = new Set(copies.map(d => d.id)); this.primary = copies.at(-1).id;
    }
    if (action === 'front' || action === 'back') {
      const chosen = selected.filter(d => !d.locked), chosenIds = new Set(chosen.map(d => d.id));
      const rest = next.drawings.filter(d => !chosenIds.has(d.id));
      next.drawings = action === 'front' ? [...rest, ...chosen] : [...chosen, ...rest];
    }
    if (action === 'ungroup') for (const d of selected) if (!d.locked) delete d.group;
    this.commit(next);
  }
  groupSelection() {
    if (!this.ready || !this.selection.size) return;
    const ids = [...this.selection], context = this.context;
    const modal = chartDialog(`<div class="dialog-header"><h3>Seçimi klasörde grupla</h3><button class="icon-button" data-close aria-label="Kapat">${icon('close')}</button></div>
      <form><label>Klasör adı <input name="group" maxlength="60" required autocomplete="off"></label><div class="settings-actions"><button class="apply">Grupla</button></div></form>`);
    modal.box.querySelector('[data-close]').onclick = modal.close;
    modal.box.querySelector('form').onsubmit = e => {
      e.preventDefault(); if (this.context !== context) { modal.close(); return; }
      const name = modal.box.querySelector('input').value.trim(); if (!name) return;
      const next = clone(this.history.doc);
      for (const d of next.drawings) if (ids.includes(d.id) && !d.locked) d.group = name;
      this.commit(next); modal.close();
    };
    modal.box.querySelector('input').focus();
  }
  rename(id) {
    const drawing = this.history.doc.drawings.find(d => d.id === id); if (!drawing || drawing.locked) return;
    const context = this.context;
    const modal = chartDialog(`<div class="dialog-header"><h3>Nesne adı</h3><button class="icon-button" data-close aria-label="Kapat">${icon('close')}</button></div><form><input name="name" aria-label="Nesne adı" maxlength="80" required><div class="settings-actions"><button class="apply">Kaydet</button></div></form>`);
    modal.box.querySelector('input').value = drawing.name || toolNames[drawing.type];
    modal.box.querySelector('[data-close]').onclick = modal.close;
    modal.box.querySelector('form').onsubmit = e => {
      e.preventDefault(); if (this.context !== context) { modal.close(); return; }
      const next = clone(this.history.doc), d = next.drawings.find(d => d.id === id);
      if (d && !d.locked) { d.name = modal.box.querySelector('input').value.trim(); this.commit(next); }
      modal.close();
    };
    modal.box.querySelector('input').select();
  }
  keydown(e) {
    if (document.querySelector('dialog[open]') || e.target.closest?.('[data-toolbar-grip]')) return;
    if (e.key === 'Escape') { this.cancel({ clearSelection: true }); e.preventDefault(); return; }
    if (e.target.closest?.('input,textarea,select,[contenteditable=true]')) return;
    const chartFocus = this.host.contains(e.target) || e.target.closest?.('#drawing-objects') || e.target === document.body;
    if ((e.ctrlKey || e.metaKey) && chartFocus && e.key.toLowerCase() === 'a') { e.preventDefault(); e.stopImmediatePropagation(); this.selectAll(); return; }
    if ((e.ctrlKey || e.metaKey) && chartFocus && e.key.toLowerCase() === 'g') { e.preventDefault(); e.stopImmediatePropagation(); e.shiftKey ? this.action('ungroup') : this.groupSelection(); return; }
    if ((e.ctrlKey || e.metaKey) && chartFocus && e.key.toLowerCase() === 'd' && this.selection.size) { e.preventDefault(); e.stopImmediatePropagation(); this.action('copy'); return; }
    if (this.selection.size && this.host.contains(e.target) && !e.target.closest?.('#chart-watermark,.pane-study-label,#mobile-swipe-overlay') && ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) {
      e.preventDefault(); e.stopImmediatePropagation();
      const multiplier = e.shiftKey ? 10 : 1, current = this.current();
      const y = this.series.priceToCoordinate(current.points[0].price), p = y == null ? null : this.series.coordinateToPrice(y - 1);
      const dp = p == null ? 0 : p - current.points[0].price;
      try { this.commit(translateSelection(this.history.doc, this.selection, (e.key === 'ArrowRight' ? this.step() : e.key === 'ArrowLeft' ? -this.step() : 0) * multiplier,
        (e.key === 'ArrowUp' ? dp : e.key === 'ArrowDown' ? -dp : 0) * multiplier)); } catch {}
      return;
    }
    if ((e.ctrlKey || e.metaKey) && ['z', 'y'].includes(e.key.toLowerCase())) {
      if (this.routeHistory?.(e.shiftKey || e.key.toLowerCase() === 'y' ? 'redo' : 'undo')) { e.preventDefault(); return; }
      e.preventDefault(); this.cancel();
      if (this.ready && ((e.shiftKey || e.key.toLowerCase() === 'y') ? this.history.redo() : this.history.undo())) this.changed();
    } else if (e.key === 'Delete' || e.key === 'Backspace') { if (this.selected) { e.preventDefault(); this.action('remove'); } }
  }
  render() {
    if (!this.svg) return;
    const hint = $('mobile-draw-hint');
    if (hint) {
      const active = this.tool;
      const selected = this.isPhone() && this.drawingsVisible ? this.current() : null;
      let text = selected ? `${selected.name || toolNames[selected.type]} seçildi` : '';
      if (active !== 'cursor') {
        const step = active === 'brush' ? 'basılı tutup sürükleyin'
          : active === 'delete' ? 'silinecek çizimi seçin'
          : onePoint(active) ? 'yerleştirmek için bir nokta seçin'
          : this.draft ? 'ikinci noktayı seçin' : 'başlangıç noktasını seçin';
        text = `${toolNames[active]} · ${step}`;
        if (!this.isPhone()) text += HORIZONTAL_WITH_SHIFT.has(active) && this.draft ? ' · Shift: yatay · Esc: iptal' : ' · Esc: iptal';
      }
      if (hint.textContent !== text) hint.textContent = text;
      hint.hidden = !text;
    }
    const { width, height } = this.dimensions();
    this.svg.setAttribute('width', Math.max(0, width)); this.svg.setAttribute('height', Math.max(0, height));
    const fragment = document.createDocumentFragment();
    const price = Number(this.getBars?.().at(-1)?.close);
    for (const d of (this.pending || this.history.doc).drawings) {
      if (d.hidden || (d.type === 'fibonacci' && d.fibIntervals && !d.fibIntervals.includes(this.getInterval().slice(-1)))) continue;
      const g = renderDrawing(d, p => this.project(p), width, height, this.selection.has(d.id), false, this.selection.size === 1, price, this.isPhone(), this.getBars());
      if (g) fragment.append(g);
    }
    if (this.draft) {
      const g = renderDrawing(this.draft, p => this.project(p), width, height, false, true, true, price, this.isPhone(), this.getBars());
      if (g) fragment.append(g);
    }
    if (this.snapPreview && (this.draft || this.drag?.handle)) {
      const p = this.project(this.snapPreview);
      if (p) {
        const ring = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
        for (const [k,v] of Object.entries({cx:p.x, cy:p.y, r:7, stroke:'#58c4ff', fill:'#2962ff33', 'stroke-width':2, 'pointer-events':'none'})) {
          ring.setAttribute(k,v);
        }
        fragment.append(ring);
      }
    }
    if (this.marquee) {
      const box = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      for (const [key, value] of Object.entries(this.marqueeBounds(this.marquee))) box.setAttribute(key, value);
      box.setAttribute('class', 'drawing-marquee');
      fragment.append(box);
    }
    this.svg.replaceChildren(fragment);
    this.positionSelectionToolbar();
  }
  positionSelectionToolbar() {
    const bar = $('drawing-selection'), drawing = this.current();
    if (!bar || bar.hidden || !drawing || this.isPhone()) return;
    const { width, height } = this.dimensions();
    const first = this.project(drawing.points[0]), last = this.project(drawing.points.at(-1));
    if (!width || !height || !first || !last) return;
    const x = (first.x + last.x) / 2;
    const y = (first.y + last.y) / 2;
    const maxX = Math.max(8, width - bar.offsetWidth - 8), maxY = Math.max(8, height - bar.offsetHeight - 8);
    let left = x - bar.offsetWidth / 2, top = y - bar.offsetHeight - 20;
    if (top < 8) top = y + 20;
    if (drawing.type === 'fibonacci' || drawing.type === 'rectangle') {
      top = Math.min(first.y, last.y) - bar.offsetHeight - 22;
      if (top < 8) top = Math.max(first.y,last.y) + 18;
    }
    if (isPosition(drawing)) {
      const target = this.project({ time: drawing.points[0].time, price: drawing.target });
      const positionTop = Math.min(first.y, last.y, target?.y ?? first.y);
      const positionBottom = Math.max(first.y, last.y, target?.y ?? first.y);
      top = positionTop - bar.offsetHeight - 18;
      if (top < 8) top = positionBottom + 22;
      if (top > maxY) {
        top = 8;
        left = Math.max(first.x, last.x) + 12;
        if (left > maxX) left = Math.min(first.x, last.x) - bar.offsetWidth - 12;
      }
    }
    const preferred = this.actionBarPosition;
    if (Number.isFinite(preferred?.x) && Number.isFinite(preferred?.y)) {
      left = preferred.x; top = preferred.y;
    }
    bar.style.left = `${Math.max(8, Math.min(maxX, left))}px`;
    const clampedTop = Math.max(8, Math.min(maxY, top));
    bar.style.top = `${clampedTop}px`;
    const below = height - clampedTop - bar.offsetHeight;
    bar.classList.toggle('drawing-menu-up', below < 240 && below < clampedTop);
  }
  actionBarGrip(bar) {
    const grip = document.createElement('button');
    grip.type = 'button'; grip.className = 'drawing-selection-grip'; grip.innerHTML = icon('grip');
    grip.title = 'Araç çubuğunu taşı · çift tıklayarak sıfırla';
    grip.setAttribute('aria-label', grip.title);
    let drag;
    grip.onpointerdown = event => {
      if (event.button !== 0) return;
      event.stopPropagation();
      drag = { id: event.pointerId, x: event.clientX - bar.offsetLeft, y: event.clientY - bar.offsetTop };
      grip.setPointerCapture(event.pointerId);
    };
    grip.onpointermove = event => {
      if (drag?.id !== event.pointerId) return;
      this.actionBarPosition = { x: event.clientX - drag.x, y: event.clientY - drag.y };
      this.positionSelectionToolbar();
    };
    grip.onlostpointercapture = () => {
      drag = null;
      if (!this.actionBarPosition) return;
      this.actionBarPosition = { x: bar.offsetLeft, y: bar.offsetTop };
      writePreference(SELECTION_POSITION_KEY, this.actionBarPosition);
    };
    const reset = () => {
      this.actionBarPosition = null;
      writePreference(SELECTION_POSITION_KEY, null);
      this.positionSelectionToolbar();
    };
    grip.ondblclick = reset;
    grip.onkeydown = event => { if (event.key === 'Home') { event.preventDefault(); reset(); } };
    return grip;
  }
  refresh() {
    this.toolButtons().forEach(b => { b.disabled = !this.ready; });
    if (!this.hasActivePane?.()) {
      $('drawing-undo').disabled = !this.ready || !this.history.past.length;
      $('drawing-redo').disabled = !this.ready || !this.history.future.length;
    }
    $('drawing-cloud-retry').disabled = !this.ready || !this.context?.remote;
    this.render(); this.updatePanel();
    const selection = $('drawing-selection'), d = this.current();
    if (selection) {
      const wasHidden = selection.hidden;
      selection.hidden = !d || d.hidden || !this.drawingsVisible;
      if (wasHidden && !selection.hidden) this.toolbarShownAt = Date.now();
      selection.replaceChildren();
      if (d) {
        if (!this.isPhone()) selection.append(this.actionBarGrip(selection));
        // TradingView-style templates: the icon sits right of the grip so the
        // selected drawing's saved colours/settings can be re-applied or a new
        // preset captured from the current style in one click.
        if (!this.isPhone() && this.selection.size === 1) selection.append(this.templateMenu(d));
        const name = document.createElement('small'); name.textContent = this.selection.size > 1 ? `${this.selection.size} seçili` : d.name || toolNames[d.type]; selection.append(name);
        if (!this.isPhone() && this.selection.size === 1 && !d.locked) {
          const applyStyle = (key, value) => {
            const next = clone(this.history.doc);
            const target = next.drawings.find(item => item.id === d.id && !item.locked);
            if (!target) return;
            target[key] = value;
            if (this.commit(next)) this.rememberStyle(target, [key]);
           };
           const style = normalizeStyle(d);
           const colors = d.type === 'rectangle' ? [['color', 'Çizgi rengi', 'strokeOpacity'], ['fillColor', 'Dolgu rengi', 'fillOpacity']] :
            isPosition(d) ? [['color', 'Giriş çizgisi rengi', 'strokeOpacity'], ['profitColor', 'Hedef rengi', 'fillOpacity'], ['lossColor', 'Stop rengi', 'fillOpacity']] :
            [['color', 'Çizgi rengi', 'strokeOpacity']];
           for (const [key, title, opacityKey] of colors) {
            const palette = document.createElement('details');
            palette.className = 'drawing-quick-swatches drawing-swatches';
            palette.name = 'drawing-toolbar-style';
            palette.dataset.colorKey = key;
            const summary = document.createElement('summary');
            summary.title = title;
            summary.setAttribute('aria-label', title);
            summary.style.setProperty('--quick-color', style[key]);
            const well = document.createElement('span');
            well.className = 'drawing-color-well';
            summary.append(well);
            const panel = document.createElement('div');
            const custom = document.createElement('label');
            custom.className = 'drawing-custom-color';
            const customInput = document.createElement('input');
            customInput.type = 'color';
            customInput.value = style[key];
            customInput.setAttribute('aria-label', title + ' · özel renk');
            customInput.onchange = () => applyStyle(key, customInput.value);
            custom.append(customInput, 'Özel renk');
            const swatches = document.createElement('div');
            swatches.className = 'drawing-preset-grid';
            for (const color of DRAWING_COLORS) {
             const button = document.createElement('button');
             button.type = 'button';
             button.style.setProperty('--swatch', color);
             button.setAttribute('aria-label', title + ': ' + color);
             button.setAttribute('aria-pressed', String(customInput.value === color));
             button.onclick = () => applyStyle(key, color);
             swatches.append(button);
            }
            const opacity = document.createElement('label');
            opacity.className = 'drawing-palette-opacity';
            const caption = document.createElement('span');
            const range = document.createElement('input');
            range.type = 'range'; range.min = '0'; range.max = '1'; range.step = '0.01';
            range.value = style[opacityKey];
            const opacityTitle = opacityKey === 'fillOpacity' ? 'Dolgu opaklığı' : 'Çizgi opaklığı';
            range.setAttribute('aria-label', opacityTitle);
            const showValue = () => { caption.textContent = opacityTitle + ' · %' + Math.round(range.valueAsNumber * 100); };
            showValue();
            range.oninput = showValue;
            range.onchange = () => applyStyle(opacityKey, range.valueAsNumber);
            opacity.append(caption, range);
            panel.append(custom, swatches, opacity);
            palette.append(summary, panel);
            selection.append(palette);
          }
          if (!['text', 'label'].includes(d.type)) {
            const dropdowns = [
              ['width', 'Çizgi kalınlığı', [1, 2, 3, 4].map(width => [width, `${width} px`])],
              ['lineStyle', 'Çizgi tipi', LINE_STYLES]
            ];
            for (const [key, title, choices] of dropdowns) {
              const menu = document.createElement('details');
              menu.className = 'drawing-line-menu'; menu.name = 'drawing-toolbar-style';
              const summary = document.createElement('summary');
              summary.title = title; summary.setAttribute('aria-label', title);
              const options = document.createElement('div');
              const preview = value => {
                const line = document.createElement('span');
                line.className = 'drawing-line-sample';
                line.style.borderTopStyle = key === 'lineStyle' ? value : 'solid';
                line.style.borderTopWidth = key === 'width' ? `${value}px` : '2px';
                line.setAttribute('aria-hidden', 'true');
                return line;
              };
              summary.append(preview(style[key]));
              if (key === 'width') summary.append(`${style.width} px`);
              for (const [value, name] of choices) {
                const button = document.createElement('button');
                button.type = 'button';
                button.append(preview(value), name);
                button.setAttribute('aria-pressed', String(style[key] === value));
                button.onclick = () => { menu.open = false; applyStyle(key, value); };
                options.append(button);
              }
              menu.append(summary, options); selection.append(menu);
            }
          }
        }
        const actions = this.selection.size > 1 ? [['group', 'folder', 'Seçimi grupla'], ['copy', 'layers', 'Seçimi kopyala'], ['lock', 'lock', 'Seçimi kilitle/aç'], ['remove', 'delete', 'Seçili çizimleri sil']] :
          [['settings', 'settings', 'Çizim ayarları'], ['copy', 'layers', 'Çizimi kopyala'], ['remove', 'delete', 'Seçili çizimi sil']];
        for (const [action, glyph, label] of actions) {
          const b = document.createElement('button'); b.type = 'button'; b.innerHTML = icon(glyph); b.title = label; b.setAttribute('aria-label', label);
          b.disabled = action === 'remove' && this.history.doc.drawings.filter(d => this.selection.has(d.id)).every(d => d.locked);
          b.onclick = () => { if (action === 'settings') this.openSettingsModal(); else if (action === 'group') this.groupSelection(); else this.action(action); };
          selection.append(b);
        }
        this.positionSelectionToolbar();
      }
    }
  }
  openSettingsModal(tab = null) {
    const drawing = this.current();
    if (!drawing || this.selection.size !== 1 || this.settingsModal) return;
    this.updatePanel();
    if (this.isPhone() && drawing.type !== 'fibonacci') {
      this.manager.hidden = false;
      if (tab === 'text') setTimeout(() => $('drawing-text')?.focus(), 0);
      return;
    }
    const form = $('drawing-settings'), parent = form.parentElement;
    const modal = this.settingsModal = chartDialog(`<div class="dialog-header"><h3></h3><button class="icon-button" type="button" aria-label="Kapat">${icon('close')}</button></div><p class="drawing-dialog-error" role="alert" hidden></p>`, 'drawing-settings-dialog');
    modal.overlay.setAttribute('aria-label', toolNames[drawing.type]);
    modal.overlay.dataset.drawingType = drawing.type;
    modal.box.querySelector('h3').textContent = toolNames[drawing.type];
    modal.box.append(form);
    modal.box.querySelector('button').onclick = modal.close;
    const moved = [];
    for (const id of ['drawing-style-fields', 'drawing-coordinate-fields']) {
      const field = $(id), placeholder = document.createComment(id);
      field.before(placeholder);
      moved.push([field, placeholder]);
      $('drawing-advanced').before(field);
    }
    const tabs = document.createElement('nav');
    tabs.className = 'drawing-dialog-tabs';
    tabs.setAttribute('aria-label', 'Çizim ayarı bölümleri');
    const sections = [['style', 'Stil'], ['visibility', 'Görünürlük']];
    if (!$('drawing-text-row').hidden) sections.splice(1, 0, ['text', 'Metin']);
    if (!$('drawing-coordinate-fields').hidden) sections.splice(-1, 0, ['coordinates', 'Koordinatlar']);
    const show = value => {
      form.dataset.drawingTab = value;
      for (const button of tabs.children) button.setAttribute('aria-pressed', String(button.dataset.tab === value));
    };
    for (const [key, label] of sections) {
      const button = document.createElement('button');
      button.type = 'button'; button.dataset.tab = key; button.textContent = label;
      button.onclick = () => show(key);
      tabs.append(button);
    }
    const cancel = document.createElement('button');
    cancel.type = 'button'; cancel.className = 'drawing-settings-cancel'; cancel.textContent = 'İptal'; cancel.onclick = modal.close;
    form.querySelector('[type=submit]').before(cancel);
    form.before(tabs);
    show(tab && sections.some(([key]) => key === tab) ? tab
      : drawing.type === 'text' || drawing.type === 'label' ? 'text' : 'style');
    if (tab === 'text') setTimeout(() => $('drawing-text')?.focus(), 0);
    modal.overlay.addEventListener('close', () => {
      for (const [field, placeholder] of moved) placeholder.replaceWith(field);
      delete form.dataset.drawingTab;
      cancel.remove();
      parent.append(form);
      this.settingsModal = null;
      this.updatePanel();
    }, { once: true });
  }
  renderCoordinateEditor(d) {
    const fieldset = $('drawing-coordinate-fields'), host = $('drawing-anchors');
    if (!fieldset || !host) return;
    const supported = !['brush', 'long', 'short'].includes(d?.type) && d?.points?.length <= 20;
    fieldset.hidden = !supported || this.selection.size !== 1;
    if (fieldset.hidden) { host.replaceChildren(); return; }
    host.replaceChildren(...d.points.map((point, index) => {
      const row = document.createElement('div');
      row.className = 'anchor-row'; row.dataset.anchor = String(index);
      const timeLabel = document.createElement('label'); timeLabel.textContent = `${index + 1}. nokta · zaman (UTC sn)`;
      const time = document.createElement('input'); time.type = 'number'; time.step = 'any'; time.value = String(point.time);
      time.dataset.time = ''; time.disabled = !!d.locked;
      timeLabel.append(time);
      const priceLabel = document.createElement('label'); priceLabel.textContent = `${index + 1}. nokta · fiyat`;
      const price = document.createElement('input'); price.type = 'number'; price.step = 'any'; price.min = '0'; price.value = String(point.price);
      price.dataset.price = ''; price.disabled = !!d.locked;
      priceLabel.append(price);
      row.append(timeLabel, priceLabel);
      return row;
    }));
  }
  propertyFieldKey(el) {
    if (el.id) return el.id;
    if (el.closest('#fib-visibility')) return `fib-visible-${el.value}`;
    const anchor = el.closest('[data-anchor]');
    if (!anchor) return null;
    return `anchor-${anchor.dataset.anchor}-${el.dataset.time !== undefined ? 'time' : 'price'}`;
  }
  capturePropertyDraft(id) {
    const form = $('drawing-settings');
    if (!id || form.hidden) return;
    const values = {};
    form.querySelectorAll('[data-edit], [data-time], [data-price]').forEach(el => {
      const key = this.propertyFieldKey(el);
      if (key) values[key] = el.type === 'checkbox' ? el.checked : el.value;
    });
    this.propertyDrafts.set(id, values);
  }
  restorePropertyDraft(id) {
    const draft = this.propertyDrafts.get(id);
    if (!draft) return false;
    $('drawing-settings').querySelectorAll('[data-edit], [data-time], [data-price]').forEach(el => {
      const key = this.propertyFieldKey(el);
      if (!key || !(key in draft)) return;
      if (el.type === 'checkbox') el.checked = !!draft[key]; else el.value = draft[key];
    });
    return true;
  }
  updatePanel() {
    this.tree?.render();
    $('drawing-empty').hidden = !!this.history.doc.drawings.length;
    const d = this.current(), form = $('drawing-settings'), single = !!d && this.selection.size === 1;
    const nextId = single ? d.id : null;
    // Switching selection must not discard unsaved form values. Snapshot the
    // previous object before the shared form is repopulated for the next one.
    if (this.propertyDraftId && this.propertyDraftId !== nextId) this.capturePropertyDraft(this.propertyDraftId);
    this.propertyDraftId = nextId;
    form.hidden = !single;
    $('drawing-selected-name').textContent = this.selection.size > 1 ? `${this.selection.size} seçili` : d ? d.name || toolNames[d.type] : '';
    $('drawing-property-type').textContent = single ? toolNames[d.type] : this.selection.size > 1 ? `${this.selection.size} nesne` : '—';
    $('drawing-property-hint').hidden = single;
    if (!single) {
      this.renderCoordinateEditor(null);
      this.settingsModal?.close();
      return;
    }
    this.renderCoordinateEditor(d);
    $('fib-visibility').hidden = d.type !== 'fibonacci';
    if (d.type === 'fibonacci') {
      for (const field of $('fib-visibility').querySelectorAll('input')) field.checked = !d.fibIntervals || d.fibIntervals.includes(field.value);
      this.populateFibLevels(d);
    }
    const style = normalizeStyle(d);
    if (!this.restorePropertyDraft(d.id)) {
       $('drawing-color').value = style.color;
       $('drawing-stroke-opacity').value = style.strokeOpacity;
      const width = $('drawing-width');
      width.querySelector('[data-legacy]')?.remove();
      if (style.width > 4) {
        const legacy = new Option(`${style.width} px`, style.width);
        legacy.dataset.legacy = '';
        width.add(legacy);
      }
      width.value = style.width;
      $('drawing-line-style').value = style.lineStyle; $('drawing-fill-color').value = style.fillColor;
      $('drawing-fill-opacity').value = style.fillOpacity; $('drawing-corner-radius').value = style.cornerRadius;
      $('drawing-show-labels').checked = style.showLabels; $('drawing-dynamic-colors').checked = style.dynamicColors;
      $('drawing-profit-color').value = style.profitColor; $('drawing-loss-color').value = style.lossColor;
      $('drawing-text').value = d.text || ''; $('drawing-font-size').value = d.fontSize || 14;
      $('drawing-text-color').value = d.textColor || style.color;
      if (d.type === 'fibonacci') {
        $('fib-trend').checked = d.fibTrend !== false;
        $('fib-background').checked = d.fibBackground === true;
        $('fib-left').checked = !!d.fibExtendLeft;
        $('fib-right').checked = !!d.fibExtendRight;
        $('fib-log').checked = !!d.fibLog;
        $('fib-format').value = d.fibFormat ?? 'value';
        $('fib-align').value = d.fibAlign ?? 'left';
        $('fib-size').value = d.fibSize ?? 11;
        $('fib-opacity').value = Math.round((d.fibOpacity ?? .12)*100);
        $('fib-reverse').checked = d.reversed; $('fib-prices').checked = d.showPrices;
        $('fib-template-name').value = '';
      }
      if (isPosition(d)) {
        $('position-entry').value = d.points[0].price; $('position-stop').value = d.points[1].price; $('position-target').value = d.target;
        $('position-risk-amount').value = d.riskAmount ?? '';
        $('position-size').value = d.positionSize ?? '';
        $('position-account-risk').value = d.accountRiskPercent ?? '';
      }
    }
    $('drawing-dynamic-fields').hidden = !isPosition(d);
    const fill = ['rectangle', 'label', 'ruler'].includes(d.type);
    $('drawing-stroke-opacity').closest('label').hidden = !['rectangle', 'brush'].includes(d.type);
    $('drawing-style-fields').hidden = !fill && !isPosition(d);
    $('drawing-fill-color').closest('label').hidden = !fill;
    $('drawing-fill-color').closest('label').nextElementSibling.hidden = !fill;
    for (const id of ['drawing-width', 'drawing-line-style']) {
      $(id).closest('label').hidden = ['text', 'label'].includes(d.type) && (d.type === 'text' || id === 'drawing-line-style');
    }
    $('drawing-show-labels').closest('label').hidden = d.type === 'brush';
    $('drawing-text-row').hidden = !supportsText(d);
    $('drawing-font-row').hidden = $('drawing-text-row').hidden;
    $('drawing-text-color-row').hidden = $('drawing-text-row').hidden;
    $('drawing-fib-fields').hidden = d.type !== 'fibonacci';
    $('fib-template-fields').hidden = d.type !== 'fibonacci';
    $('drawing-position-fields').hidden = !isPosition(d);
    $('position-risk-fields').hidden = !isPosition(d);
    if (d.type === 'fibonacci') {
      const hasAdvanced = EXTENSION_LEVELS.every(n => d.levels.includes(n));
      $('fib-advanced-toggle').textContent = hasAdvanced ? 'Gelişmiş seviyeleri kaldır' : 'Gelişmiş seviyeleri ekle';
      $('fib-templates').replaceChildren();
      let fibTemplateCount = 0;
      this.templates.forEach((t, i) => {
        if (templateType(t) !== 'fibonacci') return;
        fibTemplateCount += 1;
        const option = document.createElement('option'); option.value = i; option.textContent = t.name; $('fib-templates').append(option);
      });
      $('fib-template-load').disabled = d.locked || !fibTemplateCount;
    }
    if (isPosition(d)) this.showLiveStats(d);
    form.querySelectorAll('[data-edit], .drawing-swatches button').forEach(el => { el.disabled = d.locked; });
    $('fib-add').disabled = d.locked || $('fib-level-grid').childElementCount >= 30;
    $('drawing-lock').textContent = d.locked ? 'Kilidi aç' : 'Kilitle';
    $('drawing-hide').textContent = d.hidden ? 'Göster' : 'Gizle';
    $('drawing-remove').disabled = d.locked;
  }
  showLiveStats(d) {
    const stats = positionStats(d);
    const parts = [`RR 1:${stats.rr.toFixed(4)}`, `Risk %${stats.riskPercent.toFixed(4)}`, `Kazanç %${stats.gainPercent.toFixed(4)}`];
    if (Number.isFinite(stats.positionSize)) parts.push(`Büyüklük ${stats.positionSize.toFixed(4)}`);
    if (Number.isFinite(stats.riskAmount)) parts.push(`Risk tutarı ${stats.riskAmount.toFixed(4)}`);
    $('position-stats').textContent = parts.join(' · ');
  }
  applySettings() {
    const next = clone(this.history.doc), d = next.drawings.find(x => x.id === this.selected); if (!d || d.locked) return false;
    d.color = $('drawing-color').value; d.width = Number($('drawing-width').value);
    d.strokeOpacity = $('drawing-stroke-opacity').valueAsNumber;
    d.lineStyle = $('drawing-line-style').value; d.fillColor = $('drawing-fill-color').value;
    d.fillOpacity = Number($('drawing-fill-opacity').value); d.cornerRadius = Number($('drawing-corner-radius').value);
    d.showLabels = $('drawing-show-labels').checked;
    if (supportsText(d)) {
      d.text = $('drawing-text').value.trim() || ({ label: 'Etiket', text: 'Metin' })[d.type] || '';
      d.fontSize = Number($('drawing-font-size').value);
      d.textColor = $('drawing-text-color').value;
    }
    if (d.type === 'fibonacci') {
      const inDialog = !!this.settingsModal;
      const rows = [...$('fib-level-grid').children].map(row => [...row.children]);
      const tokens = inDialog ? rows.filter(([enabled]) => enabled.checked).map(([, value]) => value.value)
        : $('fib-levels').value.split(',').map(s => s.trim());
      if (tokens.some(s => !s)) { this.status.textContent = 'Seviyeleri noktalı ondalık ve virgül ile ayırın'; return false; }
      d.levels = [...new Set(tokens.map(Number))]; d.reversed = $('fib-reverse').checked; d.showPrices = $('fib-prices').checked;
      d.fibTrend = $('fib-trend').checked;
      d.fibBackground = $('fib-background').checked;
      if (!tokens.length || tokens.length > 30 || d.levels.length !== tokens.length ||
          d.levels.some(n => !Number.isFinite(n) || Math.abs(n) > 20)) {
        this.status.textContent = '−20 ile 20 arasında 1–30 farklı seviye seçin.'; return false;
      }
      d.fibExtendLeft = $('fib-left').checked;
      d.fibExtendRight = $('fib-right').checked;
      d.fibLog = $('fib-log').checked;
      d.fibFormat = $('fib-format').value;
      d.fibAlign = $('fib-align').value;
      d.fibSize = $('fib-size').valueAsNumber;
      d.fibOpacity = $('fib-opacity').valueAsNumber / 100;
      d.fibIntervals = [...$('fib-visibility').querySelectorAll('input:checked')].map(input => input.value);
      if (!d.fibIntervals.length) { this.status.textContent = 'En az bir zaman dilimi seçin.'; return false; }
      if (d.fibIntervals.length === 4) delete d.fibIntervals;
      if (inDialog) d.fibNotes = Object.fromEntries(rows
        .filter(([enabled,,,note]) => enabled.checked && note.value.trim())
        .map(([,value,,note]) => [Number(value.value), note.value.trim()]));
      else if (d.fibNotes) d.fibNotes = Object.fromEntries(Object.entries(d.fibNotes).filter(([level]) => d.levels.includes(Number(level))));
      if (inDialog) d.fibColors = Object.fromEntries(rows
        .filter(([enabled, , color]) => enabled.checked && color.dataset.custom)
        .map(([, value, color]) => [Number(value.value), color.value]));
      else if (d.fibColors) d.fibColors = Object.fromEntries(Object.entries(d.fibColors).filter(([level]) => d.levels.includes(Number(level))));
    }
    if (!$('drawing-coordinate-fields').hidden) {
      const rows = [...$('drawing-anchors').querySelectorAll('[data-anchor]')];
      if (rows.length !== d.points.length) { this.status.textContent = 'Koordinat satırları eksik'; return false; }
      const points = rows.map(row => ({
        time: Number(row.querySelector('[data-time]').value),
        price: Number(row.querySelector('[data-price]').value)
      }));
      if (!points.every(p => Number.isFinite(p.time) && p.time > 0 && Number.isFinite(p.price) && p.price > 0)) {
        this.status.textContent = 'Koordinatlar için geçerli UTC saniye ve fiyat girin'; return false;
      }
      d.points = points;
    }
    if (isPosition(d)) {
      const entry = Number($('position-entry').value), stop = Number($('position-stop').value), target = Number($('position-target').value);
      const sign = d.type === 'long' ? 1 : -1;
      if (!(sign > 0 ? stop < entry && target > entry : stop > entry && target < entry)) {
        this.status.textContent = 'Stop Loss ve Take Profit entry fiyatının doğru tarafında olmalı';
        if (this.isPhone()) {
          let error = $('mobile-drawing-error');
          if (!error) { error = document.createElement('p'); error.id = 'mobile-drawing-error'; error.setAttribute('role', 'alert'); this.manager.append(error); }
          error.textContent = this.status.textContent;
        }
        return false;
      }
      d.points[0].price = entry; d.points[1].price = stop; d.target = target;
      const riskAmount = Number($('position-risk-amount').value);
      const positionSize = Number($('position-size').value);
      const accountRisk = Number($('position-account-risk').value);
      d.riskAmount = Number.isFinite(riskAmount) && riskAmount >= 0 ? riskAmount : undefined;
      d.positionSize = Number.isFinite(positionSize) && positionSize >= 0 ? positionSize : undefined;
      d.accountRiskPercent = Number.isFinite(accountRisk) && accountRisk >= 0 ? accountRisk : undefined;
      if (this.isPhone()) {
        if ($('position-risk-amount').value === '') delete d.riskAmount;
        if ($('position-size').value === '') delete d.positionSize;
        if ($('position-account-risk').value === '') delete d.accountRiskPercent;
      }
      d.dynamicColors = $('drawing-dynamic-colors').checked; d.profitColor = $('drawing-profit-color').value; d.lossColor = $('drawing-loss-color').value;
    }
    if (!this.commit(next)) return false;
    this.rememberStyle(d);
    if (this.isPhone()) $('mobile-drawing-error')?.remove();
    this.propertyDrafts.delete(d.id);
    return true;
  }
  populateFibLevels(d) {
    $('fib-levels').value = d.levels.join(', ');
    const grid = $('fib-level-grid');
    grid.replaceChildren();
    const levels = [...new Set([...d.levels, ...LEVELS, ...EXTENSION_LEVELS, .805, 4.236, -.236, -.5, -1])].slice(0, 30).sort((a,b) => a-b);
    for (const level of levels) {
      const row = document.createElement('div');
      const enabled = document.createElement('input');
      enabled.type = 'checkbox'; enabled.checked = d.levels.includes(level);
      enabled.setAttribute('aria-label', `${level} seviyesini göster`);
      const value = document.createElement('input');
      value.type = 'number'; value.step = 'any'; value.min = '-20'; value.max = '20'; value.value = level;
      value.setAttribute('aria-label', `${level} seviye değeri`);
      const color = document.createElement('input');
      color.type = 'color'; color.value = d.fibColors?.[level] ?? (level > 1 ? '#c792ea' : level === .886 ? '#7fd1c1' : d.color);
      color.setAttribute('aria-label', `${level} seviye rengi`);
      if (d.fibColors?.[level]) color.dataset.custom = '1';
      color.oninput = () => { color.dataset.custom = '1'; };
      const note = document.createElement('input');
      note.type = 'text'; note.maxLength = 40; note.placeholder = 'Not';
      note.value = d.fibNotes?.[level] ?? '';
      note.setAttribute('aria-label', `${level} seviye açıklaması`);
      for (const field of [enabled, value, color, note]) field.dataset.edit = '';
      row.append(enabled, value, color, note); grid.append(row);
    }
    $('fib-add').disabled = levels.length >= 30;
  }
  toggleAdvancedFibLevels() {
    const input = $('fib-levels'), d = this.current();
    if (d?.type !== 'fibonacci' || d.locked) return;
    const tokens = input.value.split(',').map(s => s.trim()).filter(Boolean);
    if (tokens.some(s => !Number.isFinite(Number(s)))) { this.status.textContent = 'Seviyeleri noktalı ondalık ve virgül ile ayırın'; return; }
    const levels = [...new Set(tokens.map(Number))];
    const hasAdvanced = EXTENSION_LEVELS.every(n => levels.includes(n));
    const next = (hasAdvanced ? levels.filter(n => !EXTENSION_LEVELS.includes(n)) : [...new Set([...levels, ...EXTENSION_LEVELS])]).sort((a, b) => a - b);
    if (!next.length) { this.status.textContent = 'En az bir seviye gerekli'; return; }
    input.value = next.join(', ');
    $('fib-advanced-toggle').textContent = hasAdvanced ? 'Gelişmiş seviyeleri ekle' : 'Gelişmiş seviyeleri kaldır';
    this.applySettings();
  }
  templateMenu(d) {
    const menu = document.createElement('details');
    menu.className = 'drawing-template-menu'; menu.name = 'drawing-toolbar-style';
    const summary = document.createElement('summary');
    summary.title = 'Şablonlar'; summary.setAttribute('aria-label', 'Şablonlar');
    summary.innerHTML = icon('template');
    const panel = document.createElement('div');
    panel.className = 'drawing-template-panel';
    const head = document.createElement('div');
    head.className = 'drawing-template-head'; head.textContent = 'Şablonlar';
    panel.append(head);
    const mine = this.templates.map((t, i) => [t, i]).filter(([t]) => templateType(t) === d.type);
    if (!mine.length) {
      const empty = document.createElement('p');
      empty.className = 'drawing-template-empty';
      empty.textContent = 'Bu araç için kayıtlı şablon yok.';
      panel.append(empty);
    }
    for (const [t, index] of mine) {
      const row = document.createElement('div');
      row.className = 'drawing-template-row';
      const dot = document.createElement('span');
      dot.className = 'drawing-template-dot';
      if (t.style.color) dot.style.background = t.style.color;
      const applyButton = document.createElement('button');
      applyButton.type = 'button'; applyButton.className = 'drawing-template-apply';
      applyButton.textContent = t.name; applyButton.title = 'Şablonu uygula';
      applyButton.disabled = d.locked;
      applyButton.onclick = () => { menu.open = false; this.applyDrawingTemplate(index); };
      const erase = document.createElement('button');
      erase.type = 'button'; erase.className = 'drawing-template-delete';
      erase.textContent = '×'; erase.title = 'Şablonu sil'; erase.setAttribute('aria-label', t.name + ' şablonunu sil');
      erase.onclick = () => this.deleteDrawingTemplate(index);
      row.append(dot, applyButton, erase);
      panel.append(row);
    }
    const saveRow = document.createElement('div');
    saveRow.className = 'drawing-template-save';
    const nameInput = document.createElement('input');
    nameInput.type = 'text'; nameInput.maxLength = 60; nameInput.placeholder = 'Yeni şablon adı';
    nameInput.setAttribute('aria-label', 'Yeni şablon adı');
    const saveButton = document.createElement('button');
    saveButton.type = 'button'; saveButton.textContent = 'Kaydet'; saveButton.title = 'Seçili çizimin stilini şablon olarak kaydet';
    saveButton.onclick = () => {
      const name = nameInput.value.trim();
      if (!name) { this.status.textContent = 'Şablon adı girin'; nameInput.focus(); return; }
      menu.open = false;
      this.saveDrawingTemplate(name);
    };
    nameInput.onkeydown = event => { if (event.key === 'Enter') { event.preventDefault(); saveButton.click(); } };
    saveRow.append(nameInput, saveButton);
    panel.append(saveRow);
    menu.append(summary, panel);
    return menu;
  }
  saveGlobalTemplates() {
    writePreference(TEMPLATES_KEY, this.templates.slice(0, 30));
  }
  // One-time union of the legacy per-document templates into the global list
  // (global entries win on a name+type clash). Runs on every market load;
  // once migrated it is a no-op because the global list already has them.
  mergeDocTemplates(doc) {
    const legacy = Array.isArray(doc?.templates) ? doc.templates : [];
    if (!legacy.length) return;
    let changed = false;
    for (const t of legacy) {
      if (!t || typeof t.name !== 'string' || !t.style || typeof t.style !== 'object') continue;
      const type = templateType(t);
      if (!this.templates.some(g => templateType(g) === type && g.name === t.name) && this.templates.length < 30) {
        this.templates.push({ name: t.name, type, style: t.style });
        changed = true;
      }
    }
    if (changed) this.saveGlobalTemplates();
  }
  saveDrawingTemplate(name) {
    const d = this.current(); if (!d || this.selection.size !== 1) return false;
    const style = drawingStyleOf(d);
    const existing = this.templates.find(t => templateType(t) === d.type && t.name === name);
    if (existing) existing.style = style;
    else if (this.templates.length >= 30) { this.status.textContent = 'Şablon sınırına ulaşıldı (30)'; return false; }
    else this.templates.push({ name, type: d.type, style });
    this.saveGlobalTemplates();
    this.status.textContent = `Şablon kaydedildi: ${name}`;
    return true;
  }
  applyDrawingTemplate(index) {
    const next = clone(this.history.doc);
    const drawing = next.drawings.find(x => x.id === this.selected);
    const template = this.templates[index];
    if (!drawing || drawing.locked || !template || templateType(template) !== drawing.type) return;
    const styled = applyTemplateStyle(drawing, template.style);
    next.drawings[next.drawings.indexOf(drawing)] = styled;
    if (this.commit(next)) { this.rememberStyle(styled, Object.keys(template.style)); this.status.textContent = `Şablon uygulandı: ${template.name}`; }
  }
  deleteDrawingTemplate(index) {
    const [removed] = this.templates.splice(index, 1);
    if (removed) {
      this.saveGlobalTemplates();
      this.status.textContent = `Şablon silindi: ${removed.name}`;
      this.refresh();
    }
  }
  saveTemplate() {
    const d = this.current(); if (d?.type !== 'fibonacci' || d.locked) return;
    const name = $('fib-template-name').value.trim();
    if (!name) { this.status.textContent = 'Şablon adı girin'; return; }
    if (this.applySettings() && this.saveDrawingTemplate(name)) this.updatePanel();
  }
  loadTemplate() {
    const d = this.current();
    const template = this.templates[Number($('fib-templates').value)];
    if (d?.type === 'fibonacci' && !d.locked && template && templateType(template) === 'fibonacci') {
      this.applyDrawingTemplate(Number($('fib-templates').value));
    }
  }
  dispose() {
    this.disposed = true;
    ++this.epoch; this.abort.abort(); cancelAnimationFrame(this.frame);
    this.closeContextMenu();
    this.closeToolMenu();
    this.tree.dispose();
    this.observer.disconnect(); this.store.dispose(); this.svg.remove();
  }
}
