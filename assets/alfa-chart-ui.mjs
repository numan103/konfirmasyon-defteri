// Shared, dependency-free UI primitives for the chart workspace.
const paths = {
  cursor: '<path d="m5 3 14 10-7 1-3 7z"/>',
  trend: '<path d="m4 19 16-14"/><circle cx="4" cy="19" r="2"/><circle cx="20" cy="5" r="2"/>',
  horizontal: '<path d="M3 12h7m4 0h7"/><circle cx="12" cy="12" r="2"/>',
  vertical: '<path d="M12 3v7m0 4v7"/><circle cx="12" cy="12" r="2"/>',
  ray: '<circle cx="5" cy="19" r="2"/><path d="M6.5 17.5 21 3"/>',
  rectangle: '<path d="M7 5h10M19 7v10M17 19H7M5 17V7"/><circle cx="5" cy="5" r="2"/><circle cx="19" cy="5" r="2"/><circle cx="5" cy="19" r="2"/><circle cx="19" cy="19" r="2"/>',
  fibonacci: '<path d="M4 5h16M4 10h16M4 15h16M4 20h16M6 18 18 7" stroke-dasharray="0"/><circle cx="5" cy="20" r="2"/><circle cx="19" cy="5" r="2"/>',
  brush: '<path d="M3 17c4 0 4-9 8-9 3 0 1 7 4 7 2 0 3-3 6-3"/><circle cx="3" cy="17" r="1"/><circle cx="21" cy="12" r="1"/>',
  text: '<path d="M4 5h16M12 5v15M8 20h8M4 5v3m16-3v3"/>',
  label: '<path d="M20 4H4v12h5l3 5 3-5h5z"/><path d="M8 8h8m-8 4h5"/>',
  arrow: '<path d="M4 20 15 9"/><path d="M11 5h8v8z" fill="currentColor" stroke="none"/>',
  long: '<circle cx="4" cy="5" r="2"/><circle cx="4" cy="19" r="2"/><path d="M6 5h15M6 19h15M4 12h6m3-4v7h5"/>',
  short: '<circle cx="4" cy="5" r="2"/><circle cx="4" cy="19" r="2"/><path d="M6 5h15M6 19h15M4 12h6m8-4h-5v3.5h5V15h-5"/>',
  anchoredVwap: '<path d="M4 15v5m5-9v8m5-13v9m5-12v9M4 15l5-2 5-4 5-2"/><circle cx="4" cy="15" r="2"/>',
  palette: '<path d="M12 3a9 9 0 0 0 0 18h1a2 2 0 0 0 1.5-3.3 2 2 0 0 1 1.5-3.4h2a3 3 0 0 0 3-3C21 6.7 17 3 12 3Z"/><path d="M7 11h.01M10 7h.01M15 7h.01M18 10h.01" stroke-width="2.5"/>',
  ruler: '<path d="M4 20 20 4"/><path d="m6.6 14.6 2.8 2.8m1.2-4.8 2.8 2.8m1.2-4.8 2.8 2.8M2.4 18.4l3.2 3.2M18.4 2.4l3.2 3.2"/>',
  delete: '<path d="M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14M10 10v7m4-7v7"/>',
  star: '<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9z"/>',
  indicators: '<path d="M4 19V5m0 14h16M7 14l4-5 4 3 5-7"/>',
  bell: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/>',
  lab: '<path d="M9 3h6m-5 0v6l-6 10a1 1 0 0 0 1 2h14a1 1 0 0 0 1-2L14 9V3M7 15h10"/>',
  replay: '<path d="M4 8V3m0 5h5M4 8a9 9 0 1 1-1 9"/><path d="m10 8 6 4-6 4z"/>',
  layers: '<path d="m12 3 10 5-10 5L2 8zM2 12l10 5 10-5M2 16l10 5 10-5"/>',
  template: '<rect x="8.5" y="8.5" width="12" height="12" rx="2"/><path d="M16.5 8.5v-3a2 2 0 0 0-2-2h-8a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
  settings: '<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>',
  eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  eyeOff: '<path d="m3 3 18 18M10 5h2c6 0 10 7 10 7a22 22 0 0 1-4 4M6 6a22 22 0 0 0-4 6s4 7 10 7a13 13 0 0 0 5-1"/>',
  magnet: '<path d="M5 3v10a7 7 0 0 0 14 0V3h-5v10a2 2 0 0 1-4 0V3zM5 8h5m4 0h5"/>',
  camera: '<path d="M8 5 9 3h6l1 2h5v15H3V5z"/><circle cx="12" cy="12" r="4"/>',
  fullscreen: '<path d="M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5"/>',
  list: '<path d="M9 5h12M9 12h12M9 19h12M3 5h1M3 12h1M3 19h1"/>',
  undo: '<path d="m8 4-5 5 5 5M3 9h10a7 7 0 0 1 0 14"/>',
  redo: '<path d="m16 4 5 5-5 5m5-5H11a7 7 0 0 0 0 14"/>',
  close: '<path d="m6 6 12 12M6 18 18 6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  chevron: '<path d="m8 5 7 7-7 7"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  minimize: '<path d="M5 12h14"/>',
  expand: '<path d="M12 4v16m0-16-4 4m4-4 4 4m0 16-4-4m4 4 4-4"/>',
  grid: '<rect x="4" y="4" width="7" height="7" rx="1"/><rect x="13" y="4" width="7" height="7" rx="1"/><rect x="4" y="13" width="7" height="7" rx="1"/><rect x="13" y="13" width="7" height="7" rx="1"/>',
  search: '<circle cx="10" cy="10" r="6"/><path d="m15 15 6 6"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>',
  fit: '<path d="M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5M8 12h8m-4-4v8"/>',
  live: '<path d="m9 5 7 7-7 7M20 4v16"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.6 3.8 5.7 3.8 9S14.5 18.4 12 21c-2.5-2.6-3.8-5.7-3.8-9S9.5 5.6 12 3z"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  grip: '<circle cx="9" cy="5" r="1"/><circle cx="15" cy="5" r="1"/><circle cx="9" cy="12" r="1"/><circle cx="15" cy="12" r="1"/><circle cx="9" cy="19" r="1"/><circle cx="15" cy="19" r="1"/>',
  lock: '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 5v2"/>',
  unlock: '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 7-3m-3 11v2"/>',
  folder: '<path d="M3 6h6l2 3h10v11H3z"/>',
  front: '<rect x="3" y="3" width="12" height="12" rx="1"/><path d="M18 9h3v12H9v-3"/>',
  back: '<rect x="9" y="9" width="12" height="12" rx="1"/><path d="M6 15H3V3h12v3"/>',
  upload: '<path d="M12 16V3m-5 5 5-5 5 5M4 16v5h16v-5"/>',
  download: '<path d="M12 3v13m-5-5 5 5 5-5M4 16v5h16v-5"/>',
  link: '<path d="m9 15 6-6m-5-3 2-2a5 5 0 0 1 7 7l-2 2m-3 5-2 2a5 5 0 0 1-7-7l2-2"/>',
  edit: '<path d="m4 16 12-12 4 4L8 20H4zM14 6l4 4"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1.2-3.6 4.2-5 8-5s6.8 1.4 8 5"/>',
  home: '<path d="m3 11 9-8 9 8M5 9v11h14V9"/>',
  moon: '<path d="M20 13.5A8 8 0 1 1 10.5 4a6.5 6.5 0 0 0 9.5 9.5z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3M4.9 4.9l2.2 2.2m9.8 9.8 2.2 2.2m0-14.2-2.2 2.2M7.1 16.9l-2.2 2.2"/>',
  keyboard: '<rect x="2" y="6" width="20" height="12" rx="2"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M6 14h.01M18 14h.01M9 14h6"/>',
  'type-candles': '<path d="M7 3v5m0 8v5M7 8h4v8H7zM17 2v4m0 10v6M17 6h4v10h-4z"/>',
  'type-bars': '<path d="m6 20 2-8M6 12l-2 2m2-2 2 2M12 20V6m0 0-2 2m2-2 2 2M18 20l2-8m0 0-2 2m2-2 2 2"/>',
  'type-line': '<path d="m3 17 6-6 4 3 7-8"/><circle cx="13" cy="14" r="1.6" fill="currentColor" stroke="none"/>',
  'type-area': '<path d="m3 17 6-6 4 3 7-8v9H3z" fill="currentColor" opacity=".28" stroke="none"/><path d="m3 17 6-6 4 3 7-8"/>',
  'type-heikin': '<path d="M7 4v4m0 8v4M7 8h4v8H7zM17 3v3m0 14v1M17 6h4v10h-4z" fill="currentColor" fill-opacity=".35"/>',
  profile: '<path d="M3 3v18M21 3v18M6 5h5M6 9h9M6 13h12M6 17h7"/>',
  code: '<path d="m8 7-5 5 5 5M16 7l5 5-5 5"/>',
};
export function icon(name, cls = '') {
  return `<svg class="ui-icon ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name] || paths.indicators}</svg>`;
}
export function hydrateIcons(root = document) {
  root.querySelectorAll('[data-icon]').forEach(el => { el.innerHTML = icon(el.dataset.icon); });
}
export function escapeHTML(value) {
  return String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}
