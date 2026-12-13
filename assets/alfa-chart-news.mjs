import { istanbulTime } from './economic-news-model.mjs?v=1';

// High-impact (★★★) economic news bubbles on the chart time axis. Events come
// from the same public agenda feed as the home page (/api/eco-cal: Forex
// Factory / Fair Economy, Turkish titles attached server-side). A bubble sits
// directly above the time label for its moment; hovering or tapping it opens
// a small Turkish popover with the event, its original title, the forecast
// and the previous value. In replay the bubbles stay bounded by the replay
// clock, so no future-from-the-clock news leaks into a historical session.

export function normalizeChartNews(items) {
  const seen = new Set(), out = [];
  for (const row of Array.isArray(items) ? items : []) {
    if (!row || typeof row.title !== 'string' || !row.title.trim()) continue;
    if (String(row.impact || '').toLowerCase() !== 'high') continue;
    if (typeof row.date !== 'string' || !/(Z|[+-]\d{2}:\d{2})$/i.test(row.date)) continue;
    const at = Date.parse(row.date);
    if (!Number.isFinite(at)) continue;
    const key = [row.title, row.country, at].join('|');
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      title: row.title.trim().slice(0, 250),
      titleTr: typeof row.titleTr === 'string' ? row.titleTr.trim().slice(0, 250) : '',
      country: String(row.country || '').trim().slice(0, 8),
      at,
      forecast: String(row.forecast ?? '').trim().slice(0, 60),
      previous: String(row.previous ?? '').trim().slice(0, 60),
    });
  }
  return out.sort((a, b) => a.at - b.at);
}

// Group events whose bubbles would overlap (closer than `gap` px) into one
// cluster anchored at the mean position, keeping every event for the popover.
export function clusterByX(points, gap = 30) {
  const clusters = [];
  for (const point of points) {
    const last = clusters.at(-1);
    if (last && point.x - last.anchorX < gap) {
      last.xSum += point.x;
      last.events.push(point.event);
      last.anchorX = last.xSum / last.events.length;
    } else clusters.push({ anchorX: point.x, xSum: point.x, events: [point.event] });
  }
  for (const cluster of clusters) delete cluster.xSum;
  return clusters;
}

function el(tag, text, cls) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (cls) node.className = cls;
  return node;
}

