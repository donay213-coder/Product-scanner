const test = require('node:test');
const assert = require('node:assert');
const M = require('../lib/match');
const C = require('../lib/catalog');

const cat = () => ({ v: 1, updated: '2026-11-21T04:17:00Z', shard: 2, shops: ['Coolblue', 'Praxis', 'bol'], items: [
  ['Samsung RB34C600ESA koelkast', 64900, 0, '8806094955121'],
  ['Soehnle Style Sense Comfort 400 personenweegschaal', 3499, 0, '4006501634006'],
  ['Bosch accuboormachine GSR 18V-21', 12900, 1, '3165140123456'],
  ['Cement 25 kg', 649, 1, '8712345678906'],
  ['Samsung RB34C600ESA koelkast zilver', 62900, 2, '8806094955121'],
  ['Bosch accuboormachine GSR 18V-21', 13499, 2, ''],
  ['Bosch accuboormachine GSR 12V-15', 8999, 2, '3165140999999'],
] });

test('barcode: elke webshop met die EAN, goedkoopste eerst', () => {
  assert.deepStrictEqual(C.offers(cat(), '8806094955121', null).map((r) => [r.shop, r.price, r.idx, r.via]), [['bol', 629, 4, 'barcode'], ['Coolblue', 649, 0, 'barcode']]);
  assert.deepStrictEqual(C.offers(cat(), '0000000000000', null), []);
});

test('naam: hetzelfde product bij een winkel zonder EAN, niet een ander model', () => {
  const q = M.buildQuery({ name: 'Accuboormachine GSR 18V-21', brand: 'Bosch' });
  assert.deepStrictEqual(C.offers(cat(), '3165140123456', q).map((r) => [r.shop, r.price, r.via]), [['Praxis', 129, 'barcode'], ['bol', 134.99, 'naam']]);
  const g = M.buildQuery({ q: 'cement 25 kg' });
  assert.deepStrictEqual(C.offers(cat(), '', g).map((r) => [r.shop, r.price]), [['Praxis', 6.49]]);
});

test('productnaam bij een barcode die alleen in de catalogus staat', () => {
  assert.strictEqual(C.nameFor(cat(), '4006501634006'), 'Soehnle Style Sense Comfort 400 personenweegschaal');
  assert.strictEqual(C.nameFor(cat(), '123'), '');
});

test('zoeken op naam: per product met winkels en laagste prijs', () => {
  const r = C.search(cat(), 'koelkast');
  assert.deepStrictEqual(r.map((x) => [x.name, x.ean, x.shops, x.minPrice, x.cheapest]), [['Samsung RB34C600ESA koelkast', '8806094955121', 2, 629, 'bol']]);
  const b = C.search(cat(), 'boormachine bosch', 5);
  assert.deepStrictEqual(b.map((x) => [x.name, x.shops]), [['Bosch accuboormachine GSR 18V-21', 2], ['Bosch accuboormachine GSR 12V-15', 1]]);
  assert.deepStrictEqual(C.search(cat(), 'x'), []);
});

test('linkbestand en plek van een product', () => {
  assert.deepStrictEqual(C.linkSpot(cat(), 0), [0, 0]);
  assert.deepStrictEqual(C.linkSpot(cat(), 5), [2, 1]);
});
