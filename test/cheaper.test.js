const test = require('node:test');
const assert = require('node:assert');
const C = require('../lib/cheaper');

// Rijen zoals de app ze krijgt: via de zoeklijst, zodat het merk eraf is.
const row = (b, n, s, p, shop = 'Jumbo') => {
  const r = { name: n.toLowerCase().startsWith(b.toLowerCase()) ? n : b + ' ' + n, size: s, own: require('../lib/match').canon(require('../lib/match').stripSize(n.toLowerCase().startsWith(b.toLowerCase()) ? n.slice(b.length) : n)), offers: (Array.isArray(p) ? p : [p]).map((price, i) => ({ shop: i ? 'Dirk' : shop, price, at: '2027-01-01' })) };
  r.q = r.name + ' ' + s; return r;
};
const price = (r) => (r.offers.length ? r.offers.reduce((a, o) => (o.price < a.price ? o : a)) : null);
const vind = (old, ...rows) => C.find(old, [old, ...rows], { price });

test('hetzelfde soort product van een goedkoper merk', () => {
  const b = vind(row('Honig', 'Spaghetti', '500 g', 1.99), row('Jumbo', 'Spaghetti', '500 g', 0.79), row('Jumbo', 'Volkoren Spaghetti', '500 g', 0.69));
  assert.strictEqual(b.row.name, 'Jumbo Spaghetti');
  assert.strictEqual(b.save, 1.2);
  assert.deepStrictEqual(b.left, []);
  assert.strictEqual(b.shop, 'Jumbo');
});

test('een ander soort is geen wissel: volkoren, zero, halfvol, bio, smaak, aantal lagen', () => {
  const niet = (a, b) => {
    assert.strictEqual(vind(row(...a, 5), row(...b, 3)), null, a.join(' ') + ' → ' + b.join(' '));
    assert.ok(vind(row(...a, 5), row('Huismerk', a[1] === 'Zero' ? 'Cola zero' : a[1], a[2], 3)), a.join(' ') + ': van dezelfde soort wel'); // anders zegt de regel hierboven niets
  };
  niet(['Honig', 'Spaghetti', '500 g'], ['Jumbo', 'Spaghetti volkoren', '500 g']);
  niet(['Campina', 'Halfvolle melk', '1 l'], ['Jumbo', 'Volle melk', '1 l']);
  niet(['Campina', 'Biologische halfvolle melk', '1 l'], ['Jumbo', 'Halfvolle melk', '1 l']);
  niet(['Coca-Cola', 'Zero', '1,5 l'], ['G\'woon', 'Cola', '1,5 l']);
  niet(['Lay\'s', 'Chips paprika', '200 g'], ['Jumbo', 'Chips naturel', '200 g']);
  niet(['Page', 'Toiletpapier 4-laags', '8 stuks'], ['Jumbo', 'Toiletpapier 3-laags', '8 stuks']);
  niet(['Calvé', 'Pindakaas met stukjes pinda', '600 g'], ['Jumbo', 'Pindakaas', '600 g']);
  niet(['Jumbo', 'Hagelslag melk', '600 g'], ['G\'woon', 'Hagelslag puur', '600 g']);
});

test('wat er meer of anders bij staat telt als "lijkt erop"', () => {
  const b = vind(row('Unox', 'Knakworst Knaks', '400 g', 2.49), row('G\'woon', 'Knakworsten', '400 g', 1.25));
  assert.strictEqual(b.row.name, 'G\'woon Knakworsten');
  assert.deepStrictEqual(b.left, ['knaks']);
  // Staat er bij het nieuwe iets wat het oude niet heeft ("met kaas"), dan is het iets anders.
  assert.strictEqual(vind(row('Unox', 'Knakworsten', '400 g', 2.49), row('G\'woon', 'Knakworsten met kaas', '400 g', 1)), null);
});

test('bij shampoo en douchegel gaat het om de geur: dan alleen precies hetzelfde', () => {
  assert.strictEqual(vind(row('Gliss', 'Shampoo total repair', '250 ml', 6.99), row('Bonbebe', 'Shampoo', '300 ml', 1.95)), null);
});

