// Winkel zoeken bij Lijstjes, en producten van een nieuwe winkel uit open bronnen.
const test = require('node:test');
const assert = require('node:assert');
const S = require('../lib/shopfind');

const NAMES = ['Albert Heijn', 'Jumbo', 'Lidl', 'Hema', 'Kruidvat', 'Etos', 'Action', 'Dirk', 'Edeka', 'REWE', 'Buurtsuper Jansen'];

test('winkels zoeken: hoofdletters en accenten maken niet uit, begin van de naam eerst', () => {
  assert.deepStrictEqual(S.matchShops('lidl', NAMES), { hits: ['Lidl'], exact: 'Lidl' });
  assert.strictEqual(S.matchShops('HÉMA', NAMES).exact, 'Hema');
  const r = S.matchShops('e', NAMES);
  assert.deepStrictEqual(r.hits.slice(0, 2), ['Etos', 'Edeka'], 'namen die met e beginnen eerst (korte eerst)');
  assert.strictEqual(r.exact, null);
  assert.deepStrictEqual(S.matchShops('jansen', NAMES).hits, ['Buurtsuper Jansen'], 'ook een woord midden in de naam');
  assert.deepStrictEqual(S.matchShops('  ', NAMES), { hits: [], exact: null });
  assert.deepStrictEqual(S.matchShops('lidl', ['Lidl', 'lidl', 'LIDL']).hits, ['Lidl'], 'dubbele namen één keer');
  assert.ok(S.matchShops('a', NAMES, 3).hits.length <= 3);
});

test('zelfde winkel: exacte naam of naam met plaats erachter, niet een ander woord dat zo begint', () => {
  assert.ok(S.sameShop('Action', 'action'));
  assert.ok(S.sameShop('Kruidvat Amsterdam Centrum', 'Kruidvat'));
  assert.ok(!S.sameShop('Satisfaction', 'Action'));
  assert.ok(!S.sameShop('Actionstore', 'Action'));
  assert.ok(!S.sameShop('', 'Action'));
});

const LOC = (id, name, cc, n, brand) => ({ id, osm_name: name, osm_brand: brand || null, osm_address_country_code: cc, osm_address_city: 'Stad' + id, price_count: n });

test('vestigingen kiezen: alleen deze winkel, met prijzen, eigen landen eerst, meeste prijzen eerst', () => {
  const items = [LOC(1, 'Action', 'FR', 120), LOC(2, 'Action', 'NL', 3), LOC(3, 'Satisfaction', 'NL', 50), LOC(4, 'Action', 'BE', 9), LOC(5, 'Action', 'NL', 0), LOC(6, 'Winkel 12', 'DE', 7, 'Action')];
  assert.deepStrictEqual(S.pickLocations(items, 'Action').map((l) => l.id), [4, 6, 2], 'NL/BE/DE, geen Frankrijk, geen Satisfaction, geen 0 prijzen; merk telt ook');
  assert.deepStrictEqual(S.pickLocations(items, 'Action', { prefer: ['DE'] }).map((l) => l.id), [6]);
  assert.deepStrictEqual(S.pickLocations([LOC(1, 'Action', 'FR', 120), LOC(7, 'Action', 'PL', 3)], 'Action').map((l) => l.id), [1, 7], 'niets in eigen landen: dan andere landen');
  assert.strictEqual(S.pickLocations(Array.from({ length: 9 }, (_, i) => LOC(i + 1, 'Action', 'NL', i + 1)), 'Action').length, 5, 'hooguit 5');
  assert.deepStrictEqual(S.pickLocations(null, 'Action'), []);
});

const P = (o) => ({ type: 'PRODUCT', currency: 'EUR', price: 1, date: '2026-01-30', product_code: '8710398518170', product_name: 'MIEL BBQ DORITOS',
  product: { product_name: 'Doritos Bits Honey BBQ Flavour', quantity: '115 gram', image_url: null }, location: { osm_address_city: 'Jette', osm_address_country_code: 'BE' }, ...o });

