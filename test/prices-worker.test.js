// Gedeelde prijzen op de eigen server, zonder account: wat mensen in de winkel zien. De prijs die de meesten noemen wint,
// vanaf drie mensen. Geen naam en geen IP-adres in de opslag; uit zolang het opslagvak er niet is.
const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const { pathToFileURL } = require('url');
const box = require('./vak');
const load = (f) => import(pathToFileURL(path.join(__dirname, '../worker/' + f)).href);

const APP = 'https://donay213-coder.github.io', DMS = 864e5, today = () => Math.floor(Date.now() / DMS);
const iso = (d = 0) => new Date(Date.now() + d * DMS).toISOString().slice(0, 10);
const code = (i) => require('crypto').createHash('sha256').update('telefoon ' + i).digest('hex').slice(0, 16);
async function setup(aan = true) {
  const { default: w, Prijzen } = await load('index.mjs'), ns = box(Prijzen), env = aan ? { PRIJZEN: ns } : {};
  globalThis.fetch = async () => { throw new Error('geen verzoek naar buiten verwacht'); };
  const call = async (method, body, ip = '203.0.113.7', p = '/prijzen') => {
    const init = { method, headers: { Origin: APP, 'cf-connecting-ip': ip, ...(body ? { 'content-type': 'application/json' } : {}) }, ...(body ? { body: typeof body === 'string' ? body : JSON.stringify(body) } : {}) };
    const res = await w.fetch(new Request('https://x.workers.dev' + p, init), env, { waitUntil() {} }), text = await res.text();
    return { status: res.status, json: text ? JSON.parse(text) : null, headers: res.headers };
  };
  let n = 0;
  // n mensen, elk met een eigen telefoon en verbinding
  const mensen = async (aantal, x) => { for (let i = 0; i < aantal; i++) { const k = n++; assert.equal((await call('POST', { items: [{ ...x, v: code(k) }] }, `10.0.${k >> 8}.${k & 255}`)).status, 200); } };
  return { call, mensen, ns };
}
const APPEL = { s: 'Jumbo', a: 'jumbo|123456STK', w: 2.9 };

test('zonder opslagvak: uit, en de status zegt dat ook', async () => {
  const { call } = await setup(false);
  assert.equal((await call('GET')).status, 503);
  assert.equal((await call('POST', { items: [{ ...APPEL, p: 2.69, v: code(1) }] })).status, 503);
  assert.equal((await call('GET', null, '1.1.1.1', '/status')).json.prices, false);
  const { call: wel } = await setup(); assert.equal((await wel('GET', null, '1.1.1.1', '/status')).json.prices, true);
});

test('het voorbeeld: 20 mensen zeggen dat € 2,90 niet klopt, 16 noemen € 2,69 en 4 iets anders', async () => {
  const { call, mensen } = await setup();
  assert.deepStrictEqual((await call('GET')).json, { fix: [], items: [] });
  await mensen(16, { ...APPEL, p: 2.69 }); await mensen(4, { ...APPEL, p: 2.79 });
  const r = await call('GET');
  assert.deepStrictEqual(r.json.fix, [{ a: APPEL.a, w: 2.9, p: 2.69, c: 16, t: 20, ok: 1, d: iso() }]);
  assert.match(r.headers.get('cache-control'), /max-age/);
});

test('één of twee mensen: wel te zien, maar nog niet zeker; drie is genoeg', async () => {
  const { call, mensen } = await setup(), uit = async () => (await call('GET')).json.fix[0];
  await mensen(1, { ...APPEL, p: 2.69 }); assert.deepStrictEqual([(await uit()).c, (await uit()).ok], [1, undefined]);
  await mensen(1, { ...APPEL, p: 2.69 }); assert.equal((await uit()).ok, undefined);
  await mensen(1, { ...APPEL, p: 2.69 }); assert.deepStrictEqual([(await uit()).c, (await uit()).ok], [3, 1]);
});