let chartDialogSeq = 0;
export function chartDialog(html, className = '') {
  const previous = document.activeElement;
  const dialog = document.createElement('dialog');
  dialog.className = `chart-dialog ${className}`;
  const box = document.createElement('div');
  box.className = 'dialog-content';
  box.innerHTML = html;
  // Each dialog is named by its own visible heading; a shared generic label
  // made screen readers announce every modal as "Grafik ayarları".
  const heading = box.querySelector('h1, h2, h3, h4');
  if (heading) {
    if (!heading.id) heading.id = 'chart-dialog-title-' + (++chartDialogSeq);
    dialog.setAttribute('aria-labelledby', heading.id);
  } else {
    dialog.setAttribute('aria-label', 'Grafik ayarları');
  }
  dialog.append(box);
  (document.fullscreenElement || document.body).append(dialog);
  const close = () => dialog.close();
  dialog.addEventListener('close', () => {
    dialog.remove();
    const target = previous?.getClientRects().length ? previous : previous?.closest('details')?.querySelector('summary');
    if (target?.isConnected) target.focus({ preventScroll: true });
  }, { once: true });
  dialog.addEventListener('click', e => {
    if (e.target !== dialog) return;
    const r = dialog.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) close();
  });
  dialog.showModal();
  return { overlay: dialog, box, close };
}
