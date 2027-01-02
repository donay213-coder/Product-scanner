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
const q650 = M.buildQuery({ name: 'Pindakaas', brand: 'Calvé', qty: '650 g' });
const rows = (ch, q = q650) => Object.fromEntries(M.findSame(ch, q).map((m) => [m.chain, m]));
const load = (products, now = NOW, ch = []) => { K.apply(ch, K.parse(answer(...products)).items, { now }); return ch; };

test('zoekvraag: zonder inhoud en het merk niet dubbel', () => {
  assert.strictEqual(K.queryText({ name: 'Pindakaas', brand: 'Calvé, Unilever' }), 'Calvé Pindakaas');
  assert.strictEqual(K.queryText({ name: 'Coca-Cola Zero Sugar 1,5 l', brand: 'Coca-Cola' }), 'Coca-Cola Zero Sugar');
  assert.strictEqual(K.queryText({ q: 'halfvolle melk 1 l' }), 'halfvolle melk');
  assert.strictEqual(K.queryText({ name: 'Halfvolle melk', brand: 'Albert Heijn' }), 'AH Halfvolle melk', 'zo heet het huismerk bij KoopWizer');
  assert.ok(K.searchUrl('Calvé & co').endsWith('q=Calv%C3%A9%20%26%20co'));
  assert.ok(K.searchUrl('melk', { cheap: true }).endsWith('q=melk&sort=cheapest'));
  assert.ok(K.searchUrl('melk', { shops: 'lidl,aldi' }).endsWith('q=melk&retailers=lidl,aldi'));
  assert.ok(K.searchUrl('sondey', { page: 2 }).endsWith('q=sondey&page=2'));
});

