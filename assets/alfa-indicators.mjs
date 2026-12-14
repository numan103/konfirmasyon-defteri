import { sma, ema, wma, vwma, rsi, macd, atr, bollinger, vwap, vwapBands, stochastic, stochRsi, adx, adxAll, supertrend, obv, paneIndicatorLabel } from './alfa-indicators-model.mjs?v=5';
import { setPaneLabel, clearPaneLabel, refreshPaneStretch } from './alfa-pane-labels.mjs?v=5';



const LWC = await import('./vendor/lightweight-charts-5.0.9/lightweight-charts.standalone.production.mjs');

export const INDICATOR_CATALOG = [
  { id: 'sma', name: 'SMA', category: 'Trend', pane: 'main' },
  { id: 'ema', name: 'EMA', category: 'Trend', pane: 'main' },
  { id: 'wma', name: 'WMA', category: 'Trend', pane: 'main' },
  { id: 'vwma', name: 'VWMA', category: 'Trend', pane: 'main' },
  { id: 'vwap', name: 'VWAP', category: 'Trend', pane: 'main' },
  { id: 'bollinger', name: 'Bollinger Bands', category: 'Volatility', pane: 'main' },
  { id: 'supertrend', name: 'Supertrend', category: 'Trend', pane: 'main' },
  { id: 'rsi', name: 'RSI', category: 'Momentum', pane: 'oscillator' },
  { id: 'macd', name: 'MACD', category: 'Momentum', pane: 'oscillator' },
  { id: 'stochastic', name: 'Stochastic', category: 'Momentum', pane: 'oscillator' },
  { id: 'stochrsi', name: 'Stochastic RSI', category: 'Momentum', pane: 'oscillator' },
  { id: 'atr', name: 'ATR', category: 'Volatility', pane: 'oscillator' },
  { id: 'adx', name: 'ADX', category: 'Trend', pane: 'oscillator' },
  { id: 'obv', name: 'OBV', category: 'Volume', pane: 'oscillator' },
];

const DEFAULTS = {
  sma: { period: 20, source: 'close', color: '#f5a623', width: 1, offset: 0 },
  ema: { period: 20, source: 'close', color: '#2962ff', width: 1, offset: 0 },
  wma: { period: 20, source: 'close', color: '#9c27b0', width: 1, offset: 0 },
  vwma: { period: 20, source: 'close', color: '#00bcd4', width: 1, offset: 0 },
  vwap: { source: 'hlc3', color: '#ff9800', showBands: false, bandMult: 2, bandColor: '#7e57c2', width: 1, offset: 0 },
  bollinger: { period: 20, mult: 2, source: 'close', color: '#4caf50', upperColor: '#4caf50', lowerColor: '#4caf50', width: 1, offset: 0 },
  supertrend: { period: 10, mult: 3, color: '#26a69a', upColor: '#26a69a', downColor: '#ef5350', width: 1, offset: 0 },
  rsi: { period: 14, source: 'close', color: '#7e57c2', upperLevel: 70, lowerLevel: 30, bandColor: '#53617a', showBands: true, width: 1, offset: 0 },
  macd: { fast: 12, slow: 26, signal: 9, source: 'close', color: '#2962ff', signalColor: '#ff6d00', histUpColor: '#26c89c', histDownColor: '#ef5350', width: 1, offset: 0 },
  stochastic: { k: 14, d: 3, smooth: 3, source: 'close', color: '#2962ff', dColor: '#ff6d00', width: 1, offset: 0 },
  stochrsi: { rsiPeriod: 14, stochPeriod: 14, kSmooth: 3, dSmooth: 3, source: 'close', color: '#2962ff', dColor: '#ff6d00', width: 1, offset: 0 },
  atr: { period: 14, color: '#ff5722', width: 1, offset: 0 },
  adx: { period: 14, color: '#e91e63', showDi: true, plusDiColor: '#26a69a', minusDiColor: '#ef5350', width: 1, offset: 0 },
  obv: { color: '#607d8b', width: 1, offset: 0 },
};

