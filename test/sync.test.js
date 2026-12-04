'use strict';
const test = require('node:test');
const assert = require('node:assert');
const Y = require('../lib/sync.js');

const it = (id, name, o = {}) => ({ id, name, qty: 1, done: false, ean: '', price: null, ...o });
const names = (items) => items.map((x) => x.name).sort();

test('mark: wat veranderd is krijgt een nieuwe tijd, weggehaald wordt een grafsteen', () => {
  const base = { items: [{ ...Y.fields(it('a', 'Melk')), su: 10 }, { ...Y.fields(it('b', 'Brood')), su: 10 }], tomb: {} };
  const local = [it('a', 'Melk'), it('c', 'Kaas', { qty: 2 })]; // b weg, c nieuw
  const m = Y.mark(base, local, 50);
  assert.equal(m.items.find((x) => x.id === 'a').su, 10, 'niets veranderd: oude tijd');
  assert.equal(m.items.find((x) => x.id === 'c').su, 50, 'nieuw: nu');
  assert.deepEqual(m.tomb, { b: 50 });
  const m2 = Y.mark(base, [it('a', 'Melk', { done: true }), it('b', 'Brood')], 60);
  assert.equal(m2.items.find((x) => x.id === 'a').su, 60, 'afgevinkt is een verandering');
  assert.ok(Y.same(Y.mark(base, [it('a', 'Melk'), it('b', 'Brood', { pm: { AH: 1 }, ph: [1] })], 70), base), 'eigen prijsgegevens tellen niet');
});

test('merge: per product wint de nieuwste wijziging; weghalen wint van een oudere wijziging', () => {
  const A = { items: [{ ...Y.fields(it('a', 'Melk', { done: true })), su: 20 }, { ...Y.fields(it('c', 'Kaas')), su: 15 }], tomb: { b: 30 } };
  const B = { items: [{ ...Y.fields(it('a', 'Melk', { qty: 3 })), su: 25 }, { ...Y.fields(it('b', 'Brood')), su: 10 }, { ...Y.fields(it('d', 'Eieren')), su: 12 }], tomb: {} };
  const m = Y.merge(A, B, 40);
  assert.deepEqual(names(m.items), ['Eieren', 'Kaas', 'Melk']);
  assert.equal(m.items.find((x) => x.id === 'a').qty, 3, 'nieuwste wijziging van melk (25 > 20)');
  assert.equal(m.tomb.b, 30, 'brood blijft weg');
  const m2 = Y.merge({ items: [], tomb: { a: 5 } }, { items: [{ ...Y.fields(it('a', 'Melk')), su: 9 }], tomb: {} }, 40);
  assert.deepEqual(names(m2.items), ['Melk'], 'later opnieuw toegevoegd: blijft');
  assert.equal(m2.tomb.a, undefined);
});

test('merge ruimt oude grafstenen op (30 dagen)', () => {
  const day = 86400e3;
  const m = Y.merge({ items: [], tomb: { x: 1, y: 40 * day } }, { items: [], tomb: {} }, 45 * day);
  assert.deepEqual(m.tomb, { y: 40 * day });
});

test('apply: lijstje op de telefoon bijwerken, eigen prijsgegevens blijven', () => {
  const local = [it('a', 'Melk', { pm: { AH: 1.05 }, price: 1.05 }), it('b', 'Brood')];
  const merged = { items: [{ ...Y.fields(it('a', 'Melk', { done: true, qty: 2 })), su: 9 }, { ...Y.fields(it('c', 'Kaas', { price: 4.5 })), su: 9 }], tomb: { b: 9 } };
  const out = Y.apply(local, merged);
  assert.deepEqual(out.map((x) => x.id), ['a', 'c']);
  assert.deepEqual([out[0].done, out[0].qty, out[0].pm.AH], [true, 2, 1.05]);
  assert.equal(out[1].price, 4.5);
  assert.equal(out[1].qty, 1);
});

test('wat naar de server gaat is klein en netjes', () => {
  const f = Y.fields({ id: 'a', name: 'x'.repeat(500), qty: 99999, done: 1, ean: '871', q: 'melk', price: 1.234, img: 'https://e/x.jpg', pm: { AH: 1 }, ph: [1, 2] });
  assert.equal(f.name.length, 120);
  assert.equal(f.qty, 999);
  assert.equal(f.done, true);
  assert.equal(f.pm, undefined);
  assert.equal(Y.validId('AbC_-0123456789abcdefgh'.slice(0, 22)), true);
  assert.equal(Y.validId('../etc'), false);
});
