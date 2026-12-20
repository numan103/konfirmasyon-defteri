import { SYMBOLS, REST_ORIGINS, isSpotSymbol, isFreeMarketRef, parseMarketRef, fetchMarketQuotes, fetchSparklineCloses, FREE_REF_SEEDS } from './alfa-charts-data.mjs?v=22';
import { spotMarkets, cleanWatchlist, parseWatchlistText, importPreview, tradingViewSymbolURL, foreignMarkets, WATCHLIST_LIMIT, IMPORT_BYTES,
  LEGACY_TV_LIST, FLAG_COLORS, GROUP_MODES, SORT_MODES, activeList, allWatchlistRefs, classifyWatchlistRef, filteredWatchlistRefs,
  groupWatchlistRefs, legacyWatchlistKeys, mergeLegacyWatchlist, migrateWatchlistDocument, normalizeWatchlistDocument,
  absoluteChange, sortWatchlistRefs, watchlistGroupKey, watchlistKey, watchlistMigrationKey } from './alfa-watchlist-model.mjs?v=17';
// UX Polish 3 keeps the curated catalog and filter engine; only the search surface changes.
import { chartDialog, icon, escapeHTML as esc } from './alfa-chart-ui.mjs?v=13';
const $ = id => document.getElementById(id);
const CATALOG_KEY = 'alfa-spot-catalog:v1';
// Forex pairs from the owner's TradingView list 84359879, all served by the
// existing foreign-market adapters.
const FOREX_WATCHLIST = Object.freeze(['FX_IDC:GBPAUD', 'OANDA:EURUSD', 'OANDA:NZDUSD', 'OANDA:USDJPY', 'OANDA:AUDUSD',
  'FOREXCOM:XAUUSD', 'FX:GBPUSD', 'OANDA:XAGUSD', 'FX:USDCHF', 'OANDA:USDCAD', 'FX:NZDCAD', 'FX:AUDCHF', 'FX:AUDCAD']);