export function initChartNews({ host, chart, getReplayClock = () => null, endpoint = '/api/eco-cal' } = {}) {
  if (!host || !chart) return null;
  const layer = el('div', undefined, 'chart-news-layer');
  layer.setAttribute('aria-label', 'Ekonomik haberler');
  const pop = el('div', undefined, 'chart-news-pop');
  pop.hidden = true;
  pop.setAttribute('role', 'dialog');
  pop.setAttribute('aria-label', 'Yüksek etkili haber detayı');
  host.append(layer, pop);

  let events = [], loadedAt = 0, pinned = false, openCluster = null, closeTimer = 0, signature = '';
  let disposed = false;

  const replayLimitMs = () => {
    try {
      const clock = getReplayClock();
      return clock == null ? null : Number(clock) * 1000;
    } catch { return null; }
  };

  function renderPopover(cluster) {
    pop.replaceChildren();
    const head = el('div', undefined, 'chart-news-pop-head');
    head.append(el('span', '★★★ Yüksek etki', 'chart-news-stars'));
    head.append(el('strong', cluster.events.length > 1 ? `${cluster.events.length} haber` : 'Haber'));
    pop.append(head);
    for (const event of cluster.events) {
      const item = el('div', undefined, 'chart-news-item');
      const meta = el('div', undefined, 'chart-news-meta');
      const time = el('time', `${istanbulTime(event.at)} TSİ`);
      time.dateTime = new Date(event.at).toISOString();
      meta.append(time);
      if (event.country) meta.append(el('span', event.country, 'chart-news-country'));
      item.append(meta);
      item.append(el('strong', event.titleTr || event.title));
      if (event.titleTr && event.titleTr !== event.title) item.append(el('small', event.title, 'chart-news-original'));
      const chips = el('div', undefined, 'chart-news-chips');
      chips.append(el('span', `Beklenti: ${event.forecast || '—'}`));
      chips.append(el('span', `Önceki: ${event.previous || '—'}`));
      item.append(chips);
      pop.append(item);
    }
    const note = el('small', 'Kaynak: Forex Factory / Fair Economy · Ajanda verisidir, gerçekleşen sonuç değildir.', 'chart-news-note');
    pop.append(note);
  }

  function placePopover(x) {
    const hostW = host.clientWidth || 0;
    pop.style.left = `${Math.max(8, Math.min(x, Math.max(8, hostW - 308)))}px`;
  }

  function open(cluster, x, pin = false) {
    pinned = pin;
    openCluster = cluster;
    clearTimeout(closeTimer);
    renderPopover(cluster);
    pop.hidden = false;
    placePopover(x);
    for (const b of layer.querySelectorAll('.chart-news-bubble')) {
      const active = cluster.events.some(e => e.at === Number(b.dataset.at) && e.title === b.dataset.title);
      b.setAttribute('aria-expanded', String(active));
      b.classList.toggle('is-open', active);
    }
  }

  function close(returnFocus = false) {
    pinned = false;
    openCluster = null;
    pop.hidden = true;
    for (const b of layer.querySelectorAll('.chart-news-bubble')) {
      b.setAttribute('aria-expanded', 'false');
      b.classList.remove('is-open');
    }
    if (returnFocus) layer.querySelector('.chart-news-bubble')?.focus();
  }

  function scheduleClose() {
    clearTimeout(closeTimer);
    closeTimer = setTimeout(() => { if (!pinned) close(); }, 300);
  }

  function render() {
    if (disposed) return;
    const ts = chart.timeScale?.();
    if (!ts?.timeToCoordinate) return;
    const limit = replayLimitMs();
    const plotW = (() => { try { return ts.width?.() || host.clientWidth || 0; } catch { return host.clientWidth || 0; } })();
    if (!plotW) return;
    const points = [];
    for (const event of events) {
      if (limit != null && event.at > limit) continue;
      let x = null;
      try { x = ts.timeToCoordinate(Math.round(event.at / 1000)); } catch {}
      if (x == null || !Number.isFinite(x) || x < 14 || x > plotW - 14) continue;
      points.push({ x, event: { ...event, x } });
    }
    const clusters = clusterByX(points);
    const nextSignature = clusters.map(c =>
      `${Math.round(c.anchorX)}:${c.events.map(e => `${e.at}:${e.title}`).join(',')}`).join(';');
    if (nextSignature === signature) {
      if (openCluster) {
        const anchor = clusters.find(c => c.events.some(e => e.at === openCluster.events[0].at && e.title === openCluster.events[0].title));
        if (anchor) placePopover(anchor.anchorX); else close();
      }
      return;
    }
    signature = nextSignature;
    layer.replaceChildren();
    if (openCluster && !clusters.some(c => c.events.some(e => e.at === openCluster.events[0].at && e.title === openCluster.events[0].title))) close();
    for (const cluster of clusters) {
      const first = cluster.events[0];
      const bubble = el('button', '★', 'chart-news-bubble');
      bubble.type = 'button';
      bubble.dataset.at = String(first.at);
      bubble.dataset.title = first.title;
      bubble.style.left = `${cluster.anchorX}px`;
      const label = cluster.events.length > 1
        ? `${cluster.events.length} yüksek etkili haber`
        : `${first.titleTr || first.title} · ${istanbulTime(first.at)} TSİ`;
      bubble.setAttribute('aria-label', label);
      bubble.setAttribute('aria-expanded', 'false');
      bubble.title = `${first.titleTr || first.title} · ★★★`;
      if (cluster.events.length > 1) bubble.append(el('sup', String(cluster.events.length), 'chart-news-count'));
      // The bubble lives inside the chart host: keep its gestures out of the
      // drawing/crosshair/pane-toggle handlers listening on the host.
      bubble.addEventListener('pointerdown', event => event.stopPropagation());
      bubble.addEventListener('dblclick', event => event.stopPropagation());
      bubble.addEventListener('mouseenter', () => open(cluster, cluster.anchorX));
      bubble.addEventListener('mouseleave', scheduleClose);
      bubble.addEventListener('focus', () => open(cluster, cluster.anchorX));
      bubble.addEventListener('blur', scheduleClose);
      bubble.addEventListener('click', event => {
        event.stopPropagation();
        if (pinned && openCluster === cluster) close(); else open(cluster, cluster.anchorX, true);
      });
      layer.append(bubble);
    }
  }

  pop.addEventListener('pointerdown', event => event.stopPropagation());
  pop.addEventListener('dblclick', event => event.stopPropagation());
  pop.addEventListener('mouseenter', () => clearTimeout(closeTimer));
  pop.addEventListener('mouseleave', scheduleClose);
  pop.addEventListener('keydown', event => { if (event.key === 'Escape') { close(true); } });
  layer.addEventListener('keydown', event => { if (event.key === 'Escape') close(true); });
  const onDocPointerDown = event => {
    if (!pop.hidden && !pop.contains(event.target) && !layer.contains(event.target)) close();
  };
  document.addEventListener('pointerdown', onDocPointerDown, true);

  let rangeHandler = null;
  try {
    const ts = chart.timeScale?.();
    if (ts?.subscribeVisibleLogicalRangeChange) {
      rangeHandler = () => render();
      ts.subscribeVisibleLogicalRangeChange(rangeHandler);
    }
  } catch {}
  const resize = new ResizeObserver(() => render());
  try { resize.observe(host); } catch {}

  async function load(force = false) {
    if (disposed) return;
    if (!force && loadedAt && Date.now() - loadedAt < 300000) { render(); return; }
    try {
      const response = await fetch(endpoint, { signal: AbortSignal.timeout?.(20000) });
      const data = await response.json();
      if (!response.ok || !data?.ok || !Array.isArray(data.items)) throw new Error('calendar_unavailable');
      events = normalizeChartNews(data.items);
      loadedAt = Date.now();
    } catch {
      if (!loadedAt) events = [];
    }
    render();
  }
  const poll = setInterval(() => { void load(); }, 300000);
  const renderTimer = setInterval(() => render(), 5000);
  void load();

  return {
    get events() { return events; },
    get loadedAt() { return loadedAt; },
    render,
    load,
    dispose() {
      disposed = true;
      clearInterval(poll);
      clearInterval(renderTimer);
      clearTimeout(closeTimer);
      try {
        const ts = chart.timeScale?.();
        if (rangeHandler && ts?.unsubscribeVisibleLogicalRangeChange) ts.unsubscribeVisibleLogicalRangeChange(rangeHandler);
      } catch {}
      try { resize.disconnect(); } catch {}
      document.removeEventListener('pointerdown', onDocPointerDown, true);
      layer.remove(); pop.remove();
    },
  };
}
