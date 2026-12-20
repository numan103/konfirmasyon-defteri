import { createChart, CandlestickSeries, LineSeries, AreaSeries, BarSeries, HistogramSeries, ColorType, CrosshairMode, PriceScaleMode, TickMarkType, LineStyle } from './vendor/lightweight-charts-5.0.9/lightweight-charts.standalone.production.mjs';
import { TIMEFRAMES, isMarketSymbol, isMarketIndexRef, STREAM_ORIGINS, fetchHistory, streamURL, parseKline, mergeCandles, parseMarketRef, setMarketTokenProvider, fetchMarketQuotes } from './alfa-charts-data.mjs?v=22';
import { ALARM_SOUNDS, ALARM_CONDITIONS, ALARM_REPEATS, normalizeAlarmSettings, normalizeAlarm,
  shouldFire, markAlarmFired, alarmMessage, alarmConditionLabel, alarmPayload, alarmLevel, playAlarmSound, postAlarmWebhook,
  createPriceTracker, isAlarmMuted, muteAlarmIds, unmuteAlarmIds, recordAlarmTrigger } from './alfa-alerts.mjs?v=4';
import { DrawingEngine, TOOL_GROUPS, drawingIcon } from './alfa-drawings.mjs?v=61';
import { CloudChartAlarms } from './alfa-cloud-alarms.mjs?v=3';
import { initMobileAlarmCrosshair, bindMobileTap } from './alfa-charts-mobile.mjs?v=1';
import { ChartWatchlist, formatMarketPrice, marketBadge } from './alfa-watchlist.mjs?v=39';
import { IndicatorManager, INDICATOR_CATALOG } from './alfa-indicators.mjs?v=15';
import { SessionLevelsManager } from './alfa-session-levels.mjs?v=5';
import { SessionBoxesManager } from './alfa-session-boxes.mjs?v=14';
import { MarketStructureManager } from './alfa-market-structure.mjs?v=2';
import { FvgManager } from './alfa-fvg.mjs?v=2';
import { ChartStudies, defaultStudyState } from './alfa-chart-studies.mjs?v=29';
import { initChartNews } from './alfa-chart-news.mjs?v=1';
import { icon, hydrateIcons, chartDialog, escapeHTML } from './alfa-chart-ui.mjs?v=13';
import { MtfManager } from './alfa-mtf.mjs?v=7';
import { ReplayEngine, candleCloseTime } from './alfa-replay-model.mjs?v=3';
import { replayRange } from './alfa-replay-data.mjs?v=6';
import { DrawingHistory, emptyDocument, TOOLS } from './alfa-drawings-model.mjs?v=20';
import { PublicStudiesManager } from './alfa-public-studies.mjs?v=15';
import { initMultiChart } from './alfa-multichart.mjs?v=25';
import { initRightPanel, runSandboxedScript, SCRIPT_BAR_LIMIT } from './alfa-right-panel.mjs?v=11';
import { normalizeChartSnapshot } from './alfa-share-state.mjs?v=1';
import { readEnvelope, createMessageGate, quantize, PANE_VIEW_ACTIONS } from './alfa-multichart-sync.mjs?v=6';
import { ChartSettingsStore, readSettingsConflict, preserveSettingsConflict } from './alfa-chart-settings-store.mjs?v=6';
import { openCloudConflict } from './alfa-cloud-conflict.mjs?v=4';
import { readStudyBundle, resolveStudyBundle, writeStudyBundle } from './alfa-study-persistence.mjs?v=4';
import { PaperTradingPanel } from './alfa-paper.mjs?v=10';
import { ResearchPanel } from './alfa-research.mjs?v=12';
import { packetBars,validatePacket } from './alfa-research-model.mjs?v=8';
import { CHART_TIME_ZONES, normalizeChartTimeZone, chartTimeZoneKey, readChartTimeZone, writeChartTimeZone, createChartTimeFormatters } from './alfa-chart-time.mjs?v=2';
import { FloatingToolbar } from './alfa-floating-toolbar.mjs?v=3';
import { initChartTradeTools } from './alfa-chart-trade-tools.mjs?v=6';

const $ = id => document.getElementById(id);
const AUTH_KEY = 'sb-fssrtlpjqbavzomynwmg-auth-token';
const LEGACY_AUTH_KEY = 'sb-zvnjslmptwmnuhftgqsr-auth-token';
const workspace = document.querySelector('.workspace');
const host = $('chart');
const search = new URLSearchParams(location.search);
const isEmbed = search.has('embed');
// Phones keep the mobile shell in both orientations. A short landscape viewport
// (e.g. 844x390) must not fall back to the desktop toolbar.
const MOBILE_SHELL_QUERY = '(max-width:600px),(max-width:932px) and (max-height:500px) and (orientation:landscape)';
const mobileShellQuery = matchMedia(MOBILE_SHELL_QUERY);
let isMobile = mobileShellQuery.matches;
// Multi-chart panes are desktop charts squeezed into cells: a pane narrower
// than the phone breakpoint must not flip into the phone shell (FAB, compact
// legend, tap-placement drawings). Pane embeds always run the desktop shell.
const paneEmbed = isEmbed && search.has('pane');
if (paneEmbed) isMobile = false;
const syncMobileShellMode = () => {
  document.body.classList.toggle('mobile-shell', isMobile);
  document.body.classList.toggle('mobile-landscape', isMobile && matchMedia('(orientation:landscape)').matches);
  // Desktop starts in chart-first mode: the plot fills the viewport instead of
  // being squeezed by a bottom status/navigation strip.
  // Embedded multi-chart panes keep their existing compact shell; chart-first
  // is a desktop-only layout and would collapse a small pane's plot.
  document.body.classList.toggle('chart-first', !isMobile && !isEmbed);
  // The desktop select is a programmatic fallback only; the picker owns clicks.
  const select = $('symbol');
  if (select) select.tabIndex = isMobile ? 0 : -1;
};
syncMobileShellMode();
mobileShellQuery.addEventListener('change', event => { if (!paneEmbed) isMobile = event.matches; syncMobileShellMode(); });
matchMedia('(orientation:landscape)').addEventListener('change', syncMobileShellMode);
if (isEmbed) document.body.classList.add('embed-chart');
// Split-view panes are independent charts (owner, 2026-12-14; revised
// 2026-12-14): the PARENT cell bar owns symbol/timeframe/indicators/drawing
// controls — an in-pane strip duplicated them and ate plot height. The pane
// document only flags the compact legend shell via body.multi-pane.
if (paneEmbed) document.body.classList.add('multi-pane');
// FAZ 5: register the existing site service worker on the chart page too.
// The SW source is untouched; this only makes offline shell/install support
// available where the browser already permits it.
if (window.isSecureContext && 'serviceWorker' in navigator) {
  const registerChartWorker = () => navigator.serviceWorker.register('/sw.js').catch(() => {});
  if (document.readyState === 'complete') registerChartWorker();
  else window.addEventListener('load', registerChartWorker, { once: true });
}
// Multi-chart panes are same-origin embedded charts. The parent is the only
// hub; panes never message each other directly.
const syncSession = search.get('mcid') || '';
const syncPaneId = Math.max(0, Math.min(1000000, Number(search.get('pane')) || 0));
// Each split pane remembers its OWN indicators/settings (keyed by pane id),
// not the shared per-symbol bundle: two panes on the same symbol used to
// overwrite each other's studies on every save.
const paneStudyRef = syncPaneId ? `PANE${syncPaneId}` : null;
const syncInstance = (() => {
  let token;
  try { token = crypto?.randomUUID?.(); } catch {}
  return `pane-${syncPaneId}-${token || `${Date.now()}-${Math.random().toString(36).slice(2)}`}`;
})();
let syncApplyDepth = 0, syncReady = false, lastParentSeq = 0, parentInstance = '', lastAppliedSync = null, syncSuppressUntil = 0;
const syncTimers = new Map(), syncPending = new Map();
const syncGate = syncSession ? createMessageGate({
  session: syncSession, instance: syncInstance, paneId: syncPaneId,
  post: envelope => { try { window.parent.postMessage(envelope, location.origin); } catch {} }
}) : null;
hydrateIcons();
let studiesUI = null, watchlist = null, publicStudies = null, multiChart = null, rightPanel = null, pricePrecisionKey = '', deleteAlarmBusy = false;
const scriptState = { runs: 0, lastResult: null, error: null };
let scriptGeneration = 0;
const SCRIPT_CODE_KEY = 'alfa-script-code:v1';
const CHART_SHARE_ENDPOINT = '/api/edu-shared?kind=chart';
const SHARE_BRANDING = 'ALFA CHARTS';
let customScriptSeries = [];
let customScriptPriceLines = [];
let customScriptPaint = null;
let scheduleSavedScript = () => {};
let savedScriptTimer = null;
let lastChartShare = null;
let sharedChartSnapshot = null;
let sharedStudiesApplied = false;
let sharedStateApplied = false;
let screenshotMetadata = null;
let studyContext = null;
// Mobile-shell hooks. Desktop keeps the no-op defaults; the phone block assigns real painters.
let syncMobileShell = () => {};
let paintMobileMarket = () => {};
let openMobileSheet = () => {};
let closeMobileSheets = () => {};
let syncMobileStatus = () => {};
let syncShareCapabilities = () => {};
const alarmPriceTracker = createPriceTracker();
let alarms, alarmOwner, alarmLines, cloudAlarms;
function setActiveSymbol(next) {
  if (!next) return false;
  // A watchlist row can match the hidden main chart but differ from the active pane.
  if (multiChart?.active) multiChart.notifySymbol(next);
  if (next === symbol) return false;
  rememberStudies();
  alarmPriceTracker.reset(next);
  symbol = next;
  if (isMobile && !isEmbed) { clearViewport(); mobilePairReset = { symbol: next, rangePending: true }; toggleList(false); }
  if (syncGate && syncReady && !syncApplyDepth) syncGate.send('symbol', { symbol: next });
  loadMarket();
  return true;
}
async function marketAccessToken() {
  try {
    const session = await cloudSettings.client?.auth.getSession();
    return session?.data?.session?.access_token || '';
  } catch { return ''; }
}
setMarketTokenProvider(marketAccessToken);
const priceFormat = { format: value => isMarketIndexRef(symbol) ? formatIndexValue(value) : formatMarketPrice(value, watchlist?.info(symbol).precision) };
const chart = createChart(host, {
  layout: { background: { type: ColorType.Solid, color: '#000000' }, textColor: '#d1d4dc', attributionLogo: false,
    panes: { separatorColor: '#1c1c1c', separatorHoverColor: '#2e2e2e', enableResize: true } },
  grid: { vertLines: { color: '#ffffff14' }, horzLines: { color: '#ffffff1f' } },
  crosshair: { mode: CrosshairMode.Normal },
  rightPriceScale: { borderColor: '#262626', scaleMargins: { top: 0.12, bottom: 0.22 } },
  timeScale: { borderColor: '#262626', timeVisible: true, secondsVisible: false, rightOffset: 18 },
  handleScroll: { mouseWheel: true, pressedMouseMove: true, horzTouchDrag: true, vertTouchDrag: !isMobile },
  handleScale: { axisPressedMouseMove: true, mouseWheel: true, pinch: true },
  localization: { locale: 'tr-TR' }
});

// ★★★ economic-news bubbles above the time-axis numbers (desktop + phone
// shell; embedded panes keep their compact surface). Replay bounds are
// applied inside the module through the clock callback.
const chartNews = isEmbed ? null : initChartNews({
  host, chart,
  getReplayClock: () => { try { return replayMode ? replayEngine?.clock : null; } catch { return null; } },
});

// TradingView-style cursor kinds: crosshair lines, a lone dot following the
// pointer, or the plain OS arrow. Dot/arrow hide the crosshair lines while
// hover readouts keep tracking the pointer. Persisted globally.
const CURSOR_MODES = ['cross', 'dot', 'arrow'];
const CURSOR_KEY = 'alfa-chart-cursor:v1';
let cursorMode = 'cross';
try { const savedCursor = localStorage.getItem(CURSOR_KEY); if (CURSOR_MODES.includes(savedCursor)) cursorMode = savedCursor; } catch {}
const crosshairDot = document.createElement('div');
crosshairDot.id = 'crosshair-dot'; crosshairDot.hidden = true;
host.append(crosshairDot);
function applyCursorMode(mode) {
  cursorMode = CURSOR_MODES.includes(mode) ? mode : 'cross';
  try { localStorage.setItem(CURSOR_KEY, cursorMode); } catch {}
  document.body.dataset.cursorMode = cursorMode;
  try { chart.applyOptions({ crosshair: { mode: cursorMode === 'cross' ? CrosshairMode.Normal : CrosshairMode.Hidden } }); } catch {}
  crosshairDot.hidden = cursorMode !== 'dot';
}
host.addEventListener('pointermove', e => {
  if (cursorMode !== 'dot') return;
  crosshairDot.hidden = false;
  const r = host.getBoundingClientRect();
  crosshairDot.style.left = (e.clientX - r.left) + 'px';
  crosshairDot.style.top = (e.clientY - r.top) + 'px';
});
host.addEventListener('pointerleave', () => { crosshairDot.hidden = true; });
applyCursorMode(cursorMode);

