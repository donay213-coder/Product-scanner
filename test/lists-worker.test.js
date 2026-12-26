// Samen-lijstje op de eigen server (Cloudflare Worker). Elk lijstje heeft een eigen opslagvak (Durable Object, LIJSTEN) dat wijzigingen
// één voor één afhandelt; zonder die koppeling werkt de oude KV-opslag (LISTS) nog, en lijstjes daaruit worden overgenomen.
const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const { pathToFileURL } = require('url');
const Sync = require('../lib/sync.js');

const APP = 'https://donay213-coder.github.io';
let n = 0;
function kv() {
  const m = new Map(), puts = [];
  return { m, puts, get: async (k, t) => { const v = m.get(k); return v == null ? null : (t === 'json' || (t && t.type === 'json') ? JSON.parse(v) : v); },
    put: async (k, v, o) => { puts.push({ k, o }); m.set(k, v); }, delete: async (k) => { m.delete(k); } };
}
// Nagemaakte Durable Objects: één per naam, met trage opslag (zoals echt), zodat gelijktijdige verzoeken door elkaar lopen.
function vakken(Lijst) {
  const objs = new Map(), slow = () => new Promise((r) => setTimeout(r, Math.random() * 4));
  return { objs, idFromName: (name) => name, get: (id) => {
    if (!objs.has(id)) {
      const data = new Map(), o = { data, alarm: null };
      const storage = { get: async (k) => { await slow(); return data.has(k) ? structuredClone(data.get(k)) : undefined; }, put: async (k, v) => { const c = structuredClone(v); await slow(); data.set(k, c); },
        setAlarm: async (t) => { o.alarm = Number(t); }, deleteAll: async () => { data.clear(); o.alarm = null; } };
      o.obj = new Lijst({ storage }, {}); objs.set(id, o);
    }
    return { fetch: async (u, init) => { await slow(); return objs.get(id).obj.fetch(new Request(u, init)); } };
  } };
}
async function setup(env) {
  const mod = await import(pathToFileURL(path.join(__dirname, '../worker/bol-worker.mjs')).href + '?l=' + ++n), w = mod.default;
  if (env.LIJSTEN === true) env.LIJSTEN = vakken(mod.Lijst);
  globalThis.fetch = async () => { throw new Error('geen verzoek naar buiten verwacht'); };
  return async (method, p, body, origin = APP) => {
    const init = { method, headers: { Origin: origin, ...(body ? { 'content-type': 'application/json' } : {}) } };
    if (body) init.body = typeof body === 'string' ? body : JSON.stringify(body);
    const res = await w.fetch(new Request('https://x.workers.dev' + p, init), env, { waitUntil() {} });
    const text = await res.text();
    return { status: res.status, json: text ? JSON.parse(text) : null, headers: res.headers };
  };
}
const ITEMS = [{ id: 'a', name: 'Melk', qty: 2, done: false, su: 10 }];

test('zonder opslag: uit (503), status zegt lists:false', async () => {
  const call = await setup({});
  assert.equal((await call('POST', '/lijst', { shop: 'Lidl', items: ITEMS, tomb: {} })).status, 503);
  assert.equal((await call('GET', '/status')).json.lists, false);
});

for (const soort of ['Durable Object', 'KV']) test('maken, ophalen, bijwerken met versie; botsing geeft de nieuwste terug (' + soort + ')', async () => {
  const store = kv(), env = soort === 'KV' ? { LISTS: store } : { LIJSTEN: true, OPSLAG: store }, call = await setup(env);
  const st = (await call('GET', '/status')).json;
  assert.deepEqual([st.lists, st.live], [true, soort !== 'KV']);
  const pre = await call('OPTIONS', '/lijst/x');
  assert.match(pre.headers.get('access-control-allow-methods'), /PUT/);
  assert.match(pre.headers.get('access-control-allow-headers'), /content-type/i);
  const c = await call('POST', '/lijst', { shop: 'Lidl', items: ITEMS, tomb: {} });
  assert.equal(c.status, 200);
  assert.match(c.json.id, /^[A-Za-z0-9_-]{22}$/);
  assert.equal(c.json.v, 1);
  if (soort === 'KV') assert.equal(store.puts[0].o.expirationTtl, 90 * 86400, '90 dagen na de laatste wijziging weg');
  else { const o = env.LIJSTEN.objs.get(c.json.id); assert.ok(Math.abs(o.alarm - Date.now() - 90 * 86400e3) < 5000, '90 dagen na de laatste wijziging weg'); assert.equal(store.puts.length, 0, 'KV wordt niet meer gebruikt'); }
  const g = await call('GET', '/lijst/' + c.json.id);
  assert.deepEqual([g.json.v, g.json.shop, g.json.items[0].name], [1, 'Lidl', 'Melk']);
  assert.equal(g.headers.get('cache-control'), 'no-store');
  const u = await call('PUT', '/lijst/' + c.json.id, { base: 1, shop: 'Lidl', items: [...ITEMS, { id: 'b', name: 'Brood', qty: 1, done: true, su: 20 }], tomb: {} });
  assert.deepEqual(u.json, { v: 2 });
  const late = await call('PUT', '/lijst/' + c.json.id, { base: 1, shop: 'Lidl', items: [], tomb: { a: 30 } });
  assert.equal(late.status, 409);
  assert.equal(late.json.v, 2);
  assert.equal(late.json.items.length, 2, 'de nieuwste staat zit erbij om samen te voegen');
});

