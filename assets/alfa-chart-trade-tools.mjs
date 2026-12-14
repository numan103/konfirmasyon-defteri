import { calculateChartRisk } from './alfa-chart-trade-tools-model.mjs?v=1';
import { parseMarketRef } from './alfa-charts-data.mjs?v=21';
import { icon } from './alfa-chart-ui.mjs?v=11';

const el = (tag, text, cls) => {
  const node = document.createElement(tag);
  if (text != null) node.textContent = text;
  if (cls) node.className = cls;
  return node;
};
const button = (text, action) => {
  const node = el('button', text); node.type = 'button'; node.addEventListener('click', action); return node;
};
const format = n => new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 8 }).format(n);

export function initChartTradeTools({ getContext, embedded = false }) {
  if (embedded) return;
  const dialog = el('dialog', null, 'chart-trade-tools');
  dialog.id = 'chart-trade-tools';
  dialog.setAttribute('aria-labelledby', 'chart-trade-tools-title');
  const header = el('header'), title = el('h2', 'İşlem araçları');
  title.id = 'chart-trade-tools-title';
  header.append(title, button('Kapat', () => dialog.close()));
  const tabs = el('nav', null, 'chart-trade-tools-tabs');
  tabs.setAttribute('aria-label', 'İşlem araçları');
  const symbolLabel = el('p', null, 'chart-trade-tools-symbol');
  const calculator = el('section', null, 'chart-risk-calculator');
  calculator.id = 'chart-risk-calculator';
  const form = el('form');
  const fields = {};
  for (const [name, label, value] of [
    ['balance', 'Bakiye (kotasyon para birimi)', ''],
    ['riskPercent', 'Risk (%)', '1'],
    ['entry', 'Giriş fiyatı', ''],
    ['stop', 'Stop fiyatı', ''],
  ]) {
    const wrap = el('label', label), input = el('input');
    input.type = 'number'; input.step = 'any'; input.min = '0'; input.value = value;
    input.name = name; input.required = true;
    if (name === 'riskPercent') input.max = '100';
    wrap.append(input); form.append(wrap); fields[name] = input;
  }
  const sideWrap = el('label', 'Yön'), side = el('select'); side.name = 'side';
  for (const [value, text] of [['long', 'Long'], ['short', 'Short']]) {
    const option = el('option', text); option.value = value; side.append(option);
  }
  sideWrap.append(side); form.append(sideWrap);
  const fromChart = button('Grafikteki fiyatı al', () => {
    sync();
    const { price } = getContext();
    if (Number.isFinite(price) && price > 0) fields.entry.value = String(price);
    else status.textContent = 'Seçili paritede fiyat henüz hazır değil. Giriş fiyatını elle yazabilirsin.';
    render();
  });
  const submit = el('button', 'Hesapla'); submit.type = 'submit';
  form.append(fromChart, submit);
  const status = el('p', 'Bakiye, giriş ve stop fiyatını gir.');
  status.setAttribute('role', 'status');
  const output = el('dl'); output.id = 'chart-risk-output';
  calculator.append(form, status, output, el('p',
    'Hesap seçili paritenin kotasyon para birimindedir. Miktar baz varlık birimidir; lot veya kontrat değildir. Komisyon, kayma ve kaldıraç dahil değildir.',
    'chart-tools-note'));
  const checklist = el('section'); checklist.id = 'chart-checklist'; checklist.hidden = true;
  const frame = el('iframe'); frame.title = 'Kişisel işlem checklist’i';
  checklist.append(frame);
  let active = 'calculator', currentSymbol = '', market = null, opener = null;
  const calcTab = button('Hesaplayıcı', () => select('calculator'));
  const checkTab = button('Checklist', () => select('checklist'));
  tabs.append(calcTab, checkTab);
  dialog.append(header, symbolLabel, tabs, calculator, checklist);

  function render() {
    output.replaceChildren();
    const input = Object.fromEntries(Object.entries(fields).map(([key, node]) => [key, Number(node.value)]));
    if (!market?.quote || !market.base || ['index', 'Vadeli', 'Türetilmiş'].includes(market.marketType)) {
      status.textContent = 'Bu enstrümanda birim/kontrat tanımı olmadan miktar hesaplanamaz.';
      return;
    }
    try {
      const result = calculateChartRisk({ ...input, side: side.value });
      for (const [label, value, unit] of [
        ['Risk tutarı', result.risk, market.quote],
        ['Stop mesafesi', result.distance, market.quote],
        ['Miktar', result.quantity, market.base],
        ['Pozisyon büyüklüğü', result.notional, market.quote],
      ]) output.append(el('dt', label), el('dd', format(value) + ' ' + unit));
      status.textContent = 'Hesaplama güncellendi.';
    } catch (error) { status.textContent = error.message; }
  }
  function sync() {
    const context = getContext();
    if (currentSymbol === context.symbol) return;
    currentSymbol = context.symbol;
    try { market = parseMarketRef(currentSymbol); } catch { market = null; }
    symbolLabel.textContent = market?.label || currentSymbol;
    fields.entry.value = ''; fields.stop.value = ''; output.replaceChildren();
    status.textContent = 'Parite değişti. Bu parite için giriş ve stop fiyatını gir.';
    if (frame.hasAttribute('src')) frame.removeAttribute('src');
    if (active === 'checklist' && dialog.open) loadChecklist();
  }
  function loadChecklist() {
    if (frame.hasAttribute('src')) return;
    const url = new URL('/', location.origin);
    url.searchParams.set('page', 'defter'); url.searchParams.set('chartTool', 'checklist');
    url.searchParams.set('chartSymbol', currentSymbol);
    frame.src = url.href;
  }
  function select(tab) {
    active = tab; sync();
    calculator.hidden = tab !== 'calculator'; checklist.hidden = tab !== 'checklist';
    calcTab.setAttribute('aria-pressed', String(tab === 'calculator'));
    checkTab.setAttribute('aria-pressed', String(tab === 'checklist'));
    if (tab === 'checklist') loadChecklist();
  }
  function open(tab, source) {
    opener = source; sync(); select(tab);
    document.getElementById('mobile-menu-close')?.click();
    if (!dialog.isConnected) document.body.append(dialog);
    if (!dialog.open) dialog.showModal();
  }
  form.addEventListener('submit', event => { event.preventDefault(); sync(); render(); });
  form.addEventListener('input', () => { sync(); render(); });
  form.addEventListener('change', () => { sync(); render(); });
  dialog.addEventListener('close', () => opener?.focus({ preventScroll: true }));
  dialog.addEventListener('click', event => {
    const box = dialog.getBoundingClientRect();
    if (event.target === dialog && (event.clientX < box.left || event.clientX > box.right ||
        event.clientY < box.top || event.clientY > box.bottom)) dialog.close();
  });
  const shortcuts = el('nav', null, 'chart-trade-shortcuts'); shortcuts.id = 'trade-tools-shortcuts';
  shortcuts.setAttribute('aria-label', 'İşlem araçları');
  for (const [tab, label, glyph] of [['checklist', 'Checklist', 'list'], ['calculator', 'Hesaplayıcı', 'grid']]) {
    const desktop = button(label, event => open(tab, event.currentTarget));
    desktop.innerHTML = `${icon(glyph)}<span class="button-label">${label}</span>`;
    desktop.setAttribute('aria-label', label);
    desktop.title = label;
    desktop.dataset.tradeTool = tab; shortcuts.append(desktop);
    const mobile = button(label, event => open(tab, event.currentTarget));
    mobile.innerHTML = `${icon(glyph)}<span>${label}</span>`;
    mobile.dataset.tradeTool = tab;
    document.querySelector('#mobile-menu-sheet .menu-grid')?.prepend(mobile);
  }
  document.getElementById('view-menu')?.before(shortcuts);
  const phoneEntry = button('İşlem araçları', event => open('calculator', event.currentTarget));
  phoneEntry.innerHTML = `${icon('grid')}<span>İşlem araçları</span>`;
  phoneEntry.id = 'chart-trade-tools-entry';
  phoneEntry.setAttribute('aria-label', 'Checklist ve hesaplayıcıyı aç');
  phoneEntry.setAttribute('aria-controls', dialog.id);
  phoneEntry.setAttribute('aria-haspopup', 'dialog');
  document.getElementById('mobile-chart-header')?.append(phoneEntry);
  // Observe the existing symbol readout; no writes to chart/replay state.
  const readout = document.getElementById('market-picker-text');
  if (readout) new MutationObserver(sync).observe(readout, { childList: true, characterData: true, subtree: true });
  sync(); select(active);
  return { sync, dialog };
}
