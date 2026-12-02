const test = require('node:test');
const assert = require('node:assert');
const { lookup, ds } = require('../server');
const { prepareItem } = require('../lib/match');

test('server: alleen hetzelfde product bij de prijzen, andere groottes en smaken apart', async () => {
  const C = (key, arr) => ({ key, items: arr.map(([n, p, s]) => prepareItem({ n, l: n, p, s })) });
  ds.chains = [C('plus', [['Coca-Cola Original taste', 0.89, 'Per 330 ml']]), C('jumbo', [['Coca-Cola Original Taste 6 x 330 ml', 4.99, '6 x 330 ml']]), C('dirk', [['Coca-Cola Zero', 0.74, '330 ml']])];
  Object.assign(ds, { status: 'ok', count: 3, loadedAt: Date.now() });
  const r = await lookup('', 'coca cola original taste 330 ml');
  assert.deepStrictEqual(r.prices.map((p) => [p.shop, p.price]), [['Plus', 0.89]]);
  assert.strictEqual(r.sources.checkjebon.gevonden, 1);
  assert.deepStrictEqual(r.others.size.map((g) => g.label), ['6 × 33 cl']);
  assert.deepStrictEqual(r.others.variant.map((g) => g.label), ['Zero · 33 cl']);
  assert.strictEqual(r.qa.q, 'coca cola original taste 330 ml');
});
