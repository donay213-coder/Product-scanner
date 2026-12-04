const test = require('node:test');
const assert = require('node:assert');
const O = require('../lib/onelist');

const it = (name, pm = {}, price = null) => ({ id: name, name, pm, price, qty: 1, done: false });
const melk = it('melk', { Lidl: 1.09, Jumbo: 1.19, Dirk: 1.15 }, 1.19);
const pinda = it('pinda', { Jumbo: 4.79, Dirk: 4.59 }, 4.79);
const brood = it('brood', {}, null);

test('stand: geen winkel, één winkel of verdeeld', () => {
  assert.deepStrictEqual(O.state({}), { mode: 'none', shops: [], loose: 0, n: 0 });
  assert.deepStrictEqual(O.state({ '': [melk] }), { mode: 'none', shops: [], loose: 1, n: 1 });
  assert.deepStrictEqual(O.state({ Jumbo: [melk, pinda] }), { mode: 'one', shops: ['Jumbo'], loose: 0, n: 2 });
  assert.deepStrictEqual(O.state({ Jumbo: [melk], '': [pinda] }), { mode: 'split', shops: ['Jumbo'], loose: 1, n: 2 });
  assert.deepStrictEqual(O.state({ Lidl: [brood], Jumbo: [melk, pinda] }), { mode: 'split', shops: ['Jumbo', 'Lidl'], loose: 0, n: 3 });
  assert.deepStrictEqual(O.state({ Jumbo: [], Lidl: [melk], '': [] }), { mode: 'one', shops: ['Lidl'], loose: 0, n: 1 }, 'lege vakken tellen niet');
});

test('waar een nieuw product heen gaat', () => {
  assert.strictEqual(O.target({}), O.LOOSE);
  assert.strictEqual(O.target({ Jumbo: [melk] }), 'Jumbo');
  assert.strictEqual(O.target({ Jumbo: [melk], Lidl: [pinda] }), O.LOOSE);
  assert.strictEqual(O.LOOSE, '');
});

test('vanaf-prijs en de goedkoopste andere winkel', () => {
  assert.strictEqual(O.fromPrice(melk), 1.09);
  assert.strictEqual(O.fromPrice(it('x', {}, 2.5)), 2.5, 'zonder prijzen per winkel: de eigen prijs');
  assert.strictEqual(O.fromPrice(brood), null);
  assert.strictEqual(O.fromPrice({ ...melk, pm: { Lidl: 0, Jumbo: 1.19 } }), 1.19, 'een prijs van 0 telt niet');
  assert.deepStrictEqual(O.elsewhere(pinda, 'Lidl'), { shop: 'Dirk', price: 4.59 });
  assert.deepStrictEqual(O.elsewhere(melk, 'Lidl'), { shop: 'Dirk', price: 1.15 });
  assert.strictEqual(O.elsewhere(it('y', { Lidl: 1 }), 'Lidl'), null);
});

test('gekochte producten bepalen de stand niet (tenzij alles gekocht is)', () => {
  const gekocht = { ...brood, id: 'g', done: true };
  assert.strictEqual(O.state({ Jumbo: [melk], '': [gekocht] }).mode, 'one', 'gekocht zonder winkel: toch "bij Jumbo"');
  assert.strictEqual(O.state({ Jumbo: [melk], Lidl: [gekocht] }).mode, 'one', 'gekocht bij Lidl: toch "bij Jumbo"');
  assert.deepStrictEqual(O.state({ Lidl: [gekocht] }), { mode: 'one', shops: ['Lidl'], loose: 0, n: 1 }, 'alles gekocht: de winkel waar het lag');
  assert.strictEqual(O.state({ Jumbo: [melk], '': [gekocht] }).n, 2, 'n telt alles');
});