test('even vaak twee prijzen: geen van beide wint', async () => {
  const { call, mensen } = await setup();
  await mensen(10, { ...APPEL, p: 2.69 }); await mensen(10, { ...APPEL, p: 2.79 });
  const o = (await call('GET')).json.fix[0]; assert.equal(o.ok, undefined); assert.equal(o.tie, 1); assert.equal(o.t, 20);
});

test('een andere prijs van de bron is een nieuwe telling', async () => {
  const { call, mensen } = await setup();
  await mensen(3, { ...APPEL, p: 2.69 }); await mensen(1, { ...APPEL, w: 2.8, p: 2.69 });
  const f = (await call('GET')).json.fix; assert.deepStrictEqual(f.map((x) => [x.w, x.c, !!x.ok]).sort(), [[2.8, 1, false], [2.9, 3, true]]);
});

test('één telefoon telt één keer: een nieuwe melding vervangt de oude, en weghalen kan', async () => {
  const { call } = await setup(), meld = (p) => call('POST', { items: [{ ...APPEL, p, v: code(5) }] });
  await meld(2.69); await meld(2.69); await meld(2.79);
  assert.deepStrictEqual((await call('GET')).json.fix.map((x) => [x.p, x.c, x.t]), [[2.79, 1, 1]]);
  assert.equal((await meld(0)).json.n, 1); assert.deepStrictEqual((await call('GET')).json.fix, []);
  assert.equal((await meld(2.69)).json.n, 1, 'daarna mag je weer'); assert.equal((await meld(0)).json.n, 1); assert.equal((await meld(0)).json.n, 0, 'niets om weg te halen');
});

test('zonder bron: op barcode of naam, meteen te zien', async () => {
  const { call, mensen } = await setup();
  await mensen(1, { s: 'lidl', n: 'Calvé Pindakaas 350 g', e: '8711200428953', p: 2.89 }); await mensen(2, { s: 'Lidl', n: 'Calve pindakaas', e: '8711200428953', p: 2.89 });
  await mensen(1, { s: 'Plus', n: 'Elstar  Appels', p: 2.69, u: 'kg' });
  const i = (await call('GET')).json.items; assert.equal(i.length, 2);
  assert.deepStrictEqual(i[0], { s: 'Lidl', n: 'Calvé Pindakaas 350 g', e: '8711200428953', p: 2.89, c: 3, t: 3, ok: 1, d: iso() });
  assert.deepStrictEqual(i[1], { s: 'Plus', n: 'Elstar Appels', p: 2.69, c: 1, t: 1, u: 'kg', d: iso() });
});

test('per kilo en per stuk zijn twee verschillende prijzen', async () => {
  const { call, mensen } = await setup();
  await mensen(3, { ...APPEL, p: 2.69, u: 'kg' }); await mensen(2, { ...APPEL, p: 2.69, u: 'st' });
  const o = (await call('GET')).json.fix[0]; assert.deepStrictEqual([o.u, o.c, o.t, o.ok], ['kg', 3, 5, 1]);
});

test('controle: onbekende winkel, rare prijs, geen code, oude dag', async () => {
  const { call } = await setup(), een = async (x) => (await call('POST', { items: [{ ...APPEL, p: 2.69, v: code(1), ...x }] })).status;
  for (const x of [{ s: 'Nepwinkel' }, { p: 900 }, { p: 0.01 }, { p: 'x' }, { p: null }, { v: 'kort' }, { v: '' }, { a: 'jumbo|<script>' }, { w: 0 }, { w: -1 }, { d: iso(-31) }, { d: iso(2) }, { d: 'gisteren' }, { x: iso(-1) }, { x: iso(90) }, { a: '', n: 'x' }, { a: '', n: 'y'.repeat(90) }]) assert.equal(await een(x), 400, JSON.stringify(x));
  assert.equal(await een({}), 200);
  assert.equal((await call('POST', '{kapot')).status, 400);
  assert.equal((await call('POST', { items: 'x' })).status, 400);
  assert.equal((await call('POST', 'x'.repeat(70000))).status, 413);
  assert.equal((await call('DELETE')).status, 405);
  assert.match((await call('OPTIONS')).headers.get('access-control-allow-methods'), /POST/);
});