if (isMobile) {
  const backdrop = $('mobile-sheet-backdrop');
  const toolsToggle = $('mobile-tools-toggle');
  const settingsToggle = $('mobile-settings-toggle');
  const menuToggle = $('mobile-menu-open');
  const tfToggle = $('mobile-timeframe');
  const SHEETS = [
    { className: 'tools-open', toggle: toolsToggle, sheetId: 'mobile-tools-sheet' },
    { className: 'settings-open', toggle: settingsToggle, sheetId: 'mobile-settings-sheet' },
    { className: 'share-open', toggle: $('menu-share'), sheetId: 'mobile-share-sheet' },
    { className: 'menu-open', toggle: menuToggle, sheetId: 'mobile-menu-sheet' },
    { className: 'advanced-open', toggle: $('menu-advanced'), sheetId: 'mobile-advanced-sheet' },
    { className: 'timeframes-open', toggle: tfToggle, sheetId: 'mobile-timeframes-sheet' }
  ];
  const setShareOption = (id, { hidden = false, action = '', label, title } = {}) => {
    const button = $(id);
    if (!button) return;
    button.hidden = hidden;
    button.disabled = false;
    button.dataset.shareAction = action;
    if (label) button.textContent = label;
    if (title) button.title = title;
    else button.removeAttribute('title');
  };
  // Show only options that can actually work in this browser. Unsupported native
  // capabilities are replaced by existing download/clipboard-text paths.
  syncShareCapabilities = () => {
    const caps = detectShareCapabilities();
    setShareOption('mobile-share-image', { hidden: !caps.imageShare, action: 'share-image', label: 'Fotoğraf olarak paylaş' });
    setShareOption('mobile-share-link', {
      action: caps.share ? 'share-link' : 'copy-link',
      label: caps.share ? 'Bağlantıyı paylaş' : 'Bağlantıyı kopyala'
    });
    setShareOption('mobile-share-copy', {
      hidden: !caps.clipboardImage,
      action: 'copy-image',
      label: 'Görüntüyü kopyala',
      title: caps.clipboardImage ? 'Görüntüyü panoya kopyala' : 'Bu tarayıcı görüntü panosunu desteklemiyor'
    });
    setShareOption('mobile-share-download', { action: 'download-image', label: 'Görüntüyü indir' });
    const note = $('mobile-share-note');
    if (note) {
      note.textContent = caps.share
        ? (caps.imageShare
          ? 'Sistem paylaşımı kullanılabilir. Bu tarayıcıda desteklenmeyen seçenekler gizlenir.'
          : 'Bağlantı paylaşımı kullanılabilir; görüntü için indirme seçeneği her zaman çalışır.')
        : 'Bu tarayıcıda sistem paylaşımı yok. Görüntüyü indirerek veya bağlantıyı kopyalayarak paylaşabilirsiniz.';
    }
  };
  syncShareCapabilities();
  const closeSheets = () => {
    SHEETS.forEach(({ className, toggle, sheetId }) => {
      document.body.classList.remove(className);
      toggle?.setAttribute('aria-expanded', 'false');
      $(sheetId)?.setAttribute('aria-hidden', 'true');
    });
    if (backdrop) backdrop.hidden = true;
  };
  const openSheet = className => {
    closeSheets();
    if (backdrop) backdrop.hidden = false;
    document.body.classList.add(className);
    const entry = SHEETS.find(item => item.className === className);
    entry?.toggle?.setAttribute('aria-expanded', 'true');
    $(entry?.sheetId)?.setAttribute('aria-hidden', 'false');
    if (className === 'tools-open') renderMobileTools();
    if (className === 'timeframes-open') renderMobileTimeframes();
    if (className === 'menu-open') { syncMobileStatus(); syncFeatureMenu(); }
    if (className === 'share-open') syncShareCapabilities();
  };
  openMobileSheet = openSheet;
  closeMobileSheets = closeSheets;

  const MOBILE_TOOL_LABELS = {
    cursor: 'İmleç', trend: 'Trend çizgisi', horizontal: 'Yatay çizgi', vertical: 'Dikey çizgi',
    ray: 'Işın', arrow: 'Ok', fibonacci: 'Fib düzeltmesi', rectangle: 'Dikdörtgen', brush: 'Fırça',
    text: 'Metin', label: 'Etiket', long: 'Uzun pozisyon', short: 'Satış pozisyonu',
    ruler: 'Ölçüm', delete: 'Silgi', profile: 'Hacim profili', anchoredVwap: 'Sabitlenmiş VWAP'
  };
  const toolLabel = tool => MOBILE_TOOL_LABELS[tool] || TOOLS[tool]?.[1] || tool;
  const allTools = $('mobile-all-tools');
  const toolsTabs = $('mobile-tools-tabs');
  const toolsQuery = $('mobile-tool-query');
  const toolsTitle = $('mobile-tools-title');
  const toolsFavSwitch = $('mobile-tools-fav-switch');
  const FAV_TAB_KEY = 'alfa-mobile-fav-tab:v1';
  let favTabVisible = true;
  try { favTabVisible = localStorage.getItem(FAV_TAB_KEY) !== '0'; } catch {}
  // TradingView's mobile order, limited to tools this drawing engine really
  // implements. Categories with no working tool (Desenler, Görseller) are
  // intentionally absent instead of showing dead buttons.
  const TOOL_CATEGORIES = [
    { id: 'favorites', name: 'Favoriler', icon: 'star' },
    { id: 'tools', name: 'Araçlar', icon: 'settings' },
    { id: 'trend', name: 'Trend Araçları', icon: 'trend', tools: ['trend', 'ray', 'horizontal', 'vertical'] },
    { id: 'fib', name: 'Gann ve Fibonacci', icon: 'fibonacci', tools: ['fibonacci'] },
    { id: 'forecast', name: 'Tahmin ve Ölçüm', icon: 'long', tools: ['long', 'short', 'anchoredVwap', 'profile', 'ruler'] },
    { id: 'shapes', name: 'Geometrik Şekiller', icon: 'rectangle', tools: ['rectangle', 'brush', 'arrow'] },
    { id: 'notes', name: 'Ek Açıklama', icon: 'text', tools: ['text', 'label'] }
  ];
  const TOOL_ACTIONS = [
    { tool: 'delete' },
    { action: 'hide-drawings', label: 'Çizimleri gizle', icon: 'eye' },
    { action: 'magnet', label: 'Mıknatıs', icon: 'magnet' },
    { action: 'clear-drawings', label: 'Tüm nesneleri kaldır', icon: 'delete' },
    { action: 'object-tree', label: 'Nesne ağacı', icon: 'layers' },
    { action: 'zoom-in', label: 'Yakınlaş', icon: 'plus' },
    { action: 'zoom-out', label: 'Uzaklaş', icon: 'minimize' }
  ];
  const FAVORITE_GROUPS = [
    { name: 'Trend Araçları', tools: ['trend', 'ray', 'horizontal', 'vertical'] },
    { name: 'Gann ve Fibonacci', tools: ['fibonacci'] },
    { name: 'Tahmin ve Ölçüm', tools: ['long', 'short', 'anchoredVwap', 'profile', 'ruler'] },
    { name: 'Geometrik Şekiller', tools: ['rectangle', 'brush', 'arrow'] },
    { name: 'Ek Açıklama', tools: ['text', 'label'] },
    { name: 'Araçlar', tools: ['delete'] }
  ];
  const suiteActions = {
    'hide-drawings': () => $('drawings-toggle')?.click(),
    magnet: () => $('magnet-toggle')?.click(),
    'clear-drawings': () => $('drawing-clear-all')?.click(),
    'object-tree': () => $('drawing-manage')?.click(),
    'zoom-in': () => zoomChartBy(0.72),
    'zoom-out': () => zoomChartBy(1.4)
  };
  let mobileToolCategory = favTabVisible ? 'favorites' : 'trend';
  let mobileToolsReady = false;
  const favoriteTools = () => { try { return drawings?.favs || []; } catch { return []; } };
  const visibleToolCategories = () => TOOL_CATEGORIES.filter(category => category.id !== 'favorites' || favTabVisible);
  const toolCategory = id => TOOL_CATEGORIES.find(category => category.id === id) || TOOL_CATEGORIES[0];
  const searchText = text => text.toLocaleLowerCase('tr').normalize('NFD').replace(/\p{M}/gu, '').replaceAll('ı', 'i');
  const toolAliases = { rectangle: 'kutu box kare', brush: 'kalem', fibonacci: 'fib', profile: 'frvp', anchoredVwap: 'avwap' };
  const searchableTools = [...TOOL_CATEGORIES.flatMap(category => category.tools || []).map(tool => ({ tool })), ...TOOL_ACTIONS];

  function mobileToolCard(tool) {
    const card = document.createElement('div');
    card.className = 'mobile-tool-card';
    card.dataset.toolCard = tool;
    const pick = document.createElement('button');
    pick.type = 'button'; pick.className = 'mobile-tool-pick'; pick.dataset.tool = tool;
    pick.setAttribute('aria-pressed', 'false');
    pick.title = `${toolLabel(tool)} · favori için yıldıza dokun`;
    pick.innerHTML = `<span class="mobile-tool-icon">${drawingIcon(tool)}</span><span class="mobile-tool-name">${escapeHTML(toolLabel(tool))}</span>`;
    pick.addEventListener('click', () => {
      try { drawings?.setTool(tool); } catch {}
      syncMobileTools();
      closeSheets();
    });
    const star = document.createElement('button');
    star.type = 'button'; star.className = 'mobile-tool-star'; star.dataset.favTool = tool;
    star.setAttribute('aria-pressed', String(favoriteTools().includes(tool)));
    star.setAttribute('aria-label', `${toolLabel(tool)} favori`);
    star.title = 'Favorilere ekle / çıkar';
    star.innerHTML = icon('star');
    star.addEventListener('click', event => {
      event.preventDefault(); event.stopPropagation();
      try { drawings?.toggleFav(tool); } catch {}
      // A star tap changes only the favorite state; it must never arm a tool.
      star.setAttribute('aria-pressed', String(favoriteTools().includes(tool)));
      if (mobileToolCategory === 'favorites') renderMobileTools();
      else syncMobileTools();
    });
    card.append(pick, star);
    return card;
  }
  function mobileActionCard(item) {
    const card = document.createElement('div');
    card.className = 'mobile-tool-card mobile-tool-card-action';
    const button = document.createElement('button');
    button.type = 'button'; button.className = 'mobile-tool-pick'; button.dataset.mobileAction = item.action;
    button.innerHTML = `<span class="mobile-tool-icon">${icon(item.icon)}</span><span class="mobile-tool-name">${escapeHTML(item.label)}</span>`;
    button.addEventListener('click', () => {
      suiteActions[item.action]?.();
      syncMobileTools();
    });
    card.append(button);
    return card;
  }
  function syncMobileTools() {
    if (!mobileToolsReady || !allTools) return;
    let active = 'cursor', ready = false;
    try { active = drawings.tool || 'cursor'; ready = !!drawings.ready; } catch {}
    allTools.querySelectorAll('button[data-tool]').forEach(button => {
      button.disabled = !ready;
      button.setAttribute('aria-pressed', String(button.dataset.tool === active));
    });
    const drawingsVisible = $('drawings-toggle')?.getAttribute('aria-pressed') !== 'false';
    const magnetOn = $('magnet-toggle')?.getAttribute('aria-pressed') === 'true';
    allTools.querySelectorAll('button[data-mobile-action]').forEach(button => {
      if (button.dataset.mobileAction === 'hide-drawings') {
        button.setAttribute('aria-pressed', String(!drawingsVisible));
        const name = button.querySelector('.mobile-tool-name');
        if (name) name.textContent = drawingsVisible ? 'Çizimleri gizle' : 'Çizimleri göster';
      }
      if (button.dataset.mobileAction === 'magnet') {
        button.setAttribute('aria-pressed', String(magnetOn));
        const level = Number($('magnet-toggle')?.dataset.magnetLevel || 0);
        const name = button.querySelector('.mobile-tool-name');
        if (name) name.textContent = level === 2 ? 'Mıknatıs: Güçlü' : level === 1 ? 'Mıknatıs: Zayıf' : 'Mıknatıs: Kapalı';
      }
    });
  }
  function renderMobileToolTabs() {
    if (!toolsTabs) return;
    toolsTabs.replaceChildren();
    visibleToolCategories().forEach(category => {
      const button = document.createElement('button');
      button.type = 'button'; button.dataset.toolCategory = category.id;
      button.setAttribute('role', 'tab');
      button.setAttribute('aria-selected', String(category.id === mobileToolCategory));
      button.innerHTML = `${icon(category.icon)}<span>${escapeHTML(category.name)}</span>`;
      button.addEventListener('click', () => { toolsQuery.value = ''; mobileToolCategory = category.id; renderMobileTools(); });
      toolsTabs.append(button);
    });
  }
  function renderFavoriteTools() {
    const favorites = new Set(favoriteTools());
    let shown = false;
    FAVORITE_GROUPS.forEach(group => {
      const tools = group.tools.filter(tool => favorites.has(tool));
      if (!tools.length) return;
      shown = true;
      const heading = document.createElement('div');
      heading.className = 'mobile-tools-fav-group'; heading.textContent = group.name;
      allTools.append(heading);
      tools.forEach(tool => allTools.append(mobileToolCard(tool)));
    });
    if (!shown) {
      const empty = document.createElement('p');
      empty.className = 'mobile-tools-empty';
      empty.textContent = 'Henüz favori araç yok. Araç kartlarının sağ üstündeki yıldıza dokunarak ekleyin.';
      allTools.append(empty);
    }
  }
  function renderMobileTools() {
    if (!allTools) return;
    if (!visibleToolCategories().some(category => category.id === mobileToolCategory)) {
      mobileToolCategory = favTabVisible ? 'favorites' : 'trend';
    }
    if (toolsTitle) toolsTitle.textContent = 'Çizimler';
    renderMobileToolTabs();
    allTools.replaceChildren();
    const query = searchText(toolsQuery.value).trim().split(/\s+/).filter(Boolean);
    if (query.length) {
      for (const item of searchableTools) {
        const label = searchText(item.tool ? `${toolLabel(item.tool)} ${item.tool} ${toolAliases[item.tool] || ''}` : item.label);
        if (query.every(word => label.includes(word))) allTools.append(item.tool ? mobileToolCard(item.tool) : mobileActionCard(item));
      }
      if (!allTools.children.length) {
        const empty = document.createElement('p');
        empty.className = 'mobile-tools-empty'; empty.textContent = 'Eşleşen araç yok.';
        allTools.append(empty);
      }
    } else if (mobileToolCategory === 'favorites') renderFavoriteTools();
    else if (mobileToolCategory === 'tools') TOOL_ACTIONS.forEach(item => allTools.append(item.tool ? mobileToolCard(item.tool) : mobileActionCard(item)));
    else toolCategory(mobileToolCategory).tools.forEach(tool => allTools.append(mobileToolCard(tool)));
    if (toolsFavSwitch) toolsFavSwitch.checked = favTabVisible;
    syncMobileTools();
  }
  toolsQuery.addEventListener('input', renderMobileTools);
  toolsFavSwitch?.addEventListener('change', () => {
    favTabVisible = !!toolsFavSwitch.checked;
    try { localStorage.setItem(FAV_TAB_KEY, favTabVisible ? '1' : '0'); } catch {}
    if (!favTabVisible && mobileToolCategory === 'favorites') mobileToolCategory = 'trend';
    renderMobileTools();
  });
  renderMobileTools();
  queueMicrotask(() => { mobileToolsReady = true; syncMobileTools(); });
  document.addEventListener('alfa-drawings-favorites-changed', renderMobileTools);

  toolsToggle?.addEventListener('click', () => {
    if (document.body.classList.contains('tools-open')) closeSheets();
    else openSheet('tools-open');
    toolsToggle.setAttribute('aria-label', document.body.classList.contains('tools-open') ? 'Çizim araçlarını kapat' : 'Çizim araçlarını aç');
  });
  settingsToggle?.addEventListener('click', () => {
    if (document.body.classList.contains('settings-open')) closeSheets();
    else openSheet('settings-open');
  });
  menuToggle?.addEventListener('click', () => {
    if (document.body.classList.contains('menu-open')) closeSheets();
    else openSheet('menu-open');
  });
  $('mobile-menu-close')?.addEventListener('click', closeSheets);
  $('menu-tools')?.addEventListener('click', () => openSheet('tools-open'));
  $('menu-settings')?.addEventListener('click', () => openSheet('settings-open'));
  $('menu-share')?.addEventListener('click', () => openSheet('share-open'));
  $('menu-drawings')?.addEventListener('click', () => { closeSheets(); handleChartAction('drawings'); });
  $('menu-watchlist')?.addEventListener('click', () => {
    closeSheets();
    toggleList(workspace.classList.contains('no-list'));
  });
  $('menu-indicators')?.addEventListener('click', () => { closeSheets(); $('indicators-manage')?.click(); });
  $('menu-alarm')?.addEventListener('click', () => { closeSheets(); $('alarm-toggle')?.click(); });
  $('menu-replay')?.addEventListener('click', () => { closeSheets(); $('replay-toggle')?.click(); });

  // FAZ 3: existing advanced tools get direct phone entries. No engine is re-created;
  // these proxy to the same desktop controls so state, sync and persistence stay shared.
  const syncFeatureMenu = () => {
    const multiOpen = document.body.classList.contains('multi-open');
    $('menu-multi')?.setAttribute('aria-pressed', String(multiOpen));
    const multiLabel = $('menu-multi-label');
    if (multiLabel) multiLabel.textContent = multiOpen ? 'Tek grafik' : 'Çoklu grafik';
    $('menu-replay')?.setAttribute('aria-pressed', String(document.body.classList.contains('replay-mode')));
  };
  // Read-only projection of existing footer/cloud/research status. No auth, storage or cloud call.
  syncMobileStatus = () => {
    const pill = $('mobile-save-state');
    if (!pill) return;
    const status = ($('drawing-status')?.textContent || '').trim();
    const researchState = $('research-panel')?.dataset.state || '';
    const conflict = $('cloud-conflict')?.hidden === false || $('workspace-conflict')?.hidden === false || researchState === 'conflict';
    const offline = navigator.onLine === false || /çevrimdışı/i.test(status) || researchState === 'offline';
    const error = /hata|bağlanamadı/i.test(status) || researchState === 'error';
    let authed = false;
    try { authed = !!cloudSettings?.isAuthed?.(); } catch {}
    let state = 'local', text = '';
    if (conflict) { state = 'conflict'; text = 'ÇAKIŞMA · yerel kayıt korunuyor'; }
    else if (offline) { state = 'offline'; text = 'ÇEVRİMDIŞI · yerel kayıt'; }
    else if (error) { state = 'error'; text = 'YEREL VERİ KORUNUYOR'; }
    else if (authed && /kaydedildi|yüklendi/i.test(status)) { state = 'cloud'; text = 'BULUT · son işlem kaydedildi'; }
    else if (authed) { state = 'account'; text = 'HESAP BAĞLI · oturum izleniyor'; }
    pill.dataset.state = state;
    pill.textContent = text;
  };
  const openMobileMulti = () => {
    closeSheets();
    // The desktop layout button owns layout state and calls setOpen(true) itself.
    const layout2 = document.querySelector('.layout-buttons [data-layout="2"]');
    if (layout2) layout2.click();
    else if (multiChart) multiChart.setOpen(true);
    else $('multi-toggle')?.click();
    queueMicrotask(syncFeatureMenu);
  };
  const openMobileTester = () => { closeSheets(); $('tester-open')?.click(); };
  const openMobileResearch = () => { closeSheets(); $('research-toggle')?.click(); };
  $('menu-multi')?.addEventListener('click', openMobileMulti);
  $('menu-tester')?.addEventListener('click', openMobileTester);
  $('menu-research')?.addEventListener('click', openMobileResearch);
  $('menu-advanced')?.addEventListener('click', () => openSheet('advanced-open'));
  $('menu-advanced-note')?.addEventListener('click', () => openSheet('advanced-open'));
  $('mobile-advanced-back')?.addEventListener('click', () => openSheet('menu-open'));
  $('mobile-advanced-close')?.addEventListener('click', closeSheets);
  $('advanced-multi')?.addEventListener('click', openMobileMulti);
  $('advanced-tester')?.addEventListener('click', openMobileTester);
  $('advanced-research')?.addEventListener('click', openMobileResearch);
  $('advanced-replay')?.addEventListener('click', () => { closeSheets(); $('replay-toggle')?.click(); });
  $('advanced-indicators')?.addEventListener('click', () => { closeSheets(); $('indicators-manage')?.click(); });
  $('multi-exit')?.addEventListener('click', () => setTimeout(syncFeatureMenu, 0));
  $('multi-toggle')?.addEventListener('click', () => setTimeout(syncFeatureMenu, 0));
  syncFeatureMenu();

  $('menu-fit')?.addEventListener('click', () => { closeSheets(); handleChartAction('fit'); });
  $('menu-live')?.addEventListener('click', () => { closeSheets(); handleChartAction('realtime'); });
  $('menu-reset')?.addEventListener('click', () => { closeSheets(); handleChartAction('reset-view'); });
  $('menu-fullscreen')?.addEventListener('click', () => { closeSheets(); handleChartAction('fullscreen'); });
  const toolsStar = $('mobile-tools-star');
  const toolsHiddenKey = 'alfa-mobile-tools-hidden:v1';
  const setToolsHidden = hidden => {
    document.body.classList.toggle('tools-hidden', hidden);
    toolsStar?.setAttribute('aria-pressed', String(hidden));
    toolsStar?.setAttribute('aria-label', hidden ? 'Çizim araçlarını göster' : 'Çizim araçlarını gizle');
    try { localStorage.setItem(toolsHiddenKey, hidden ? '1' : '0'); } catch {}
  };
  let toolsHidden = false;
  try { toolsHidden = localStorage.getItem(toolsHiddenKey) === '1'; } catch {}
  setToolsHidden(toolsHidden);
  toolsStar?.addEventListener('click', () => setToolsHidden(!document.body.classList.contains('tools-hidden')));
  document.querySelectorAll('#mobile-menu-sheet [data-range]').forEach(button => {
    button.addEventListener('click', closeSheets);
  });
  $('menu-timezone')?.addEventListener('click', () => { closeSheets(); $('chart-timezone')?.click(); queueMicrotask(syncMenuControls); });
  $('menu-log')?.addEventListener('click', () => { closeSheets(); $('log-scale')?.click(); queueMicrotask(syncMenuControls); });
  $('menu-auto')?.addEventListener('click', () => { closeSheets(); $('auto-scale')?.click(); queueMicrotask(syncMenuControls); });
  const syncMenuControls = () => {
    const zone = $('menu-timezone-label');
    if (zone) zone.textContent = $('chart-timezone')?.textContent.trim() || 'UTC';
    $('menu-log')?.setAttribute('aria-pressed', String($('log-scale')?.getAttribute('aria-pressed') === 'true'));
    $('menu-auto')?.setAttribute('aria-pressed', String($('auto-scale')?.getAttribute('aria-pressed') === 'true'));
  };
  syncMenuControls();
  const runShareAction = async (button, action) => {
    if (!button) return;
    button.disabled = true;
    showMessage('');
    try { await action(); closeSheets(); }
    catch (error) {
      console.error(error);
      const text = 'Paylaşım tamamlanamadı. Görüntüyü indirmeyi veya bağlantıyı kopyalamayı deneyin.';
      connection(text, 'error');
      showMessage(text);
      syncShareCapabilities();
    } finally { button.disabled = false; }
  };
  $('mobile-share-sheet')?.addEventListener('click', event => {
    const button = event.target.closest('button[data-share-action]');
    if (!button) return;
    const action = SHARE_ACTIONS[button.dataset.shareAction];
    if (action) runShareAction(button, action);
  });
  backdrop?.addEventListener('click', closeSheets);
  $('mobile-tools-close')?.addEventListener('click', closeSheets);
  $('mobile-settings-close')?.addEventListener('click', closeSheets);
  $('mobile-settings-back')?.addEventListener('click', () => openSheet('menu-open'));
  $('mobile-share-close')?.addEventListener('click', closeSheets);
  $('mobile-share-back')?.addEventListener('click', () => openSheet('menu-open'));
  $('mobile-tf-close')?.addEventListener('click', closeSheets);
  $('mobile-tf-back')?.addEventListener('click', () => openSheet('menu-open'));
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    // Native dialogs consume their own Escape; do not also dismiss the watchlist.
    if (document.querySelector('dialog[open]')) return;
    const watchlistOpen = !document.querySelector('.workspace')?.classList.contains('no-list');
    if (SHEETS.some(({ className }) => document.body.classList.contains(className))) closeSheets();
    else if (watchlistOpen) toggleList(false);
  });
  document.querySelectorAll('.sheet-grip').forEach(grip => {
    let startY = 0;
    grip.addEventListener('pointerdown', event => {
      event.preventDefault();
      startY = event.clientY;
      grip.setPointerCapture?.(event.pointerId);
    });
    grip.addEventListener('pointerup', event => {
      const delta = event.clientY - startY;
      grip.releasePointerCapture?.(event.pointerId);
      if (delta > 36) closeSheets();
    });
    grip.addEventListener('pointercancel', () => { startY = 0; });
  });
  document.addEventListener('pointerdown', event => {
    const open = SHEETS.some(({ className }) => document.body.classList.contains(className));
    if (!open) return;
    if (event.target.closest('.mobile-sheet') || event.target.closest('#mobile-sheet-backdrop') ||
        event.target.closest('#mobile-market-strip') || event.target.closest('#mobile-tools-toggle') ||
        event.target.closest('#mobile-settings-toggle') || event.target.closest('#mobile-menu-open') ||
        event.target.closest('#mobile-draw-fab')) return;
    closeSheets();
  }, true);
  // A downward touch from the sheet body closes it, but only when the content
  // is already at the top; vertical scrolling inside the sheet still works.
  const suppressNextClick = element => {
    const guard = event => { event.preventDefault(); event.stopImmediatePropagation(); };
    element.addEventListener('click', guard, { capture: true, once: true });
    setTimeout(() => element.removeEventListener('click', guard, true), 80);
  };
  document.querySelectorAll('.mobile-sheet').forEach(sheet => {
    let swipe = null;
    // Touch events are required here: a pointermove is cancelled as soon as the
    // scrollable sheet claims the gesture for native scrolling.
    sheet.addEventListener('touchstart', event => {
      if (event.touches.length !== 1 || event.target.closest('.sheet-grip')) return;
      const touch = event.touches[0];
      swipe = { x: touch.clientX, y: touch.clientY, atTop: sheet.scrollTop <= 2, moved: false };
    }, { capture: true, passive: true });
    sheet.addEventListener('touchmove', event => {
      if (!swipe || event.touches.length !== 1) return;
      const touch = event.touches[0], dy = touch.clientY - swipe.y, dx = touch.clientX - swipe.x;
      const downward = dy > 0 && Math.abs(dx) <= Math.abs(dy);
      if (swipe.atTop && downward && event.cancelable) event.preventDefault();
      if (dy <= 8 || !downward) return;
      swipe.moved = true;
      sheet.style.transform = `translateY(${Math.min(dy, 120)}px)`;
    }, { capture: true, passive: false });
    sheet.addEventListener('touchend', event => {
      if (!swipe) return;
      const current = swipe, touch = event.changedTouches[0];
      swipe = null; sheet.style.transform = '';
      const dy = touch.clientY - current.y, dx = touch.clientX - current.x;
      if (current.moved && current.atTop && sheet.scrollTop <= 2 && dy >= 64 && Math.abs(dx) < dy) {
        suppressNextClick(sheet);
        closeSheets();
      }
    }, { capture: true, passive: true });
    sheet.addEventListener('touchcancel', () => { swipe = null; sheet.style.transform = ''; }, { capture: true, passive: true });
  });

  const strip = $('mobile-market-strip');
  const wrapIndex = (index, length) => length ? ((index % length) + length) % length : 0;
  const stripSymbols = () => {
    const rows = [...document.querySelectorAll('.watch-row[data-symbol]')].map(el => el.dataset.symbol);
    const options = [...($('symbol')?.options || [])].map(option => option.value);
    // Five centred rows need five real, chartable refs even before the catalog
    // finishes loading. These are ordinary Binance Spot pairs, not fake data.
    const fallback = ['BTCUSDT', 'ETHUSDT', 'BNBUSDT', 'SOLUSDT', 'XRPUSDT', 'DOGEUSDT'];
    return [...new Set([...rows, ...options, ...fallback, symbol].filter(Boolean))];
  };
  let stripPreview = null;
  let stripDrag = null;
  let suppressStripClickUntil = 0;
  const consumeStripClick = () => {
    if (Date.now() > suppressStripClickUntil) return true;
    suppressStripClickUntil = 0;
    return false;
  };
  let stripDir = 1;
  const resetSwipeMotion = () => {
    const overlay = $('mobile-swipe-overlay');
    overlay?.style.setProperty('--swipe-opacity', '1');
    overlay?.style.setProperty('--swipe-y', '0px');
  };
  const updateSwipeMotion = dy => {
    const overlay = $('mobile-swipe-overlay');
    if (!overlay) return;
    const opacity = Math.min(1, Math.max(0.45, Math.abs(dy) / 44));
    const shift = Math.max(-12, Math.min(12, dy * 0.16));
    overlay.style.setProperty('--swipe-opacity', String(opacity));
    overlay.style.setProperty('--swipe-y', `${shift}px`);
  };
  const paintStrip = () => {
    const ref = stripPreview || symbol;
    const symbolEl = $('mobile-market-symbol');
    if (symbolEl && symbolEl.textContent !== ref) symbolEl.textContent = ref;
    const previewing = !!stripPreview && stripPreview !== symbol;
    strip?.classList.toggle('strip-preview', previewing);
    document.body.classList.toggle('strip-preview', previewing);
    const symbols = stripSymbols();
    const index = Math.max(0, symbols.indexOf(ref));
    const steps = { '-2': 'mobile-swipe-far-prev', '-1': 'mobile-swipe-prev', '0': 'mobile-swipe-symbol', '1': 'mobile-swipe-next', '2': 'mobile-swipe-far-next' };
    for (const [step, id] of Object.entries(steps)) {
      const el = $(id), next = symbols.length ? symbols[wrapIndex(index + Number(step), symbols.length)] : '';
      if (!el) continue;
      el.textContent = next;
      el.dataset.symbol = next;
      el.setAttribute('aria-label', step === '0' && !previewing ? `${next} · parite listesini aç` : `${next} · açmak için dokun`);
    }
    $('mobile-swipe-count').textContent = symbols.length ? `${index + 1} / ${symbols.length}` : '';
    $('mobile-swipe-overlay')?.setAttribute('aria-hidden', String(!previewing));
    if (!previewing) resetSwipeMotion();
  };
  paintMobileMarket = paintStrip;
  const selectStripSymbol = next => {
    if (!next || next === symbol) return false;
    const changed = watchlist?.valid?.(next) ? (watchlist.select(next), true) : setActiveSymbol(next);
    strip?.classList.remove('strip-settling');
    void strip?.offsetWidth;
    strip?.classList.add('strip-settling');
    return changed;
  };
  const commitStripPreview = () => {
    const next = stripPreview;
    if (!next || next === symbol) { stripPreview = null; paintStrip(); return false; }
    stripPreview = null;
    const changed = selectStripSymbol(next);
    // Keep any ongoing gesture anchored to the explicitly committed pair.
    if (stripDrag) {
      stripDrag.startIndex = Math.max(0, stripSymbols().indexOf(symbol));
      stripDrag.y = stripDrag.lastY ?? stripDrag.y;
      stripDrag.lastStep = 0;
    }
    paintStrip();
    return changed;
  };
  const previewStripSymbol = (next, dir = 1) => {
    if (!next || next === stripPreview) return;
    stripDir = dir > 0 ? 1 : -1;
    stripPreview = next;
    strip?.removeAttribute('data-dir');
    void strip?.offsetWidth;
    strip?.setAttribute('data-dir', stripDir > 0 ? 'down' : 'up');
    paintStrip();
  };
  const openPairList = () => { closeSheets(); watchlist?.openExplorer(); };
  const swipeOverlay = $('mobile-swipe-overlay');
  const swipeRow = target => target.closest?.('.mobile-swipe-row[data-swipe-step]');
  swipeOverlay?.addEventListener('pointerover', event => {
    const row = swipeRow(event.target), step = Number(row?.dataset.swipeStep);
    if (row && step !== 0) previewStripSymbol(row.dataset.symbol, step);
  });
  swipeOverlay?.addEventListener('click', event => {
    const row = swipeRow(event.target), step = Number(row?.dataset.swipeStep);
    if (!row) return;
    event.stopPropagation();
    if (step === 0 && !stripPreview) { openPairList(); return; }
    suppressStripClickUntil = Date.now() + 250;
    stripPreview = row.dataset.symbol;
    commitStripPreview();
  });
  strip?.addEventListener('click', event => {
    if (event.target.closest('#mobile-menu-open, #mobile-tools-star, #mobile-tf-cluster, #mobile-watchlist-open')) return;
    if (consumeStripClick()) { if (stripPreview) commitStripPreview(); else openPairList(); }
  });
  strip?.addEventListener('pointerdown', event => {
    if (event.target.closest('#mobile-menu-open, #mobile-tools-star, #mobile-tf-cluster, #mobile-watchlist-open')) return;
    suppressStripClickUntil = 0;
    strip.setPointerCapture?.(event.pointerId);
    const symbols = stripSymbols();
    stripDrag = { y: event.clientY, lastY: event.clientY, symbols,
      startIndex: Math.max(0, symbols.indexOf(stripPreview || symbol)), lastStep: 0, moved: false };
    strip.classList.add('swiping');
  });
  strip?.addEventListener('pointermove', event => {
    if (!stripDrag) return;
    event.preventDefault();
    if (replayMode && !paper.canLeave()) return;
    stripDrag.lastY = event.clientY;
    const dy = event.clientY - stripDrag.y;
    updateSwipeMotion(dy);
    if (Math.abs(dy) > 10) stripDrag.moved = true;
    const steps = Math.round(dy / 64);
    if (steps === stripDrag.lastStep) return;
    const dir = steps - stripDrag.lastStep;
    stripDrag.lastStep = steps;
    stripDrag.moved = true;
    const list = stripDrag.symbols;
    previewStripSymbol(list[wrapIndex(stripDrag.startIndex + steps, list.length)], dir);
  });
  const endStripDrag = event => {
    if (!stripDrag) return;
    const moved = stripDrag.moved;
    if (moved) {
      suppressStripClickUntil = Date.now() + 250;
      resetSwipeMotion();
    }
    stripDrag = null;
    strip?.classList.remove('swiping');
    strip?.releasePointerCapture?.(event.pointerId);
    // Preview never navigates by time or release; a separate tap confirms it.
    if (event.type === 'pointercancel') { stripPreview = null; paintStrip(); }
  };
  strip?.addEventListener('pointerup', endStripDrag);
  strip?.addEventListener('pointercancel', endStripDrag);

  let tfDrag = null;
  let suppressTfClickUntil = 0;
  const tfOrder = () => {
    const all = Object.values(TIMEFRAMES);
    const favs = all.filter(value => tfFavs.includes(value));
    return favs.length ? favs : all;
  };
  const paintMobileTimeframe = () => {
    const label = $('mobile-timeframe-label');
    if (label) label.textContent = tfLabel(interval);
    tfToggle?.setAttribute('aria-label', `${tfLabel(interval)} · kaydırarak değiştir, dokunarak tümünü gör`);
    document.querySelectorAll('#mobile-tf-list [data-tf]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.tf === interval)));
    document.querySelectorAll('[data-mobile-quick-tf]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.mobileQuickTf === interval)));
  };
  document.querySelectorAll('[data-mobile-quick-tf]').forEach(button => {
    button.addEventListener('click', event => {
      event.stopPropagation(); closeSheets(); setTimeframeFromShortcut(button.dataset.mobileQuickTf);
    });
  });
  function renderMobileTimeframes() {
    const list = $('mobile-tf-list');
    if (!list) return;
    list.replaceChildren();
    for (const [label, value] of Object.entries(TIMEFRAMES)) {
      const row = document.createElement('div');
      row.className = 'mobile-tf-row';
      const pick = document.createElement('button');
      pick.type = 'button';
      pick.dataset.tf = value;
      pick.setAttribute('aria-pressed', String(value === interval));
      pick.innerHTML = `<span>${label}</span><small>${value}</small>`;
      pick.addEventListener('click', () => { setMobileTimeframe(value); closeSheets(); });
      const fav = document.createElement('button');
      fav.type = 'button';
      fav.dataset.tfFav = value;
      fav.setAttribute('aria-pressed', String(tfFavs.includes(value)));
      fav.setAttribute('aria-label', `${label} ${tfFavs.includes(value) ? 'favorilerden çıkar' : 'favorilere ekle'}`);
      fav.innerHTML = icon('star');
      fav.addEventListener('click', () => toggleTfFav(value));
      row.append(pick, fav);
      list.append(row);
    }
    paintMobileTimeframe();
  }
  syncMobileShell = () => {
    paintMobileTimeframe();
    if (document.body.classList.contains('timeframes-open')) renderMobileTimeframes();
  };
  const setMobileTimeframe = value => {
    if (!Object.values(TIMEFRAMES).includes(value) || value === interval) return;
    setTimeframeFromShortcut(value);
    paintMobileTimeframe();
  };
  const stepTimeframe = delta => {
    const list = tfOrder();
    if (!list.length) return;
    const next = list[wrapIndex(list.indexOf(interval) + delta, list.length)];
    setMobileTimeframe(next);
  };
  tfToggle?.addEventListener('pointerdown', event => {
    if (event.target.closest('[data-tf-fav]')) return;
    tfToggle.setPointerCapture?.(event.pointerId);
    tfDrag = { y: event.clientY, lastStep: 0, moved: false };
  });
  tfToggle?.addEventListener('pointermove', event => {
    if (!tfDrag) return;
    event.preventDefault();
    const steps = Math.round((event.clientY - tfDrag.y) / 24);
    if (steps === tfDrag.lastStep) return;
    const dir = steps - tfDrag.lastStep;
    tfDrag.lastStep = steps;
    tfDrag.moved = true;
    stepTimeframe(dir);
  });
  const endTfDrag = event => {
    if (!tfDrag) return;
    if (tfDrag.moved) suppressTfClickUntil = Date.now() + 250;
    tfDrag = null;
    tfToggle?.releasePointerCapture?.(event.pointerId);
  };
  tfToggle?.addEventListener('pointerup', endTfDrag);
  tfToggle?.addEventListener('pointercancel', endTfDrag);
  tfToggle?.addEventListener('click', () => {
    if (Date.now() < suppressTfClickUntil) { suppressTfClickUntil = 0; return; }
    if (document.body.classList.contains('timeframes-open')) closeSheets();
    else openSheet('timeframes-open');
  });

  const rightScale = chart.priceScale('right');
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  // Bounded, price-relative touch panning keeps the candles in view.
  let pricePan = null;
  const touches = new Set();
  // TradingView-like date chip follows the crosshair during touch pan/hold.
  const showDateAt = clientX => {
    if (!isMobile || !history.length) return;
    const time = chart.timeScale().coordinateToTime(clientX - host.getBoundingClientRect().left);
    if (time == null) return;
    const candle = history.find(c => c.time === time) ||
      history.reduce((best, c) => Math.abs(c.time - time) < Math.abs(best.time - time) ? c : best, history[0]);
    if (candle) showMobileDate(candle);
  };
  host.addEventListener('pointerdown', event => {
    if (event.pointerType !== 'touch') return;
    touches.add(event.pointerId);
    const axisStart = event.clientX >= host.getBoundingClientRect().right - rightScale.width();
    if (touches.size !== 1 || axisStart || event.target.closest('#chart-watermark,.pane-study-label,#mobile-swipe-overlay,#drawing-selection,.selection-toolbar,[data-id],#price-scale-grip') ||
        (host.dataset.drawingTool && host.dataset.drawingTool !== 'cursor')) { pricePan = null; return; }
    const margins = rightScale.options().scaleMargins;
    if (autoScale) {
      pricePan = { mode: 'margins', id: event.pointerId, x: event.clientX, y: event.clientY, top: margins.top, bottom: margins.bottom };
    } else {
      const range = rightScale.getVisibleRange();
      if (!range || range.to <= range.from) { pricePan = null; return; }
      pricePan = { mode: 'range', id: event.pointerId, y: event.clientY, range };
    }
    showDateAt(event.clientX);
  }, true);
  host.addEventListener('pointermove', event => {
    if (!pricePan || event.pointerId !== pricePan.id || touches.size !== 1) return;
    showDateAt(event.clientX);
    const dy = event.clientY - pricePan.y, dx = event.clientX - pricePan.x;
    if (Math.abs(dy) < 10 || Math.abs(dy) < Math.abs(dx) * 1.2) return;
    if (pricePan.mode === 'margins') {
      const shift = clamp(dy / Math.max(1, host.clientHeight) * .35, -.12, .12);
      rightScale.applyOptions({ autoScale: true, scaleMargins: {
        top: clamp(pricePan.top + shift, .06, .32), bottom: clamp(pricePan.bottom - shift, .06, .32)
      } });
    } else if (pricePan.mode === 'range') {
      const { from, to } = pricePan.range;
      const shift = (dy / Math.max(1, host.clientHeight)) * (to - from) * 0.6;
      rightScale.setVisibleRange({ from: from + shift, to: to + shift });
    }
  }, true);
  const endPricePan = event => { touches.delete(event.pointerId); pricePan = null; hideMobileDate(1400); };
  host.addEventListener('pointerup', endPricePan, true);
  host.addEventListener('pointercancel', endPricePan, true);
  // Scale the actual visible price range, not the padding around the candles.
  const grip = $('price-scale-grip');
  let scaleDrag = null;
  grip?.addEventListener('pointerdown', event => {
    const range = rightScale.getVisibleRange();
    if (!range || range.to <= range.from) return;
    event.preventDefault(); event.stopPropagation();
    scaleDrag = { id: event.pointerId, y: event.clientY, range };
    grip.setPointerCapture(event.pointerId);
    document.body.classList.add('price-scaling');
  });
  grip?.addEventListener('pointermove', event => {
    if (!scaleDrag || scaleDrag.id !== event.pointerId) return;
    event.preventDefault(); event.stopPropagation();
    if (!scaleDrag.moved) { setAutoScale(false, false); scaleDrag.moved = true; }
    const { from, to } = scaleDrag.range;
    const factor = Math.exp(clamp((event.clientY - scaleDrag.y) / Math.max(120, host.clientHeight) * 3, -1.4, 1.4));
    // Log-price interpolation also works for cheap coins and large-priced indices.
    if (from > 0) {
      const center = (Math.log(from) + Math.log(to)) / 2, half = (Math.log(to) - Math.log(from)) * factor / 2;
      rightScale.setVisibleRange({ from: Math.exp(center - half), to: Math.exp(center + half) });
    } else {
      const center = (from + to) / 2, half = (to - from) * factor / 2;
      rightScale.setVisibleRange({ from: center - half, to: center + half });
    }
  });
  const endScaleDrag = () => { scaleDrag = null; document.body.classList.remove('price-scaling'); };
  grip?.addEventListener('pointerup', endScaleDrag);
  grip?.addEventListener('pointercancel', endScaleDrag);
  grip?.addEventListener('lostpointercapture', endScaleDrag);
  grip?.addEventListener('dblclick', () => {
    setAutoScale(true, false);
    rightScale.applyOptions({ scaleMargins: { top: .12, bottom: .22 } });
  });
}

const candles = chart.addSeries(CandlestickSeries, {
  upColor: '#26c89c', downColor: '#ef6677', borderVisible: false, wickUpColor: '#26c89c', wickDownColor: '#ef6677'
});
const line = chart.addSeries(LineSeries, { color: '#8ea7ff', lineWidth: 2, visible: false, crosshairMarkerRadius: 0 });
const area = chart.addSeries(AreaSeries, {
  lineColor: '#8ea7ff', topColor: 'rgba(142,167,255,0.28)', bottomColor: 'rgba(142,167,255,0.02)', lineWidth: 2, visible: false, crosshairMarkerRadius: 0
});
const bars = chart.addSeries(BarSeries, {
  upColor: '#26c89c', downColor: '#ef6677', thinBars: false, visible: false
});
const heikin = chart.addSeries(CandlestickSeries, {
  upColor: '#26c89c', downColor: '#ef6677', borderVisible: false, wickUpColor: '#26c89c', wickDownColor: '#ef6677', visible: false
});
function heikinData(barsArr) {
  const out = [];
  let prev = null;
  for (const c of (barsArr || [])) {
    const haClose = (c.open + c.high + c.low + c.close) / 4;
    const haOpen = prev ? (prev.open + prev.close) / 2 : (c.open + c.close) / 2;
    const haHigh = Math.max(c.high, haOpen, haClose);
    const haLow = Math.min(c.low, haOpen, haClose);
    const bar = { time: c.time, open: haOpen, high: haHigh, low: haLow, close: haClose };
    out.push(bar); prev = bar;
  }
  return out;
}
const volume = chart.addSeries(HistogramSeries, {
  priceFormat: { type: 'volume' },
  priceScaleId: 'vol',
  priceLineVisible: false,
  lastValueVisible: false,
  crosshairMarkerRadius: 0,
});
chart.priceScale('vol').applyOptions({ scaleMargins: { top: 0.82, bottom: 0 } });
function clearCustomScriptSeries() {
  for (const series of customScriptSeries) { try { chart.removeSeries(series); } catch {} }
  for (const line of customScriptPriceLines) { try { line.remove(); } catch {} }
  customScriptSeries = [];
  customScriptPriceLines = [];
  customScriptPaint = null;
}
// TradingView-style levels live on the price scale: one dashed horizontal line
// with a right-axis label instead of a line repainted across all history.
function paintCustomPriceLines(result) {
  for (const line of customScriptPriceLines) { try { line.remove(); } catch {} }
  customScriptPriceLines = [];
  if (!result?.plots?.length) return;
  const series = activePriceSeries();
  for (const plot of result.plots) {
    if (plot.kind !== 'level') continue;
    let price = null;
    for (let i = plot.values.length - 1; i >= 0; i--) {
      if (Number.isFinite(plot.values[i])) { price = plot.values[i]; break; }
    }
    if (!Number.isFinite(price)) continue;
    const lineStyle = plot.style === 'solid' ? LineStyle.Solid : plot.style === 'dotted' ? LineStyle.Dotted : LineStyle.Dashed;
    customScriptPriceLines.push(series.createPriceLine({
      price, color: plot.color, lineWidth: 1, lineStyle,
      axisLabelVisible: true, title: plot.name
    }));
  }
}
function repaintCustomPriceLines() {
  if (customScriptPaint) paintCustomPriceLines(customScriptPaint.result);
}
function paintCustomScript(result, bars) {
  clearCustomScriptSeries();
  customScriptPaint = { result, bars };
  if (!result?.plots?.length) return;
  for (const plot of result.plots) {
    if (plot.kind === 'level') continue;
    const series = chart.addSeries(LineSeries, { color: plot.color, lineWidth: 2, priceLineVisible: false,
      lastValueVisible: false, crosshairMarkerRadius: 0, title: plot.name });
    const data = [];
    plot.values.forEach((value, i) => {
      if (Number.isFinite(value) && bars[i]) data.push({ time: bars[i].time, value });
    });
    if (data.length) series.setData(data);
    customScriptSeries.push(series);
  }
  paintCustomPriceLines(result);
}
function volumeData(bars) {
  return (bars || []).map(c => ({
    time: c.time,
    value: Number(c.volume) || 0,
    color: withAlpha(c.close >= c.open ? palette.up : palette.down, .35)
  }));
}
function lineData(barsArr) { return (barsArr || []).map(c => ({ time: c.time, value: c.close })); }
function syncSeriesData(barsArr) {
  const d = isChartableRef(symbol) ? barsArr || [] : [];
  const candlesData = isMarketIndexRef(symbol) ? [] : d;
  clearCustomScriptSeries();
  candles.setData(candlesData);
  bars.setData(candlesData);
  heikin.setData(heikinData(candlesData));
  line.setData(lineData(d));
  area.setData(lineData(d));
  volume.setData(volumeData(candlesData));
  countdownBar = candlesData.at(-1) || null;
  paintCandleCountdown();
  queueFutureTicks();
  scheduleSavedScript();
}
function syncSeriesUpdate(c, allBars) {
  const d = allBars || history;
  candles.update(c);
  bars.update(c);
  const hd = heikinData(d);
  const lastHa = hd[hd.length - 1];
  if (lastHa) heikin.update(lastHa);
  const lv = { time: c.time, value: c.close };
  line.update(lv); area.update(lv);
  volume.update(volumeData([c])[0]);
  countdownBar = d.at(-1) || c;
  paintCandleCountdown();
}
function activePriceSeries() {
  if (isMarketIndexRef(symbol)) return line;
  if (type === 'line') return line;
  if (type === 'area') return area;
  if (type === 'bars') return bars;
  if (type === 'heikin') return heikin;
  return candles;
}
const CHART_TYPE_LABELS = Object.freeze({ candles: 'Mum', bars: 'Bar', line: 'Çizgi', area: 'Alan', heikin: 'Heikin Ashi' });
function applyChartType(next) {
  const index = isMarketIndexRef(symbol);
  if (!index) type = ['candles','bars','line','area','heikin'].includes(next) ? next : 'candles';
  const displayedType = index ? 'line' : type;
  candles.applyOptions({ visible: displayedType === 'candles' });
  bars.applyOptions({ visible: displayedType === 'bars' });
  line.applyOptions({ visible: displayedType === 'line' });
  area.applyOptions({ visible: displayedType === 'area' });
  heikin.applyOptions({ visible: displayedType === 'heikin' });
  const sel = $('chart-type');
  if (sel) { sel.value = displayedType; sel.disabled = index; }
  if (!multiChart?.active) paintTypeButton(displayedType, index);
  // Price lines belong to a series; move script levels to the visible one.
  repaintCustomPriceLines();
  syncAlarmLines();
}
function paintTypeButton(displayedType, index) {
  const typeButton = $('chart-type-button'), typeIcon = $('chart-type-icon');
  if (typeIcon) typeIcon.innerHTML = icon('type-' + displayedType);
  if (typeButton) {
    typeButton.disabled = index;
    typeButton.title = index ? 'Endeks geçmişi çizgi olarak gösterilir' : `Grafik türü: ${CHART_TYPE_LABELS[displayedType]}`;
    typeButton.setAttribute('aria-label', typeButton.title);
  }
  document.querySelectorAll('#chart-type-panel [data-chart-type]').forEach(b => {
    const active = b.dataset.chartType === displayedType;
    b.setAttribute('aria-checked', String(active));
    b.querySelector('.chart-type-check')?.replaceChildren(document.createTextNode(active ? '✓' : ''));
  });
}
let symbol = 'BTCUSDT', interval = isMobile && !isEmbed ? '15m' : '1h', type = 'candles';
let chartTimeZone = defaultChartTimeZone(), chartTimeFormats = createChartTimeFormatters(chartTimeZone);
// Label the empty axis without inserting synthetic bars into the series or replay.
const futureTicks = document.createElement('div');
futureTicks.className = 'future-time-ticks';
futureTicks.setAttribute('aria-hidden','true');
host.append(futureTicks);
let futureFrame = 0;
function queueFutureTicks() {
  if (futureFrame) return;
  futureFrame = requestAnimationFrame(() => {
    futureFrame = 0;
    if (disposed) return;
    const scale = chart.timeScale(), last = seriesBars.at(-1);
    const lastX = last && scale.timeToCoordinate(last.time);
    const width = scale.width(), spacing = scale.options().barSpacing;
    const ticks = document.createDocumentFragment();
    if (lastX != null && spacing > 0 && width - lastX >= 62) {
      const step = drawings.step();
      const stride = Math.max(1, Math.round((width - lastX < 90 ? 44 : 55) / spacing));
      const start = Math.max(1, Math.ceil((28 - lastX) / (spacing * stride)));
      for (let i = start; i * stride * spacing + lastX <= width - 22; i++) {
        const time = last.time + i * stride * step;
        const tick = document.createElement('span');
        tick.style.left = `${lastX + i * stride * spacing}px`;
        tick.textContent = step >= 86400 ? chartTimeFormats.dateTime(time).slice(5,10) : chartTimeFormats.tickMark(time,'time');
        ticks.append(tick);
      }
    }
    futureTicks.style.height = `${scale.height()}px`;
    futureTicks.replaceChildren(ticks);
  });
}
chart.timeScale().subscribeVisibleLogicalRangeChange(queueFutureTicks);
chart.timeScale().subscribeSizeChange(queueFutureTicks);
let history = [], seriesBars = [], socket, aborter, retryTimer, pollTimer, watchdog, generation = 0, attempts = 0;
let displayedMarket = null, pendingHistoricalView = null;
let publicStudyRangeTimer = null;
let lastReceipt = 0, disposed = false, loadingOlder = false;
const exhaustedHistoryEdges = new Set();
let olderRequest = null, historyNavigation = 0;
function requestOlderHistory() {
  if (!olderRequest) olderRequest = loadOlderHistory().finally(() => { olderRequest = null; });
  return olderRequest;
}
let replayMode = false, replayFull = [], replayIndex = 0, replayTimer = null, replayPlaying = false, replaySpeed = 1;
let replayDisplayBars = null, replayDisplayInterval = null;
let olderController = null;
let replayEngine = null, replayStartIndex = 0, liveDrawingState = null, replayMtfEnabled = false;
let replayRequest=null, replayBusy=false, replayPicking=false, replaySessionId=null;
// Reopened markets paint from a small in-memory cache while the live transport reconnects.
const marketHistoryCache = new Map();
const prefetchInFlight = new Set();
const HISTORY_CACHE_LIMIT = 16;
function historyCacheKey(cacheSymbol, cacheInterval) { return cacheSymbol + '|' + cacheInterval; }
function rememberHistory(cacheSymbol, cacheInterval, bars) {
  if (!bars?.length) return;
  const key = historyCacheKey(cacheSymbol, cacheInterval);
  marketHistoryCache.delete(key);
  // Keep the full backfilled tail so reopened markets restore deep history too.
  marketHistoryCache.set(key, { at: Date.now(), bars });
  while (marketHistoryCache.size > HISTORY_CACHE_LIMIT) marketHistoryCache.delete(marketHistoryCache.keys().next().value);
}
function cachedHistory(cacheSymbol, cacheInterval) { return marketHistoryCache.get(historyCacheKey(cacheSymbol, cacheInterval))?.bars || null; }
function isChartableRef(ref) { try { return parseMarketRef(ref).chartable; } catch { return false; } }
function prefetchMarket(ref, tf) {
  if (!isChartableRef(ref)) return;
  const key = historyCacheKey(ref, tf);
  if (marketHistoryCache.has(key) || prefetchInFlight.has(key)) return;
  prefetchInFlight.add(key);
  fetchHistory(ref, tf, AbortSignal.timeout(8000)).then(bars => {
    if (bars?.length) rememberHistory(ref, tf, bars);
  }).catch(() => {}).finally(() => prefetchInFlight.delete(key));
}
let lastLandscape = matchMedia('(orientation:landscape)').matches;
const observer = new ResizeObserver(([entry]) => {
  const width = Math.floor(entry.contentRect.width);
  const height = Math.floor(entry.contentRect.height);
  const landscape = matchMedia('(orientation:landscape)').matches;
  const orientationChanged = landscape !== lastLandscape;
  lastLandscape = landscape;
  // Keep the same candles on screen when the phone rotates. Drawings keep their
  // time/price coordinates; the engine only re-renders them on resize.
  const range = orientationChanged ? chart.timeScale().getVisibleRange() : null;
  chart.resize(width, height);
  if (range) requestAnimationFrame(() => { try { chart.timeScale().setVisibleRange(range); } catch {} });
});
observer.observe(host);

function withSyncApply(fn) { syncApplyDepth++; try { return fn(); } finally { syncApplyDepth--; } }
function visibleTimeRange() {
  try {
    const range = chart.timeScale().getVisibleRange();
    if (!range) return null;
    const from = Number(range.from), to = Number(range.to);
    return Number.isFinite(from) && Number.isFinite(to) ? { from, to } : null;
  } catch { return null; }
}
// FAZ 6: restore only the phone's last visible logical range, keyed to the
// current market/timeframe. Symbols and timeframes still reset on switch.
const VIEWPORT_KEY = 'alfa-chart-viewport:v1';
let pendingViewport = isMobile ? readViewport() : null;
let mobilePairReset = false;
let pendingViewportContext = pendingViewport ? `${symbol}|${interval}` : null;
let lastChartNavAt = 0, viewportSaveTimer = null, viewportNavKey = null;
function viewportKey() {
  const scope = paneEmbed ? `:pane${syncPaneId}` : '';
  return `${VIEWPORT_KEY}:${currentUserKey()}${scope}:${symbol}:${interval}`;
}
function readViewport() {
  try {
    const vp = JSON.parse(localStorage.getItem(viewportKey()) || 'null');
    if ((paneEmbed || isMobile) && Number.isFinite(vp?.right) && Number.isFinite(vp.span) && vp.span > 0) {
      return { right: vp.right, span: vp.span };
    }
    const from = Number(vp?.from), to = Number(vp?.to);
    const fromTime = Number(vp?.fromTime), toTime = Number(vp?.toTime);
    const times = Number.isFinite(fromTime) && Number.isFinite(toTime) && toTime > fromTime ? { fromTime, toTime } : {};
    if (Number.isFinite(from) && Number.isFinite(to) && to > from) return { from, to, ...times };
    // A wall-clock window is enough to restore even if the old logical index
    // was written against a different history length.
    return times.fromTime ? times : null;
  } catch { return null; }
}
function clearViewport() {
  pendingViewport = null; pendingViewportContext = null;
  clearTimeout(viewportSaveTimer); viewportSaveTimer = null;
  lastChartNavAt = 0; viewportNavKey = null;
  try { localStorage.removeItem(viewportKey()); } catch {}
}
function saveViewport(force = false, key = viewportKey()) {
  if ((!isMobile && !paneEmbed) || replayMode || multiChart?.state?.open) return;
  if (!force && Date.now() - lastChartNavAt > 900) return;
  if (key !== viewportKey()) return;
  try {
    const range = chart.timeScale().getVisibleLogicalRange();
    if (!range || !Number.isFinite(range.from) || !Number.isFinite(range.to)) return;
    // Logical indices move when older bars are prepended, so persist the
    // visible wall-clock window too; that is what the user actually saw.
    const time = chart.timeScale().getVisibleRange();
    const fromTime = Number(time?.from), toTime = Number(time?.to);
    localStorage.setItem(key, JSON.stringify({ from: range.from, to: range.to,
      ...((paneEmbed || isMobile) && range.to >= history.length - 1
        ? { right: range.to - history.length, span: range.to - range.from } : {}),
      fromTime: Number.isFinite(fromTime) ? fromTime : null, toTime: Number.isFinite(toTime) ? toTime : null,
      at: Date.now() }));
  } catch {}
  if (force) { clearTimeout(viewportSaveTimer); viewportSaveTimer = null; lastChartNavAt = 0; }
}
function applyPendingViewport() {
  const vp = pendingViewport;
  if (!vp) return;
  if ((!isMobile && !paneEmbed) || replayMode || !history.length || multiChart?.state?.open || pendingViewportContext !== `${symbol}|${interval}`) {
    pendingViewport = null; pendingViewportContext = null;
    return;
  }
  if ((paneEmbed || isMobile) && Number.isFinite(vp.right)) {
    pendingViewport = null; pendingViewportContext = null;
    const to = history.length + vp.right;
    withSyncApply(() => chart.timeScale().setVisibleLogicalRange({ from: to - vp.span, to }));
    return;
  }
  const hasTimes = Number.isFinite(vp.fromTime) && Number.isFinite(vp.toTime) && vp.toTime > vp.fromTime;
  if (hasTimes) {
    const first = history[0].time;
    // The stored window can sit just before the first page (the phone had
    // already backfilled older bars when it was saved). Keep the request alive
    // and pull one more page instead of silently jumping to the newest bars.
    const edge = `${symbol}|${interval}|${first}`;
    if (vp.fromTime < first && !exhaustedHistoryEdges.has(edge) && (vp.pages || 0) < 3) {
      vp.pages = (vp.pages || 0) + 1;
      pendingViewportContext = `${symbol}|${interval}`;
      requestOlderHistory();
      return;
    }
    const from = Math.max(first, vp.fromTime);
    const to = Math.min(history.at(-1).time, vp.toTime);
    pendingViewport = null; pendingViewportContext = null;
    if (to > from) withSyncApply(() => { try { chart.timeScale().setVisibleRange({ from, to }); } catch {} });
    return;
  }
  pendingViewport = null; pendingViewportContext = null;
  const from = Math.max(0, vp.from);
  const to = Math.max(from + 1, Math.min(vp.to, history.length + 100));
  withSyncApply(() => { try { chart.timeScale().setVisibleLogicalRange({ from, to }); } catch {} });
}
chart.timeScale().subscribeVisibleLogicalRangeChange(() => {
  if ((!isMobile && !paneEmbed) || replayMode || multiChart?.state?.open || Date.now() - lastChartNavAt > 900) return;
  clearTimeout(viewportSaveTimer);
  viewportSaveTimer = setTimeout(() => saveViewport(true, viewportNavKey || viewportKey()), 220);
});
function markNavigation(event) {
  if (paneEmbed && event.type === 'pointermove' && !event.buttons) return;
  lastChartNavAt = Date.now();
  viewportNavKey = viewportKey();
}
host.addEventListener('pointermove', markNavigation, { passive: true });
host.addEventListener('wheel', markNavigation, { passive: true, capture: true });
function applyRangePayload(payload) {
  if (!payload) return;
  const ts = chart.timeScale();
  try {
    if (payload.time) ts.setVisibleRange(payload.time);
    else if (payload.logical) ts.setVisibleLogicalRange(payload.logical);
  } catch {}
}
function applyCrosshairPayload(payload) {
  if (!payload) return;
  if (!payload.visible) { chart.clearCrosshairPosition(); return; }
  const ts = chart.timeScale();
  let x = null;
  try { if (payload.time != null) x = ts.timeToCoordinate(payload.time); } catch {}
  if (x == null) { try { if (payload.logical != null) x = ts.logicalToCoordinate(payload.logical); } catch {} }
  // Remote crosshairs carry chart-local pixels; only the time/logical anchor is
  // portable. Ignore anchors outside this pane and clamp the vertical position.
  if (x == null || x < 0 || x > host.clientWidth) { chart.clearCrosshairPosition(); return; }
  const rawY = Number.isFinite(payload.point?.y) ? payload.point.y : host.clientHeight / 2;
  const y = Math.max(0, Math.min(host.clientHeight, rawY));
  try { chart.setCrosshairPosition(x, y, activePriceSeries()); } catch {}
}
function clearSyncTimers() {
  for (const timer of syncTimers.values()) clearTimeout(timer);
  syncTimers.clear(); syncPending.clear();
}
function queueSync(type, payload, delay = 32) {
  if (!syncGate || !syncReady || syncApplyDepth || Date.now() < syncSuppressUntil) return;
  syncPending.set(type, payload);
  if (syncTimers.has(type)) return;
  syncTimers.set(type, setTimeout(() => {
    syncTimers.delete(type);
    if (syncApplyDepth || Date.now() < syncSuppressUntil) return;
    const next = syncPending.get(type); syncPending.delete(type);
    if (next) syncGate.send(type, next);
  }, delay));
}
function notifyMainSync(type, payload) {
  if (disposed || syncApplyDepth || !payload) return;
  try { multiChart?.syncFromMain?.(type, payload); } catch {}
}
function getMainSyncState() { return { range: visibleTimeRange() }; }
function reapplyLastSync() {
  if (!syncReady || !lastAppliedSync || replayMode) return;
  const { type, payload } = lastAppliedSync;
  withSyncApply(() => {
    if (type === 'range') applyRangePayload(payload);
    if (type === 'state') { applyRangePayload(payload.range); applyCrosshairPayload(payload.crosshair); }
    if (type === 'crosshair') applyCrosshairPayload(payload);
  });
}
function applyMainSync({ type, payload } = {}) {
  withSyncApply(() => {
    if (type === 'range') applyRangePayload(payload);
    if (type === 'crosshair') applyCrosshairPayload(payload);
  });
}
function onSyncMessage(event) {
  if (!syncGate || event.source !== window.parent || event.origin !== location.origin) return;
  const message = readEnvelope(event.data, {
    origin: event.origin, expectedOrigin: location.origin,
    allowedSources: new Set([window.parent]), source: event.source, session: syncSession
  });
  // Parent commands carry source paneId 0; pane-originated messages are never
  // routed directly to another pane.
  if (!message || (message.paneId !== 0 && message.paneId !== syncPaneId) || message.instance === syncInstance) return;
  if (message.instance !== parentInstance) { parentInstance = message.instance; lastParentSeq = 0; }
  if (message.seq <= lastParentSeq) return;
  lastParentSeq = message.seq;
  withSyncApply(() => {
    if (message.type === 'state' || message.type === 'symbol') {
      const raw = message.payload.symbol;
      if (raw && isMarketSymbol(raw)) {
        try {
          const ref = parseMarketRef(String(raw).toUpperCase()).key;
          if (ref !== symbol) setActiveSymbol(ref);
        } catch {}
      }
    }
    if (message.type === 'state' || message.type === 'interval') {
      const next = message.payload.interval;
      if (Object.values(TIMEFRAMES).includes(next) && next !== interval) {
        interval = next; loadMarket();
      }
    }
    // Parent pane-bar commands (indicators dialog, drawing tools). The pane
    // bar is the single control surface; these run the in-pane engines.
    if (message.type === 'ui') {
      const action = message.payload?.action;
      if (action === 'indicators') $('indicators-manage')?.click();
      else if (PANE_VIEW_ACTIONS.includes(action)) handleChartAction(action);
      else if (action === 'chartType' && !isMarketIndexRef(symbol)) {
        applyChartType(message.payload.value);
        saveLayout();
      }
      else if (action === 'settings') openChartSettingsModal();
      else if (action === 'undo' || action === 'redo') $('drawing-' + action)?.click();
      else if (action === 'tool' && typeof message.payload.tool === 'string') drawings.setTool(message.payload.tool);
    }
    if (message.type === 'state' || message.type === 'range') {
      applyRangePayload(message.type === 'range' ? message.payload : message.payload.range);
    }
    if (message.type === 'state' || message.type === 'crosshair') {
      applyCrosshairPayload(message.type === 'crosshair' ? message.payload : message.payload.crosshair);
    }
    lastAppliedSync = { type: message.type, payload: message.payload, at: Date.now() };
  });
  if (message.type === 'state') {
    syncReady = true;
    syncSuppressUntil = Date.now() + 150;
    syncPending.clear();
  }
}
window.addEventListener('message', onSyncMessage);

chart.timeScale().subscribeVisibleLogicalRangeChange(range => {
  $('chart-return-latest').hidden = !range || replayMode || isEmbed || !seriesBars.length || range.to >= seriesBars.length - 2;
  if (!isMobile && !isEmbed && !replayMode && history.length) {
    clearTimeout(publicStudyRangeTimer);
    const stamp = generation;
    publicStudyRangeTimer = setTimeout(() => {
      if (disposed || replayMode || stamp !== generation || !history.length) return;
      const view = chart.timeScale().getVisibleRange(), step = candleCloseTime(0, interval);
      const end = view && Number(view.to) < history.at(-1).time - step * 3 ? Number(view.to) + step : null;
      void publicStudies?.setReplayClock(end);
    }, 250);
  }
  if (range && range.from < 40 && !loadingOlder && history.length && !syncApplyDepth) requestOlderHistory();
  if (!syncApplyDepth && !replayMode && history.length && range) {
    const rangePayload = { logical: { from: quantize(range.from), to: quantize(range.to) }, time: visibleTimeRange() };
    notifyMainSync('range', rangePayload);
    queueSync('range', rangePayload, 48);
  }
});

function setChartLoading(active, text, detail) {
  if (!isMobile) return;
  const overlay = $('chart-loading');
  if (!overlay) return;
  overlay.hidden = !active;
  if (text) $('chart-loading-text').textContent = text;
  if (detail) $('chart-loading-detail').textContent = detail;
}
function setChartDataState(state, text) {
  if (!isMobile) return;
  const badge = $('chart-data-state');
  if (!badge) return;
  badge.hidden = false;
  badge.dataset.state = state;
  badge.textContent = text;
}
function connection(text, state = 'waiting') {
  $('connection').textContent = text; $('connection').dataset.state = state;
  document.body.dataset.connState = state;
  if (!isMobile) return;
  const hasData = Array.isArray(history) && history.length > 0;
  document.body.classList.toggle('live-ticks', state === 'live');
  if (state === 'live') {
    setChartLoading(false);
    setChartDataState('live', hasData ? 'Canlı' : 'Bağlanıyor…');
  } else if (state === 'error') {
    if (!hasData) setChartLoading(true, 'Veri alınamadı', String(text || 'Yeniden deneniyor').slice(0, 90));
    setChartDataState('error', 'Yeniden bağlanıyor…');
  } else if (state === 'waiting') {
    setChartDataState(hasData ? 'ready' : 'waiting', hasData ? 'Güncelleniyor…' : 'Yükleniyor…');
  } else if (state === 'quote') {
    setChartLoading(false);
    setChartDataState('ready', 'Fiyat hazır');
  }
}
function showMessage(text) { $('message').textContent = text; $('message').hidden = !text; }
function fmtVol(v) {
  const n = Number(v) || 0;
  if (n >= 1e9) return (n / 1e9).toFixed(2) + 'B';
  if (n >= 1e6) return (n / 1e6).toFixed(2) + 'M';
  if (n >= 1e3) return (n / 1e3).toFixed(2) + 'K';
  return n.toFixed(2);
}
function showCandle(c) {
  if (!c) return;
  if (isMarketIndexRef(symbol)) {
    const ref = parseMarketRef(symbol);
    $('ohlc').textContent = `${ref.base} · ${formatIndexValue(c.close)} · CoinMarketCap`;
    $('ohlc').style.color = '';
    return;
  }
  let d = c;
  if (type === 'heikin') {
    const hd = heikinData(history);
    d = hd.find(x => x.time === c.time) || c;
  }
  const ch = d.open ? ((d.close - d.open) / d.open) * 100 : 0;
  const sign = ch > 0 ? '+' : '';
  const ohlc = $('ohlc');
  ohlc.textContent = `O ${priceFormat.format(d.open)}  H ${priceFormat.format(d.high)}  L ${priceFormat.format(d.low)}  C ${priceFormat.format(d.close)}  ${sign}${ch.toFixed(2)}%  V ${fmtVol(c.volume)}`;
  ohlc.style.color = ch >= 0 ? '#26c89c' : '#ef6677';
}
// FAZ 6: compact phone readout fed by the same crosshair subscription as #ohlc.
// It never captures pointer events, so pan/pinch/drawing hit-testing stay intact.
let mobileDateTimer = null;
function showMobileDate(c) {
  const node = $('mobile-date-label');
  if (!node || !isMobile || !c?.time) return;
  clearTimeout(mobileDateTimer);
  node.textContent = chartTimeFormats.dateTime(c.time);
  node.hidden = false;
}
function hideMobileDate(delay = 0) {
  const node = $('mobile-date-label');
  if (!node) return;
  clearTimeout(mobileDateTimer);
  if (delay) mobileDateTimer = setTimeout(() => { node.hidden = true; }, delay);
  else node.hidden = true;
}
function showMobileCandle(c) {
  const node = $('mobile-candle-readout');
  if (!node || !isMobile) return;
  const bar = c || history.at(-1);
  if (!bar) { node.hidden = true; hideMobileDate(); return; }
  if (isMarketIndexRef(symbol)) {
    node.innerHTML = `<span>${formatIndexValue(bar.close)} · ${chartTimeFormats.dateTime(bar.time)}</span>`;
    node.style.color = ''; node.hidden = false;
    showMobileDate(bar);
    return;
  }
  let d = bar;
  if (type === 'heikin') {
    const hd = heikinData(history);
    d = hd.find(x => x.time === bar.time) || bar;
  }
  const ch = d.open ? ((d.close - d.open) / d.open) * 100 : 0;
  node.innerHTML = `<span>O ${priceFormat.format(d.open)} H ${priceFormat.format(d.high)} L ${priceFormat.format(d.low)} C ${priceFormat.format(d.close)} </span>`
    + `<span class="readout-change">${ch >= 0 ? '+' : ''}${ch.toFixed(2)}% · V ${fmtVol(bar.volume)} · ${chartTimeFormats.dateTime(bar.time)}</span>`;
  node.style.setProperty('--readout-change', ch >= 0 ? '#26c89c' : '#ef6677');
  node.hidden = false;
  showMobileDate(bar);
}
async function loadOlderHistory() {
  if (replayMode) return;
  if (loadingOlder || disposed || history.length === 0) return;
  const edge = `${symbol}|${interval}|${history[0].time}`;
  if (exhaustedHistoryEdges.has(edge)) return;
  loadingOlder = true;
  const prevConn = $('connection').textContent;
  connection('Geçmiş yükleniyor…', 'waiting');
  const requestGeneration = generation, requestSymbol = symbol, requestInterval = interval;
  const firstTime = history[0].time;
  const controller = new AbortController(); olderController = controller;
  try {
    const older = await fetchHistory(requestSymbol, requestInterval, controller.signal, fetch, firstTime * 1000 - 1);
    if (requestGeneration !== generation || replayMode || disposed) return;
    // Only strictly older bars may shift logical anchors. Overlapping/current
    // bars from an upstream page must not move the visible window.
    const newBars = older.filter(c => c.time < firstTime);
    if (!newBars.length) {
      exhaustedHistoryEdges.add(edge);
      if (exhaustedHistoryEdges.size > 200) exhaustedHistoryEdges.delete(exhaustedHistoryEdges.values().next().value);
      connection(prevConn || 'Canlı', 'live'); return;
    }
    const before = history.length;
    const merged = [...newBars, ...history];
    const deduped = [];
    const seen2 = new Set();
    for (const c of merged) { if (seen2.has(c.time)) continue; seen2.add(c.time); deduped.push(c); }
    deduped.sort((a, b) => a.time - b.time);
    const added = deduped.length - before;
    const range = chart.timeScale().getVisibleLogicalRange();
    history = deduped;
    seriesBars = deduped;
    rememberHistory(symbol, interval, history);
    syncSeriesData(history);
    if (range) withSyncApply(() => chart.timeScale().setVisibleLogicalRange({ from: range.from + added, to: range.to + added }));
    try { indicators.updateAll(history); } catch {}
    studiesUI?.updateValues();
    try { sessionLevels.render(); } catch {}
    try { marketStructure.render(); } catch {}
    try { fvg.render(); } catch {}
    try { mtf.render(); } catch {}
    quote();
    connection(prevConn || 'Canlı', $('connection').dataset.state === 'waiting' ? 'live' : $('connection').dataset.state);
  } catch (e) {
    if (e && e.name !== 'AbortError') { console.error('older history failed', e); connection(prevConn || 'Canlı', 'live'); }
  } finally {
    if (olderController === controller) { loadingOlder = false; olderController = null; }
    // A restored phone viewport may have been waiting for exactly this page.
    if (pendingViewport) queueMicrotask(applyPendingViewport);
  }
}
function applyReplaySlice() {
  if (!replayEngine) return;
  // Rendering follows the committed display timeframe. The replay engine keeps
  // its own execution timeframe so paper trading and the clock never jump.
  const displayTimeframe = replayDisplayInterval || interval;
  const displayStep = candleCloseTime(0, displayTimeframe);
  const windowExhausted = replayDisplayBars?.length &&
    replayDisplayBars.every(bar => candleCloseTime(bar.time, displayTimeframe) <= replayEngine.clock);
  if (windowExhausted && !replayBusy) {
    void changeReplayDisplayTimeframe(displayTimeframe, { keepPlaying: true });
    return;
  }
  const sliced = replayDisplayBars && displayTimeframe !== replayEngine.timeframe
    ? replayDisplayBars.filter(bar => candleCloseTime(bar.time, displayTimeframe) <= replayEngine.clock)
    : replayEngine.snapshot();
  replayIndex = replayEngine.index;
  history = sliced;
  seriesBars = sliced;
  sessionLevels.replayBoundary={clock:replayEngine.clock,step:displayStep};
  syncSeriesData(history);
  try { indicators.updateAll(history); } catch {}
  studiesUI?.updateValues();
  try { sessionLevels.render(); } catch {}
  try { marketStructure.render(); } catch {}
  try { fvg.render(); } catch {}
  try { mtf.setReplayClock(replayEngine.clock); } catch {}
  void publicStudies?.setReplayClock(replayEngine.clock);
  quote();
  const info = $('replay-info');
  paper.update();
  const timeline = $('replay-timeline');
  if (timeline && replayEngine) {
    timeline.min = String(replayEngine.startIndex);
    timeline.max = String(replayEngine.length);
    timeline.value = String(replayIndex);
  }
  if (info) info.textContent = new Date(replayEngine.clock * 1000).toISOString() + ' · Confirmed';
  connection('REPLAY · yalnızca kapanmış mumlar', 'replay');
}
async function changeReplayDisplayTimeframe(next, { keepPlaying = false } = {}) {
  if (!replayMode || !replayEngine) return;
  const engine = replayEngine, previous = replayDisplayInterval || engine.timeframe;
  if (replayBusy) { interval = previous; updateUI(); return; }
  // A data-block refill must not end an active playback session; an explicit
  // timeframe change from the UI still pauses it.
  if (!keepPlaying) pauseReplay();
  const request = new AbortController();
  replayRequest?.abort(); replayRequest = request; replayBusy = true;
  try {
    let data = null;
    if (next !== engine.timeframe) {
      const step = candleCloseTime(0, next), clock = engine.clock, offset = next === '1w' ? 345600 : 0;
      const boundary = Math.floor((clock - offset) / step) * step + offset;
      const latest = Math.floor((Date.now() / 1000 - offset) / step) * step + offset - step;
      data = await replayRange({ symbol: engine.symbol, timeframe: next,
        start: boundary - step * 400, end: Math.min(latest, boundary + step * 100), signal: request.signal });
      if (!data.some(bar => candleCloseTime(bar.time, next) <= clock)) throw new Error('Bu tarihte kapanmış mum verisi yok');
    }
    if (engine !== replayEngine || !replayMode || request.signal.aborted) return;
    replayDisplayBars = data; replayDisplayInterval = next; interval = next;
    publicStudies?.setContext(symbol, interval);
    updateUI(); applyReplaySlice();
    withSyncApply(() => chart.timeScale().setVisibleLogicalRange({
      from: Math.max(0, history.length - 100), to: history.length + 8
    }));
  } catch (error) {
    if (engine !== replayEngine || !replayMode) return;
    interval = previous; updateUI();
    connection('Replay zaman dilimi değişmedi: ' + error.message, 'error');
  } finally { if (replayRequest === request) replayBusy = false; }
}
// Start directly from the last 200 confirmed candles so Replay is one click away.
function startQuickReplay({ tester = false } = {}) {
  if (replayMode || replayBusy) return;
  if (!drawings.ready || history.length < 2) { connection('Replay için mum geçmişi yükleniyor', 'error'); return; }
  const index = Math.max(0, history.length - 201);
  const target = history[index]?.time;
  if (!Number.isFinite(target)) { connection('Replay başlangıç mumu bulunamadı', 'error'); return; }
  void enterReplay({ target, tester });
}
async function enterReplay({target,session=null,researchPacket=null,tester=false}={}) {
  if (replayMode) return;
  if (isMarketIndexRef(session?.symbol || symbol)) {
    connection('Piyasa endeksleri örneklenmiş değerlerdir; Replay ve backtest için işlem mumları gerekir.', 'error');
    return;
  }
  if(replayBusy || !drawings.ready)return;
  if(session) {
    if(!isMarketSymbol(session.symbol) || !Object.values(TIMEFRAMES).includes(session.timeframe)){
      connection('Geçersiz kayıtlı replay','error');return;
    }
    symbol=session.symbol;interval=session.timeframe; target=session.startTime;
  }
  if(!Number.isFinite(target)){connection('Geçersiz replay tarihi','error');return;}
  const capturedOwner=currentUserKey();
  replayBusy=true; replayRequest?.abort(); replayRequest=new AbortController();
  const capturedGeneration=++generation; closeTransport();
  const seconds=candleCloseTime(0,interval);
  const offset=interval==='1w'?345600:0;
  const aligned=Math.floor((target-offset)/seconds)*seconds+offset;
  const warmup=Math.min(5000,Math.max(300,...indicators.items.flatMap(i=>Object.entries(i.params).filter(([k,v])=>typeof v==='number'&&/period|slow|fast|length/i.test(k)).map(([,v])=>v*3))));
  let data;
  try {
    const start=session?.dataStart ?? aligned-warmup*seconds;
    if(!Number.isFinite(start))throw new Error('Bu eski kayıt başlangıç verisi içermiyor');
    const end=session ? Math.max(session.currentTime,session.startTime) : aligned;
    connection('Replay geçmişi ve warm-up yükleniyor…');
    if(researchPacket?.coverage==='complete'){
      const packet=validatePacket(researchPacket);
      if(packet.replay.id!==session?.id)throw new Error('Research/replay ID mismatch');
      data=packetBars(packet).filter(b=>b.time>=start);
    } else {
      const cached = !session && displayedMarket?.symbol === symbol && displayedMarket.interval === interval
        ? history.filter(bar => bar.time >= start && candleCloseTime(bar.time, interval) <= Date.now() / 1000)
        : [];
      if (cached.length > 1 && cached.some(bar => bar.time === aligned) &&
          cached.every((bar, index) => !index || candleCloseTime(cached[index - 1].time, interval) === bar.time)) {
        data = cached;
      } else {
        data = await replayRange({symbol,timeframe:interval,start,end,signal:replayRequest.signal});
      }
    }
    if(capturedGeneration!==generation)return;
    if(currentUserKey()!==capturedOwner)throw new Error('Replay yüklenirken hesap değişti');
    await drawings.openMarket(symbol,true);
    if(capturedGeneration!==generation)return;
    if(currentUserKey()!==capturedOwner)throw new Error('Replay yüklenirken hesap değişti');
    if(session?.indicators) {
      if(!Array.isArray(session.indicators)||session.indicators.length>30)throw new Error('Geçersiz replay indikatör ayarları');
      indicators.fromJSON(session.indicators);
    }
    const engine=new ReplayEngine({symbol,timeframe:interval});
    if(session)engine.restore(data,session);else engine.load(data,aligned);
    replayEngine=engine;
    if(session?.drawings) new DrawingHistory(session.drawings); // validate before swapping live layer
  } catch(error) {
    if(capturedGeneration===generation){connection('Replay başlatılamadı: '+error.message,'error');connect(generation,false);}
    return;
  } finally {replayBusy=false;}
  replayFull = data;
  replayStartIndex=replayEngine.index;
  ++generation; closeTransport();
  liveDrawingState={context:drawings.context,history:drawings.history,histories:drawings.histories};
  drawings.histories=new Map();
  replaySessionId=session?.id||'replay-'+crypto.randomUUID();
  try{
    paper.start({sessionId:replaySessionId,symbol,exchange:'Binance',marketType:'spot',timeframe:interval},session?.paper);
    if(researchPacket){
      const parentStep=candleCloseTime(0,interval);
      const parentTimes=new Set(data.map(b=>b.time)),origin=data[0].time;
      for(const tf of Object.keys(researchPacket.priceData).filter(tf=>tf!==interval)){
        const subStep=candleCloseTime(0,tf),sub=packetBars(researchPacket,tf);
        if(subStep>=parentStep)continue;
        const groups=new Map();
        for(const b of sub){
          const start=origin+Math.floor((b.time-origin)/parentStep)*parentStep;
          if(parentTimes.has(start)){if(!groups.has(start))groups.set(start,[]);groups.get(start).push(b);}
        }
        for(const [time,window] of groups){
          if(window.length===parentStep/subStep){
            if(paper.lab.excursions.cache.size>=64)paper.lab.excursions.cache.delete(paper.lab.excursions.cache.keys().next().value);
            paper.lab.excursions.cache.set(symbol+':'+tf+':'+time,window);
          }
        }
      }
    }
  }catch(error){
    Object.assign(drawings,liveDrawingState);liveDrawingState=null;
    replayEngine=null;replayFull=[];paper.stop();
    connection('Paper oturumu açılamadı: '+error.message,'error');connect(generation,false);return;
  }
  drawings.context={owner:replaySessionId,symbol,remote:false,revision:0,doc:session?.drawings||emptyDocument()};
  drawings.history=new DrawingHistory(session?.drawings||emptyDocument()); drawings.selected=null;
  $('replay-speed').value=String([.5,1,2,5,10].includes(session?.speed)?session.speed:1);
  replayMtfEnabled=!!mtf.enabled;
  mtf.loadController?.abort(); mtf.htfData.clear(); mtf.clear();
  if(session?.mtfConfig)mtf.config={...mtf.defaultConfig(),...session.mtfConfig};
  if(session && typeof session.mtfEnabled==='boolean')mtf.enabled=session.mtfEnabled;
  replayDisplayBars = null; replayDisplayInterval = interval;
  replayMode = true;
  updateUI();
  document.body.classList.add('replay-mode');
  const bar = $('replay-bar');
  if (bar) bar.hidden = false;
  try { $('live').disabled = true; } catch {}
  applyReplaySlice();
  withSyncApply(() => chart.timeScale().setVisibleLogicalRange({from:Math.max(0,replayIndex-100),to:replayIndex+8}));
  drawings.refresh();
  if (tester) {
    paper.filter = 'tester'; paper.root.hidden = false; paper.update();
  }
  if(aligned!==target)connection('REPLAY · en yakın mum açılışı '+new Date(aligned*1000).toISOString(),'replay');
}
function exitReplay() {
  if (!replayMode) return;
  if(!paper.canLeave())return;
  replayRequest?.abort(); replayBusy=false;
  pauseReplay(); replayPicking = false;
  replayMode = false;
  replayDisplayBars = null; replayDisplayInterval = null;
  pendingHistoricalView = null; displayedMarket = null;
  void publicStudies?.setReplayClock(null);
  paper.stop();
  sessionLevels.replayBoundary=null;
  document.body.classList.remove('replay-mode');
  document.body.classList.remove('replay-more-open');
  $('replay-more')?.setAttribute('aria-expanded', 'false');
  const bar = $('replay-bar');
  if (bar) bar.hidden = true;
  try { $('live').disabled = false; } catch {}
  history = replayFull;
  seriesBars = replayFull;
  syncSeriesData(history);
  try { indicators.updateAll(history); } catch {}
  try { sessionLevels.render(); } catch {}
  try { marketStructure.render(); } catch {}
  try { fvg.render(); } catch {}
  try { mtf.render(); } catch {}
  quote();
  replayFull = [];
  if (liveDrawingState) {
    Object.assign(drawings,liveDrawingState); liveDrawingState=null;
    drawings.selected=null; drawings.refresh();
  }
  mtf.setReplayClock(null); mtf.setEnabled(replayMtfEnabled);
  replayEngine=null;
  loadMarket();
}
async function stepReplay(delta, { fromPlayback = false } = {}) {
  if (!replayMode || !replayEngine) return;
  // Playback drives this same function. A manual step stops playback; a tick
  // keeps playback armed so an exhausted data block does not end the session.
  if (!fromPlayback || !replayPlaying) pauseReplay();
  if (replayBusy) return;
  if (delta > 0 && replayEngine.exhausted) {
    replayBusy = true;
    const engine = replayEngine, request = new AbortController(); replayRequest = request;
    try {
      connection('Replay veri bloğu yükleniyor','replay');
      const next = candleCloseTime(engine.lastTime, engine.timeframe);
      const bars = await fetchHistory(symbol, engine.timeframe, request.signal, fetch, Date.now() - 1, next * 1000);
      if (engine !== replayEngine || !replayMode || request.signal.aborted) return;
      engine.now = Date.now() / 1000;
      const count = engine.append(bars);
      if (!count) {
        connection('Son kapanmış muma ulaşıldı · Durdur ile canlıya dönün', 'replay');
        pauseReplay();
        return;
      }
    } catch (error) {
      if (replayMode && error?.name !== 'AbortError') {
        pauseReplay(); connection('Replay duraklatıldı: ' + error.message, 'error');
      }
      return;
    } finally { if (replayRequest === request) replayBusy = false; }
  }
  try { replayEngine.step(delta); applyReplaySlice(); }
  catch (error) { pauseReplay(); connection(error.message, 'error'); }
}
function replayIntervalMs() {
  const speed = Number($('replay-speed').value) || 1;
  return Math.max(50, 1000 / speed);
}
function scheduleReplayTick(delay = replayIntervalMs()) {
  if (replayTimer) clearTimeout(replayTimer);
  replayTimer = setTimeout(() => { void replayTick(); }, delay);
}
async function replayTick() {
  replayTimer = null;
  if (!replayMode || !replayPlaying) return;
  if (replayBusy) { scheduleReplayTick(120); return; }
  await stepReplay(1, { fromPlayback: true });
  if (replayMode && replayPlaying && !replayBusy) scheduleReplayTick();
}
function playReplay() {
  if (!replayMode || replayPlaying || replayBusy) return;
  replayPlaying = true;
  scheduleReplayTick();
}
function pauseReplay() {
  replayPlaying = false;
  if (replayTimer) { clearTimeout(replayTimer); replayTimer = null; }
}
function restartReplay() {
  if (!replayMode || replayBusy) return;
  pauseReplay(); replayEngine.restart();
  applyReplaySlice();
}
const compactIndexNumber = new Intl.NumberFormat('tr-TR', { notation: 'compact', maximumFractionDigits: 2 });
function formatIndexValue(value) {
  return symbol === 'CRYPTOCAP:BTC.D' ? `%${Number(value).toFixed(2).replace('.', ',')}` : `${compactIndexNumber.format(value)} $`;
}
function quote() {
  const c = history.at(-1);
  if (!c) return;
  const index = isMarketIndexRef(symbol);
  $('last-price').textContent = index ? formatIndexValue(c.close) : priceFormat.format(c.close);
  if (isMobile) paintMobileMarket();
  let market = null;
  try { market = parseMarketRef(symbol); } catch {}
  const info = watchlist?.info(symbol) || market;
  const readout = $('quote-only-readout');
  if (readout) {
    readout.hidden = market?.chartable !== false;
    if (!readout.hidden) {
      const price = document.createElement('strong'); price.textContent = `${priceFormat.format(c.close)} ${market?.quote || ''}`;
      const source = document.createElement('span'); source.textContent = market?.label || symbol;
      const note = document.createElement('span'); note.textContent = 'Kaynak fiyatı · bu beslemede gerçek mum geçmişi yok';
      readout.replaceChildren(price, source, note);
    }
  }
  $('quote-symbol').textContent = info?.quote ? info.base + ' / ' + info.quote : symbol;
  $('quote-symbol').title = market?.label || info?.label || symbol;
  const precision = info?.precision ?? (c.close < 1 ? Math.min(10, Math.max(4, -Math.floor(Math.log10(c.close)) + 3)) : 2);
  const precisionKey = symbol + ':' + precision;
  if (pricePrecisionKey !== precisionKey) {
    for (const s of [candles, bars, heikin, line, area]) s.applyOptions({ priceFormat: index
      ? { type: 'custom', formatter: formatIndexValue, minMove: .01 }
      : { type: 'price', precision, minMove: 10 ** -precision } });
    pricePrecisionKey = precisionKey;
  }
  const live = market && !market.chartable ? watchlist?.quotes.get(symbol) : null;
  const change = live && Number.isFinite(live.change) ? live.change : c.open ? (c.close - c.open) / c.open * 100 : 0;
  $('quote-change').textContent = index ? 'CoinMarketCap · endeks değeri'
    : `${change >= 0 ? '+' : ''}${change.toFixed(2)}% · ${live ? 'canlı değer' : 'son mum'}`;
  $('quote-change').style.color = change >= 0 ? '#26c89c' : '#ef6677';
  // Historical candle closes must not overwrite a fresher ticker quote.
  rightPanel?.update();
  updateQuoteTime();
  showCandle(c);
}
function updateQuoteTime() {
  const c = history.at(-1);
  if (c) $('price-time').textContent = `Mum: ${chartTimeFormats.dateTime(c.time)} · ${CHART_TIME_ZONES[chartTimeZone]}`;
}
// Remaining time on the open candle. A stale bar (market closed, old cache,
// replay) must not show a misleading live countdown.
let countdownBar = null;
function paintCandleCountdown() {
  const node = $('candle-countdown');
  if (!node) return;
  if (replayMode || !countdownBar || !Number.isFinite(countdownBar.time)) { node.hidden = true; return; }
  let step;
  try { step = candleCloseTime(0, interval); } catch { node.hidden = true; return; }
  const left = Math.floor(candleCloseTime(countdownBar.time, interval) - Date.now() / 1000);
  if (left <= 0 || left > step) { node.hidden = true; return; }
  const h = Math.floor(left / 3600), m = Math.floor((left % 3600) / 60), s = left % 60;
  node.textContent = 'Kapanışa ' + (h ? h + 's ' : '') + String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
  node.hidden = false;
}
setInterval(paintCandleCountdown, 1000);
function setData(data, resetView) {
  history = data;
  seriesBars = data;
  if (isChartableRef(symbol)) rememberHistory(symbol, interval, history);
  syncSeriesData(history);
  if (resetView) {
    withSyncApply(() => chart.timeScale().setVisibleLogicalRange({ from: Math.max(0, history.length - (isMobile ? 65 : 130)), to: history.length + 18 }));
  }
  // A pane can receive parent state before its first candles arrive. Restore the
  // last accepted remote view after the data is in place so sync survives boot.
  applyPendingViewport();
  reapplyLastSync();
  if (isMobile && !isEmbed && mobilePairReset?.symbol === symbol && mobilePairReset.rangePending && history.length) {
    chart.priceScale('right').applyOptions({ autoScale: true, scaleMargins: { top: .12, bottom: .22 } });
    chart.timeScale().setVisibleLogicalRange({ from: Math.max(0, history.length - 65), to: history.length + 18 });
    mobilePairReset.rangePending = false;
  }
  if (pendingHistoricalView?.symbol === symbol && pendingHistoricalView.interval === interval && history.length) {
    const view = pendingHistoricalView;
    const first = history[0].time, last = history.at(-1).time;
    const from = Math.max(first, view.from), to = Math.min(last, view.to);
    if (to > from) {
      withSyncApply(() => chart.timeScale().setVisibleRange({ from, to }));
      pendingHistoricalView = null;
    }
  }
  displayedMarket = { symbol, interval };
  quote();
  try { indicators.updateAll(history); } catch {}
  studiesUI?.updateValues();
  try { sessionLevels.render(); } catch {}
  try { marketStructure.render(); } catch {}
  try { fvg.render(); } catch {}
  try { publicStudies?.updateBars(); } catch {}
  setChartLoading(false);
  setChartDataState('ready', history.length ? 'Canlı' : 'Veri bekleniyor');
  if (isMobile && !isEmbed) showMobileCandle(history.at(-1));
}
// Readout DOM writes are coalesced to one per animation frame: LW paints
// the crosshair itself instantly, but per-pointermove study-legend and OHLC
// rewrites made hover feel laggy next to the lines.
let crosshairFrame = 0, pendingMainBar = null, pendingMobileBar = null, pendingCursorParam = null;
const flushCrosshairDom = () => {
  crosshairFrame = 0;
  studiesUI?.updateValues(pendingCursorParam);
  showCandle(pendingMainBar);
  showMobileCandle(pendingMobileBar);
};
function barIndexAtTime(bars, time) {
  let lo = 0, hi = (bars?.length || 0) - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1, t = bars[mid]?.time;
    if (t === time) return mid;
    if (t < time) lo = mid + 1; else hi = mid - 1;
  }
  return -lo - 1;
}
function barAtTime(bars, time) {
  const index = barIndexAtTime(bars, time);
  return index >= 0 ? bars[index] : null;
}
function nearestBarAtTime(bars, time) {
  if (!bars?.length || time == null) return null;
  const encoded = barIndexAtTime(bars, time);
  if (encoded >= 0) return bars[encoded];
  const insertion = -encoded - 1;
  const before = bars[insertion - 1], after = bars[insertion];
  if (!before) return after || null;
  if (!after) return before;
  return Math.abs(before.time - time) <= Math.abs(after.time - time) ? before : after;
}
chart.subscribeCrosshairMove(param => {
  // Hidden (dot/arrow) modes get no usable bar from LW; the pointermove
  // handler below supplies the same readout from the pointer position.
  if (cursorMode !== 'cross') return;
  const bar = param.seriesData.get(activePriceSeries());
  if (!bar || !param.time) {
    pendingMainBar = history.at(-1);
    pendingMobileBar = null;
    pendingCursorParam = null;
    if (!crosshairFrame) crosshairFrame = requestAnimationFrame(flushCrosshairDom);
    queueSync('crosshair', { visible: false });
    notifyMainSync('crosshair', { visible: false });
    return;
  }
  const crosshairCandle = barAtTime(history, param.time);
  pendingMainBar = crosshairCandle;
  pendingMobileBar = crosshairCandle;
  pendingCursorParam = param;
  if (!crosshairFrame) crosshairFrame = requestAnimationFrame(flushCrosshairDom);
  const time = Number(param.time);
  if (!Number.isFinite(time)) return;
  const payload = {
    visible: true, time,
    logical: Number.isFinite(param.logical) ? quantize(param.logical) : null,
    point: param.point ? { x: Math.round(param.point.x), y: Math.round(param.point.y) } : null
  };
  queueSync('crosshair', payload, 24);
  notifyMainSync('crosshair', payload);
});
host.addEventListener('pointermove', event => {
  if (cursorMode === 'cross' || event.pointerType === 'touch') return;
  const rect = host.getBoundingClientRect();
  const x = event.clientX - rect.left, y = event.clientY - rect.top;
  const ts = chart.timeScale();
  let time = null, logical = null;
  try { time = ts.coordinateToTime(x); } catch {}
  try { logical = ts.coordinateToLogical(x); } catch {}
  if (time == null && logical == null) return;
  const bars = seriesBars?.length ? seriesBars : history;
  let candle = time != null ? barAtTime(bars, time) : null;
  if (!candle && Number.isFinite(logical)) candle = bars[Math.round(logical)] || null;
  if (!candle) candle = nearestBarAtTime(bars, time);
  pendingMainBar = candle || history.at(-1);
  pendingMobileBar = candle;
  pendingCursorParam = candle ? {
    time: candle.time,
    logical: Number.isFinite(logical) ? logical : null,
    point: { x: Math.round(x), y: Math.round(y) }
  } : null;
  if (!crosshairFrame) crosshairFrame = requestAnimationFrame(flushCrosshairDom);
  if (!candle) return;
  const payload = {
    visible: true, time: candle.time,
    logical: Number.isFinite(logical) ? quantize(logical) : null,
    point: { x: Math.round(x), y: Math.round(y) }
  };
  queueSync('crosshair', payload, 24);
  notifyMainSync('crosshair', payload);
});
host.addEventListener('pointerleave', () => {
  if (cursorMode === 'cross') return;
  pendingMainBar = history.at(-1);
  pendingMobileBar = null;
  pendingCursorParam = null;
  if (!crosshairFrame) crosshairFrame = requestAnimationFrame(flushCrosshairDom);
  queueSync('crosshair', { visible: false });
  notifyMainSync('crosshair', { visible: false });
});
host.addEventListener('keydown', event => {
  const range = chart.timeScale().getVisibleLogicalRange();
  if (!range) return;
  const span = range.to - range.from, middle = (range.from + range.to) / 2;
  const keys = { '+': .5, '=': .5, '-': 2, ArrowLeft: -0.1, ArrowRight: 0.1 };
  const factor = keys[event.key];
  if (factor == null) return;
  event.preventDefault();
  if (event.key.startsWith('Arrow')) {
    const shift = factor * span;
    chart.timeScale().setVisibleLogicalRange({ from: range.from + shift, to: range.to + shift });
  } else {
    const half = span * factor / 2;
    chart.timeScale().setVisibleLogicalRange({ from: middle - half, to: middle + half });
  }
});
function zoomChartBy(factor) {
  const range = chart.timeScale().getVisibleLogicalRange();
  if (!range) return;
  const span = range.to - range.from, middle = (range.from + range.to) / 2;
  const half = Math.max(2, span * factor / 2);
  chart.timeScale().setVisibleLogicalRange({ from: middle - half, to: middle + half });
  saveViewport(true);
  connection(factor < 1 ? 'Yakınlaştırıldı' : 'Uzaklaştırıldı', 'ok');
}
function closeTransport() {
  olderController?.abort(); olderController = null; loadingOlder = false;
  clearTimeout(retryTimer); clearInterval(pollTimer); clearInterval(watchdog);
  pollTimer = null;
  aborter?.abort();
  if (socket) { socket.onclose = socket.onmessage = socket.onopen = socket.onerror = null; socket.close(); socket = null; }
}
function updateUI() {
  const readout = $('quote-only-readout'); if (readout) readout.hidden = true;
  $('symbol').value = symbol;
  const label = Object.keys(TIMEFRAMES).find(key => TIMEFRAMES[key] === interval);
  let market = null;
  try { market = parseMarketRef(symbol); } catch {}
  const name = market && market.venue === 'BINANCE' && market.marketType === 'spot' && market.key === symbol ? symbol : market?.label || symbol;
  $('market-title').textContent = `${name} · ${label}`;
  $('market-title').title = market?.label || symbol;
  const badge = $('market-legend-badge');
  if (badge.dataset.ref !== symbol) {
    badge.innerHTML = marketBadge(symbol, market);
    badge.dataset.ref = symbol;
  }
  const venue = document.querySelector('#chart-panel-single .venue-tag');
  if (venue) {
    const dot = venue.querySelector('.live-dot');
    venue.replaceChildren(document.createTextNode((market?.venue || 'BINANCE') + ' '));
    if (dot) venue.append(dot);
    venue.title = market?.feed === 'yahoo' ? `Yahoo · ${market.feedSymbol}` :
      market?.feed === 'tv' ? `${market.key} · yalnızca kaynak fiyatı; mum geçmişi yok` : market?.label || symbol;
  }
  const dataInfo = $('data-info');
  if (dataInfo) dataInfo.textContent = `Kaynak: ${market?.feed === 'cmc-index' ? 'CoinMarketCap' : market?.venue || 'BINANCE'} · ${market?.marketType === 'perp' ? 'Vadeli' : market?.marketType === 'index' ? 'Endeks' : 'Spot'} · Zaman: ${CHART_TIME_ZONES[chartTimeZone]}`;
  paintActiveMarket(multiChart?.active);
  syncMobileShell();
  syncAlarmLines();
  try {
    const url = new URL(location.href);
    url.searchParams.set('symbol', symbol);
    url.searchParams.set('interval', interval);
    window.history.replaceState(null, '', url);
  } catch {}
}
async function loadMarket() {
  if (replayMode && replayEngine?.symbol === symbol) {
    void changeReplayDisplayTimeframe(interval);
    return;
  }
  rememberStudies();
  if (!isMobile && !isEmbed && !replayMode && displayedMarket?.symbol === symbol && displayedMarket.interval !== interval && history.length) {
    const range = chart.timeScale().getVisibleRange();
    const oldStep = candleCloseTime(0, displayedMarket.interval);
    if (range && Number(range.to) < history.at(-1).time - oldStep * 3) {
      pendingHistoricalView = { symbol, interval, from: Number(range.from), to: Number(range.to) };
    }
  } else if (pendingHistoricalView?.symbol !== symbol) pendingHistoricalView = null;
  clearTimeout(viewportSaveTimer); viewportSaveTimer = null; lastChartNavAt = 0; viewportNavKey = null;
  if (paneEmbed) {
    pendingViewport = readViewport();
    pendingViewportContext = pendingViewport ? `${symbol}|${interval}` : null;
  }
  if(replayMode&&!paper.canLeave()){
    symbol=paper.context.symbol;interval=paper.context.timeframe;updateUI();return;
  }
  if (replayMode) {
    pauseReplay(); replayMode=false; replayEngine=null;
    replayDisplayBars = null; replayDisplayInterval = null;
    void publicStudies?.setReplayClock(null);
    paper.stop();
    sessionLevels.replayBoundary=null;
    mtf.replayClock=null; mtf.loadController?.abort(); mtf.htfData.clear(); mtf.clear();
    $('replay-bar').hidden=true;
    document.body.classList.remove('replay-mode'); $('live').disabled=false;
    if(liveDrawingState){Object.assign(drawings,liveDrawingState);liveDrawingState=null;}
  }
  // Keep the chart's study configuration even when the next symbol has older settings.
  const carryStudies = !isEmbed && studyContext?.loaded && studyContext.owner === currentUserKey() && studiesUI
    ? currentStudyBundle()
    : null;
  // Removing outgoing series fires indicator onChange/saveLayout callbacks.
  // During a market transition those empty series are not a user edit and must
  // never replace the saved study bundle before the incoming data is ready.
  if (studyContext) studyContext.loaded = false;
  const id = ++generation;
  // `symbol`/`interval` already describe the incoming market here. Outgoing
  // bars were cached when received; caching them now corrupts the new key.
  closeTransport(); attempts = 0;
  let cached = cachedHistory(symbol, interval);
  if (pendingHistoricalView && cached && (cached[0].time > pendingHistoricalView.from || cached.at(-1).time < pendingHistoricalView.to)) cached = null;
  history = []; seriesBars = [];
  if (!cached) {
    // Keep the previous chart painted until the first new candle arrives.
    $('last-price').textContent = '?'; $('price-time').textContent = '?';
    const ohlc = $('ohlc'); ohlc.textContent = ''; ohlc.style.color = '';
    setChartLoading(true, `${symbol} y?kleniyor`, `${interval} ? ba?lan?yor?`);
    setChartDataState('waiting', 'YÜKLENİYOR');
  } else {
    setChartLoading(false);
  }
  updateUI();
  applyChartType(type);
  drawings.series = isMarketIndexRef(symbol) ? line : candles;
  try { if (!multiChart?.active) multiChart?.notifySymbol(symbol, interval); } catch {}
  if (syncGate && syncReady && !syncApplyDepth) syncGate.send('interval', { interval });
  try { publicStudies?.setContext(symbol, interval); } catch {}
  drawings.openMarket(symbol, false, !!carryStudies);
  try { mtf.setSymbol(symbol); } catch {}
  try { indicators.clear(); } catch {}
  try {
    const bundle = sharedChartSnapshot && !sharedStudiesApplied
      ? { indicators: sharedChartSnapshot.indicators, overlays: sharedChartSnapshot.studies }
      : loadStudiesFor(currentUserKey(), symbol, undefined, carryStudies);
    applyStudiesBundle(bundle, currentUserKey(), symbol);
    if (sharedChartSnapshot) sharedStudiesApplied = true;
  } catch {}
  showMessage('');
  if (cached) {
    setData(cached.map(c => ({ ...c })), true);
    connection('Kayıtlı görünüm açıldı · yenileniyor', 'waiting');
  } else {
    connection('Bağlanıyor…', 'waiting');
  }
  connect(id, !cached);
}
function connectPolling(id, resetView, ref) {
  const controller = new AbortController(); aborter = controller;
  const quoteOnly = !ref.chartable;
  const index = ref.feed === 'cmc-index';
  let ready = false, ended = false;
  lastReceipt = Date.now();
  const requestSignal = () => AbortSignal.any([controller.signal, AbortSignal.timeout(20000)]);
  connection(quoteOnly ? 'Canlı değer · mum geçmişi yok' : `${ref.venue} bağlantısı kuruluyor`, 'waiting');
  showMessage('');
  async function tick() {
    if (ended || id !== generation || disposed || replayMode || controller.signal.aborted) return;
    try {
      const data = await fetchHistory(symbol, interval, requestSignal(), fetch,
        pendingHistoricalView ? (pendingHistoricalView.to + candleCloseTime(0, interval) * 20) * 1000 : null);
      if (ended || id !== generation || disposed || replayMode || controller.signal.aborted) return;
      if (!data.length) throw new Error('Piyasa verisi boş');
      let quoteData = null;
      if (quoteOnly) {
        const quotes = await fetchMarketQuotes([symbol], requestSignal());
        quoteData = quotes[symbol];
        if (quoteData && watchlist) watchlist.quotes.set(symbol, quoteData);
      }
      if (!ready) {
        setData(data, resetView);
        ready = true;
      } else {
        history = mergeCandles(history, data, Infinity);
        seriesBars = history;
        if (isChartableRef(symbol)) rememberHistory(symbol, interval, history);
        syncSeriesData(history);
        quote();
        try { indicators.updateAll(seriesBars); } catch {}
        studiesUI?.updateValues();
        try { sessionLevels.render(); } catch {}
        try { marketStructure.render(); } catch {}
        try { fvg.render(); } catch {}
      }
      attempts = 0;
      lastReceipt = Date.now();
      showMessage(quoteOnly ? 'Mum geçmişi yok · yalnızca canlı değer gösterilir.' : '');
      connection(index ? `CoinMarketCap · ${['1m', '3m'].includes(interval) ? '5 dk aralıklı ' : ''}tarihsel endeks değerleri`
        : `${quoteOnly ? 'Kaynak fiyatı' : 'Canlı'} · ${new Date(lastReceipt).toLocaleTimeString('tr-TR')} · ${quoteOnly ? 'mum geçmişi yok' : ref.venue}`, quoteOnly ? 'quote' : 'live');
      if (quoteData && Number.isFinite(quoteData.price)) {
        $('last-price').textContent = priceFormat.format(quoteData.price);
        const change = Number(quoteData.change) || 0;
        $('quote-change').textContent = `${change >= 0 ? '+' : ''}${change.toFixed(2)}% · kaynak fiyatı`;
        $('quote-change').style.color = change >= 0 ? '#26c89c' : '#ef6677';
      }
      try { checkAlarms(quoteOnly ? quoteData?.price : history.at(-1)?.close); } catch {}
    } catch (error) {
      if (ended || id !== generation || disposed || controller.signal.aborted) return;
      attempts++;
      connection(`${error.message || 'Veri alınamadı'} · yeniden denenecek`, 'error');
      if (quoteOnly && !history.length) showMessage('Canlı değer alınamadı · yeniden deneniyor');
    }
  }
  tick();
  pollTimer = setInterval(tick, index ? 60000 : quoteOnly ? 15000 : 30000);
}
function connect(id, resetView = false) {
  if (id !== generation || disposed) return;
  let ref;
  try { ref = parseMarketRef(symbol); }
  catch (error) { connection(error.message || 'Geçersiz sembol', 'error'); return; }
  if (ref.feed !== 'binance') return connectPolling(id, resetView, ref);
  const controller = new AbortController(); aborter = controller;
  const timeout = setTimeout(() => controller.abort(), 18000);
  let buffered = [], ready = false, ended = false, opened = false, streamFailure = '';
  const url = streamURL(STREAM_ORIGINS[attempts % STREAM_ORIGINS.length], ref.feedSymbol, interval);
  const ws = new WebSocket(url); socket = ws;
  lastReceipt = Date.now();
  function reconnect(reason) {
    if (ended || id !== generation || disposed) return;
    ended = true;
    clearTimeout(timeout); clearInterval(watchdog); controller.abort();
    ws.onclose = ws.onmessage = ws.onerror = ws.onopen = null; ws.close();
    attempts++;
    connection(`${reason} · yeniden bağlanılıyor`, 'error');
    retryTimer = setTimeout(() => connect(id, !history.length), Math.min(30000, 1000 * 2 ** Math.min(attempts, 5)));
  }
  ws.onopen = () => {
    if (id !== generation || ended) return;
    opened = true;
    lastReceipt = Date.now();
    connection(ready ? 'Canlı · geçmiş eşitlendi' : 'WebSocket açık · mum geçmişi eşitleniyor', ready ? 'live' : 'waiting');
  };
  const loadInitialHistory = async () => {
    // Start REST immediately while WS connects. Incoming WS ticks are still
    // buffered and merged, so removing the handshake dependency loses no data.
    // A failed or empty first response retries quickly in place: a blank
    // chart on first open must not wait out the reconnect backoff ladder.
    const initialFetch = (input, init) => fetch(input, { ...init,
      signal: AbortSignal.any([init.signal, AbortSignal.timeout(5000)]) });
    for (let attempt = 0; attempt < 3; attempt++) {
      if (id !== generation || ended || controller.signal.aborted) break;
      try {
        const data = await fetchHistory(symbol, interval, controller.signal, initialFetch,
          pendingHistoricalView ? (pendingHistoricalView.to + candleCloseTime(0, interval) * 20) * 1000 : null, null, { raceOrigins: true });
        if (id !== generation || ended) return;
        if (!data.length && !history.length && !buffered.length) throw new Error('Piyasa verisi boş');
        clearTimeout(timeout);
        setData(mergeCandles(history, [...data, ...buffered], Infinity), resetView);
        buffered = []; ready = true;
        showMessage('');
        if (streamFailure) reconnect(streamFailure);
        else connection(opened ? 'Canl?' : 'Ba?lan?yor?', opened ? 'live' : 'waiting');
        return;
      } catch (error) {
        if (id !== generation || ended) return;
        if (attempt < 2) await new Promise(resolve => setTimeout(resolve, 600));
      }
    }
    if (id === generation && !ended) reconnect('Geçmiş veri alınamadı');
  };
  ws.onmessage = event => {
    if (replayMode) return;
    if (id !== generation || ended) return;
    try {
      const c = parseKline(event.data, ref.feedSymbol, interval);
      if (!c) return;
      lastReceipt = Date.now();
      if (!ready) { buffered.push(c); if (buffered.length > 2000) buffered.shift(); return; }
      if (c.time < history.at(-1).time) return;
      history = mergeCandles(history, [c], Infinity);
      seriesBars = history;
      rememberHistory(symbol, interval, history);
      syncSeriesUpdate(c, history);
      quote(); attempts = 0;
      watchlist?.updateQuote(symbol, c.close, Date.now());
      try { checkAlarms(c.close); } catch {}
      try { indicators.updateAll(seriesBars); } catch {}
      studiesUI?.updateValues();
      try { sessionLevels.render(); } catch {}
      try { marketStructure.render(); } catch {}
      try { fvg.render(); } catch {}
      connection(`Canlı · ${new Date(lastReceipt).toLocaleTimeString('tr-TR')} · WebSocket`, 'live');
    } catch { reconnect('Veri doğrulanamadı'); }
  };
  ws.onclose = () => { if (!ready) streamFailure = 'WebSocket kesildi'; else reconnect('WebSocket kesildi'); };
  ws.onerror = () => { if (!ready) streamFailure = 'WebSocket erişilemiyor'; else reconnect('WebSocket erişilemiyor'); };
  void loadInitialHistory();
  watchdog = setInterval(() => { if (Date.now() - lastReceipt > 60000) reconnect('Canlı veri gecikti'); }, 10000);
}
(() => {
  try {
    const p = new URLSearchParams(location.search);
    const s = String(p.get('symbol') || '').toUpperCase();
    const tf = String(p.get('interval') || p.get('tf') || '').toLowerCase();
    if (isMarketSymbol(s)) symbol = parseMarketRef(s).key;
    if (Object.values(TIMEFRAMES).includes(tf)) interval = tf;
  } catch {}
})();
const TF_FAV_KEY = 'alfa-tf-fav:v1';
const DEFAULT_TF_FAVS = ['1m','5m','15m','30m','1h','4h','1d','1w'];
function loadTfFavs() {
  try { const v = JSON.parse(localStorage.getItem(TF_FAV_KEY) || 'null'); if (Array.isArray(v) && v.length) return v.filter(x => Object.values(TIMEFRAMES).includes(x)); } catch {}
  return [...DEFAULT_TF_FAVS];
}
function saveTfFavs(favs) { try { localStorage.setItem(TF_FAV_KEY, JSON.stringify(favs)); } catch {} }
let tfFavs = loadTfFavs();
function tfLabel(value) { return Object.keys(TIMEFRAMES).find(k => TIMEFRAMES[k] === value) || value.toUpperCase(); }
function watchSelection(ref) {
  const symbols = watchlist?.symbols;
  if (!symbols || symbols.includes(ref)) return ref;
  // Bare pairs are Binance spot only. Never match a perpetual or another venue.
  const alias = ref.startsWith('BINANCE:') ? ref.slice(8) : `BINANCE:${ref}`;
  return /^[A-Z0-9]+$/.test(ref.startsWith('BINANCE:') ? alias : ref) && symbols.includes(alias) ? alias : ref;
}
function paintActiveMarket(pane) {
  const ref = pane?.symbol || symbol, tf = pane?.interval || interval;
  const badge = $('market-picker-badge');
  if (badge.dataset.ref !== ref) {
    let market;
    try { market = parseMarketRef(ref); } catch {}
    $('market-picker-text').textContent = ref.slice(ref.indexOf(':') + 1);
    $('market-picker').title = `${market?.label || ref} · Sembol ara`;
    badge.innerHTML = marketBadge(ref, market);
    badge.dataset.ref = ref;
  }
  document.querySelectorAll('#timeframes [data-interval]').forEach(b => {
    b.setAttribute('aria-pressed', String(b.dataset.interval === tf));
    b.hidden = b.dataset.interval !== tf && !tfFavs.includes(b.dataset.interval);
  });
  const selectedRef = watchSelection(ref);
  document.querySelectorAll('.watch-row').forEach(b => {
    const selected = b.dataset.symbol === selectedRef;
    b.classList.toggle('watch-row-active', selected);
    b.setAttribute('aria-pressed', String(selected));
  });
}
function chooseInterval(value) {
  const pane = multiChart?.active;
  if (pane) return multiChart.setPaneInterval(pane.id, value);
  if (interval !== value) { interval = value; loadMarket(); }
}
function renderTimeframes() {
  const wrap = $('timeframes'); wrap.innerHTML = '';
  const all = Object.values(TIMEFRAMES);
  const show = all;
  for (const v of show) {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = tfLabel(v);
    b.dataset.interval = v; b.setAttribute('aria-pressed', String(v === (multiChart?.active?.interval || interval)));
    b.hidden = !tfFavs.includes(v) && b.getAttribute('aria-pressed') !== 'true';
    b.addEventListener('click', () => chooseInterval(v));
    b.addEventListener('contextmenu', e => { e.preventDefault(); toggleTfFav(v); });
    b.title = 'Sağ tık: favorilerden çıkar/ekle';
    wrap.append(b);
  }
   const more = document.createElement('button'); more.type = 'button'; more.innerHTML = icon('down'); more.title = 'Zaman dilimleri ve favoriler'; more.setAttribute('aria-label', 'Zaman dilimleri ve favoriler');
  more.addEventListener('click', openTfPicker);
  wrap.append(more);
}
function toggleTfFav(value) {
  if (tfFavs.includes(value)) { if (tfFavs.length > 1) tfFavs = tfFavs.filter(v => v !== value); }
  else tfFavs.push(value);
  tfFavs = Object.values(TIMEFRAMES).filter(v => tfFavs.includes(v));
  saveTfFavs(tfFavs); renderTimeframes(); syncMobileShell();
}
function openTfPicker() {
  const all = Object.entries(TIMEFRAMES);
  const rows = all.map(([label, value]) => {
    const on = tfFavs.includes(value);
    return `<div class="tf-choice"><button type="button" data-pick-tf="${value}" aria-pressed="${value === (multiChart?.active?.interval || interval)}">${label}</button><input type="checkbox" aria-label="${label} favorisi" data-tf="${value}" ${on?'checked':''}></div>`;
  }).join('');
  const m = openModal(`<div class="dialog-header"><h3>Zaman dilimleri</h3><button id="tf-close" aria-label="Kapat">${icon('close')}</button></div><p>Grafiğe uygulamak için süreyi seç. İşaretli süreler üst çubukta kalır.</p><div class="tf-choices">${rows}</div>`);
  m.box.querySelectorAll('[data-pick-tf]').forEach(b => b.onclick = () => {
    chooseInterval(b.dataset.pickTf);
    m.close();
  });
  m.box.querySelectorAll('input[data-tf]').forEach(cb => cb.addEventListener('change', () => {
    const v = cb.dataset.tf;
    if (cb.checked) { if (!tfFavs.includes(v)) tfFavs.push(v); }
    else if (tfFavs.length > 1) tfFavs = tfFavs.filter(x => x !== v);
    cb.checked = tfFavs.includes(v);
    tfFavs = Object.values(TIMEFRAMES).filter(x => tfFavs.includes(x));
    saveTfFavs(tfFavs); renderTimeframes(); syncMobileShell(); updateUI();
  }));
  m.box.querySelector('#tf-close').addEventListener('click', m.close);
}
renderTimeframes();
watchlist = new ChartWatchlist({ getOwner: currentUserKey, getSelected: () => watchSelection(multiChart?.active?.symbol || symbol),
  // Phones return to the chart after a pick; the timeframe is untouched.
  onSelect: next => {
    setActiveSymbol(next);
    if (isMobile) toggleList(false);
  },
  onHover: ref => prefetchMarket(ref, interval),
  getAccessToken: marketAccessToken,
  getLegacyCloud: owner => { try { return cloudSettings?.legacyWatchlist(owner) || null; } catch { return null; } },
  onSplit: ref => {
    if (!multiChart) { setActiveSymbol(ref); return; }
    if (!multiChart.active) multiChart.setOpen(true);
    multiChart.addPane(ref, multiChart.active?.interval || interval);
  },
  getTargets: () => multiChart?.watchTargets,
  onTarget: (id, ref) => {
    if (multiChart?.openWatchTarget(id, ref) && isMobile) toggleList(false);
  },
  onTransfer: ref => {
    if (!multiChart) { setActiveSymbol(ref); return; }
    if (!multiChart.active) multiChart.setOpen(true);
    multiChart.notifySymbol(ref);
  },
  // Watchlist row "Alarm kur" selects the pair first because alarms bind to
  // the active chart symbol.
  onAlarm: ref => { setActiveSymbol(ref); openAlarmManager(); },
  onStatus: connection });
