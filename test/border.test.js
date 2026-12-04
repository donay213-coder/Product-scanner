// Buurlanden: is dit product in een buurland goedkoper? Per land de laagste bekende prijs naast die van je eigen land.
const test = require('node:test');
const assert = require('node:assert');
const B = require('../lib/border');
const isDe = (n) => ['REWE', 'EDEKA', 'dm'].includes(n);
const NOW = new Date('2026-12-04T12:00:00Z').getTime();

const rows = [
  { source: 'Checkjebon', shop: 'Jumbo', price: 1.79, cur: 'EUR' },
  { source: 'Checkjebon', shop: 'Lidl', price: 1.69, cur: 'EUR' },
  { source: 'Webshop', shop: 'bol', price: 2.5, cur: 'EUR' },
  { source: 'Open Prices', shop: 'REWE', place: 'Aachen, Deutschland', country: 'DE', price: 1.49, cur: 'EUR', date: '2026-11-20' },
  { source: 'Open Prices', shop: 'Kaufland', place: 'Köln, Deutschland', country: 'DE', price: 1.39, cur: 'EUR', date: '2025-06-01' },
  { source: 'Open Prices', shop: 'Delhaize', place: 'Gent, België', country: 'BE', price: 1.99, cur: 'EUR', date: '2026-10-02' },
  { source: 'Open Prices', shop: 'Migros', place: 'Zürich', country: 'CH', price: 1.2, cur: 'CHF', date: '2026-11-01' },
  { source: 'Open Prices', shop: 'Coop', place: 'Bern', country: 'CH', price: 0.9, cur: 'EUR', date: '2026-11-01' },
  { source: 'Jij', shop: 'EDEKA', price: 1.59, cur: 'EUR', date: '2026-11-30' },
];

test('land van een prijs: Open Prices weet het; supermarkten en webshops zijn Nederland; eigen prijs volgt de winkel', () => {
  assert.strictEqual(B.countryOf(rows[0], { isDe }), 'NL');
  assert.strictEqual(B.countryOf(rows[2], { isDe }), 'NL');
  assert.strictEqual(B.countryOf(rows[3], { isDe }), 'DE');
  assert.strictEqual(B.countryOf(rows[8], { isDe }), 'DE');
  assert.strictEqual(B.countryOf({ source: 'Jij', shop: 'Buurtsuper' }, { isDe }), 'NL');
  assert.strictEqual(B.countryOf({ source: 'Open Prices', shop: 'X' }, { isDe }), '', 'Open Prices zonder land: onbekend');
});

test('vanuit Nederland: laagste prijs per buurland, verschil met hier; oude prijzen en andere munten tellen niet', () => {
  const r = B.compare(rows, { home: 'NL', now: NOW, isDe });
  assert.deepStrictEqual(r.home && [r.home.cc, r.home.price, r.home.shop], ['NL', 1.69, 'Lidl']);
  assert.deepStrictEqual(r.others.map((o) => [o.cc, o.name, o.price, o.shop, o.diff]), [['DE', 'Duitsland', 1.49, 'REWE', -0.2], ['BE', 'België', 1.99, 'Delhaize', 0.3]],
    'Kaufland (anderhalf jaar oud) niet, Zwitserland is geen buurland');
  assert.strictEqual(r.others[0].place, 'Aachen, Deutschland');
});

test('vanuit Duitsland: Nederland is het buurland; eigen prijs bij EDEKA telt voor Duitsland', () => {
  const r = B.compare(rows, { home: 'DE', now: NOW, isDe });
  assert.deepStrictEqual([r.home.cc, r.home.price, r.home.shop], ['DE', 1.49, 'REWE']);
  assert.deepStrictEqual(r.others.map((o) => [o.cc, o.price, o.diff]), [['NL', 1.69, 0.2], ['BE', 1.99, 0.5]]);
});

test('niets te vergelijken: null; geen prijs hier maar wel over de grens: toch tonen', () => {
  assert.strictEqual(B.compare(rows.slice(0, 3), { home: 'NL', now: NOW, isDe }), null, 'alleen Nederland');
  assert.strictEqual(B.compare([], { home: 'NL', now: NOW, isDe }), null);
  const r = B.compare([rows[3]], { home: 'NL', now: NOW, isDe });
  assert.strictEqual(r.home, null);
  assert.deepStrictEqual(r.others.map((o) => [o.cc, o.price, o.diff]), [['DE', 1.49, null]]);
});

test('splitsen: prijzen uit je eigen land (of onbekend) apart van die uit het buitenland', () => {
  const s = B.split(rows, { home: 'NL', isDe });
  assert.deepStrictEqual(s.home.map((x) => x.shop), ['Jumbo', 'Lidl', 'bol']);
  assert.deepStrictEqual(s.abroad.map((x) => x.shop), ['REWE', 'Kaufland', 'Delhaize', 'Migros', 'Coop', 'EDEKA']);
  assert.deepStrictEqual(B.split([{ source: 'Open Prices', shop: 'X', price: 1, cur: 'EUR' }], { home: 'NL' }).home.map((x) => x.shop), ['X'], 'land onbekend: telt als hier');
  const d = B.split(rows, { home: 'DE', isDe });
  assert.deepStrictEqual(d.home.map((x) => x.shop), ['REWE', 'Kaufland', 'EDEKA'], 'vanuit Duitsland');
});

test('alle landen: ook landen die geen buurland zijn (in euro), met een Nederlandse naam', () => {
  const it = { source: 'Open Prices', shop: 'Esselunga', place: 'Milano, Italia', country: 'IT', price: 1.29, cur: 'EUR', date: '2026-11-02' };
  const r = B.compare([...rows, it], { home: 'NL', now: NOW, isDe, all: true });
  assert.deepStrictEqual(r.others.map((o) => [o.name, o.price]), [['Zwitserland', 0.9], ['Italië', 1.29], ['Duitsland', 1.49], ['België', 1.99]]);
  assert.ok(!B.compare([...rows, it], { home: 'NL', now: NOW, isDe }).others.some((o) => o.cc === 'IT'), 'zonder all: alleen buurlanden');
});

test('splitsen: winkels die je zelf koos (Mijn winkels) horen altijd bij hier', () => {
  const s = B.split(rows, { home: 'DE', isDe, keep: (x) => x.shop === 'Jumbo' });
  assert.deepStrictEqual(s.home.map((x) => x.shop), ['Jumbo', 'REWE', 'Kaufland', 'EDEKA']);
});
