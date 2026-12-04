'use strict';
const test = require('node:test');
const assert = require('node:assert');
const N = require('../lib/nearby.js');
const D = require('../lib/deals.js');

const OSM = { elements: [
  { type: 'node', lat: 52.0910, lon: 5.1210, tags: { shop: 'supermarket', brand: 'Lidl', name: 'Lidl' } },
  { type: 'way', center: { lat: 52.0912, lon: 5.1240 }, tags: { shop: 'supermarket', brand: 'Dirk', name: 'Dirk van den Broek' } },
  { type: 'node', lat: 52.1300, lon: 5.0500, tags: { shop: 'supermarket', brand: 'Albert Heijn', name: 'Albert Heijn' } },
  { type: 'node', lat: 52.0915, lon: 5.1200, tags: { shop: 'convenience', brand: 'Albert Heijn', name: 'AH to go' } },
  { type: 'node', lat: 52.0950, lon: 5.1300, tags: { shop: 'supermarket', name: 'PLUS Jansen' } },
  { type: 'node', lat: 52.2, lon: 5.3, tags: { shop: 'supermarket', name: 'Buurtsuper', opening_hours: 'Mo-Sa 08:00-20:00' } },
  { type: 'node', lat: 52.0920, lon: 5.1220, tags: { shop: 'convenience', name: 'Toko Lim' } },
  { type: 'node', lat: 52.0921, lon: 5.1221, tags: { shop: 'convenience' } },
] };
const SHOPS = ['Albert Heijn', 'Jumbo', 'Lidl', 'Dirk', 'Plus'];

test('ketens herkennen op merk of naam; AH to go en onbekende winkels tellen niet', () => {
  assert.equal(N.canonical('Albert Heijn', 'Albert Heijn XL'), 'albert heijn');
  assert.equal(N.canonical('AH', ''), 'albert heijn');
  assert.equal(N.canonical('Albert Heijn', 'AH to go'), null);
  assert.equal(N.canonical('', 'Dirk van den Broek'), 'dirk');
  assert.equal(N.canonical('ALDI SÜD', ''), 'aldi sud');
  assert.equal(N.canonical('', 'PLUS Jansen'), 'plus');
  assert.equal(N.canonical('', 'Buurtsuper'), null);
  assert.equal(N.keyOfShop('Lidl Duitsland'), 'lidl');
  assert.equal(N.keyOfShop('SPAR'), 'spar');
  assert.match(N.overpassQuery([50.7, 3.3, 53.6, 7.3]), /\(50\.7,3\.3,53\.6,7\.3\)/);
  assert.deepEqual(N.tiles([50, 3, 52, 7], 2, 2), [[50, 3, 51, 5], [50, 5, 51, 7], [51, 3, 52, 5], [51, 5, 52, 7]]);
});

test('vakken van 0,25°: wekelijks gemaakt, de app haalt alleen de vakken rond je plek', () => {
  const cells = N.toCells(N.collect(OSM));
  assert.deepEqual(Object.keys(cells).sort(), ['52.00_5.00', '52.00_5.25']);
  assert.deepEqual(cells['52.00_5.00'].lidl, [[52.091, 5.121]]);
  assert.deepEqual(cells['52.00_5.00']._, [[52.092, 5.122, 'Toko Lim']], 'winkels zonder keten met naam apart (zonder naam niet)');
  assert.deepEqual(cells['52.00_5.25']._, [[52.2, 5.3, 'Buurtsuper', 'Mo-Sa 08:00-20:00']], 'met openingstijden');
  assert.deepEqual(N.cellsAround(52.09, 5.12, 6), ['52.00_5.00']);
  assert.deepEqual(N.cellsAround(52.24, 5.12, 6), ['52.00_5.00', '52.25_5.00'], 'vlak bij de rand: ook het buurvak');
  const s = N.storesFor(Object.values(cells), SHOPS);
  assert.deepEqual(Object.keys(s).sort(), ['Albert Heijn', 'Dirk', 'Lidl', 'Plus']);
  assert.equal(s['Albert Heijn'].length, 1, 'AH to go telt niet');
});