// The legend symbol is the primary pair explorer entry on desktop and phone.
$('market-title')?.addEventListener('click', () => watchlist?.openExplorer());
$('market-picker')?.addEventListener('click', () => {
  $('market-picker')?.setAttribute('aria-expanded', 'true');
  watchlist?.openExplorer();
});
document.addEventListener('close', event => {
  if (event.target?.classList?.contains('pair-explorer-dialog')) $('market-picker')?.setAttribute('aria-expanded', 'false');
}, true);
$('market-title')?.addEventListener('keydown', event => {
  if (event.key !== 'Enter' && event.key !== ' ') return;
  event.preventDefault(); watchlist?.openExplorer();
});
$('chart-type').addEventListener('change', e => { applyChartType(e.target.value); saveLayout(); });
// Icon-only chart-type picker (TradingView-style): the button shows the active
// type glyph; the panel lists every type and picks without a wide text select.
{
  const typeButton = $('chart-type-button'), typePanel = $('chart-type-panel');
  const closeTypePanel = () => {
    if (!typePanel) return;
    typePanel.hidden = true;
    typeButton?.setAttribute('aria-expanded', 'false');
  };
  const placeTypePanel = () => {
    if (!typePanel || !typeButton) return;
    const rect = typeButton.getBoundingClientRect();
    typePanel.style.top = `${rect.bottom + 6}px`;
    typePanel.style.left = `${Math.max(8, Math.min(rect.left, window.innerWidth - 204))}px`;
  };
  typeButton?.addEventListener('click', event => {
    event.stopPropagation();
    const open = typePanel.hidden;
    placeTypePanel();
    typePanel.hidden = !open;
    typeButton.setAttribute('aria-expanded', String(open));
    if (open) typePanel.querySelector('[data-chart-type][aria-checked="true"]')?.focus();
  });
  typePanel?.addEventListener('click', event => {
    const option = event.target.closest?.('[data-chart-type]');
    if (!option) return;
    event.stopPropagation();
    if (multiChart?.active) {
      const payload = { action: 'chartType', value: option.dataset.chartType };
      if (multiChart.state.sync?.chartType) multiChart.sendAll(payload);
      else multiChart.sendActive(payload);
    } else { applyChartType(option.dataset.chartType); saveLayout(); }
    closeTypePanel();
    typeButton?.focus();
  });
  typePanel?.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    event.preventDefault(); event.stopPropagation();
    closeTypePanel(); typeButton?.focus();
  });
  document.addEventListener('pointerdown', event => {
    if (typePanel?.hidden) return;
    if (!event.target.closest?.('#chart-type-menu')) closeTypePanel();
  });
}
// Watchlist panel width: drag its left edge (or use arrow keys on the handle).
{
  const handle = $('watchlist-resize');
  const WIDTH_KEY = 'alfa-watch-width:v1';
  const clampWidth = w => Math.round(Math.max(220, Math.min(560, w)));
  const applyWidth = w => document.documentElement.style.setProperty('--watch-w', `${clampWidth(w)}px`);
  const persistWidth = () => { try { localStorage.setItem(WIDTH_KEY, getComputedStyle(document.documentElement).getPropertyValue('--watch-w').trim()); } catch {} };
  const currentWidth = () => document.querySelector('#watchlist')?.getBoundingClientRect().width || 300;
  try { const saved = parseInt(localStorage.getItem(WIDTH_KEY), 10); if (saved >= 220) applyWidth(saved); } catch {}
  if (handle) {
    let drag = null;
    handle.addEventListener('pointerdown', event => {
      if (event.button !== 0) return;
      drag = { x: event.clientX, w: currentWidth() };
      handle.setPointerCapture(event.pointerId);
      event.preventDefault();
    });
    handle.addEventListener('pointermove', event => { if (drag) applyWidth(drag.w + (drag.x - event.clientX)); });
    const end = () => { if (!drag) return; drag = null; persistWidth(); };
    handle.addEventListener('pointerup', end);
    handle.addEventListener('pointercancel', end);
    handle.addEventListener('keydown', event => {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      event.preventDefault();
      applyWidth(currentWidth() + (event.key === 'ArrowLeft' ? 16 : -16));
      persistWidth();
    });
  }
}
// TradingView-style: after clicking the chart plot, typing letters opens the
// symbol search seeded with what was typed. Typing elsewhere keeps shortcuts.
{
  let chartArmed = false;
  // Primary button only: a right-click (context menu) must never arm search,
  // and digits stay free for the numeric timeframe shortcuts (15, 60, ...).
  $('chart')?.addEventListener('pointerdown', event => { if (event.button === 0) chartArmed = true; }, true);
  document.addEventListener('keydown', event => {
    if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing ||
        event.target?.closest?.('input,textarea,select,[contenteditable=true],dialog') || document.querySelector('dialog[open]')) return;
    if (handleTimeframeShortcut(event, !chartArmed)) return;
    if (!chartArmed || !/^[a-zA-Z]$/.test(event.key)) return;
    event.preventDefault();
    event.stopPropagation();
    chartArmed = false;
    watchlist?.openExplorer(event.key.toUpperCase());
  }, { capture: true });
}
let logScale = false;
let autoScale = true;
let priceScaleMode = 'normal';
let invertScale = false;
const DEFAULT_VIEW_CONFIG = { grid: true, axisLabels: false, clean: false };
let viewConfig = { ...DEFAULT_VIEW_CONFIG };
try {
  const raw = JSON.parse(localStorage.getItem('alfa-chart-view:v1') || 'null');
  for (const k of Object.keys(viewConfig)) if (typeof raw?.[k] === 'boolean') viewConfig[k] = raw[k];
} catch {}
// Candle / grid / background colours are chart-level preferences, not drawings.
const DEFAULT_PALETTE = Object.freeze({
  up: '#26a69a', down: '#ef5350', wickUp: '#26a69a', wickDown: '#ef5350', border: '#ef5350',
  borderVisible: false, background: '#000000', text: '#d1d4dc', gridVert: '#ffffff14', gridHorz: '#ffffff1f'
});
const PALETTE_COLORS = Object.keys(DEFAULT_PALETTE).filter(k => k !== 'borderVisible');
const HEX = /^#[0-9a-f]{6}([0-9a-f]{2})?$/i;
const PALETTE_KEY = 'alfa-chart-palette:v2';
let palette = { ...DEFAULT_PALETTE };
try {
  // v2 is global: unlike the old per-timeframe layout snapshots these colours
  // follow the user, never a symbol/interval, so 4h/1h/15m always match.
  const raw = JSON.parse(localStorage.getItem(PALETTE_KEY) || 'null');
  for (const k of PALETTE_COLORS) if (HEX.test(raw?.[k])) palette[k] = raw[k];
  if (typeof raw?.borderVisible === 'boolean') palette.borderVisible = raw.borderVisible;
  // One-time upgrade of the untouched old blue-black default to true black.
  if (palette.background.toLowerCase() === '#10141c') {
    palette.background = DEFAULT_PALETTE.background;
  }
  localStorage.setItem(PALETTE_KEY, JSON.stringify(palette));
} catch {}
function withAlpha(hex, alpha) {
  const h = String(hex).replace('#', '');
  if (h.length !== 6) return hex;
  return `rgba(${parseInt(h.slice(0, 2), 16)},${parseInt(h.slice(2, 4), 16)},${parseInt(h.slice(4, 6), 16)},${alpha})`;
}
function applyPalette() {
  const seriesOptions = { upColor: palette.up, downColor: palette.down, wickUpColor: palette.wickUp,
    wickDownColor: palette.wickDown, borderVisible: palette.borderVisible,
    borderUpColor: palette.border, borderDownColor: palette.border, wickColor: palette.wickUp };
  candles.applyOptions(seriesOptions); heikin.applyOptions(seriesOptions);
  bars.applyOptions({ upColor: palette.up, downColor: palette.down });
  chart.applyOptions({
    layout: { background: { type: ColorType.Solid, color: palette.background }, textColor: palette.text },
    grid: { vertLines: { color: palette.gridVert, visible: viewConfig.grid }, horzLines: { color: palette.gridHorz, visible: viewConfig.grid } }
  });
  host.style.background = palette.background;
  document.body.style.setProperty('--chart-canvas', palette.background);
  document.getElementById('theme-color-meta')?.setAttribute('content', palette.background);
  const form = $('mobile-palette-form');
  for (const key of PALETTE_COLORS) {
    const input = form?.elements.namedItem(key);
    if (input && input !== document.activeElement) input.value = palette[key];
  }
  if (form?.elements.namedItem('borderVisible')) form.elements.namedItem('borderVisible').checked = palette.borderVisible;
  if (history?.length) volume.setData(volumeData(history));
}
function persistPalette() { try { localStorage.setItem(PALETTE_KEY, JSON.stringify(palette)); } catch {} }
function paletteFields() {
  const labels = { background: 'Arka plan rengi', up: 'Yükselen mum', down: 'Düşen mum', wickUp: 'Yükselen fitil', wickDown: 'Düşen fitil',
    border: 'Mum kenarı', text: 'Eksen metni', gridVert: 'Dikey ızgara', gridHorz: 'Yatay ızgara' };
  return `<div class="setting-grid palette-grid">${Object.entries(labels).map(([key, label]) => {
    // Native color inputs cannot hold an alpha channel; grid colours keep 8-digit hex.
    const alpha = key === 'gridVert' || key === 'gridHorz';
    return `<label>${label}<input type="${alpha ? 'text' : 'color'}" name="${key}" value="${escapeHTML(palette[key])}" ${alpha ? 'maxlength="9" pattern="#[0-9a-fA-F]{6}([0-9a-fA-F]{2})?"' : ''}></label>`;
  }).join('')}</div>
    <label><input type="checkbox" name="borderVisible" ${palette.borderVisible ? 'checked' : ''}> Mum kenarlığını göster</label>`;
}
function applyPaletteForm(data) {
  for (const key of PALETTE_COLORS) if (HEX.test(String(data.get(key) || ''))) palette[key] = String(data.get(key));
  palette.borderVisible = data.has('borderVisible');
  applyPalette(); persistPalette(); saveLayout();
}
function resetPalette() { palette = { ...DEFAULT_PALETTE }; applyPalette(); persistPalette(); saveLayout(); }
window.addEventListener('storage', event => {
  if (event.key !== PALETTE_KEY) return;
  try { applyPaletteSettings(JSON.parse(event.newValue || 'null')); } catch {}
});

