# Alfa Charts QA invariants

These are the behaviors agents must protect. If a test contradicts this file, decide deliberately which one is stale and say so in the report.

## Branding and colors

- TradingView-like palette: `--accent:#2962ff`, `--green:#26a69a`, `--red:#ef5350`. Default chrome and chart background are true black (`#000000`; revised 2026-12-12 at the product owner's direct request — the old blue-black `#10141c` default is upgraded in place when untouched). The toolbar's top-left corner carries only the account avatar menu (`#account-menu`: identity, dark/light chart theme, language indicator, keyboard shortcuts, settings links); there is no top-left "A" brand block and no duplicate symbol tab (`#chart-tabs` stays absent from the toolbar; multi-chart switching lives in the layout picker/multi tabs). The chart-type control is an icon-only button with a down chevron opening a fixed-positioned type panel placed below the button (never clipped by the scrolling `.market-controls` strip; revised 2026-12-12); the wordy select stays hidden for state/tests. `#alarm-toggle` is bell-icon-only (no "Alarm" text). The desktop top-bar brush button (`#mobile-tools-toggle`) stays hidden on desktop — drawing tools live only in the left rail (revised 2026-12-12).
- Candle colors must match across `4h`, `1h`, and `15m`.
- Palette persistence is global-only under `alfa-chart-palette:v2`. Do not reintroduce per-symbol or per-interval palettes.
- Asset cache versions in `alfa-charts.html` must be bumped when CSS or JS behavior changes.

## Drawing tools

- The only desktop drawing entry surface is the left-docked main rail (fixed flush-left full-height panel, never draggable — no grip, no persisted position; revised 2026-12-11 at the product owner's direct request; wheel-scrollable with a hidden scrollbar, no visible scroll track). User-requested reversal (2026-12-12, round 2): `#drawing-favs` returns as a floating bar over the chart, hidden by default and toggled by the rail-bottom star (`#drawing-favorites-edit`, persisted `alfa-favs-bar:v1`); the separate all-tools rail button `#drawing-all-tools` stays removed — full tool access through the rail group flyouts; `#mobile-draw-quick` remains forbidden. Favorites live in the rail list (`#drawing-rail-favorites`), the floating bar when shown, flyouts, and the phone sheet — all mirroring the one global list `alfa-draw-fav:v1`. Magnet (`#magnet-toggle`, persisted `alfa-magnet:v1` as `0|1|2`) starts ON at strong level unless explicitly turned off; clicking cycles kapalı → zayıf (10×12px) → güçlü (24×28px) → kapalı and the button title/aria state names the level. It snaps drawing anchors to the nearest bar's OHLC within tolerance on every pointer path (create, move, resize, place) and must be verified with a real pointer drag, not only engine calls. New drawings default to 1px width (`STYLE_DEFAULTS.width`; saved drawings keep their stored width).
- Legend stack (desktop): the pair (`#market-title` + venue tag) sits at the top-left corner, the OHLC/volume readout (`#ohlc`) directly underneath it, and indicator chips below that (revised 2026-12-12).
- In chart-first the chart panel starts immediately right of the left rail (`margin-left:48px`), so pane captions start clear of the rail and are never clipped by it (revised 2026-12-12).
- Crosshair markers (dots on series lines) stay hidden everywhere (`crosshairMarkerRadius: 0`); cursor kind is cycleable from the chart context menu — haç / nokta / ok (`alfa-chart-cursor:v1`) — and crosshair readouts update at most once per animation frame (revised 2026-12-12).
- Rail tool icons must stay visually distinct (ray ≠ arrow) and group buttons open TradingView-style flyouts immediately right of the rail at the anchor row, with `aria-expanded` while open (revised 2026-12-12).
- There is exactly one drawing entry surface on mobile: `#mobile-draw-fab`; the `#drawing-favs` element exists in the DOM but never shows on phones or embeds (FAB sheet only), and `#mobile-draw-quick` stays absent on phones.
- User-requested reversal (2026-12-12, round 2): `#drawing-favs` bar toggles from the rail star as above; the `#drawing-all-tools` button stays removed at the product owner's direct request; `#mobile-draw-quick` remains forbidden.
- Fixed Range Volume Profile (`profile`) displays a left-aligned, two-color histogram over the selected candle range, highlights the 70% value area, and draws a POC line. Volume by price is estimated from the chart candles. Find it in the rail positions flyout or the mobile `Tahmin ve Ölçüm` category. VWAP remains in İndikatörler → Trend.
- On desktop the favorites bar opens near the bottom of the plot and moves in both axes from its left grip. The position persists, stays inside the chart, and resets on double-click or Home. Arming the brush leaves the shapes group icon distinct from the brush favorite.
- On desktop the drawing action toolbar follows the selection near its anchors. Settings opened from the chart use a centered, type-specific dialog; the object tree keeps its existing properties workflow.
- Rectangle settings expose Stil, Metin, Koordinatlar and Görünürlük. Chart PNGs include visible session boxes and drawings at their plot coordinates, without edit handles.
- The mobile FAB opens the full tool sheet; it does not expose only a quick subset.
- FAB geometry: explicit `width/height`, JS-set `left/top`; never rely on `right/bottom` or it stretches and intercepts clicks.
- Brush stays armed after finishing a stroke and after a single tap. Chart right-click returns the brush to cursor. Other tools return to cursor after completion.
- Drawing left-click only selects the drawing and keeps the selection toolbar reachable; the drawing action menu opens from right-click.
- Favorites are managed through right-click/star editor from the rail, flyout, or mobile menus. Desktop: left-clicking the rail-bottom star (`#drawing-favorites-edit`) toggles the floating favorites bar; right-clicking that star or the bar's own star button opens the favorites editor (revised 2026-12-12).
- Mobile drawing sheet: title `Çizimler`, close button, horizontal scrollable category tabs in this order: `Favoriler`, `Araçlar`, `Trend Araçları`, `Gann ve Fibonacci`, `Tahmin ve Ölçüm`, `Geometrik Şekiller`, `Ek Açıklama`. `Desenler` and `Görseller` have no supported engine tool and must stay absent, not rendered as dead buttons.
- Supported mobile drawing tools are `cursor, horizontal, vertical, trend, ray, rectangle, fibonacci, long, short, text, label, arrow, brush, ruler, delete, profile, anchoredVwap`; utility actions `hide-drawings, magnet, clear-drawings, object-tree, zoom-in, zoom-out` live in `Araçlar`.
- Ctrl/Cmd-click toggles a drawing in the desktop selection; Ctrl/Cmd-drag from blank plot space adds drawings within the selection area. Drag a selected drawing to move the selected unlocked objects together.
- The fixed-range volume profile displays VAH, VAL and POC. Anchored VWAP is a separate one-click drawing under Tahmin ve Ölçüm → Hacim tabanlı; the VWAP indicator remains in İndikatörler → Trend.
- Mobile tool cards use a three-column grid; long names wrap to at most two lines; category change keeps the sheet open; selecting a card closes the sheet and arms the tool; a star tap toggles the favorite without arming or closing.
- `Grafikte favorileri göster` controls Favoriler tab visibility only. Desktop favorites live in the rail list and the toggleable floating bar; `#mobile-draw-quick` remains forbidden.
- Watchlist rows reorder by press-and-drag (mouse immediately, touch after a short hold) through the same master-order commit as section drops, and the drop must not switch the active chart. Hovering (or focusing) a row reveals a right-side delete button (`[data-watch-remove]`) that removes the symbol without switching the chart; on touch it stays visible with a 44px target (revised 2026-12-12).
- Watchlist columns are TradingView-style `Sembol | Son | Değ | Değ%` (last price, absolute change, percent change; absolute change from the quote's `priceChange`, falling back to the derived value); rows carry no star button, no grip menu and no sparkline — star/section actions stay in the row right-click menu (revised 2026-12-12). The panel header stays minimal: title, one add button (`#watch-add`) and the overflow menu only — no in-panel search field (`#watch-filter` removed; symbol search lives in the explorer), no count badge, no separate new-list button (list management lives in the overflow settings), and section headers show no count with the section-delete button revealed on hover/focus on desktop (always visible on touch) (revised 2026-12-13 at the product owner's direct request).
- Watchlist panel width is `--watch-w` (default 300px) and drags from its left-edge splitter `#watchlist-resize`, clamped 220–560, persisted `alfa-watch-width:v1`, arrow-key adjustable (revised 2026-12-12).
- The right panel switches sections from a 46px vertical icon rail (`#right-mode-watch/alarms/objects/data/script`, alarm count badge `#right-alarm-count`), not text tabs; exactly one section is visible per mode (revised 2026-12-12).
- The Alfa Charts badge (`#chart-brand-bl`) stays pinned at the bottom-left of the workspace, clearing the 48px rail; it links to `/?page=home`. Since 2026-12-13 (product owner request superseding the collapsed-hover design) it is a permanently expanded pill — gradient "A" tile + visible "ALFA CHARTS" text on desktop, compact visible pill on phones. Exported chart images carry the sharer's `@name` (saved nickname → account-menu display name → signed-in e-mail prefix; guests get no chip) as a small top-left chip, and the bottom-left ALFA CHARTS pill with the traded symbol + timeframe under the wordmark (revised 2026-12-14).
- Chart right-click menu: `Grafik görünümü sıfırla` is always the first row.
- Chart/all settings dialogs use the TradingView-style left tab rail (`.settings-tabbed`); hidden panels still submit, so Apply reads every section.

## Mobile shell

- At least five centered pairs must be visible in the bottom carousel.
- Current released phone behavior uses a less-sensitive swipe preview and an explicit pair tap to commit; stationary preview and release alone do not switch markets. This supersedes the older `0.5s` auto-commit contract.
- No visible “wait half a second” copy.
- The FAB and edit actions must not overlap the pair strip and must not block menu/pair hit targets. Current phone edit actions are settings / object tree / remove; lock and visibility remain available in the object tree, while undo / redo use the dedicated phone controls.
- Phone touch never opens the desktop drawing context menu; the date readout stays visible on touch hold.
- Phone sheets close on a downward swipe from the sheet body; a stationary tap inside the sheet keeps it open.
- Dialogs on phones use at most three quarters of the viewport and keep backdrop blur at or below `1px`.
- Mobile text inputs stay at least `16px` so focusing them does not zoom the page; accessibility zoom remains enabled.
- Timeframe is global across pairs: `5m`, `15m`, and `30m` survive a pair switch with matching URL and data requests.
- Landscape keeps the same FAB/tool sheet reachable with thumb-sized targets.

## Indicators and panes

- Indicators and their lower panes belong to the active chart workspace and keep their settings on market switches and reloads. Drawing documents stay scoped to their market.

- Pane indicator names and desktop actions sit at the top-left of their own pane; do not repeat pane names in the upper overlay legend.
- Overlay indicators appear under the symbol label without a visible `İndikatörler` heading.
- Bulk `+/-` legend controls stay hidden in the compact legend.
- Embedded panes (`isEmbed`) keep the compact shell; they must never receive desktop `chart-first`, which can create zero-height plots.
- Desktop `chart-first` keeps the chart host at least 70% of viewport height even with CVD/OI/delta panes. Per the user's revised requirement, double-clicking the plot completely hides every lower pane (no ribbons); a second double-click restores the same studies. Price overlays stay unchanged.
- Double-clicking a pane-study legend row must resize its real pane, not only flip the stored `collapsed` flag.
- The desktop overlay legend has a bottom count/arrow control that folds names only, without disabling the indicators.
- Desktop phone sheets must be `display:none`, not appended below the chart. Hiding the watchlist must actually expand the canvas.
- Replay display timeframe changes preserve the execution engine, paper journal and replay clock. Render only candles closed by that clock; do not use the selected display timeframe to evaluate paper trades.
- Historical public statistics requests are bounded by the review/replay clock. Live depth is unavailable in historical mode; never substitute it for historical liquidity.

## Ranges and explorer

- Range presets are exposed in the range menu with a subheading. The menu also supports a custom from/to date range that loads history as needed and applies the visible window.
- Tests must target the visible range menu buttons (`#menu-range-1d`, `#range-menu [data-range=...]`) instead of the first hidden `[data-range]` match.
- The pair explorer searches the available catalog and supports add / favorite / open. Search inputs disable browser autocomplete and omit saved-symbol and suggestion sections; matching rows are shown in the results.
- The explorer opens from the top-left `BTCUSDT` control. Desktop rows open directly without separate add/star/open buttons; phone list actions remain available. The explorer is a centered modal (`max-height:min(78dvh,660px)`, results scroll internally, 60-row render cap with honest status text); typing letters after clicking the chart plot opens it seeded with that query (`openExplorer(query)`, capture-phase, chart-pointerdown-armed so F/L/S shortcuts elsewhere still work) (revised 2026-12-12).

## Copy and trust text

Removed explanatory panels/notes and strings must stay removed:

- `MİSAFİR · yalnızca yerel kayıt`
- `Yerel alarm · yalnızca seçili sembol...`
- `Test araçları simülasyondur; gerçek emir gönderilmez`
- `iOS Safari kurulumu bu çalışmada doğrulanmadı`

Trust-required alarm/study scope text inside dialogs is intentionally kept and must not be removed.

## Release state

- `docs/alfa-charts-release-readiness.md` remains `BLOCKED / NO-GO` until the user changes that gate.
- Push, merge, and deploy permissions are granted without prompts. Use them only when the task requires a release, and report target, commit, and rollback.
- Staging is only rebuilt or deployed when the task targets staging.
- Production smoke is anonymous and read-only-ish; no account or production data mutation.
- Previous production rollback target after `f4deca3` is deployment `72ec943e-860a-411c-ad07-afca134af765` (`2069e94`).

## Known traps from past bugs

- CSS 137, mobile CSS 20, charts 188, watchlist 36, multichart 24, multichart-sync 6. Watchlist row actions can target a specific visible pane with symbol sync off, or all panes once without changing sync. Chart type and time interval picker act on the focused chart.

- Watchlist header sorting: CSS 133, charts 184, watchlist 35, watchlist-model 17, multichart 21. Third click restores custom order. Missing quotes sort last.

- Layout library: CSS 132, charts 183, multichart 20. Named multi-chart presets are browser-local per owner, including order, symbols, intervals, active pane, sync and split geometry. Drawing and study documents stay live, not snapshotted.

- Morning check-in JS v8: automatic prompt only on the first top-level Charts visit from 06:00 to before 12:00 local time, once per browser per day.

- Charts JS 182 supersedes 181. Split-pane chart type, scale and view flags follow the pane ID per owner (`alfa-pane-view:v1`); never write them to the shared view preference.

- Active pane update (supersedes the earlier version list): CSS 131, charts 181, drawings 55, multichart 19, multichart-sync 4. In split view the shared picker, timeframe and watchlist reflect pane focus. Shared drawing tools, undo/redo, indicators and chart settings target that pane. A background market reload must not change the pane. Expanding/restoring a pane, reordering by grip, changing pair/trio orientation and resizing 2/3/4 pane grids must preserve iframe identity. Desktop split ratios are local per owner and layout.

- Hidden duplicate selectors: always scope to the visible menu/panel.
- Palette drift came from per-symbol/per-interval storage; keep it global.
- The phone FAB brush is its own drag handle; there is no separate grip, and the brush stays at least 44px.
- Cache busting: CSS `?v=128` is current (charts JS `?v=178`, drawings `?v=54`, drawings-render `?v=22`, drawings-model `?v=19`, studies `?v=27`, watchlist `?v=34`, session-boxes `?v=12`, chart-news `?v=1`, morning-checkin JS `?v=7`, multichart `?v=16`, drawings-store `?v=8`); bump on future CSS/JS edits. Multi-chart: the grid clears the 48px rail (`body.chart-first .multi-chart` margin-left), choosing a layout fills new cells by duplicating current charts, ALL sync defaults OFF so split panes start fully independent (owner, 2026-12-14: "ayrı ayrı çalışabileyim ya da senkronize seçebileyim"); sync is opt-in per aspect (symbol/crosshair/range/interval/chartType/view) from the multi-head menu or the rail-bottom globe (`#multi-sync-toggle`), and the parent `.multi-cell-head` bar is the single pane control surface (symbol button opening a per-pane picker, timeframe select, indicators and drawing-tools buttons that post `ui` commands into the pane; the in-pane `#pane-controls` strip is retired) under `body.multi-pane`, and embed panes never show the phone market strip or the horizontal phone legend row. Pane embeds always run the desktop shell regardless of cell width (no phone FAB/compact legend leakage), the active pane is tracked from inside each iframe (focus/pointerdown), and each pane keeps its OWN memory: studies under the pane-keyed bundle `PANE<paneId>` (seeded once from the per-symbol bundle) and drawings in a pane-scoped local document (store scope `pane<id>`, seeded from the symbol document, never writing the shared cloud row) — owner, 2026-12-14: panes showed duplicate bars, clipped indicator chips, wrong-pane changes and lost drawings/settings. Rail-bottom cluster (favorite/magnet/eye/globe) stays neutral gray when pressed — no blue gradient (owner, 2026-12-14) — magnet carries a 0/1/2 level badge (zayıf/güçlü) cycling kapalı→zayıf→güçlü. Session boxes support up to 8 user-added custom sessions (name/start/end/color, removable) on top of the ASYA/Londra/New York defaults (`config.custom`). Native indicators carry full TV-style settings: line width (`width`), bar offset (`offset`, −500..500), per-line colors (Bollinger upper/lower, MACD signal+histogram up/down, Stochastic %D, Supertrend up/down, VWAP bands with std multiplier, RSI levels 70/30 with band toggle/color, ADX +DI/−DI lines). Drawing templates: the selection toolbar carries a Şablonlar icon right of the grip (`drawing-template-menu`); templates are per-tool records `{name, type, style}` stored GLOBALLY in `alfa-drawing-templates:v1` (visible on every market; legacy per-document templates merge in on market load — owner, 2026-12-14: templates vanished on pair switch), styles never carry geometry or text content. Photo share links: "Fotoğraf bağlantısını kopyala" uploads the watermarked screenshot to `/api/snap` (SNAP_KV, 90d TTL) and copies `/g/<id>`, whose OpenGraph image is the photo itself so Telegram/chat pastes unfurl the picture. Export watermark (owner, 2026-12-14): sharer handle small at top-left; bottom-left pill = A tile + ALFA CHARTS wordmark with `SYMBOL · TF` beneath it. The morning check-in lives only on Alfa Charts (`data-surface="charts"`), asked once per day (owner removed the homepage surface 2026-12-14); right-panel alarm rows carry a right-side × (`data-remove-alarm`) and the alarm toast has a close ×.
- ★★★ news bubbles (2026-12-13): high-impact events from the shared `/api/eco-cal` agenda render as round gold star bubbles directly above the time-axis numbers, positioned by event time; hover/focus or tap opens a Turkish popover (title TR + original, TSİ time, country, Beklenti/Önceki). Overlapping events cluster into one bubble with a count badge. Hidden in embeds; in replay bounded by the replay clock.
- Line drawings (`trend`, `ray`, `horizontal`, `vertical`, `arrow`) carry optional user text (`d.text`/`d.fontSize`/`d.textColor`, validated like rectangle text): settings expose the Metin tab with text, size and a dedicated text-colour picker (falling back to the line colour), the text renders above the line's top-right end (top-right for horizontal, under the date tag for vertical), and the top-right end carries an invisible 15px click area (`data-handle="text"`, class `drawing-text-hit` — no visible button or glyph, never the midpoint) whose single click opens the Metin tab; the visible endpoint handle keeps the centre when selected, and double-clicking rendered user text reopens the Metin tab (revised 2026-12-13 at the product owner's direct request).
- Double-click safety (revised 2026-12-13): pointer capture retargets native `dblclick` to the chart host, so both dblclick handlers resolve the element under the cursor with `elementFromPoint`; a rapid second press on the same drawing opens its settings instead of starting a drag or toggling panes, and selection-toolbar clicks are swallowed for 400ms after the toolbar appears so the second click of a double-click can never activate Sil/ayarlar by accident. Chart-plot double-click hides every lower pane including Hacim (`volume`) and restores them on the second double-click; the horizontal-line price label sits at the top-left above the line start.
- Long/Short live progress (revised 2026-12-13): with dynamic colours on, a translucent fill grows from the entry line to the current price inside the box (green in profit, red in loss), a dashed live-price line crosses the box while price is inside, and a small signed % sits at its right edge; the fill clamps at the target/stop edges.
- `isEmbed` plus `chart-first` breaks pane height; guard both sides.
- Product-facing status copy stays short and human: `Bağlanıyor…`, `Canlı`, `Kayıtlı görünüm açıldı · yenileniyor`. No uppercase engineering labels (`CANLI · veri hazır`, `VERİ HAZIR · canlı akış`, `Çizim oturumu hazırlanıyor`) and no guest-storage essays in visible chrome; saved-data state is `Misafir · cihazda kayıt` (revised 2026-12-14).
- On phones the last candle OHLC/change/volume/time readout is visible by default in the in-chart legend, arranged on two short lines; crosshair and touch-hold replace it with the hovered bar (revised 2026-12-14).
- Desktop chart-first OHLC starts under the pair name, clear of the market badge (revised 2026-12-14).
- Phone landscape turns the top header into a compact top-right Home pill and gives its 46px to the plot; the pair title stays clear of it (revised 2026-12-14).
- `window.__alfaDebug` is the source of truth for chart/drawing state assertions.