test('netjes en klein: onbekende velden weg, grenzen, onbekende lijst, ongeldige id, andere website', async () => {
  const store = kv(), call = await setup({ LISTS: store });
  const big = Array.from({ length: 400 }, (_, i) => ({ id: 'i' + i, name: 'x'.repeat(150), qty: 5000, done: 'ja', su: 1, evil: '<script>' }));
  const c = await call('POST', '/lijst', { shop: 'S'.repeat(200), items: big, tomb: { z: 1 } });
  const g = (await call('GET', '/lijst/' + c.json.id)).json;
  assert.equal(g.items.length, 300);
  assert.equal(g.items[0].name.length, 120);
  assert.equal(g.items[0].qty, 999);
  assert.equal(g.items[0].done, true);
  assert.equal(g.items[0].evil, undefined);
  assert.equal(g.shop.length, 60);
  assert.equal((await call('POST', '/lijst', { shop: 'x', items: [{ id: 'a', name: 'y'.repeat(600000) }], tomb: {} })).status, 413, 'te groot');
  assert.equal((await call('GET', '/lijst/' + 'A'.repeat(22))).status, 404);
  assert.equal((await call('GET', '/lijst/kort')).status, 400);
  assert.equal((await call('POST', '/lijst', 'geen json')).status, 400);
  assert.equal((await call('POST', '/lijst', { shop: 'x', items: [], tomb: {} }, 'https://kwaad.example')).status, 403);
  assert.equal((await call('PATCH', '/lijst/' + c.json.id)).status, 405);
  assert.equal((await call('DELETE', '/lijst')).status, 405);
  assert.equal((await call('POST', '/ebay?q=melk')).status, 405, 'andere adressen blijven alleen GET');
});

test('tien telefoons slaan op precies hetzelfde moment op: één lukt, negen krijgen de nieuwste stand', async () => {
  const call = await setup({ LIJSTEN: true, OPSLAG: kv() });
  const { id } = (await call('POST', '/lijst', { name: 'Huis', mu: 1, items: [], tomb: {} })).json;
  const all = await Promise.all(Array.from({ length: 10 }, (_, i) => call('PUT', '/lijst/' + id, { base: 1, name: 'Huis', mu: 1, items: [{ id: 'i' + i, name: 'P' + i, qty: 1, su: 5 }], tomb: {} })));
  assert.equal(all.filter((r) => r.status === 200).length, 1);
  const late = all.filter((r) => r.status === 409);
  assert.equal(late.length, 9);
  assert.ok(late.every((r) => r.json.v === 2 && r.json.items.length === 1));
});

test('tien telefoons, elk één product, samenvoegen en opnieuw: alles staat op de server', async () => {
  const call = await setup({ LIJSTEN: true });
  const { id } = (await call('POST', '/lijst', { name: 'Huis', mu: 1, items: [], tomb: {} })).json;
  await Promise.all(Array.from({ length: 10 }, async (_, i) => {
    let doc = Sync.norm({ name: 'Huis', mu: 1, items: [{ id: 'i' + i, name: 'P' + i, su: 5 }] }), v = 1;
    for (;;) {
      const r = await call('PUT', '/lijst/' + id, { base: v, ...doc });
      if (r.status === 200) return;
      assert.equal(r.status, 409);
      doc = Sync.merge(doc, Sync.norm(r.json), 100); v = r.json.v;
    }
  }));
  const g = (await call('GET', '/lijst/' + id)).json;
  assert.deepEqual([g.v, g.items.length], [11, 10]);
});

