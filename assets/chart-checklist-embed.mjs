// Reuse the existing member checklist, its personal criteria and its access gate.
// No auth tokens are copied into URLs/messages and no settings are auto-created.
import { parseMarketRef } from './alfa-charts-data.mjs?v=17';

const params = new URLSearchParams(location.search);
if (window.parent !== window && params.get('chartTool') === 'checklist' && params.get('page') === 'defter') {
  let sameOrigin = false;
  try { sameOrigin = window.parent.location.origin === location.origin; } catch {}
  if (sameOrigin) {
    let applied = false;
    const sync = () => {
      let allowed = false;
      try { allowed = !!AUTH.user && siteCanOpen('defter') && document.body.dataset.page === 'defter'; } catch {}
      document.documentElement.classList.toggle('chart-checklist-embed', allowed);
      if (!allowed || applied) return;
      try {
        const symbol = params.get('chartSymbol') || '';
        const market = parseMarketRef(symbol);
        const desired = market.base === 'XAU' ? 'XAU' :
          market.marketType === 'forex' ? market.base + market.quote : market.base;
        const note = document.createElement('p'); note.className = 'chart-checklist-context';
        if (config.pairs[desired]) {
          if (pair !== desired) switchPair(desired);
          note.textContent = market.label + ' · kişisel checklist';
        } else {
          note.textContent = market.label + ' için kayıtlı bir checklist bulunamadı. Aşağıdan kendi pariteni ekleyebilir veya mevcut kriterlerini seçebilirsin.';
        }
        document.getElementById('page-defter')?.prepend(note);
        applied = true;
      } catch { /* Keep the existing checklist usable if no supported pair was supplied. */ }
    };
    new MutationObserver(sync).observe(document.body, { attributes: true, attributeFilter: ['data-page', 'class'] });
    sync();
  }
}