test('misbruik: één verbinding telt hooguit twee keer mee bij een product, en heeft een grens per dag', async () => {
  const { call, ns } = await setup(); let n = 0;
  for (let i = 0; i < 8; i++) { ns.sleep(); n += (await call('POST', { items: [{ ...APPEL, p: 2.69, v: code(i) }] }, '9.9.9.9')).json.n; } // ook als het vak tussendoor slaapt
  assert.equal(n, 2); assert.equal((await call('GET')).json.fix[0].ok, undefined, 'alleen lukt het dus niet');
  const veel = (k) => Array.from({ length: 80 }, (_, i) => ({ s: 'Dirk', n: `Product ${k} ${i}`, p: 1, v: code(1) }));
  const st = []; for (let k = 0; k < 7; k++) st.push((await call('POST', { items: veel(k) }, '8.8.8.8')).status);
  assert.deepStrictEqual(st, [200, 200, 200, 200, 200, 429, 429]);
  const v6 = async (ip) => (await call('POST', { items: [{ s: 'Dirk', n: 'Brood 800 g', p: 2.49, v: code(ip.length + Number(ip.slice(-1))) }] }, ip)).json.n;
  assert.deepStrictEqual([await v6('2001:db8:1:2::1'), await v6('2001:db8:1:2::2'), await v6('2001:db8:1:2::3')], [1, 1, 0], 'IPv6: zelfde netwerk is één verbinding');
});

test('bewaard: geen IP-adres, en de tellers zijn na een nacht weg', async () => {
  const { call, mensen, ns } = await setup(); await mensen(3, { ...APPEL, p: 2.69 });
  assert.ok(!/10\.0\.0/.test(JSON.stringify([...ns.m])), 'geen adres'); assert.ok([...ns.m.keys()].some((k) => k.startsWith('t:')) && ns.m.has('zout'));
  assert.ok(ns.storage.at > Date.now() && ns.storage.at < Date.now() + 1.1 * DMS, 'wekker voor vannacht');
  ns.sleep(); await ns.wake().alarm();
  assert.ok(![...ns.m.keys()].some((k) => k.startsWith('t:') || k === 'zout'), 'tellers gewist'); assert.equal((await call('GET')).json.fix[0].c, 3, 'de meldingen blijven');
});

test('na het slapen telt de server gewoon verder', async () => {
  const { call, mensen, ns } = await setup();
  for (let i = 0; i < 4; i++) { await mensen(1, { ...APPEL, p: 2.69 }); ns.sleep(); }
  assert.deepStrictEqual((await call('GET')).json.fix.map((x) => x.c), [4]); assert.equal([...ns.m.keys()].filter((k) => k.startsWith('m:')).length, 1);
});

test('tegelijk melden: niemand valt weg, ook niet na het slapen', async () => {
  const { call, ns } = await setup();
  await Promise.all(Array.from({ length: 25 }, (_, i) => call('POST', { items: [{ ...APPEL, p: 2.69, v: code(i) }] }, `172.16.0.${i}`)));
  assert.equal((await call('GET')).json.fix[0].c, 25); ns.sleep(); assert.equal((await call('GET')).json.fix[0].c, 25);
  await Promise.all([1, 2, 3, 4].map((i) => call('POST', { items: [{ ...APPEL, a: 'jumbo|9STK', p: 2.69, v: code(i) }] }, '7.7.7.7')));
  assert.equal((await call('GET')).json.fix.find((x) => x.a === 'jumbo|9STK').c, 2, 'ook tegelijk hooguit twee per verbinding');
});

