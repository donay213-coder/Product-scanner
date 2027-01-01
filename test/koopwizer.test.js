const test = require('node:test');
const assert = require('node:assert');
const K = require('../lib/koopwizer'), M = require('../lib/match'), S = require('../lib/search');

const DAY = 864e5, NOW = Date.parse('2027-01-01T08:00:00Z');
const offer = (retailer, priceCents, url, more = {}) => ({ retailer, retailerName: retailer, priceCents, regularPriceCents: null, url, observedAt: '2027-01-01T01:49:00Z', promo: null, ...more });
const answer = (...data) => ({ data, meta: { canonical: 'https://www.koopwizer.com/search?q=x' } });
const calve = { id: 'g1', name: 'Smeuïge Pindakaas Regular', brand: 'Calvé', offers: [
  offer('dirk', 435, 'https://www.dirk.nl/boodschappen/brood-beleg-koek/broodbeleg/calv%c3%a9%20pindakaas/44287'),
  offer('aldi', 465, 'https://www.aldi.nl/product/pindakaas-91225251.html'),
  offer('dekamarkt', 465, 'https://www.dekamarkt.nl/producten/brood-beleg-koek/broodbeleg/calv%C3%A9-pindakaas-650-g/44287'),
  offer('hoogvliet', 465, 'https://hoogvliet.nl/product/calve-smeuige-pindakaas-regular-690871000'),
  offer('albertheijn', 475, 'https://www.ah.nl/producten/product/wi220739/calve-pindakaas-pot'),
  offer('jumbo', 475, 'https://www.jumbo.com/producten/calve-pindakaas-regular-650-g-216435STK')] };
const chain = (key, rows) => ({ key, items: rows.map(([n, p, s, l]) => M.prepareItem({ n, p, s, l: l || '' })) });
const shops = () => [
  chain('ah', [['Calvé Pindakaas pot', 4.49, '650 g', 'wi220739/calve-pindakaas-pot'], ['Calvé Pindakaas pot', 3.49, '350 g', 'wi3579/calve-pindakaas-pot']]),
  chain('dirk', [['Calvé Pindakaas', 3.99, '650 g', '44287']]),
  chain('hoogvliet', [['Calvé Pindakaas', 4.19, '650 gram', 'calve-pindakaas']]),
  chain('plus', [['Calvé Pindakaas', 4.09, 'Per 650 g', 'calve-pindakaas-pot-650-g-1']]),
  { key: 'aldi', items: [] },
];
const q650 = M.buildQuery({ name: 'Pindakaas', brand: 'Calvé', qty: '650 g' });
const rows = (ch, q = q650) => Object.fromEntries(M.findSame(ch, q).map((m) => [m.chain, m]));

test('zoekvraag: zonder inhoud en het merk niet dubbel', () => {
  assert.strictEqual(K.queryText({ name: 'Pindakaas', brand: 'Calvé, Unilever' }), 'Calvé Pindakaas');
  assert.strictEqual(K.queryText({ name: 'Coca-Cola Zero Sugar 1,5 l', brand: 'Coca-Cola' }), 'Coca-Cola Zero Sugar');
  assert.strictEqual(K.queryText({ q: 'halfvolle melk 1 l' }), 'halfvolle melk');
  assert.ok(K.searchUrl('Calvé & co').endsWith('q=Calv%C3%A9%20%26%20co'));
});

test('grootte uit de naam of de link van een winkel', () => {
  assert.strictEqual(K.sizeIn('coca-cola-zero-4-x-1-5-liter'), '4 × 1,5 l');
  assert.strictEqual(K.sizeIn('coca-cola-zero-sugar-zero-cafeine-1,5-l-428559FLS'), '1,5 l');
  assert.strictEqual(K.sizeIn('coca-cola-zero-4x1500ml-fles'), '4 × 1,5 l');
  assert.strictEqual(K.sizeIn('calv%C3%A9-pindakaas-650-g'), '650 g');
  assert.strictEqual(K.sizeIn('calve-pindakaas-pot'), '');
  assert.strictEqual(K.sizeOf('Pindakaas', ['https://x.nl/p/pindakaas-350-g/1', 'https://y.nl/pindakaas-650-g-2']), '', 'spreken elkaar tegen: geen grootte');
});

