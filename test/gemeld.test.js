// Gedeelde prijzen in de app: wat anderen in de winkel zagen, over de prijs van de bron heen of bij een winkel zonder bron.
const test = require('node:test');
const assert = require('node:assert');
const G = require('../lib/gemeld'), K = require('../lib/koopwizer'), M = require('../lib/match'), P = require('../lib/prijsprofeet'), B = require('../lib/backup');
const NU = Date.parse('2027-01-10T12:00:00Z'), DAG = '2027-01-10', URL_J = 'https://www.jumbo.com/producten/red-bull-4-x-250-ml-539078PAK', ART = 'jumbo|539078PAK';
const db = (fix = [], items = []) => G.parse({ fix, items }, NU);
const winkels = (p = 6.95, o = {}) => { const c = []; K.apply(c, [{ id: '1', n: 'Red Bull Energy Drink', b: 'Red Bull', s: '4 × 250 ml', o: [{ c: 'jumbo', p, at: NU - 36e5, u: URL_J, ...o }] }], { now: NU }); return c; };
const ene = { a: ART, w: 6.95, p: 7.15, c: 16, t: 20, ok: 1, d: DAG };

test('antwoord van de server: alleen bruikbare uitkomsten; iets anders telt niet', () => {
  assert.equal(G.parse(null, NU), null); assert.equal(G.parse({ error: 'x' }, NU), null); assert.equal(G.parse({ items: [] }, NU).items.length, 0, 'oudere server');
  const d = db([ene, { a: '', w: 1, p: 1, c: 1 }, { a: 'x|y', w: 0, p: 1, c: 1 }, { a: 'x|z', w: 1, p: 'x', c: 1 }, null], [{ s: 'Lidl', n: 'Melk 1 l', p: 1, c: 1 }, { s: '', n: 'x', p: 1, c: 1 }, null]);
  assert.deepStrictEqual(Object.keys(d.fix), [ART + '~695']); assert.equal(d.items.length, 1);
  assert.deepStrictEqual(G.valid({ t: 1, items: [] }), G.empty(), 'bewaard door een oudere app');
});

test('genoeg mensen: hun prijs geldt in de hele app, en weer die van de bron zodra die verandert', () => {
  const c = winkels(), it = c[0].items[0], zet = (o) => K.correct(c, { shared: db([ene]), today: DAG, ...o });
  zet(); assert.deepStrictEqual([it.p, it.src, it.seen, it.ok], [7.15, 6.95, 16, false]);
  zet(); assert.deepStrictEqual([it.p, it.src], [7.15, 6.95], 'twee keer doen kan geen kwaad');
  const r = M.findSame(c, M.buildQuery({ q: 'Red Bull Energy Drink 4 x 250 ml' }))[0];
  assert.deepStrictEqual([r.price, r.src, r.seen, r.unit.v], [7.15, 6.95, 16, 7.15]); assert.equal(K.unsure({ ...r, chain: 'jumbo' }), false, 'niet meer onzeker');
  const d = winkels(7.05); K.correct(d, { shared: db([ene]), today: DAG }); assert.deepStrictEqual([d[0].items[0].p, d[0].items[0].seen], [7.05, undefined]);
  zet({ shared: null }); assert.deepStrictEqual([it.p, it.src, it.seen], [6.95, undefined, undefined], 'niets meer te delen: weer de bron');
});

test('nog maar een of twee mensen, of oneens: de prijs blijft, het staat er alleen bij', () => {
  const c = winkels(); K.correct(c, { shared: db([{ ...ene, ok: undefined, c: 1, t: 1 }]), today: DAG });
  assert.deepStrictEqual([c[0].items[0].p, c[0].items[0].hint], [6.95, { p: 7.15, c: 1 }]);
  K.correct(c, { shared: db([{ ...ene, ok: undefined, c: 10, t: 20, tie: 1 }]), today: DAG }); assert.equal(c[0].items[0].hint.tie, 1); assert.equal(c[0].items[0].p, 6.95);
});

test('jouw eigen prijs gaat voor, en hoort bij de prijs van de bron', () => {
  const c = winkels(), it = c[0].items[0], own = { [ART]: { p: 7.25, w: 6.95, t: NU } };
  K.correct(c, { shared: db([ene]), own, today: DAG }); assert.deepStrictEqual([it.p, it.src, it.fix, it.seen], [7.25, 6.95, ART, undefined]);
  const d = winkels(7.05); K.correct(d, { shared: db([ene]), own, today: DAG }); assert.deepStrictEqual([d[0].items[0].p, d[0].items[0].fix], [7.05, '']);
  const rij = [{ shop: 'Plus', price: 2.69, src: 2.9, cur: 'EUR', source: 'PrijsProfeet' }];
  assert.deepStrictEqual(M.withOwn(rij, [{ shop: 'Plus', price: 2.79, w: 2.9 }]).map((x) => x.price), [2.79], 'ook bij een aanbieding');
  assert.deepStrictEqual(M.withOwn([{ ...rij[0], price: 3, src: undefined }], [{ shop: 'Plus', price: 2.79, w: 2.9 }]).map((x) => x.price), [3]);
  assert.deepStrictEqual(M.withOwn([], [{ shop: 'Plus', price: 2.69, u: 'kg' }])[0].unit, { v: 2.69, label: 'kg' });
});

