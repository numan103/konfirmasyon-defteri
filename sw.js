const CACHE = 'alfa-v168-command-palette';
const BUILD_ID = 'b221-command-palette';
const ALARM_CACHE = 'alfa-chart-alarm-push:v1';
const alarmOwnerKey = new URL('/__alfa_alarm_owner__', self.location.origin).href;
const pushingAlarms = new Set();
const isChartURL = url => url.origin === self.location.origin &&
  (url.pathname === '/alfa-charts' || url.pathname === '/alfa-charts.html');
self.addEventListener('install', e => { self.skipWaiting(); });
self.addEventListener('activate', e => {
  e.waitUntil(
    Promise.all([
      self.clients.claim(),
      caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE && k !== ALARM_CACHE).map(k => caches.delete(k))))
    ])
  );
});
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  if (url.pathname.indexOf('/api/') === 0) return;
  if (url.pathname.indexOf('.webmanifest') >= 0 || url.pathname.indexOf('/sw.js') >= 0) return;
  if (e.request.mode === 'navigate') {
    e.respondWith(
      fetch(new Request(e.request, { cache: 'no-store', headers: { 'Cache-Control': 'no-cache' } })).then(res => {
        const copy = res.clone();
        caches.open(CACHE).then(c => c.put(e.request, copy)).catch(() => {});
        return res;
      }).catch(() => caches.open(CACHE).then(c => c.match(e.request, { ignoreSearch: true })))
    );
    return;
  }
  e.respondWith(
    caches.open(CACHE).then(async c => {
      // Sorgu dizesi burada OZEL OLCEK KIYMETIN PARCASIDIR. index.html'deki ?v=N
      // surum belirteci ancak bu sekilde yeni dosyalari zorlar; once ignoreSearch
      // kullaniliyordu ve guncel surum hicbir zaman yuklenmiyordu.
      const cached = await c.match(e.request);
      const fresh = fetch(e.request).then(res => {
        if (res && res.ok && res.type === 'basic') c.put(e.request, res.clone());
        return res;
      }).catch(() => cached);
      return cached || fresh;
    })
  );
});
self.addEventListener('message', event => {
  if (event.data?.type !== 'alfa-chart-alarm-bind' || !event.source?.url) return;
  const source = new URL(event.source.url);
  if (!isChartURL(source)) return;
  const owner = event.data.owner;
  if (owner !== '' && !/^[0-9a-f-]{36}$/i.test(owner)) return;
  event.waitUntil((async () => {
    const cache = await caches.open(ALARM_CACHE);
    if (owner) await cache.put(alarmOwnerKey, new Response(owner));
    else await cache.delete(alarmOwnerKey);
    event.ports[0]?.postMessage(true);
  })());
});
self.addEventListener('push', event => {
  let alarm;
  try { alarm = event.data?.json(); } catch { return; }
  if (!/^[0-9a-f-]{36}$/i.test(alarm?.id || '') || typeof alarm.title !== 'string' || typeof alarm.body !== 'string') return;
  if (pushingAlarms.has(alarm.id)) return;
  pushingAlarms.add(alarm.id);
  event.waitUntil((async () => {
    const cache = await caches.open(ALARM_CACHE);
    const owner = await (await cache.match(alarmOwnerKey))?.text();
    if (!owner || owner !== alarm.owner) return;
    const key = new URL(`/__alfa_alarm_delivered__/${alarm.id}`, self.location.origin).href;
    if (await cache.match(key)) return;
    const url = new URL(alarm.url || '/alfa-charts.html', self.location.origin);
    if (!isChartURL(url)) return;
    await self.registration.showNotification(alarm.title.slice(0, 80), {
      body: alarm.body.slice(0, 350), tag: `alfa-alarm-${alarm.id}`, data: { url: url.pathname + url.search }
    });
    await cache.put(key, new Response('1'));
    const delivered = (await cache.keys()).filter(request => request.url.includes('/__alfa_alarm_delivered__/'));
    await Promise.all(delivered.slice(0, -250).map(request => cache.delete(request)));
  })().finally(() => pushingAlarms.delete(alarm.id)));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || '/';
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(cl => {
      for (const c of cl) {
        if ('navigate' in c) return c.navigate(url).then(() => c.focus());
      }
      return self.clients.openWindow(url);
    })
  );
});