test('ongeveer even groot, en per stuk, pak of liter goedkoper', () => {
  const old = row('Calvé', 'Pindakaas', '650 g', 4.35);
  assert.strictEqual(vind(old, row('Jumbo', 'Pindakaas', '350 g', 1.2)), null, 'veel kleiner');
  assert.strictEqual(vind(old, row('Jumbo', 'Pindakaas', '1,5 kg', 4)), null, 'veel groter');
  assert.strictEqual(vind(old, row('Jumbo', 'Pindakaas', '600 g', 4.3)), null, 'scheelt te weinig');
  assert.strictEqual(vind(old, row('Jumbo', 'Pindakaas', '600 g', 2)).row.size, '600 g');
  assert.strictEqual(vind(row('Calvé', 'Pindakaas Regular 12x', '350 g', 30), row('Jumbo', 'Pindakaas', '350 g', 1.2)), null, '12x in de naam: onduidelijk hoeveel je krijgt');
  assert.strictEqual(vind(row('Campina', 'Halfvolle melk', '1 l', 1.5), row('AH', 'Halfvolle melk 6-pack', '1 l', 1.34)), null, '6-pack met 1 l als maat: net zo');
});

test('een prijs die veel te laag is om waar te zijn telt niet, behalve als twee winkels hem hebben', () => {
  const old = row('Calvé', 'Pindakaas', '600 g', 4.35), gewoon = row('Jumbo', 'Pindakaas', '600 g', 2);
  assert.strictEqual(vind(old, row('Foutje', 'Pindakaas', '600 g', 0.2), gewoon).row.name, 'Jumbo Pindakaas');
  assert.strictEqual(vind(old, row('G\'woon', 'Pindakaas', '600 g', [0.69, 0.65]), gewoon).row.name, 'G\'woon Pindakaas');
  // Huismerken staan maar bij één winkel: dan telt het huismerk van een andere winkel als bewijs, ook als je alles bij Jumbo haalt.
  const sp = row('Honig', 'Spaghetti', '500 g', 2.05), ah = row('AH', 'Spaghetti', '500 g', 0.34, 'Albert Heijn'), ju = row('Jumbo', 'Spaghetti', '500 g', 0.32), duur = row('Merk', 'Spaghetti', '500 g', 1.9);
  const bijJumbo = (r) => r.offers.find((o) => o.shop === 'Jumbo') || null;
  assert.strictEqual(C.find(sp, [sp, ju, duur], { price: bijJumbo }).row.name, 'Merk Spaghetti');
  assert.strictEqual(C.find(sp, [sp, ah, ju, duur], { price: bijJumbo }).row.name, 'Jumbo Spaghetti');
});

test('onbekend soort of zonder prijs: geen voorstel', () => {
  assert.strictEqual(C.askText(row('Xyz', 'Flubbel', '1 stuk', 3)), '');
  assert.strictEqual(vind({ ...row('Honig', 'Spaghetti', '500 g', 2), offers: [] }, row('Jumbo', 'Spaghetti', '500 g', 0.79)), null);
});

test('merken die zelf een soort zijn', () => {
  assert.match(C.kindOf(row('Nutella', 'Nutella', '750 g', 5)), /hazelnootpasta/);
  assert.match(C.kindOf(row('Coca-Cola', 'Coca-Cola zero', '1,5 l', 2)), /^cola/);
});

test('rowOf: het product van het lijstje terugvinden, ook als het gescand is', () => {
  const rows = [row('Honig', 'Spaghetti', '500 g', 1.99)];
  assert.strictEqual(C.rowOf({ name: 'Honig Spaghetti 500 g', q: 'Honig Spaghetti 500 g' }, rows), rows[0]);
  assert.strictEqual(C.rowOf({ name: 'Kaas' }, rows), null, 'alleen een woord: geen product');
  const r = C.rowOf({ name: 'Calvé Pindakaas 650 g', ean: '1', mq: { name: 'Pindakaas', brand: 'Calvé', qty: '650 g' } }, rows);
  assert.strictEqual(r.own, 'pindakaas');
  assert.strictEqual(C.askText(r), 'pindakaas');
});