test('na de einddatum van een aanbieding telt hij niet meer', () => {
  const o = { ...ene, p: 4.99, x: DAG }, c = winkels(); K.correct(c, { shared: db([o]), today: DAG }); assert.equal(c[0].items[0].p, 4.99);
  K.correct(c, { shared: db([o]), today: '2027-01-11' }); assert.equal(c[0].items[0].p, 6.95);
});

test('ook bij een aanbieding van PrijsProfeet, heen en terug', () => {
  const day = DAG, url = 'https://www.plus.nl/product/1', c = [];
  P.apply(c, P.parse({ items: [{ r: 'plus', n: 'Red Bull Energy Drink', b: 'Red Bull', q: '4 x 250 ml', p: 5.5, o: 7, t: 'percentage', d: ['20% korting'], f: '2027-01-08', u: '2027-01-13', url }] }), { now: NU, today: day });
  const it = c[0].items[0], a = K.artOf('plus', url); K.correct(c, { shared: db([{ a, w: 5.5, p: 7, c: 3, t: 3, ok: 1, d: day }]), today: day });
  assert.deepStrictEqual([it.p, it.was, it.promo, it.seen], [7, 0, false, 3], 'toch geen aanbieding');
  K.correct(c, { shared: null, today: day }); assert.deepStrictEqual([it.p, it.was, it.promo, it.seen], [5.5, 7, true, undefined]);
});

test('winkel zonder bron: op barcode, op naam met inhoud, of los met precies dezelfde naam', () => {
  const key = (s) => s.toLowerCase(), i = (s, n, p, o) => ({ s, n, p, c: 1, t: 1, d: DAG, ...o });
  const d = db([], [i('Lidl', 'Calvé Pindakaas 350 g', 2.89, { e: '8711200428953', c: 2 }), i('Lidl', 'Calve Pindakaas 350 gram', 2.79, { c: 4, ok: 1 }), i('Plus', 'Calvé Pindakaas 650 g', 4.5), i('Plus', 'Elstar appels', 2.69, { u: 'kg' }), i('SPAR', 'Elstar appels 1,5 kg', 3)]);
  const pk = G.rows(d, M.buildQuery({ name: 'Pindakaas', brand: 'Calvé', qty: '350 g' }), '8711200428953', key, DAG);
  assert.deepStrictEqual(pk.map((r) => [r.chain, r.o.p]), [['lidl', 2.79]], 'per winkel één: de zekere, met de meeste mensen');
  assert.equal(pk[0].unit.label, 'kg'); assert.equal(pk[0].unit.v, 7.97);
  const ap = G.rows(d, M.buildQuery({ q: 'elstar appels' }), '', key, DAG); assert.deepStrictEqual(ap.map((r) => [r.chain, r.unit]), [['plus', { v: 2.69, label: 'kg' }]]);
  assert.deepStrictEqual(G.rows(d, M.buildQuery({ q: 'appels' }), '', key, DAG), []); assert.deepStrictEqual(G.rows(null, M.buildQuery({ q: 'x' }), '', key, DAG), []);
});

test('een prijs van een of twee mensen telt niet mee op het lijstje', () => {
  assert.deepStrictEqual(M.minByShop([{ shop: 'Lidl', price: 1, cur: 'EUR', weak: true }, { shop: 'Dirk', price: 2, cur: 'EUR' }]), { Dirk: 2 });
});

test('de code: per product anders, en niet te herleiden naar een telefoon', async () => {
  const a = { a: ART, w: 6.95, s: 'Jumbo' }, k = G.keyOf(a), C = globalThis.crypto;
  assert.equal(k, ART); assert.equal(G.keyOf({ s: 'Lidl', n: 'Melk 1 l' }), G.keyOf({ s: 'Lidl', n: 'melk 1 L' }));
  const c1 = await G.code('geheim', k, C), c2 = await G.code('geheim', 'jumbo|1STK', C), c3 = await G.code('ander', k, C);
  assert.match(c1, /^[0-9a-f]{16}$/); assert.equal(new Set([c1, c2, c3]).size, 3); assert.equal(await G.code('geheim', k, C), c1);
});

test('back-up: delen uitgezet blijft uit, het geheim van de telefoon gaat niet mee', () => {
  const st = { rcShare: 'false', gmId: '"abc"', gmQ: '[]', sharedP: '{}' }, j = B.exportData({ length: 3, key: (i) => Object.keys(st)[i], getItem: (k) => st[k] }, NU);
  assert.deepStrictEqual(j.data, { rcShare: false });
});