test('grootte uit de naam of de link van een winkel', () => {
  assert.strictEqual(K.sizeIn('coca-cola-zero-4-x-1-5-liter'), '4 × 1,5 l');
  assert.strictEqual(K.sizeIn('coca-cola-zero-sugar-zero-cafeine-1,5-l-428559FLS'), '1,5 l');
  assert.strictEqual(K.sizeIn('coca-cola-zero-4x1500ml-fles'), '4 × 1,5 l');
  assert.strictEqual(K.sizeIn('calv%C3%A9-pindakaas-650-g'), '650 g');
  assert.strictEqual(K.sizeIn('calve-pindakaas-pot'), '');
  assert.strictEqual(K.sizeOf('Pindakaas', ['https://x.nl/p/pindakaas-350-g/1', 'https://y.nl/pindakaas-650-g-2']), '', 'spreken elkaar tegen: geen grootte');
  assert.strictEqual(K.sizeOf('Cola', ['https://x.nl/p/cola-8-stuks/1', 'https://y.nl/p/cola-8-x-250-ml/2']), '8 × 25 cl', 'een aantal zegt minder dan een inhoud');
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

test('merk: bekend, geen merk, of onbekend (dan raadt de app het uit de naam)', () => {
  const b = (brand) => K.parse(answer({ id: 'a', name: 'Halfvolle melk', brand, offers: [offer('dirk', 99, 'https://www.dirk.nl/x')] })).items[0].b;
  assert.deepStrictEqual([b('Melkan'), b('Merkloos'), b(null)], ['Melkan', '', undefined]);
  const it = K.item({ name: 'Halfvolle melk', brand: 'Melkan', price: 0.99, size: '1 l' });
  assert.deepStrictEqual([it.n, [...it.bt]], ['Melkan Halfvolle melk', ['melkan']]);
  assert.strictEqual(K.item({ name: 'Halfvolle melk', price: 0.99 }).bt, undefined);
});

test('apply: elke winkel uit het antwoord krijgt het product, met datum, link en prijs', () => {
  const ch = load([calve]), r = rows(ch);
  assert.deepStrictEqual(Object.fromEntries(Object.entries(r).map(([k, m]) => [k, m.price])), { dirk: 4.35, aldi: 4.65, dekamarkt: 4.65, hoogvliet: 4.65, ah: 4.75, jumbo: 4.75 });
  assert.ok(r.ah.at === Date.parse('2027-01-01T01:49:00Z') && r.ah.kw && r.ah.url.includes('wi220739'));
  assert.strictEqual(r.dirk.size, '650 g', 'Dirk zegt de inhoud niet, andere winkels wel');
  assert.deepStrictEqual(rows(ch, M.buildQuery({ name: 'Pindakaas', brand: 'Calvé', qty: '350 g' })), {}, 'een andere pot is niet hetzelfde');
});

test('apply: twee keer hetzelfde antwoord geeft niets dubbel, wel de nieuwste prijs', () => {
  const ch = load([calve]), n = ch.reduce((a, c) => a + c.items.length, 0);
  assert.deepStrictEqual(K.apply(ch, K.parse(answer({ ...calve, offers: [{ ...calve.offers[0], priceCents: 399 }] })).items, { now: NOW }), []);
  assert.strictEqual(ch.reduce((a, c) => a + c.items.length, 0), n);
  assert.strictEqual(rows(ch).dirk.price, 3.99);
});

test('apply: wat KoopWizer drie maanden niet gezien heeft is waarschijnlijk weg', () => {
  const seen = (iso) => rows(load([{ ...calve, offers: [{ ...calve.offers[2], observedAt: iso }] }])).dekamarkt;
  assert.strictEqual(seen('2026-09-30T01:00:00Z'), undefined);
  assert.strictEqual(seen('2026-11-10T01:00:00Z').price, 4.65, 'zeven weken: nog wel, de app zet de datum erbij');
});

test('apply: horen er verschillende groottes bij elkaar, dan telt alleen wat in de eigen link staat', () => {
  const mix = { ...calve, offers: [calve.offers[0], calve.offers[2], offer('vomar', 299, 'https://www.vomar.nl/producten/calve-pindakaas-350-g/1')] };
  const ch = load([mix]);
  assert.deepStrictEqual(Object.keys(rows(ch)), ['dekamarkt']);
  assert.deepStrictEqual(Object.keys(rows(ch, M.buildQuery({ name: 'Pindakaas', brand: 'Calvé', qty: '350 g' }))), ['vomar']);
  assert.strictEqual(ch.find((c) => c.key === 'dirk').items[0].size, null, 'Dirk: onbekend');
});

test('aanbieding: van-prijs en "2 voor", en na afloop weer de gewone prijs', () => {
  const promo = (o, type, label, minQuantity, validUntil) => ({ ...o, promo: { type, label, minQuantity, validUntil } });
  const p = { ...calve, offers: [promo({ ...calve.offers[0], priceCents: 399, regularPriceCents: 435 }, 'FIXED_PRICE', 'per pak 3,99', 1, '2027-01-05T22:59:59Z'), calve.offers[2], promo(calve.offers[4], 'BUNDLE_PRICE', '2 voor 8.00', 2, '2027-01-05T22:59:59Z')] };
  const r = rows(load([p]));
  assert.deepStrictEqual([r.dirk.price, r.dirk.was, r.ah.price, r.ah.deal], [3.99, 4.35, 4.75, '2 voor 8,00']);
  const r2 = rows(load([p], NOW + 6 * DAY));
  assert.deepStrictEqual([r2.dirk.price, r2.dirk.was, r2.ah.deal], [4.35, 0, '']);
});

test('zoekindex: toegevoegde producten zijn meteen te vinden, zonder opnieuw te bouwen', () => {
  const ch = load([{ ...calve, offers: calve.offers.slice(0, 1) }, { ...calve, id: 'g2', name: 'Hagelslag puur', brand: 'De Ruijter' }]), ix = S.buildIndex(ch, (k) => k), n = ix.length;
  const added = K.apply(ch, K.parse(answer(calve)).items, { now: NOW });
  assert.strictEqual(added.length, 5);
  S.addToIndex(ix, added.map((a) => ({ shop: a.key, item: a.item })));
  assert.strictEqual(ix.length, n + 5);
  const g = S.searchLocal(ix, 'calve pindakaas 650 g')[0];
  assert.ok(g.offers.some((o) => o.shop === 'aldi' && o.price === 4.65 && o.at > 0));
});

test('zoekt iemand een soort of een merk? Bij een soort vraagt de app ook de goedkoopste (of het verse product) en de huismerken op', () => {
  const items = K.parse(answer(calve)).items, got = { items, all: false }, own = (q) => [{ q, shops: 'lidl,aldi' }, { q, shops: 'ekoplaza' }];
  assert.deepStrictEqual(K.first('pindakaas'), { q: 'pindakaas' });
  assert.deepStrictEqual(K.more('calve pindakaas', got), [{ q: 'calve pindakaas', page: 2 }], 'een merk: de volgende twintig');
  assert.deepStrictEqual(K.more('calve pindakaas', { items, all: true }), []);
  assert.deepStrictEqual(K.more('pindakaas', got), [{ q: 'pindakaas', cheap: true }, ...own('pindakaas')]);
  assert.deepStrictEqual(K.more('pindakaas', null), K.more('pindakaas', got), 'alvast gevraagd: dezelfde vragen');
  assert.deepStrictEqual(K.more('pindakaas', { items, all: true }), [], 'alles staat al in het antwoord');
  assert.deepStrictEqual(K.more('pindakaas', { items: [], all: true }), [], 'niets gevonden: dan ook geen goedkoopste');
  for (const [q, want] of [['Tomaten', 'trostomaten'], ['sinaasappels', 'handsinaasappels'], ['appel', 'elstar appels'], ['paprika\'s', 'paprika rood'], ['wortels', 'winterpeen'], ['sla', 'ijsbergsla'], ['eieren', 'scharreleieren'], ['bloem', 'tarwebloem'], ['suiker', 'kristalsuiker'], ['gehakt', 'half om half gehakt']]) {
    assert.deepStrictEqual(K.more(q, got), [{ q: want }, ...own(q)], q);
    assert.deepStrictEqual(K.more(q, { items, all: true }), [{ q: want }], q + ': het verse product altijd');
  }
  assert.deepStrictEqual(K.more('gepelde tomaten', got)[0], { q: 'gepelde tomaten', cheap: true });
});

test('is dit alles? Volgens het totaal van de bron, niet volgens het aantal dat kwam', () => {
  const van = (n, total) => K.parse({ data: Array.from({ length: n }, () => ({})), meta: total == null ? {} : { total } }).all;
  assert.deepStrictEqual([van(19, 206), van(19, 19), van(20, 20), van(20, 21), van(19), van(20)], [false, true, true, false, true, false]);
});

test('Lidl valt weg achter Aldi: dan Lidl nog even apart vragen', () => {
  const o = { q: 'kaas', shops: 'lidl,aldi' }, it = (c) => ({ o: [{ c }] });
  assert.deepStrictEqual(K.lacking(o, { items: [it('aldi'), it('aldi'), it('aldi'), it('lidl')], all: false }), { q: 'kaas', shops: 'lidl' });
  for (const got of [{ items: ['aldi', 'lidl', 'aldi', 'lidl', 'aldi', 'lidl'].map(it), all: false }, { items: [it('aldi')], all: true }, { items: [], all: false }, null]) assert.strictEqual(K.lacking(o, got), null);
  assert.strictEqual(K.lacking({ q: 'kaas', shops: 'ekoplaza' }, { items: [], all: false }), null);
  assert.strictEqual(K.lacking({ q: 'kaas' }, { items: [], all: false }), null);
});

test('zoeken bij één winkel: "stroopwafels lidl", "melk bij de jumbo"; "AH melk" is gewoon het huismerk', () => {
  for (const [t, c, q] of [['stroopwafels lidl', 'lidl', 'stroopwafels'], ['Lidl Stroopwafels', 'lidl', 'Stroopwafels'], ['stroopwafels van de Lidl', 'lidl', 'stroopwafels'], ['melk bij de jumbo', 'jumbo', 'melk'], ['cola bij Albert Heijn', 'ah', 'cola'], ['kaas dekamarkt', 'dekamarkt', 'kaas'], ['huismerk aldi cola', 'aldi', 'cola']]) {
    const s = K.shopIn(t); assert.deepStrictEqual([s && s.c, s && s.q], [c, q], t);
  }
  for (const t of ['AH melk', 'Jumbo cola', 'lidl', 'stroopwafels', 'Hoogvliet halfvolle melk', '']) assert.strictEqual(K.shopIn(t), null, t);
  assert.deepStrictEqual(K.first('cola bij Albert Heijn'), { q: 'cola', shops: 'albertheijn' });
  assert.deepStrictEqual(K.more('melk lidl', { items: [1], all: true }), []);
  assert.deepStrictEqual(K.more('melk lidl', { items: [1], all: false }), [{ q: 'melk', shops: 'lidl', cheap: true }]);
});

test('merk en barcode: "Lidl, Sondey" is Sondey, en aan de barcode zie je Lidl of Aldi', () => {
  assert.deepStrictEqual(['Lidl, Sondey', 'Sondey, Lidl', 'Lidl', 'Calvé, Unilever', '', null].map(K.mainBrand), ['Sondey', 'Sondey', 'Lidl', 'Calvé', '', '']);
  assert.strictEqual(K.queryText({ name: 'Stroopwafels', brand: 'Lidl, Sondey' }), 'Sondey Stroopwafels');
  for (const [c, w] of [['4056489207795', 'lidl'], ['4335619391734', 'lidl'], ['20670306', 'lidl'], ['0000020670306', 'lidl'], ['4088600123456', 'aldi'], ['4061462123456', 'aldi'], ['26012345', 'aldi'], ['8718907123456', ''], ['2012345678901', ''], ['90162602', ''], ['', '']]) assert.strictEqual(K.codeShop(c), w, c);
});

test('de afdeling komt van de winkels zelf, en de naam zonder merk gaat mee voor het zoeken', () => {
  const vim = { ...calve, id: 'v', name: 'Schuurpoeder citroen fris', brand: 'Vim', categories: ['Huishouden', 'Schoonmaakmiddelen', 'Aardappelen, groente & fruit'] };
  const ch = load([vim, { ...calve, id: 't', name: 'Trostomaten', brand: 'AH', categories: ['Groente, aardappelen', 'Tomaten'] }]), ah = ch.find((c) => c.key === 'ah').items;
  assert.deepStrictEqual(ah.map((i) => [i.n, i.own, i.aisle]), [['Vim Schuurpoeder citroen fris', 'schuurpoeder citroen fris', 'huishouden'], ['AH Trostomaten', 'trostomaten', 'groente']]);
});

test('bewaren: na 6 uur opnieuw vragen, na 7 dagen weg, kapotte opslag geeft een lege', () => {
  const db = K.merge(K.empty(), 'calve pindakaas', K.parse(answer(calve)), NOW);
  assert.strictEqual(K.asked(db, 'calve pindakaas', NOW + 3600e3).u, 'https://www.koopwizer.com/search?q=x');
  assert.strictEqual(K.asked(db, 'calve pindakaas', NOW + 7 * 3600e3), null);
  assert.strictEqual(Object.keys(K.prune(db, NOW + 8 * DAY).p).length, 0);
  assert.deepStrictEqual(K.valid('x'), { q: {}, p: {} });
});

test('bewaren: wat een winkel niet meer heeft gaat weg, maar alleen als we dat zeker weten', () => {
  const put = (db, ...products) => { const got = K.parse(answer(...products)); K.merge(db, 'pindakaas', got, NOW); return got; };
  const other = (n) => ({ ...calve, id: 'p' + n, name: 'Pindakaas ' + n });
  const db = K.empty();
  assert.ok(!put(db, calve, other(2)).gone, 'eerste keer: er verdwijnt niets');
  assert.ok(!put(db, calve, other(2)).gone, 'zelfde antwoord: er verdwijnt niets');
  assert.ok(put(db, { ...calve, offers: calve.offers.slice(1) }, other(2)).gone, 'Dirk verkoopt het niet meer');
  assert.ok(!db.p.g1.o.some((o) => o.c === 'dirk'));
  assert.ok(put(db, other(2)).gone && !db.p.g1, 'het hele product is weg');
  const many = Array.from({ length: 20 }, (_, i) => other(i + 10));
  assert.ok(!put(db, ...many).gone && db.p.p2, 'twintig antwoorden: er kunnen er meer zijn, dus niets weggooien');
});

test('bewaren: een half antwoord (te druk voor de goedkoopste) mag na vijf minuten opnieuw', () => {
  const db = K.empty(), got = K.parse(answer(calve));
  got.half = true; K.merge(db, 'pindakaas', got, NOW);
  assert.ok(K.asked(db, 'pindakaas', NOW + 4 * 60e3));
  assert.strictEqual(K.asked(db, 'pindakaas', NOW + 6 * 60e3), null);
});

test('limiet: 45 per minuut, en wachten als KoopWizer dat vraagt', () => {
  const l = K.limiter(2, 1000);
  assert.deepStrictEqual([l.room(0), l.take(0), l.take(100), l.room(150), l.take(200) > 0, l.take(1001)], [2, 0, 0, 0, true, 0]);
  l.pause(5000, 2000);
  assert.strictEqual(l.room(3000), 0);
  assert.ok(l.take(3000) > 0); assert.strictEqual(l.take(7100), 0);
});

test('oud: een prijs van langer dan een week geleden; zonder datum beweren we niets', () => {
  assert.deepStrictEqual([K.isOld(NOW - 8 * DAY, NOW), K.isOld(NOW - 6 * DAY, NOW), K.isOld(0, NOW)], [true, false, false]);
});
