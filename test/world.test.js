// Zoeken in alle bronnen: alleen passende resultaten, nieuw/tweedehands/buitenland apart, van laag naar hoog.
const test = require('node:test');
const assert = require('node:assert');
const W = require('../lib/world');

test('relevant: alle zoekwoorden in de titel, accessoires en onderdelen eruit', () => {
  assert.ok(W.relevant('Philips Airfryer XL HD9270/90 zwart', 'philips airfryer xl'));
  assert.ok(W.relevant('PHILIPS Airfryer-XL Essential', 'philips airfryer xl'), 'koppelteken en hoofdletters');
  assert.ok(!W.relevant('Tefal Easy Fry XXL', 'philips airfryer xl'), 'ander product');
  assert.ok(!W.relevant('Bakpapier voor Philips Airfryer XL (100 stuks)', 'philips airfryer xl'), 'accessoire "voor"');
  assert.ok(!W.relevant('Siliconen mand compatible with Philips Airfryer XL', 'philips airfryer xl'), 'accessoire "compatible"');
  assert.ok(W.relevant('Hoes voor iPhone 15', 'hoes iphone 15'), 'accessoire gezocht: dan wel');
  assert.ok(W.relevant('Wat dan ook', '8710103999999'), 'barcode: de bron zocht al op barcode');
  assert.ok(!W.relevant('Bakpapier voor Philips Airfryer XL', '8710103999999'), 'barcode: accessoires er wel uit');
  assert.ok(!W.relevant('', 'airfryer'));
});

test('rows en group: supermarkt, webshops, bol en eBay; nieuw, tweedehands en buitenland apart, van laag naar hoog', () => {
  const rows = W.rows({
    local: [{ name: 'AH Pindakaas', size: '600 g', minPrice: 2.19, shops: 1, cheapest: 'Albert Heijn', q: 'AH Pindakaas 600 g' }],
    web: [{ name: 'Philips Airfryer XL', ean: '871', minPrice: 129, shops: 2, cheapest: 'bol', img: 'https://b/1.jpg' }],
    ebay: [
      { id: 'a', title: 'Philips Airfryer XL', price: 65, ship: 6.95, cond: 'gebruikt', used: true, img: '', url: 'https://ebay.nl/a', country: 'NL', market: 'NL' },
      { id: 'b', title: 'Philips Airfryer XL', price: 104.9, ship: 14.99, cond: 'nieuw', used: false, img: '', url: 'https://ebay.de/b', country: 'DE', market: 'DE' },
      { id: 'c', title: 'Philips Airfryer XL', price: 99, ship: null, cond: 'nieuw', used: false, img: '', url: 'https://ebay.nl/c', country: 'NL', market: 'NL' },
      { id: 'd', title: 'Philips Airfryer XL', price: 99, ship: null, cond: 'nieuw', used: false, img: '', url: 'https://ebay.nl/c', country: 'NL', market: 'NL' },
      { id: 'e', title: 'Philips Airfryer XL', price: 40, ship: null, cond: 'voor onderdelen', used: true, img: '', url: 'https://ebay.nl/e', country: 'NL', market: 'NL' },
    ],
  });
  const g = W.group(rows);
  assert.deepStrictEqual(g.nieuw.map((r) => [r.src, r.price]), [['ebay', 99], ['web', 129], ['super', 2.19]].sort((a, b) => a[1] - b[1]));
  assert.deepStrictEqual(g.tweedehands.map((r) => [r.cond, r.price]), [['voor onderdelen', 40], ['gebruikt', 65]]);
  assert.deepStrictEqual(g.buitenland.map((r) => [r.country, r.price, r.ship]), [['DE', 104.9, 14.99]]);
  const sup = g.nieuw.find((r) => r.src === 'super');
  assert.deepStrictEqual([sup.title, sup.shop, sup.shops, sup.q], ['AH Pindakaas 600 g', 'Albert Heijn', 1, 'AH Pindakaas 600 g']);
  assert.strictEqual(g.nieuw.filter((r) => r.url === 'https://ebay.nl/c').length, 1, 'dubbele weg');
});

test('group: filter op zoekwoorden en per groep hooguit 12', () => {
  const many = Array.from({ length: 20 }, (_, i) => ({ id: String(i), title: i === 3 ? 'Hoes voor Airfryer' : 'Airfryer ' + i, price: 50 - i, ship: null, cond: 'nieuw', used: false, img: '', url: 'u' + i, country: 'NL', market: 'NL' }));
  const g = W.group(W.rows({ ebay: many }), 'airfryer');
  assert.strictEqual(g.nieuw.length, 12);
  assert.ok(!g.nieuw.some((r) => /Hoes/.test(r.title)));
  assert.ok(g.nieuw.every((r, i) => i === 0 || g.nieuw[i - 1].price <= r.price));
});

