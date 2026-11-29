import { CONTENT_NEW_MS, contentIsNew } from './content-freshness.mjs?v=1';
let expiryTimer;
export function refreshContentBadges() {
  clearTimeout(expiryTimer);
  const now = Date.now();
  let next = Infinity;
  document.querySelectorAll('[data-content-published-at]').forEach(host => {
    const publishedAt = host.dataset.contentPublishedAt;
    const fresh = contentIsNew(publishedAt, now);
    let badge = host.querySelector(':scope > .content-new-badge');
    host.classList.toggle('has-new-content', fresh);
    if (fresh && !badge) {
      badge = document.createElement('span'); badge.className = 'content-new-badge'; host.prepend(badge);
    }
    if (badge) {
      const label = document.documentElement.lang === 'en' ? 'NEW' : 'YENİ';
      if (badge.textContent !== label) badge.textContent = label;
      badge.hidden = !fresh;
    }
    if (fresh) next = Math.min(next, Date.parse(publishedAt) + CONTENT_NEW_MS - now);
  });
  if (Number.isFinite(next)) expiryTimer = setTimeout(refreshContentBadges, Math.max(1, next));
}
function relevant(node) {
  return node.nodeType === 1 && (node.matches('[data-content-published-at], .content-new-badge') ||
    !!node.querySelector('[data-content-published-at]'));
}
new MutationObserver(records => {
  if (records.some(record => record.type === 'attributes' ||
    [...record.addedNodes, ...record.removedNodes].some(relevant))) refreshContentBadges();
}).observe(document.documentElement, { childList: true, subtree: true, attributes: true,
  attributeFilter: ['data-content-published-at', 'lang'] });
window.addEventListener('focus', refreshContentBadges);
document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshContentBadges(); });
refreshContentBadges();
