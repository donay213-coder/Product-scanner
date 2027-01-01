// Service worker: de app opent meteen vanaf de telefoon (ook met slecht bereik) en haalt op de achtergrond de nieuwste versie op.
// De scanner (ZXing, nodig op de iPhone) wordt na de eerste keer bewaard, zodat scannen ook zonder bereik werkt.
// Bij een nieuwe versie gaat alleen de oude app-cache weg: bewaarde supermarktprijzen (cjb) en de scanner (lib) blijven.
const V = 'prijsscanner-v2', SHELL = ['./', 'manifest.webmanifest', 'icon.svg', 'fonts/rubik.woff', 'fonts/rubik-italic.woff'], KEEP = ['cjb', 'lib'];
const vers = (u) => new Request(u, { cache: 'reload' }); // niet uit de browsercache: die kan een oude versie hebben
self.addEventListener('install', (e) => { e.waitUntil(caches.open(V).then((c) => c.addAll(SHELL.map(vers))).then(() => self.skipWaiting())); });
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
  // De pagina zelf staat op één plek in de cache, hoe hij ook geopend wordt (./, index.html, ?bron=…).
  const page = e.request.mode === 'navigate', key = page || /\/(index\.html)?$/.test(u.pathname) ? './' : e.request;
  const c = caches.open(V), had = c.then((x) => x.match(key, { ignoreVary: true }));
  if (u.pathname.endsWith('.woff')) { e.respondWith(had.then((r) => r || fetch(e.request))); return; } // letters veranderen nooit
  const net = fetch(page ? new Request(u.href, { cache: 'no-cache' }) : e.request).then(async (r) => {
    if (!r.ok || r.redirected) return r; // een foutpagina nooit bewaren: dan zou de app stuk blijven
    const copy = r.clone(), old = page && await (await c).match(key, { ignoreVary: true }), was = old && await version(old), now = old && await version(r.clone());
    await (await c).put(key, copy);
    if (old && was !== now) await tell(e, now);
    return r;
  });
  // Geopend of een vast bestand: wat er al is meteen, de nieuwste erachteraan. Vraagt de app zelf om de pagina (is er een nieuwe versie?), dan vers.
  const fresh = key === './' && !page;
  e.waitUntil(net.catch(() => {}));
  e.respondWith(fresh ? net.catch(() => had.then((r) => r || Response.error())) : had.catch(() => null).then((r) => r || net));
});
const version = async (r) => ((await r.text()).match(/window\.APP_VERSION="([^"]+)"/) || [])[1] || '';
// De open app laten weten dat er een nieuwe versie klaarstaat: die toont dan de knop Vernieuwen.
async function tell(e, v) {
  if (!v) return;
  const own = e.resultingClientId && await self.clients.get(e.resultingClientId).catch(() => null);
  for (const c of own ? [own] : await self.clients.matchAll({ type: 'window' })) c.postMessage({ version: v });
}
