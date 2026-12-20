import { chartDialog, icon, escapeHTML as esc } from './alfa-chart-ui.mjs?v=13';
import { TIMEFRAMES, isMarketSymbol, parseMarketRef } from './alfa-charts-data.mjs?v=21';
import { readEnvelope, normalizePayload, createEchoLedger, createMessageGate, rememberCommand, isRecentEcho } from './alfa-multichart-sync.mjs?v=6';
import { watchlistRefsFromDocument } from './alfa-watchlist-model.mjs?v=17';
import { WorkspacePersistence } from './alfa-workspace-persistence.mjs?v=2';

const $ = id => document.getElementById(id);
const LAYOUTS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 14, 16];
const LAYOUT_GRID = {
  1: [1, 1], 2: [2, 1], 3: [3, 1], 4: [2, 2], 5: [3, 2], 6: [3, 2],
  7: [4, 2], 8: [4, 2], 9: [3, 3], 10: [4, 3], 12: [4, 3], 14: [4, 4], 16: [4, 4]
};
const CAPACITY = Object.fromEntries(LAYOUTS.map(count => [count, count]));
const validInterval = value => Object.values(TIMEFRAMES).includes(value);
const syncDefaults = { symbol: false, crosshair: false, range: false, interval: false, chartType: false, view: false };
const AUTH_KEY = 'sb-fssrtlpjqbavzomynwmg-auth-token';
const LEGACY_AUTH_KEY = 'sb-zvnjslmptwmnuhftgqsr-auth-token';
function initialOwner() { try {
  const raw = localStorage.getItem(AUTH_KEY) || sessionStorage.getItem(AUTH_KEY)
    || localStorage.getItem(LEGACY_AUTH_KEY) || sessionStorage.getItem(LEGACY_AUTH_KEY);
  return JSON.parse(raw || 'null')?.user?.id || 'guest';
} catch { return 'guest'; } }

export function normalizeWorkspace(raw) {
  if (!raw || !CAPACITY[raw.layout] || !Array.isArray(raw.panes) || !raw.panes.length || raw.panes.length > 16) return null;
  const ids = new Set(), panes = [];
  for (const pane of raw.panes) {
    if (!Number.isSafeInteger(pane?.id) || pane.id < 1 || pane.id > 1000000 || ids.has(pane.id) || !validInterval(pane.interval)) return null;
    try {
      panes.push({ id: pane.id, symbol: parseMarketRef(pane.symbol).key, interval: pane.interval });
      ids.add(pane.id);
    } catch { return null; }
  }
  return { panes, active: ids.has(raw.active) ? raw.active : panes[0].id, layout: Number(raw.layout), open: !!raw.open,
    sync: Object.fromEntries(Object.entries(syncDefaults).map(([key, fallback]) => [key, typeof raw.sync?.[key] === 'boolean' ? raw.sync[key] : fallback])) };
}

function localId(prefix) {
  let token;
  try { token = crypto?.randomUUID?.(); } catch {}
  return `${prefix}-${token || `${Date.now()}-${Math.random().toString(36).slice(2)}`}`;
}

function loadState(STORE) {
  try {
    const raw = JSON.parse(localStorage.getItem(STORE) || 'null');
    const panes = Array.isArray(raw?.panes) ? raw.panes.filter(p => p && isMarketSymbol(String(p.symbol || '')).valueOf() === true)
      .map((p, i) => ({ id: Number(p.id) || i + 1, symbol: parseMarketRef(String(p.symbol).toUpperCase()).key,
        ...(validInterval(p.interval) ? { interval: p.interval } : {}) })).slice(0, 16) : [];
    return {
      panes: panes.length ? panes : [],
      active: Number(raw?.active) || panes[0]?.id || 1,
      layout: CAPACITY[raw?.layout] ? Number(raw.layout) : 1,
      open: !!raw?.open,
      sync: Object.fromEntries(Object.entries(syncDefaults).map(([key, fallback]) => [key,
        typeof raw?.sync?.[key] === 'boolean' ? raw.sync[key] : fallback]))
    };
  } catch { return { panes: [], active: 1, layout: 1, open: false, sync: { ...syncDefaults } }; }
}

function watchlistSymbols(owner) {
  const refs = new Set();
  try {
    const raw = JSON.parse(localStorage.getItem('alfa-watchlist:v1:' + owner) || 'null');
    for (const ref of watchlistRefsFromDocument(raw)) refs.add(ref);
  } catch {}
  if (!refs.size) {
    const legacyKeys = owner === 'guest' ? ['alfa-watchlist'] : [`u:${owner}:alfa-watchlist`, 'alfa-watchlist'];
    for (const key of legacyKeys) {
      try {
        const rows = JSON.parse(localStorage.getItem(key) || '[]');
        if (Array.isArray(rows)) for (const ref of rows) if (typeof ref === 'string') refs.add(ref);
      } catch {}
    }
  }
  return [...refs].filter(ref => {
    try { parseMarketRef(ref); return true; } catch { return false; }
  }).slice(0, 200);
}