test('lijstje uit de oude KV-opslag: overgenomen bij ophalen of bijwerken, daarna telt alleen het nieuwe vak', async () => {
  const store = kv(), call = await setup({ LIJSTEN: true, OPSLAG: store });
  const old = { v: 7, t: 1, shop: 'Lidl', items: [{ ...ITEMS[0], price: 1.05 }], tomb: { z: 3 } };
  store.m.set('l:' + 'A'.repeat(22), JSON.stringify(old)); store.m.set('l:' + 'B'.repeat(22), JSON.stringify(old));
  const g = await call('GET', '/lijst/' + 'A'.repeat(22));
  assert.deepEqual([g.status, g.json.v, g.json.shop, g.json.items[0].price, g.json.tomb], [200, 7, 'Lidl', 1.05, { z: 3 }]);
  assert.deepEqual((await call('PUT', '/lijst/' + 'B'.repeat(22), { base: 7, shop: 'Lidl', items: [], tomb: {} })).json, { v: 8 });
  store.m.clear();
  assert.equal((await call('GET', '/lijst/' + 'A'.repeat(22))).json.v, 7);
  assert.equal((await call('GET', '/lijst/' + 'B'.repeat(22))).json.v, 8);
});

test('nieuwe link: de oude stopt voor iedereen, ook als de oude opslag hem nog kent', async () => {
  for (const env of [{ LIJSTEN: true, OPSLAG: kv() }, { LISTS: kv() }]) {
    const store = env.OPSLAG || env.LISTS, call = await setup(env), id = 'C'.repeat(22), old = JSON.stringify({ v: 2, shop: 'Lidl', items: ITEMS, tomb: {} });
    store.m.set('l:' + id, old);
    const d = await call('DELETE', '/lijst/' + id);
    assert.equal(d.status, 200);
    assert.match(d.headers.get('access-control-allow-methods'), /DELETE/);
    assert.equal(store.m.has('l:' + id), false);
    if (env.OPSLAG) store.m.set('l:' + id, old); // KV is niet overal meteen bijgewerkt
    assert.equal((await call('GET', '/lijst/' + id)).status, 404);
    assert.equal((await call('PUT', '/lijst/' + id, { base: 2, items: ITEMS, tomb: {} })).status, 404);
  }
});

test('90 dagen niets gewijzigd: het vak wist zichzelf', async () => {
  const env = { LIJSTEN: true }, call = await setup(env);
  const { id } = (await call('POST', '/lijst', { name: 'Huis', mu: 1, items: ITEMS, tomb: {} })).json, o = env.LIJSTEN.objs.get(id);
  await o.obj.alarm();
  assert.equal(o.data.size, 0);
  assert.equal((await call('GET', '/lijst/' + id)).status, 404);
});

test('opslag doet het even niet: nette fout (de app probeert het later opnieuw), geen verloren wijziging', async () => {
  const env = { LIJSTEN: true }, call = await setup(env);
  const { id } = (await call('POST', '/lijst', { name: 'Huis', mu: 1, items: ITEMS, tomb: {} })).json;
  const { get } = env.LIJSTEN; env.LIJSTEN.get = () => ({ fetch: async () => { throw new Error('daglimiet'); } });
  const r = await call('GET', '/lijst/' + id);
  assert.equal(r.status, 502);
  assert.equal(r.headers.get('access-control-allow-origin'), APP);
  assert.ok(!r.json.disabled);
  env.LIJSTEN.get = get;
  assert.equal((await call('GET', '/lijst/' + id)).status, 200);
});

test('app en server maken een product precies even klein (anders blijft de app sturen)', async () => {
  const call = await setup({ LIJSTEN: true });
  const wild = [
    { id: 'a', name: 'Melk', qty: 2.6, done: 1, dw: 'n'.repeat(40), dk: 'k'.repeat(40), bon: 'ja', su: 10.9, du: '20', ean: 8710000000001, q: 'melk', img: 'https://e/x.jpg', pin: 'Lidl' },
    { id: 'b', name: 'Brood', qty: 'x', dw: 'weg', cs: 'Lidl', cw: '', ck: 'k1', cu: 4, pm: { Lidl: 1.234, AH: 0, Jumbo: 'x', Dirk: 99999, ...Object.fromEntries(Array.from({ length: 30 }, (_, i) => ['W' + i, i + 0.5])) }, pu: 9 },
    { id: 'c'.repeat(60), name: 'z'.repeat(300), img: 'http://onveilig', cw: 'zonder winkel', su: -5 }, { id: 'd' }, null, 'tekst', { id: 'a', name: 'dubbel' }, { id: 'e', name: '<b>Eieren</b> "10"', su: 3 },
  ];
  const doc = { name: 'g'.repeat(80), n: 7, mu: 12.5, items: wild, tomb: { x: 5, y: 'nee', ['t'.repeat(60)]: 9 } };
  const { id } = (await call('POST', '/lijst', doc)).json, server = (await call('GET', '/lijst/' + id)).json;
  assert.ok(Sync.same(Sync.norm(server), Sync.norm(doc)));
  const again = (await call('POST', '/lijst', Sync.norm(doc))).json.id;
  assert.ok(Sync.same(Sync.norm((await call('GET', '/lijst/' + again)).json), Sync.norm(doc)), 'ook wat de app zelf stuurt');
});