const readJSON = value => { try { return JSON.parse(value || 'null'); } catch { return null; } };
const marketMarks = {
  btc: '₿',
  eth: '<svg viewBox="0 0 16 16" aria-hidden="true"><path fill="currentColor" d="M8 1 3.8 8 8 10.5 12.2 8 8 1Zm0 10.5L3.8 9 8 15l4.2-6-4.2 2.5Z"/></svg>',
  sol: '<svg viewBox="0 0 16 16" aria-hidden="true"><path fill="currentColor" d="M4 3h10l-2 2H2l2-2ZM2 7h10l2 2H4L2 7Zm2 4h10l-2 2H2l2-2Z"/></svg>',
  metal: 'Au',
  index: icon('indicators')
};
export function marketBadge(ref, market) {
  const ticker = String(ref || '').split(':').at(-1);
  const base = String(market?.base || ticker);
  const marketType = String(market?.marketType || '').toLowerCase();
  const kind = base === 'BTC' || /^BTC(?:[.1]|$)/.test(ticker) ? 'btc'
    : base === 'ETH' ? 'eth' : base === 'SOL' ? 'sol'
    : /^(XAU|GOLD|GC1!)/.test(ticker) ? 'metal'
    : marketType === 'forex' ? 'fx'
    : ['index', 'derived'].includes(marketType) ? 'index' : 'asset';
  return `<span class="market-badge market-badge-${kind}" aria-hidden="true">${marketMarks[kind] || esc(base.slice(0, 2))}</span>`;
}
export function formatMarketPrice(value, precision) {
  const n = Number(value);
  if (!Number.isFinite(n)) return '—';
  const digits = Number.isInteger(precision) ? Math.max(0, Math.min(10, precision)) : n > 0 && n < 1 ? Math.min(10, Math.max(4, -Math.floor(Math.log10(n)) + 3)) : 2;
  return n.toLocaleString('tr-TR', { minimumFractionDigits: Math.min(2, digits), maximumFractionDigits: digits });
}
export function formatCompactVolume(value) {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return '—';
  return new Intl.NumberFormat('tr-TR', { notation: 'compact', maximumFractionDigits: 1 }).format(n);
}
// Pure sparkline geometry: normalises closes into an SVG polyline point list.
// Returns null when fewer than two finite positive values survive, so rows
// without a series stay empty instead of drawing a misleading flat line.
export function sparklinePoints(values, width = 64, height = 20, pad = 1.5) {
  const series = (Array.isArray(values) ? values : []).map(Number).filter(n => Number.isFinite(n) && n > 0);
  if (series.length < 2) return null;
  const min = Math.min(...series), max = Math.max(...series), span = max - min;
  const innerW = Math.max(1, width - pad * 2), innerH = Math.max(1, height - pad * 2);
  const points = series.map((v, i) => {
    const x = pad + (series.length === 1 ? innerW / 2 : i * innerW / (series.length - 1));
    const y = span === 0 ? height / 2 : pad + (1 - (v - min) / span) * innerH;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(' ');
  return { points, up: series[series.length - 1] >= series[0] };
}
export class ChartWatchlist {
  constructor({ getOwner, getSelected, onSelect, onHover, getAccessToken, onStatus, getLegacyCloud, onSplit, onTransfer, onAlarm, getTargets, onTarget }) {
    this.getTargets = getTargets;
    this.onTarget = onTarget;
    Object.assign(this, { getOwner, getSelected, onSelect, onHover, getAccessToken, onStatus, getLegacyCloud, onSplit, onTransfer, onAlarm });
    this.abort = new AbortController(); this.quotes = new Map();
    this.sparks = new Map(); this.sparkFetchedAt = new Map();
    this.markets = SYMBOLS.map(symbol => ({ symbol, base: symbol.replace('USDT', ''), quote: 'USDT', precision: 2 }));
    this.marketIndex = new Map(this.markets.map(market => [market.symbol, market]));
    this.doc = normalizeWatchlistDocument(null, SYMBOLS); this.owner = null; this.migrationGeneration = 0; this.search = '';
    this.pickerFilters = { query: '', venue: '', market: '', quote: '' };
    this.catalogState = 'loading'; this.account();
    $('watch-add').onclick = () => this.openPicker();
    // UX Polish 3: import/export/settings/share live in one secondary menu so
    // the primary header stays about the active list and adding symbols.
    $('watch-more').onclick = () => this.toggleWatchOverflow();
    $('watch-import').onclick = () => { this.closeWatchOverflow(); this.openImport(); };
    $('watch-export').onclick = () => { this.closeWatchOverflow(); this.export(); };
    $('watch-share').onclick = () => { this.closeWatchOverflow(); this.share(); };
    $('watch-settings').onclick = () => { this.closeWatchOverflow(); this.openSettings(); };
    $('watch-forex').onclick = () => { this.closeWatchOverflow(); this.addForexPreset(); };
    $('watch-list').onchange = e => this.setActiveList(e.target.value);
    $('watch-list-add').onclick = () => this.openListCreator();
    const inlineForm = $('watch-inline-add');
    if (inlineForm) inlineForm.addEventListener('submit', event => {
      event.preventDefault();
      const input = $('watch-inline-input');
      const ref = this.resolveInlineSymbol(input?.value);
      if (!ref) return;
      if (this.add(ref, { sectionId: $('watch-inline-section')?.value || '' }) && input) input.value = '';
    });
    const scope = $('watch-scope');
    if (scope) {
      ['Kırmızı', 'Turuncu', 'Yeşil', 'Mavi', 'Mor'].forEach((name, i) => scope.add(new Option(name, FLAG_COLORS[i + 1])));
      scope.onchange = () => this.render();
    }
    document.querySelectorAll('[data-watch-sort]').forEach(button => button.onclick = () => {
      const key = button.dataset.watchSort;
      const first = key === 'name' ? 'asc' : 'desc';
      const same = this.settings.sort === key;
      if (same && this.settings.direction !== first) this.settings.sort = 'custom';
      else {
        this.settings.sort = key;
        this.settings.direction = same ? (first === 'asc' ? 'desc' : 'asc') : first;
      }
      this.save();
      this.render();
    });
    $('symbol').onchange = e => this.select(e.target.value);
    document.addEventListener('pointerdown', event => {
      if (!$('watch-overflow')?.hidden && !event.target.closest?.('#watch-overflow, #watch-more')) this.closeWatchOverflow();
    }, { signal: this.abort.signal });
    document.addEventListener('keydown', event => { if (event.key === 'Escape') this.closeWatchOverflow(); }, { signal: this.abort.signal });
    $('watch-rows').addEventListener('contextmenu', event => {
      const row = event.target.closest?.('[data-symbol]');
      event.preventDefault();
      this.openRowMenu(row?.dataset.symbol || this.getSelected(), event.clientX, event.clientY);
    });
    // TradingView-style list travel: arrows move through the visible rows and
    // select the focused pair; Home/End jump to the ends. Buttons keep their
    // native Enter/Space activation.
    $('watch-rows').addEventListener('keydown', event => {
      if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
      const rows = [...$('watch-rows').querySelectorAll('[data-symbol]')];
      if (!rows.length) return;
      const current = rows.indexOf(document.activeElement?.closest?.('[data-symbol]'));
      const next = event.key === 'Home' ? 0 : event.key === 'End' ? rows.length - 1
        : Math.min(rows.length - 1, Math.max(0, (current < 0 ? 0 : current) + (event.key === 'ArrowDown' ? 1 : -1)));
      event.preventDefault();
      const ref = rows[next].dataset.symbol;
      this.select(ref);
      // select() re-renders the rows, which would drop focus to <body>;
      // restore it on the freshly rendered row so arrow travel continues.
      document.querySelector(`#watch-rows [data-symbol="${ref.replace(/"/g, '')}"]`)?.focus();
    });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) this.refreshQuotes(); }, { signal: this.abort.signal });
    this.timer = setInterval(() => { if (!document.hidden) this.refreshQuotes(); }, 15000);
    this.start();
  }
  key() { return watchlistKey(this.owner); }
  toggleWatchOverflow() {
    const menu = $('watch-overflow');
    if (!menu) return;
    menu.hidden = !menu.hidden;
    $('watch-more')?.setAttribute('aria-expanded', String(!menu.hidden));
  }
  closeWatchOverflow() {
    const menu = $('watch-overflow');
    if (!menu || menu.hidden) return;
    menu.hidden = true;
    $('watch-more')?.setAttribute('aria-expanded', 'false');
  }
  get symbols() { return activeList(this.doc)?.symbols || []; }
  set symbols(value) {
    const list = activeList(this.doc);
    if (list) list.symbols = cleanWatchlist(value);
    this.doc.symbols = [...this.symbols];
  }
  get name() { return this.doc.name; }
  set name(value) { this.doc.name = String(value || '').trim().slice(0, 60) || 'İzleme listesi'; }
  get settings() { return this.doc.settings; }
  allSymbols() { return allWatchlistRefs(this.doc); }
  list(id) { return this.doc.lists.find(l => l.id === id) || null; }
  account() {
    const owner = String(this.getOwner?.() || 'guest');
    if (owner === this.owner) return;
    this.modal?.close(); this.modal = null; this.importController?.abort(); this.quoteController?.abort();
    this.owner = owner;
    const generation = ++this.migrationGeneration;
    // Keep the raw persisted value for migration. Normalizing with SYMBOLS is
    // only for immediate display; if nothing was saved, the legacy restore
    // must not inherit those four unedited default symbols.
    this.rawStored = readJSON(localStorage.getItem(this.key()));
    this.doc = normalizeWatchlistDocument(this.rawStored, SYMBOLS);
    this.search = ''; this.render();
    void this.migrateLegacy(owner, generation);
  }
  async migrateLegacy(owner, generation) {
    try {
      if (localStorage.getItem(watchlistMigrationKey(owner)) === '1') return;
      // Let the boot path finish before touching any async cloud client.
      await Promise.resolve();
      let cloud = null;
      // A cloud read failure must never block local legacy data.
      if (typeof this.getLegacyCloud === 'function') {
        try { cloud = await this.getLegacyCloud(owner); } catch { cloud = null; }
      }
      if (generation !== this.migrationGeneration || owner !== this.getOwner()) return;
      const keys = legacyWatchlistKeys(owner), sources = [], favorites = [];
      if (cloud && typeof cloud === 'object') {
        for (const k of keys.lists) if (cloud[k] != null) sources.push(cloud[k]);
        for (const k of keys.favorites) if (cloud[k] != null) favorites.push(cloud[k]);
      }
      for (const k of keys.lists) { const raw = localStorage.getItem(k); if (raw != null) sources.push(raw); }
      for (const k of keys.favorites) { const raw = localStorage.getItem(k); if (raw != null) favorites.push(raw); }
      // A list edit can be saved while the legacy cloud read is in flight.
      const current = readJSON(localStorage.getItem(this.key()));
      const result = migrateWatchlistDocument({ owner, current, sources, favorites });
      if (result.changed) this.doc = result.doc;
      if (!result.shouldMark || !this.save()) return;
      localStorage.setItem(watchlistMigrationKey(owner), '1');
      if (result.added.length) {
        this.render(); this.refreshQuotes();
        this.onStatus(`${result.added.length} eski sembol geri getirildi · listeler korundu`, 'ok');
      }
    } catch { /* A failed cloud read never overwrites local data; retry next boot. */ }
  }
  save() {
    if (this.owner !== this.getOwner()) { this.account(); return false; }
    try { localStorage.setItem(this.key(), JSON.stringify(this.doc)); }
    catch { this.onStatus('Liste kaydedilemedi; tarayıcı depolama alanını kontrol edin.', 'error'); return false; }
    return true;
  }
  info(ref) {
    const spot = this.marketIndex?.get(ref);
    if (spot) return { ...spot, venue: 'BINANCE', marketType: 'spot', label: `${spot.base}/${spot.quote} · Binance Spot`, chartable: true };
    try {
      const market = parseMarketRef(ref);
      return { symbol: ref, base: market.base, quote: market.quote, venue: market.venue, marketType: market.marketType,
        label: market.label, chartable: market.chartable, precision: undefined };
    } catch { return { symbol: ref, base: ref, quote: '', venue: '?', marketType: '', label: ref, chartable: false, precision: undefined }; }
  }
  setMarkets(list) {
    this.markets = Array.isArray(list) ? list : [];
    // A Map keeps quote painting O(1); the old find() over a 2-3k catalogue ran
    // several times per row on every batch update and made phones janky.
    this.marketIndex = new Map(this.markets.map(market => [market.symbol, market]));
  }
  async start() {
    // Known saved pairs do not depend on downloading every exchange symbol.
    this.refreshQuotes();
    await this.loadCatalog();
    if (this.abort.signal.aborted) return;
    this.render(); this.refreshQuotes();
    const shared = new URL(location.href).searchParams.get('watchlist');
    if (shared && shared.length <= 50000) this.openImport(shared);
  }
  async loadCatalog(force = false) {
    if (this.catalogPromise && !force) return this.catalogPromise;
    this.catalogPromise = (async () => {
      if (!force) try {
        const cached = JSON.parse(localStorage.getItem(CATALOG_KEY) || 'null');
        if (cached?.at > Date.now() - 6 * 3600000 && Array.isArray(cached.markets)) {
          this.setMarkets(spotMarkets({ symbols: cached.markets.map(m => ({ symbol: m.symbol, baseAsset: m.base, quoteAsset: m.quote, status: 'TRADING', isSpotTradingAllowed: true,
            filters: [{ filterType: 'PRICE_FILTER', tickSize: Number.isInteger(m.precision) ? String(10 ** -m.precision) : '.01' }] })) }));
          this.catalogState = 'ready'; return;
        }
      } catch {}
      for (const origin of REST_ORIGINS) {
        try {
          const response = await fetch(origin + '/api/v3/exchangeInfo', { cache: 'no-store', signal: AbortSignal.any([this.abort.signal, AbortSignal.timeout(12000)]) });
          if (!response.ok) continue;
          this.setMarkets(spotMarkets(await response.json())); this.catalogState = 'ready';
          try { localStorage.setItem(CATALOG_KEY, JSON.stringify({ at: Date.now(), markets: this.markets })); } catch {}
          return;
        } catch { if (this.abort.signal.aborted) return; }
      }
      this.catalogState = 'error';
    })();
    await this.catalogPromise;
    this.renderPicker?.();
  }
  valid(ref) {
    try { parseMarketRef(ref); } catch (e) { this.onStatus(e.message || 'Desteklenmeyen sembol', 'error'); return false; }
    if (isSpotSymbol(ref) && this.catalogState === 'ready' && !this.markets.some(m => m.symbol === ref)) {
      this.onStatus('Bu parite işleme açık Binance Spot kataloğunda yok.', 'error'); return false;
    }
    return true;
  }
  select(ref) { if (this.valid(ref)) { this.onSelect(ref); this.render(); } }
  resolveInlineSymbol(raw) {
    let value = String(raw || '').trim().toUpperCase().replace(/\s+/g, '');
    if (!value) return '';
    value = value.replace('/', '');
    if (value.includes(':')) return value;
    if (this.marketIndex?.has(value)) return value;
    if (value === 'XAUUSD') return 'FX:XAUUSD';
    return /^[A-Z0-9.]+$/.test(value) ? value : '';
  }
  add(ref, { sectionId = '' } = {}) {
    this.account();
    const list = activeList(this.doc);
    const already = this.symbols.includes(ref);
    if (already && !sectionId) return true;
    if (!already && this.allSymbols().length >= WATCHLIST_LIMIT) { this.onStatus('İzleme listesi en fazla 200 sembol içerebilir.', 'error'); return false; }
    if (!this.valid(ref)) return false;
    if (list && !list.symbols.includes(ref)) list.symbols.push(ref);
    if (sectionId && list) {
      const section = (list.sections || []).find(item => item.id === sectionId);
      if (section) {
        for (const item of list.sections) item.symbols = item.symbols.filter(symbol => symbol !== ref);
        section.symbols.push(ref);
      }
    }
    this.doc.symbols = [...this.symbols];
    this.save(); this.render(); this.renderPicker?.(); this.refreshQuotes();
    return true;
  }
  createList(name, color) {    const base = String(name || '').trim().slice(0, 60) || 'Yeni liste';
    const root = watchlistGroupKey(base);
    let id = root, n = 2;
    while (this.list(id)) id = `${root}-${n++}`.slice(0, 40);
    this.doc.lists.push({ id, name: base, symbols: [], color: color || '#7da4ff', collapsed: false });
    this.doc.activeListId = id;
    this.doc.symbols = [];
    return id;
  }
  addForexPreset() {
    const list = activeList(this.doc);
    if (!list) return;
    const missing = FOREX_WATCHLIST.filter(ref => !this.allSymbols().includes(ref));
    if (this.allSymbols().length + missing.length > WATCHLIST_LIMIT) {
      this.onStatus?.('İzleme listesi en fazla 200 sembol içerebilir.', 'error'); return;
    }
    for (const ref of missing) if (!list.symbols.includes(ref)) list.symbols.push(ref);
    this.doc.symbols = [...this.symbols];
    if (!this.save()) return;
    this.render(); this.refreshQuotes();
    this.onStatus?.(missing.length ? `${missing.length} forex paritesi eklendi` : 'Forex pariteleri zaten listende', 'ok');
  }
  openListCreator() {
    this.modal?.close();
    const modal = this.modal = chartDialog(`<h3>Yeni liste</h3>
      <form id="watch-new-list-form"><label>Liste adı <input id="watch-new-list-name" maxlength="60" required autocomplete="off" placeholder="Örn. Kripto takip"></label>
      <label>Renk <input id="watch-new-list-color" type="color" value="#7da4ff"></label>
      <button type="submit">Oluştur</button></form>`, 'watchlist-settings-dialog');
    modal.box.querySelector('form').onsubmit = event => {
      event.preventDefault();
      const name = modal.box.querySelector('#watch-new-list-name').value.trim();
      if (!name) return;
      const id = this.createList(name, modal.box.querySelector('#watch-new-list-color').value);
      if (!this.save()) return;
      this.render(); this.refreshQuotes();
      this.onStatus?.(`${this.list(id)?.name || name} listesi eklendi`, 'ok');
      modal.close();
    };
    modal.box.querySelector('#watch-new-list-name').focus();
  }
  remove(symbol) { this.symbols = this.symbols.filter(s => s !== symbol); this.save(); this.render(); }
  setActiveList(id) {
    if (!this.list(id) || id === this.doc.activeListId) return;
    this.doc.activeListId = id; this.doc.symbols = [...this.symbols];
    this.save(); this.render(); this.openSettingsIfOpen?.(); this.refreshQuotes();
  }
  toggleStar(ref) {
    const flag = this.doc.flags[ref] ||= {};
    if (flag.starred) delete flag.starred; else flag.starred = true;
    if (!Object.keys(flag).length) delete this.doc.flags[ref];
    this.save(); this.render();
  }
  cycleFlag(ref) {
    const flag = this.doc.flags[ref] ||= {}, current = FLAG_COLORS.indexOf(flag.color || '');
    const next = FLAG_COLORS[(current + 1) % FLAG_COLORS.length];
    if (next) flag.color = next; else delete flag.color;
    if (!Object.keys(flag).length) delete this.doc.flags[ref];
    this.save(); this.render();
  }
  moveToSection(ref, sectionKey, { target = '', position = 'before' } = {}) {
    const list = activeList(this.doc);
    if (!list || !this.valid(ref) || target === ref) return false;
    const rawKey = String(sectionKey || '');
    const sectionId = rawKey.startsWith('section-') ? rawKey.slice(8) : '';
    const sections = list.sections || (list.sections = []);
    const targetSection = sectionId ? sections.find(section => section.id === sectionId) : null;
    if (sectionId && !targetSection) return false;
    // The active list is the master order. Section drops reorder that list as
    // well as the section membership so the sequence survives a reload.
    const ordered = [...this.symbols];
    const from = ordered.indexOf(ref);
    if (from < 0) return false;
    ordered.splice(from, 1);
    const targetRef = target && target !== ref ? target : '';
    let index = targetRef ? ordered.indexOf(targetRef) : -1;
    if (index < 0 && targetSection) index = ordered.findIndex(symbol => symbol !== ref && targetSection.symbols.includes(symbol));
    if (index < 0) index = ordered.length;
    else if (position === 'after') index += 1;
    ordered.splice(index, 0, ref);
    for (const section of sections) section.symbols = section.symbols.filter(symbol => symbol !== ref && ordered.includes(symbol));
    if (targetSection) {
      if (targetRef && targetSection.symbols.includes(targetRef)) {
        const at = targetSection.symbols.indexOf(targetRef) + (position === 'after' ? 1 : 0);
        targetSection.symbols.splice(at, 0, ref);
      } else targetSection.symbols.unshift(ref);
    }
    const rank = new Map(ordered.map((symbol, i) => [symbol, i]));
    for (const section of sections) section.symbols = [...new Set(section.symbols)].sort((a, b) => rank.get(a) - rank.get(b));
    this.settings.sort = 'custom';
    this.symbols = ordered;
    this.save(); this.render();
    this.onStatus?.(`${ref} ${sectionId ? 'seçili bölüme' : 'Diğer bölümüne'} taşındı`, 'ok');
    return true;
  }
  rowHTML(ref, selected) {
    const info = this.info(ref), venue = esc(info.venue);
    const ticker = ref.slice(ref.indexOf(':') + 1);
    const flag = this.doc.flags[ref] || {}, color = this.settings.showFlags && FLAG_COLORS.includes(flag.color) ? flag.color : '';
    const quote = this.settings.showQuotes ? `<span class="watch-quote"><span class="watch-price" data-watch-price="${esc(ref)}">—</span><span class="watch-abschange" data-watch-abschange="${esc(ref)}">—</span><small class="watch-change" data-watch-change="${esc(ref)}">—</small></span>` : '';
    return `<div class="watch-item${this.settings.compact ? ' watch-compact' : ''}"><button type="button" class="watch-row${ref === selected ? ' watch-row-active' : ''}${ref.includes(':') ? ' watch-row-qualified' : ''}" data-drag-symbol="${esc(ref)}" data-symbol="${esc(ref)}" aria-label="${esc(info.label)} · basıp sürükleyerek sırala" aria-pressed="${ref === selected}">
      <span class="watch-symbol"${color ? ` style="--flag-color:${color}"` : ''} title="${esc(info.label)}">${marketBadge(ref, info)}<span class="watch-symbol-label"><strong>${esc(ticker)}</strong><small>${venue}</small></span></span>
      ${quote}</button>
      <button type="button" class="watch-remove" data-watch-remove="${esc(ref)}" aria-label="${esc(ref)} listeden sil" title="Listeden sil">${icon('delete')}</button></div>`;
  }
  render() {
    document.querySelectorAll('[data-watch-sort]').forEach(button => {
      const active = this.settings.sort === button.dataset.watchSort;
      button.dataset.order = active ? this.settings.direction : '';
      button.setAttribute('aria-pressed', String(active));
      button.title = active ? (this.settings.direction === 'asc' ? 'Artan sıra' : 'Azalan sıra') : 'Sırala';
    });
    const selected = this.getSelected();
    const select = $('symbol'); select.replaceChildren();
    for (const ref of [...new Set([selected, ...this.allSymbols()])]) {
      try { parseMarketRef(ref); } catch { continue; }
      const o = document.createElement('option'); o.value = o.textContent = ref; select.append(o);
    }
    select.value = selected;
    const active = activeList(this.doc);
    $('watchlist-title').textContent = active?.name || this.name;
    $('watchlist-title').title = $('watchlist-title').textContent;
    const listSelect = $('watch-list');
    if (listSelect) {
      listSelect.replaceChildren();
      for (const list of this.doc.lists) {
        const o = document.createElement('option'); o.value = list.id; o.textContent = list.name; listSelect.append(o);
      }
      listSelect.value = this.doc.activeListId;
    }
    const inlineSection = $('watch-inline-section');
    if (inlineSection) {
      const previous = inlineSection.value;
      const sections = active?.sections || [];
      inlineSection.replaceChildren(new Option('Genel', ''));
      sections.forEach(section => inlineSection.add(new Option(section.name, section.id)));
      inlineSection.hidden = !sections.length;
      if (sections.some(section => section.id === previous)) inlineSection.value = previous;
    }
    const inlineInput = $('watch-inline-input');
    if (inlineInput) inlineInput.setAttribute('aria-label', (active?.name || 'İzleme listesi') + ' listesine sembol ekle');
    const filter = $('watch-scope')?.value;
    const visible = sortWatchlistRefs(filteredWatchlistRefs(this.symbols, this.search), this.settings, this.quotes).filter(ref => {
      if (!filter) return true;
      const flag = this.doc.flags[ref];
      if (filter === 'stars') return flag?.starred;
      if (filter === 'flags') return flag?.color;
      if (filter === 'up') return this.quotes.get(ref)?.change > 0;
      if (filter === 'down') return this.quotes.get(ref)?.change < 0;
      return flag?.color === filter;
    });
    const sections = activeList(this.doc)?.sections || [];
    const groupedRefs = new Set(sections.flatMap(section => section.symbols));
    const groups = sections.length ? [
      ...sections.map(section => ({ id: `section-${section.id}`, sectionId: section.id, name: section.name, refs: visible.filter(ref => section.symbols.includes(ref)) })),
      { id: 'unassigned', name: 'Diğer', refs: visible.filter(ref => !groupedRefs.has(ref)) }
    ].filter(group => group.refs.length || group.id !== 'unassigned') :
      this.settings.groupBy === 'none' ? [{ id: 'all', name: '', refs: visible }] : groupWatchlistRefs(visible, this.settings.groupBy);
    $('watch-rows').innerHTML = groups.filter(group => !filter || group.refs.length).map(group => {
      const key = watchlistGroupKey(group.id), collapsed = !!this.settings.collapsedGroups[key];
      const remove = group.sectionId ? `<button type="button" class="watch-group-remove" data-watch-remove-section="${esc(group.sectionId)}" aria-label="${esc(group.name)} bölümünü sil" title="Bölümü sil">${icon('delete')}</button>` : '';
      const head = key === 'all' ? '' : `<div class="watch-group-toolbar"><button type="button" class="watch-group-head" data-watch-group="${esc(key)}" aria-expanded="${!collapsed}">${icon('chevron')}<strong>${esc(group.name)}</strong></button>${remove}</div>`;
      const rows = collapsed ? '' : group.refs.map(ref => this.rowHTML(ref, selected)).join('');
      return `<section class="watch-group${collapsed ? ' collapsed' : ''}" data-watch-group-section="${esc(key)}" data-watch-section="${esc(key)}">${head}${rows}</section>`;
    }).join('') || '<p class="watch-empty">Bu listede eşleşen sembol yok.<br>+ ile sembol ekle veya liste içe aktar.</p>';
    if (filter && !visible.length) {
      const clear = document.createElement('button');
      clear.className = 'watch-clear-scope';
      clear.textContent = 'Eşleşme yok · Tümünü göster';
      clear.onclick = () => { $('watch-scope').value = ''; this.render(); };
      $('watch-rows').replaceChildren(clear);
    }
    $('watch-rows').querySelectorAll('[data-symbol]').forEach(b => {
      b.onclick = () => { if (this._suppressRowClick) return; this.select(b.dataset.symbol); };
      // Double-click opens the pair in its own pane, like TradingView.
      b.ondblclick = () => { if (this._suppressRowClick) return; this.onSplit?.(b.dataset.symbol); };
      b.addEventListener('pointerenter', () => { if (!this.pointerDrag) this.onHover?.(b.dataset.symbol); });
      b.addEventListener('focus', () => this.onHover?.(b.dataset.symbol));
    });
    $('watch-rows').querySelectorAll('[data-watch-remove]').forEach(b => b.onclick = event => {
      event.stopPropagation();
      const ref = b.dataset.watchRemove;
      this.remove(ref);
      this.onStatus?.(`${ref} izleme listesinden silindi`, 'ok');
    });
    $('watch-rows').querySelectorAll('[data-watch-group]').forEach(b => b.onclick = () => {
      const key = b.dataset.watchGroup;
      if (this.settings.collapsedGroups[key]) delete this.settings.collapsedGroups[key];
      else this.settings.collapsedGroups[key] = true;
      this.save(); this.render();
    });
    $('watch-rows').querySelectorAll('[data-watch-remove-section]').forEach(button => button.onclick = () => {
      const list = activeList(this.doc);
      const section = list?.sections?.find(item => item.id === button.dataset.watchRemoveSection);
      if (!section || !confirm(`“${section.name}” bölümü silinsin mi? Pariteler izleme listesinde kalacak.`)) return;
      const sections = list.sections, collapsedGroups = this.settings.collapsedGroups;
      const key = watchlistGroupKey(`section-${section.id}`), wasCollapsed = collapsedGroups[key];
      list.sections = sections.filter(item => item !== section);
      delete collapsedGroups[key];
      if (this.save()) this.onStatus?.(`${section.name} bölümü silindi`, 'ok');
      else {
        list.sections = sections;
        if (wasCollapsed) collapsedGroups[key] = wasCollapsed;
      }
      this.render();
      $('watch-list')?.focus({ preventScroll: true });
    });
    // Press-and-drag reorder (mouse immediately, touch after a short hold):
    // the dragged row follows the pointer in flow, and the drop commits through
    // moveToSection so the master order and section membership survive reloads.
    const rowsHost = $('watch-rows');
    if (!rowsHost.dataset.pointerDragWired) {
      rowsHost.dataset.pointerDragWired = '1';
      const engage = drag => {
        if (!drag || drag.engaged) return;
        drag.engaged = true;
        this.pointerDrag = true;
        this.dragSymbol = drag.ref;
        drag.row.classList.add('dragging');
        drag.item?.classList.add('watch-dragging');
        if (drag.item) drag.item.style.touchAction = 'none';
        try { drag.row.setPointerCapture(drag.pointerId); } catch {}
      };
      rowsHost.addEventListener('pointerdown', event => {
        if (event.button !== undefined && event.button !== 0) return;
        if (event.target.closest?.('[data-watch-remove]')) return;
        const row = event.target.closest?.('[data-symbol]');
        if (!row || !rowsHost.contains(row)) return;
        const drag = {
          pointerId: event.pointerId, ref: row.dataset.symbol, row,
          item: row.closest('.watch-item'), startX: event.clientX, startY: event.clientY,
          pointerType: event.pointerType || 'mouse', engaged: false, target: '', position: 'before', sectionKey: ''
        };
        this._rowDrag = drag;
        if (drag.pointerType === 'touch') drag.timer = setTimeout(() => engage(drag), 350);
      });
      rowsHost.addEventListener('pointermove', event => {
        const drag = this._rowDrag;
        if (!drag || event.pointerId !== drag.pointerId) return;
        if (!drag.engaged) {
          if (drag.pointerType === 'touch') return;
          if (Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) < 6) return;
          engage(drag);
        }
        event.preventDefault();
        const hit = document.elementFromPoint(event.clientX, event.clientY);
        const targetRow = hit?.closest?.('[data-symbol]');
        const targetItem = targetRow?.closest('.watch-item');
        const section = hit?.closest?.('[data-watch-section]');
        drag.sectionKey = section?.dataset.watchSection || '';
        drag.target = targetRow && targetRow.dataset.symbol !== drag.ref ? targetRow.dataset.symbol : '';
        if (targetItem && drag.item && targetItem !== drag.item && targetItem.parentElement) {
          const rect = targetItem.getBoundingClientRect();
          drag.position = event.clientY > rect.top + rect.height / 2 ? 'after' : 'before';
          if (drag.position === 'after') targetItem.parentElement.insertBefore(drag.item, targetItem.nextSibling);
          else targetItem.parentElement.insertBefore(drag.item, targetItem);
        }
        rowsHost.querySelectorAll('[data-watch-section].drag-target').forEach(node => {
          if (node !== section) node.classList.remove('drag-target');
        });
        if (section && targetItem !== drag.item) section.classList.add('drag-target');
      });
      const finishRowDrag = event => {
        const drag = this._rowDrag;
        if (!drag || event.pointerId !== drag.pointerId) return;
        this._rowDrag = null;
        clearTimeout(drag.timer);
        this.pointerDrag = false;
        this.dragSymbol = null;
        if (!drag.engaged) return;
        drag.row.classList.remove('dragging');
        drag.item?.classList.remove('watch-dragging');
        if (drag.item) drag.item.style.touchAction = '';
        try { if (drag.row.hasPointerCapture(event.pointerId)) drag.row.releasePointerCapture(event.pointerId); } catch {}
        rowsHost.querySelectorAll('.drag-target').forEach(node => node.classList.remove('drag-target'));
        if (event.type === 'pointerup' && drag.pointerType === 'touch' && !drag.target &&
            Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) < 8) {
          this._suppressRowClick = true;
          setTimeout(() => { this._suppressRowClick = false; }, 0);
          this.openRowMenu(drag.ref, event.clientX, event.clientY);
          return;
        }
        this._suppressRowClick = true;
        setTimeout(() => { this._suppressRowClick = false; }, 0);
        if (drag.target) this.moveToSection(drag.ref, drag.sectionKey, { target: drag.target, position: drag.position });
        else if (drag.sectionKey) this.moveToSection(drag.ref, drag.sectionKey, {});
        else this.render();
      };
      rowsHost.addEventListener('pointerup', finishRowDrag);
      rowsHost.addEventListener('pointercancel', finishRowDrag);
    }
    this.paintQuotes();
    void this.refreshSparklines();
  }
  paintSparkline(ref) {
    const el = document.querySelector(`[data-watch-spark="${ref}"]`);
    if (!el || (this.settings && !this.settings.showSparkline)) return;
    const closes = this.sparks.get(ref);
    const geom = sparklinePoints(closes);
    if (!geom) { if (el.dataset.sparkKey !== '') { el.innerHTML = ''; el.dataset.sparkKey = ''; } return; }
    const key = closes.join(',');
    if (el.dataset.sparkKey === key) return;
    el.dataset.sparkKey = key;
    el.className = `watch-spark ${geom.up ? 'up' : 'down'}`;
    el.innerHTML = `<svg viewBox="0 0 64 20" preserveAspectRatio="none" aria-hidden="true"><polyline points="${geom.points}"/></svg>`;
  }
  async refreshSparklines() {
    if (typeof document !== 'undefined' && document.body?.classList.contains('embed-chart')) return;
    if (!this.settings.showSparkline || this.abort.signal.aborted || this.sparkRefreshing) return;
    const now = Date.now();
    const wanted = this.symbols.filter(ref => {
      const at = this.sparkFetchedAt.get(ref);
      return !at || now - at > 300000;
    }).slice(0, 40);
    if (!wanted.length) return;
    this.sparkController?.abort();
    const controller = this.sparkController = new AbortController();
    const signal = AbortSignal.any([this.abort.signal, controller.signal]);
    this.sparkRefreshing = true;
    try {
      for (let i = 0; i < wanted.length; i += 6) {
        if (signal.aborted) return;
        const batch = wanted.slice(i, i + 6);
        await Promise.allSettled(batch.map(async ref => {
          try {
            const closes = await fetchSparklineCloses(ref, AbortSignal.any([signal, AbortSignal.timeout(10000)]));
            if (signal.aborted) return;
            this.sparkFetchedAt.set(ref, Date.now());
            if (closes) { this.sparks.set(ref, closes); this.paintSparkline(ref); }
          } catch { this.sparkFetchedAt.set(ref, Date.now()); }
        }));
      }
    } finally { if (controller === this.sparkController) this.sparkRefreshing = false; }
  }
  updateQuote(symbol, price, at = Date.now()) {
    if (!Number.isFinite(price) || price <= 0 || !Number.isFinite(at) || at <= 0) return;
    const previous = this.quotes.get(symbol);
    if (previous?.at > at) return;
    this.quotes.set(symbol, { ...previous, price, at, receivedAt: Date.now() }); this.paintQuotes([symbol]);
  }
  paintQuotes(symbols = this.allSymbols()) {
    for (const symbol of symbols) {
      const q = this.quotes.get(symbol), price = document.querySelector(`[data-watch-price="${symbol}"]`), change = document.querySelector(`[data-watch-change="${symbol}"]`);
      if (!q || !price) continue;
      const info = this.info(symbol);
      const previousPrice = Number(price.dataset.price);
      const fullPrice = formatMarketPrice(q.price, info.precision);
      price.textContent = q.price >= 1e8 ? formatCompactVolume(q.price) : fullPrice;
      // Flash the row price toward its last move direction, TradingView-style.
      if (Number.isFinite(previousPrice) && previousPrice > 0 && q.price !== previousPrice) {
        price.classList.remove('flash-up', 'flash-down');
        void price.offsetWidth;
        price.classList.add(q.price > previousPrice ? 'flash-up' : 'flash-down');
      }
      price.dataset.price = q.price;
      const knownTime = Number.isFinite(q.at) && q.at > 0;
      const freshness = !knownTime ? 'Kaynak fiyat zamanı bilinmiyor' : Date.now() - q.at > 120000 ? 'Gecikmiş / piyasa kapalı olabilir' : 'Kaynak fiyatı güncel';
      price.dataset.freshness = !knownTime ? 'unknown' : Date.now() - q.at > 120000 ? 'stale' : 'current';
      const range = Number.isFinite(q.high) && Number.isFinite(q.low)
        ? `24s yüksek ${formatMarketPrice(q.high, info.precision)} · düşük ${formatMarketPrice(q.low, info.precision)}` : '';
      price.title = [q.source || info.label, range, knownTime ? new Date(q.at).toLocaleTimeString('tr-TR') : '', freshness].filter(Boolean).join(' · ');
      price.title = `${fullPrice} · ${price.title}`;
      price.setAttribute('aria-label', price.title);
      if (change && Number.isFinite(q.change)) {
        change.textContent = `${q.change >= 0 ? '+' : ''}${q.change.toFixed(2)}%`;
        change.className = `watch-change ${q.change >= 0 ? 'up' : 'down'}`;
        change.title = 'Son 24 saat';
      }
      const absChange = document.querySelector(`[data-watch-abschange="${symbol}"]`);
      if (absChange) {
        const abs = absoluteChange(q);
        if (abs != null && Number.isFinite(abs)) {
          const full = `${abs >= 0 ? '+' : ''}${formatMarketPrice(abs, info.precision)}`;
          absChange.textContent = Math.abs(abs) >= 1e7 ? `${abs < 0 ? '−' : '+'}${formatCompactVolume(Math.abs(abs))}` : full;
          absChange.title = full;
          absChange.className = `watch-abschange ${abs >= 0 ? 'up' : 'down'}`;
        }
      }
      const volume = document.querySelector(`[data-watch-volume="${symbol}"]`);
      if (volume && Number.isFinite(q.volume)) {
        volume.textContent = formatCompactVolume(q.volume);
        volume.title = `24s hacim · ${formatMarketPrice(q.volume, info.precision)}`;
      }
      if (this.sparks?.size) this.paintSparkline(symbol);
    }
  }
  async refreshQuotes() {
    if (typeof document !== 'undefined' && document.body?.classList.contains('embed-chart')) return;
    if (!this.symbols.length || this.abort.signal.aborted) return;
    // Do not keep cancelling a slow batch every time the UI renders/adds a row.
    if (this.quoteRefreshing && !this.quoteController?.signal.aborted) return;
    this.quoteController?.abort();
    const owner = this.owner, symbols = [...this.allSymbols()]; this.quoteController = new AbortController();
    // Prioritization changes request order only, never the saved list/order.
    // FX:XAUUSD is TradingView's FXCM gold symbol.
    const priority = [...new Set([this.getSelected?.(), 'BTCUSDT', 'BINANCE:BTCUSDT', 'FX:XAUUSD'])]
      .filter(ref => symbols.includes(ref));
    const remaining = symbols.filter(ref => !priority.includes(ref));
    const batches = priority.map(ref => [ref]);
    for (let i = 0; i < remaining.length; i += 20) batches.push(remaining.slice(i, i + 20));
    const controller = this.quoteController;
    this.quoteRefreshing = true;
    const signal = AbortSignal.any([this.abort.signal, this.quoteController.signal]);
    try {
      const needsAuth = symbols.some(ref => !isSpotSymbol(ref) && !isFreeMarketRef(ref));
      const token = needsAuth ? await this.getAccessToken() : '';
      if (owner !== this.owner || signal.aborted) return;
      let offset = 0;
      await Promise.all(Array.from({ length: Math.min(3, priority.length || batches.length) }, async () => {
        while (offset < batches.length && !signal.aborted && owner === this.owner) {
          const batch = batches[offset++];
          try {
            const quotes = await fetchMarketQuotes(batch, AbortSignal.any([signal, AbortSignal.timeout(12000)]), fetch, token);
            if (owner !== this.owner || signal.aborted) return;
            for (const [ref, quote] of Object.entries(quotes)) {
              const previous = this.quotes.get(ref);
              if (Number.isFinite(quote.price) && quote.price > 0 && !(previous?.at && quote.at && previous.at > quote.at)) this.quotes.set(ref, quote);
            }
            this.paintQuotes(Object.keys(quotes));
          } catch { /* Preserve other batches and stale values; freshness stays honest. */ }
        }
      }));
    } catch { /* Token/network failure never clears the last known quotes. */ }
    finally {
      if (controller === this.quoteController) this.quoteRefreshing = false;
      if (!signal.aborted && !this.dragSymbol && this.doc && (['change', 'changeAbs', 'price', 'volume'].includes(this.doc.settings.sort) || ['up','down'].includes($('watch-scope')?.value))
        && !$('watch-rows').matches(':hover,:focus-within')) this.render();
      else this.paintQuotes();
    }
  }
  closeRowMenu() {
    document.getElementById('watch-context-menu')?.remove();
    this.rowMenu?.close();
    this.rowMenu = null;
  }
  openRowMenu(ref, clientX, clientY) {
    this.closeRowMenu();
    const menu = document.createElement('div');
    menu.id = 'watch-context-menu';
    menu.className = 'watch-context-menu';
    menu.setAttribute('role', 'menu');
    const sections = activeList(this.doc)?.sections || [];
    menu.innerHTML = `<strong>${esc(ref)}</strong>
      ${(this.getTargets?.() || []).map(target => `<button type="button" role="menuitem" data-watch-action="pane:${esc(target.id)}">${esc(target.label)}</button>`).join('')}
      <button type="button" data-watch-action="section-add" role="menuitem">Bölüm ekle…</button>
      ${sections.map(section => `<button type="button" data-watch-action="section:${esc(section.id)}" role="menuitem">${esc(section.name)} bölümüne taşı</button>`).join('')}
      ${sections.length ? '<button type="button" data-watch-action="section:none" role="menuitem">Bölümden çıkar</button>' : ''}
      <button type="button" data-watch-action="open" role="menuitem">Bu grafikte aç</button>
      <button type="button" data-watch-action="alarm" role="menuitem">Alarm kur</button>
      <button type="button" data-watch-action="split" role="menuitem">Yeni grafikte aç</button>
      <button type="button" data-watch-action="transfer" role="menuitem">Aktif grafiğe aktar</button>
      <button type="button" data-watch-action="star" role="menuitem">Favoriyi aç / kapat</button>
      <div class="watch-colors">${FLAG_COLORS.map((color,i) => `<button type="button" data-watch-action="color:${i}" aria-label="${['Etiketi kaldır','Kırmızı','Turuncu','Yeşil','Mavi','Mor'][i]}" aria-pressed="${(this.doc.flags[ref]?.color || '') === color}" style="--chip:${color || 'transparent'}">${color ? '' : '×'}</button>`).join('')}</div>
      <button type="button" data-watch-action="remove" role="menuitem">Listeden çıkar</button>`;
    document.body.append(menu);
    const x = Math.min(clientX, window.innerWidth - menu.offsetWidth - 8);
    const y = Math.min(clientY, window.innerHeight - menu.offsetHeight - 8);
    menu.style.left = Math.max(8, x) + 'px';
    menu.style.top = Math.max(8, y) + 'px';
    menu.querySelectorAll('[data-watch-action]').forEach(button => button.onclick = () => {
      const action = button.dataset.watchAction;
      this.closeRowMenu();
      if (action === 'open') this.select(ref);
      else if (action.startsWith('pane:')) this.onTarget?.(action.slice(5), ref);
      else if (action === 'alarm') { if (this.onAlarm) this.onAlarm(ref); else this.select(ref); }
      else if (action === 'section-add') this.openSectionEditor(ref);
      else if (action.startsWith('section:')) {
        const id = action.slice(8);
        for (const section of activeList(this.doc)?.sections || []) {
          section.symbols = section.symbols.filter(symbol => symbol !== ref);
          if (section.id === id) section.symbols.push(ref);
        }
        this.save(); this.render();
      }
      else if (action === 'split') this.onSplit?.(ref);
      else if (action === 'transfer') this.onTransfer?.(ref);
      else if (action === 'star') this.toggleStar(ref);
      else if (action.startsWith('color:')) {
        const color = FLAG_COLORS[Number(action.slice(6))];
        const flag = this.doc.flags[ref] ||= {};
        if (color) flag.color = color; else delete flag.color;
        if (!Object.keys(flag).length) delete this.doc.flags[ref];
        this.save(); this.render();
      }
      else if (action === 'remove') this.remove(ref);
    });
    const outside = event => { if (!menu.contains(event.target)) this.closeRowMenu(); };
    const escape = event => { if (event.key === 'Escape') this.closeRowMenu(); };
    document.addEventListener('pointerdown', outside, { signal: this.abort.signal });
    document.addEventListener('keydown', escape, { signal: this.abort.signal });
    this.rowMenu = { close: () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape);
      menu.remove();
    } };
  }
  openSectionEditor(ref) {
    this.modal?.close();
    const modal = this.modal = chartDialog(`<h3>Bölüm ekle</h3>
      <form id="watch-section-form"><label>Bölüm adı <input id="watch-section-name" maxlength="60" required autocomplete="off"></label>
      <button id="watch-section-save" type="submit">Ekle</button></form>`, 'watch-section-dialog');
    modal.box.querySelector('form').onsubmit = event => {
      event.preventDefault();
      const name = modal.box.querySelector('#watch-section-name').value.trim();
      if (!name) return;
      const list = activeList(this.doc);
      if (!list || (list.sections?.length || 0) >= 40) return;
      list.sections ||= [];
      for (const section of list.sections) section.symbols = section.symbols.filter(symbol => symbol !== ref);
      list.sections.push({ id: `s-${Date.now().toString(36)}`, name, symbols: list.symbols.includes(ref) ? [ref] : [] });
      this.save(); this.render(); modal.close();
    };
    modal.box.querySelector('#watch-section-name').focus();
  }
  openExplorer(initialQuery = '') {
    this.modal?.close();
    const toEntry = d => ({ ref: d.key || d.ref || d.symbol, base: d.base, quote: d.quote, venue: d.venue,
      marketType: (d.marketType || '').toUpperCase(), label: d.label, chartable: d.chartable !== false });
    // A failed catalog fetch must not leave an empty explorer. These are the
    // default Binance Spot pairs the chart itself already supports.
    const fallbackSpots = [...SYMBOLS, 'ETHBTC'].map(ref => {
      const quote = ['USDT', 'USDC', 'FDUSD', 'BTC', 'ETH'].find(q => ref.endsWith(q)) || 'USDT';
      return { ref, base: ref.slice(0, -quote.length), quote, venue: 'BINANCE', marketType: 'SPOT',
        label: `${ref.slice(0, -quote.length)}/${quote} · Binance Spot`, chartable: true };
    });
    const spots = (this.markets.length ? this.markets.map(m => ({ ref: m.symbol, base: m.base, quote: m.quote, venue: 'BINANCE',
      marketType: 'SPOT', label: `${m.base}/${m.quote} · Binance Spot`, chartable: true })) : fallbackSpots);
    const foreign = foreignMarkets().map(m => toEntry(m));
    const seeds = FREE_REF_SEEDS.map(ref => { try { return toEntry(parseMarketRef(ref)); } catch { return null; } }).filter(Boolean);
    const all = [...new Map([...spots, ...foreign, ...seeds].filter(m => m?.ref).map(item => [item.ref, item])).values()];
    const simple = document.body.classList.contains('chart-first');
    const modal = this.modal = chartDialog(`<div class="dialog-header"><div><h3>Sembol ara</h3><p>Kripto · Forex · emtia — satıra tıklayınca grafik açılır</p></div><button id="pair-close" class="icon-button" aria-label="Kapat">${icon('close')}</button></div>
      <label class="study-search">${icon('search')}<input id="pair-query" autocomplete="off" placeholder="BTC, ETH, EURUSD, XAUUSD…" aria-label="Parite ara"></label>
      <p id="pair-status" class="pair-explorer-status" role="status"></p>
      <div class="pair-explorer-head"><span>Sembol</span><span class="pair-source">Borsa</span><span class="pair-source">Tür</span>${simple ? '' : '<span>Ekle</span><span>Favori</span><span>Aç</span>'}</div>
      <div id="pair-results"></div>`, 'pair-explorer-dialog');
    modal.overlay.setAttribute('aria-label', 'Parite ara ve aç');
    modal.overlay.classList.toggle('direct-picker', simple);
    modal.box.querySelector('#pair-close').onclick = modal.close;
    const input = modal.box.querySelector('#pair-query');
    const render = () => {
      if (!modal.overlay.open) return;
      const q = input.value.toUpperCase().replace(/[ /]/g, '');
      // Full catalog: search filters the list, it no longer truncates results.
      const matches = all.filter(m => !q || m.ref.includes(q) || m.label?.toUpperCase().includes(q) ||
        `${m.base}${m.quote}`.includes(q));
      modal.box.querySelector('#pair-status').textContent = matches.length > 60
        ? `${matches.length} parite · ilk 60 gösteriliyor, yazarak daraltın` : `${matches.length} parite · kripto ve Forex`;
      modal.box.querySelector('#pair-results').innerHTML = matches.slice(0, 60).map(m => {
        const ref = esc(m.ref), added = this.allSymbols().includes(m.ref), favorite = !!this.doc.flags?.[m.ref]?.starred;
        const ticker = esc(m.ref.slice(m.ref.indexOf(':') + 1));
        const marketType = esc(m.marketType || 'Spot');
        const baseName = esc(m.base || ticker.replace(/[^A-Z0-9].*$/, ticker));
        const quoteName = m.quote ? `<span class="pair-quote">/${esc(m.quote)}</span>` : '';
        const identity = `<span class="pair-identity">${marketBadge(m.ref, m)}<span><strong>${baseName}${quoteName}</strong><small class="pair-market-meta">${esc(m.venue)} · ${marketType}</small></span></span>
          <small class="pair-source">${esc(m.venue)}</small><small class="pair-source">${marketType}</small>`;
        if (simple) return `<button type="button" class="pair-explorer-row" data-pair-row="${ref}" data-open-symbol="${ref}">
          ${identity}</button>`;
        return `<div class="pair-explorer-row" data-pair-row="${ref}">
          ${identity}
          <button class="pair-add" type="button" data-add-symbol="${ref}" ${added ? 'disabled' : ''} aria-label="${ref} listeye ekle">${added ? '✓' : '+'}</button>
          <button class="pair-fav" type="button" data-fav-symbol="${ref}" aria-pressed="${favorite}" aria-label="${ref} favorisi">${icon('star')}</button>
          <button class="pair-open" type="button" data-open-symbol="${ref}">Aç</button></div>`;
      }).join('') || '<p class="study-empty">Eşleşen parite yok.</p>';
      modal.box.querySelectorAll('[data-add-symbol]').forEach(b => b.onclick = () => {
        if (b.disabled) return;
        this.add(b.dataset.addSymbol); render();
      });
      modal.box.querySelectorAll('[data-fav-symbol]').forEach(b => b.onclick = () => {
        this.toggleStar(b.dataset.favSymbol); render();
      });
      modal.box.querySelectorAll('[data-open-symbol]').forEach(b => b.onclick = () => {
        this.add(b.dataset.openSymbol); this.select(b.dataset.openSymbol); modal.close();
      });
    };
    input.oninput = render;
    // Keyboard flow (TradingView-style, desktop first): focus lands in search
    // on open, Arrow keys move through the rendered rows, Enter opens the
    // focused (or first) row from search, Esc closes and returns focus to the
    // top-left symbol trigger. Touch/click paths are unchanged.
    let escClose = false;
    const explorerRows = () => [...modal.box.querySelectorAll('.pair-explorer-row')];
    const rowOpenTarget = row => row?.querySelector?.('[data-open-symbol]') || row;
    const markKeyboardRow = row => explorerRows().forEach(r => r.classList.toggle('kb-active', r === row));
    const focusExplorerRow = row => {
      const target = rowOpenTarget(row);
      if (!target) return;
      markKeyboardRow(row);
      target.focus();
      row.scrollIntoView({ block: 'nearest' });
    };
    // Registered after chartDialog's own close-restore, so the trigger focus
    // below wins on the Esc path regardless of which entry opened the dialog.
    modal.overlay.addEventListener('close', () => {
      if (!escClose) return;
      const trigger = ['#market-picker', '#mobile-market-pick', '#market-title']
        .map(sel => document.querySelector(sel)).find(el => el?.getClientRects().length);
      trigger?.focus({ preventScroll: true });
    }, { once: true });
    modal.box.addEventListener('keydown', event => {
      if (!modal.overlay.open) return;
      if (event.key === 'Escape') {
        event.preventDefault(); event.stopPropagation();
        escClose = true; modal.close(); return;
      }
      if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp' && event.key !== 'Enter') return;
      const rows = explorerRows();
      if (!rows.length) return;
      const active = document.activeElement;
      const activeRow = active?.closest?.('.pair-explorer-row');
      if (event.key === 'Enter') {
        // Add/favorite/close buttons keep their native Enter activation.
        if (active?.matches?.('[data-add-symbol],[data-fav-symbol],#pair-close')) return;
        const row = activeRow || rows[0];
        const target = rowOpenTarget(row);
        if (!target) return;
        event.preventDefault();
        markKeyboardRow(row);
        target.click();
        return;
      }
      event.preventDefault();
      const down = event.key === 'ArrowDown';
      if (active === input || !activeRow) { focusExplorerRow(down ? rows[0] : rows[rows.length - 1]); return; }
      const index = rows.indexOf(activeRow);
      if (index < 0) { focusExplorerRow(down ? rows[0] : rows[rows.length - 1]); return; }
      if (down) focusExplorerRow(rows[Math.min(index + 1, rows.length - 1)]);
      else if (index === 0) { markKeyboardRow(null); input.focus(); }
      else focusExplorerRow(rows[index - 1]);
    });
    if (initialQuery) input.value = String(initialQuery).toUpperCase();
    render(); input.focus();
  }
  openPicker() {
    this.modal?.close();
    const marketTypes = ['SPOT', ...new Set(foreignMarkets().map(m => (m.marketType || '').toUpperCase()).filter(Boolean))].sort();
    const modal = this.modal = chartDialog(`<div class="dialog-header"><div><h3>Sembol ara</h3><p>Borsa, piyasa ve karşılık filtreleri</p></div><button id="symbols-close" class="icon-button" aria-label="Kapat">${icon('close')}</button></div>
      <label class="study-search symbol-search-primary">${icon('search')}<input id="symbol-query" autocomplete="off" placeholder="BTC, ETH, XAUUSD, OKX:ETHUSDT.P…" aria-label="Sembol ara"></label>
      <fieldset class="symbol-filter-groups"><legend>Filtreler</legend>
        <label>Borsa <select id="symbol-venue"><option value="">Tümü</option>${['BINANCE', 'OKX', 'BYBIT', 'CME', 'COMEX', 'CBOE', 'BIST', 'TVC', 'FX', 'FX_IDC', 'OANDA', 'FOREXCOM', 'FPMARKETS', 'CRYPTOCAP'].map(v => `<option>${v}</option>`).join('')}</select></label>
        <label>Piyasa <select id="symbol-market"><option value="">Tümü</option>${marketTypes.map(v => `<option>${esc(v)}</option>`).join('')}</select></label>
        <label>Karşılık <select id="symbol-quote"><option value="">Tümü</option><option>USDT</option><option>USDC</option><option>BTC</option><option>ETH</option><option>BNB</option><option>TRY</option><option>EUR</option></select></label>
        <small id="catalog-status" role="status"></small><button id="catalog-retry" type="button">Yenile</button>
      </fieldset>
      <div class="symbol-result-head" aria-hidden="true"><span>Sembol</span><span>Borsa</span><span>Piyasa</span><span></span></div>
      <div id="symbol-results" class="symbol-results"></div>
      <p class="menu-note">Farklı borsa sembolleri kendi piyasa türüyle eklenir. ÜCRETSİZ etiketliler giriş yapmadan açılır; liste yalnızca bu cihazda, hesabına özel saklanır.</p>`, 'symbol-dialog');
    modal.overlay.setAttribute('aria-label', 'Sembol arama');
    modal.box.querySelector('#symbols-close').onclick = modal.close;
    this.renderPicker = () => {
      if (!modal.overlay.open) return;
      const q = modal.box.querySelector('#symbol-query').value.toUpperCase().replace(/[ /]/g, '').replace(/^BINANCE:/, '');
      const quote = modal.box.querySelector('#symbol-quote').value, venue = modal.box.querySelector('#symbol-venue').value;
      const marketType = modal.box.querySelector('#symbol-market').value;
      const matchesMarket = type => !marketType || String(type || 'SPOT').toUpperCase() === marketType;
      const spots = (!venue || venue === 'BINANCE') && matchesMarket('SPOT') ? this.markets
        .filter(m => (!quote || m.quote === quote) && (!q || m.symbol.includes(q)))
        .map(m => ({ ref: m.symbol, base: m.base, quote: m.quote, venue: 'BINANCE', marketType: 'SPOT', chartable: true })) : [];
      const foreign = foreignMarkets().filter(m => (!venue || m.venue === venue) && matchesMarket(m.marketType) &&
        (!quote || m.quote === quote) &&
        (!q || m.key.includes(q) || m.feedSymbol.toUpperCase().includes(q) || m.label.toUpperCase().includes(q)))
        .map(m => ({ ref: m.key, base: m.base, quote: m.quote, venue: m.venue, marketType: (m.marketType || '').toUpperCase(),
          label: m.label + (m.feedSymbol === 'GC=F' ? ' · GC=F vadeli verisi (spot değil)' : ''),
          chartable: m.chartable, free: isFreeMarketRef(m.key) }));
      const results = [...spots, ...foreign].slice(0, 80);
      const status = modal.box.querySelector('#catalog-status');
      status.textContent = this.catalogState === 'loading' ? 'Binance kataloğu yükleniyor…' :
        this.catalogState === 'error' ? 'Binance kataloğuna ulaşılamadı; diğer borsalar yine eklenebilir.' :
          results.length ? `${results.length} sembol` : 'Desteklenen kaynaklarda eşleşme yok';
      modal.box.querySelector('#symbol-results').innerHTML = results.map(m => {
        const ref = esc(m.ref), added = this.allSymbols().includes(m.ref), kind = esc(m.marketType || 'SPOT');
        return `<div class="symbol-result"><button type="button" data-open-symbol="${ref}" aria-label="${ref} grafiğini aç">
          <strong data-result-symbol>${esc(m.base)} <small>${m.quote ? '/ ' + esc(m.quote) : ''}</small></strong>
          <small class="venue-badge"><span data-result-venue>${esc(m.venue)}</span> · <span data-result-market>${kind}${m.chartable === false ? ' · CANLI' : ''}${m.free ? ' · ÜCRETSİZ' : ''}</span></small>
          <span class="symbol-result-hint">${esc(m.label || ref)}</span></button>
          <button type="button" data-add-symbol="${ref}" aria-label="${ref} listeye ekle" ${added ? 'disabled' : ''}>${icon(added ? 'check' : 'plus')}</button></div>`;
      }).join('') || '<p class="symbol-empty">Desteklenmeyen kaynak veya sembol. Yalnızca listelenen borsalardan seçim yapabilirsin.</p>';
      modal.box.querySelectorAll('[data-add-symbol]').forEach(b => b.onclick = () => this.add(b.dataset.addSymbol));
      modal.box.querySelectorAll('[data-open-symbol]').forEach(b => {
        b.onclick = () => { this.add(b.dataset.openSymbol); this.select(b.dataset.openSymbol); modal.close(); };
        b.addEventListener('pointerenter', () => this.onHover?.(b.dataset.openSymbol));
        b.addEventListener('focus', () => this.onHover?.(b.dataset.openSymbol));
      });
    };
    const query = modal.box.querySelector('#symbol-query'), venue = modal.box.querySelector('#symbol-venue');
    const market = modal.box.querySelector('#symbol-market'), quote = modal.box.querySelector('#symbol-quote');
    query.value = this.pickerFilters.query; venue.value = this.pickerFilters.venue;
    market.value = this.pickerFilters.market; quote.value = this.pickerFilters.quote;
    const rememberFilters = () => { this.pickerFilters = { query: query.value, venue: venue.value, market: market.value, quote: quote.value }; };
    query.oninput = () => { rememberFilters(); this.renderPicker(); };
    quote.onchange = () => { rememberFilters(); this.renderPicker(); };
    venue.onchange = () => { rememberFilters(); this.renderPicker(); };
    market.onchange = () => { rememberFilters(); this.renderPicker(); };
    modal.box.querySelector('#catalog-retry').onclick = async () => { this.catalogState = 'loading'; this.renderPicker(); await this.loadCatalog(true); this.renderPicker(); };
    this.renderPicker(); query.focus();
  }
  openImport(initial = '') {
    this.modal?.close();
    const owner = this.owner;
    const modal = this.modal = chartDialog(`<div class="dialog-header"><div><h3>İzleme listesi içe aktar</h3><p>TradingView TXT / CSV, semboller veya herkese açık liste linki</p></div><button id="import-close" class="icon-button" aria-label="Kapat">${icon('close')}</button></div>
      <label class="import-file">TXT / CSV dosyası seç<input id="watchlist-file" type="file" accept=".txt,.csv,text/plain,text/csv"></label>
      <label class="import-source-label" for="watchlist-source">Semboller veya link</label><textarea id="watchlist-source" rows="4" placeholder="BINANCE:BTCUSDT,OKX:XAUTUSDT,CBOE:VIX,CRYPTOCAP:TOTAL&#10;https://www.tradingview.com/watchlists/…/" spellcheck="false"></textarea>
      <p class="menu-note">Binance Spot, OKX/Bybit vadeli, forex, endeks ve kripto endeksleri kendi borsasıyla eklenir; atlanan listelerdeki semboller ücretsiz veriyle açılır. Özel TradingView listesi için TXT dışa aktar. Linkle alma, Alfa Charts izni olan hesabınla giriş yapmanı gerektirir. Şifre veya TradingView çerezi istenmez.</p>
      <div class="import-options"><label><input id="import-replace" type="checkbox"> Mevcut listeyi değiştir</label><button id="watchlist-preview" type="button">Önizle</button></div>
      <div id="import-result" class="import-result" role="status"></div><div class="settings-actions"><button id="watchlist-apply" class="apply" type="button" disabled>Listeye ekle</button></div>`, 'watchlist-import-dialog');
    modal.overlay.setAttribute('aria-label', 'TradingView izleme listesi içe aktar');
    modal.box.querySelector('#import-close').onclick = modal.close;
    const source = modal.box.querySelector('#watchlist-source'), result = modal.box.querySelector('#import-result'), apply = modal.box.querySelector('#watchlist-apply'), replace = modal.box.querySelector('#import-replace');
    source.value = initial;
    let entries = null, preview = null;
    const paint = () => {
      preview = entries && importPreview(entries, this.markets, replace.checked ? [] : this.allSymbols());
      apply.disabled = !preview?.added.length; apply.textContent = replace.checked ? 'Listeyi değiştir' : 'Listeye ekle';
      if (preview) result.innerHTML = `<strong>${preview.added.length} sembol ${replace.checked ? 'yeni listeye' : 'listene'} alınacak</strong><p>${preview.added.map(esc).join(', ') || 'Eklenebilir yeni sembol yok.'}</p>
        ${preview.skipped.length ? `<details><summary>${preview.skipped.length} kayıt atlandı · nedenlerini göster</summary>${preview.skipped.slice(0, 100).map(s => `<div>${esc(s.raw)} — ${esc(s.reason)}</div>`).join('')}</details>` : ''}`;
    };
    replace.onchange = paint;
    source.oninput = () => { entries = preview = null; apply.disabled = true; result.textContent = ''; };
    modal.box.querySelector('#watchlist-file').onchange = async e => {
      const file = e.target.files?.[0]; if (!file) return;
      if (file.size > IMPORT_BYTES) { result.textContent = 'Dosya en fazla 512 KB olabilir.'; return; }
      source.value = await file.text(); source.oninput();
    };
    modal.box.querySelector('#watchlist-preview').onclick = async e => {
      e.currentTarget.disabled = true; apply.disabled = true; result.textContent = 'Liste kontrol ediliyor…';
      try {
        let text = source.value.trim();
        if (/^https?:\/\//i.test(text)) {
          const single = tradingViewSymbolURL(text);
          if (single) text = single;
          else {
            const token = await this.getAccessToken();
            if (!token) throw new Error('Linkten alma için Alfa Charts hesabına giriş yap; istersen TXT dosyasıyla giriş yapmadan içe aktar.');
            this.importController?.abort(); this.importController = new AbortController();
            const r = await fetch('/api/access', { method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, cache: 'no-store',
              body: JSON.stringify({ op: 'chart-watchlist-import', url: text }), signal: this.importController.signal });
            const data = await r.json();
            if (!r.ok || !data.ok) throw new Error(({ bad_watchlist_url: 'Geçerli bir TradingView /watchlists/ linki gir.', charts_access_required: 'Bu hesabın Alfa Charts izni yok.', watchlist_rate_limit: 'Çok sık deneme yapıldı; bir dakika sonra tekrar dene.' })[data.error] ||
              'Herkese açık liste okunamadı. Liste özel veya TradingView erişilemiyor olabilir; TXT dışa aktarıp yükle.');
            if (!Array.isArray(data.symbols) || data.symbols.length > 2000) throw new Error('Geçersiz liste yanıtı.');
            text = data.symbols.join(',');
          }
        }
        if (owner !== this.getOwner() || !modal.overlay.open) return;
        entries = parseWatchlistText(text);
        // Non-Binance venues are valid even when the Binance catalogue is down.
        if (entries.some(e => !e.reason && isSpotSymbol(e.ref))) {
          await this.loadCatalog();
          if (this.catalogState !== 'ready') throw new Error('Binance Spot pariteleri için katalog gerekli. Sembol arama panelinden Yenile’yi deneyin.');
        }
        paint();
      } catch (err) { entries = preview = null; result.textContent = err.message; }
      finally { if (modal.overlay.open) modal.box.querySelector('#watchlist-preview').disabled = false; }
    };
    apply.onclick = () => {
      if (owner !== this.getOwner() || !preview?.added.length) return;
      const next = replace.checked ? preview.added : [...this.symbols, ...preview.added];
      if (replace.checked && !confirm('Mevcut izleme listesi önizlemedeki sembollerle değiştirilsin mi? Çizimler silinmez.')) return;
      this.symbols = cleanWatchlist(next); this.save(); this.render(); this.refreshQuotes(); modal.close();
      this.onStatus(preview.added.length + ' sembol içe aktarıldı', 'ok');
    };
    source.focus();
  }
  openSettings() {
    this.modal?.close();
    const modal = this.modal = chartDialog(`<div class="dialog-header"><div><h3>İzleme listesi ayarları</h3><p>Listeler, TV tarzı sınıflandırma ve görünüm · çizimler etkilenmez</p></div><button id="watch-settings-close" class="icon-button" aria-label="Kapat">${icon('close')}</button></div><div id="watch-settings-body"></div>`, 'watchlist-settings-dialog');
    modal.overlay.setAttribute('aria-label', 'İzleme listesi ayarları');
    const body = modal.box.querySelector('#watch-settings-body');
    modal.box.querySelector('#watch-settings-close').onclick = modal.close;
    modal.overlay.addEventListener('close', () => {
      if (this.modal === modal) this.openSettingsIfOpen = null;
    }, { once: true });
    let note = '', selectedId = null;
    const sortLabels = { custom: 'Özel sıra', name: 'Sembol adı', venue: 'Borsa', type: 'Piyasa türü', change: '24s değişim %', changeAbs: '24s değişim', price: 'Fiyat', volume: '24s hacim' };
    const groupLabels = { none: 'Gruplama yok', type: 'TV sınıflandırması', venue: 'Borsa', quote: 'Karşılık' };
    const options = (labels, selected) => Object.entries(labels).map(([value, label]) => `<option value="${value}"${value === selected ? ' selected' : ''}>${esc(label)}</option>`).join('');
    const render = () => {
      const active = activeList(this.doc), selected = this.list(selectedId) || active;
      const ref = this.getSelected() || active?.symbols?.[0] || '';
      const info = this.info(ref), cls = classifyWatchlistRef(ref);
      body.innerHTML = `<section class="watch-settings-section"><h4>Listeler</h4>
        <div class="watch-settings-row"><label>Liste<select id="ws-list">${this.doc.lists.map(l => `<option value="${esc(l.id)}"${l.id === selected?.id ? ' selected' : ''}>${esc(l.name)} · ${l.symbols.length}</option>`).join('')}</select></label></div>
        <div class="watch-settings-row"><label>Ad<input id="ws-name" maxlength="60" value="${esc(selected?.name || '')}"></label><label>Renk<input id="ws-color" type="color" value="${esc(selected?.color || '#7da4ff')}"></label></div>
        <div class="watch-settings-buttons"><button id="ws-add" type="button">+ Liste ekle</button><button id="ws-save" class="apply" type="button">Ad / renge kaydet</button><button id="ws-delete" type="button">Listeyi sil</button></div>
        <button id="ws-restore" class="watch-restore" type="button">TV listesini ekle (${LEGACY_TV_LIST.length})</button></section>
        <section class="watch-settings-section"><h4>Sınıflandırma ve görünüm</h4>
        <div class="watch-settings-row"><label>Sırala<select id="ws-sort">${options(sortLabels, this.settings.sort)}</select></label><label>Yön<select id="ws-direction">${options({ asc: 'Artan', desc: 'Azalan' }, this.settings.direction)}</select></label><label>Grupla<select id="ws-group">${options(groupLabels, this.settings.groupBy)}</select></label></div>
        <div class="watch-settings-flags"><label><input id="ws-compact" type="checkbox"${this.settings.compact ? ' checked' : ''}> Sıkışık satırlar</label><label><input id="ws-flags" type="checkbox"${this.settings.showFlags ? ' checked' : ''}> Renk bayrakları</label><label><input id="ws-quotes" type="checkbox"${this.settings.showQuotes ? ' checked' : ''}> Fiyatlar</label><label><input id="ws-spark" type="checkbox"${this.settings.showSparkline ? ' checked' : ''}> Sparkline (24s)</label><label><input id="ws-volume" type="checkbox"${this.settings.showVolume ? ' checked' : ''}> Hacim</label></div>
        <p class="watch-classification"><strong>${esc(ref || 'Sembol yok')}</strong> · ${esc(cls.name)} · ${esc(info.venue)} · ${esc(info.marketType || 'spot')}</p>
        <button id="ws-add-selected" type="button">Seçili sembolü bu listeye ekle</button></section>
        <p class="watch-settings-status" role="status">${esc(note)}</p>`;
      const status = text => { note = text; body.querySelector('.watch-settings-status').textContent = text; };
      const commit = (message, rerender = true) => {
        if (!this.save()) return;
        this.render();
        if (message) status(message);
        if (rerender) render();
      };
      body.querySelector('#ws-list').onchange = e => { selectedId = e.target.value; render(); };
      body.querySelector('#ws-add').onclick = () => {
        selectedId = this.createList(body.querySelector('#ws-name').value, body.querySelector('#ws-color').value);
        commit(`${this.list(selectedId)?.name || 'Yeni liste'} listesi eklendi.`);
      };
      body.querySelector('#ws-save').onclick = () => {
        if (!selected) return;
        selected.name = String(body.querySelector('#ws-name').value || '').trim().slice(0, 60) || selected.name;
        selected.color = body.querySelector('#ws-color').value || selected.color;
        commit('Liste adı ve rengi kaydedildi.');
      };
      body.querySelector('#ws-delete').onclick = () => {
        if (!selected || this.doc.lists.length < 2) { status('Son liste silinemez; adını değiştirebilirsin.'); return; }
        if (!confirm(`“${selected.name}” listesi silinecek. Çizimler ve diğer listeler korunacak.`)) return;
        this.doc.lists = this.doc.lists.filter(l => l.id !== selected.id);
        if (this.doc.activeListId === selected.id) {
          this.doc.activeListId = this.doc.lists[0].id;
          this.doc.symbols = [...activeList(this.doc).symbols];
          selectedId = this.doc.activeListId;
        }
        commit(`${selected.name} listesi silindi; çizimler korundu.`);
      };
      body.querySelector('#ws-restore').onclick = () => {
        const merged = mergeLegacyWatchlist(this.doc, LEGACY_TV_LIST);
        if (!merged.changed) { status('Klasik TradingView referanslarının tamamı zaten listelerinde.'); return; }
        this.doc = merged.doc;
        this.doc.activeListId = 'tv-classic';
        this.doc.symbols = [...activeList(this.doc).symbols]; selectedId = 'tv-classic';
        if (!this.save()) return;
        this.render(); this.refreshQuotes();
        note = `${merged.added.length} klasik referans eklendi; mevcut listeler korundu.`;
        render();
      };
      for (const [id, key] of [['ws-sort', 'sort'], ['ws-direction', 'direction'], ['ws-group', 'groupBy']]) {
        body.querySelector('#' + id).onchange = e => { this.settings[key] = e.target.value; commit('Görünüm ayarları kaydedildi.'); };
      }
      for (const [id, key] of [['ws-compact', 'compact'], ['ws-flags', 'showFlags'], ['ws-quotes', 'showQuotes'], ['ws-spark', 'showSparkline'], ['ws-volume', 'showVolume']]) {
        body.querySelector('#' + id).onchange = e => { this.settings[key] = e.target.checked; commit('Görünüm ayarları kaydedildi.'); };
      }
      body.querySelector('#ws-add-selected').onclick = () => {
        if (!ref) { status('Önce grafikten bir sembol seç.'); return; }
        if (this.symbols.includes(ref)) { status('Bu sembol zaten açık listede.'); return; }
        this.add(ref);
        note = `${ref} bu listeye eklendi; sembol kimliği değiştirilmedi.`;
        this.render(); render();
      };
    };
    const syncFromSelector = () => { selectedId = this.doc.activeListId; render(); };
    this.openSettingsIfOpen = syncFromSelector;
    render();
  }
  export() {
    const refs = [...new Set(this.symbols.map(s => isSpotSymbol(s) ? 'BINANCE:' + s : s))];
    const blob = new Blob([refs.join(',')], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob), a = document.createElement('a'); a.href = url; a.download = 'alfa-watchlist.txt'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  sharedURL(refs) {
    const url = new URL('/alfa-charts.html', location.origin);
    url.searchParams.set('symbol', this.getSelected()); url.searchParams.set('watchlist', refs.join(','));
    return url.toString();
  }
  async share() {
    let refs = [...this.symbols], note = 'Liste bağlantısı kopyalandı; açan kişi önizleyip kendi listesine ekleyebilir.';
    if (this.sharedURL(refs).length > 50000) {
      while (refs.length > 1 && this.sharedURL(refs).length > 50000) refs = refs.slice(0, -1);
      note = `${refs.length}/${this.symbols.length} sembol bağlantıya sığdı; uzun liste için TXT dışa aktar.`;
    }
    try { await navigator.clipboard.writeText(this.sharedURL(refs)); this.onStatus(note, 'ok'); }
    catch { this.onStatus('Bağlantı kopyalanamadı; listeyi TXT olarak dışa aktarabilirsin.', 'error'); }
  }
  dispose() { this.abort.abort(); this.importController?.abort(); this.quoteController?.abort(); this.sparkController?.abort(); clearInterval(this.timer); this.modal?.close(); }
}
