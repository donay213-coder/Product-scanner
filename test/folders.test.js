// Weekfolders (bouwsteen uit de andere sessie): gedrag vastgelegd zoals beschreven in lib/folders.js.
const test = require('node:test');
const assert = require('node:assert');
const F = require('../lib/folders');
const J = { shops: {
  ah: { ok: true, validFrom: '2026-11-30', validUntil: '2026-12-06', offers: [
    { product: 'Coca-Cola Original Taste 1,5 liter', price: 1.99, normalPrice: 2.69, deal: '2e halve prijs', products: ['wi1'] },
    { product: 'Coca-Cola Original Taste 1,5 liter', price: 1.99 },
    { product: 'Chocoladereep melk', price: 0.99 } ] },
  jumbo: { ok: true, name: 'Jumbo', validFrom: '2026-11-20', validUntil: '2026-11-26', offers: [{ product: 'Cola zero', price: 0.5 }] },
  aldi: { ok: false, offers: [{ product: 'Cola', price: 0.4 }] },
} };
test('flatten: verlopen en mislukte folders eruit, dubbele aanbiedingen weg, winkelnaam en normale prijs', () => {
  const l = F.flatten(J, '2026-12-02');
  assert.strictEqual(l.length, 2);
  assert.deepStrictEqual([l[0].shop, l[0].price, l[0].normal, l[0].until], ['Albert Heijn', 1.99, 2.69, '2026-12-06']);
});
test('search: alle zoekwoorden moeten passen ("cola" niet in "chocolade"), goedkoopste eerst', () => {
  const l = F.flatten(J, '2026-12-02');
  assert.deepStrictEqual(F.search(l, 'cola').map((o) => o.product), ['Coca-Cola Original Taste 1,5 liter']);
  assert.deepStrictEqual(F.search(l, 'chocoladereep').map((o) => o.product), ['Chocoladereep melk']);
  assert.deepStrictEqual(F.search(l, ''), []);
});
test('forProduct: exacte koppeling of vrijwel de hele aanbiedingstekst in de productnaam', () => {
  const l = F.flatten(J, '2026-12-02');
  const r = F.forProduct(l, { name: 'Original Taste 1,5 liter', brand: 'Coca-Cola', links: [{ key: 'ah', link: 'wi1' }] });
  assert.strictEqual(r.length, 1); assert.strictEqual(r[0].exact, true);
  assert.deepStrictEqual(F.forProduct(l, { name: 'Pindakaas', brand: 'Calvé' }), []);
});

test('forItems: aanbiedingen voor jouw vaste boodschappen en lijstje, alleen bij jouw winkels als je die gekozen hebt', () => {
  const W = { shops: {
    ah: { ok: true, validFrom: '2026-12-01', validUntil: '2026-12-07', offers: [{ product: 'Calvé pindakaas', price: 2.49, normalPrice: 3.49, deal: '1+1 gratis' }, { product: 'Hagelslag puur', price: 1.99 }] },
    jumbo: { ok: true, name: 'Jumbo', validFrom: '2026-12-01', validUntil: '2026-12-07', offers: [{ product: 'Calvé pindakaas', price: 2.39, deal: '25% korting' }] },
  } };
  const l = F.flatten(W, '2026-12-03');
  const items = [{ key: 'c:1', name: 'Calvé Pindakaas 350 g' }, { key: 'q:melk', name: 'Halfvolle melk' }, { key: 'c:1', name: 'Calvé Pindakaas 350 g' }];
  const r = F.forItems(l, items);
  assert.deepStrictEqual(r.map((x) => [x.key, x.offers.map((o) => o.shop)]), [['c:1', ['Jumbo', 'Albert Heijn']]], 'dubbele en zonder aanbieding weg, goedkoopste eerst');
  assert.deepStrictEqual(F.forItems(l, items, ['Albert Heijn']).map((x) => x.offers.map((o) => o.shop)), [['Albert Heijn']], 'alleen jouw winkels');
  assert.deepStrictEqual(F.forItems(l, items, ['Lidl']), [], 'niets bij jouw winkels');
  assert.deepStrictEqual(F.forItems(null, items), []);
  const bare = F.flatten({ shops: { jumbo: { ok: true, offers: [{ product: 'Calvé pindakaas', price: 2.39 }] } } }, '2026-12-03');
  assert.strictEqual(F.forItems(bare, items, ['Jumbo']).length, 1, 'ook als de folder alleen de winkelcode heeft');
});
