// Kassabonprijzen delen op de eigen server, zonder account: winkel, productnaam (en barcode) en prijs per stuk.
// Geen foto, geen naam, geen IP-adres in de opslag. Uit zolang er geen KV-opslag is gekoppeld (LISTS of PRICES).
const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const { pathToFileURL } = require('url');

const APP = 'https://donay213-coder.github.io';
let n = 0;
function kv() {
  const m = new Map(), puts = [];
  return { m, puts, get: async (k, t) => { const v = m.get(k); return v == null ? null : (t === 'json' || (t && t.type === 'json') ? JSON.parse(v) : v); },
    put: async (k, v, o) => { puts.push({ k, v, o }); m.set(k, v); } };
}
async function setup(env) {
  const w = (await import(pathToFileURL(path.join(__dirname, '../worker/bol-worker.mjs')).href + '?p=' + ++n)).default;
  globalThis.fetch = async () => { throw new Error('geen verzoek naar buiten verwacht'); };
  return async (method, p, body, ip = '203.0.113.7') => {
    const init = { method, headers: { Origin: APP, 'cf-connecting-ip': ip, ...(body ? { 'content-type': 'application/json' } : {}) } };
    if (body) init.body = typeof body === 'string' ? body : JSON.stringify(body);
    const res = await w.fetch(new Request('https://x.workers.dev' + p, init), env, { waitUntil() {} });
    const text = await res.text();
    return { status: res.status, json: text ? JSON.parse(text) : null, headers: res.headers };
  };
}
const today = new Date().toISOString().slice(0, 10), ago = (d) => new Date(Date.now() - d * 864e5).toISOString().slice(0, 10);
const BON = (items, extra = {}) => ({ shop: 'Vomar', date: today, items, ...extra });

test('zonder opslag: uit, status zegt prices:false', async () => {
  const call = await setup({});
  assert.equal((await call('POST', '/prijzen', BON([{ n: 'Calvé Pindakaas 350 g', p: 2.89 }]))).status, 503);
  assert.equal((await call('GET', '/prijzen')).status, 503);
  assert.equal((await call('GET', '/status')).json.prices, false);
});

test('insturen en ophalen; per winkel en product de middelste van de laatste 3 prijzen', async () => {
  const store = kv(), call = await setup({ LISTS: store });
  assert.equal((await call('GET', '/status')).json.prices, true);
  const pre = await call('OPTIONS', '/prijzen');
  assert.match(pre.headers.get('access-control-allow-methods'), /POST/);
  for (const [p, ip] of [[2.89, '1.1.1.1'], [2.99, '1.1.1.2'], [2.79, '1.1.1.3']]) {
    const r = await call('POST', '/prijzen', BON([{ n: 'Calvé Pindakaas 350 g', e: '8711200428953', p }, { n: 'Haribo Goudberen 250 g', p: 1.69 }]), ip);
    assert.equal(r.status, 200); assert.equal(r.json.n, 2);
  }
  const g = await call('GET', '/prijzen');
  assert.equal(g.status, 200);
  const calve = g.json.items.find((x) => x.e === '8711200428953');
  assert.deepStrictEqual({ s: calve.s, n: calve.n, p: calve.p, c: calve.c, d: calve.d }, { s: 'Vomar', n: 'Calvé Pindakaas 350 g', p: 2.89, c: 3, d: today });
  assert.match(g.headers.get('cache-control'), /max-age/);
  const all = [...store.m.values()].join(' ');
  assert.ok(!/1\.1\.1\.|203\.0\.113/.test(all), 'geen IP-adres in de opslag');
});

test('controle: onbekende winkel, oude of toekomstige datum, rare prijzen en lange namen', async () => {
  const call = await setup({ LISTS: kv() });
  assert.equal((await call('POST', '/prijzen', BON([{ n: 'Melk 1 l', p: 1.09 }], { shop: 'Nepwinkel' }))).status, 400);
  assert.equal((await call('POST', '/prijzen', BON([{ n: 'Melk 1 l', p: 1.09 }], { date: ago(40) }))).status, 400);
  assert.equal((await call('POST', '/prijzen', BON([{ n: 'Melk 1 l', p: 1.09 }], { date: ago(-3) }))).status, 400);
  assert.equal((await call('POST', '/prijzen', '{kapot')).status, 400);
  const r = await call('POST', '/prijzen', BON([{ n: 'Melk 1 l', p: 0 }, { n: 'Kaas', p: 900 }, { n: 'x'.repeat(120), p: 1 }, { n: 'Brood 800 g', p: 2.49 }]));
  assert.equal(r.status, 200); assert.equal(r.json.n, 1, 'alleen het geldige product');
});

test('maximaal 5 bonnen per dag per verbinding (zonder het adres te bewaren)', async () => {
  const store = kv(), call = await setup({ LISTS: store });
  for (let i = 0; i < 5; i++) assert.equal((await call('POST', '/prijzen', BON([{ n: 'Brood 800 g', p: 2.49 }]), '9.9.9.9')).status, 200);
  assert.equal((await call('POST', '/prijzen', BON([{ n: 'Brood 800 g', p: 2.49 }]), '9.9.9.9')).status, 429);
  assert.equal((await call('POST', '/prijzen', BON([{ n: 'Brood 800 g', p: 2.49 }]), '8.8.8.8')).status, 200);
  const rl = store.puts.filter((x) => x.k.startsWith('rl:'));
  assert.ok(rl.length && rl.every((x) => x.o && x.o.expirationTtl <= 86400 && !x.k.includes('9.9.9.9')), 'teller vervalt binnen een dag, sleutel zonder adres');
});

test('prijzen ouder dan 30 dagen tellen niet meer', async () => {
  const store = kv(), call = await setup({ LISTS: store });
  await call('POST', '/prijzen', BON([{ n: 'Brood 800 g', p: 2.49 }], { date: ago(29) }));
  const raw = JSON.parse(store.m.get('p:all'));
  for (const k of Object.keys(raw.items)) raw.items[k].r = raw.items[k].r.map(([p]) => [p, Math.floor((Date.now() - 31 * 864e5) / 864e5)]);
  store.m.set('p:all', JSON.stringify(raw));
  assert.equal((await call('GET', '/prijzen')).json.items.length, 0);
});

test('opslag onder de naam OPSLAG (uit wrangler.jsonc) zet lijstjes en kassabonprijzen aan', async () => {
  const store = kv(), call = await setup({ OPSLAG: store });
  const st = (await call('GET', '/status')).json;
  assert.equal(st.prices, true); assert.equal(st.lists, true);
  assert.equal((await call('POST', '/prijzen', BON([{ n: 'Calvé Pindakaas 350 g', p: 2.89 }]))).status, 200);
  assert.ok(store.puts.length > 0, 'bewaard in OPSLAG');
});
