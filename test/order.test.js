const test = require('node:test');
const assert = require('node:assert');
const O = require('../lib/order');

test('AH-productnummer uit de link van de supermarktdata', () => {
  assert.strictEqual(O.ahProductId('wi474398/calve-100-naturel-pindakaas'), '474398');
  assert.strictEqual(O.ahProductId('calve-pindakaas'), null);
  assert.strictEqual(O.ahProductId(undefined), null);
});

test('AH-winkelmandje: één link met nummer:aantal per product, dubbele opgeteld', () => {
  assert.strictEqual(O.ahCartUrl([{ id: '474398', qty: 1 }, { id: '1', qty: 2 }, { id: '474398', qty: 1 }]), 'https://www.ah.nl/mijnlijst/add-multiple?p=474398:2&p=1:2');
  assert.strictEqual(O.ahCartUrl([]), null);
});

test('Jumbo-productpagina uit de link van de supermarktdata', () => {
  assert.strictEqual(O.jumboProductUrl('calve-pindakaas-100-fijngemalen-pinda-s-350-g-261928STK'), 'https://www.jumbo.com/producten/calve-pindakaas-100-fijngemalen-pinda-s-350-g-261928STK');
  assert.strictEqual(O.jumboProductUrl('7up-refreshing-lemon-lime-taste-1,5-l-429669FLS'), 'https://www.jumbo.com/producten/7up-refreshing-lemon-lime-taste-1,5-l-429669FLS', 'komma in de code');
  assert.strictEqual(O.jumboProductUrl(''), null);
  assert.strictEqual(O.jumboProductUrl('../evil'), null, 'alleen gewone productcodes');
});

test('winkelnaam naar keten', () => {
  assert.strictEqual(O.chainKeyByName('Albert Heijn'), 'ah');
  assert.strictEqual(O.chainKeyByName('Jumbo'), 'jumbo');
  assert.strictEqual(O.chainKeyByName('Buurtsuper Jansen'), null);
});

test('bestelplan: per winkel de juiste manier, afgevinkte en lege lijstjes overgeslagen', () => {
  const lists = {
    'Buurtsuper Jansen': [{ name: 'Brood', qty: 1 }],
    Jumbo: [{ name: 'Calvé Pindakaas', qty: 1 }, { name: 'Onbekend iets', qty: 1 }],
    Dirk: [{ name: 'Halfvolle melk', qty: 3 }],
    'Albert Heijn': [{ name: 'Calvé Pindakaas', qty: 2 }, { name: 'Gekocht', qty: 1, done: true }, { name: 'Raar product', qty: 1 }],
    Lidl: [],
    Picnic: [{ name: 'Bananen', qty: 1 }],
  };
  const links = { 'ah|Calvé Pindakaas': 'wi1/calve-pindakaas', 'jumbo|Calvé Pindakaas': 'calve-pindakaas-650-g-1234STK' };
  const plan = O.orderPlan(lists, (key, it) => links[key + '|' + it.name] || null);
  assert.deepStrictEqual(plan.map((s) => [s.shop, s.mode]), [['Albert Heijn', 'cart'], ['Jumbo', 'links'], ['Dirk', 'search'], ['Picnic', 'app'], ['Buurtsuper Jansen', 'offline']]);
  const ah = plan[0];
  assert.strictEqual(ah.cartUrl, 'https://www.ah.nl/mijnlijst/add-multiple?p=1:2');
  assert.deepStrictEqual(ah.items.map((i) => [i.name, i.qty, i.found]), [['Calvé Pindakaas', 2, true], ['Raar product', 1, false]]);
  assert.strictEqual(ah.items[1].url, 'https://www.ah.nl/zoeken?query=Raar%20product', 'niet gevonden: zoeklink');
  const jumbo = plan[1];
  assert.deepStrictEqual(jumbo.items.map((i) => [i.found, i.url]), [[true, 'https://www.jumbo.com/producten/calve-pindakaas-650-g-1234STK'], [false, 'https://www.jumbo.com/producten/?searchTerms=Onbekend%20iets']]);
  assert.strictEqual(plan[2].items[0].url, 'https://www.dirk.nl/zoeken/producten/Halfvolle%20melk');
  assert.strictEqual(plan[3].items[0].url, null);
  assert.strictEqual(plan[4].items[0].url, null);
  assert.strictEqual(plan.reduce((n, s) => n + s.items.length, 0), 7);
});

test('bestelplan: niets te bestellen', () => {
  assert.deepStrictEqual(O.orderPlan({ Jumbo: [{ name: 'x', qty: 1, done: true }] }, () => null), []);
  assert.deepStrictEqual(O.orderPlan({}, () => null), []);
});
