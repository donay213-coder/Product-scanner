// Service worker: app en scanner (ZXing) offline beschikbaar; bewaarde supermarktprijzen blijven bij een nieuwe versie bestaan.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs'), path = require('path'), vm = require('vm');
function load() {
  const L = {}, caches = {}, deleted = [];
  const cacheObj = (n) => (caches[n] = caches[n] || { store: new Map(), async addAll() {}, async put(k, r) { this.store.set(String(k.url || k), r); }, async match(k) { return this.store.get(String(k.url || k)); } });
  const self = { addEventListener: (t, f) => { L[t] = f; }, skipWaiting() {}, clients: { claim() {} } };
  const ctx = { self, URL, location: { origin: 'https://app.test' }, caches: { open: async (n) => cacheObj(n), keys: async () => Object.keys(caches), delete: async (n) => { deleted.push(n); delete caches[n]; }, match: async () => undefined },
    fetch: async (r) => ({ ok: true, clone() { return this; }, from: 'net', url: String(r.url || r) }), Promise };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../public/sw.js'), 'utf8'), ctx);
  return { L, caches, deleted, cacheObj };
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
