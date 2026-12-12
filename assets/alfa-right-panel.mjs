import { DEFAULT_SCRIPT, runSandboxedScript, validateScriptCode } from './alfa-script-sandbox.mjs?v=3';
import { isMarketIndexRef } from './alfa-charts-data.mjs?v=22';

const $ = id => document.getElementById(id);

export function initRightPanel({
  getSymbol, getInterval, getBars, getAlarms, alarmLabel,
  openAlarms, openObjectTree, closeObjectTree, getDrawings, runScript, storageKey, onReset
}) {
  const code = $('script-code');
  const output = $('script-output');
  const panel = $('right-panel');
  let currentResult = null;
  let lastRun = 0;

  const MODE_BUTTONS = [['watch', 'right-mode-watch'], ['alarms', 'right-mode-alarms'], ['objects', 'right-mode-objects'], ['data', 'right-mode-data'], ['script', 'right-mode-script']];
  function setMode(mode) {
    panel.dataset.mode = mode;
    for (const [name, id] of MODE_BUTTONS) $(id)?.setAttribute('aria-pressed', String(mode === name));
  }
  // Every manager exit (X, chart click, Escape, tool flow) must return the
  // right panel to its normal stacked view, not leave the objects mode behind.
  new MutationObserver(() => { if ($('drawing-manager').hidden) setMode('watch'); })
    .observe($('drawing-manager'), { attributes: true, attributeFilter: ['hidden'] });

  const readSavedCode = () => {
    try { return localStorage.getItem(storageKey) || DEFAULT_SCRIPT; } catch { return DEFAULT_SCRIPT; }
  };
  const saveCode = value => { try { localStorage.setItem(storageKey, value); } catch {} };

  function update() {
    const symbol = getSymbol() || '—';
    const interval = getInterval() || '—';
    const bars = getBars() || [];
    const last = bars.at(-1);
    const alarms = getAlarms() || [];
    const drawings = getDrawings() || [];
    $('right-data-symbol').textContent = symbol;
    $('right-data-timeframe').textContent = interval;
    const index = isMarketIndexRef(symbol);
    $('right-data-ohlc').previousElementSibling.textContent = index ? 'Endeks' : 'OHLC';
    $('right-data-ohlc').textContent = index && last
      ? `${Number(last.close).toLocaleString('tr-TR', { maximumFractionDigits: 2 })} · CoinMarketCap`
      : last
      ? `A ${Number(last.open).toFixed(2)} · Y ${Number(last.high).toFixed(2)} · D ${Number(last.low).toFixed(2)} · K ${Number(last.close).toFixed(2)}`
      : 'Veri bekleniyor';
    $('right-data-volume').textContent = last && !index ? String(Number(last.volume) || 0) : '—';
    const active = alarms.filter(alarm => alarm.symbol === symbol && alarm.enabled !== false);
    const badge = $('right-alarm-count');
    if (badge) {
      const total = alarms.filter(alarm => alarm.enabled !== false).length;
      badge.hidden = !total;
      badge.textContent = total > 99 ? '99+' : String(total);
    }
    $('right-alarm-summary').textContent = active.length
      ? `${active.length} aktif alarm · ${alarmLabel(active.at(-1))}`
      : 'Bu sembolde aktif alarm yok.';
    $('right-object-summary').textContent = drawings.length
      ? `${drawings.length} nesne · ağaçta seçim ve stiller düzenlenebilir`
      : 'Bu sembolde çizim yok.';
  }

  function setOutput(text, kind = '') {
    output.textContent = text;
    output.dataset.state = kind;
  }

  async function execute() {
    const started = ++lastRun;
    setOutput('Script kum havuzda çalıştırılıyor…', 'running');
    try {
      validateScriptCode(code.value);
      saveCode(code.value);
      const result = await runScript(code.value);
      if (started !== lastRun) return;
      currentResult = result;
      setOutput(`${result.study.name} · ${result.plots.length} çizgi · son değerler güncellendi`, 'ok');
      update();
    } catch (error) {
      if (started !== lastRun) return;
      currentResult = null;
      setOutput(`Script hatası: ${error.message}`, 'error');
    }
  }

  $('right-alarm-open').addEventListener('click', openAlarms);
  $('right-object-open').addEventListener('click', openObjectTree);
  $('right-mode-objects')?.addEventListener('click', () => { setMode('objects'); openObjectTree(); });
  $('right-mode-watch')?.addEventListener('click', () => { setMode('watch'); closeObjectTree?.(); });
  $('right-mode-alarms')?.addEventListener('click', () => setMode('alarms'));
  $('right-mode-data')?.addEventListener('click', () => setMode('data'));
  $('right-mode-script')?.addEventListener('click', () => setMode('script'));
  $('script-run').addEventListener('click', execute);
  $('script-reset').addEventListener('click', () => {
    // A run started before the reset must never repaint the chart afterwards.
    ++lastRun;
    code.value = DEFAULT_SCRIPT;
    saveCode(code.value);
    currentResult = null;
    setOutput('Örnek script geri yüklendi.', 'ok');
    onReset?.();
  });
  code.value = readSavedCode();

  return {
    update,
    setMode,
    execute,
    focus() { code.focus({ preventScroll: true }); code.select(); },
    get result() { return currentResult; },
    get code() { return code.value; },
    get runner() { return runScript; }
  };
}

export { runSandboxedScript };
