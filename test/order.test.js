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
  assert.deepStrictEqual(plan.map((s) => [s.shop, s.mode]), [['Albert Heijn', 'cart'], ['Jumbo', 'links'], ['Picnic', 'app'], ['Buurtsuper Jansen', 'offline'], ['Dirk', 'offline']], 'Dirk bezorgt niet: niet online');
  const ah = plan[0];
  assert.strictEqual(ah.cartUrl, 'https://www.ah.nl/mijnlijst/add-multiple?p=1:2');
  assert.deepStrictEqual(ah.items.map((i) => [i.name, i.qty, i.found]), [['Calvé Pindakaas', 2, true], ['Raar product', 1, false]]);
  assert.strictEqual(ah.items[1].url, 'https://www.ah.nl/zoeken?query=Raar%20product', 'niet gevonden: zoeklink');
  const jumbo = plan[1];
  assert.deepStrictEqual(jumbo.items.map((i) => [i.found, i.url]), [[true, 'https://www.jumbo.com/producten/calve-pindakaas-650-g-1234STK'], [false, 'https://www.jumbo.com/producten/?searchTerms=Onbekend%20iets']]);
  assert.strictEqual(plan[2].items[0].url, null);
  assert.strictEqual(plan[3].items[0].url, null);
  assert.strictEqual(plan[4].items[0].url, null);
  assert.deepStrictEqual(O.orderPlan({ Plus: [{ name: 'Melk', qty: 1 }] }, () => null).map((s) => s.mode), ['search'], 'Plus: zoeklinks');
  assert.strictEqual(plan.reduce((n, s) => n + s.items.length, 0), 7);
});

test('bestelplan: niets te bestellen', () => {
  assert.deepStrictEqual(O.orderPlan({ Jumbo: [{ name: 'x', qty: 1, done: true }] }, () => null), []);
  assert.deepStrictEqual(O.orderPlan({}, () => null), []);
});

test('online te bestellen: ketens met een webshop; Lidl, Aldi, Dirk, eigen winkels en tankstations niet', () => {
  for (const n of ['Albert Heijn', 'Jumbo', 'Plus', 'Picnic', 'Hoogvliet', 'DekaMarkt', 'Coop']) assert.ok(O.canOrder(n), n);
  for (const n of ['Lidl', 'Aldi', 'Dirk', 'Buurtsuper Jansen', 'Shell', 'REWE']) assert.ok(!O.canOrder(n), n);
});

test('keuzes voor het bestellen: één winkel of verdeeld (alleen winkels die bezorgen), en zoals de lijstjes nu staan', () => {
  const it = (id, name, pm, qty = 1) => ({ id, name, qty, done: false, pm });
  const lists = {
    Lidl: [it('m', 'Halfvolle melk', { Lidl: 0.95, 'Albert Heijn': 1.29, Jumbo: 1.19 }, 2)],
    Jumbo: [it('p', 'Calvé Pindakaas', { 'Albert Heijn': 2.49, Jumbo: 2.79 }), { id: 'x', name: 'Gekocht', qty: 1, done: true, pm: { Jumbo: 9 } }],
    Hema: [it('k', 'Kaarsen', {})],
  };
  const c = O.choices(lists);
  assert.deepStrictEqual(c.map((o) => [o.kind, o.shops.join('+'), o.total]), [['one', 'Albert Heijn', 5.07], ['split', 'Albert Heijn+Jumbo', 4.87], ['now', 'Lidl+Jumbo+Hema', 4.69]]);
  assert.strictEqual(c[1].saving, 0.2, 'verdeeld: zoveel goedkoper dan alles bij één winkel');
  assert.deepStrictEqual(Object.keys(c[0].lists), ['Albert Heijn', 'Hema'], 'zonder prijs blijft een product bij zijn eigen winkel');
  assert.deepStrictEqual(c[1].lists.Jumbo.map((x) => [x.name, x.qty]), [['Halfvolle melk', 2]]);
  assert.deepStrictEqual(c[1].lists['Albert Heijn'].map((x) => x.name), ['Calvé Pindakaas']);
  assert.strictEqual(c[0].allCart, true, 'alles bij AH: in één keer in het mandje');
  assert.strictEqual(c[1].allCart, false);
  assert.strictEqual(c[2].priced, 2, 'nu: 2 producten met een prijs');
  assert.deepStrictEqual(O.choices({ Jumbo: [it('a', 'Iets', {})] }), [], 'geen prijzen: geen keuzes');
});

test('keuzes: is een andere winkel goedkoper, dan toch "alles bij Albert Heijn" (in één keer in het mandje) met hoeveel duurder', () => {
  const it = (id, name, pm) => ({ id, name, qty: 1, done: false, pm });
  const lists = { Jumbo: [it('a', 'Kaas', { 'Albert Heijn': 5.49, Jumbo: 4.99 }), it('b', 'Cola', { 'Albert Heijn': 2.29, Jumbo: 1.99 })] };
  const c = O.choices(lists);
  assert.deepStrictEqual(c.map((o) => [o.kind, o.shops.join('+'), o.total, o.extra ?? null]), [['one', 'Jumbo', 6.98, null], ['ah', 'Albert Heijn', 7.78, 0.8]]);
  assert.ok(c[1].allCart);
  const noAh = O.choices({ Jumbo: [it('a', 'Kaas', { 'Albert Heijn': 5.49, Jumbo: 4.99 }), it('b', 'Cola', { Jumbo: 1.99 })] });
  assert.ok(!noAh.some((o) => o.kind === 'ah'), 'AH heeft niet alles: geen AH-keuze');
});

test('keuzes: producten nog zonder winkel (vak "") gaan mee in de verdeling, maar "" is nooit een winkel om te bestellen', () => {
  const it = (id, name, pm) => ({ id, name, qty: 1, done: false, price: null, pm });
  const lists = { '': [it('m', 'Melk', { 'Albert Heijn': 1.29, Jumbo: 1.19 }), it('z', 'Zonder prijs', {})], Jumbo: [it('k', 'Kaas', { 'Albert Heijn': 5.49, Jumbo: 4.99 })] };
  const c = O.choices(lists);
  assert.ok(c.length > 0, 'er zijn keuzes');
  for (const o of c) {
    assert.ok(!o.shops.includes(''), `${o.kind}: geen winkel ""`);
    assert.ok(!('' in o.lists), `${o.kind}: geen groep ""`);
  }
  assert.deepStrictEqual(c.find((o) => o.kind === 'one').lists.Jumbo.map((x) => x.name), ['Melk', 'Kaas'], 'melk gaat mee naar Jumbo');
  assert.deepStrictEqual(c.find((o) => o.kind === 'now').shops, ['Jumbo'], 'zoals het nu staat: alleen wat al een winkel heeft');
});