test('prijzen uit Open Prices: nette naam, nieuwste prijs per product, rommel overgeslagen', () => {
  const out = S.fromPrices([
    P({}),
    P({ price: 1.29, date: '2026-03-01' }),
    P({ product_code: '1', product: { product_name: '' }, product_name: 'Handzeep', price: 2.5, price_is_discounted: true }),
    P({ type: 'CATEGORY', product_code: null, product: null, product_name: null, category_tag: 'en:bananas', price: 1.99 }),
    P({ product_code: '2', product: { product_name: 'Duur in dollars' }, currency: 'USD' }),
    P({ product_code: '3', product: { product_name: 'Nul' }, price: 0 }),
    P({ product_code: '4', product: { product_name: '' }, product_name: '' }),
  ]);
  assert.deepStrictEqual(out.map((x) => x.name), ['Doritos Bits Honey BBQ Flavour', 'Handzeep'], 'alfabetisch');
  assert.deepStrictEqual(out[0], { name: 'Doritos Bits Honey BBQ Flavour', qty: '115 gram', price: 1.29, ean: '8710398518170', date: '2026-03-01', place: 'Jette', country: 'BE', promo: false, img: '', src: 'Open Prices' });
  assert.strictEqual(out[1].promo, true);
  assert.strictEqual(out[1].ean, '', 'geen geldige barcode: leeg');
});

test('webshopcatalogus en folders: alleen deze winkel', () => {
  const cat = { shops: ['Coolblue', 'Action'], items: [['Koelkast', 64900, 0, '8806094955121'], ['Kaarsen 10 stuks', 199, 1, ''], ['Theelichtjes', 99, 1, '8712345678906']] };
  assert.deepStrictEqual(S.fromCatalog(cat, 'action'), [
    { name: 'Kaarsen 10 stuks', qty: '', price: 1.99, ean: '', date: '', place: '', country: '', promo: false, img: '', src: 'Webshop' },
    { name: 'Theelichtjes', qty: '', price: 0.99, ean: '8712345678906', date: '', place: '', country: '', promo: false, img: '', src: 'Webshop' },
  ]);
  assert.deepStrictEqual(S.fromCatalog(null, 'Action'), []);
  const folders = [{ key: 'nettorama', shop: 'Nettorama', product: 'Coca-Cola', size: '1,5 liter', price: 1.49, deal: '2e halve prijs', until: '2026-12-08' },
    { key: 'ah', shop: 'Albert Heijn', product: 'Kaas', size: '', price: 3, deal: '' }];
  assert.deepStrictEqual(S.fromFolders(folders, 'Nettorama'), [
    { name: 'Coca-Cola 1,5 liter', qty: '', price: 1.49, ean: '', date: '', place: '', country: '', promo: true, img: '', src: 'Folder', deal: '2e halve prijs', until: '2026-12-08' },
  ]);
  assert.deepStrictEqual(S.fromFolders(folders, 'Action'), []);
});

test('samenvoegen: dubbele producten één keer (webshop gaat voor), hooguit 200', () => {
  const a = { name: 'Theelichtjes', price: 0.99, ean: '8712345678906', src: 'Webshop' };
  const b = { name: 'Theelichtjes 100 st', price: 1.19, ean: '8712345678906', src: 'Open Prices' };
  const c = { name: 'theelichtjes', price: 1.5, ean: '', src: 'Open Prices' };
  const d = { name: 'Handzeep', price: 2.5, ean: '', src: 'Open Prices' };
  assert.deepStrictEqual(S.merge([[a], [b, c, d]]).map((x) => x.src + ':' + x.name), ['Open Prices:Handzeep', 'Webshop:Theelichtjes']);
  const many = Array.from({ length: 300 }, (_, i) => ({ name: 'Product ' + String(i).padStart(3, '0'), price: 1, ean: '', src: 'Open Prices' }));
  assert.strictEqual(S.merge([many]).length, 200);
});
