# Alfa Charts QA invariants

These are the behaviors agents must protect. If a test contradicts this file, decide deliberately which one is stale and say so in the report.

## Branding and colors

- TradingView-like palette: `--accent:#2962ff`, `--green:#26a69a`, `--red:#ef5350`. Default chrome and chart background are true black (`#000000`; revised 2026-12-12 at the product owner's direct request — the old blue-black `#10141c` default is upgraded in place when untouched). The toolbar's top-left corner carries only the account avatar menu (`#account-menu`: identity, dark/light chart theme, language indicator, keyboard shortcuts, settings links); there is no top-left "A" brand block and no duplicate symbol tab (`#chart-tabs` stays absent from the toolbar; multi-chart switching lives in the layout picker/multi tabs). The chart-type control is an icon-only button opening a type panel; the wordy select stays hidden for state/tests. `#alarm-toggle` is bell-icon-only (no "Alarm" text).
- Candle colors must match across `4h`, `1h`, and `15m`.
- Palette persistence is global-only under `alfa-chart-palette:v2`. Do not reintroduce per-symbol or per-interval palettes.
- Asset cache versions in `alfa-charts.html` must be bumped when CSS or JS behavior changes.

## Drawing tools

- The only desktop drawing entry surface is the left-docked main rail (fixed flush-left full-height panel, never draggable — no grip, no persisted position; revised 2026-12-11 at the product owner's direct request; wheel-scrollable with a hidden scrollbar, no visible scroll track). User-requested reversal (2026-12-12): the horizontal favorites strip `#drawing-favs` over the panel and the separate all-tools rail button `#drawing-all-tools` are removed — favorites live only in the rail list (`#drawing-rail-favorites`, same global list) and full tool access through the rail group flyouts; `#mobile-draw-quick` remains forbidden. Magnet (`#magnet-toggle`, persisted `alfa-magnet:v1`) snaps drawing anchors to the nearest bar's OHLC within tolerance on every pointer path (create, move, resize, place) and must be verified with a real pointer drag, not only engine calls.
- Legend stack (desktop): the pair (`#market-title` + venue tag) sits at the top-left corner, the OHLC/volume readout (`#ohlc`) directly underneath it, and indicator chips below that (revised 2026-12-12).
- In chart-first the chart panel starts immediately right of the left rail (`margin-left:48px`), so pane captions start clear of the rail and are never clipped by it (revised 2026-12-12).
- Crosshair markers (dots on series lines) stay hidden everywhere (`crosshairMarkerRadius: 0`); cursor kind is cycleable from the chart context menu — haç / nokta / ok (`alfa-chart-cursor:v1`) — and crosshair readouts update at most once per animation frame (revised 2026-12-12).
- Rail tool icons must stay visually distinct (ray ≠ arrow) and group buttons open TradingView-style flyouts immediately right of the rail at the anchor row, with `aria-expanded` while open (revised 2026-12-12).
- There is exactly one drawing entry surface on mobile: `#mobile-draw-fab`; `#drawing-favs` stays absent everywhere and `#mobile-draw-quick` stays absent on phones.
- User-requested reversal (2026-12-12): `#drawing-favs` strip and `#drawing-all-tools` button removed at the product owner's direct request; `#mobile-draw-quick` remains forbidden.
- The mobile FAB opens the full tool sheet; it does not expose only a quick subset.
- FAB geometry: explicit `width/height`, JS-set `left/top`; never rely on `right/bottom` or it stretches and intercepts clicks.
- Brush stays armed after finishing a stroke and after a single tap. Other tools return to cursor after completion.
- Drawing left-click only selects the drawing and keeps the selection toolbar reachable; the drawing action menu opens from right-click.
- Favorites are managed through right-click/star editor from the rail, flyout, or mobile menus.
- Mobile drawing sheet: title `Çizimler`, close button, horizontal scrollable category tabs in this order: `Favoriler`, `Araçlar`, `Trend Araçları`, `Gann ve Fibonacci`, `Tahmin ve Ölçüm`, `Geometrik Şekiller`, `Ek Açıklama`. `Desenler` and `Görseller` have no supported engine tool and must stay absent, not rendered as dead buttons.
- Supported mobile drawing tools are `cursor, horizontal, vertical, trend, ray, rectangle, fibonacci, long, short, text, label, arrow, brush, ruler, delete`; utility actions `hide-drawings, magnet, clear-drawings, object-tree, zoom-in, zoom-out` live in `Araçlar`.
- Mobile tool cards use a three-column grid; long names wrap to at most two lines; category change keeps the sheet open; selecting a card closes the sheet and arms the tool; a star tap toggles the favorite without arming or closing.
- `Grafikte favorileri göster` controls Favoriler tab visibility only. Desktop favorites live in the rail list only; `#mobile-draw-quick` remains forbidden.
- Watchlist rows reorder by press-and-drag (mouse immediately, touch after a short hold) through the same master-order commit as section drops, and the drop must not switch the active chart. Hovering (or focusing) a row reveals a right-side delete button (`[data-watch-remove]`) that removes the symbol without switching the chart; on touch it stays visible with a 44px target (revised 2026-12-12).
- The Alfa Charts mark (`#chart-brand-bl`) stays pinned at the bottom-left of the workspace, clearing the 48px rail; it links to `/?page=home`. Collapsed to the "A" mark by default, it expands on hover/focus to reveal the "ALFA CHARTS" text (desktop; revised 2026-12-12).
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

- Range presets are exposed in the range menu with a subheading.
- Tests must target the visible range menu buttons (`#menu-range-1d`, `#range-menu [data-range=...]`) instead of the first hidden `[data-range]` match.
- The pair explorer shows the full available list and supports add / favorite / open.
- The explorer opens from the top-left `BTCUSDT` control. Desktop rows open directly without separate add/star/open buttons; phone list actions remain available.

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

- Hidden duplicate selectors: always scope to the visible menu/panel.
- Palette drift came from per-symbol/per-interval storage; keep it global.
- The phone FAB brush is its own drag handle; there is no separate grip, and the brush stays at least 44px.
- Cache busting: CSS `?v=64` is current; bump on future CSS edits.
- `isEmbed` plus `chart-first` breaks pane height; guard both sides.
- `window.__alfaDebug` is the source of truth for chart/drawing state assertions.
