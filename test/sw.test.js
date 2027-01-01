// Service worker: app en scanner (ZXing) offline beschikbaar; bewaarde supermarktprijzen blijven bij een nieuwe versie bestaan.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs'), path = require('path'), vm = require('vm');
function load() {
  const L = {}, caches = {}, deleted = [];
  const cacheObj = (n) => (caches[n] = caches[n] || { store: new Map(), async addAll() {}, async put(k, r) { this.store.set(String(k.url || k), r); }, async match(k) { return this.store.get(String(k.url || k)); } });
  const self = { addEventListener: (t, f) => { L[t] = f; }, skipWaiting() {}, clients: { claim() {} } };
  const ctx = { self, URL, location: { origin: 'https://app.test' }, caches: { open: async (n) => cacheObj(n), keys: async () => Object.keys(caches), delete: async (n) => { deleted.push(n); delete caches[n]; }, match: async () => undefined },
    fetch: async (r) => ({ ok: true, clone() { return this; }, from: 'net', url: String(r.url || r) }), Promise, Request: function (url, o) { this.url = String(url.url || url); Object.assign(this, o); }, Response: { error: () => ({ from: 'fout' }) } };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../public/sw.js'), 'utf8'), ctx);
  return { L, caches, deleted, cacheObj, self, ctx };
}
test('nieuwe versie: oude app-cache weg, bewaarde prijzen (cjb) en scanner (lib) blijven', async () => {
  const s = load();
  s.cacheObj('prijsscanner-v0'); s.cacheObj('cjb'); s.cacheObj('lib');
  let p; s.L.activate({ waitUntil: (x) => { p = x; } }); await p;
  assert.deepStrictEqual(s.deleted, ['prijsscanner-v0']);
});
test('scanner-bibliotheek: eerst uit de cache, anders ophalen en bewaren', async () => {
  const s = load();
  const req = { method: 'GET', url: 'https://unpkg.com/@zxing/library@0.21.3/umd/index.min.js' };
  let res; s.L.fetch({ request: req, respondWith: (x) => { res = x; } });
  const r1 = await res; assert.strictEqual(r1.from, 'net');
  await new Promise((r) => setTimeout(r, 5));
  assert.ok(s.caches.lib && s.caches.lib.store.size === 1, 'bewaard');
  s.caches.lib.store.set(req.url, { from: 'cache' });
  s.L.fetch({ request: req, respondWith: (x) => { res = x; } });
  assert.strictEqual((await res).from, 'cache');
  let other = 'niet'; s.L.fetch({ request: { method: 'GET', url: 'https://evil.test/x.js' }, respondWith: () => { other = 'wel'; } });
  assert.strictEqual(other, 'niet', 'andere sites gaan gewoon naar internet');
});

// De app zelf: meteen vanaf de telefoon, de nieuwste versie op de achtergrond.
function openen(net) {
  const s = load(), said = [], page = (v) => ({ ok: true, v, clone() { return this; }, text: async () => `window.APP_VERSION="${v}";` });
  s.self.clients.get = async () => ({ postMessage: (m) => said.push(m) }); s.ctx.fetch = async () => net(page);
  const open = async (mode = 'navigate', url = 'https://app.test/p/') => { let res, rest = []; s.L.fetch({ request: { method: 'GET', url, mode }, resultingClientId: 'a', respondWith: (x) => { res = x; }, waitUntil: (x) => rest.push(x) }); const r = await res.catch((e) => ({ fout: e.message })); await Promise.all(rest); return r; };
  return { s, said, page, open, bewaard: () => s.cacheObj('prijsscanner-v2').store.get('./') };
}
test('openen: eerst de bewaarde app, dan stil de nieuwe versie, met een seintje', async () => {
  let t; t = openen((page) => page('nieuw')); t.s.cacheObj('prijsscanner-v2').store.set('./', t.page('oud'));
  assert.strictEqual((await t.open()).v, 'oud', 'meteen de bewaarde app');
  assert.strictEqual(t.bewaard().v, 'nieuw', 'de nieuwe staat klaar');
  assert.deepStrictEqual(JSON.parse(JSON.stringify(t.said)), [{ version: 'nieuw' }]);
  assert.strictEqual((await t.open('navigate', 'https://app.test/p/index.html?x=1')).v, 'nieuw', 'hoe je hem ook opent');
  assert.strictEqual(t.said.length, 1, 'zelfde versie: geen seintje');
});
test('openen: de eerste keer van internet, zonder internet de bewaarde app, een foutpagina nooit bewaren', async () => {
  let t = openen((page) => page('een')); assert.strictEqual((await t.open()).v, 'een'); assert.strictEqual(t.bewaard().v, 'een');
  t = openen(() => { throw new Error('geen internet'); }); t.s.cacheObj('prijsscanner-v2').store.set('./', t.page('oud'));
  assert.strictEqual((await t.open()).v, 'oud'); assert.strictEqual((await t.open('cors')).v, 'oud', 'ook als de app zelf vraagt');
  t = openen((page) => ({ ...page('stuk'), ok: false })); t.s.cacheObj('prijsscanner-v2').store.set('./', t.page('oud'));
  await t.open(); assert.strictEqual(t.bewaard().v, 'oud');
});
test('vraagt de app zelf of er een nieuwe versie is, dan komt die van internet', async () => {
  const t = openen((page) => page('nieuw')); t.s.cacheObj('prijsscanner-v2').store.set('./', t.page('oud'));
  assert.strictEqual((await t.open('cors')).v, 'nieuw'); assert.strictEqual(t.bewaard().v, 'nieuw', 'Vernieuwen opent daarna de nieuwe');
});