if (isMobile) {
  const THEMES = {
    dark: { background: '#000000', text: '#d1d4dc', gridVert: '#ffffff14', gridHorz: '#ffffff1f',
      up: '#26a69a', down: '#ef5350', wickUp: '#26a69a', wickDown: '#ef5350', border: '#ef5350' },
    light: { background: '#f7f9fc', text: '#334155', gridVert: '#dbe3ee88', gridHorz: '#cbd5e199',
      up: '#26a69a', down: '#ef5350', wickUp: '#26a69a', wickDown: '#ef5350', border: '#ef5350' }
  };
  const paletteControls = $('mobile-palette-controls');
  let mobileTheme = localStorage.getItem('alfa-chart-mobile-theme:v1') ||
    (palette.background.toLowerCase() === THEMES.light.background ? 'light' : 'dark');
  if (!THEMES[mobileTheme]) mobileTheme = 'custom';
  document.body.classList.toggle('mobile-light', mobileTheme === 'light');
  document.getElementById('theme-color-meta')?.setAttribute('content', palette.background);
  if (paletteControls && !$('mobile-palette-form')) {
    paletteControls.innerHTML = `<form id="mobile-palette-form">${paletteFields()}</form>`;
  }
  const paletteForm = $('mobile-palette-form');
  const syncThemeButtons = () => {
    document.querySelectorAll('[data-mobile-theme]').forEach(button => {
      button.setAttribute('aria-pressed', String(button.dataset.mobileTheme === mobileTheme));
    });
  };
  const applyTheme = name => {
    const preset = THEMES[name];
    if (!preset) return;
    Object.assign(palette, preset);
    mobileTheme = name;
    localStorage.setItem('alfa-chart-mobile-theme:v1', name);
    document.body.classList.toggle('mobile-light', name === 'light');
    applyPalette(); persistPalette(); saveLayout(); syncThemeButtons();
    document.getElementById('theme-color-meta')?.setAttribute('content', preset.background);
  };
  paletteForm?.addEventListener('input', () => {
    applyPaletteForm(new FormData(paletteForm));
    const background = String(new FormData(paletteForm).get('background') || '').toLowerCase();
    mobileTheme = background === THEMES.dark.background ? 'dark' : background === THEMES.light.background ? 'light' : 'custom';
    localStorage.setItem('alfa-chart-mobile-theme:v1', mobileTheme);
    document.body.classList.toggle('mobile-light', mobileTheme === 'light');
    syncThemeButtons();
  });
  document.querySelectorAll('[data-mobile-theme]').forEach(button => {
    button.addEventListener('click', () => applyTheme(button.dataset.mobileTheme));
  });
  $('mobile-settings-reset')?.addEventListener('click', () => {
    resetPalette();
    mobileTheme = 'dark';
    localStorage.setItem('alfa-chart-mobile-theme:v1', 'dark');
    document.body.classList.remove('mobile-light');
    document.getElementById('theme-color-meta')?.setAttribute('content', THEMES.dark.background);
    syncThemeButtons();
    connection('Renkler varsayılana döndü', 'ok');
  });
  $('mobile-settings-done')?.addEventListener('click', () => {
    document.body.classList.remove('settings-open');
    $('mobile-sheet-backdrop').hidden = true;
    $('mobile-settings-toggle')?.setAttribute('aria-expanded', 'false');
  });
  syncThemeButtons();
}
const PRICE_SCALE_MODES = Object.freeze({
  normal: PriceScaleMode.Normal, log: PriceScaleMode.Logarithmic,
  percent: PriceScaleMode.Percentage, indexed: PriceScaleMode.IndexedTo100
});
function setPriceScaleMode(next = 'normal', persist = true) {
  priceScaleMode = Object.hasOwn(PRICE_SCALE_MODES, next) ? next : 'normal';
  logScale = priceScaleMode === 'log';
  chart.priceScale('right').applyOptions({ mode: PRICE_SCALE_MODES[priceScaleMode] });
  const button = $('log-scale');
  if (button) { button.setAttribute('aria-pressed', String(logScale)); button.textContent = logScale ? 'Log✓' : 'Log'; }
  const select = $('price-scale-mode');
  if (select) select.value = priceScaleMode;
  if (persist) saveLayout();
}
function setLogScale(next, persist = true) { setPriceScaleMode(next ? 'log' : 'normal', persist); }
function setInvertScale(next, persist = true) {
  invertScale = !!next;
  chart.priceScale('right').applyOptions({ invertScale });
  const box = $('price-scale-invert');
  if (box) box.checked = invertScale;
  if (persist) saveLayout();
}
function setAutoScale(next = true, persist = true) {
  autoScale = !!next;
  chart.priceScale('right').applyOptions({ autoScale });
  const button = $('auto-scale');
  if (button) {
    button.setAttribute('aria-pressed', String(autoScale));
    button.textContent = autoScale ? 'Oto✓' : 'Oto';
  }
  if (persist) saveLayout();
}
$('log-scale').addEventListener('click', () => setLogScale(!logScale));
$('auto-scale').addEventListener('click', () => setAutoScale(!autoScale));
$('price-scale-mode')?.addEventListener('change', event => setPriceScaleMode(event.target.value));
$('price-scale-invert')?.addEventListener('change', event => setInvertScale(event.target.checked));
let chartProfile = null;
let refreshChartProfile;
function shareDisplayName() {
  try {
    const clean = value => String(value || '').trim().replace(/^@+/, '').replace(/\s+/g, ' ').slice(0, 24);
    if (chartProfile?.nickname && chartProfile.owner === currentUserKey()) return clean(chartProfile.nickname);
    const shown = clean($('account-name')?.textContent);
    if (shown && shown !== 'Misafir') return shown;
    if (currentUserKey() !== 'guest') {
      const raw = sessionStorage.getItem(AUTH_KEY) || localStorage.getItem(AUTH_KEY);
      const user = raw ? JSON.parse(raw)?.user : null;
      const fromMail = clean(String(user?.email || user?.user_metadata?.email || '').split('@')[0]);
      if (fromMail) return fromMail;
    }
  } catch {}
  return '';
}
function loadSharerAvatar() {
  return new Promise(resolve => {
    try {
      const src = chartProfile?.avatar;
      if (!src || chartProfile.owner !== currentUserKey()) return resolve(null);
      const img = new Image();
      const timer = setTimeout(() => resolve(null), 1500);
      img.onload = () => { clearTimeout(timer); resolve(img); };
      img.onerror = () => { clearTimeout(timer); resolve(null); };
      img.src = src;
    } catch { resolve(null); }
  });
}
async function buildChartScreenshotCanvas() {
  const src = chart.takeScreenshot();
  if (!src) throw new Error('no-screenshot');
  const canvas = document.createElement('canvas');
  canvas.width = src.width;
  canvas.height = src.height;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(src, 0, 0);

  const chartRect = chart.chartElement().getBoundingClientRect();
  const scaleX = src.width / chartRect.width;
  const scaleY = src.height / chartRect.height;
  for (const selector of ['svg.session-boxes-overlay', 'svg.drawing-overlay']) {
    const svg = host.querySelector(selector);
    if (!svg || !svg.childElementCount || getComputedStyle(svg).display === 'none') continue;
    const rect = svg.getBoundingClientRect();
    if (!rect.width || !rect.height) continue;
    const clone = svg.cloneNode(true);
    clone.querySelectorAll('[data-handle],.drawing-marquee').forEach(node => node.remove());
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    const blob = new Blob([new XMLSerializer().serializeToString(clone)], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    try {
      const img = await new Promise((resolve, reject) => {
        const i = new Image();
        i.onload = () => resolve(i);
        i.onerror = reject;
        i.src = url;
      });
      ctx.drawImage(img, (rect.left - chartRect.left) * scaleX, (rect.top - chartRect.top) * scaleY,
        rect.width * scaleX, rect.height * scaleY);
    } catch {}
    finally { URL.revokeObjectURL(url); }
  }

  // Export branding (systematic two-corner layout, owner request 2026-12-14):
  // the sharer's handle sits small at the top-left; the bottom-left pill
  // carries the Alfa Charts tile + wordmark with the traded symbol and
  // timeframe directly under it, so a shared photo reads brand + market at
  // a glance without shouting. Guests get the bare brand pill.
  const pad = Math.max(12, Math.min(30, Math.round(canvas.width / 90)));
  const fontSize = Math.max(12, Math.round(canvas.width / 78));
  const sharerName = shareDisplayName();
  const avatarImg = sharerName ? await loadSharerAvatar() : null;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  const pillBg = (x, y, w, h, r) => {
    const g = ctx.createLinearGradient(x, y, x + w, y + h);
    g.addColorStop(0, 'rgba(11,17,30,.88)'); g.addColorStop(1, 'rgba(8,10,16,.82)');
    ctx.fillStyle = g;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.16)'; ctx.lineWidth = Math.max(1, fontSize / 14); ctx.stroke();
  };
  // Top-left: sharer chip (small, quiet).
  if (sharerName) {
    const small = Math.max(10, Math.round(fontSize * 0.62));
    const handle = `@${sharerName}`;
    ctx.font = `600 ${small}px system-ui, sans-serif`;
    const avatarD = avatarImg ? Math.round(small * 1.7) : 0;
    const chipH = Math.round(small * 1.9) + avatarD * 0.4;
    const chipW = pad + avatarD + (avatarD ? pad * 0.55 : 0) + ctx.measureText(handle).width + pad;
    pillBg(pad, pad, chipW, chipH, Math.round(chipH / 2));
    let tx = pad + pad * 0.9;
    if (avatarImg && avatarD > 0) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(pad + pad * 0.9 + avatarD / 2, pad + chipH / 2, avatarD / 2, 0, Math.PI * 2);
      ctx.clip();
      ctx.drawImage(avatarImg, pad + pad * 0.9, pad + (chipH - avatarD) / 2, avatarD, avatarD);
      ctx.restore();
      tx += avatarD + pad * 0.55;
    }
    ctx.fillStyle = 'rgba(238,244,255,.92)';
    ctx.fillText(handle, tx, pad + chipH / 2 + small * 0.04, Math.max(1, canvas.width - chipW - pad * 2));
  }
  // Bottom-left: brand tile + wordmark, symbol + timeframe beneath.
  const tile = Math.round(fontSize * 2.1);
  const marketLine = `${symbol} · ${String(interval).toUpperCase()}`;
  ctx.font = `700 ${fontSize}px system-ui, sans-serif`;
  const brandW = ctx.measureText(SHARE_BRANDING).width;
  ctx.font = `600 ${Math.round(fontSize * 0.78)}px system-ui, sans-serif`;
  const marketW = ctx.measureText(marketLine).width;
  const textW = Math.max(brandW, marketW);
  const gap = Math.round(fontSize * 0.8);
  const boxW = pad + tile + gap + textW + pad;
  const boxH = tile + pad;
  const bx = pad, by = canvas.height - boxH - pad;
  pillBg(bx, by, boxW, boxH, Math.round(boxH / 3));
  const tileGrad = ctx.createLinearGradient(bx + pad, by, bx + pad + tile, by + boxH);
  tileGrad.addColorStop(0, '#4d7dff'); tileGrad.addColorStop(1, '#1d47c9');
  ctx.fillStyle = tileGrad;
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(bx + pad, by + (boxH - tile) / 2, tile, tile, Math.round(tile / 3)); else ctx.rect(bx + pad, by + (boxH - tile) / 2, tile, tile);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.font = `800 ${Math.round(fontSize * 1.3)}px system-ui, sans-serif`;
  ctx.fillText('A', bx + pad + tile / 2, by + boxH / 2 + fontSize * 0.06);
  ctx.textAlign = 'left';
  const textX = bx + pad + tile + gap;
  const midY = by + boxH / 2;
  ctx.font = `700 ${fontSize}px system-ui, sans-serif`;
  ctx.fillStyle = '#f2f6ff';
  ctx.fillText(SHARE_BRANDING, textX, midY - fontSize * 0.52, Math.max(1, canvas.width - textX - pad * 2));
  ctx.font = `600 ${Math.round(fontSize * 0.78)}px system-ui, sans-serif`;
  ctx.fillStyle = '#9db4dd';
  ctx.fillText(marketLine, textX, midY + fontSize * 0.58, Math.max(1, canvas.width - textX - pad * 2));

  return canvas;
}