test('parse: alleen bruikbare aanbiedingen, met datum en veilige links; een vreemd antwoord geeft null', () => {
  assert.strictEqual(K.parse(null), null);
  assert.strictEqual(K.parse({ error: 1 }), null);
  const got = K.parse(answer(calve, { id: 'x', name: 'Kapot', offers: [offer('albertheijn', 0, ''), offer('onbekend', 100, ''), { ...offer('jumbo', 100, ''), observedAt: null }] }));
  assert.strictEqual(got.items.length, 1);
  assert.deepStrictEqual([got.items[0].s, got.items[0].o.length, got.url], ['650 g', 6, 'https://www.koopwizer.com/search?q=x']);
  const js = K.parse({ data: [{ id: 'a', name: 'A', offers: [offer('jumbo', 100, 'javascript:alert(1)')] }], meta: { canonical: 'https://evil.example/' } });
  assert.deepStrictEqual([js.items[0].o[0].u, js.url], ['', 'https://www.koopwizer.com']);
});

test('apply: verse prijs op artikelnummer, op naam en als nieuw product; een winkel die KoopWizer niet heeft blijft staan', () => {
  const ch = shops(), added = K.apply(ch, K.parse(answer(calve)).items, { now: NOW }), r = rows(ch);
  assert.deepStrictEqual(Object.fromEntries(Object.entries(r).map(([k, m]) => [k, m.price])), { ah: 4.75, dirk: 4.35, hoogvliet: 4.65, plus: 4.09, aldi: 4.65, dekamarkt: 4.65, jumbo: 4.75 });
  assert.ok(r.ah.at && r.ah.kw && r.ah.url.includes('wi220739'));
  assert.strictEqual(r.plus.at, undefined, 'Plus komt nog uit Checkjebon');
  assert.strictEqual(ch[0].items[1].p, 3.49, 'de pot van 350 g is niet aangeraakt');
  assert.strictEqual(ch.find((c) => c.key === 'hoogvliet').items.length, 1, 'Hoogvliet: zelfde woorden en grootte, dus geen dubbel product');
  assert.deepStrictEqual(added.map((a) => a.key).sort(), ['aldi', 'dekamarkt', 'jumbo']);
  K.apply(ch, K.parse(answer(calve)).items, { now: NOW });
  assert.strictEqual(ch.find((c) => c.key === 'aldi').items.length, 1, 'twee keer hetzelfde antwoord geeft niets dubbel');
});

test('apply: een nieuwere Checkjebon-prijs blijft staan, een oudere niet', () => {
  const old = { ...calve, offers: [{ ...calve.offers[0], observedAt: '2026-12-20T01:00:00Z' }] };
  const ch = shops(); K.apply(ch, K.parse(answer(old)).items, { now: NOW, dates: { dirk: Date.parse('2026-12-31') } });
  assert.strictEqual(rows(ch).dirk.price, 3.99);
  const ch2 = shops(); K.apply(ch2, K.parse(answer(old)).items, { now: NOW, dates: { dirk: Date.parse('2026-12-01') } });
  assert.strictEqual(rows(ch2).dirk.price, 4.35);
});

test('apply: lang niet gezien (30 dagen) voegen we niet toe', () => {
  const gone = { ...calve, offers: [{ ...calve.offers[1], observedAt: '2026-11-10T01:00:00Z' }, calve.offers[2]] };
  const ch = shops(); K.apply(ch, K.parse(answer(gone)).items, { now: NOW });
  assert.strictEqual(rows(ch).aldi, undefined);
  assert.strictEqual(rows(ch).dekamarkt.price, 4.65);
});

test('apply: horen er verschillende groottes bij elkaar, dan alleen de zekere prijzen', () => {
  const mix = { ...calve, offers: [{ ...calve.offers[4], url: 'https://www.ah.nl/producten/product/wi3579/calve-pindakaas-pot' }, calve.offers[0], calve.offers[1]] };
  const ch = shops(); K.apply(ch, K.parse(answer(mix)).items, { now: NOW });
  assert.strictEqual(ch.find((c) => c.key === 'aldi').items.length, 0);
  assert.strictEqual(rows(ch).dirk.price, 4.35);
});

