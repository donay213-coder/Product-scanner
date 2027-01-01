// Aanbiedingen van PrijsProfeet via de eigen server: alleen voor onze app, 6 uur bewaard, met bron, en zonder gegevens van de gebruiker.
const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const { pathToFileURL } = require('url');
const P = require('../lib/prijsprofeet');
const APP = 'https://donay213-coder.github.io';
let n = 0;
async function setup(pp, env = {}) {
  const w = (await import(pathToFileURL(path.join(__dirname, '../worker/bol-worker.mjs')).href + '?a=' + ++n)).default, calls = [], stored = new Map(), pending = [];
  globalThis.caches = { default: { match: async (k) => { const r = stored.get(k.url || String(k)); return r ? r.clone() : undefined; }, put: async (k, r) => { stored.set(k.url || String(k), r.clone()); } } };
  globalThis.fetch = async (url, init = {}) => { calls.push({ u: new URL(String(url)), h: init.headers || {} }); return pp(); };
  const call = async (p, origin = APP) => { const res = await w.fetch(new Request('https://x.workers.dev' + p, { headers: { Origin: origin, 'cf-connecting-ip': '1.2.3.4' } }), env, { waitUntil: (x) => pending.push(x) }); await Promise.all(pending.splice(0)); const t = await res.text(); return { status: res.status, json: t ? JSON.parse(t) : null }; };
  return { call, calls, stored };
}
const J = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json' } });
const R = (o) => ({ product_id: 'plus_1', name: 'Calvé Pindakaas', brand: 'Calvé', ean: '8712100000000', price: 3.49, original_price: 4.99, quantity: '650 g', product_url: 'https://www.plus.nl/product/1', image_url: 'https://www.plus.nl/1.jpg', retailer: 'plus',
  is_promotional: true, promotion_status: 'active', promotion_type: 'percentage', promotional_keywords: ['30% korting'], valid_from: '2026-12-28', valid_until: '2027-01-03', valid_until_estimated: true, currency: 'EUR', score: 9, ...o });

test('vraagt alleen lopende aanbiedingen op, zonder gegevens van de gebruiker; antwoord klein en met bron', async () => {
  const { call, calls } = await setup(() => J({ total: 3, results: [R(), R({ promotion_status: 'upcoming' }), R({ name: null })] }));
  const r = await call('/acties?q=' + encodeURIComponent(' Calvé  pindakaas '));
  assert.strictEqual(r.status, 200);
  assert.strictEqual(calls[0].u.origin + calls[0].u.pathname, 'https://www.prijsprofeet.nl/api/v1/search');
  assert.deepStrictEqual(Object.fromEntries(calls[0].u.searchParams), { q: 'Calvé pindakaas', page_size: '100' });
  const sent = JSON.stringify(calls[0].h);
  assert.ok(!/1\.2\.3\.4|donay|github|x-api-key/i.test(sent), sent); assert.ok(!/bot|crawler|spider|slurp/i.test(sent), 'zulke namen weigert PrijsProfeet');
  assert.deepStrictEqual(r.json, { items: [{ r: 'plus', n: 'Calvé Pindakaas', b: 'Calvé', q: '650 g', e: '8712100000000', p: 3.49, o: 4.99, d: ['30% korting'], t: 'percentage', f: '2026-12-28', u: '2027-01-03', ue: true, url: 'https://www.plus.nl/product/1' }], source: 'PrijsProfeet', link: 'https://www.prijsprofeet.nl' });
  const o = P.parse(r.json)[0]; assert.deepStrictEqual([o.shop, o.price, o.guessed], ['Plus', 3.49, true], 'de app begrijpt het antwoord');
});

test('gewone prijs bij Albert Heijn en Jumbo gaat apart mee, ook van een aanbieding die nog komt (die zelf niet)', async () => {
  const J1 = 'https://www.jumbo.com/producten/coca-cola-zero-sugar-6-x-1,5-l-712419PAK', A1 = 'https://www.ah.nl/producten/product/wi67881/red-bull';
  const { call } = await setup(() => J({ results: [R({ retailer: 'jumbo', product_url: J1, price: 12.46, original_price: 14.95 }), R({ retailer: 'albert_heijn', product_url: A1, price: 5, original_price: 7.15, promotion_status: 'upcoming' }), R(), R({ retailer: 'jumbo', product_url: 'https://www.jumbo.com/', original_price: 3 }), R({ retailer: 'albert_heijn', product_url: A1 + '2', original_price: null }), null] }));
  const r = await call('/acties?q=cola');
  assert.deepStrictEqual(r.json.g, { 'jumbo|712419PAK': 14.95, 'ah|wi67881': 7.15 }); assert.strictEqual(r.json.items.length, 4, 'de komende aanbieding staat er niet tussen');
  const K = require('../lib/koopwizer'); assert.deepStrictEqual(Object.keys(r.json.g), [K.artOf('jumbo', J1), K.artOf('ah', A1)], 'zelfde artikel als in de app');
  assert.deepStrictEqual(P.regular(r.json), r.json.g);
});

test('zelfde vraag binnen 6 uur: uit de bewaarde antwoorden', async () => {
  const { call, calls, stored } = await setup(() => J({ results: [R()] }));
  await call('/acties?q=Melk'); await call('/acties?q=melk');
  assert.strictEqual(calls.length, 1);
  assert.strictEqual([...stored.values()][0].headers.get('cache-control'), 'max-age=21600');
});

test('sleutel (optioneel) gaat mee in de vraag en staat nooit in het antwoord', async () => {
  const { call, calls } = await setup(() => J({ results: [R()] }), { PRIJSPROFEET_KEY: 'geheim-123' }), r = await call('/acties?q=melk');
  assert.strictEqual(calls[0].h['x-api-key'], 'geheim-123'); assert.ok(!JSON.stringify(r.json).includes('geheim-123'));
});

test('niet voor andere websites, geen lege vraag en niet alles tegelijk (*)', async () => {
  const { call, calls } = await setup(() => J({ results: [] }));
  assert.strictEqual((await call('/acties?q=melk', 'https://andere.site')).status, 403);
  for (const q of ['', 'a', '*', '**', 'x'.repeat(101)]) assert.strictEqual((await call('/acties?q=' + encodeURIComponent(q))).status, 400, q);
  assert.strictEqual(calls.length, 0);
});

test('storing of te veel vragen: een nette fout, en niets bewaard', async () => {
  for (const [f, st] of [[() => J({}, 429), 429], [() => J({}, 503), 502], [() => J({ iets: 1 }), 502], [() => { throw new Error('weg'); }, 502]]) {
    const { call, stored } = await setup(f), r = await call('/acties?q=melk');
    assert.strictEqual(r.status, st); assert.match(r.json.error, /PrijsProfeet/); assert.strictEqual(stored.size, 0);
  }
});