function chartScreenshotName() {
  const stamp = new Date().toISOString().slice(0, 19).replace(/[T:]/g, '-');
  return `chart-${String(symbol).toLowerCase()}-${String(interval).toLowerCase()}-${stamp}.png`;
}

async function downloadChartScreenshot() {
  const canvas = await buildChartScreenshotCanvas();
  const name = chartScreenshotName();
  const link = document.createElement('a');
  link.download = name;
  if (canvas.toBlob) {
    await new Promise(resolve => canvas.toBlob(blob => {
      if (!blob) { link.href = canvas.toDataURL('image/png'); link.click(); resolve(); return; }
      const url = URL.createObjectURL(blob);
      link.href = url; link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      resolve();
    }, 'image/png'));
  } else {
    link.href = canvas.toDataURL('image/png');
    link.click();
  }
  connection('Grafik görüntüsü indirildi', 'ok');
}

async function copyChartScreenshot() {
  const canvas = await buildChartScreenshotCanvas();
  const blob = await new Promise(resolve => canvas.toBlob ? canvas.toBlob(resolve, 'image/png') : resolve(null));
  if (!blob) throw new Error('no-blob');
  if (navigator.clipboard && window.ClipboardItem) {
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
    connection('Grafik görüntüsü kopyalandı', 'ok');
    return;
  }
  // fallback: copy data url as text not ideal; inform user
  throw new Error('clipboard-image-unavailable');
}

function writeClipboardText(text) {
  if (navigator.clipboard?.writeText) return navigator.clipboard.writeText(text);
  const ta = document.createElement('textarea');
  ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
  document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove();
  return Promise.resolve();
}

function shareDialogDefaults() {
  return screenshotMetadata || {
    chartName: `${symbol} · ${String(interval).toUpperCase()}`,
    sharer: 'Misafir',
    site: location.hostname || 'alfa-trader.com',
    date: new Date().toISOString().slice(0, 10)
  };
}

function chartSharePayload() {
  let code = '';
  try { code = rightPanel?.code || localStorage.getItem(SCRIPT_CODE_KEY) || ''; } catch {}
  const defaults = shareDialogDefaults();
  try {
    return normalizeChartSnapshot({
      symbol,
      interval,
      chartType: type,
      chartName: defaults.chartName,
      sharer: defaults.sharer,
      site: defaults.site,
      date: defaults.date,
      indicators: indicators.toJSON(),
      studies: studiesUI?.toJSON() || {},
      scripts: code.trim() ? [{ name: 'Özel gösterge', code, overlay: true }] : [],
      view: { ...viewConfig }
    });
  } catch (error) {
    throw new Error('Geçerli grafik paylaşımı oluşturulamadı');
  }
}

async function createChartShare() {
  const payload = chartSharePayload();
  const response = await fetch(CHART_SHARE_ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chart: payload })
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data?.ok || !data?.id) throw new Error(data?.error || 'Bağlantı oluşturulamadı');
  const url = new URL(String(data.url || `/alfa-charts.html?share=${data.id}`), location.origin).toString();
  lastChartShare = { id: data.id, url, payload };
  return lastChartShare;
}

async function copyChartLink() {
  const share = await createChartShare();
  await writeClipboardText(share.url);
  connection('Grafik bağlantısı kopyalandı', 'ok');
  return share;
}

function openChartShareDialog() {
  if (document.querySelector('dialog[open]')) return;
  const defaults = shareDialogDefaults();
  const modal = openModal(`<div id="chart-share-dialog">
    <div class="dialog-header"><div><h3>Grafiği paylaş</h3><p>Görüntü, grafik durumu ve meta veri herkese açık bağlantıya dönüşür.</p></div><button id="share-close" class="icon-button" aria-label="Kapat">${icon('close')}</button></div>
    <form id="chart-share-form" class="chart-settings-form">
      <fieldset><legend>META VERİ</legend>
        <label>Grafik adı<input id="share-chart-name" maxlength="80" value="${escapeHTML(defaults.chartName)}"></label>
        <label>Paylaşan<input id="share-author" maxlength="60" value="${escapeHTML(defaults.sharer)}"></label>
        <label>Site<input id="share-site" maxlength="120" value="${escapeHTML(defaults.site)}"></label>
        <label>Tarih<input id="share-date" type="date" value="${escapeHTML(defaults.date)}"></label>
      </fieldset>
      <div class="share-preview"><span aria-hidden="true">A</span><strong>${SHARE_BRANDING}</strong><span>· paylaşan adı sol üstte, sembol sol altta görünür</span></div>
      <p id="share-error" class="share-error" role="alert"></p>
      <div class="settings-actions"><button id="share-cancel" type="button">Vazgeç</button><button id="share-create-link" class="apply" type="submit">Bağlantı oluştur ve kopyala</button></div>
    </form>
  </div>`, 'share-dialog');
  const box = modal.box;
  box.querySelector('#share-close').onclick = modal.close;
  box.querySelector('#share-cancel').onclick = modal.close;
  box.querySelector('#chart-share-form').addEventListener('submit', async event => {
    event.preventDefault();
    screenshotMetadata = {
      chartName: box.querySelector('#share-chart-name').value,
      sharer: box.querySelector('#share-author').value,
      site: box.querySelector('#share-site').value,
      date: box.querySelector('#share-date').value
    };
    const errorEl = box.querySelector('#share-error');
    errorEl.textContent = '';
    const submit = box.querySelector('#share-create-link');
    submit.disabled = true;
    try {
      const share = await createChartShare();
      await writeClipboardText(share.url);
      modal.close();
      connection('Grafik bağlantısı kopyalandı', 'ok');
    } catch (error) {
      errorEl.textContent = error.message;
    } finally { submit.disabled = false; }
  });
}

async function restoreSharedChart(id) {
  try {
    const url = new URL(CHART_SHARE_ENDPOINT, location.origin);
    url.searchParams.set('id', id);
    const response = await fetch(url, { cache: 'no-store' });
    const data = await response.json().catch(() => null);
    if (!response.ok || !data?.found || !data?.snapshot) throw new Error('chart_share_not_found');
    const snapshot = normalizeChartSnapshot(data.snapshot);
    sharedChartSnapshot = snapshot;
    sharedStudiesApplied = false;
    sharedStateApplied = false;
    if (snapshot.symbol) symbol = snapshot.symbol;
    if (snapshot.interval) interval = snapshot.interval;
    applyChartType(snapshot.chartType);
    applyViewSettings(snapshot.view || {});
    if (snapshot.scripts[0]) {
      const code = snapshot.scripts[0].code;
      const editor = $('script-code');
      if (editor) editor.value = code;
      try { localStorage.setItem(SCRIPT_CODE_KEY, code); } catch {}
    }
    screenshotMetadata = {
      chartName: snapshot.chartName, sharer: snapshot.sharer, site: snapshot.site, date: snapshot.date
    };
    const banner = $('share-banner');
    if (banner) {
      const parts = [snapshot.chartName, snapshot.sharer, snapshot.site, snapshot.date].filter(Boolean);
      banner.textContent = `Paylaşılan grafik · ${parts.join(' · ')}`;
      banner.hidden = false;
    }
    connection('Paylaşılan grafik açıldı', 'ok');
    return snapshot;
  } catch (error) {
    sharedChartSnapshot = null;
    connection('Paylaşılan grafik açılamadı: ' + error.message, 'error');
    return null;
  }
}

const SHARE_ACTIONS = {
  'share-image': () => shareChartImage(),
  'share-link': () => shareChartLink(),
  'copy-image': () => copyChartScreenshot(),
  'image-link': () => shareImageLink(),
  'copy-link': () => copyChartLink(),
  'download-image': () => downloadChartScreenshot(),
  'dialog': () => openChartShareDialog()
};

function detectShareCapabilities() {
  const share = typeof navigator.share === 'function';
  let imageShare = false;
  if (share && typeof navigator.canShare === 'function' && typeof File === 'function') {
    try {
      const probe = new File([new Uint8Array([137, 80, 78, 71])], 'capability.png', { type: 'image/png' });
      imageShare = navigator.canShare({ files: [probe] }) === true;
    } catch {}
  }
  return {
    share,
    imageShare,
    clipboardImage: !!(navigator.clipboard?.write && typeof window.ClipboardItem === 'function'),
    download: typeof document.createElement('a').download === 'string'
  };
}

async function shareChartImage() {
  const canvas = await buildChartScreenshotCanvas();
  const blob = await new Promise(resolve => canvas.toBlob ? canvas.toBlob(resolve, 'image/png') : resolve(null));
  if (!blob) throw new Error('no-blob');
  const file = new File([blob], chartScreenshotName(), { type: 'image/png' });
  if (navigator.share && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: 'ALFA CHARTS', text: `${symbol} · ${interval}` });
      connection('Grafik fotoğrafı paylaşıldı', 'ok');
      return;
    } catch (error) {
      if (error?.name === 'AbortError') return;
      throw error;
    }
  }
  // Universal fallback: unsupported image sharing must still produce a file.
  await downloadChartScreenshot();
}

// Upload the current screenshot and copy a photo-specific link whose chat /
// social preview (OpenGraph) is the photo itself, so pasting it into Telegram
// shows the chart image, not just a URL.
async function shareImageLink() {
  const canvas = await buildChartScreenshotCanvas();
  const maxEdge = 1920;
  let out = canvas;
  if (Math.max(canvas.width, canvas.height) > maxEdge) {
    const scale = maxEdge / Math.max(canvas.width, canvas.height);
    out = document.createElement('canvas');
    out.width = Math.round(canvas.width * scale);
    out.height = Math.round(canvas.height * scale);
    out.getContext('2d').drawImage(canvas, 0, 0, out.width, out.height);
  }
  const blob = await new Promise(resolve => out.toBlob ? out.toBlob(resolve, 'image/jpeg', 0.85) : resolve(null));
  if (!blob) throw new Error('no-blob');
  const params = new URLSearchParams({ symbol: String(symbol), interval: String(interval) });
  const sharer = shareDisplayName();
  if (sharer) params.set('name', sharer);
  const response = await fetch('/api/snap?' + params.toString(), {
    method: 'POST',
    headers: { 'Content-Type': 'image/jpeg' },
    body: blob
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data?.ok || !data?.url) throw new Error(data?.error || 'snap-failed');
  await writeClipboardText(data.url);
  connection('Fotoğraf bağlantısı kopyalandı', 'ok');
  return data.url;
}

async function shareChartLink() {
  const share = await createChartShare();
  const shareData = { title: 'ALFA CHARTS', text: `${symbol} · ${interval}`, url: share.url };
  if (navigator.share) {
    try {
      await navigator.share(shareData);
      connection('Grafik bağlantısı paylaşıldı', 'ok');
      return;
    } catch (error) {
      if (error?.name === 'AbortError') return;
      throw error;
    }
  }
  await writeClipboardText(share.url);
  connection('Grafik bağlantısı kopyalandı', 'ok');
}

function closeShotMenu() { const m = $('shot-menu'); if (m) m.hidden = true; }
function toggleShotMenu() { const m = $('shot-menu'); if (m) m.hidden = !m.hidden; }

$('screenshot').addEventListener('click', e => { e.stopPropagation(); toggleShotMenu(); });
$('shot-menu').addEventListener('click', async e => {
  const btn = e.target.closest('[data-shot]');
  if (!btn) return;
  e.stopPropagation();
  closeShotMenu();
  const action = btn.dataset.shot;
  const shotBtn = $('screenshot');
  if (shotBtn) shotBtn.disabled = true;
  try {
    if (action === 'download') await downloadChartScreenshot();
    else if (action === 'copy-image') await copyChartScreenshot();
    else if (action === 'image-link') await shareImageLink();
    else if (action === 'copy-link') await copyChartLink();
    else if (action === 'dialog') openChartShareDialog();
  } catch (err) {
    console.error(err);
    const text = action === 'copy-image'
      ? 'Görüntü kopyalanamadı (tarayıcı izin vermiyor olabilir)'
      : action === 'image-link' ? 'Fotoğraf bağlantısı oluşturulamadı'
      : action === 'copy-link' ? 'Bağlantı kopyalanamadı' : 'Grafik görüntüsü alınamadı';
    connection(text, 'error');
    showMessage(text);
  } finally {
    if (shotBtn) shotBtn.disabled = false;
  }
});
document.addEventListener('click', e => { if (!e.target.closest('.shot-wrap')) closeShotMenu(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeShotMenu(); });
$('reset-view').addEventListener('click', () => handleChartAction('reset-view'));
$('chart-settings').addEventListener('click', () => handleChartAction('settings'));
$('all-settings')?.addEventListener('click', () => openAllSettingsModal());
$('chart-timezone').addEventListener('click', openChartTimeZone);
$('fit').addEventListener('click', () => handleChartAction('fit'));
$('live').addEventListener('click', () => handleChartAction('realtime'));
function toggleList(show) {
  workspace.classList.toggle('no-list', !show);
  const current = $('right-panel')?.dataset.mode;
  document.querySelectorAll('#right-panel-modes button').forEach(button => {
    button.setAttribute('aria-pressed', String(show && button.id === `right-mode-${current}`));
  });
  $('menu-watchlist')?.setAttribute('aria-pressed', String(show));
  $('mobile-watchlist-open')?.setAttribute('aria-expanded', String(show));
}
$('multi-watch-open')?.addEventListener('click', () => toggleList(true));
$('mobile-watchlist-open')?.addEventListener('click', event => {
  event.stopPropagation(); closeMobileSheets();
  toggleList(workspace.classList.contains('no-list'));
});
document.addEventListener('pointerdown', event => {
  if (!isMobile || isEmbed || workspace.classList.contains('no-list') || document.querySelector('dialog[open]')) return;
  if (!event.target.closest('#chart,.legend') || event.target.closest('button,a,input,select,#market-title,.study-chip')) return;
  toggleList(false);
  // The dismissing touch is not also a drawing/pan gesture.
  event.preventDefault(); event.stopImmediatePropagation();
}, true);
$('watch-mobile-close')?.addEventListener('click', event => {
  event.stopPropagation();
  toggleList(false);
});
toggleList(!matchMedia('(max-width:600px), (max-width:932px) and (max-height:500px) and (orientation:landscape)').matches);
if (!document.fullscreenEnabled) $('fullscreen').hidden = true;
$('fullscreen').addEventListener('click', async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await workspace.requestFullscreen();
  } catch { connection('Tarayıcı tam ekran isteğini reddetti', 'error'); }
});
document.addEventListener('fullscreenchange', () => {
  document.body.classList.toggle('chart-full', !!document.fullscreenElement);
  $('fullscreen').innerHTML = icon('fullscreen') + (document.fullscreenElement ? 'Tam ekrandan çık' : 'Tam ekran');
});

// One-tap drawing UX for the phone shell. The engine stays untouched: the only
// tool entry is a draggable pencil FAB that opens the complete tool sheet.
function initDrawingQuickUX() {
  const fab = $('mobile-draw-fab'), fabButton = $('mobile-draw-fab-button');
  const actions = $('mobile-draw-actions');
  const undoRedo = $('mobile-undo-redo'), undoButton = $('mobile-undo'), redoButton = $('mobile-redo');
  const cursorToggle = $('mobile-cursor-toggle');
  if (!fab || !fabButton || !actions) return;
  const LABELS = { brush: 'Fırça', rectangle: 'Kare', text: 'Metin', ruler: 'Ölç', ray: 'Işın', vertical: 'Dikey', arrow: 'Ok',
    horizontal: 'Yatay', trend: 'Trend', fibonacci: 'Fibonacci', long: 'Long', short: 'Short',
    undo: 'Geri al', redo: 'Yinele', settings: 'Ayarlar', lock: 'Kilitle',
    unlock: 'Kilidi aç', hide: 'Gizle', show: 'Göster', copy: 'Kopyala', remove: 'Sil' };
  const GLYPHS = { hide: 'eyeOff', show: 'eye', remove: 'delete', copy: 'layers', settings: 'settings' };
  const button = (key, label, onClick, options = {}) => {
    const b = document.createElement('button');
    b.type = 'button'; b.dataset.quick = key;
    b.innerHTML = `${icon(GLYPHS[key] || key)}<span>${label}</span>`;
    b.title = options.title || label; b.setAttribute('aria-label', options.title || label);
    bindMobileTap(b, onClick);
    return b;
  };
  const panel = $('chart-panel-single'), fabKey = 'alfa-mobile-draw-fab:v1';
  try { if (!localStorage.getItem(fabKey)) localStorage.setItem(fabKey, JSON.stringify({ x: .92, y: .8 })); } catch {}
  if (panel) new FloatingToolbar({ element: fab, host: panel, key: fabKey,
    dragTarget: '#mobile-draw-fab-button', keyboard: false, resetOnDblClick: false,
    getBounds: () => ({ width: panel.clientWidth, height: panel.clientHeight }) });
  // Pointer capture for dragging can retarget a mouse click to the FAB container,
  // so the toggle listens on the container and accepts both targets.
  fab.addEventListener('click', event => {
    if (event.target !== fab && !event.target.closest?.('#mobile-draw-fab-button')) return;
    if (document.body.classList.contains('tools-open')) closeMobileSheets();
    else openMobileSheet('tools-open');
  });
  bindMobileTap(undoButton, () => {
    try { drawings?.cancel(); if (drawings?.ready && drawings.history?.undo()) drawings.changed(); } catch {}
  });
  bindMobileTap(redoButton, () => {
    try { drawings?.cancel(); if (drawings?.ready && drawings.history?.redo()) drawings.changed(); } catch {}
  });
  bindMobileTap(cursorToggle, () => {
    try { drawings?.setTool('cursor'); syncMobileTools(); } catch {}
  });
  let actionsKey = '';
  const renderActions = () => {
    const d = drawings.current();
    if (!d) { actions.hidden = true; return; }
    const locked = !!d.locked, hidden = !!d.hidden;
    // Keep button nodes stable across selection/history changes: replacing a
    // pressed node between touchstart and click silently drops the user's tap.
    if (!actions.children.length) actions.replaceChildren(
      button('grip', '', () => {}, { title: 'Sürükle' }),
      button('settings', LABELS.settings, () => drawings.openSettingsModal()),
      button('object-tree', 'Nesne ağacı', () => $('drawing-manage')?.click(), { title: 'Nesne ağacı' }),
      button('remove', LABELS.remove, () => drawings.action('remove'), { title: 'Seçili çizimi sil (Delete)' })
    );
    const grip = actions.querySelector('[data-quick="grip"]');
    if (grip) { grip.dataset.toolbarGrip = 'true'; grip.innerHTML = `${icon('grip')}<span></span>`; }
    if (!actions._floatingToolbar) {
      const toolbar = new FloatingToolbar({ element: actions, host: panel, key: 'alfa-mobile-draw-actions:v1',
        dragTarget: '[data-toolbar-grip]', keyboard: false, resetOnDblClick: false,
        getBounds: () => ({ width: panel.clientWidth, height: panel.clientHeight }) });
      actions._floatingToolbar = toolbar;
      try {
        if (!localStorage.getItem('alfa-mobile-draw-actions:v1')) {
          toolbar.place(12, Math.max(12, panel.clientHeight - actions.offsetHeight - 90));
          toolbar.save();
        }
      } catch {}
    }
    const lock = actions.querySelector('[data-quick="lock"],[data-quick="unlock"]');
    const visibility = actions.querySelector('[data-quick="hide"],[data-quick="show"]');
    for (const [el, key] of [[lock, locked ? 'unlock' : 'lock'], [visibility, hidden ? 'show' : 'hide']]) {
      if (el && el.dataset.quick !== key) {
        el.dataset.quick = key; el.innerHTML = `${icon(GLYPHS[key] || key)}<span>${LABELS[key]}</span>`;
        el.title = LABELS[key]; el.setAttribute('aria-label', LABELS[key]);
      }
    }
    actions.hidden = false;
  };
  const sync = () => {
    if (!drawings.ready) return;
    const d = drawings.current(), selected = !!d && drawings.drawingsVisible;
    document.body.classList.toggle('drawing-selected', selected);
    const key = selected ? `${d.id}|${!!d.locked}|${!!d.hidden}|${!!$('drawing-undo')?.disabled}|${!!$('drawing-redo')?.disabled}` : '';
    if (key !== actionsKey) { actionsKey = key; renderActions(); }
    fabButton.setAttribute('aria-expanded', String(document.body.classList.contains('tools-open')));
  if (cursorToggle) cursorToggle.hidden = !drawings.ready || drawings.tool === 'cursor';
  if (undoRedo) {
    undoRedo.hidden = !drawings.ready;
    const canUndo = !!drawings.ready && ((drawings.history?.past?.length || 0) > 0);
    const canRedo = !!drawings.ready && ((drawings.history?.future?.length || 0) > 0);
    if (undoButton) {
      undoButton.disabled = false;
      undoButton.style.opacity = '0.9';
    }
    if (redoButton) {
      redoButton.hidden = !canRedo;
      redoButton.disabled = !canRedo;
    }
  }
  };
  setInterval(sync, 120);
  sync();
}

const drawings = new DrawingEngine({ chart, series: candles, host, getBars: () => seriesBars, getInterval: () => interval,
  onAlarm: (price, cond) => addQuickAlarm(price, cond), onAlarmManager: price => openAlarmManager(null, { price }),
  onChartAction: action => handleChartAction(action),
  getChartMenuState: () => ({ ...viewConfig, logScale, fullscreen: !!document.fullscreenElement, cursorMode,
    inWatchlist: watchlist?.symbols.includes(symbol) }),
  getStudies: () => studiesUI, isPhone: () => document.body.classList.contains('mobile-shell'),
  drawingScope: syncPaneId ? 'pane' + syncPaneId : '', localOnly: paneEmbed });
initMobileAlarmCrosshair({ host, chart, series: activePriceSeries, drawings,
  isMobile: () => isMobile && !isEmbed, onAlarm: price => openAlarmManager(null, { price }) });