export function initMultiChart({ getSymbol, getInterval, setSymbol, onActiveChange, onStatus, applyMainSync, getMainSyncState, getOwner = initialOwner, cloudStore, onWorkspaceStatus = onStatus } = {}) {
  let owner = getOwner(), STORE = 'alfa-chart-tabs:v1:' + owner;
  const hasStored = () => { try { return !!localStorage.getItem(STORE); } catch { return false; } };
  const hadLocal = hasStored();
  let contextHadLocal = hadLocal;
  const state = loadState(STORE);
  let persistence = null, applyingWorkspace = false;
  const params = new URLSearchParams(location.search);
  const debug = params.has('debug') ? '&debug=1' : '';
  const session = localId('mc');
  const parentInstance = localId('parent');
  const frames = new Map();
  const recentCommands = new Map();
  const mainEchoes = createEchoLedger({ windowMs: 1500 });
  const mainEchoUntil = new Map();
  let renderedKey = '', lastInterval = getInterval(), nextId = Math.max(0, ...state.panes.map(p => p.id)) + 1;
  let suppressNotify = 0, lastMainRange = null, lastMainCrosshair = null, lastAppliedFromPane = null;
  let targetOverride = null, excludePane = null;

  if (!state.panes.length) state.panes.push({ id: nextId++, symbol: getSymbol() });
  for (const pane of state.panes) pane.interval ||= getInterval();
  const capacity = () => CAPACITY[state.layout] || 1;
  const save = () => {
    onActiveChange?.(state.open ? activePane() : null);
    try { localStorage.setItem(STORE, JSON.stringify(state)); }
    catch { onStatus?.('Grafik düzeni yerelde kaydedilemedi', 'error'); return; }
    if (!applyingWorkspace && persistence) { contextHadLocal = true; persistence.changed(state); }
  };
  const activePane = () => state.panes.find(p => p.id === state.active) || state.panes[0];
  const paneKey = () => state.panes.map(p => `${p.id}:${p.symbol}:${p.interval}`).join('|') + '|' + state.layout;

  function postToPane(id, envelope) {
    const rec = frames.get(id);
    if (!rec?.win) return;
    try {
      rec.win.postMessage(envelope, location.origin);
      rec.synced = true;
      rememberCommand(recentCommands, id, envelope.type, envelope.payload);
    } catch {}
  }

  const gate = createMessageGate({
    session, instance: parentInstance, paneId: 0,
    post: envelope => {
      if (targetOverride != null) { postToPane(targetOverride, envelope); return; }
      for (const [id] of frames) if (id !== excludePane) postToPane(id, envelope);
    }
  });

  function currentStatePayload(paneId = null) {
    let seed = {};
    try { seed = getMainSyncState?.() || {}; } catch {}
    const pane = paneId == null ? null : state.panes.find(p => p.id === paneId);
    const payload = { symbol: pane?.symbol || getSymbol(), interval: pane?.interval || getInterval() };
    const range = lastMainRange || seed.range;
    const crosshair = lastMainCrosshair || seed.crosshair;
    if (range && state.sync.range) payload.range = range;
    if (crosshair && state.sync.crosshair) payload.crosshair = crosshair;
    return payload;
  }

  function sendStateToPane(id, replyTo = 0) {
    targetOverride = id;
    try { return gate.send('state', currentStatePayload(id), { replyTo, force: true }); }
    finally { targetOverride = null; }
  }

  // Parent-bar commands into one pane (indicators dialog, drawing tools).
  function sendUiToPane(id, payload) {
    targetOverride = id;
    try { return gate.send('ui', payload, { force: true }); }
    finally { targetOverride = null; }
  }

  // Parent-initiated symbol change for one pane: tell the pane first, then
  // run the shared bookkeeping (peers follow only when symbol sync is on).
  function changePaneSymbol(paneId, rawSymbol, all = false) {
    let key;
    try { key = parseMarketRef(String(rawSymbol).toUpperCase()).key; } catch { return false; }
    const pane = state.panes.find(p => p.id === paneId);
    if (!pane) return false;
    targetOverride = paneId;
    try { gate.send('symbol', { symbol: key }, { force: true }); }
    finally { targetOverride = null; }
    applyPaneSymbol(paneId, key, all);
    return true;
  }

  function broadcast(type, payload, { exclude = null, replyTo = 0 } = {}) {
    excludePane = exclude;
    try { return gate.send(type, payload, { replyTo }); }
    finally { excludePane = null; }
  }

  // Called by the parent chart's native crosshair/visible-range subscriptions.
  function syncFromMain(type, payload) {
    // Applying a remote value to the main chart can fire a native LRC callback
    // with chart-adjusted geometry. Suppress that specific type briefly; the
    // semantic ledger below catches later echoes of the original payload.
    if ((mainEchoUntil.get(type) || 0) > Date.now()) return;
    const clean = normalizePayload(type, payload);
    if (!clean) return;
    // A value just applied from a pane may surface later as a native LRC
    // callback. Suppress by semantic fingerprint, not by a fragile timer.
    if (mainEchoes.matches(type, clean)) return;
    if (type === 'range') lastMainRange = clean;
    if (type === 'crosshair') lastMainCrosshair = clean;
    if (state.open && state.sync[type]) broadcast(type, clean);
  }

  function applyPaneSymbol(paneId, rawSymbol, all = false) {
    let key;
    try { key = parseMarketRef(String(rawSymbol).toUpperCase()).key; } catch { return; }
    const pane = state.panes.find(p => p.id === paneId);
    if (!pane) return;
    if (all || state.sync.symbol) {
      for (const peer of state.panes) {
        if (peer.id === paneId) continue;
        peer.symbol = key;
        targetOverride = peer.id;
        try { gate.send('symbol', { symbol: key }, { force: true }); }
        finally { targetOverride = null; }
      }
    }
    if (pane.symbol !== key) {
      pane.symbol = key;
      // Update only the reporting pane. A full renderMulti(true) would destroy
      // the iframe that just sent the symbol and start a reload loop.
      const cell = document.querySelector(`#multi-grid .multi-cell[data-pane-id="${paneId}"]`);
      if (cell) {
        const label = cell.querySelector('.multi-cell-head span');
        if (label) label.textContent = key;
      }
      renderedKey = paneKey();
      save();
    }
    if (state.active !== paneId) { state.active = paneId; save(); }
    renderedKey = paneKey();
    save(); renderTabs(); refreshPaneControls();
    gridActiveClasses();
    suppressNotify++;
    try { setSymbol?.(key); } finally { suppressNotify--; }
    lastAppliedFromPane = { type: 'symbol', paneId, payload: { symbol: key }, at: Date.now() };
  }

  function applyFromPane(message) {
    lastAppliedFromPane = { type: message.type, paneId: message.paneId, payload: message.payload, at: Date.now() };
    if (message.type === 'crosshair' || message.type === 'range') {
      if (!state.sync[message.type]) return;
      mainEchoes.remember(message.type, message.payload);
      mainEchoUntil.set(message.type, Date.now() + 150);
      try { applyMainSync?.({ type: message.type, payload: message.payload }); } catch {}
      broadcast(message.type, message.payload, { exclude: message.paneId, replyTo: message.seq });
    } else if (message.type === 'symbol') {
      applyPaneSymbol(message.paneId, message.payload.symbol);
    } else if (message.type === 'interval') {
      setPaneInterval(message.paneId, message.payload.interval);
    }
  }

  function frameWindow(paneId) {
    return document.querySelector(`#multi-grid .multi-cell[data-pane-id="${paneId}"] iframe`)?.contentWindow || null;
  }
  function findFrameRecord(source) {
    for (const item of frames.values()) if (item.win === source) return item;
    // Navigating an iframe can replace its contentWindow object before the
    // load event arrives; re-bind by the pane's current iframe element.
    for (const item of frames.values()) {
      if (frameWindow(item.paneId) === source) { item.win = source; return item; }
    }
    return null;
  }
  function onPaneMessage(event) {
    const rec = findFrameRecord(event.source);
    const allowed = new Set([...frames.values()].map(item => frameWindow(item.paneId) || item.win));
    const message = readEnvelope(event.data, {
      origin: event.origin, expectedOrigin: location.origin,
      allowedSources: allowed, source: event.source, session
    });
    if (!message || !rec || message.paneId !== rec.paneId) return;
    if (gate.isReply(message) || isRecentEcho(message, recentCommands)) return;
    if (message.seq === 1) {
      // seq 1 always marks a freshly booted pane document, even if the pane
      // reuses an instance label after its iframe was navigated.
      rec.instance = message.instance;
      rec.lastSeq = 1;
    } else {
      if (rec.instance && message.instance !== rec.instance) return;
      if (message.seq <= rec.lastSeq) return;
      rec.instance = message.instance;
      rec.lastSeq = message.seq;
    }
    if (message.type === 'hello') {
      rec.ready = true;
      sendStateToPane(rec.paneId, message.seq);
      return;
    }
    // The state command is the real handshake acknowledgement. A late iframe
    // load event can reset `ready` after an early hello, so do not gate on it.
    if (!rec.synced) return;
    applyFromPane(message);
  }

  function renderTabs() {
    const host = $('chart-tabs');
    if (!host) return;
    host.innerHTML = state.panes.map(p =>
      `<button type="button" class="chart-tab${p.id === state.active ? ' active' : ''}" data-tab-id="${p.id}" title="${esc(p.symbol)} grafini aç">${esc(p.symbol)}<span class="chart-tab-x" data-close-tab="${p.id}" aria-label="${esc(p.symbol)} sekmesini kapat">×</span></button>`
    ).join('') + '<button type="button" id="chart-tab-add" class="chart-tab-add" title="Yeni grafik sekmesi">+ Grafik</button>';
    host.querySelectorAll('[data-tab-id]').forEach(b => b.onclick = event => {
      if (event.target.closest('[data-close-tab]')) return;
      const pane = state.panes.find(p => p.id === Number(b.dataset.tabId));
      if (!pane) return;
      state.active = pane.id; save(); renderTabs(); renderMulti();
      if (!state.open && pane.symbol !== getSymbol()) setSymbol?.(pane.symbol);
    });
    host.querySelectorAll('[data-close-tab]').forEach(b => b.onclick = event => {
      event.stopPropagation(); removePane(Number(b.dataset.closeTab));
    });
    const add = $('chart-tab-add');
    if (add) add.onclick = () => openAddDialog();
  }

  function iframeURL(pane) {
    return `/alfa-charts.html?embed=1&symbol=${encodeURIComponent(pane.symbol)}&interval=${encodeURIComponent(pane.interval || getInterval())}${debug}&mcid=${encodeURIComponent(session)}&pane=${pane.id}`;
  }

  function setExpanded(grid, expanded) {
    grid.classList.toggle('pane-expanded', expanded);
    grid.querySelectorAll('[data-expand-pane]').forEach(button => {
      const on = expanded && Number(button.dataset.expandPane) === state.active;
      button.setAttribute('aria-pressed', String(on));
      button.title = on ? 'Düzene dön' : 'Grafiği büyüt';
      button.setAttribute('aria-label', button.title);
    });
  }

  function setupDividers(grid) {
    const storageKey = `alfa-grid-size:v1:${owner}:${state.layout}`;
    let prefs = {};
    try { prefs = JSON.parse(localStorage.getItem(storageKey)) || {}; } catch {}
    if (typeof prefs !== 'object' || Array.isArray(prefs)) prefs = {};
    const persist = () => { try { localStorage.setItem(storageKey, JSON.stringify(prefs)); } catch {} };
    const toggle = $('multi-orientation');
    const pair = state.layout === 2;
    const trio = $('multi-trio');
    delete grid.dataset.trio;
    if (trio) {
      trio.hidden = state.layout !== 3;
      trio.value = ['left', 'right', 'top'].includes(prefs.trio) ? prefs.trio : 'columns';
      trio.onchange = () => { prefs.trio = trio.value; arrange(); persist(); };
    }
    if (toggle) toggle.hidden = !pair;
    grid.style.removeProperty('grid-template-columns');
    grid.style.removeProperty('grid-template-rows');
    if (!pair && state.layout !== 4 && state.layout !== 3) return;

    function divider(axis) {
      const horizontal = axis === 'y';
      const bar = document.createElement('div');
      bar.className = `pane-divider divider-${axis}`;
      bar.tabIndex = 0;
      bar.setAttribute('role', 'separator');
      bar.setAttribute('aria-orientation', horizontal ? 'horizontal' : 'vertical');
      bar.setAttribute('aria-label', horizontal ? 'Grafik yüksekliği' : 'Grafik genişliği');
      bar.title = 'Sürükle veya ok tuşlarını kullan · Çift tıklama: eşitle';
      bar.setAttribute('aria-valuemin', '25');
      bar.setAttribute('aria-valuemax', '75');
      grid.append(bar);
      const adjust = raw => {
        const value = Math.min(75, Math.max(25, Math.round(raw)));
        prefs[axis] = value;
        const tracks = `minmax(0,${value}fr) minmax(0,${100 - value}fr)`;
        grid.style[horizontal ? 'gridTemplateRows' : 'gridTemplateColumns'] = tracks;
        bar.style[horizontal ? 'top' : 'left'] = `${value}%`;
        grid.style.setProperty(`--split-${axis}`, `${value}%`);
        bar.setAttribute('aria-valuenow', String(value));
      };
      adjust(Number.isFinite(prefs[axis]) ? prefs[axis] : 50);
      bar.onpointerdown = e => {
        if (e.button !== 0) return;
        bar.setPointerCapture(e.pointerId);
        grid.classList.add('resizing-panes');
      };
      bar.onpointermove = e => {
        if (!bar.hasPointerCapture(e.pointerId)) return;
        const r = grid.getBoundingClientRect();
        adjust(100 * (horizontal ? (e.clientY - r.top) / r.height : (e.clientX - r.left) / r.width));
      };
      bar.onlostpointercapture = () => { grid.classList.remove('resizing-panes'); persist(); };
      bar.ondblclick = () => { adjust(50); persist(); };
      bar.onkeydown = e => {
        const keys = horizontal ? ['ArrowUp', 'ArrowDown'] : ['ArrowLeft', 'ArrowRight'];
        if (!keys.includes(e.key) && e.key !== 'Home') return;
        e.preventDefault();
        adjust(e.key === 'Home' ? 50 : prefs[axis] + (e.key === keys[0] ? -2 : 2));
        persist();
      };
    }
    function arrange() {
      const stacked = pair && prefs.stacked === true;
      grid.querySelectorAll('.pane-divider').forEach(el => el.remove());
      if (state.layout === 3) {
        grid.dataset.trio = trio?.value || 'columns';
        if (grid.dataset.trio === 'columns') {
          grid.style.removeProperty('grid-template-columns');
          grid.style.removeProperty('grid-template-rows');
          return;
        }
      }
      grid.style.gridTemplateColumns = 'minmax(0,1fr)';
      grid.style.gridTemplateRows = 'minmax(0,1fr)';
      if (!stacked) divider('x');
      if (stacked || !pair) divider('y');
      if (pair && toggle) toggle.textContent = stacked ? 'Yan yana' : 'Alt alta';
    }
    if (pair && toggle) toggle.onclick = () => { prefs.stacked = !prefs.stacked; arrange(); persist(); };
    arrange();
  }

  // Move cells visually without detaching their live iframe documents.
  function setupPaneOrder(grid) {
    const cells = [...grid.querySelectorAll('.multi-cell[data-pane-id]')];
    const paint = () => {
      for (const cell of cells) {
        const index = state.panes.findIndex(p => p.id === Number(cell.dataset.paneId));
        cell.style.order = index - cells.length;
        cell.dataset.slot = index;
      }
    };
    paint();
    for (const cell of cells) {
      const grip = cell.querySelector('[data-focus-pane]');
      const id = Number(cell.dataset.paneId);
      const swap = target => {
        if (!target || target === cell) return;
        const a = Number(cell.dataset.slot), b = Number(target.dataset.slot);
        [state.panes[a], state.panes[b]] = [state.panes[b], state.panes[a]];
        renderedKey = paneKey();
        paint();
        activate(id);
      };
      let over;
      grip.onpointerdown = e => {
        if (e.button !== 0 || !e.isPrimary) return;
        grip.setPointerCapture(e.pointerId);
      };
      grip.onpointermove = e => {
        if (!grip.hasPointerCapture(e.pointerId)) return;
        over?.classList.remove('drop-pane');
        over = document.elementFromPoint(e.clientX, e.clientY)?.closest('.multi-cell[data-pane-id]');
        if (over && over !== cell) over.classList.add('drop-pane');
      };
      grip.onpointerup = e => {
        if (grip.hasPointerCapture(e.pointerId)) swap(over);
      };
      grip.onlostpointercapture = () => { over?.classList.remove('drop-pane'); over = null; };
      grip.onkeydown = e => {
        if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
        e.preventDefault();
        const step = ['ArrowLeft', 'ArrowUp'].includes(e.key) ? -1 : 1;
        swap(cells.find(c => Number(c.dataset.slot) === Number(cell.dataset.slot) + step));
        grip.focus();
      };
    }
  }

  function gridActiveClasses() {
    const grid = $('multi-grid');
    if (!grid) return;
    grid.querySelectorAll('.multi-cell').forEach(cell => cell.classList.toggle('active', Number(cell.dataset.paneId) === state.active));
    if (grid.classList.contains('pane-expanded')) setExpanded(grid, true);
  }

  function renderMulti(force = false) {
    const grid = $('multi-grid'), tabs = $('multi-tabs');
    if (!grid || !tabs) return;
    const key = paneKey();
    tabs.innerHTML = state.panes.map((p, i) =>
      `<button type="button" class="chart-tab${p.id === state.active ? ' active' : ''}" data-pane-id="${p.id}"><small>${i + 1}</small>${esc(p.symbol)}<span class="chart-tab-x" data-close-pane="${p.id}" aria-label="${esc(p.symbol)} grafiğini kapat">×</span></button>`
    ).join('');
    tabs.querySelectorAll('[data-pane-id]').forEach(b => b.onclick = event => {
      if (event.target.closest('[data-close-pane]')) return;
      activate(Number(b.dataset.paneId));
    });
    tabs.querySelectorAll('[data-close-pane]').forEach(b => b.onclick = event => {
      event.stopPropagation(); removePane(Number(b.dataset.closePane));
    });
    paintLayoutButtons();
    const [cols, rows] = LAYOUT_GRID[state.layout] || [1, 1];
    grid.dataset.layout = String(state.layout);
    grid.style.setProperty('--mc-cols', cols);
    grid.style.setProperty('--mc-rows', rows);
    if (!force && key === renderedKey) {
      gridActiveClasses();
      return;
    }
    renderedKey = key;
    frames.clear();
    const cells = [];
    for (let i = 0; i < capacity(); i++) {
      const pane = state.panes[i];
      if (!pane) {
        cells.push(`<div class="multi-cell empty"><button type="button" data-add-cell>${icon('plus')} Grafik ekle</button></div>`);
        continue;
      }
      cells.push(`<div class="multi-cell${pane.id === state.active ? ' active' : ''}" data-pane-id="${pane.id}">
        <div class="multi-cell-head">
          <button type="button" class="multi-pane-symbol" data-pane-symbol="${pane.id}" title="${esc(pane.symbol)} — sembolü değiştir"><span>${esc(pane.symbol)}</span></button>
          <select data-pane-interval="${pane.id}" aria-label="${esc(pane.symbol)} zaman dilimi">${Object.entries(TIMEFRAMES).map(([label, value]) => `<option value="${value}"${value === pane.interval ? ' selected' : ''}>${label}</option>`).join('')}</select>
          <button type="button" data-pane-indicators="${pane.id}" title="İndikatörler" aria-label="İndikatörler">${icon('indicators')}</button>
          <button type="button" data-pane-tools="${pane.id}" title="Çizimler" aria-label="Çizimler" aria-expanded="false" aria-controls="pane-tools-${pane.id}">${icon('brush')}</button>
          <button type="button" data-focus-pane="${pane.id}" aria-label="Grafiği seç veya taşı" title="Seç · Sürükleyerek veya ok tuşlarıyla yer değiştir">⠿</button>
          <button type="button" data-expand-pane="${pane.id}">${icon('fullscreen')}</button>
        </div>
        <div class="multi-pane-tools" id="pane-tools-${pane.id}" data-pane-tools-row="${pane.id}" hidden role="toolbar" aria-label="${esc(pane.symbol)} çizim araçları">
          <button type="button" data-pane-tool="cursor" data-pane-tool-for="${pane.id}">İmleç</button>
          <button type="button" data-pane-tool="trend" data-pane-tool-for="${pane.id}">Trend</button>
          <button type="button" data-pane-tool="ray" data-pane-tool-for="${pane.id}">Işın</button>
          <button type="button" data-pane-tool="horizontal" data-pane-tool-for="${pane.id}">Yatay</button>
          <button type="button" data-pane-tool="vertical" data-pane-tool-for="${pane.id}">Dikey</button>
          <button type="button" data-pane-tool="rectangle" data-pane-tool-for="${pane.id}">Dikdörtgen</button>
          <button type="button" data-pane-tool="fibonacci" data-pane-tool-for="${pane.id}">Fib</button>
          <button type="button" data-pane-tool="long" data-pane-tool-for="${pane.id}">Long</button>
          <button type="button" data-pane-tool="short" data-pane-tool-for="${pane.id}">Short</button>
          <button type="button" data-pane-tool="text" data-pane-tool-for="${pane.id}">Metin</button>
          <button type="button" data-pane-tool="arrow" data-pane-tool-for="${pane.id}">Ok</button>
          <button type="button" data-pane-tool="brush" data-pane-tool-for="${pane.id}">Fırça</button>
          <button type="button" data-pane-tool="ruler" data-pane-tool-for="${pane.id}">Cetvel</button>
          <button type="button" data-pane-tool="delete" data-pane-tool-for="${pane.id}">Sil</button>
        </div>
        <iframe title="${esc(pane.symbol)} grafiği" src="${esc(iframeURL(pane))}" loading="lazy" referrerpolicy="no-referrer"></iframe>
      </div>`);
    }
    grid.innerHTML = cells.join('');
    setupPaneOrder(grid);
    setupDividers(grid);
    grid.querySelectorAll('[data-expand-pane]').forEach(expand => {
      expand.onclick = () => {
        const next = !grid.classList.contains('pane-expanded');
        activate(Number(expand.dataset.expandPane));
        setExpanded(grid, next);
      };
    });
    setExpanded(grid, false);
    grid.querySelectorAll('.multi-cell[data-pane-id] iframe').forEach(el => {
      const paneId = Number(el.closest('.multi-cell').dataset.paneId);
      frames.set(paneId, { paneId, win: el.contentWindow, instance: '', lastSeq: 0, ready: false, synced: false });
      el.addEventListener('load', () => {
        const rec = frames.get(paneId);
        if (!rec) return;
        rec.win = el.contentWindow;
        // Every load is a fresh pane document (initial boot or iframe
        // navigation after a symbol change). Reset handshake state so a stale
        // seq ledger cannot silence its hello, then seed it with current state.
        rec.instance = ''; rec.lastSeq = 0; rec.ready = false; rec.synced = false;
        sendStateToPane(paneId);
        // Track the active pane from inside the iframe too: parent window
        // blur only fires when focus enters the FIRST iframe, so moving
        // between panes used to leave "active" on the wrong chart and
        // symbol/timeframe changes landed on a sibling pane.
        try {
          const win = el.contentWindow;
          const mark = () => { if (state.active !== paneId) activate(paneId); };
          win.addEventListener('focus', mark, true);
          win.document?.addEventListener('pointerdown', mark, true);
          const observer = new MutationObserver(() => {
            if (state.open && state.active === paneId) onActiveChange?.(activePane());
          });
          for (const id of ['chart', 'drawing-undo', 'drawing-redo', 'chart-type-button']) {
            const node = win.document.getElementById(id);
            if (node) observer.observe(node, { attributes: true, attributeFilter: ['disabled', 'data-drawing-tool', 'title'] });
          }
          win.addEventListener('pagehide', () => observer.disconnect(), { once: true });
          if (state.open && state.active === paneId) onActiveChange?.(activePane());
        } catch {}
      });
    });
    grid.querySelectorAll('[data-focus-pane]').forEach(b => b.onclick = () => activate(Number(b.dataset.focusPane)));
    grid.querySelectorAll('[data-pane-symbol]').forEach(b => b.onclick = () => openPaneSymbolDialog(Number(b.dataset.paneSymbol)));
    grid.querySelectorAll('[data-pane-indicators]').forEach(b => b.onclick = () => {
      const id = Number(b.dataset.paneIndicators);
      activate(id);
      sendUiToPane(id, { action: 'indicators' });
    });
    grid.querySelectorAll('[data-pane-tools]').forEach(b => b.onclick = () => {
      const row = document.getElementById('pane-tools-' + b.dataset.paneTools);
      if (!row) return;
      row.hidden = !row.hidden;
      b.setAttribute('aria-expanded', String(!row.hidden));
    });
    grid.querySelectorAll('[data-pane-tool]').forEach(b => b.onclick = () => {
      const id = Number(b.dataset.paneToolFor);
      activate(id);
      sendUiToPane(id, { action: 'tool', tool: b.dataset.paneTool });
      document.querySelectorAll(`[data-pane-tool-for="${id}"]`).forEach(x =>
        x.setAttribute('aria-pressed', String(x === b && b.dataset.paneTool !== 'cursor')));
    });
    grid.querySelectorAll('[data-pane-interval]').forEach(select => select.onchange = () => {
      const id = Number(select.dataset.paneInterval);
      if (state.active !== id) activate(id);
      setPaneInterval(id, select.value);
    });
    grid.querySelectorAll('[data-add-cell]').forEach(b => b.onclick = () => openAddDialog());
    grid.querySelectorAll('.multi-cell[data-pane-id]').forEach(cell => cell.onclick = () => activate(Number(cell.dataset.paneId)));
  }

  function activate(id) {
    state.active = Number(id); save(); renderTabs(); renderMulti();
    const frame = $('multi-grid')?.querySelector(`.multi-cell[data-pane-id="${state.active}"] iframe`);
    frame?.focus();
  }

  function removePane(id) {
    frames.delete(Number(id));
    if (state.panes.length === 1) {
      state.panes = [{ id: state.panes[0].id, symbol: getSymbol(), interval: getInterval() }];
      state.active = state.panes[0].id;
    } else {
      state.panes = state.panes.filter(p => p.id !== id);
      if (state.active === id) state.active = state.panes[0].id;
    }
    save(); renderTabs(); renderMulti(true);
    onStatus?.('Grafik sekmesi kapatıldı', 'ok');
  }

  function addPane(symbol, interval = getInterval()) {
    if (!validInterval(interval)) return false;
    let ref;
    try { ref = parseMarketRef(String(symbol).toUpperCase()); } catch { return false; }
    const existing = state.panes.find(p => p.symbol === ref.key && p.interval === interval);
    if (existing) { activate(existing.id); return true; }
    if (state.panes.length >= capacity()) {
      const next = LAYOUTS.find(l => l > state.panes.length);
      if (!next) { onStatus?.('En fazla 16 grafik açılabilir', 'error'); return false; }
      state.layout = next;
    }
    const pane = { id: nextId++, symbol: ref.key, interval };
    state.panes.push(pane); state.active = pane.id; save(); renderTabs(); renderMulti(true);
    onStatus?.(`${ref.key} grafiği eklendi`, 'ok');
    return true;
  }

  function openPaneSymbolDialog(paneId) {
    const pane = state.panes.find(p => p.id === paneId);
    if (!pane) return;
    const symbols = [...new Set([getSymbol(), ...watchlistSymbols(owner)])].slice(0, 60);
    const modal = chartDialog(`<div class="dialog-header"><div><h3>${esc(pane.symbol)} grafiğini değiştir</h3><p>Yalnızca bu panel değişir; diğerleri aynı kalır</p></div><button id="pane-symbol-close" class="icon-button" aria-label="Kapat">${icon('close')}</button></div>
      <form id="pane-symbol-form" class="multi-add-form">
        <label>Sembol <input id="pane-symbol-input" name="symbol" list="pane-symbols" maxlength="100" autocomplete="off" required></label>
        <datalist id="pane-symbols">${symbols.map(s => `<option value="${esc(s)}"></option>`).join('')}</datalist>
        <div class="multi-add-quick">${symbols.slice(0, 12).map(s => `<button type="button" data-quick-pane-symbol="${esc(s)}">${esc(s)}</button>`).join('')}</div>
        <p class="settings-error" id="pane-symbol-error" role="alert"></p>
        <div class="settings-actions"><button id="pane-symbol-cancel" type="button">Vazgeç</button><button class="apply" type="submit">Bu paneli aç</button></div>
      </form>`);
    modal.box.querySelector('#pane-symbol-close').onclick = modal.close;
    modal.box.querySelector('#pane-symbol-cancel').onclick = modal.close;
    modal.box.querySelectorAll('[data-quick-pane-symbol]').forEach(b => b.onclick = () => {
      modal.box.querySelector('#pane-symbol-input').value = b.dataset.quickPaneSymbol;
    });
    modal.box.querySelector('#pane-symbol-form').addEventListener('submit', event => {
      event.preventDefault();
      const raw = String(new FormData(event.currentTarget).get('symbol') || '').toUpperCase().trim();
      if (changePaneSymbol(paneId, raw)) modal.close();
      else modal.box.querySelector('#pane-symbol-error').textContent = 'Geçerli bir piyasa sembolü gir (örn. ETHUSDT veya OKX:BTCUSDT.P).';
    });
    modal.box.querySelector('#pane-symbol-input').focus();
  }

  function openAddDialog() {
    const symbols = [...new Set([getSymbol(), ...watchlistSymbols(owner)])].slice(0, 60);
    const modal = chartDialog(`<div class="dialog-header"><div><h3>Yeni grafik</h3><p>Aynı çalışma alanında yan yana veya ızgara düzeninde açılır</p></div><button id="multi-add-close" class="icon-button" aria-label="Kapat">${icon('close')}</button></div>
      <form id="multi-add-form" class="multi-add-form">
        <label>Sembol <input id="multi-add-symbol" name="symbol" list="multi-symbols" maxlength="100" autocomplete="off" required></label>
        <label>Zaman dilimi <select name="interval">${Object.entries(TIMEFRAMES).map(([label, value]) => `<option value="${value}"${value === getInterval() ? ' selected' : ''}>${label}</option>`).join('')}</select></label>
        <datalist id="multi-symbols">${symbols.map(s => `<option value="${esc(s)}"></option>`).join('')}</datalist>
        <div class="multi-add-quick">${symbols.slice(0, 12).map(s => `<button type="button" data-quick-symbol="${esc(s)}">${esc(s)}</button>`).join('')}</div>
        <p class="settings-error" id="multi-add-error" role="alert"></p>
        <div class="settings-actions"><button id="multi-add-cancel" type="button">Vazgeç</button><button class="apply" type="submit">Grafiği aç</button></div>
      </form>`);
    modal.box.querySelector('#multi-add-close').onclick = modal.close;
    modal.box.querySelector('#multi-add-cancel').onclick = modal.close;
    modal.box.querySelectorAll('[data-quick-symbol]').forEach(b => b.onclick = () => {
      modal.box.querySelector('#multi-add-symbol').value = b.dataset.quickSymbol;
    });
    modal.box.querySelector('#multi-add-form').addEventListener('submit', event => {
      event.preventDefault();
      const raw = String(new FormData(event.currentTarget).get('symbol') || '').toUpperCase().trim();
      if (addPane(raw, new FormData(event.currentTarget).get('interval'))) modal.close();
      else modal.box.querySelector('#multi-add-error').textContent = 'Geçerli bir piyasa sembolü gir (örn. ETHUSDT veya OKX:BTCUSDT.P).';
    });
    modal.box.querySelector('#multi-add-symbol').focus();
  }

  function setOpen(next) {
    state.open = !!next; save();
    if (state.open) setLayoutMenu(false);
    document.body.classList.toggle('multi-open', state.open);
    const single = $('chart-panel-single'), multi = $('multi-chart');
    if (single) single.hidden = state.open;
    if (multi) multi.hidden = !state.open;
    const button = $('multi-toggle');
    if (button) {
      button.setAttribute('aria-pressed', String(state.open));
      button.setAttribute('aria-label', state.open ? 'Tek grafik düzenine geç' : 'Çoklu grafik düzenine geç');
      button.setAttribute('title', state.open ? 'Tek grafik (1)' : 'Çoklu grafik (1–16)');
    }
    if (state.open) renderMulti(true);
    else setTimeout(() => window.dispatchEvent(new Event('resize')), 0);
  }

  function notifySymbol(symbol, interval) {
    const intervalChanged = interval != null && interval !== lastInterval;
    if (intervalChanged) lastInterval = interval;
    if (suppressNotify) return;
    let key;
    try { key = parseMarketRef(String(symbol).toUpperCase()).key; } catch { return; }
    if (state.open) {
      const pane = activePane();
      if (intervalChanged) setPaneInterval(pane.id, interval);
      if (pane.symbol !== key || state.sync.symbol) {
        const targets = state.sync.symbol ? state.panes : [pane];
        for (const target of targets) {
          target.symbol = key;
          targetOverride = target.id;
          try { gate.send('symbol', { symbol: key }, { force: true }); }
          finally { targetOverride = null; }
        }
        save(); renderTabs();
        // Keep live iframe documents, their views and drawing anchors intact.
        renderedKey = paneKey();
        renderMulti();
        refreshPaneControls();
      }
      return;
    }
    // Single-chart mode is not a tab editor. A watchlist/market pick updates
    // the pane the user is already looking at; only an explicit "+ Grafik" or
    // the split action may append a new pane.
    const pane = state.panes.find(p => p.id === state.active) || state.panes[0];
    if (pane) {
      const nextInterval = intervalChanged && validInterval(interval) ? interval : pane.interval;
      if (pane.symbol !== key || pane.interval !== nextInterval) {
        pane.symbol = key;
        pane.interval = nextInterval;
        save(); renderTabs(); renderMulti();
      }
      return;
    }
    if (!isMarketSymbol(String(symbol || ''))) return;
    const created = { id: nextId++, symbol: key, interval };
    state.panes.push(created); state.active = created.id; save(); renderTabs(); renderMulti(true);
  }

  function refreshPaneControls() {
    for (const pane of state.panes) {
      const cell = document.querySelector(`#multi-grid .multi-cell[data-pane-id="${pane.id}"]`);
      const label = cell?.querySelector('.multi-cell-head span');
      if (label) label.textContent = pane.symbol;
      const select = cell?.querySelector('[data-pane-interval]');
      if (select) select.value = pane.interval;
    }
  }

  function setPaneInterval(id, interval) {
    if (!validInterval(interval)) return false;
    const pane = state.panes.find(p => p.id === id);
    if (!pane) return false;
    const targets = state.sync.interval ? state.panes : [pane];
    for (const target of targets) {
      target.interval = interval;
      targetOverride = target.id;
      try { gate.send('interval', { interval }, { force: true }); }
      finally { targetOverride = null; }
    }
    renderedKey = paneKey();
    save(); refreshPaneControls();
    return true;
  }

  function setSync(type, enabled) {
    if (!(type in syncDefaults)) return false;
    state.sync[type] = !!enabled;
    save();
    document.querySelectorAll('[data-multi-sync]').forEach(input => { input.checked = state.sync[input.dataset.multiSync]; });
    return true;
  }

  function applyWorkspace(workspace) {
    const clean = normalizeWorkspace(workspace);
    if (!clean) throw Error('Geçersiz grafik düzeni');
    // Fail before mutating the current UI if a remote restore cannot be saved.
    localStorage.setItem(STORE, JSON.stringify(clean));
    applyingWorkspace = true;
    try {
      Object.assign(state, clean);
      nextId = Math.max(...state.panes.map(p => p.id)) + 1;
      renderedKey = '';
      setOpen(state.open); renderTabs();
      document.querySelectorAll('[data-multi-sync]').forEach(input => { input.checked = state.sync[input.dataset.multiSync]; });
    } finally { applyingWorkspace = false; }
  }
  function startPersistence(hasLocal) {
    persistence?.start(owner, state, hasLocal).catch(() => onWorkspaceStatus?.('Bulut düzeni okunamadı · yerel kayıt korundu', 'error'));
  }
  function account() {
    const next = getOwner();
    if (next !== owner) {
      persistence?.dispose();
      owner = next; STORE = 'alfa-chart-tabs:v1:' + owner;
      const hasLocal = hasStored(), restored = loadState(STORE);
      contextHadLocal = hasLocal;
      if (!restored.panes.length) restored.panes.push({ id: 1, symbol: getSymbol(), interval: getInterval() });
      for (const pane of restored.panes) pane.interval ||= getInterval();
      applyWorkspace(restored);
      startPersistence(hasLocal);
    } else if (persistence && !persistence.ready) startPersistence(contextHadLocal);
  }

  function paintLayoutButtons() {
    document.querySelectorAll('.layout-buttons [data-layout]').forEach(b =>
      b.setAttribute('aria-pressed', String(Number(b.dataset.layout) === state.layout)));
  }
  function setLayoutMenu(open) {
    const menu = $('multi-layout-menu'), button = $('multi-toggle');
    if (!menu) return;
    menu.hidden = !open;
    button?.setAttribute('aria-expanded', String(!!open));
    if (open) menu.querySelector('[data-layout]')?.focus();
  }
  function renderLayoutButtons() {
    document.querySelectorAll('.layout-buttons').forEach(host => {
      host.innerHTML = LAYOUTS.map(count => {
        const [cols, rows] = LAYOUT_GRID[count];
        return `<button type="button" data-layout="${count}" title="${count} grafik düzeni" aria-label="${count} grafik düzeni" aria-pressed="${count === state.layout}" style="--cols:${cols};--rows:${rows}"><span class="layout-grid" aria-hidden="true">${'<i></i>'.repeat(count)}</span><span class="layout-count">${count}</span></button>`;
      }).join('');
      host.querySelectorAll('[data-layout]').forEach(b => b.onclick = () => applyLayout(Number(b.dataset.layout)));
    });
  }
  function applyLayout(count) {
    if (!CAPACITY[count]) return;
    state.layout = count;
    // Splitting the view duplicates the current charts into the new cells so
    // the user immediately sees side-by-side charts instead of empty slots.
    const seeds = [...state.panes];
    while (seeds.length && state.panes.length < count) {
      const src = seeds[state.panes.length % seeds.length];
      state.panes.push({ id: nextId++, symbol: src.symbol, interval: src.interval });
    }
    if (seeds.length !== state.panes.length) save();
    paintLayoutButtons();
    setLayoutMenu(false);
    if (count === 1) {
      setOpen(false);
      onStatus?.('Tek grafik düzenine dönüldü', 'ok');
    } else {
      setOpen(true);
      onStatus?.(`${count} grafik düzeni açıldı`, 'ok');
    }
  }
  renderLayoutButtons();
  $('multi-toggle')?.addEventListener('click', event => {
    event.stopPropagation();
    const menu = $('multi-layout-menu');
    setLayoutMenu(menu?.hidden !== false);
  });
  document.addEventListener('click', event => {
    const menu = $('multi-layout-menu');
    if (!menu || menu.hidden) return;
    if (event.target.closest('.multi-picker')) return;
    setLayoutMenu(false);
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') setLayoutMenu(false);
  });
  $('multi-exit')?.addEventListener('click', () => setOpen(false));
  function openLayoutLibrary() {
    setLayoutMenu(false);
    const libraryOwner = owner;
    const key = `alfa-layout-library:v1:${owner}`;
    const sizeKey = layout => `alfa-grid-size:v1:${libraryOwner}:${layout}`;
    const modal = chartDialog(`<div class="dialog-header"><h3>Kayıtlı düzenler</h3>
      <button type="button" aria-label="Kapat">${icon('close')}</button></div>
      <p>Bu tarayıcıda semboller, zaman dilimleri, panel boyutları ve senkronizasyon kaydedilir. Çizimler ve indikatörler panelde kalır.</p>
      <form><input aria-label="Düzen adı" maxlength="48" placeholder="Örn. Sabah analizi" required>
      <button type="submit">Kaydet</button></form>
      <div role="status"></div><section></section>`, 'layout-library');
    const box = modal.box, input = box.querySelector('input'), status = box.querySelector('[role=status]');
    box.closest('dialog').setAttribute('aria-label', 'Kayıtlı düzenler');
    box.querySelector('button').onclick = modal.close;
    const read = () => JSON.parse(localStorage.getItem(key) || '[]');
    function run(fn) {
      if (owner !== libraryOwner) return modal.close();
      try { fn(read()); }
      catch { status.textContent = 'Düzen okunamadı veya kaydedilemedi. Tarayıcı depolamasını kontrol et.'; }
    }
    function render(list) {
      const section = box.querySelector('section');
      section.replaceChildren();
      for (const item of list) {
        const layout = normalizeWorkspace(item.layout);
        if (!layout) continue;
        const row = document.createElement('article');
        const summary = layout.panes.slice(0, layout.layout).map(p => `${p.symbol} ${p.interval}`).join(' · ');
        row.innerHTML = `<button type="button">${esc(item.name)}<small>${esc(summary)}</small></button><button type="button">Sil</button>`;
        row.firstElementChild.onclick = () => run(() => {
          const sizes = sizeKey(layout.layout);
          const previous = localStorage.getItem(sizes);
          const writeSize = value => value == null ? localStorage.removeItem(sizes) : localStorage.setItem(sizes, value);
          writeSize(item.sizes);
          try { applyWorkspace(layout); }
          catch (error) { writeSize(previous); throw error; }
          save();
          modal.close();
        });
        row.lastElementChild.onclick = () => run(current => {
          if (!confirm(`“${item.name}” düzeni silinsin mi?`)) return;
          const remaining = current.filter(entry => entry.id !== item.id);
          localStorage.setItem(key, JSON.stringify(remaining));
          render(remaining);
        });
        section.append(row);
      }
    }
    box.querySelector('form').onsubmit = e => {
      e.preventDefault();
      run(list => {
        const name = input.value.trim();
        if (!name) return input.focus();
        const layout = normalizeWorkspace(state);
        if (!layout?.open || layout.layout < 2) {
          status.textContent = 'Kaydetmek için önce çoklu grafik düzeni aç.';
          return;
        }
        const previous = list.find(entry => entry.name === name);
        if (previous && !confirm(`“${name}” düzeni güncellensin mi?`)) return;
        const entry = { id: localId('layout'), name, layout, sizes: localStorage.getItem(sizeKey(layout.layout)) };
        const next = [entry, ...list.filter(item => item !== previous)];
        localStorage.setItem(key, JSON.stringify(next));
        input.value = '';
        status.textContent = 'Düzen kaydedildi.';
        render(next);
      });
    };
    run(render);
  }
  document.querySelectorAll('[data-layout-library]').forEach(button => button.onclick = openLayoutLibrary);
  $('multi-add')?.addEventListener('click', () => openAddDialog());
  window.addEventListener('message', onPaneMessage);
  // Clicks inside iframe documents do not bubble into the parent.
  window.addEventListener('blur', () => setTimeout(() => {
    const frame = document.activeElement;
    const id = Number(frame?.closest?.('.multi-cell')?.dataset.paneId);
    if (id && state.open) activate(id);
  }, 0));
  document.querySelectorAll('[data-multi-sync]').forEach(input => {
    input.checked = state.sync[input.dataset.multiSync];
    input.onchange = () => setSync(input.dataset.multiSync, input.checked);
  });
  // Boot with a restored open layout: the main chart behind the panes adopts
  // the ACTIVE pane's symbol. Without this, the main chart's boot loadMarket
  // (default symbol) fired notifySymbol and overwrote the active pane's
  // remembered symbol with the default (e.g. ETH pane reverted to BTCUSDT
  // on every reload).
  if (state.open) {
    const ap = activePane();
    if (ap && ap.symbol !== getSymbol()) {
      suppressNotify++;
      try { setSymbol?.(ap.symbol); } finally { suppressNotify--; }
    }
  }
  setOpen(state.open);
  renderTabs();
  if (cloudStore) {
    persistence = new WorkspacePersistence({
      store: cloudStore, normalize: normalizeWorkspace, apply: applyWorkspace, onStatus: onWorkspaceStatus,
      onConflict: blocked => { const button = $('workspace-conflict'); if (button) button.hidden = !blocked; }
    });
    $('workspace-conflict')?.addEventListener('click', () => persistence.resolve());
    window.addEventListener('online', () => {
      if (persistence.ready) persistence.flush(); else startPersistence(contextHadLocal);
    });
    window.addEventListener('pagehide', () => persistence.dispose(), { once: true });
    startPersistence(hadLocal);
  }
  return {
    get active() { return state.open ? activePane() : null; },
    get watchTargets() {
      if (!state.open || state.layout < 2) return [];
      const targets = state.sync.symbol ? [] : state.panes.slice(0, capacity()).map((p, i) => ({
        id: p.id, label: `${i + 1}. grafik · ${p.symbol} · ${p.interval}`
      }));
      return [...targets, { id: 'all', label: 'Tüm grafiklerde aç' }];
    },
    openWatchTarget(id, ref) {
      if (!state.open) return false;
      if (id === 'all') return changePaneSymbol(activePane().id, ref, true);
      if (state.sync.symbol || !state.panes.slice(0, capacity()).some(p => p.id === Number(id))) return false;
      return changePaneSymbol(Number(id), ref);
    },
    sendActive(payload) { if (state.open) sendUiToPane(activePane().id, payload); },
    sendAll(payload) { if (!state.open) return; for (const pane of state.panes.slice(0, capacity())) sendUiToPane(pane.id, payload); },
    addPane, removePane, activate, notifySymbol, setOpen, syncFromMain, setPaneInterval, setSync, account,
    get state() { return state; },
    get syncState() {
      return {
        session, parentInstance,
        frames: [...frames.entries()].map(([id, rec]) => ({ id, ready: rec.ready, synced: rec.synced, instance: rec.instance, lastSeq: rec.lastSeq })),
        lastAppliedFromPane
      };
    }
  };
}