function uid() { return 'ind-' + Math.random().toString(36).slice(2, 9); }

// Oscillator panes stay inside the chart; collapsing only shrinks them to a thin
// ribbon instead of opening a separate page-like area above the candles.
export function indicatorPaneHeight(chartHeight, collapsed) {
  if (collapsed) return 30;
  return Math.max(80, Math.min(150, chartHeight * .22));
}

export class IndicatorManager {
  constructor({ chart, getBars, onChange }) {
    this.chart = chart;
    this.getBars = getBars;
    this.items = []; // {id,type,params,series:[],pane}
    this.onChange = onChange;
    this.suppressed = false;
    this.axisLabels = false;
    this.storageKey = 'alfa-indicators:v1';
  }
  list() { return this.items.map(i => ({ id: i.id, type: i.type, params: i.params, visible: i.visible, collapsed: !!i.collapsed })); }
  add(type, params = {}, visible = true, collapsed = false) {
    const def = INDICATOR_CATALOG.find(d => d.id === type);
    if (!def) return null;
    if (this.items.length >= 24) throw new Error('En fazla 24 indikatör ekleyebilirsiniz.');
    const item = { id: uid(), type, params: { ...DEFAULTS[type], ...params }, visible: visible !== false, collapsed: !!collapsed, series: [], pane: null, def };
    this.items.push(item);
    this.render(item);
    this.onChange?.();
    return item;
  }
  remove(id) {
    const idx = this.items.findIndex(i => i.id === id);
    if (idx < 0) return;
    const item = this.items[idx];
    this.detach(item);
    this.items.splice(idx, 1);
    refreshPaneStretch(this.chart);
    this.refreshPaneLabels();
    this.onChange?.();
  }
  detach(item) {
    clearPaneLabel(item.pane, item.id);
    for (const s of item.series) this.chart.removeSeries(s);
    // Empty panes are removed by Lightweight Charts when their last series leaves.
    item.series = []; item.pane = null;
  }
  setVisible(id, visible) {
    const item = this.items.find(i => i.id === id); if (!item) return;
    item.visible = !!visible; this.render(item);
    if (!item.visible) refreshPaneStretch(this.chart);
    this.onChange?.();
  }
  setCollapsed(id, collapsed) {
    const item = this.items.find(i => i.id === id); if (!item) return;
    item.collapsed = !!collapsed;
    if (item.pane?.setHeight) item.pane.setHeight(indicatorPaneHeight(this.chart.chartElement().clientHeight, item.collapsed));
    this.onChange?.();
  }
  setSuppressed(value) {
    if (this.suppressed === !!value) return;
    this.suppressed = !!value; this.renderAll();
  }
  updateParams(id, params) {
    const item = this.items.find(i => i.id === id); if (!item) return;
    item.params = { ...item.params, ...params }; this.render(item); this.onChange?.();
  }
  clear() { for (const i of [...this.items]) this.remove(i.id); }
  renderAll() { for (const i of this.items) this.render(i); }
  // Adding or removing one oscillator pane reuses native pane rows. Re-apply
  // every caption so a surviving study never loses its label or controls.
  refreshPaneLabels() {
    for (const item of this.items) {
      if (item.def.pane !== 'oscillator' || !item.visible || this.suppressed) continue;
      const pane = item.series[0]?.getPane?.() || item.pane;
      if (!pane) continue;
      item.pane = pane;
      setPaneLabel(pane, item.id, paneIndicatorLabel(item.def.name, item.params), item.params.color);
    }
  }
  compute(item, bars) {
    const p = item.params;
    switch (item.type) {
      case 'sma': return [{ key: 'value', data: sma(bars, p.period, p.source).map((v, i) => v == null ? null : { time: bars[i].time, value: v }) }];
      case 'ema': return [{ key: 'value', data: ema(bars, p.period, p.source).map((v, i) => v == null ? null : { time: bars[i].time, value: v }) }];
      case 'wma': return [{ key: 'value', data: wma(bars, p.period, p.source).map((v, i) => v == null ? null : { time: bars[i].time, value: v }) }];
      case 'vwma': return [{ key: 'value', data: vwma(bars, p.period, p.source).map((v, i) => v == null ? null : { time: bars[i].time, value: v }) }];
      case 'vwap': {
        const lines = [{ key: 'value', data: vwap(bars, p.source).map((v, i) => ({ time: bars[i].time, value: v })) }];
        if (p.showBands) {
          const b = vwapBands(bars, p.source, p.bandMult || 2);
          lines.push({ key: 'vwapUpper', data: b.upper.map((v, i) => ({ time: bars[i].time, value: v })) });
          lines.push({ key: 'vwapLower', data: b.lower.map((v, i) => ({ time: bars[i].time, value: v })) });
        }
        return lines;
      }
      case 'bollinger': {
        const b = bollinger(bars, p.period, p.mult, p.source);
        return [
          { key: 'upper', data: b.upper.map((v, i) => v == null ? null : { time: bars[i].time, value: v }) },
          { key: 'middle', data: b.middle.map((v, i) => v == null ? null : { time: bars[i].time, value: v }) },
          { key: 'lower', data: b.lower.map((v, i) => v == null ? null : { time: bars[i].time, value: v }) },
        ];
      }
      case 'supertrend': {
        const s = supertrend(bars, p.period, p.mult);
        const up = p.upColor || p.color, down = p.downColor || '#ef5350';
        return [{ key: 'value', data: s.value.map((v, i) => v == null ? null : { time: bars[i].time, value: v, color: s.trend[i] === 1 ? up : down }) }];
      }
      case 'rsi': return [{ key: 'value', data: rsi(bars, p.period, p.source).map((v, i) => v == null ? null : { time: bars[i].time, value: v }) }];
      case 'macd': {
        const m = macd(bars, p.fast, p.slow, p.signal, p.source);
        return [
          { key: 'macd', data: m.macd.map((v, i) => v == null ? null : { time: bars[i].time, value: v }) },
          { key: 'signal', data: m.signal.map((v, i) => v == null ? null : { time: bars[i].time, value: v }) },
          { key: 'hist', data: m.hist.map((v, i) => v == null ? null : { time: bars[i].time, value: v }) },
        ];
      }
      case 'stochastic': {
        const s = stochastic(bars, p.k, p.d, p.smooth, p.source);
        return [
          { key: 'k', data: s.k.map((v, i) => v == null ? null : { time: bars[i].time, value: v }) },
          { key: 'd', data: s.d.map((v, i) => v == null ? null : { time: bars[i].time, value: v }) },
        ];
      }
      case 'stochrsi': {
        const s = stochRsi(bars, p.rsiPeriod, p.stochPeriod, p.kSmooth, p.dSmooth, p.source);
        return [
          { key: 'k', data: s.k.map((v, i) => v == null ? null : { time: bars[i].time, value: v }) },
          { key: 'd', data: s.d.map((v, i) => v == null ? null : { time: bars[i].time, value: v }) },
        ];
      }
      case 'atr': return [{ key: 'value', data: atr(bars, p.period).map((v, i) => v == null ? null : { time: bars[i].time, value: v }) }];
      case 'adx': {
        const a = adxAll(bars, p.period);
        const lines = [{ key: 'value', data: a.adx.map((v, i) => v == null ? null : { time: bars[i].time, value: v }) }];
        if (p.showDi !== false) {
          lines.push({ key: 'plusDi', data: a.plusDi.map((v, i) => v == null ? null : { time: bars[i].time, value: v }) });
          lines.push({ key: 'minusDi', data: a.minusDi.map((v, i) => v == null ? null : { time: bars[i].time, value: v }) });
        }
        return lines;
      }
      case 'obv': return [{ key: 'value', data: obv(bars).map((v, i) => ({ time: bars[i].time, value: v })) }];
      default: return [];
    }
  }
  lineColorFor(item, line, idx) {
    const p = item.params;
    const byKey = { upper: p.upperColor, lower: p.lowerColor, signal: p.signalColor, d: p.dColor,
      vwapUpper: p.bandColor, vwapLower: p.bandColor, plusDi: p.plusDiColor, minusDi: p.minusDiColor };
    if (byKey[line.key]) return byKey[line.key];
    if (idx === 0) return p.color;
    return ['#2962ff', '#ff6d00', '#00c853', '#aa00ff', '#ff1744'][idx % 5];
  }
  linePoints(item, line, bars) {
    const off = Math.round(Number(item.params.offset) || 0);
    const shifted = line.data.map((p, i) => {
      if (p == null) return null;
      if (!off) return p;
      const j = i + off;
      return (j < 0 || j >= bars.length) ? null : { ...p, time: bars[j].time };
    });
    const p = item.params;
    const withAlpha = hex => (typeof hex === 'string' && /^#[0-9a-f]{6}$/i.test(hex)) ? hex + '8c' : hex;
    return shifted.filter(Boolean).map(pt => line.key === 'hist'
      ? { ...pt, color: withAlpha(pt.value >= 0 ? (p.histUpColor || '#26c89c') : (p.histDownColor || '#ef5350')) } : pt);
  }
  render(item) {
    this.detach(item);
    if (!item.visible || this.suppressed) return;
    const bars = this.getBars();
    const lines = this.compute(item, bars);
    const isOsc = item.def.pane === 'oscillator';
    const paneIndex = isOsc ? this.chart.panes().length : 0;
    for (const [idx, line] of lines.entries()) {
      const histogram = line.key === 'hist';
      const width = Math.max(1, Math.min(5, Math.round(Number(item.params.width) || 1)));
      const opts = { color: this.lineColorFor(item, line, idx), lineWidth: histogram ? 1 : width,
        title: item.def.name, priceLineVisible: false, lastValueVisible: this.axisLabels,
        crosshairMarkerRadius: 0 };
      if (isOsc) opts.priceFormat = { type: 'price', precision: 2, minMove: .01 };
      const series = this.chart.addSeries(histogram ? LWC.HistogramSeries : LWC.LineSeries, opts, paneIndex);
      series.setData(this.linePoints(item, line, bars));
      item.series.push(series);
    }
    if (isOsc) {
      item.pane = item.series[0].getPane();
      const height = indicatorPaneHeight(this.chart.chartElement().clientHeight, item.collapsed);
      if (item.pane.setHeight) item.pane.setHeight(height);
      setPaneLabel(item.pane, item.id, paneIndicatorLabel(item.def.name, item.params), item.params.color);
      const p = item.params;
      const guides = item.type === 'rsi' ? (p.showBands === false ? [] : [p.lowerLevel ?? 30, p.upperLevel ?? 70])
        : ['stochastic', 'stochrsi'].includes(item.type) ? [20, 80] : item.type === 'macd' ? [0] : [];
      const guideColor = item.type === 'rsi' ? (p.bandColor || '#53617a66') : '#53617a66';
      for (const price of guides) item.series[0].createPriceLine({ price, color: guideColor, lineWidth: 1, lineStyle: 2, axisLabelVisible: false, title: '' });
    }
    this.refreshPaneLabels();
  }
  updateAll(bars) {
    for (const item of this.items) {
      const lines = this.compute(item, bars);
      for (const [idx, line] of lines.entries()) {
        const s = item.series[idx];
        if (s) s.setData(this.linePoints(item, line, bars));
      }
    }
  }
  toJSON() { return this.items.map(i => ({ type: i.type, params: i.params, visible: i.visible, collapsed: !!i.collapsed })); }
  fromJSON(arr) {
    this.clear();
    for (const e of arr || []) if (e && typeof e.type === 'string') this.add(e.type, e.params, e.visible, e.collapsed);
  }
}