// Desktop tool rail: vertical, grip-draggable and position-persistent.
if (!isMobile) {
  const rail = document.querySelector('.drawing-space'), work = document.querySelector('.workarea');
  const pencil = $('mobile-tools-toggle');
  if (rail && pencil) {
    pencil.setAttribute('aria-expanded', String(!rail.hidden));
    pencil.onclick = () => {
      // First click hides the rail and opens the full tool list at the top bar
      // (never the phone bottom sheet); second click restores the rail.
      const openingMenu = !rail.hidden;
      rail.hidden = openingMenu;
      pencil.setAttribute('aria-expanded', String(!rail.hidden));
      if (openingMenu) drawings.openToolMenu(Object.keys(TOOLS), 'Tüm çizim araçları', pencil);
      else drawings.closeToolMenu();
    };
  }
  const desktopSettings = $('mobile-settings-toggle');
  if (desktopSettings) desktopSettings.onclick = () => openAllSettingsModal();
  // The rail is a fixed docked panel (TradingView-style): flush-left,
  // full-height, never draggable. CSS owns its geometry in both layouts
  // (grid column normally, absolute dock in chart-first); stale persisted
  // v1/v2 drag positions are intentionally ignored.
  // The old movable favorites strip over the panel was removed at the
  // product owner request (2026-12-12); favorites live in the rail list.
}
const magnetPaint = level => {
  const mb = $('magnet-toggle');
  if (!mb) return;
  mb.setAttribute('aria-pressed', String(level > 0));
  mb.dataset.magnetLevel = String(level);
  const label = level === 2 ? 'Mıknatıs güçlü: OHLC\'ye yakala' : level === 1 ? 'Mıknatıs zayıf: OHLC\'ye yakala' : 'Mıknatıs kapalı: OHLC\'ye yakala';
  mb.setAttribute('aria-label', label); mb.title = label;
};
try {
  // Magnet starts ON (strong) unless the user explicitly turned it off.
  // Stored values: '0' kapalı, '1' zayıf, '2' güçlü (legacy '1' = on → weak).
  const storedMagnet = localStorage.getItem('alfa-magnet:v1');
  const magLevel = storedMagnet === null ? 2 : (['1', '2'].includes(storedMagnet) ? Number(storedMagnet) : 0);
  drawings.setMagnetLevel(magLevel);
  magnetPaint(magLevel);
  const vis = localStorage.getItem('alfa-drawings-visible:v1') !== '0';
  drawings.setDrawingsVisible(vis);
  const vb = $('drawings-toggle'); if (vb) { vb.setAttribute('aria-pressed', String(vis)); vb.innerHTML = icon(vis ? 'eye' : 'eyeOff'); }
} catch {}
$('magnet-toggle').addEventListener('click', () => {
  // Cycle: kapalı → zayıf → güçlü → kapalı.
  const level = drawings.magnetLevel === 1 ? 2 : drawings.magnetLevel === 2 ? 0 : 1;
  drawings.setMagnetLevel(level);
  magnetPaint(level);
  try { localStorage.setItem('alfa-magnet:v1', String(level)); } catch {}
});
$('drawings-toggle').addEventListener('click', () => {
  const on = !drawings.drawingsVisible;
  drawings.setDrawingsVisible(on);
  const vb = $('drawings-toggle');
  vb.setAttribute('aria-pressed', String(on));
  vb.innerHTML = icon(on ? 'eye' : 'eyeOff');
  drawings.refresh();
});
initDrawingQuickUX();
// ---------- Price alarms (local-first + optional browser/Telegram/webhook delivery) ----------
const ALARM_KEY = () => 'alfa-alarms:v1:' + currentUserKey();
const ALARM_MUTED_KEY = () => 'alfa-alarms:muted:v1:' + currentUserKey();
const ALARM_HISTORY_KEY = () => 'alfa-alarms:history:v1:' + currentUserKey();
const ALARM_SETTINGS_KEY = () => 'alfa-alarm-settings:v1:' + currentUserKey();
function loadAlarms() {
  try {
    const rows = JSON.parse(localStorage.getItem(ALARM_KEY()) || '[]');
    if (!Array.isArray(rows)) return [];
    return rows.flatMap(row => {
      try { return row?.symbol ? [normalizeAlarm(row, row.symbol, row.price)] : []; } catch { return []; }
    });
  } catch { return []; }
}
const ALARM_SAVE_ERROR = 'Alarm kaydedilemedi: tarayıcı deposuna yazılamadı';
function writeAlarmList(list) { localStorage.setItem(ALARM_KEY(), JSON.stringify(list)); }
function saveAlarms(list) { try { writeAlarmList(list); return true; } catch { return false; } }
function loadMuted() { try { const r = JSON.parse(localStorage.getItem(ALARM_MUTED_KEY()) || '[]'); return Array.isArray(r) ? r.map(String) : []; } catch { return []; } }
function saveMuted(list) { try { localStorage.setItem(ALARM_MUTED_KEY(), JSON.stringify(list)); } catch {} }
function loadAlarmHistory() { try { const r = JSON.parse(localStorage.getItem(ALARM_HISTORY_KEY()) || '[]'); return Array.isArray(r) ? r : []; } catch { return []; } }
function saveAlarmHistory(list) { try { localStorage.setItem(ALARM_HISTORY_KEY(), JSON.stringify(list)); } catch {} }
function loadAlarmSettings() {
  try { return normalizeAlarmSettings(JSON.parse(localStorage.getItem(ALARM_SETTINGS_KEY()) || 'null') || {}); }
  catch { return normalizeAlarmSettings({}); }
}
function saveAlarmSettings(settings, strict = false) {
  const next = normalizeAlarmSettings(settings);
  try { localStorage.setItem(ALARM_SETTINGS_KEY(), JSON.stringify(next)); }
  catch (error) { if (strict) throw error; }
  return next;
}
const alarmChecks = new Set();
function ensureAlarms() {
  const owner = currentUserKey();
  if (cloudAlarms?.remote) {
    if (cloudAlarms.owner !== owner) return [];
    return cloudAlarms.rows.map(row => {
      const lastAt = Date.parse(row.last_at) || 0;
      return { ...normalizeAlarm({ ...row.config, id: row.id, enabled: row.enabled, count: row.count,
        lastAt, triggered: row.count > 0 && row.config.repeat !== 'always', triggeredAt: lastAt,
        triggerPrice: row.last_price }, row.config.symbol, row.config.price), revision: row.revision };
    });
  }
  if (!alarms || alarmOwner !== owner) {
    alarms = loadAlarms();
    alarmOwner = owner;
  }
  return alarms;
}
function alarmFinished(a) {
  return a.repeat === 'once' && a.triggered || a.repeat === 'three' && a.count >= 3;
}
function syncAlarmLines() {
  const list = isEmbed || replayMode ? [] : ensureAlarms();
  const muted = list.length && !cloudAlarms?.remote ? loadMuted() : [];
  const series = activePriceSeries();
  const levels = list.filter(a => a.symbol === symbol && a.enabled && !alarmFinished(a) && !isAlarmMuted(muted, a.id))
    .map(a => [alarmLevel(a), a.name || 'Alarm']).filter(([price]) => Number.isFinite(price) && price > 0);
  const key = JSON.stringify(levels);
  if (alarmLines?.series === series && alarmLines.key === key) return;
  for (const line of alarmLines?.lines || []) alarmLines.series.removePriceLine(line);
  alarmLines = { series, key, lines: levels.map(([price, title]) => series.createPriceLine({
    price, title, color: '#d9822b', lineStyle: 2, lineWidth: 1, axisLabelVisible: true
  })) };
}
window.addEventListener('storage', event => {
  if (event.key !== ALARM_KEY() && event.key !== ALARM_MUTED_KEY()) return;
  if (cloudAlarms?.remote) return;
  alarms = null;
  syncAlarmLines();
});
// Alarm mutations are all-or-nothing: a storage failure rolls back the in-memory
// list and every touched key, and never reports a saved alarm that does not exist.
async function commitAlarms(mutate, successMessage, extraKeys = []) {
  if (cloudAlarms?.pending) { connection('Alarm bağlantısı hazırlanıyor', 'waiting'); return false; }
  const previous = ensureAlarms().map(a => ({ ...a }));
  const snapshots = [ALARM_KEY(), ...extraKeys].map(key => {
    try { return [key, localStorage.getItem(key)]; } catch { return [key, null]; }
  });
  const owner = currentUserKey();
  try {
    const next = previous.map(a => ({ ...a }));
    mutate(next);
    if (cloudAlarms?.remote) {
      const existing = new Set(previous.map(a => a.id));
      if (next.some(a => !existing.has(a.id) && !serverAlarmFeed(a.symbol))) {
        throw new Error('Bu piyasanın fiyat kaynağı sunucu alarmı için zaman damgası sağlamıyor');
      }
      await cloudAlarms.change(previous, next);
    }
    else { writeAlarmList(next); alarms = next; }
  } catch (error) {
    if (owner !== currentUserKey()) return false;
    for (const [key, value] of snapshots) {
      if (cloudAlarms?.remote && key === ALARM_KEY()) continue;
      try { if (value == null) localStorage.removeItem(key); else localStorage.setItem(key, value); } catch {}
    }
    connection(cloudAlarms?.remote ? error.message : ALARM_SAVE_ERROR, 'error');
    return false;
  }
  if (owner !== currentUserKey()) return false;
  if (successMessage) connection(successMessage, 'ok');
  syncAlarmLines();
  return true;
}
async function sendAlarmTelegram(chatId, message) {
  const token = await marketAccessToken();
  if (!token) { connection('Telegram alarmı için giriş gerekli', 'error'); return; }
  try {
    const response = await fetch('/api/access', { method: 'POST', cache: 'no-store',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ op: 'chart-alarm-telegram', chatId, text: message }) });
    if (!response.ok) connection('Telegram alarmı gönderilemedi', 'error');
  } catch { connection('Telegram alarmına ulaşılamadı', 'error'); }
}
async function notifyAlarm(a, message) {
  if (globalThis.Notification?.permission !== 'granted') return;
  const options = { body: message, tag: `alfa-chart-alarm-${a.id}` };
  try {
    const worker = await navigator.serviceWorker?.getRegistration('/');
    if (worker?.active) {
      await worker.showNotification(a.name || 'Alfa Charts Alarm', options);
      return;
    }
    new Notification(a.name || 'Alfa Charts Alarm', options);
  } catch {}
}
function showAlarmToast(title, message) {
  const toast = document.createElement('div');
  toast.className = 'chart-alarm-toast';
  toast.setAttribute('role', 'status');
  const label = document.createElement('span');
  label.textContent = `${title} · ${message}`;
  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'chart-alarm-toast-close';
  close.textContent = '×';
  close.setAttribute('aria-label', 'Bildirimi kapat');
  close.setAttribute('title', 'Kapat');
  close.onclick = () => toast.remove();
  toast.append(label, close);
  document.querySelector('.chart-alarm-toast')?.remove();
  (document.fullscreenElement || document.body).append(toast);
  setTimeout(() => toast.remove(), 7000);
}
function fireAlarm(a, price) {
  const updated = markAlarmFired({ ...a }, price);
  const list = ensureAlarms().map(item => item.id === a.id ? updated : item);
  if (!saveAlarms(list)) { connection(ALARM_SAVE_ERROR, 'error'); return; }
  alarms = list;
  a = updated;
  syncAlarmLines();
  const msg = alarmMessage(a, price, priceFormat.format);
  const history = recordAlarmTrigger(loadAlarmHistory(), { id: a.id, symbol: a.symbol, price, level: alarmLevel(a), message: msg, at: new Date().toISOString() });
  saveAlarmHistory(history);
  showAlarmToast(a.name || 'Fiyat alarmı', msg);
  void notifyAlarm(a, msg);
  playAlarmSound(a.sound, a.volume);
  const payload = alarmPayload(a, price, msg);
  if (a.webhook) postAlarmWebhook(a.webhook, payload).catch(() => connection('Alarm webhook’u gönderilemedi', 'error'));
  if (a.telegramChat) void sendAlarmTelegram(a.telegramChat, msg);
}
function checkAlarms(price) {
  if (isEmbed || replayMode || cloudAlarms?.remote || cloudAlarms?.pending) return;
  const previous = alarmPriceTracker.update(symbol, price);
  if (!Number.isFinite(price)) return;
  const owner = currentUserKey(), market = symbol, key = ALARM_KEY();
  const muted = loadMuted();
  for (const alarm of ensureAlarms()) {
    const check = `${key}:${alarm.id}`;
    if (alarm.symbol !== market || isAlarmMuted(muted, alarm.id) || !shouldFire(alarm, price, previous) || alarmChecks.has(check)) continue;
    const evaluate = () => {
      if (owner !== currentUserKey() || symbol !== market || replayMode || cloudAlarms?.remote || cloudAlarms?.pending) return;
      alarms = loadAlarms();
      const fresh = alarms.find(a => a.id === alarm.id && a.symbol === market);
      if (!isAlarmMuted(loadMuted(), alarm.id) && shouldFire(fresh, price, previous)) fireAlarm(fresh, price);
    };
    if (!navigator.locks) { evaluate(); continue; }
    alarmChecks.add(check);
    void navigator.locks.request(key, evaluate).catch(() => {}).finally(() => alarmChecks.delete(check));
  }
}
function addQuickAlarm(price, cond) {
  if (!Number.isFinite(price) || price <= 0) return;
  const settings = loadAlarmSettings();
  return commitAlarms(list => list.push(normalizeAlarm({ ...settings, symbol, price, basePrice: price, cond,
    note: 'Grafik sağ tık' }, symbol, price)),
  `Alarm eklendi: ${symbol} ${ALARM_CONDITIONS[cond] || 'Fiyat'} ${priceFormat.format(price)}`);
}
function serverAlarmFeed(market) {
  try { return ['binance', 'binance-perp', 'okx', 'bybit', 'yahoo'].includes(parseMarketRef(market).feed); }
  catch { return false; }
}
function openAlarmManager(editingId = null, defaults = {}) {
  let editingAlarmId = editingId;
  const owner = currentUserKey(), market = symbol;
  const server = !!cloudAlarms?.remote;
  const mine = ensureAlarms().filter(a => a.symbol === symbol);
  const displayedRevision = id => mine.find(a => a.id === id)?.revision;
  const settings = loadAlarmSettings();
  const opts = (map, selected) => Object.entries(map).map(([value, label]) =>
    `<option value="${escapeHTML(value)}" ${value === selected ? 'selected' : ''}>${escapeHTML(label)}</option>`).join('');
  const muted = server ? [] : loadMuted();
  const rows = mine.length ? mine.map(a => `<div class="alarm-row" data-alarm-id="${escapeHTML(a.id)}">
    <div class="alarm-row-main"><span class="alarm-row-title"><strong>${escapeHTML(a.name ? `${a.name} · ${alarmConditionLabel(a)}` : alarmConditionLabel(a))}</strong>${a.enabled === false ? ' · duraklatıldı' : alarmFinished(a) ? ' · tetiklendi' : ' · aktif'}${a.count ? ` · ${a.count} kez` : ''}${isAlarmMuted(muted, a.id) ? ' · sessiz' : ''}${a.note ? ' · ' + escapeHTML(a.note) : ''}</span>
      <small class="alarm-row-meta">${escapeHTML(ALARM_SOUNDS[a.sound] || 'bip')} · ${escapeHTML(ALARM_REPEATS[a.repeat] || 'Bir kez')}${a.telegramChat ? ' · Telegram' : ''}${a.webhook ? ' · Webhook' : ''}</small></div>
    <div class="alarm-row-actions" role="group" aria-label="${escapeHTML(symbol)} alarm işlemleri">
      <button data-edit-alarm="${escapeHTML(a.id)}" title="Düzenle" aria-label="Düzenle">✎</button>
       <button data-toggle-alarm="${escapeHTML(a.id)}" title="${a.enabled && !alarmFinished(a) ? 'Devre dışı bırak' : 'Etkinleştir'}" aria-label="${a.enabled && !alarmFinished(a) ? 'Devre dışı bırak' : 'Etkinleştir'}">${a.enabled && !alarmFinished(a) ? '⏸' : '▶'}</button>
       ${server ? '' : `<button data-mute-alarm="${escapeHTML(a.id)}" title="${isAlarmMuted(muted, a.id) ? 'Sesi aç' : 'Sessize al'}" aria-label="${isAlarmMuted(muted, a.id) ? 'Sesi aç' : 'Sessize al'}">${isAlarmMuted(muted, a.id) ? '🔇' : '🔊'}</button>`}
      <button data-test-alarm="${escapeHTML(a.id)}" title="Sesi dene" aria-label="Sesi dene">▶</button>
      <button class="alarm-delete" data-del-alarm="${escapeHTML(a.id)}" title="Sil" aria-label="Sil">×</button>
    </div></div>`).join('')
    : '<p class="alarm-empty">Bu sembolde alarm yok. Koşulu ve fiyatı seçerek ilk alarmı oluşturabilirsin.</p>';
  const m = openModal(`<div class="dialog-header"><div><h3>🔔 Fiyat alarmı · ${escapeHTML(symbol)}</h3><p>Hızlı koşul kurulumu · ${server ? 'hesap kaydı' : 'yerel kayıt'}</p></div><button id="alarm-close-x" class="icon-button" aria-label="Kapat">${icon('close')}</button></div>
    ${server ? `<aside id="alarm-scope" class="chart-scope-note alarm-scope" role="note">
      <p>Sunucu, aktif alarmı grafik kapalıyken de fiyat örnekleriyle kontrol eder. Arka plan bildirimi için bu cihazda Web Push’u etkinleştirin.</p>
      <p>Kontroller anlık akış değildir; örnekler arasındaki kısa kesişimler kaçabilir.</p>
      ${serverAlarmFeed(symbol) ? '' : '<p>Bu piyasa zaman damgalı fiyat sağlamadığı için yeni sunucu alarmı oluşturulamaz.</p>'}
    </aside>` : `
    <aside id="alarm-scope" class="chart-scope-note alarm-scope" role="note" aria-label="Alarmın çalışma kapsamı"><p class="alarm-scope-quick"><strong>Yalnızca bu sekme açıkken çalışır · 7/24 sunucu alarmı değildir.</strong></p>
      <details id="alarm-scope-details"><summary>Çalışma sınırlarını oku</summary><strong>Bu grafiğe bağlı yerel alarm · ${escapeHTML(symbol)}</strong>
      <p>Bu grafik açık ve canlı veri alırken yalnızca seçili sembolün alarmları kontrol edilir. Sembolü değiştirince önceki sembol bu grafikte izlenmez.</p>
      <p>Sekme/cihaz kapalıyken, bağlantı yokken veya Replay sırasında çalışmaz. Tarayıcı arka plandaki sekmeyi duraklatabilir. <strong>7/24 sunucu alarmı değildir.</strong></p>
      <p>Telegram ve webhook yalnızca bu sayfanın tetiklediği alarmı iletir; kendi başına sürekli izleme yapmaz. Alarm kayıtları bu cihazda hesabınıza özel saklanır.</p></details></aside>`}
    <form id="alarm-form" class="chart-settings-form alarm-form" aria-describedby="alarm-scope">
      <fieldset class="alarm-primary"><legend>HIZLI KURULUM</legend><div class="alarm-primary-grid">
        <label>Sembol<input id="alarm-symbol" type="text" value="${escapeHTML(symbol)}" readonly aria-readonly="true"></label>
        <label>Koşul<select id="alarm-cond">${opts(ALARM_CONDITIONS, 'above')}</select></label>
        <label>Fiyat<input id="alarm-price" type="number" step="any" placeholder="Fiyat"></label>
        <label>Tekrar<select id="alarm-repeat">${opts(ALARM_REPEATS, settings.repeat)}</select></label>
      </div><div class="alarm-primary-actions"><span class="alarm-primary-hint">Sembol: açık grafik · kayıt: ${server ? 'hesabınız' : 'bu cihaz'}</span>
        <button id="alarm-add" class="apply" type="submit">Alarm oluştur</button></div>
        <p id="alarm-save-error" class="form-error" role="alert" hidden></p>
      </fieldset>
      <details id="alarm-advanced" class="alarm-advanced"><summary id="alarm-advanced-toggle"><span>Gelişmiş ayarlar</span><small>Ses, bildirim, not, yüzde ve kanallar</small></summary>
        <div class="alarm-advanced-body"><div class="setting-grid">
          <label>Alarm adı<input id="alarm-name" maxlength="80" placeholder="Alarm adı (opsiyonel)"></label>
          <label>Yüzde (%)<input id="alarm-pct" type="number" min="0.01" max="100" step="0.01" value="1"></label>
          <label>Mesaj<input id="alarm-note" maxlength="120" placeholder="Bildirim mesajı (opsiyonel)"></label>
          <label>Ses<select id="alarm-sound">${opts(ALARM_SOUNDS, settings.sound)}</select></label>
          <label>Ses düzeyi<input id="alarm-volume" type="range" min="0" max="1" step="0.05" value="${settings.volume}"></label>
          <label><button id="alarm-test-sound" type="button">Sesi dene ▶</button></label>
          <label ${server ? 'hidden' : ''}>Telegram sohbet ID<input id="alarm-telegram" inputmode="numeric" maxlength="15" placeholder="Örn. 123456789" value="${escapeHTML(settings.telegramChat)}"></label>
          <label ${server ? 'hidden' : ''}>Webhook (https)<input id="alarm-webhook" type="url" placeholder="https://…" value="${escapeHTML(settings.webhook)}"></label>
        </div><small id="alarm-permission-hint">${server ? 'Web Push iznini bu cihazda verin.' : 'Bildirim izni tarayıcıdan; Telegram oturum, webhook HTTPS gerektirir.'}</small>
        <small id="alarm-ios-setup">iOS/iPadOS 16.4+: Safari’de Paylaş → Ana Ekrana Ekle. Alfa Charts’ı ana ekrandaki simgeden açın, alarm ayarlarında Web Push’u açın ve bildirim iznine dokunun.</small>
        <button id="alarm-permission" type="button">${server ? 'Bu cihazda Web Push’u aç' : 'Bildirim izni ver'}</button>
        ${server ? '<button id="alarm-push-off" type="button">Bu cihazda Web Push’u kapat</button>' : ''}</div></details>
    </form>
    <div id="alarm-list" class="alarm-list"><div class="alarm-list-head"><strong>Kayıtlı alarmlar</strong><span>${mine.length} alarm · ${escapeHTML(symbol)}</span></div>${rows}</div>
    <div class="alarm-footer">
      <button id="alarm-history" type="button">Tetikleme geçmişi (${loadAlarmHistory().length})</button>
      <button id="alarm-close" type="button">Kapat</button>
    </div>`, 'alarm-dialog');
  const box = m.box;
  const ownershipChanged = () => owner !== currentUserKey() || market !== symbol;
  m.overlay.setAttribute('aria-label', 'Fiyat alarmları');
  if (defaults.price) box.querySelector('#alarm-price').value = String(defaults.price);
  if (editingAlarmId) {
    const a = ensureAlarms().find(x => x.id === editingAlarmId);
    if (a) {
      const set = (sel, v) => { const el = box.querySelector(sel); if (el) el.value = v; };
      set('#alarm-cond', a.cond);
      set('#alarm-price', a.price);
      set('#alarm-pct', a.pct);
      set('#alarm-name', a.name);
      set('#alarm-note', a.note || '');
      set('#alarm-sound', a.sound);
      set('#alarm-repeat', a.repeat);
      set('#alarm-volume', a.volume);
      set('#alarm-telegram', a.telegramChat || '');
      set('#alarm-webhook', a.webhook || '');
    }
  }
  const currentSettings = () => ({
    sound: box.querySelector('#alarm-sound').value, repeat: box.querySelector('#alarm-repeat').value,
    volume: Number(box.querySelector('#alarm-volume').value), telegramChat: box.querySelector('#alarm-telegram').value.trim(),
    webhook: box.querySelector('#alarm-webhook').value.trim()
  });
  box.querySelector('#alarm-close').onclick = m.close;
  box.querySelector('#alarm-close-x').onclick = m.close;
  box.querySelector('#alarm-test-sound').onclick = () => { const s = currentSettings(); playAlarmSound(s.sound, s.volume); };
  const setCloudPush = async enabled => {
    const hint = box.querySelector('#alarm-permission-hint');
    try {
      await cloudAlarms.setPush(enabled);
      hint.textContent = enabled ? 'Bu cihazda Web Push etkin.' : 'Bu cihazda Web Push kapatıldı.';
    } catch (error) { hint.textContent = error.message; }
  };
  if (server) box.querySelector('#alarm-push-off').onclick = () => void setCloudPush(false);
  box.querySelector('#alarm-permission').onclick = async () => {
    const advanced = box.querySelector('#alarm-advanced');
    if (advanced) advanced.open = true;
    if (server) { await setCloudPush(true); return; }
    try {
      const permission = await Notification.requestPermission();
      box.querySelector('#alarm-permission-hint').textContent = permission === 'granted' ? 'Bildirim izni verildi; alarmın çalışma kapsamı değişmez.' : 'Bildirim izni verilmedi. Diğer kanallar yalnızca kendi izinleri ve bağlantı koşulları uygunsa gönderim yapabilir.';
    } catch { box.querySelector('#alarm-permission-hint').textContent = 'Bu tarayıcı bildirim izni desteklemiyor.'; }
  };
  const submitBtn = box.querySelector('#alarm-add');
  if (editingAlarmId) { submitBtn.textContent = 'Alarmı güncelle'; }
  box.querySelector('#alarm-form').addEventListener('submit', async event => {
    event.preventDefault();
    const error = box.querySelector('#alarm-save-error');
    if (error) { error.hidden = true; error.textContent = ''; }
    try {
      if (ownershipChanged()) {
        m.close(); return;
      }
      const price = Number(box.querySelector('#alarm-price').value);
      const cond = box.querySelector('#alarm-cond').value;
      const pctMode = cond === 'pctUp' || cond === 'pctDown';
      if ((!pctMode && (!Number.isFinite(price) || price <= 0)) || (pctMode && !(Number(box.querySelector('#alarm-pct').value) > 0))) {
        connection('Geçerli bir fiyat veya yüzde girin', 'error'); return;
      }
       const nextSettings = normalizeAlarmSettings(currentSettings());
      const current = Number(history.at(-1)?.close) || price;
      const payload = { ...nextSettings, symbol, cond,
        price: pctMode ? current : price, basePrice: current, pct: Number(box.querySelector('#alarm-pct').value),
        name: box.querySelector('#alarm-name').value,
        note: box.querySelector('#alarm-note').value.trim() };
      submitBtn.disabled = true;
      const saved = await commitAlarms(list => {
         saveAlarmSettings(nextSettings, true);
        if (editingAlarmId) {
          const idx = list.findIndex(a => a.id === editingAlarmId);
          if (idx >= 0) {
            const prev = list[idx];
            if (server && prev.revision !== displayedRevision(editingAlarmId)) throw new Error('Alarm başka cihazda değişti');
            list[idx] = normalizeAlarm({ ...payload, id: prev.id, enabled: prev.enabled, triggered: prev.triggered,
              count: prev.count, triggeredAt: prev.triggeredAt, triggerPrice: prev.triggerPrice, createdAt: prev.createdAt,
               lastAt: prev.lastAt }, symbol, current);
            list[idx].revision = prev.revision;
          }
        } else list.push(normalizeAlarm(payload, symbol, current));
      }, editingAlarmId ? 'Alarm güncellendi' : 'Alarm eklendi', [ALARM_SETTINGS_KEY()]);
      if (!saved) {
        if (error) { error.textContent = server ? 'Sunucuya kaydedilemedi. Listeyi kapatıp yeniden deneyin.' : ALARM_SAVE_ERROR; error.hidden = false; }
        return;
      }
      m.close(); openAlarmManager();
    } catch (e) {
      console.error('ALARM SUBMIT ERR', e && e.message);
      const message = 'Alarm kaydedilemedi: ' + (e && e.message);
      if (error) { error.textContent = message; error.hidden = false; }
      connection(message, 'error');
    } finally {
      submitBtn.disabled = false;
    }
  });
  box.querySelectorAll('[data-test-alarm]').forEach(b => b.onclick = () => {
    const a = ensureAlarms().find(x => x.id === b.dataset.testAlarm);
    if (a) playAlarmSound(a.sound, a.volume);
  });
  box.querySelectorAll('[data-del-alarm]').forEach(b => b.onclick = async () => {
    if (ownershipChanged() || b.disabled) return;
    b.disabled = true;
    const saved = await commitAlarms(list => {
      const index = list.findIndex(a => a.id === b.dataset.delAlarm);
      if (server && list[index]?.revision !== displayedRevision(b.dataset.delAlarm)) throw new Error('Alarm başka cihazda değişti');
      if (index >= 0) list.splice(index, 1);
    });
    if (!saved) { b.disabled = false; return; }
    saveMuted(unmuteAlarmIds(loadMuted(), b.dataset.delAlarm));
    m.close(); openAlarmManager();
  });
  box.querySelectorAll('[data-edit-alarm]').forEach(b => b.onclick = () => {
    const a = ensureAlarms().find(x => x.id === b.dataset.editAlarm);
    if (!a) return;
    m.close();
    openAlarmManager(a.id);
  });
  box.querySelectorAll('[data-toggle-alarm]').forEach(b => b.onclick = async () => {
    if (ownershipChanged() || b.disabled) return;
    b.disabled = true;
    const saved = await commitAlarms(list => {
      const a = list.find(x => x.id === b.dataset.toggleAlarm);
      if (server && a?.revision !== displayedRevision(b.dataset.toggleAlarm)) throw new Error('Alarm başka cihazda değişti');
      if (!a) return;
      if (alarmFinished(a)) {
        Object.assign(a, { enabled: true, triggered: false, count: 0, lastAt: 0, triggeredAt: 0, triggerPrice: 0 });
      } else a.enabled = !a.enabled;
    });
    if (!saved) { b.disabled = false; return; }
    m.close(); openAlarmManager();
  });
  box.querySelectorAll('[data-mute-alarm]').forEach(b => b.onclick = () => {
    const id = b.dataset.muteAlarm;
    const muted = loadMuted();
    saveMuted(isAlarmMuted(muted, id) ? unmuteAlarmIds(muted, id) : muteAlarmIds(muted, id));
    syncAlarmLines();
    m.close(); openAlarmManager();
  });
  const historyBtn = box.querySelector('#alarm-history');
  if (historyBtn) historyBtn.onclick = () => {
    const items = loadAlarmHistory();
    const text = items.length ? items.map(h => `${new Date(h.at).toLocaleString('tr-TR')} · ${h.symbol} · ${h.message}`).join('\\n') : 'Henüz tetiklenme yok.';
    alert(text);
  };
}
$('alarm-toggle').addEventListener('click', () => openAlarmManager());

const indicators = new IndicatorManager({ chart, getBars: () => seriesBars, onChange: () => { studiesUI?.sync(); drawings.updatePanel(); } });
const sessionLevels = new SessionLevelsManager({ series: candles, getBars: () => seriesBars });
const sessionBoxes = new SessionBoxesManager({
  chart, getSeries: activePriceSeries, host, getBars: () => seriesBars, getInterval: () => interval,
  onChange: () => { studiesUI?.sync(); saveLayout(); }
});
const marketStructure = new MarketStructureManager({ series: candles, getBars: () => seriesBars });
const fvg = new FvgManager({ chart, series: candles, host, getBars: () => seriesBars });
const mtf = new MtfManager({ chart, series: candles, host, getBars: () => seriesBars, getInterval: () => interval });
publicStudies = new PublicStudiesManager({ chart, series: candles, getBars: () => seriesBars,
  getSymbol: () => symbol, getInterval: () => interval, onStatus: connection,
  onStudyStatus: () => studiesUI?.sync() });
