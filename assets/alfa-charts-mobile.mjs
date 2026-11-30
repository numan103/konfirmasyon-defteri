// Phone adapters consume real chart/engine state, never the debug API.
export function bindMobileTap(button, action) {
  let start = null, activated = -Infinity;
  button.addEventListener('pointerdown', e => {
    if (e.pointerType === 'touch') start = { id: e.pointerId, x: e.clientX, y: e.clientY };
  });
  button.addEventListener('pointerup', e => {
    const p = start; start = null;
    if (!p || p.id !== e.pointerId || Math.hypot(e.clientX - p.x, e.clientY - p.y) > 9) return;
    activated = performance.now(); e.preventDefault(); action(e);
  });
  button.addEventListener('pointercancel', () => { start = null; });
  button.addEventListener('click', e => {
    if (e.detail && performance.now() - activated < 700) { e.preventDefault(); return; }
    action(e);
  });
}
export function initMobileAlarmCrosshair({ host, chart, series, drawings, isMobile, onAlarm }) {
  const plus = document.createElement('button');
  plus.id = 'mobile-crosshair-alarm'; plus.type = 'button'; plus.hidden = true;
  plus.textContent = '+'; plus.setAttribute('aria-label', 'Bu fiyata alarm ekle');
  const line = document.createElement('div');
  line.id = 'mobile-crosshair-line'; line.hidden = true; line.setAttribute('aria-hidden', 'true');
  host.append(line, plus);
  let hold = null, timer = null;
  const cancel = () => { clearTimeout(timer); timer = null; hold = null; };
  const hide = () => { cancel(); plus.hidden = line.hidden = true; };
  host.addEventListener('pointerdown', e => {
    if (e.target.closest('#mobile-crosshair-alarm')) return;
    hide();
    if (!isMobile() || e.pointerType !== 'touch' || drawings.tool !== 'cursor' ||
        e.target.closest('button,[data-id],.pane-study-label,#price-scale-grip') || !drawings.inPlot(e)) return;
    hold = { id: e.pointerId, x: e.clientX, y: e.clientY };
    timer = setTimeout(() => {
      if (!hold || !isMobile()) return;
      const r = host.getBoundingClientRect(), y = hold.y - r.top;
      const price = series().coordinateToPrice(y);
      if (!Number.isFinite(price) || price <= 0) return;
      plus.dataset.price = String(price);
      plus.style.top = `${Math.max(0, Math.min(host.clientHeight - 44, y - 22))}px`;
      line.style.top = `${y}px`; line.style.width = `${chart.timeScale().width()}px`;
      plus.hidden = line.hidden = false;
    }, 500);
  }, true);
  host.addEventListener('pointermove', e => {
    if (hold && (e.pointerId !== hold.id || Math.hypot(e.clientX - hold.x, e.clientY - hold.y) > 9)) hide();
  }, true);
  host.addEventListener('pointerup', cancel, true);
  host.addEventListener('pointercancel', hide, true);
  plus.addEventListener('click', e => {
    e.stopPropagation();
    const price = Number(plus.dataset.price);
    hide();
    if (isMobile() && Number.isFinite(price)) onAlarm(price);
  });
  new MutationObserver(hide).observe(document.querySelector('#market-title'), { childList: true, characterData: true, subtree: true });
  window.addEventListener('resize', hide);
}
