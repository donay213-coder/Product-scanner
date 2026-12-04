const test = require('node:test');
const assert = require('node:assert');
const S = require('../lib/spend');
const T = (d, h = 12) => new Date(2026, 11, d, h).getTime(); // december 2026, lokale tijd; ma 7 dec
const item = (o) => ({ id: 'a', name: 'Calvé Pindakaas', price: 2.49, qty: 2, pm: { Lidl: 2.49, 'Albert Heijn': 3.49, Jumbo: 3.29 }, ...o });

test('bespaard: verschil met het gemiddelde van de andere winkels, keer het aantal; onbekend als er geen andere prijs is', () => {
  assert.strictEqual(S.savedFor(item(), 'Lidl'), 1.8); // andere winkels gemiddeld 3,39 − 2,49 = 0,90, × 2
  assert.strictEqual(S.savedFor(item({ price: 3.49, qty: 1 }), 'Albert Heijn'), 0, 'duurder dan gemiddeld: niets bespaard (niet negatief)');
  assert.strictEqual(S.savedFor(item({ pm: { Lidl: 2.49 } }), 'Lidl'), null);
  assert.strictEqual(S.savedFor(item({ price: null }), 'Lidl'), null);
});

test('afvinken telt mee, per ongeluk terugzetten haalt het weg; later terugzetten (volgende week) houdt de geschiedenis', () => {
  let l = S.record([], item(), 'Lidl', T(8));
  assert.deepStrictEqual(l.map((e) => [e.id, e.shop, e.price, e.qty, e.saved]), [['a', 'Lidl', 2.49, 2, 1.8]]);
  assert.strictEqual(S.unrecord(l, 'a', T(8, 13)).length, 0, 'binnen 12 uur: oeps, weg');
  assert.strictEqual(S.unrecord(l, 'a', T(10)).length, 1, 'dagen later terugzetten voor de volgende keer: aankoop blijft');
  assert.ok(S.record([], item(), 'Lidl', T(8)).length === 1);
});

test('totalen: deze week (vanaf maandag) en deze maand; zonder prijs apart geteld', () => {
  const l = [
    { id: '1', t: T(1), price: 5, qty: 1, saved: 1 },          // di 1 dec: maand, niet deze week
    { id: '2', t: T(7, 9), price: 2.49, qty: 2, saved: 1.78 }, // ma 7 dec
    { id: '3', t: T(9), price: null, qty: 1, saved: null },    // wo 9 dec, prijs onbekend
    { id: '4', t: new Date(2026, 10, 30).getTime(), price: 9, qty: 1, saved: 2 }, // november
  ];
  assert.deepStrictEqual(S.totals(l, T(10)), { week: { spent: 4.98, saved: 1.78, n: 2, unknown: 1 }, month: { spent: 9.98, saved: 2.78, n: 3, unknown: 1 } });
  assert.deepStrictEqual(S.totals([], T(10)).week, { spent: 0, saved: 0, n: 0, unknown: 0 });
});

test('kassabon: een eerder afgevinkt product krijgt de prijs van de bon (niet dubbel geteld)', () => {
  const Sx = require('../lib/spend.js');
  let log = Sx.record([], { id: 'a', name: 'Melk', price: 1.19, qty: 1 }, 'AH', 1000);
  log = Sx.replace(log, { id: 'a', name: 'Melk', price: 1.05, qty: 1 }, 'AH', 5e9);
  assert.equal(log.length, 1);
  assert.deepEqual([log[0].price, log[0].t], [1.05, 1000], 'zelfde moment als het afvinken, prijs van de bon');
  log = Sx.replace(log, { id: 'r1', name: 'Brood', price: 2.19, qty: 1 }, 'AH', 6e9);
  assert.equal(log.length, 2, 'nieuw product van de bon');
});
