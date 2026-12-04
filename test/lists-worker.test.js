// Lijstje samen bijhouden op de eigen server (Cloudflare KV). Uit zolang er geen KV-opslag "LISTS" is gekoppeld.
const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const { pathToFileURL } = require('url');

const APP = 'https://donay213-coder.github.io';
let n = 0;
function kv() {
  const m = new Map(), puts = [];
  return { m, puts, get: async (k, t) => { const v = m.get(k); return v == null ? null : (t === 'json' || (t && t.type === 'json') ? JSON.parse(v) : v); },
    put: async (k, v, o) => { puts.push({ k, o }); m.set(k, v); } };
}
async function setup(env) {
  const w = (await import(pathToFileURL(path.join(__dirname, '../worker/bol-worker.mjs')).href + '?l=' + ++n)).default;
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

test('zonder KV-opslag: uit (503), status zegt lists:false', async () => {
  const call = await setup({});
  assert.equal((await call('POST', '/lijst', { shop: 'Lidl', items: ITEMS, tomb: {} })).status, 503);
  assert.equal((await call('GET', '/status')).json.lists, false);
});

test('maken, ophalen, bijwerken met versie; botsing geeft de nieuwste terug', async () => {
  const store = kv(), call = await setup({ LISTS: store });
  assert.equal((await call('GET', '/status')).json.lists, true);
  const pre = await call('OPTIONS', '/lijst/x');
  assert.match(pre.headers.get('access-control-allow-methods'), /PUT/);
  assert.match(pre.headers.get('access-control-allow-headers'), /content-type/i);
  const c = await call('POST', '/lijst', { shop: 'Lidl', items: ITEMS, tomb: {} });
  assert.equal(c.status, 200);
  assert.match(c.json.id, /^[A-Za-z0-9_-]{22}$/);
  assert.equal(c.json.v, 1);
  assert.equal(store.puts[0].o.expirationTtl, 90 * 86400, '90 dagen na de laatste wijziging weg');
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
  const big = Array.from({ length: 400 }, (_, i) => ({ id: 'i' + i, name: 'x'.repeat(150), qty: 5000, done: 'ja', su: 1, pm: { AH: 1 }, evil: '<script>' }));
  const c = await call('POST', '/lijst', { shop: 'S'.repeat(200), items: big, tomb: { z: 1 } });
  const g = (await call('GET', '/lijst/' + c.json.id)).json;
  assert.equal(g.items.length, 300);
  assert.equal(g.items[0].name.length, 120);
  assert.equal(g.items[0].qty, 999);
  assert.equal(g.items[0].done, true);
  assert.equal(g.items[0].pm, undefined);
  assert.equal(g.items[0].evil, undefined);
  assert.equal(g.shop.length, 60);
  assert.equal((await call('POST', '/lijst', { shop: 'x', items: [{ id: 'a', name: 'y'.repeat(200000) }], tomb: {} })).status, 413, 'te groot');
  assert.equal((await call('GET', '/lijst/' + 'A'.repeat(22))).status, 404);
  assert.equal((await call('GET', '/lijst/kort')).status, 400);
  assert.equal((await call('POST', '/lijst', 'geen json')).status, 400);
  assert.equal((await call('POST', '/lijst', { shop: 'x', items: [], tomb: {} }, 'https://kwaad.example')).status, 403);
  assert.equal((await call('DELETE', '/lijst/' + c.json.id)).status, 405);
  assert.equal((await call('POST', '/ebay?q=melk')).status, 405, 'andere adressen blijven alleen GET');
});
