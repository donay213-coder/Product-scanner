// Tankprijzen in Duitsland op de eigen server: officiële gegevens van de Markttransparenzstelle via Tankerkönig (CC BY 4.0).
// De sleutel blijft op de server; per buurt (afgerond op ~1 km) 5 minuten bewaard; hooguit één echte opvraging per minuut.
const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const { pathToFileURL } = require('url');

const APP = 'https://donay213-coder.github.io';
const KEY = { TANKERKOENIG_KEY: '00000000-1111-2222-3333-444444444444' };
let n = 0;
async function setup({ env = KEY, tk } = {}) {
  const w = (await import(pathToFileURL(path.join(__dirname, '../worker/bol-worker.mjs')).href + '?t=' + ++n)).default;
  const calls = [], stored = new Map();
  globalThis.caches = { default: {
    match: async (k) => { const r = stored.get(k.url || String(k)); return r ? r.clone() : undefined; },
    put: async (k, r) => { stored.set(k.url || String(k), r.clone()); },
  } };
  globalThis.fetch = async (url, init = {}) => { calls.push(String(url)); return tk(new URL(String(url))); };
  const pending = [];
  const call = async (p) => {
    const res = await w.fetch(new Request('https://x.workers.dev' + p, { headers: { Origin: APP } }), env, { waitUntil: (x) => pending.push(x) });
    await Promise.all(pending.splice(0));
    const text = await res.text();
    return { status: res.status, json: text ? JSON.parse(text) : null };
  };
  return { call, calls, stored };
}
const J = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json' } });
const ST = (o) => ({ id: o.id, name: o.name || 'Tankstelle', brand: o.brand || 'ARAL', street: 'Hauptstr.', houseNumber: '1', postCode: 10115, place: 'Berlin', lat: 52.53, lng: 13.38, dist: o.dist || 1.2, price: o.price, isOpen: o.open !== false });

test('zonder sleutel: uit, geen verzoek naar buiten', async () => {
  const { call, calls } = await setup({ env: {}, tk: () => J({}) });
  const r = await call('/tank?lat=52.52&lng=13.40&type=e5');
  assert.deepStrictEqual(r.json, { stations: [], disabled: true });
  assert.strictEqual(calls.length, 0);
});

test('alleen in Duitsland en alleen E5, E10 of diesel', async () => {
  const { call } = await setup({ tk: () => J({ ok: true, stations: [] }) });
  assert.strictEqual((await call('/tank?lat=52.37&lng=4.89&type=e5')).status, 400, 'Amsterdam valt buiten Duitsland');
  assert.strictEqual((await call('/tank?lat=52.52&lng=13.40&type=lpg')).status, 400);
  assert.strictEqual((await call('/tank?lat=abc&lng=13.40&type=e5')).status, 400);
});

test('prijzen goedkoopste eerst, met adres en bronvermelding; locatie afgerond op ~1 km', async () => {
  const { call, calls } = await setup({ tk: (u) => J({ ok: true, license: 'CC BY 4.0', data: 'MTS-K', status: 'ok', stations: [ST({ id: 'a', price: 1.729 }), ST({ id: 'b', price: 1.759, brand: 'JET', open: false })] }) });
  const r = await call('/tank?lat=52.52345&lng=13.40456&type=diesel');
  assert.strictEqual(r.status, 200);
  const u = new URL(calls[0]);
  assert.strictEqual(u.origin + u.pathname, 'https://creativecommons.tankerkoenig.de/json/list.php');
  assert.deepStrictEqual([u.searchParams.get('lat'), u.searchParams.get('lng'), u.searchParams.get('rad'), u.searchParams.get('sort'), u.searchParams.get('type')], ['52.52', '13.4', '5', 'price', 'diesel']);
  assert.deepStrictEqual(r.json.stations.map((s) => [s.brand, s.price, s.open]), [['ARAL', 1.729, true], ['JET', 1.759, false]]);
  assert.strictEqual(r.json.stations[0].address, 'Hauptstr. 1, 10115 Berlin');
  assert.match(r.json.source, /Markttransparenzstelle/); assert.match(r.json.source, /Tankerkönig/); assert.strictEqual(r.json.license, 'CC BY 4.0');
  assert.ok(!JSON.stringify(r.json).includes(KEY.TANKERKOENIG_KEY), 'sleutel nooit in het antwoord');
});

test('zelfde buurt binnen 5 minuten uit de bewaarde gegevens; andere buurt binnen een minuut: even wachten', async () => {
  const { call, calls } = await setup({ tk: () => J({ ok: true, stations: [ST({ id: 'a', price: 1.8 })] }) });
  await call('/tank?lat=52.521&lng=13.401&type=e5');
  const again = await call('/tank?lat=52.522&lng=13.402&type=e5');
  assert.strictEqual(again.status, 200); assert.strictEqual(calls.length, 1, 'tweede keer bewaard (zelfde afgeronde buurt)');
  const other = await call('/tank?lat=48.14&lng=11.58&type=e5');
  assert.strictEqual(other.status, 429, 'hooguit één echte opvraging per minuut');
  assert.match(other.json.error, /minuut/);
  assert.strictEqual(calls.length, 1);
});

test('fout van de bron: duidelijke melding zonder sleutel', async () => {
  const { call } = await setup({ tk: () => J({ ok: false, message: 'apikey nicht gefunden: 00000000-1111-2222-3333-444444444444' }) });
  const r = await call('/tank?lat=52.52&lng=13.40&type=e5');
  assert.strictEqual(r.status, 502);
  assert.ok(!JSON.stringify(r.json).includes(KEY.TANKERKOENIG_KEY));
});

test('status meldt of tankprijzen aan staan (zonder opvraging bij de bron)', async () => {
  const { call, calls } = await setup({ tk: () => J({}) });
  const r = await call('/status');
  assert.strictEqual(r.json.tank, true);
  assert.ok(!calls.some((u) => u.includes('tankerkoenig')));
});