test('links: Marktplaats, Amazon, 2dehands, eBay, Google Shopping en vergelijkers/webshops met de zoekterm', () => {
  const l = W.links('philips airfryer xl');
  assert.deepStrictEqual(l.map((x) => x.name), ['Marktplaats', 'Amazon.nl', '2dehands', 'eBay', 'Google Shopping', 'bol', 'Coolblue', 'Tweakers Pricewatch', 'Beslist.nl', 'Kieskeurig', 'Vinted']);
  assert.strictEqual(l[0].url, 'https://www.marktplaats.nl/q/philips+airfryer+xl/');
  assert.strictEqual(l[1].url, 'https://www.amazon.nl/s?k=philips%20airfryer%20xl');
  assert.ok(l.every((x) => x.url.startsWith('https://') && /airfryer/.test(x.url)));
  assert.deepStrictEqual(W.links('  '), []);
});

test('products: passende producten uit alle databases, geen dubbele, hooguit 8 per bron en 16 samen', () => {
  const P = (code, name, brand, img = '') => ({ code, name, brand, qty: '', img });
  const off = [P('1', 'Pindakaas', 'Calvé'), P('2', 'Pindakaas naturel', 'AH'), P('3', 'Hagelslag', 'De Ruijter'), P('1', 'Pindakaas', 'Calvé')];
  const obf = [P('9', 'Pindakaas lippenbalsem', 'Merk X')];
  const ol = Array.from({ length: 12 }, (_, i) => P('97890000000' + String(i).padStart(2, '0'), 'Pindakaas kookboek ' + i, 'Auteur'));
  const l = W.products([{ db: 'Open Food Facts', items: off }, { db: 'Open Beauty Facts', items: obf }, { db: 'Open Library', items: ol }], 'pindakaas');
  assert.deepStrictEqual(l.slice(0, 3).map((x) => [x.code, x.db]), [['1', 'Open Food Facts'], ['2', 'Open Food Facts'], ['9', 'Open Beauty Facts']]);
  assert.ok(!l.some((x) => x.code === '3'), 'hagelslag past niet');
  assert.strictEqual(l.filter((x) => x.code === '1').length, 1, 'dubbele weg');
  assert.strictEqual(l.filter((x) => x.db === 'Open Library').length, 8, 'hooguit 8 per bron');
  assert.ok(l.length <= 16);
  assert.deepStrictEqual(W.products([{ db: 'x', items: null }], 'a'), []);
});

test('openPrice: nieuwste prijs in euro uit Open Prices, met winkel, plaats en datum', () => {
  const items = [
    { price: null, currency: 'EUR', date: '2026-11-30' },
    { price: 3.49, currency: 'EUR', date: '2026-11-20', location: { osm_name: 'Jumbo', osm_address_city: 'Utrecht', osm_address_country: 'Nederland' } },
    { price: 2.99, currency: 'EUR', date: '2026-10-01', location: { osm_name: 'Lidl' } },
  ];
  assert.deepStrictEqual(W.openPrice({ items }), { price: 3.49, shop: 'Jumbo', place: 'Utrecht', date: '2026-11-20' });
  assert.strictEqual(W.openPrice({ items: [{ price: 4, currency: 'USD', date: '2026-11-01' }] }), null, 'geen euro');
  assert.strictEqual(W.openPrice(null), null);
});

test('fromOpenLibrary: boeken met ISBN (liefst 13 cijfers), omslag en auteur', () => {
  const j = { docs: [
    { title: 'Het pindakaas kookboek', author_name: ['Jan Jansen'], isbn: ['9031234567', '9789031234567'], cover_i: 123 },
    { title: 'Zonder ISBN', author_name: ['X'] },
    { title: 'Zonder omslag', isbn: ['9789000000017'] },
  ] };
  assert.deepStrictEqual(W.fromOpenLibrary(j), [
    { code: '9789031234567', name: 'Het pindakaas kookboek', brand: 'Jan Jansen', qty: 'boek', img: 'https://covers.openlibrary.org/b/id/123-M.jpg' },
    { code: '9789000000017', name: 'Zonder omslag', brand: '', qty: 'boek', img: '' },
  ]);
  assert.deepStrictEqual(W.fromOpenLibrary(null), []);
});
