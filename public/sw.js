// Service worker: app-schil offline beschikbaar, API altijd live.
// De scanner (ZXing, nodig op de iPhone) wordt na de eerste keer bewaard, zodat scannen ook zonder bereik werkt.
// Bij een nieuwe versie gaat alleen de oude app-cache weg: bewaarde supermarktprijzen (cjb) en de scanner (lib) blijven.
const V = 'prijsscanner-v2', SHELL = ['./', 'manifest.webmanifest', 'icon.svg', 'fonts/rubik.woff', 'fonts/rubik-italic.woff'], KEEP = ['cjb', 'lib'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(V).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== V && !KEEP.includes(k)).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
// Melding bij aanbiedingen (worker/melding.mjs). Een iPhone eist dat er altijd iets in beeld komt, dus ook bij een onleesbaar bericht.
self.addEventListener('push', (e) => {
  let m = {}; try { m = e.data.json(); } catch (x) { /* leeg */ }
  e.waitUntil(self.registration.showNotification(m.title || 'Prijsscanner', { body: m.body || 'Kijk welke boodschappen in de aanbieding zijn.', icon: 'icons/icon-192.png', tag: 'aanbiedingen' }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((all) => {
    const c = all.find((x) => x.url.startsWith(self.registration.scope));
    if (!c) return self.clients.openWindow('./#aanbiedingen');
    c.postMessage({ open: 'aanbiedingen' });
    return c.focus();
  }));
});
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  if (u.origin === 'https://unpkg.com' && u.pathname.startsWith('/@zxing/library@')) { // vaste versie: eerst uit de cache
    e.respondWith(caches.open('lib').then((c) => c.match(e.request).then((hit) => hit || fetch(e.request).then((r) => { c.put(e.request, r.clone()); return r; }))));
    return;
  }
  if (u.origin !== location.origin || u.pathname.startsWith('/api/')) return;
  e.respondWith(fetch(e.request).then((r) => { const c = r.clone(); caches.open(V).then((ch) => ch.put(e.request, c)); return r; }).catch(() => caches.match(e.request)));
});