test('tellen: aanbieding stopt vanzelf, vreemde prijs vraagt meer mensen, oude meldingen maken plaats', async () => {
  const { tally } = await load('prijzen.mjs'), T = today(), v = (n, p, d = T, x = 0, u = '') => Array.from({ length: n }, (_, i) => [code(p * 100 + i), p, d, u, x]);
  assert.equal(tally([], 290, T), null);
  assert.deepStrictEqual([tally(v(3, 199, T, T + 3), 290, T).x, tally(v(3, 199, T, T + 3), 290, T + 3).ok, tally(v(3, 199, T, T + 3), 290, T + 4)], [iso(3), 1, null], 'na de einddatum telt hij niet meer');
  assert.equal(tally([...v(3, 199, T, T + 3), ...v(1, 199)], 290, T).x, undefined, 'iemand zonder einddatum: geen einddatum');
  assert.equal(tally(v(5, 69), 290, T).ok, undefined, 'veel lager: vijf is niet genoeg'); assert.equal(tally(v(6, 69), 290, T).ok, 1);
  assert.equal(tally(v(5, 690), 290, T).ok, undefined); assert.equal(tally(v(3, 690), 0, T).ok, 1, 'zonder bron niets om mee te vergelijken');
  assert.equal(tally([...v(16, 269, T - 30), ...v(4, 279, T)], 0, T).p, 2.79, 'intussen duurder geworden');
  assert.equal(tally([...v(16, 269, T - 30), ...v(2, 279, T)], 0, T).p, 2.69, 'twee is nog te weinig');
  assert.equal(tally([...v(16, 269, T - 3), ...v(4, 279, T)], 0, T).p, 2.69, 'zelfde week: de meesten winnen');
  assert.equal(tally(v(3, 269, T - 200), 290, T).ok, 1, 'een melding blijft gelden zolang de bron niet verandert'); assert.equal(tally(v(3, 269, T - 366), 290, T), null, 'na een jaar opgeruimd');
});

test('een kwart lager zonder bekende aanbieding telt een week', async () => {
  const { call, mensen } = await setup();
  await mensen(3, { ...APPEL, p: 1.99 }); assert.equal((await call('GET')).json.fix[0].x, iso(7));
  await mensen(3, { ...APPEL, a: 'jumbo|2STK', p: 1.99, x: iso(2) }); assert.equal((await call('GET')).json.fix[1].x, iso(2), 'bekende aanbieding: tot de einddatum');
  await mensen(3, { ...APPEL, a: 'jumbo|3STK', p: 2.49 }); assert.equal((await call('GET')).json.fix[2].x, undefined, 'klein verschil: gewoon een andere prijs');
});

test('opruimen: wat niet meer telt verdwijnt uit de opslag', async () => {
  const { call, mensen, ns } = await setup(); await mensen(1, { ...APPEL, p: 2.69 }); await mensen(1, { s: 'Dirk', n: 'Brood 800 g', p: 2.49 });
  const k = 'm:' + APPEL.a + '~290', e = ns.m.get(k); assert.ok(e, [...ns.m.keys()].join()); e.r[0][2] = today() - 400; ns.sleep(); await ns.wake().alarm();
  assert.ok(!ns.m.has(k)); assert.deepStrictEqual((await call('GET')).json.fix, []); assert.equal((await call('GET')).json.items.length, 1);
});

test('opruimen: ook losse meldingen van een jaar oud gaan weg, en de wekker blijft elke nacht gaan zolang er iets staat', async () => {
  const mod = await load('prijzen.mjs'), ns = box(mod.Prijzen), key = 'm:' + APPEL.a + '~290';
  const oud = [code(1), 269, today() - 400, '', 0], op = [code(2), 199, today() - 20, '', today() - 3], nieuw = [code(3), 269, today() - 5, '', 0];
  ns.m.set(key, { s: 'Jumbo', n: '', a: APPEL.a, w: 290, r: [oud, op, nieuw] });
  await ns.wake().alarm();
  assert.deepStrictEqual(ns.m.get(key).r, [nieuw], 'alleen wat nog telt blijft staan');
  assert.ok(ns.storage.at > Date.now() && ns.storage.at < Date.now() + 1.1 * DMS, 'wekker voor de volgende nacht');
  ns.sleep(); ns.m.get(key).r[0][2] = today() - 365; ns.storage.at = 0;
  await ns.wake().alarm();
  assert.ok(!ns.m.has(key), 'na een jaar weg'); assert.strictEqual(ns.storage.at, 0, 'niets meer over: geen wekker nodig');
});