test('openingstijden en winkels zonder keten', () => {
  const osm = { elements: [{ type: 'node', lat: 52.0910, lon: 5.1210, tags: { shop: 'supermarket', brand: 'Lidl', opening_hours: 'Mo-Sa 08:00-21:00; Su 10:00-18:00' } },
    { type: 'node', lat: 52.0911, lon: 5.1211, tags: { shop: 'supermarket', brand: 'Lidl', opening_hours: 'x'.repeat(300) } }] };
  const c = N.collect(osm);
  assert.deepEqual(c.lidl[0], [52.091, 5.121, 'Mo-Sa 08:00-21:00; Su 10:00-18:00'], 'openingstijden als derde waarde');
  assert.deepEqual(c.lidl[1], [52.0911, 5.1211], 'te lange openingstijden weggelaten');
  const q = N.overpassQuery([50, 3, 51, 4]);
  assert.ok(q.includes('nwr["shop"="supermarket"](50,3,51,4)') && q.includes('nwr["shop"="convenience"](50,3,51,4)'), 'alle supermarkten en buurtwinkels, met exacte waarden');
  assert.ok(!/\]\["name"\]\(/.test(q), 'geen trage filter "heeft een naam"');
  const cells = Object.values(N.toCells(N.collect(OSM)));
  const s = N.storesFor(cells, ['Toko Lim', 'Buurtsuper', 'Onbekend']);
  assert.deepEqual(s, { 'Toko Lim': [[52.092, 5.122]], Buurtsuper: [[52.2, 5.3, 'Mo-Sa 08:00-20:00']] }, 'eigen winkel op naam gevonden');
  const me = [52.0907, 5.1214];
  const loc = N.localFor(cells, me, 6);
  assert.deepEqual(loc.map((x) => x.name), ['Toko Lim'], 'binnen 6 km, de Buurtsuper (15 km) niet');
  assert.ok(loc[0].m > 100 && loc[0].m < 200 && loc[0].pt[0] === 52.092);
  assert.deepEqual(N.nearest({ Lidl: [[52.2, 5.3], [52.0910, 5.1210, 'Mo-Fr 08:00-20:00']] }, 'Lidl', me), { km: 0.04, hours: 'Mo-Fr 08:00-20:00' });
  assert.strictEqual(N.nearest({}, 'Lidl', me), null);
});

test('afstand: dichtstbijzijnde vestiging per winkel; liggen twee winkels naast elkaar?', () => {
  const s = N.storesFor(Object.values(N.toCells(N.collect(OSM))), SHOPS), me = [52.09, 5.12];
  assert.equal(N.nearestKm(s, 'Lidl', me), 0.13);
  assert.equal(N.nearestKm(s, 'Jumbo', me), null);
  assert.equal(N.apartM(s, 'Lidl', 'Dirk'), 206);
  assert.ok(N.apartM(s, 'Lidl', 'Albert Heijn') > 4000);
});

test('moeite van extra winkels: naast een andere winkel goedkoop, ver weg duur', () => {
  const s = N.storesFor(Object.values(N.toCells(N.collect(OSM))), SHOPS), me = [52.09, 5.12];
  const cost = N.costFor(s, me, 3);
  assert.equal(cost(['Lidl']), 0);
  assert.equal(cost(['Lidl', 'Dirk']), 1, 'Dirk ligt 206 m van Lidl: € 1');
  assert.equal(cost(['Lidl', 'Albert Heijn']), 6, 'Albert Heijn ruim 5 km weg: dubbel');
  assert.equal(cost(['Lidl', 'Plus']), 3, 'gewone afstand: € 3');
  assert.equal(cost(['Lidl', 'Jumbo']), 3, 'niet gevonden: gewone drempel');
  // in het advies
  const items = [{ name: 'A', qty: 1, pm: { Lidl: 5, Dirk: 3.5 } }, { name: 'B', qty: 1, pm: { Lidl: 2, Dirk: 3.6 } }];
  assert.equal(D.shopPlan(items).advice, 1, 'zonder afstand: € 1,50 is minder dan € 3');
  const p = D.shopPlan(items, { cost });
  assert.equal(p.advice, 2, 'Dirk naast Lidl: € 1,50 is genoeg');
  assert.equal(p.options[1].need, 1);
});

test('naast elkaar telt alleen bij de vestiging waar je echt heen gaat (de dichtstbijzijnde), niet ergens anders in de stad', () => {
  const stores = { 'Albert Heijn': [[52.0910, 5.1100], [52.1200, 5.0500]], Dirk: [[52.1206, 5.0505], [52.0700, 5.1500]] };
  const me = [52.0900, 5.1100];
  assert.equal(N.apartM(stores, 'Albert Heijn', 'Dirk') < 100, true, 'ergens in de stad liggen ze naast elkaar');
  const r = N.route(stores, me, ['Albert Heijn', 'Dirk']);
  assert.equal(r[0].shop, 'Albert Heijn');
  assert.equal(r[1].next, null, 'maar niet bij de Albert Heijn om de hoek');
  assert.equal(N.costFor(stores, me, 3)(['Albert Heijn', 'Dirk']), 3);
  const stores2 = { 'Albert Heijn': [[52.0910, 5.1100]], Dirk: [[52.0915, 5.1120], [52.0700, 5.1500]] };
  const r2 = N.route(stores2, me, ['Albert Heijn', 'Dirk']);
  assert.deepEqual([r2[1].next.to, r2[1].next.m < 400], ['Albert Heijn', true]);
});