studiesUI = new ChartStudies({ indicators, catalog: INDICATOR_CATALOG, managers: {
  sessions: sessionBoxes, levels: sessionLevels, structure: marketStructure, fvg, mtf,
  ...publicStudies.facades,
  volume: { enabled: true, setEnabled(value) { this.enabled = value; volume.applyOptions({ visible: value }); } },
}, onChange: () => { saveLayout(); drawings.updatePanel(); } });
function scriptVisibleWindow(allBars, startIndex) {
  let logical = null, time = null;
  try { logical = chart.timeScale().getVisibleLogicalRange(); } catch {}
  try { time = chart.timeScale().getVisibleRange(); } catch {}
  const toLocal = (value, fallback) => Number.isFinite(value)
    ? Math.max(0, Math.min(allBars.length, Math.round(value) - startIndex))
    : fallback;
  const fromIndex = toLocal(logical?.from, Math.max(0, allBars.length - 120));
  const toIndex = Math.max(fromIndex, toLocal(logical?.to, allBars.length));
  return {
    from: fromIndex,
    to: toIndex,
    fromTime: allBars[fromIndex]?.time ?? time?.from ?? null,
    toTime: allBars[Math.min(allBars.length - 1, toIndex)]?.time ?? time?.to ?? null
  };
}
async function runUserStudy(code) {
  const allBars = seriesBars?.length ? seriesBars : history;
  const bars = allBars.slice(-SCRIPT_BAR_LIMIT);
  const startIndex = Math.max(0, allBars.length - bars.length);
  const visible = scriptVisibleWindow(allBars, startIndex);
  const generation = scriptGeneration;
  try {
    const result = await runSandboxedScript({ code, bars, startIndex, visible });
    if (generation !== scriptGeneration) return result;
    paintCustomScript(result, bars);
    scriptState.runs += 1;
    scriptState.lastResult = result;
    scriptState.error = null;
    return result;
  } catch (error) {
    if (generation !== scriptGeneration) throw error;
    scriptState.error = error.message;
    scriptState.lastResult = { ok: false, error: error.message };
    clearCustomScriptSeries();
    throw error;
  }
}
rightPanel = initRightPanel({
  getSymbol: () => symbol,
  getInterval: () => interval,
  getBars: () => (seriesBars?.length ? seriesBars : history),
  getAlarms: () => ensureAlarms(),
  alarmLabel: alarm => alarmConditionLabel(alarm),
  deleteAlarm: async id => {
    if (!id || deleteAlarmBusy) return;
    deleteAlarmBusy = true;
    try {
      const saved = await commitAlarms(list => {
        const index = list.findIndex(a => a.id === id);
        if (index >= 0) list.splice(index, 1);
      }, 'Alarm silindi');
      if (saved) saveMuted(unmuteAlarmIds(loadMuted(), id));
    } finally { deleteAlarmBusy = false; }
    rightPanel?.update();
  },
  openAlarms: () => openAlarmManager(),
  openObjectTree: () => { drawings.manager.hidden = false; drawings.updatePanel(); },
  closeObjectTree: () => { drawings.manager.hidden = true; },
  getDrawings: () => drawings.history.doc.drawings || [],
  isOpen: () => !workspace.classList.contains('no-list'),
  onSelectMode: (next, current) => {
    if (!isMobile && !isEmbed) toggleList(next !== 'watch' || next !== current || workspace.classList.contains('no-list'));
  },
  runScript: runUserStudy,
  storageKey: SCRIPT_CODE_KEY,
  onReset: () => {
    ++scriptGeneration;
    clearCustomScriptSeries();
    scriptState.lastResult = null;
    scriptState.error = null;
  }
});
function openScriptEditor() {
  if (workspace.classList.contains('no-list')) toggleList(true);
  rightPanel?.focus();
  return true;
}
// A full data reload removes all user-study series. Re-run the saved sandbox
// script once new bars settle so market and timeframe switches keep overlays.
scheduleSavedScript = () => {
  let code = '';
  try { code = localStorage.getItem(SCRIPT_CODE_KEY) || ''; } catch {}
  if (!code || !/function\s+onBar\s*\(/.test(code) || !rightPanel) return;
  clearTimeout(savedScriptTimer);
  savedScriptTimer = setTimeout(() => {
    if (disposed || replayMode || !(seriesBars?.length || history.length)) return;
    void runUserStudy(code).catch(() => {});
  }, 120);
};
// The editor restores the saved code after the first data sync. Paint it on
// reload too, not only after the next market/timeframe switch.
if (!replayMode && (seriesBars?.length || history.length)) scheduleSavedScript();
// Double-clicking the plot itself tucks the lower data panes away so the price
// chart fills the desktop viewport. Drawing objects, the price-scale grip and
// legend controls keep their own double-click behavior.
host.addEventListener('dblclick', event => {
  if (isMobile) return;
  // Pointer capture retargets dblclick to the host; resolve the real element
  // under the cursor so double-clicking a drawing never toggles the panes.
  const under = document.elementFromPoint(event.clientX, event.clientY);
  if (under?.closest?.('#price-scale-grip, [data-id], button, .selection-toolbar, .study-chip')) return;
  studiesUI.toggleLowerPanesVisibility();
});
const paper = new PaperTradingPanel({
  series:candles,owner:currentUserKey,pause:pauseReplay,
  getReplay:()=>replayMode&&replayEngine?{bars:replayEngine.snapshot(),clock:replayEngine.clock}:null,
  onPersist:()=>{if(replayMode)$('replay-save').click();}
});
const research = new ResearchPanel({getOwner:currentUserKey,isReplayActive:()=>replayMode,
  onOpen:packet=>enterReplay({session:packet.replay,researchPacket:packet})});
mtf.onReplayError=(tf)=>{if(replayMode){pauseReplay();connection(tf+' replay verisi yüklenemedi · duraklatıldı','error');}};
const cloudSettings = new ChartSettingsStore(msg => {
  try { $('drawing-status').textContent = msg; } catch {}
  try { syncMobileStatus(); } catch {}
}, user => {
  void refreshChartProfile?.();
  rememberStudies(); studyContext = null;
  applyChartTimeZone(readChartTimeZone(currentUserKey(), undefined, defaultChartTimeZone()));
  watchlist.account();
  multiChart?.account();
  research.account(user,cloudSettings.client);
  void cloudAlarms?.refresh();
  if(paper.engine&&paper.owner()!==paper.ownerId){pauseReplay();paper.stop();}
  try { loadLayout(); } catch {}
  try { indicators.updateAll(seriesBars); } catch {}
  try { sessionLevels.render(); } catch {}
  try { marketStructure.render(); } catch {}
  try { fvg.render(); } catch {}
  try { mtf.render(); } catch {}
}, paneEmbed);
cloudSettings.start();
if (!isEmbed) {
  cloudAlarms = new CloudChartAlarms({
    getClient: () => cloudSettings.client,
    getOwner: currentUserKey,
    readLegacy: () => {
      const muted = loadMuted();
      return loadAlarms().map(a => ({ ...a, enabled: a.enabled && !isAlarmMuted(muted, a.id) }));
    },
    onSnapshot: () => { syncAlarmLines(); rightPanel?.update(); },
    onEvent: event => {
      const history = recordAlarmTrigger(loadAlarmHistory(), {
        id: event.id, message: event.message, symbol: event.market, at: event.created_at
      });
      saveAlarmHistory(history);
      showAlarmToast(event.title, event.message);
      playAlarmSound(event.sound, event.volume);
    },
    onError: message => connection(message, 'error')
  });
}
function dispose() {
  clearTimeout(publicStudyRangeTimer);
  pauseReplay(); research.dispose(); paper.stop(); disposed = true; ++generation;
  closeTransport(); clearTimeout(cloudSaveTimer); cloudSettings.dispose();
  cloudAlarms?.dispose();
  try { publicStudies?.dispose(); } catch {}
  clearSyncTimers(); window.removeEventListener('message', onSyncMessage);
  window.removeEventListener('storage', onChartTimeZoneStorage);
  drawings.dispose(); watchlist.dispose(); sessionBoxes.dispose(); chartNews?.dispose(); observer.disconnect(); chart.remove();
}
window.addEventListener('pagehide', dispose, { once: true });
initChartTradeTools({
  embedded: isEmbed,
  getContext: () => ({ symbol, price: displayedMarket?.symbol === symbol ? history.at(-1)?.close : null }),
});
window.addEventListener('pageshow', e => { if (e.persisted) location.reload(); });
window.addEventListener('online', () => { if (!disposed&&!replayMode) loadMarket(); });
window.addEventListener('offline', () => { connection('İnternet bağlantısı yok · fiyat güncel değil', 'error'); });
// Yalnızca ?debug=1 ile açılan, arayüzü etkilemeyen teşhis kancası.
if (new URLSearchParams(location.search).has('debug')) {
  window.__alfaDebug = { chart, candles, line, drawings, watchlist, indicators, mtf, sessionLevels, sessionBoxes, marketStructure, fvg, studiesUI, publicStudies, paper, research, chartNews,
    scripts: scriptState, rightPanel,
    get customScriptSeries() { return customScriptSeries.length; },
    get customScriptLevels() { return customScriptPriceLines.length; },
    get multiChart() { return multiChart; },
    get multiState() { return structuredClone(multiChart?.state || {}); },
    get sync() { return { session: syncSession, paneId: syncPaneId, instance: syncInstance, ready: syncReady, seq: syncGate?.seq || 0, lastAppliedSync }; },
    get mainSync() { return multiChart?.syncState || null; },
    sendSync: (type, payload) => syncGate?.send(type, payload, { force: true }) || null,
    applyMainSync, getMainSyncState,
    get replayClock(){return replayEngine?.clock;}, get replayBusy() { return replayBusy; },
    get replayPlaying() { return replayPlaying; }, get replayTimeframe() { return replayEngine?.timeframe; },
    get replayIndex() { return replayIndex; },
    get loadingOlder() { return loadingOlder; }, get history() { return history; },
    get interval() { return interval; }, get symbol() { return symbol; },
    get viewConfig() { return { ...viewConfig }; }, get cursorMode() { return cursorMode; }, setCursorMode(mode) { applyCursorMode(mode); }, get historyCache() { return marketHistoryCache; },
    get studyContext() { return studyContext ? { ...studyContext } : null; }, rememberStudies, loadStudiesFor,
    resetChartView, openChartSettingsModal, handleChartAction,
    share: {
      capabilities: detectShareCapabilities,
      actions: SHARE_ACTIONS,
      sync: syncShareCapabilities,
      branding: SHARE_BRANDING,
      displayName: () => shareDisplayName(),
      buildScreenshot: () => buildChartScreenshotCanvas(),
      get lastCreated() { return lastChartShare ? { id: lastChartShare.id, url: lastChartShare.url } : null; },
      get snapshot() { return sharedChartSnapshot; },
      openDialog: openChartShareDialog,
      create: createChartShare,
      restore: restoreSharedChart
    },
    get ready() { return ['live', 'quote'].includes($('connection').dataset.state); } };
}
function pickReplayStart(tester = false) {
  replayPicking = tester ? 'tester' : 'replay';
  drawings.cancel();
  connection('Replay: başlangıç mumuna tıklayın · Escape iptal','replay');
}
$('replay-toggle').addEventListener('click', () => {
  if (replayMode) { exitReplay(); return; }
  const modal=openModal(`<h3>Bar Replay</h3>
    <p>Son 200 onaylanmış mumdan doğrudan başlayabilir veya kendi başlangıç mumunu seçebilirsin. Tarih/saat UTC’dir.</p>
    <button id="replay-quick-start" class="apply">200 mum geriden başlat</button>
    <button id="replay-pick">Grafikten mum seç</button>
    <label>Tarih/saat gir (UTC) <input id="replay-date" type="datetime-local"></label>
    <button id="replay-date-start">Tarihten başlat</button>
    <h4>Kayıtlı oturumlar (bu kullanıcı)</h4><div id="replay-saved"></div>
    <button id="replay-cancel">Kapat</button>`);
  modal.box.querySelector('#replay-cancel').onclick=modal.close;
  modal.box.querySelector('#replay-quick-start').onclick=()=>{modal.close();startQuickReplay();};
  modal.box.querySelector('#replay-pick').onclick=()=>{
    modal.close();pickReplayStart();
  };
  modal.box.querySelector('#replay-date-start').onclick=()=>{
    const value=modal.box.querySelector('#replay-date').value;
    if(!value)return;
    const target=Date.parse(value+'Z')/1000;
    modal.close();enterReplay({target});
  };
  const prefix='alfa-replay-session:v1:'+currentUserKey()+':';
  try {for(const key of Object.keys(localStorage).filter(k=>k.startsWith(prefix))){
    const session=JSON.parse(localStorage.getItem(key));
    const button=document.createElement('button');
    button.textContent=session.symbol+' '+session.timeframe+' · '+new Date(session.currentTime*1000).toISOString();
    button.onclick=()=>{modal.close();enterReplay({session});};
    modal.box.querySelector('#replay-saved').append(button);
  }}catch{connection('Kayıtlı replay okunamadı','error');}
});
chart.subscribeClick(param=>{
  if(!replayPicking || !Number.isFinite(param.time))return;
  const tester = replayPicking === 'tester';
  replayPicking=false;enterReplay({target:param.time,tester});
});
document.addEventListener('keydown',event=>{if(event.key==='Escape')replayPicking=false;});
$('replay-play').addEventListener('click', playReplay);
$('replay-pause').addEventListener('click', pauseReplay);
$('replay-prev').addEventListener('click', () => stepReplay(-1));
$('replay-next').addEventListener('click', () => stepReplay(1));
$('replay-timeline')?.addEventListener('input', () => {
  if (!replayMode || !replayEngine) return;
  pauseReplay();
  try { replayEngine.seek(Number($('replay-timeline').value)); } catch {}
  applyReplaySlice();
  withSyncApply(() => chart.timeScale().setVisibleLogicalRange({from:Math.max(0,replayIndex-100),to:replayIndex+8}));
});
$('replay-restart').addEventListener('click', restartReplay);
$('replay-exit').addEventListener('click', exitReplay);
$('replay-more')?.addEventListener('click', () => {
  const open = document.body.classList.toggle('replay-more-open');
  $('replay-more').setAttribute('aria-expanded', String(open));
});
$('paper-toggle').addEventListener('click',()=>paper.toggle());
$('research-toggle').addEventListener('click',()=>research.toggle());
$('replay-speed').addEventListener('change',()=>{ const playing=replayPlaying;pauseReplay();if(playing)playReplay(); });
$('replay-save').addEventListener('click',()=>{
  if(!replayMode)return;
  if(paper.ownerId!==currentUserKey()){connection('Hesap değişti; önce Replay oturumunu durdurun','error');return;}
  try{
    const session={...replayEngine.serialize(),id:drawings.context.owner,speed:Number($('replay-speed').value),drawings:drawings.history.doc,indicators:indicators.toJSON(),mtfConfig:mtf.config,mtfEnabled:!!mtf.enabled,paper:paper.serialize()};
    localStorage.setItem('alfa-replay-session:v1:'+currentUserKey()+':'+symbol+':'+interval,JSON.stringify(session));
    const lowerWindows=[...paper.lab.excursions.cache].map(([key,bars])=>({timeframe:key.split(':')[1],bars}));
    research.capture(currentUserKey(),session,{bars:replayEngine.snapshot(),lowerWindows,watermark:paper.lab.doc.maxObservedClock});
    connection('Replay oturumu yerelde kaydedildi','replay');
  }catch{connection('Replay oturumu kaydedilemedi','error');}
});
$('goto-date-btn').addEventListener('click', async () => {
  const v = $('goto-date').value;
  if (!v) return;
  if(replayMode){connection('Önce mevcut replay oturumunu durdurun','error');return;}
  await navigateHistory({ target: Date.parse(v + 'Z') / 1000 });
});
$('range-apply')?.addEventListener('click', async () => {
  const from = $('range-from')?.value || '';
  const to = $('range-to')?.value || '';
  if (!from && !to) return;
  if (replayMode) { connection('?nce mevcut replay oturumunu durdurun', 'error'); return; }
  if (from) await navigateHistory({ target: Date.parse(from + 'T00:00:00Z') / 1000 });
  if (!history.length) return;
  const fromTs = from ? Date.parse(from + 'T00:00:00Z') / 1000 : history[0]?.time;
  const toTs = to ? Date.parse(to + 'T23:59:59Z') / 1000 : history.at(-1)?.time;
  if (!Number.isFinite(fromTs) || !Number.isFinite(toTs) || toTs <= fromTs) { connection('Ge?erli bir tarih aral??? se?in', 'error'); return; }
  withSyncApply(() => chart.timeScale().setVisibleRange({ from: fromTs, to: toTs }));
  document.querySelectorAll('[data-range]').forEach(x => x.setAttribute('aria-pressed', 'false'));
  saveViewport(true);
  connection('Tarih aral??? uyguland?', 'live');
});


async function navigateHistory({ target = null, duration = null, all = false } = {}) {
  if (replayMode || !history.length || (target != null && !Number.isFinite(target))) return false;
  const ticket = ++historyNavigation, stamp = generation, owner = currentUserKey();
  const valid = () => ticket === historyNavigation && stamp === generation && owner === currentUserKey() && !replayMode && !disposed;
  const end = history.at(-1).time;
  if (duration != null) target = end - duration;
  if (target != null && target > end) { connection('Seçilen tarih son mumdan ileride', 'error'); return false; }
  // Bound each user action. A partial provider response is never labelled "all".
  let complete = false;
  for (let page = 0; page < 512 && valid(); page++) {
    if (!all && history[0].time <= target) { complete = true; break; }
    const first = history[0].time;
    const edge = `${symbol}|${interval}|${first}`;
    if (exhaustedHistoryEdges.has(edge)) { complete = all; break; }
    await requestOlderHistory();
    if (!valid()) return false;
    if (history[0].time === first) {
      complete = all && exhaustedHistoryEdges.has(edge);
      break;
    }
  }
  if (!valid()) return false;
  if (!complete) {
    connection('İstenen geçmiş aralığı tamamlanamadı · görünüm korundu; yeniden deneyebilirsiniz', 'error');
    return false;
  }
  withSyncApply(() => {
    // The default half-pixel minimum silently clips long presets on narrow plots.
    if (all || duration != null) {
      const scale = chart.timeScale();
      const first = all ? 0 : history.findIndex(bar => bar.time >= target);
      const spacing = scale.width() / (history.length - first + 16);
      if (spacing > 0 && spacing < scale.options().minBarSpacing) {
        scale.applyOptions({ minBarSpacing: spacing });
      }
    }
    if (all || duration != null) chart.timeScale().setVisibleRange({ from: all ? history[0].time : target, to: end });
    else {
      const index = history.findIndex(bar => bar.time >= target);
      const range = chart.timeScale().getVisibleLogicalRange();
      const half = Math.max(5, ((range?.to ?? 100) - (range?.from ?? 0)) / 2);
      chart.timeScale().setVisibleLogicalRange({ from: index - half, to: index + half });
    }
  });
  connection(all ? 'Tümü · sağlayıcının mevcut geçmişi yüklendi' : 'Tarih aralığı yüklendi', 'live');
  return true;
}

// ---------- UI: indicator manager, settings, MTF settings, persistence ----------
function currentUserKey() {
  try {
    const raw = sessionStorage.getItem(AUTH_KEY) || localStorage.getItem(AUTH_KEY)
      || sessionStorage.getItem(LEGACY_AUTH_KEY) || localStorage.getItem(LEGACY_AUTH_KEY);
    const j = raw ? JSON.parse(raw) : null;
    return (j && j.user && j.user.id) || 'guest';
  } catch { return 'guest'; }
}
function layoutKey() { return 'alfa-chart-layout:v1:' + currentUserKey() + ':' + symbol + ':' + interval; }
let cloudRevision = 0;
const cloudConflicts = new Set();
const conflictContext = (owner, ref, tf) => JSON.stringify([owner, ref, tf]);
let cloudSaveTimer = null;
function overlayConfigs() {
  return {
    mtf: mtf.config,
    sessionLevels: sessionLevels.config, sessionBoxes: sessionBoxes.config,
    marketStructure: marketStructure.config, fvg: fvg.config, publicStudies: publicStudies.toJSON()
  };
}
function layoutSettings() {
  return structuredClone({
    chartType: type, logScale, autoScale, priceScaleMode, invertScale, view: viewConfig, indicators: indicators.toJSON(),
    ...overlayConfigs(), studies: studiesUI.toJSON()
  });
}
function allowedOverlayIds() { return new Set(Object.keys(studiesUI?.state || {})); }
const WORKSPACE_STUDIES = 'ALFA:WORKSPACE';
function currentStudyBundle() {
  return { version: 1, indicators: indicators.toJSON(), overlays: studiesUI.toJSON(), configs: isEmbed ? undefined : overlayConfigs() };
}
function rememberStudies() {
  if (replayMode || !studyContext?.loaded || !studiesUI) return;
  writeStudyBundle(localStorage, studyContext.owner, isEmbed ? (paneStudyRef || studyContext.symbol) : WORKSPACE_STUDIES, currentStudyBundle());
}
function storedLayout(key) {
  try {
    const raw = JSON.parse(localStorage.getItem(key) || 'null');
    if (Array.isArray(raw)) return { indicators: raw };
    return raw && typeof raw === 'object' ? raw : null;
  } catch { return null; }
}
function legacyLayoutsFor(ref, tf) {
  const owner = currentUserKey(), prefix = `alfa-chart-layout:v1:${owner}:${ref}:`, current = prefix + tf, out = [];
  const primary = storedLayout(current);
  if (primary) out.push(primary);
  try {
    for (const key of Object.keys(localStorage)) if (key.startsWith(prefix) && key !== current) {
      const layout = storedLayout(key);
      if (layout) out.push(layout);
    }
  } catch {}
  const oldIndicators = storedLayout('alfa-ind:v1:' + ref);
  if (oldIndicators) out.push(oldIndicators);
  return out;
}
function loadStudiesFor(owner, ref, layouts = legacyLayoutsFor(ref, interval), fallback = null) {
  const allowed = allowedOverlayIds(), initial = defaultStudyState();
  try { initial.sessions.added = !!localStorage.getItem('alfa-sb:v1') && Object.values(sessionBoxes.config.enabled).some(Boolean); } catch {}
  if (!isEmbed) {
    if (fallback) return fallback;
    const workspace = readStudyBundle(localStorage, owner, WORKSPACE_STUDIES, allowed);
    if (workspace.found) return workspace.bundle;
  }
  // Panes read their own pane-keyed bundle first; the per-symbol bundle only
  // seeds a pane that has never saved (existing setups keep their studies).
  const paneBundle = paneStudyRef ? readStudyBundle(localStorage, owner, paneStudyRef, allowed) : null;
  return resolveStudyBundle({
    current: paneBundle?.found ? paneBundle : readStudyBundle(localStorage, owner, ref, allowed),
    legacyLayouts: layouts,
    defaults: { indicators: [], overlays: initial },
    allowedOverlays: allowed
  });
}
function applyStudiesBundle(bundle, owner, ref) {
  indicators.fromJSON(bundle.indicators);
  studiesUI.apply(bundle.overlays);
  studiesUI.sync();
  studyContext = { owner, symbol: ref, loaded: true };
}
function defaultChartTimeZone() {
  return 'Europe/Istanbul';
}
function applyChartTimeZone(value, persist = false) {
  chartTimeZone = normalizeChartTimeZone(value);
  chartTimeFormats = createChartTimeFormatters(chartTimeZone);
  const kinds = {
    [TickMarkType.Year]: 'year', [TickMarkType.Month]: 'month', [TickMarkType.DayOfMonth]: 'day',
    [TickMarkType.Time]: 'time', [TickMarkType.TimeWithSeconds]: 'seconds'
  };
  // Only the library's label formatters change. Never offset series data or
  // drawing epochs, refetch candles, fit the view or change replay/session time.
  chart.applyOptions({
    localization: { timeFormatter: time => chartTimeFormats.dateTime(time) },
    timeScale: { tickMarkFormatter: (time, kind) => chartTimeFormats.tickMark(time, kinds[kind]) }
  });
  queueFutureTicks();
  const label = CHART_TIME_ZONES[chartTimeZone], button = $('chart-timezone');
  button.textContent = label; button.dataset.timezone = chartTimeZone;
  button.setAttribute('aria-label', 'Grafik saat dilimi: ' + label);
  button.title = `Grafik saat dilimi: ${label} (${chartTimeZone}) · değiştirmek için tıkla`;
  // The phone menu keeps its own copy of the label; refresh it on every apply,
  // not only when the menu was last opened.
  const menuZone = $('menu-timezone-label');
  if (menuZone) menuZone.textContent = label;
  $('menu-timezone')?.setAttribute('aria-label', 'Saat dilimi: ' + label + ' · değiştirmek için tıkla');
  updateQuoteTime(); updateUI();
  const saved = !persist || writeChartTimeZone(currentUserKey(), chartTimeZone);
  if (!saved) {
    connection('Saat dilimi uygulandı; tarayıcı tercihi kaydedilemedi', 'error');
  }
  return saved;
}
function chartTimeZoneOptions() {
  return Object.entries(CHART_TIME_ZONES).map(([value, name]) =>
    `<option value="${value}" ${value === chartTimeZone ? 'selected' : ''}>${name}${value === 'UTC' ? '' : ' · ' + value}</option>`).join('');
}
function openChartTimeZone() {
  const owner = currentUserKey();
  const modal = chartDialog(`<div class="dialog-header"><div><h3>Grafik saat dilimi</h3><p>Yalnızca saat gösterimini değiştirir.</p></div><button id="timezone-close" class="icon-button" aria-label="Kapat">${icon('close')}</button></div>
    <form id="timezone-form" class="chart-settings-form"><label>Saat dilimi<select name="timezone">${chartTimeZoneOptions()}</select></label>
      <p class="menu-note">Yaz/kış saati otomatik uygulanır. Mumlar, çizimler, seans hesapları ve replay tarih girişleri UTC kalır. Tercih bu cihazda hesabına özel saklanır.</p>
      <div class="settings-actions"><button id="timezone-cancel" type="button">Vazgeç</button><button type="submit" class="apply">Uygula</button></div></form>`);
  modal.overlay.setAttribute('aria-label', 'Grafik saat dilimi');
  modal.box.querySelector('#timezone-close').onclick = modal.close;
  modal.box.querySelector('#timezone-cancel').onclick = modal.close;
  modal.box.querySelector('#timezone-form').onsubmit = event => {
    event.preventDefault();
    if (owner !== currentUserKey()) { modal.close(); connection('Hesap değişti; saat dilimini yeniden seçin', 'error'); return; }
    applyChartTimeZone(new FormData(event.currentTarget).get('timezone'), true); modal.close();
  };
}
function onChartTimeZoneStorage(event) {
  if (event.key === chartTimeZoneKey(currentUserKey())) applyChartTimeZone(readChartTimeZone(currentUserKey(), undefined, defaultChartTimeZone()));
}
window.addEventListener('storage', onChartTimeZoneStorage);
function paneViewKey(owner) { return `alfa-pane-view:v1:${owner}:${paneStudyRef}`; }
function saveLayout() {
  if (replayMode) return; // Replay has its own session; never overwrite the live layout.
  rememberStudies();
  // View preferences follow the pane, even when its symbol or interval changes.
  if (isEmbed && paneStudyRef) {
    try {
      localStorage.setItem(paneViewKey(currentUserKey()), JSON.stringify({
        chartType: type, logScale, autoScale, priceScaleMode, invertScale, view: viewConfig
      }));
    } catch { $('drawing-status').textContent = 'Panel görünümü kaydedilemedi'; }
    return;
  }
  const settings = layoutSettings();
  try {
    localStorage.setItem(layoutKey(), JSON.stringify(settings));
  } catch {}
  scheduleCloudSave(settings);
}
function applyPaletteSettings(cfg) {
  if (!cfg || typeof cfg !== 'object') return;
  for (const key of PALETTE_COLORS) if (HEX.test(String(cfg[key] || ''))) palette[key] = String(cfg[key]);
  if (typeof cfg.borderVisible === 'boolean') palette.borderVisible = cfg.borderVisible;
  applyPalette(); persistPalette();
}
function applyPublicStudiesConfig(cfg) { try { publicStudies.applyConfig(cfg); } catch {} }
function applySessionBoxesConfig(cfg) {
  if (!cfg || typeof cfg !== 'object') return;
  sessionBoxes.config = { ...sessionBoxes.defaultConfig(), ...cfg, enabled: { ...sessionBoxes.defaultConfig().enabled, ...(cfg.enabled || {}) } };
  sessionBoxes.buildUI(); sessionBoxes.render();
}
function applyOverlayConfigs(settings) {
  if (settings.mtf) mtf.config = { ...mtf.defaultConfig(), ...settings.mtf };
  if (settings.sessionLevels) sessionLevels.config = { ...sessionLevels.defaultConfig(), ...settings.sessionLevels };
  if (settings.sessionBoxes) applySessionBoxesConfig(settings.sessionBoxes);
  if (settings.marketStructure) marketStructure.config = { ...marketStructure.defaultConfig(), ...settings.marketStructure };
  if (settings.fvg) fvg.config = { ...fvg.defaultConfig(), ...settings.fvg };
  if (settings.publicStudies) applyPublicStudiesConfig(settings.publicStudies);
}
async function loadLayout(reuseWorkspace = false) {
  if(replayMode)return;
  const requestGeneration = generation;
  const requestOwner = currentUserKey();
  cloudRevision = 0;
  // Scale and view options are workspace choices, not per-pair memory: when
  // switching pairs mid-session, a stale layout saved for the incoming pair
  // must not silently flip log/auto scale or the grid/clean view back.
  const carriedView = reuseWorkspace && !isEmbed ? { logScale, autoScale, priceScaleMode, invertScale, view: structuredClone(viewConfig) } : null;
  let localLayout = null, cloudLayout = null;
  try {
    localLayout = JSON.parse(localStorage.getItem(layoutKey()) || 'null');
    const recovery = readSettingsConflict(localStorage, requestOwner, symbol, interval);
    if (recovery) {
      cloudConflicts.add(conflictContext(requestOwner, symbol, interval));
      localLayout = recovery.settings;
    }
    const raw = localLayout;
    if (raw && typeof raw === 'object') {
      if (typeof raw.chartType === 'string') applyChartType(raw.chartType);
      if (typeof raw.logScale === 'boolean') setLogScale(raw.logScale, false);
      if (typeof raw.autoScale === 'boolean') setAutoScale(raw.autoScale, false);
      if (typeof raw.priceScaleMode === 'string') setPriceScaleMode(raw.priceScaleMode, false);
      if (typeof raw.invertScale === 'boolean') setInvertScale(raw.invertScale, false);
      if (raw.view) applyViewSettings(raw.view);
    }
  } catch {}
  if (cloudSettings.isAuthed() && !cloudConflicts.has(conflictContext(requestOwner, symbol, interval))) {
    const cloud = await cloudSettings.load(symbol, interval);
    if(replayMode || requestGeneration !== generation || requestOwner !== currentUserKey())return;
    if (cloud && cloud.settings) {
      const s = cloud.settings; cloudLayout = s;
      if (typeof s.chartType === 'string') applyChartType(s.chartType);
      if (typeof s.logScale === 'boolean') setLogScale(s.logScale, false); if (typeof s.autoScale === 'boolean') setAutoScale(s.autoScale, false);
      if (typeof s.priceScaleMode === 'string') setPriceScaleMode(s.priceScaleMode, false); if (typeof s.invertScale === 'boolean') setInvertScale(s.invertScale, false);
      if (s.view) applyViewSettings(s.view);
      cloudRevision = cloud.revision || 0;
      try { $('drawing-status').textContent = 'Bulut: yüklendi'; } catch {}
    }
  }
  // Pair layouts can supply legacy settings, but cannot undo workspace edits.
  const layouts = [localLayout, cloudLayout].filter(Boolean);
  const carried = reuseWorkspace && studyContext?.loaded && studyContext.owner === requestOwner && studyContext.symbol === symbol
    ? currentStudyBundle() : null;
  const bundle = loadStudiesFor(requestOwner, symbol, layouts, carried);
  const configs = Object.assign({}, ...layouts);
  if (!isEmbed && requestOwner === 'guest' && !bundle.configs?.sessionBoxes) {
    try { if (localStorage.getItem('alfa-sb:v1')) configs.sessionBoxes = sessionBoxes.loadConfig(); } catch {}
  }
  applyOverlayConfigs({ ...configs, ...bundle.configs });
  if (sharedChartSnapshot && !sharedStudiesApplied) {
    applyStudiesBundle({ indicators: sharedChartSnapshot.indicators, overlays: sharedChartSnapshot.studies }, requestOwner, symbol);
    sharedStudiesApplied = true;
  } else {
    applyStudiesBundle(bundle, requestOwner, symbol);
  }
  if (isEmbed && paneStudyRef) {
    let saved;
    try { saved = JSON.parse(localStorage.getItem(paneViewKey(requestOwner))); } catch {}
    if (typeof saved?.chartType === 'string') applyChartType(saved.chartType);
    if (typeof saved?.logScale === 'boolean') setLogScale(saved.logScale, false);
    if (typeof saved?.autoScale === 'boolean') setAutoScale(saved.autoScale, false);
    if (typeof saved?.priceScaleMode === 'string') setPriceScaleMode(saved.priceScaleMode, false);
    if (typeof saved?.invertScale === 'boolean') setInvertScale(saved.invertScale, false);
    if (saved?.view) applyViewSettings(saved.view);
  }
  if (sharedChartSnapshot && !sharedStateApplied) {
    applyChartType(sharedChartSnapshot.chartType);
    applyViewSettings(sharedChartSnapshot.view || {});
    sharedStateApplied = true;
  }
  if (carriedView) {
    setLogScale(carriedView.logScale, false);
    setAutoScale(carriedView.autoScale, false);
    if (carriedView.priceScaleMode) setPriceScaleMode(carriedView.priceScaleMode, false);
    if (typeof carriedView.invertScale === 'boolean') setInvertScale(carriedView.invertScale, false);
    applyViewSettings(carriedView.view);
  }
  if (cloudConflicts.has(conflictContext(requestOwner, symbol, interval))) {
    $('drawing-status').textContent = 'Bulut çakışması · yerel kayıt korundu; bulut yazımı durduruldu';
  }
  updateCloudConflictControl();
  if (isMobile && !isEmbed && mobilePairReset?.symbol === symbol) {
    setAutoScale(true, false);
    chart.priceScale('right').applyOptions({ autoScale: true, scaleMargins: { top: .12, bottom: .22 } });
  }
}
function updateCloudConflictControl() {
  const button = $('cloud-conflict');
  if (button) button.hidden = !cloudConflicts.has(conflictContext(currentUserKey(), symbol, interval));
}
function openSettingsConflict() {
  const owner = currentUserKey(), ref = symbol, tf = interval, stamp = generation;
  const context = conflictContext(owner, ref, tf);
  if (!cloudConflicts.has(context)) return;
  openCloudConflict({
    scope: { owner, symbol: ref, timeframe: tf },
    valid: () => cloudConflicts.has(context) && currentUserKey() === owner && generation === stamp && !replayMode && cloudSettings.user?.id === owner,
    readLocal: layoutSettings,
    load: () => cloudSettings.load(ref, tf),
    save: (settings, revision) => cloudSettings.save(ref, tf, settings, revision),
    archive: settings => {
      try { localStorage.setItem(`alfa-chart-settings-backup:v1:${owner}:${ref}:${tf}:${Date.now()}`, JSON.stringify(settings)); return true; }
      catch { return false; }
    },
    apply: settings => {
      // An explicit conflict resolution also updates the workspace preference.
      localStorage.setItem(layoutKey(), JSON.stringify(settings));
      if (!writeStudyBundle(localStorage, owner, isEmbed ? (paneStudyRef || ref) : WORKSPACE_STUDIES, {
        version: 1, indicators: settings.indicators || [], overlays: settings.studies || defaultStudyState(),
        configs: isEmbed ? undefined : settings
      })) {
        throw Error('Yerel gösterge kaydı yapılamadı; çakışma korundu');
      }
      if (settings.chartType) applyChartType(settings.chartType);
      if (typeof settings.logScale === 'boolean') setLogScale(settings.logScale, false);
      if (typeof settings.autoScale === 'boolean') setAutoScale(settings.autoScale, false);
      if (typeof settings.priceScaleMode === 'string') setPriceScaleMode(settings.priceScaleMode, false);
      if (typeof settings.invertScale === 'boolean') setInvertScale(settings.invertScale, false);
      if (settings.view) applyViewSettings(settings.view);
      if (settings.palette) applyPaletteSettings(settings.palette);
      applyOverlayConfigs(settings);
      applyStudiesBundle({ indicators: settings.indicators || [], overlays: settings.studies || defaultStudyState() }, owner, ref);
    },
    finish: verified => {
      localStorage.setItem(layoutKey(), JSON.stringify(verified.settings));
      // Remove only the conflict marker; original settings and backups are retained.
      localStorage.removeItem(`alfa-chart-settings-conflict:v1:${owner}:${ref}:${tf}`);
      cloudConflicts.delete(context); cloudRevision = verified.revision;
      updateCloudConflictControl();
    },
    onResolved: () => { $('drawing-status').textContent = 'Çakışma çözüldü · seçilen sürüm doğrulandı'; }
  });
}
function scheduleCloudSave(settings = layoutSettings()) {
  if(replayMode)return;
  if (!cloudSettings.isAuthed()) return;
  const requestSymbol = symbol, requestInterval = interval, requestOwner = currentUserKey(), requestGeneration = generation;
  const context = conflictContext(requestOwner, requestSymbol, requestInterval);
  if (cloudConflicts.has(context)) {
    preserveSettingsConflict(localStorage, requestOwner, requestSymbol, requestInterval, settings);
    return;
  }
  const revision = cloudRevision;
  clearTimeout(cloudSaveTimer);
  cloudSaveTimer = setTimeout(async () => {
    if(replayMode || cloudSettings.user?.id !== requestOwner || cloudConflicts.has(context))return;
    const res = await cloudSettings.save(requestSymbol, requestInterval, settings, revision);
    if (requestGeneration !== generation || requestOwner !== currentUserKey()) {
      // A late conflict still belongs to its original context, not the newly
      // selected market/account. Preserve that context for its next visit.
      if (res.error && /conflict|unique/i.test(res.error)) {
        cloudConflicts.add(context);
        let kept = settings;
        try { kept = JSON.parse(localStorage.getItem(`alfa-chart-layout:v1:${requestOwner}:${requestSymbol}:${requestInterval}`) || 'null') || settings; } catch {}
        preserveSettingsConflict(localStorage, requestOwner, requestSymbol, requestInterval, kept);
      }
      return;
    }
    if (res.ok) { cloudRevision = res.revision || cloudRevision; try { $('drawing-status').textContent = 'Bulut: kaydedildi'; } catch {} }
    else if (res.error && /conflict|unique/i.test(res.error)) {
      cloudConflicts.add(context);
      // Read the live local state, not the stale snapshot sent 800ms earlier.
      const kept = preserveSettingsConflict(localStorage, requestOwner, requestSymbol, requestInterval, layoutSettings());
      updateCloudConflictControl();
      try { $('drawing-status').textContent = kept
        ? 'Bulut çakışması · yerel kayıt korundu; bulut yazımı durduruldu'
        : 'Bulut çakışması · bulut yazımı durduruldu; yerel yedek kaydedilemedi'; } catch {}
    } else {
      try { $('drawing-status').textContent = res.offline ? 'Çevrimdışı · yerel kayıt' : 'Bulut hatası · yerel kayıt'; } catch {}
    }
  }, 800);
}

function openModal(html, className = '') {
  return chartDialog(html, className);
}

function openIndicatorManager() {
  if (multiChart?.active) return multiChart.sendActive({ action: 'indicators' });
  studiesUI.open();
}

function openIndicatorSettings(item) {
  studiesUI.openSettings(item.id);
}

function openMtfSettings() {
  studiesUI.openSettings('mtf');
}

// wire buttons
$('indicators-manage').addEventListener('click', openIndicatorManager);

// Restore this market's layout only while its drawing/account context is current.
const originalOpenMarket = drawings.openMarket.bind(drawings);
drawings.openMarket = async (nextSymbol, force, reuseWorkspace) => {
  if(replayMode)exitReplay();
  if(replayMode)return;
  const stamp = generation;
  await originalOpenMarket(nextSymbol, force);
  if (disposed || replayMode || generation !== stamp || drawings.market !== nextSymbol || symbol !== nextSymbol) return;
  await loadLayout(reuseWorkspace);
  try { indicators.updateAll(seriesBars); } catch {}
  try { sessionLevels.render(); } catch {}
  try { marketStructure.render(); } catch {}
  try { fvg.render(); } catch {}
  try { mtf.render(); } catch {}
};

// persist on changes
window.addEventListener('beforeunload', saveLayout);
window.openIndicatorManager = openIndicatorManager;
window.openIndicatorSettings = openIndicatorSettings;
window.openMtfSettings = openMtfSettings;

// Keep laboratory actions out of the indicator catalogue.
document.addEventListener('pointerdown', e => {
  document.querySelectorAll('.workspace-menu[open]').forEach(menu => {
    if (!menu.contains(e.target)) menu.open = false;
  });
});
document.querySelectorAll('.workspace-menu').forEach(menu => menu.addEventListener('click', e => {
  if (e.target.closest('button') && !e.target.closest('.nested-menu') && !e.target.closest('#session-boxes-tools')) menu.open = false;
}));
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') document.querySelectorAll('.workspace-menu[open]').forEach(menu => { menu.open = false; menu.querySelector('summary').focus(); });
  if (e.target.closest('input,textarea,select,[contenteditable=true]') || document.querySelector('dialog[open]')) return;
  if (e.altKey && e.key.toLowerCase() === 'i') { e.preventDefault(); openIndicatorManager(); }
});
$('tester-open').addEventListener('click', () => {
  if (replayMode) { paper.filter = 'tester'; paper.root.hidden = false; paper.update(); return; }
  const modal = openModal(`<div class="dialog-header"><div><h3>Strateji testleri</h3><p>Geçmiş veride, geleceği görmeden test et.</p></div><button id="tester-close" class="icon-button" aria-label="Kapat">${icon('close')}</button></div>
    <p style="line-height:1.8;color:#99aac5">İşlem günlüğü, performans ölçümleri ve strateji laboratuvarı Replay oturumunda kullanılır. Son 200 onaylanmış mumla teste başlayabilir veya kendi başlangıç mumunu seçebilirsin.</p>
    <div class="settings-actions"><button id="tester-replay" class="apply">Backtest'i başlat</button><button id="tester-pick">Mumdan başlat</button></div>`);
  modal.box.querySelector('#tester-close').onclick = modal.close;
  modal.box.querySelector('#tester-replay').onclick = () => { modal.close(); startQuickReplay({ tester: true }); };
  modal.box.querySelector('#tester-pick').onclick = () => { modal.close(); pickReplayStart(true); };
});
document.querySelectorAll('[data-range]').forEach(b => b.addEventListener('click', async () => {
  if (!history.length) return;
  const ok = await navigateHistory(b.dataset.range === 'all' ? { all: true } : { duration: Number(b.dataset.range) });
  if (ok) {
    document.querySelectorAll('[data-range]').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.range === b.dataset.range)));
    saveViewport(true);
  }
}));
function persistViewConfig() {
  if (isEmbed && paneStudyRef) return;
  try { localStorage.setItem('alfa-chart-view:v1', JSON.stringify(viewConfig)); } catch {}
}
function applyViewConfig() {
  applyPalette();
  if (indicators.axisLabels !== viewConfig.axisLabels) {
    indicators.axisLabels = viewConfig.axisLabels; indicators.renderAll();
  }
  for (const manager of [sessionLevels, marketStructure]) {
    manager.axisLabels = viewConfig.axisLabels; manager.render();
  }
  studiesUI.setClean(viewConfig.clean);
  $('view-grid').checked = viewConfig.grid;
  $('view-axis-labels').checked = viewConfig.axisLabels;
  $('view-clean').checked = viewConfig.clean;
}
function applyViewSettings(settings) {
  if (!settings || typeof settings !== 'object') return;
  for (const key of Object.keys(viewConfig)) if (typeof settings[key] === 'boolean') viewConfig[key] = settings[key];
  applyViewConfig();
}
function setViewOption(key, value, persist = true) {
  if (!Object.hasOwn(viewConfig, key)) return;
  viewConfig[key] = !!value;
  applyViewConfig();
  if (persist) { persistViewConfig(); saveLayout(); }
}
function resetChartView() {
  chart.priceScale('right').applyOptions({ autoScale: true, scaleMargins: { top: .12, bottom: .22 } });
  if (history.length) {
    const count = isMobile ? 60 : 130;
    chart.timeScale().setVisibleLogicalRange({ from: Math.max(0, history.length - count), to: history.length + 18 });
  }
  setAutoScale(true, false);
  setPriceScaleMode('normal', false);
  setInvertScale(false, false);
  viewConfig = { ...DEFAULT_VIEW_CONFIG };
  applyViewConfig(); persistViewConfig(); saveLayout(); clearViewport();
  connection('Grafik görünümü sıfırlandı', 'ok');
}
// TradingView-style settings: a left tab rail switches the fieldset panels
// instead of one long scroll. Hidden panels still submit (FormData includes
// display:none controls), so Apply keeps reading every section.
function makeSettingsTabs(container) {
  if (!container || container.classList.contains('settings-tabbed')) return;
  const panels = [...container.querySelectorAll(':scope > fieldset')];
  if (panels.length < 2) return;
  container.classList.add('settings-tabbed');
  const nav = document.createElement('div');
  nav.className = 'settings-tablist'; nav.setAttribute('role', 'tablist'); nav.setAttribute('aria-label', 'Ayar bölümleri');
  panels.forEach((panel, i) => {
    const legend = panel.querySelector(':scope > legend')?.textContent.trim() || `Bölüm ${i + 1}`;
    const tab = document.createElement('button');
    tab.type = 'button'; tab.className = 'settings-tab'; tab.setAttribute('role', 'tab');
    tab.textContent = legend; tab.dataset.settingsTab = legend;
    tab.setAttribute('aria-selected', String(i === 0));
    panel.classList.add('settings-tab-panel');
    panel.hidden = i !== 0;
    tab.onclick = () => {
      for (const p of panels) p.hidden = p !== panel;
      nav.querySelectorAll('.settings-tab').forEach(b => b.setAttribute('aria-selected', String(b === tab)));
    };
    nav.append(tab);
  });
  container.prepend(nav);
}
function openChartSettingsModal() {
  if (multiChart?.active) return multiChart.sendActive({ action: 'settings' });
  const owner = currentUserKey();
  const intervalOptions = Object.entries(TIMEFRAMES).map(([label, value]) =>
    `<option value="${value}" ${value === interval ? 'selected' : ''}>${label} · ${value}</option>`).join('');
  const typeOptions = [...$('chart-type').options].map(o =>
    `<option value="${o.value}" ${o.value === type ? 'selected' : ''}>${o.textContent}</option>`).join('');
  const modal = openModal(`<div class="dialog-header"><div><h3>Grafik ayarları</h3><p>Görünüm, ölçek ve piyasa ayarları</p></div><button id="chart-settings-close" class="icon-button" aria-label="Kapat">${icon('close')}</button></div>
    <form id="chart-settings-form" class="chart-settings-form">
      <fieldset><legend>GRAFİK</legend><div class="setting-grid">
        <label>Zaman dilimi<select name="interval">${intervalOptions}</select></label>
        <label>Grafik türü<select name="type">${typeOptions}</select></label>
        <label>Saat dilimi<select name="timezone">${chartTimeZoneOptions()}</select></label>
      </div><small>Saat dilimi yalnızca gösterimi değiştirir; çizim koordinatları, seanslar ve replay tarih girişleri UTC kalır.</small></fieldset>
      <fieldset><legend>GÖRÜNÜM</legend>
        <label><input type="checkbox" name="grid" ${viewConfig.grid ? 'checked' : ''}> Izgara çizgileri</label>
        <label><input type="checkbox" name="axisLabels" ${viewConfig.axisLabels ? 'checked' : ''}> Fiyat ekseni etiketleri</label>
        <label><input type="checkbox" name="clean" ${viewConfig.clean ? 'checked' : ''}> Sade mod · indikatörleri geçici gizle</label>
      </fieldset>
      <fieldset><legend>MUM / RENKLER</legend>${paletteFields()}
        <small>Sağ tık menüsündeki “Mum ve zemin renkleri…” ile aynı ayarlar.</small>
      </fieldset>
      <fieldset><legend>ÖLÇEK</legend>
        <label><input type="checkbox" name="logScale" ${logScale ? 'checked' : ''}> Logaritmik fiyat ölçeği</label>
        <label><input type="checkbox" name="autoScale" ${autoScale ? 'checked' : ''}> Otomatik fiyat ölçeği</label>
      </fieldset>
      <div class="settings-actions"><button id="chart-settings-reset" type="button">Görünümü sıfırla</button><button id="chart-settings-cancel" type="button">Vazgeç</button><button class="apply" type="submit">Uygula</button></div>
    </form>`);
  const box = modal.box;
  makeSettingsTabs(box.querySelector('#chart-settings-form'));
  box.querySelector('#chart-settings-close').onclick = modal.close;
  box.querySelector('#chart-settings-cancel').onclick = modal.close;
  box.querySelector('#chart-settings-reset').onclick = () => { modal.close(); handleChartAction('reset-view'); };
  box.querySelector('#chart-settings-form').addEventListener('submit', event => {
    event.preventDefault();
    if (owner !== currentUserKey()) { modal.close(); connection('Hesap değişti; grafik ayarlarını yeniden açın', 'error'); return; }
    const beforeView = JSON.stringify({ type, logScale, autoScale, viewConfig, palette });
    const data = new FormData(event.currentTarget);
    const nextInterval = String(data.get('interval'));
    const intervalChanged = Object.values(TIMEFRAMES).includes(nextInterval) && nextInterval !== interval;
    if (intervalChanged) interval = nextInterval;
    applyChartType(String(data.get('type')));
    if (data.has('logScale') !== logScale) setLogScale(data.has('logScale'), false);
    applyViewSettings({ grid: data.has('grid'), axisLabels: data.has('axisLabels'), clean: data.has('clean') });
    applyPaletteForm(data);
    setAutoScale(data.has('autoScale'), false);
    const timeZoneSaved = applyChartTimeZone(data.get('timezone'), true);
    persistViewConfig(); saveLayout(); modal.close();
    if (intervalChanged) loadMarket();
    else {
      if (beforeView !== JSON.stringify({ type, logScale, autoScale, viewConfig, palette })) chart.timeScale().fitContent();
      if (timeZoneSaved) connection('Grafik ayarları uygulandı', 'ok');
    }
  });
}
function openAllSettingsModal() {
  const viewCheck = (key, label) => `<label><input type="checkbox" data-all-view="${key}" ${viewConfig[key] ? 'checked' : ''}>${label}</label>`;
  const layouts = [1, 2, 3, 4, 6, 9, 12, 16];
  const modal = openModal(`<div id="settings-all" class="all-settings-dialog">
    <div class="dialog-header"><div><h3>Tüm ayarlar</h3><p>Grafik, renkler, çalışma alanı, indikatörler ve paylaşım</p></div><button id="settings-all-close" class="icon-button" aria-label="Kapat">${icon('close')}</button></div>
    <div class="all-settings-grid">
      <fieldset><legend>GRAFİK</legend>
        <p>Mum türü, zaman dilimi, saat dilimi ve ölçek.</p>
        <button type="button" data-all-action="chart">Grafik ayarlarını aç</button>
      </fieldset>
      <fieldset><legend>RENKLER</legend>
        <p>Mum, zemin ve palet ayarları global olarak saklanır.</p>
        <button type="button" data-all-action="colors">Mum ve zemin renkleri</button>
      </fieldset>
      <fieldset><legend>GÖRÜNÜM</legend>
        ${viewCheck('grid', 'Izgara çizgileri')}
        ${viewCheck('axisLabels', 'Fiyat ekseni etiketleri')}
        ${viewCheck('clean', 'Sade mod')}
        <label><input type="checkbox" data-all-scale="logScale" ${logScale ? 'checked' : ''}>Logaritmik ölçek</label>
        <label><input type="checkbox" data-all-scale="autoScale" ${autoScale ? 'checked' : ''}>Otomatik ölçek</label>
      </fieldset>
      <fieldset><legend>ÇOKLU GRAFİK</legend>
        <p>Çalışma alanı düzeni; her panel kendi sembol ve zaman dilimini korur.</p>
        <div class="all-layouts">${layouts.map(count => `<button type="button" data-all-layout="${count}">${count}</button>`).join('')}</div>
      </fieldset>
      <fieldset><legend>İNDİKATÖRLER</legend>
        <p>Hazır göstergeler, özel script'ler ve panel düzeni.</p>
        <button type="button" data-all-action="indicators">İndikatörleri yönet</button>
      </fieldset>
      <fieldset><legend>ALARMLAR</legend>
        <p>Fiyat koşulları, ses ve bildirim kanalları.</p>
        <button type="button" data-all-action="alarms">Alarmları aç</button>
      </fieldset>
      <fieldset><legend>REPLAY & TEST</legend>
        <p>Son 200 onaylanmış mumdan replay veya backtest başlat.</p>
        <button type="button" data-all-action="replay">Replay başlat</button>
        <button type="button" data-all-action="tester">Backtest başlat</button>
      </fieldset>
      <fieldset><legend>PAYLAŞIM</legend>
        <p>Görüntü, bağlantı ve grafik meta verisi.</p>
        <button type="button" data-all-action="share">Fotoğraf / bağlantı</button>
      </fieldset>
      <fieldset><legend>SCRIPT EDITOR</legend>
        <p>Güvenli kum havuzunda JavaScript / benzeri API ile özel gösterge.</p>
        <button type="button" data-all-action="script">Script düzenleyicisini aç</button>
      </fieldset>
    </div>
    <div class="settings-actions"><button id="settings-all-done" class="apply">Tamam</button></div>
  </div>`, 'all-settings-dialog');
  const box = modal.box;
  makeSettingsTabs(box.querySelector('.all-settings-grid'));
  const closeThen = action => () => { modal.close(); queueMicrotask(action); };
  box.querySelector('#settings-all-close').onclick = modal.close;
  box.querySelector('#settings-all-done').onclick = modal.close;
  box.querySelector('[data-all-action="chart"]').onclick = closeThen(openChartSettingsModal);
  box.querySelector('[data-all-action="colors"]').onclick = closeThen(openCandleSettingsModal);
  box.querySelector('[data-all-action="indicators"]').onclick = closeThen(openIndicatorManager);
  box.querySelector('[data-all-action="alarms"]').onclick = closeThen(() => $('alarm-toggle')?.click());
  box.querySelector('[data-all-action="replay"]').onclick = closeThen(startQuickReplay);
  box.querySelector('[data-all-action="tester"]').onclick = closeThen(startQuickReplay);
  box.querySelector('[data-all-action="share"]').onclick = closeThen(() => $('screenshot')?.click());
  box.querySelector('[data-all-action="script"]').onclick = closeThen(() => openScriptEditor?.());
  box.querySelectorAll('[data-all-view]').forEach(input => input.onchange = () => setViewOption(input.dataset.allView, input.checked));
  box.querySelectorAll('[data-all-scale]').forEach(input => input.onchange = () => {
    if (input.dataset.allScale === 'logScale') setLogScale(input.checked);
    else setAutoScale(input.checked);
  });
  box.querySelectorAll('[data-all-layout]').forEach(button => button.onclick = closeThen(() => {
    const target = document.querySelector(`.layout-buttons [data-layout="${button.dataset.allLayout}"]`);
    if (target) target.click();
  }));
}
function openCandleSettingsModal() {
  const modal = openModal(`<div class="dialog-header"><div><h3>Mum ve zemin renkleri</h3><p>TradingView tarzı görünüm ayarları · yerel olarak saklanır</p></div><button id="candle-settings-close" class="icon-button" aria-label="Kapat">${icon('close')}</button></div>
    <form id="candle-settings-form" class="chart-settings-form">
      <fieldset><legend>RENKLER</legend>${paletteFields()}</fieldset>
      <div class="settings-actions"><button id="candle-settings-reset" type="button">Varsayılan renkler</button><button id="candle-settings-cancel" type="button">Vazgeç</button><button class="apply" type="submit">Uygula</button></div>
    </form>`);
  const box = modal.box;
  box.querySelector('#candle-settings-close').onclick = modal.close;
  box.querySelector('#candle-settings-cancel').onclick = modal.close;
  box.querySelector('#candle-settings-reset').onclick = () => { resetPalette(); modal.close(); connection('Renkler varsayılana döndü', 'ok'); };
  box.querySelector('#candle-settings-form').addEventListener('submit', event => {
    event.preventDefault(); applyPaletteForm(new FormData(event.currentTarget)); modal.close();
    connection('Mum renkleri uygulandı', 'ok');
  });
}
function handleChartAction(action) {
  if (multiChart?.active && PANE_VIEW_ACTIONS.includes(action)) {
    if (multiChart.state.sync?.view) return multiChart.sendAll({ action });
    return multiChart.sendActive({ action });
  }
  switch (action) {
    case 'watch-add': watchlist?.add(symbol); break;
    case 'reset-view': resetChartView(); break;
    case 'candle-settings': openCandleSettingsModal(); break;
    case 'settings': openChartSettingsModal(); break;
    case 'zoom-in': zoomChartBy(0.72); break;
    case 'zoom-out': zoomChartBy(1.4); break;
    case 'fit':
      if (history.length) chart.timeScale().fitContent();
      saveViewport(true);
      connection('Görünüm ekrana sığdırıldı', 'ok'); break;
    case 'realtime':
      chart.timeScale().scrollToPosition(chart.timeScale().options().rightOffset, false); saveViewport(true);
      connection('Son muma dönüldü', 'ok'); break;
    case 'fullscreen': $('fullscreen').click(); break;
    case 'grid': setViewOption('grid', !viewConfig.grid); break;
    case 'axisLabels': setViewOption('axisLabels', !viewConfig.axisLabels); break;
    case 'clean': setViewOption('clean', !viewConfig.clean); break;
    case 'cursor-cross': applyCursorMode('cross'); break;
    case 'cursor-dot': applyCursorMode('dot'); break;
    case 'cursor-arrow': applyCursorMode('arrow'); break;
    case 'logScale': setLogScale(!logScale); break;
    case 'autoScale':
      setAutoScale(!autoScale);
      connection(autoScale ? 'Otomatik fiyat ölçeği açıldı' : 'Otomatik fiyat ölçeği kapatıldı', 'ok');
      break;
    case 'indicators': openIndicatorManager(); break;
    case 'drawings': drawings.manager.hidden = false; drawings.updatePanel(); break;
    case 'screenshot': downloadChartScreenshot().catch(() => connection('Grafik görüntüsü alınamadı', 'error')); break;
    case 'copy-image': copyChartScreenshot().catch(() => connection('Görüntü kopyalanamadı', 'error')); break;
    case 'copy-link': copyChartLink().catch(() => connection('Bağlantı kopyalanamadı', 'error')); break;
    default: break;
  }
}
$('chart-return-latest').onclick = () => handleChartAction('realtime');
document.querySelectorAll('[data-chart-navigation]').forEach(button => {
  button.addEventListener('click', () => {
    if (button.closest('#mobile-menu-sheet')) closeMobileSheets();
    handleChartAction(button.dataset.chartNavigation);
  });
});
for (const [id, key] of [['view-grid', 'grid'], ['view-axis-labels', 'axisLabels'], ['view-clean', 'clean']]) {
  $(id).addEventListener('change', e => setViewOption(key, e.target.checked));
}
document.addEventListener('keydown', event => {
  if (!event.altKey || event.target.closest('input,textarea,select,[contenteditable=true]') || document.querySelector('dialog[open]')) return;
  const shortcuts = { r: 'reset-view', f: 'fit', l: 'realtime', s: 'settings' };
  const action = shortcuts[event.key.toLowerCase()];
  if (!action) return;
  event.preventDefault(); handleChartAction(action);
});
// Ctrl/Cmd+K opens a searchable action list. Text inputs and open dialogs keep
// their focus; the palette never stacks on top of another modal.
const COMMAND_TOOL_NAMES = { trend: 'Trend çizgisi', ray: 'Işın', horizontal: 'Yatay çizgi', vertical: 'Dikey çizgi',
  rectangle: 'Dikdörtgen', brush: 'Fırça', arrow: 'Ok', fibonacci: 'Fibonacci düzeltmesi',
  long: 'Long pozisyon', short: 'Short pozisyon', anchoredVwap: 'Sabitlenmiş VWAP', profile: 'Hacim profili',
  ruler: 'Ölçüm cetveli', text: 'Metin', label: 'Etiket' };
