const test = require('node:test');
const assert = require('node:assert');
const R = require('../lib/recent');
const Shops = require('../lib/shops');

test('keyOf: barcode of zoekvraag (hoofdletters maken niet uit)', () => {
  assert.strictEqual(R.keyOf({ code: '871' }), 'c:871');
  assert.strictEqual(R.keyOf({ q: ' Calvé Pindakaas ' }), 'q:calvé pindakaas');
  assert.strictEqual(R.keyOf({}), '');
});

test('add: nieuwste bovenaan, dubbel wordt verplaatst, bekende foto en prijs blijven bewaard, hooguit 12', () => {
  let l = R.add([], { code: '1', name: 'A', price: 2, shop: 'Lidl', img: 'a.jpg' });
  l = R.add(l, { q: 'pindakaas', name: 'pindakaas' });
  l = R.add(l, { code: '1', name: 'A' });
  assert.deepStrictEqual(l.map(R.keyOf), ['c:1', 'q:pindakaas']);
  assert.strictEqual(l[0].price, 2); assert.strictEqual(l[0].img, 'a.jpg');
  for (let i = 0; i < 20; i++) l = R.add(l, { code: String(100 + i), name: 'x' });
  assert.strictEqual(l.length, 12);
  assert.deepStrictEqual(R.add(l, {}), l, 'zonder barcode of zoekvraag: niets');
});

test('patch: prijs/foto bijwerken zonder de volgorde te veranderen', () => {
  const l = [{ code: '1', name: 'A' }, { code: '2', name: 'B' }];
  const p = R.patch(l, 'c:2', { price: 1.5, shop: 'Jumbo', img: '' });
  assert.deepStrictEqual(p.map((x) => [x.code, x.price, x.shop]), [['1', undefined, undefined], ['2', 1.5, 'Jumbo']]);
  assert.strictEqual(p[1].img, undefined, 'lege foto overschrijft niets');
  assert.deepStrictEqual(R.patch(l, 'c:9', { price: 1 }), l);
});

test('vaste boodschappen: aan/uit, startprijs bewaard, verschil sinds toevoegen', () => {
  let r = R.toggleFav([], { code: '1', name: 'Calvé Pindakaas 350 g', price: 3.49, shop: 'AH' });
  assert.strictEqual(r.on, true); assert.strictEqual(r.favs[0].p0, 3.49);
  assert.ok(R.has(r.favs, { code: '1' }));
  let f = R.patch(r.favs, 'c:1', { price: 2.99, shop: 'Lidl' });
  assert.strictEqual(R.change(f[0]), -0.5);
  assert.strictEqual(f[0].p0, 3.49, 'startprijs blijft');
  assert.strictEqual(R.change({ price: 2 }), null, 'zonder startprijs geen verschil');
  r = R.toggleFav(f, { code: '1' });
  assert.strictEqual(r.on, false); assert.strictEqual(r.favs.length, 0);
});

test('splitMine: mijn winkels apart (hoofdletters maken niet uit), zonder keuze alles', () => {
  const rows = [{ shop: 'Lidl', price: 1 }, { shop: 'SPAR', price: 2 }, { shop: 'Albert Heijn', price: 3 }, { shop: 'bol', price: 4 }];
  const s = Shops.splitMine(rows, ['Albert Heijn', 'Spar']);
  assert.deepStrictEqual(s.mine.map((x) => x.shop), ['SPAR', 'Albert Heijn']);
  assert.deepStrictEqual(s.rest.map((x) => x.shop), ['Lidl', 'bol']);
  assert.deepStrictEqual(Shops.splitMine(rows, []), { mine: rows, rest: [] });
  assert.deepStrictEqual(Shops.splitMine(rows, null), { mine: rows, rest: [] });
});

test('Duitse winkels: namen en zoeklinks (Google, alleen binnen de site van de winkel)', () => {
  const names = Shops.DE_SHOPS.map((x) => x.name);
  for (const n of ['REWE', 'EDEKA', 'Aldi Süd', 'Aldi Nord', 'Lidl Duitsland', 'Kaufland', 'Netto', 'Penny', 'dm', 'Rossmann']) assert.ok(names.includes(n), n);
  assert.deepStrictEqual(Shops.deLinks('calvé pindakaas', ['REWE', 'dm', 'Jumbo']), [
    { name: 'REWE', url: 'https://www.google.de/search?q=calv%C3%A9%20pindakaas%20site%3Arewe.de' },
    { name: 'dm', url: 'https://www.google.de/search?q=calv%C3%A9%20pindakaas%20site%3Adm.de' },
  ], 'alleen Duitse winkels, in jouw volgorde');
  assert.deepStrictEqual(Shops.deLinks('', ['REWE']), []);
  assert.ok(Shops.isDe('rewe') && !Shops.isDe('Lidl'), 'Lidl zonder "Duitsland" is de Nederlandse');
});