test('aanbieding: van-prijs en "2 voor", en na afloop weer de gewone prijs', () => {
  const promo = (o, type, label, minQuantity, validUntil) => ({ ...o, promo: { type, label, minQuantity, validUntil } });
  const p = { ...calve, offers: [promo({ ...calve.offers[0], priceCents: 399, regularPriceCents: 435 }, 'FIXED_PRICE', 'per pak 3,99', 1, '2027-01-05T22:59:59Z'), promo(calve.offers[4], 'BUNDLE_PRICE', '2 voor 8.00', 2, '2027-01-05T22:59:59Z')] };
  const ch = shops(); K.apply(ch, K.parse(answer(p)).items, { now: NOW });
  const r = rows(ch);
  assert.deepStrictEqual([r.dirk.price, r.dirk.was, r.ah.price, r.ah.deal], [3.99, 4.35, 4.75, '2 voor 8,00']);
  const ch2 = shops(); K.apply(ch2, K.parse(answer(p)).items, { now: NOW + 6 * DAY });
  const r2 = rows(ch2);
  assert.deepStrictEqual([r2.dirk.price, r2.dirk.was, r2.ah.deal], [4.35, 0, '']);
});

test('staat een product twee keer in een winkel, dan telt de verse prijs (ook bij zoeken)', () => {
  const ch = [shops()[0], chain('hoogvliet', [['Calvé Pindakaas', 3.49, '650 gram', 'a'], ['Calvé Pindakaas', 3.59, '650 gram', 'b']])];
  K.apply(ch, K.parse(answer(calve)).items, { now: NOW });
  assert.strictEqual(rows(ch).hoogvliet.price, 4.65);
  const res = S.searchLocal(S.buildIndex(ch, (k) => k), 'calve pindakaas').find((g) => /650/.test(g.size));
  assert.deepStrictEqual(res.offers.find((o) => o.shop === 'hoogvliet').price, 4.65);
});

test('zoekindex: toegevoegde producten zijn meteen te vinden, zonder opnieuw te bouwen', () => {
  const ch = shops(), ix = S.buildIndex(ch, (k) => k), n = ix.length;
  const added = K.apply(ch, K.parse(answer(calve)).items, { now: NOW });
  S.addToIndex(ix, added.map((a) => ({ shop: a.key, item: a.item })));
  assert.strictEqual(ix.length, n + added.length);
  const g = S.searchLocal(ix, 'calve pindakaas 650 g')[0];
  assert.ok(g.offers.some((o) => o.shop === 'aldi' && o.price === 4.65 && o.at > 0));
  assert.ok(g.offers.some((o) => o.shop === 'plus' && !o.at));
});

test('bewaren: na 6 uur opnieuw vragen, na 7 dagen weg, kapotte opslag geeft een lege', () => {
  const db = K.merge(K.empty(), 'calve pindakaas', K.parse(answer(calve)), NOW);
  assert.strictEqual(K.asked(db, 'calve pindakaas', NOW + 3600e3).u, 'https://www.koopwizer.com/search?q=x');
  assert.strictEqual(K.asked(db, 'calve pindakaas', NOW + 7 * 3600e3), null);
  assert.strictEqual(Object.keys(K.prune(db, NOW + 8 * DAY).p).length, 0);
  assert.deepStrictEqual(K.valid('x'), { q: {}, p: {} });
});

test('limiet: 45 per minuut, en wachten als KoopWizer dat vraagt', () => {
  const l = K.limiter(2, 1000);
  assert.deepStrictEqual([l.take(0), l.take(100), l.take(200) > 0, l.take(1001)], [0, 0, true, 0]);
  l.pause(5000, 2000);
  assert.ok(l.take(3000) > 0); assert.strictEqual(l.take(7100), 0);
});

test('datum van een prijs: die van KoopWizer, anders van de winkel bij Checkjebon', () => {
  const dates = K.readDates({ winkels: { plus: { h: 'abc', d: '2026-05-03' }, spar: { d: 'kapot' } } });
  assert.deepStrictEqual(Object.keys(dates), ['plus']);
  assert.strictEqual(K.dateOf({ chain: 'plus' }, dates), Date.parse('2026-05-03'));
  assert.strictEqual(K.dateOf({ chain: 'plus', at: NOW }, dates), NOW);
  assert.strictEqual(K.dateOf({ chain: 'lidl' }, dates), 0);
  assert.deepStrictEqual([K.isOld(NOW - 8 * DAY, NOW), K.isOld(NOW - 6 * DAY, NOW), K.isOld(0, NOW)], [true, false, false]);
});