function chartCommands() {
  const out = [], add = (label, keywords, run, hint = '') => out.push({ label, keywords, run, hint });
  for (const [label, value] of Object.entries(TIMEFRAMES)) add(`Zaman dilimi: ${label}`, `timeframe interval ${value}`, () => {
    if (multiChart?.active) chooseInterval(value);
    else if (value !== interval) { interval = value; loadMarket(); saveLayout(); }
  }, value);
  for (const [value, label] of Object.entries(CHART_TYPE_LABELS)) add(`Grafik türü: ${label}`, `chart type ${value}`, () => applyChartType(value));
  for (const [label, range] of [['Son 1 gün', '86400'], ['Son 5 gün', '432000'], ['Son 1 ay', '2592000'], ['Son 3 ay', '7776000'], ['Tüm geçmiş', 'all']])
    add(`Aralık: ${label}`, `range ${range}`, () => document.querySelector(`#range-menu [data-range="${range}"]`)?.click());
  add('Fiyat ölçeği: Normal', 'price scale normal', () => setPriceScaleMode('normal'));
  add('Fiyat ölçeği: Yüzde', 'price scale percent', () => setPriceScaleMode('percent'));
  add("Fiyat ölçeği: 100'e endeksle", 'price scale indexed', () => setPriceScaleMode('indexed'));
  add('Fiyat ölçeği: Logaritmik', 'price scale log', () => setLogScale(true));
  add('Ters fiyat ölçeği: Aç / kapat', 'invert price scale', () => setInvertScale(!invertScale));
  add('Otomatik fiyat ölçeği: Aç / kapat', 'auto scale', () => setAutoScale(!autoScale));
  for (const [label, key] of [['Izgara çizgileri', 'grid'], ['Fiyat ekseni etiketleri', 'axisLabels'], ['Sade mod', 'clean']])
    add(`${label}: Aç / kapat`, `view ${key}`, () => setViewOption(key, !viewConfig[key]));
  for (const [label, keywords, id] of [
    ['Gösterge ekle / yönet', 'indicator studies', 'indicators-manage'],
    ['Alarm kur', 'alarm alert', 'alarm-toggle'],
    ['Bar Replay', 'replay', 'replay-toggle'],
    ['Çoklu grafik', 'multi chart layout', 'multi-toggle'],
    ['Grafik ayarları', 'settings chart', 'chart-settings'],
    ['Tüm ayarlar', 'settings all', 'all-settings'],
    ['Klavye kısayolları', 'shortcuts help', 'account-shortcuts'],
    ['Grafik saat dilimi', 'timezone time zone', 'chart-timezone'],
    ['İzleme listesine sembol ekle', 'watchlist symbol', 'watch-add'],
    ['Yeni izleme listesi', 'watchlist list', 'watch-list-add'],
    ['Görünümü sığdır', 'fit view', 'fit'],
    ['Son muma dön', 'live realtime', 'live'],
    ['Tam ekran', 'fullscreen', 'fullscreen'],
  ]) add(label, `${keywords} ${id}`, () => document.getElementById(id)?.click());
  add('Mıknatıs seviyesi: değiştir', 'magnet snap', () => document.getElementById('magnet-toggle')?.click());
  add('Çizimleri gizle / göster', 'drawings hide show', () => document.getElementById('drawings-toggle')?.click());
  add('Ekran görüntüsünü indir', 'screenshot download', () => {
    document.getElementById('screenshot')?.click();
    document.querySelector('#shot-menu [data-shot="download"]')?.click();
  });
  for (const group of TOOL_GROUPS) for (const tool of group.tools) {
    add(`Çizim aracı: ${COMMAND_TOOL_NAMES[tool] || tool}`, `drawing tool ${group.name} ${tool}`, () => drawings.setTool(tool));
  }
  return out;
}
function openCommandPalette() {
  if (document.querySelector('dialog[open]')) return;
  const modal = chartDialog(`<h3 class="sr-only">Komut ara</h3><div class="command-palette">
    <input id="command-input" type="text" placeholder="Komut ara: gösterge, 15m, çizim…" autocomplete="off" spellcheck="false" role="combobox" aria-expanded="true" aria-controls="command-results" aria-autocomplete="list" aria-label="Komut ara">
    <div id="command-results" class="command-results" role="listbox" aria-label="Komutlar"></div>
    <div class="command-hint"><span><kbd>↑</kbd><kbd>↓</kbd> gez</span><span><kbd>Enter</kbd> çalıştır</span><span><kbd>Esc</kbd> kapat</span></div>
  </div>`, 'command-palette-dialog');
  const input = modal.box.querySelector('#command-input'), results = modal.box.querySelector('#command-results');
  const actions = chartCommands();
  let filtered = actions, active = 0;
  const norm = value => String(value || '').toLocaleLowerCase('tr');
  const run = action => { modal.close(); setTimeout(() => { try { action.run(); } catch (e) {} }, 0); };
  const paint = () => {
    results.replaceChildren();
    filtered.forEach((action, i) => {
      const row = document.createElement('div');
      row.id = 'command-option-' + i;
      row.className = 'command-item' + (i === active ? ' on' : '');
      row.setAttribute('role', 'option'); row.setAttribute('aria-selected', String(i === active));
      const label = document.createElement('span'); label.textContent = action.label; row.appendChild(label);
      if (action.hint) { const hint = document.createElement('kbd'); hint.textContent = action.hint; row.appendChild(hint); }
      row.addEventListener('mousedown', event => { event.preventDefault(); run(action); });
      results.appendChild(row);
    });
    if (!filtered.length) { const empty = document.createElement('div'); empty.className = 'command-empty'; empty.textContent = 'Eşleşen komut yok.'; results.appendChild(empty); }
    input.setAttribute('aria-activedescendant', filtered.length ? 'command-option-' + active : '');
    results.querySelector('.command-item.on')?.scrollIntoView({ block: 'nearest' });
  };
  const update = () => {
    const q = norm(input.value);
    filtered = !q ? actions : actions.filter(action => norm(action.label + ' ' + action.keywords).includes(q));
    active = 0; paint();
  };
  input.addEventListener('input', update);
  input.addEventListener('keydown', event => {
    if (event.key === 'ArrowDown') { event.preventDefault(); active = Math.min(active + 1, filtered.length - 1); paint(); }
    else if (event.key === 'ArrowUp') { event.preventDefault(); active = Math.max(active - 1, 0); paint(); }
    else if (event.key === 'Enter') { event.preventDefault(); if (filtered[active]) run(filtered[active]); }
  });
  update();
  input.focus();
}
document.addEventListener('keydown', event => {
  if (!(event.ctrlKey || event.metaKey) || event.altKey || event.key.toLowerCase() !== 'k') return;
  if (event.target.closest('input,textarea,select,[contenteditable=true]') || document.querySelector('dialog[open]')) return;
  event.preventDefault();
  openCommandPalette();
});
// Bare numbers prefer minutes; 4, for example, falls back to the offered 4H.
const TF_SHORTCUTS = Object.freeze({ 1: '1m', 2: '2h', 3: '3m', 4: '4h', 5: '5m', 6: '6h', 12: '12h', 15: '15m',
  30: '30m', 60: '1h', 120: '2h', 240: '4h', 360: '6h', 720: '12h' });
let tfDigitBuffer = '', tfDigitTimer = null;
function setTimeframeFromShortcut(value) {
  tfDigitBuffer = '';
  if (multiChart?.active) return chooseInterval(value);
  if (!Object.values(TIMEFRAMES).includes(value) || value === interval) return;
  interval = value; loadMarket(); saveLayout();
}
function handleTimeframeShortcut(event, allowBareUnit) {
  const key = event.key.toLowerCase();
  if (/^\d$/.test(key)) {
    event.preventDefault(); tfDigitBuffer = (tfDigitBuffer + key).slice(-3);
    clearTimeout(tfDigitTimer);
    tfDigitTimer = setTimeout(() => setTimeframeFromShortcut(TF_SHORTCUTS[tfDigitBuffer]), 850);
    return true;
  }
  if ((tfDigitBuffer && /^[mhdw]$/.test(key)) || (allowBareUnit && /^[dw]$/.test(key))) {
    event.preventDefault(); clearTimeout(tfDigitTimer);
    setTimeframeFromShortcut(TIMEFRAMES[`${tfDigitBuffer || '1'}${key.toUpperCase()}`]);
    return true;
  }
  clearTimeout(tfDigitTimer);
  tfDigitBuffer = '';
  return false;
}
applyViewConfig();
applyChartTimeZone(readChartTimeZone(currentUserKey(), undefined, defaultChartTimeZone()));
if (!isEmbed) {
  try {
    multiChart = initMultiChart({ getSymbol: () => symbol, getInterval: () => interval,
      onActiveChange: pane => {
        paintActiveMarket(pane);
        const doc = pane && document.querySelector(`.multi-cell[data-pane-id="${pane.id}"] iframe`)?.contentDocument;
        const index = isMarketIndexRef(pane?.symbol || symbol);
        paintTypeButton(index ? 'line' : pane ? doc?.getElementById('chart-type')?.value || 'candles' : type, index);
        const tool = pane ? doc?.getElementById('chart')?.dataset.drawingTool || 'cursor' : drawings.tool;
        drawings.toolButtons().forEach(b => b.setAttribute('aria-pressed', String(b.dataset.tool === tool)));
        for (const action of ['undo', 'redo']) {
          const id = 'drawing-' + action;
          $(id).disabled = pane ? doc?.getElementById(id)?.disabled !== false :
            !drawings.ready || !drawings.history[action === 'undo' ? 'past' : 'future'].length;
        }
      },
      setSymbol: next => setActiveSymbol(next), onStatus: connection,
      applyMainSync, getMainSyncState, getOwner: currentUserKey, cloudStore: cloudSettings,
      onWorkspaceStatus: msg => { $('drawing-status').textContent = msg; } });
    const route = payload => {
      if (!multiChart.active) return false;
      multiChart.sendActive(payload);
      return true;
    };
    drawings.hasActivePane = () => !!multiChart.active;
    drawings.routeTool = tool => route({ action: 'tool', tool });
    drawings.routeHistory = action => route({ action });
    for (const action of ['undo', 'redo']) {
      $('drawing-' + action).addEventListener('click', e => {
        if (route({ action })) e.stopImmediatePropagation();
      }, true);
    }
  } catch {}
}
if (syncGate) syncGate.send('hello', { symbol, interval }, { force: true });
$('cloud-conflict')?.addEventListener('click', openSettingsConflict);
// Top-left account menu (TradingView-style avatar): identity, theme, language,
// shortcuts and settings shortcuts in one place.
{
  const accountMenu = $('account-menu');
  const AVATAR_ICON = icon('user');
  const paintAccountIdentity = async () => {
    const owner = currentUserKey();
    let email = '';
    try {
      const session = await cloudSettings.client?.auth.getSession();
      email = session?.data?.session?.user?.email || '';
      if (session?.data?.session?.user?.id === owner) {
        const { data, error } = await cloudSettings.client.from('chart_profiles').select('owner,nickname,nickname_changed,avatar').maybeSingle();
        if (!error && owner === currentUserKey()) chartProfile = data;
      }
    } catch {}
    if (owner !== currentUserKey()) return;
    if (!email) {
      try {
        const raw = sessionStorage.getItem(AUTH_KEY) || localStorage.getItem(AUTH_KEY);
        const user = raw ? JSON.parse(raw)?.user : null;
        email = user?.email || user?.user_metadata?.email || '';
      } catch {}
    }
    const profile = chartProfile?.owner === owner ? chartProfile : null;
    const name = profile?.nickname || (email ? email.split('@')[0] : 'Misafir');
    const initials = email ? email.slice(0, 2).toUpperCase() : '';
    for (const id of ['account-avatar', 'account-avatar-lg']) {
      const el = $(id);
      if (el) el.innerHTML = initials && /^[A-Z0-9]+$/.test(initials) ? escapeHTML(initials) : AVATAR_ICON;
      if (el && profile?.avatar) {
        const img = new Image();
        img.alt = ''; img.className = 'chart-profile-avatar'; img.src = profile.avatar;
        el.replaceChildren(img);
      }
    }
    if ($('account-name')) $('account-name').textContent = name;
    if ($('account-email')) $('account-email').textContent = email || 'Yerel oturum · çizimler bu cihazda';
  };
  const LIGHT_THEME = Object.freeze({ background: '#f7f9fc', text: '#334155', gridVert: '#dbe3ee88', gridHorz: '#cbd5e199' });
  const paintAccountTheme = () => {
    const light = palette.background.toLowerCase() === LIGHT_THEME.background;
    document.querySelectorAll('[data-account-theme]').forEach(b => {
      const active = (b.dataset.accountTheme === 'light') === light;
      b.setAttribute('aria-pressed', String(active));
      b.querySelector('[data-theme-check]')?.replaceChildren(document.createTextNode(active ? '✓' : ''));
    });
  };
  const closeAccountMenu = () => { if (accountMenu) accountMenu.open = false; };
  $('account-chart-profile')?.addEventListener('click', async () => {
    closeAccountMenu();
    const owner = currentUserKey();
    const modal = chartDialog(`<div class="dialog-header"><h3>Grafik profili</h3></div>
      <form class="study-settings"><label class="setting-row">Takma ad<input name="nickname" maxlength="24" minlength="2" required></label>
      <label class="setting-row">Profil fotoğrafı<input name="avatar" type="file" accept="image/jpeg,image/png,image/webp"></label>
      <label><input name="remove" type="checkbox"> Fotoğrafı kaldır</label>
      <p>Takma ad PNG paylaşımlarında görünür. İlk kayıttan sonra bir kez değiştirilebilir.</p>
      <p role="status"></p><div class="settings-actions"><button type="button" data-cancel>Kapat</button><button class="apply">Kaydet</button></div></form>`);
    const form = modal.box.querySelector('form');
    const status = form.querySelector('[role=status]');
    const submit = form.querySelector('.apply');
    form.querySelector('[data-cancel]').onclick = modal.close;
    submit.disabled = true;
    await paintAccountIdentity();
    if (owner === 'guest' || owner !== currentUserKey() || !cloudSettings.client) {
      status.textContent = 'Profilini düzenlemek için giriş yap.';
      return;
    }
    const profile = chartProfile?.owner === owner ? chartProfile : null;
    form.elements.nickname.value = profile?.nickname || '';
    form.elements.nickname.readOnly = !!profile?.nickname_changed;
    submit.disabled = false;
    form.onsubmit = async event => {
      event.preventDefault();
      submit.disabled = true;
      try {
        let avatar = form.elements.remove.checked ? null : profile?.avatar ?? null;
        const file = form.elements.avatar.files[0];
        if (file && !form.elements.remove.checked) {
          if (file.size > 8 * 1024 * 1024 || !['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) throw new Error('En fazla 8 MB JPEG, PNG veya WebP seç.');
          const image = await createImageBitmap(file);
          try {
            const canvas = document.createElement('canvas');
            canvas.width = canvas.height = 128;
            const size = Math.min(image.width, image.height);
            canvas.getContext('2d').drawImage(image, (image.width - size) / 2, (image.height - size) / 2, size, size, 0, 0, 128, 128);
            avatar = canvas.toDataURL('image/jpeg', .85);
          } finally { image.close(); }
        }
        if (owner !== currentUserKey()) throw new Error('Hesap değişti; profili yeniden aç.');
        const { data, error } = await cloudSettings.client.rpc('save_chart_profile', { p_nickname: form.elements.nickname.value, p_avatar: avatar });
        if (error) throw error;
        if (owner === currentUserKey()) { chartProfile = data; void paintAccountIdentity(); }
        modal.close();
      } catch (error) { status.textContent = error.message || 'Profil kaydedilemedi.'; }
      finally { submit.disabled = false; }
    };
  });
  document.querySelectorAll('[data-account-theme]').forEach(b => b.addEventListener('click', () => {
    if (b.dataset.accountTheme === 'light') Object.assign(palette, LIGHT_THEME);
    else Object.assign(palette, {
      background: DEFAULT_PALETTE.background, text: DEFAULT_PALETTE.text,
      gridVert: DEFAULT_PALETTE.gridVert, gridHorz: DEFAULT_PALETTE.gridHorz
    });
    applyPalette(); persistPalette(); saveLayout(); paintAccountTheme();
    closeAccountMenu();
  }));
  $('account-chart-settings')?.addEventListener('click', () => { closeAccountMenu(); openChartSettingsModal(); });
  $('account-all-settings')?.addEventListener('click', () => { closeAccountMenu(); $('all-settings')?.click(); });
  $('account-shortcuts')?.addEventListener('click', () => {
    closeAccountMenu();
    const rows = [
      ['Alt+R', 'Grafik görünümünü sıfırla'], ['Alt+F', 'Görünümü sığdır'],
      ['Alt+L', 'Son muma dön'], ['Alt+S', 'Grafik ayarları'],
      ['3, 4, 15, 4H, 1D…', 'Zaman dilimi · numara veya süre yaz'],
      ['Ctrl+K', 'Komut arama'],
      ['Ctrl+Z / Ctrl+Shift+Z', 'Çizimi geri al / yinele'],
      ['+ / −', 'Yakınlaştır'], ['← / →', 'Zaman ekseninde kaydır'],
      ['Esc', 'Açık menüleri kapat']
    ];
    const modal = chartDialog(`<div class="dialog-header"><div><h3>Klavye kısayolları</h3><p>Grafik odaklıyken geçerlidir</p></div><button class="icon-button" data-shortcut-close aria-label="Kapat">${icon('close')}</button></div>
      <div class="shortcut-list">${rows.map(([key, label]) => `<div><kbd>${key}</kbd><span>${label}</span></div>`).join('')}</div>`, 'shortcuts-dialog');
    modal.box.querySelector('[data-shortcut-close]')?.addEventListener('click', () => modal.close());
  });
  accountMenu?.addEventListener('toggle', () => { if (accountMenu.open) { void paintAccountIdentity(); paintAccountTheme(); } });
  refreshChartProfile = paintAccountIdentity;
  void paintAccountIdentity();
  paintAccountTheme();
  // The diagnostics hook exists only with ?debug=1. Writing to it unguarded
  // aborts module evaluation right before loadMarket(), which left the chart
  // empty on every normal (non-debug) boot.
  if (window.__alfaDebug) window.__alfaDebug.accountMenu = { refresh: paintAccountIdentity, theme: () => palette.background };
}
const sharedChartId = String(search.get('share') || '').trim();
if (sharedChartId) void restoreSharedChart(sharedChartId).finally(() => { if (!disposed) loadMarket(); });
else loadMarket();
