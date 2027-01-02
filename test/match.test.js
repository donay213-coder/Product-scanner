'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { parseSize, buildQuery, prepareItem, findMatches } = require('../lib/match');

test('parseSize normaliseert eenheden', () => {
  assert.deepStrictEqual(parseSize('1 l'), { unit: 'ml', amount: 1000 });
  assert.deepStrictEqual(parseSize('0,75 l'), { unit: 'ml', amount: 750 });
  assert.deepStrictEqual(parseSize('650 g'), { unit: 'g', amount: 650 });
  assert.deepStrictEqual(parseSize('1,5kg'), { unit: 'g', amount: 1500 });
  assert.deepStrictEqual(parseSize('6 x 33 cl'), { unit: 'ml', amount: 1980 });
  assert.deepStrictEqual(parseSize('per stuk'), { unit: 'st', amount: 1 });
  assert.deepStrictEqual(parseSize('12 stuks'), { unit: 'st', amount: 12 });
  assert.strictEqual(parseSize(''), null);
});

const chains = [
  { key: 'ah', items: [
    { n: 'Calvé Pindakaas', p: 3.19, s: '650 g' },
    { n: 'Calvé Pindakaas met stukjes noten', p: 3.29, s: '650 g' },
    { n: 'AH Pindakaas', p: 1.99, s: '650 g' },
    { n: 'Calvé Pindakaas', p: 2.1, s: '350 g' },
  ].map(prepareItem) },
  { key: 'jumbo', items: [
    { n: 'Calvé Pindakaas 650 g', p: 3.09, s: '650 g' },
    { n: 'Jumbo Pindakaas', p: 1.89, s: '650 g' },
  ].map(prepareItem) },
  { key: 'dirk', items: [{ n: 'Halfvolle melk', p: 1.1, s: '1 l' }].map(prepareItem) },
];

test('zelfde merk en inhoud wordt gekoppeld, huismerk en andere inhoud niet', () => {
  const q = buildQuery({ name: 'Pindakaas', brand: 'Calvé', qty: '650 g' });
  const m = findMatches(chains, q);
  const byChain = Object.fromEntries(m.map((x) => [x.chain, x]));
  assert.strictEqual(byChain.ah.price, 3.19);
  assert.strictEqual(byChain.ah.size, '650 g');
  assert.strictEqual(byChain.jumbo.price, 3.09);
  assert.ok(!byChain.dirk);
  assert.deepStrictEqual(m.map((x) => x.chain), ['jumbo', 'ah']); // gesorteerd op prijs
});

test('vrije zoektekst zonder merk', () => {
  const q = buildQuery({ q: 'halfvolle melk 1 l' });
  const m = findMatches(chains, q);
  assert.strictEqual(m.length, 1);
  assert.strictEqual(m[0].chain, 'dirk');
  assert.deepStrictEqual(m[0].unit, { v: 1.1, label: 'l' });
});

test('zelf getypte naam negeert de inhoud van het eerder gescande product', () => {
  const q = buildQuery({ name: 'Pindakaas', brand: 'Calvé', qty: '650 g', q: 'halfvolle melk 1 l' });
  assert.deepStrictEqual(q.size, { unit: 'ml', amount: 1000 });
  const m = findMatches(chains, q);
  assert.strictEqual(m.length, 1);
  assert.strictEqual(m[0].chain, 'dirk');
});

const { compareBasket } = require('../lib/match');

test('mandje: totaal per winkel, onvolledige winkels onderaan, mix en besparing', () => {
  const r = compareBasket([
    { name: 'Pindakaas', qty: 1, pm: { Jumbo: 3.09, AH: 3.19 } },
    { name: 'Halfvolle melk', qty: 2, pm: { Dirk: 0.99, Jumbo: 1.05, AH: 1.15 } },
    { name: 'Handgeschreven', qty: 1, pm: null },
  ]);
  assert.strictEqual(r.priced, 2);
  assert.strictEqual(r.skipped, 1);
  assert.deepStrictEqual(r.rows.map((x) => [x.shop, x.have, x.total]), [['Jumbo', 2, 5.19], ['AH', 2, 5.49], ['Dirk', 1, 1.98]]);
  assert.strictEqual(r.rows[0].complete, true);
  assert.strictEqual(r.rows[2].complete, false);
  assert.deepStrictEqual(r.rows[2].missing, ['Pindakaas']);
  assert.strictEqual(r.mix.total, 5.07); // 3,09 + 2 x 0,99
  assert.deepStrictEqual(r.mix.shops.sort(), ['Dirk', 'Jumbo']);
  assert.strictEqual(r.saving, 0.12);
});

test('mandje: leeg of zonder prijzen geeft niets om te vergelijken', () => {
  assert.strictEqual(compareBasket([]).priced, 0);
  assert.strictEqual(compareBasket([{ name: 'x', qty: 1, pm: null }]).priced, 0);
});

const { minByShop, freshOk, applyFresh, refreshable, isStale, ageText } = require('../lib/match');
const H = 3600e3;

test('verversen: minByShop pakt de laagste euro-prijs per winkel en negeert andere valuta en nulprijzen', () => {
  const m = minByShop([
    { shop: 'A', price: 2, cur: 'EUR' }, { shop: 'A', price: 1.5, cur: 'EUR' },
    { shop: 'B', price: 3, cur: 'USD' }, { shop: 'C', price: 0, cur: 'EUR' }, { shop: 'D', price: 4.1, cur: 'EUR' },
  ]);
  assert.deepStrictEqual(m, { A: 1.5, D: 4.1 });
});

test('verversen: freshOk weigert onvolledige data zodat bestaande prijzen niet gewist worden', () => {
  assert.strictEqual(freshOk({ openprices: 'ok', supermarkten: { status: 'ok', gevonden: 3 } }), true);
  assert.strictEqual(freshOk({ openprices: 'niet gevraagd', supermarkten: { status: 'ok', gevonden: 0 } }), true, 'niets gevonden is ook een antwoord');
  assert.strictEqual(freshOk({ openprices: 'ok', supermarkten: { status: 'niet bereikbaar', gevonden: 3 } }), false, 'alleen bewaarde prijzen is geen verversing');
  assert.strictEqual(freshOk({ openprices: 'niet bereikbaar', supermarkten: { status: 'ok', gevonden: 3 } }), false);
  assert.strictEqual(freshOk({ openprices: 'ok' }), false);
  assert.strictEqual(freshOk({}), false);
  assert.strictEqual(freshOk(null), false);
});

test('verversen: applyFresh werkt prijs, prijzen per winkel en goedkoper-elders bij (geen prijshistorie)', () => {
  const it = { id: '1', ean: '1', name: 'Pindakaas', price: 3.09, qty: 2, done: false, alt: null, pm: { Jumbo: 3.09, AH: 3.19 }, upd: 1000 };
  const r = applyFresh(it, { Jumbo: 3.29, AH: 2.99 }, 'Jumbo', 5000);
  assert.strictEqual(r.price, 3.29);
  assert.strictEqual(r.chg, undefined, 'geen vorige prijs onthouden');
  assert.deepStrictEqual(r.alt, { shop: 'AH', price: 2.99 });
  assert.deepStrictEqual(r.pm, { Jumbo: 3.29, AH: 2.99 });
  assert.strictEqual(r.upd, 5000);
  assert.strictEqual(r.gone, false);
  assert.strictEqual(r.qty, 2);
  assert.strictEqual(it.price, 3.09, 'origineel blijft ongemoeid');
  assert.strictEqual(it.upd, 1000);
});

test('verversen: ontbreekt de winkel in de nieuwe data dan blijft de oude prijs staan en wordt hij als niet meer gevonden gemarkeerd', () => {
  const it = { price: 3.09, pm: { Jumbo: 3.09, AH: 3.19 }, alt: { shop: 'AH', price: 1 }, upd: 1000 };
  const r = applyFresh(it, { AH: 3.19 }, 'Jumbo', 5000);
  assert.strictEqual(r.price, 3.09);
  assert.strictEqual(r.gone, true);
  assert.strictEqual(r.alt, null);
  assert.deepStrictEqual(r.pm, { AH: 3.19 });
});

test('verversen: een item zonder prijs krijgt een prijs zonder wijzigingsmarkering', () => {
  const r = applyFresh({ price: null, pm: null, alt: null }, { Jumbo: 1.05 }, 'Jumbo', 5000);
  assert.strictEqual(r.price, 1.05);
  assert.strictEqual(r.chg, undefined);
});

test('verversen: alleen items met barcode of zoektekst zijn ververs-baar en verouderen na de maximumleeftijd', () => {
  assert.strictEqual(refreshable({ ean: '8712', name: 'x' }), true);
  assert.strictEqual(refreshable({ ean: '8712', name: '8712' }), false, 'onbekend product zonder naam');
  assert.strictEqual(refreshable({ ean: '', q: 'halfvolle melk', name: 'x' }), true);
  assert.strictEqual(refreshable({ ean: '', name: 'handmatig' }), false);
  assert.strictEqual(isStale({ ean: '1', upd: 0 }, 100 * H, 12 * H), true, 'nooit ververst');
  assert.strictEqual(isStale({ ean: '1', upd: 100 * H - 11 * H }, 100 * H, 12 * H), false);
  assert.strictEqual(isStale({ ean: '1', upd: 100 * H - 13 * H }, 100 * H, 12 * H), true);
  assert.strictEqual(isStale({ ean: '', name: 'handmatig', upd: 0 }, 100 * H, 12 * H), false, 'handmatig item nooit verouderd');
});

test('verversen: ageText in gewoon Nederlands', () => {
  const now = 1000 * H;
  assert.strictEqual(ageText(0, now), 'nog niet ververst');
  assert.strictEqual(ageText(now - 30e3, now), 'zojuist');
  assert.strictEqual(ageText(now - 10 * 60e3, now), '10 minuten geleden');
  assert.strictEqual(ageText(now - 1 * H, now), '1 uur geleden');
  assert.strictEqual(ageText(now - 5 * H, now), '5 uur geleden');
  assert.strictEqual(ageText(now - 24 * H, now), '1 dag geleden');
  assert.strictEqual(ageText(now - 72 * H, now), '3 dagen geleden');
});

const { alarmHit, newAlarm } = require('../lib/match');

test('prijsalarm: goedkoopste winkel op of onder de richtprijs', () => {
  assert.strictEqual(alarmHit({ pm: { Jumbo: 3.09 } }), null, 'geen richtprijs');
  assert.strictEqual(alarmHit({ tgt: 2.9, pm: { Jumbo: 3.09, AH: 3.19 } }), null);
  assert.deepStrictEqual(alarmHit({ tgt: 2.9, pm: { Jumbo: 3.09, Dirk: 2.89, AH: 2.5 } }), { shop: 'AH', price: 2.5 });
  assert.deepStrictEqual(alarmHit({ tgt: 2.5, pm: { AH: 2.5 } }), { shop: 'AH', price: 2.5 }, 'precies de richtprijs telt mee');
  assert.strictEqual(alarmHit({ tgt: 2.5, pm: null }), null);
});

test('prijsalarm: melding alleen bij een nieuwe of lagere treffer', () => {
  assert.strictEqual(newAlarm(null, { shop: 'AH', price: 2.5 }), true);
  assert.strictEqual(newAlarm({ shop: 'AH', price: 2.5 }, { shop: 'AH', price: 2.5 }), false);
  assert.strictEqual(newAlarm({ shop: 'AH', price: 2.5 }, { shop: 'Dirk', price: 2.5 }), false, 'andere winkel, zelfde prijs');
  assert.strictEqual(newAlarm({ shop: 'AH', price: 2.5 }, { shop: 'AH', price: 2.39 }), true);
  assert.strictEqual(newAlarm({ shop: 'AH', price: 2.5 }, null), false);
});

test('groottes: milliliter, centiliter, kilo, kilogram, liters, grm, zakjes, rollen, 6-pack', () => {
  const P = parseSize;
  assert.deepStrictEqual(P('250 milliliter'), { unit: 'ml', amount: 250 });
  assert.deepStrictEqual(P('250 Milliliter'), { unit: 'ml', amount: 250 });
  assert.deepStrictEqual(P('56 mililiters'), { unit: 'ml', amount: 56 });
  assert.deepStrictEqual(P('33 centiliter'), { unit: 'ml', amount: 330 });
  assert.deepStrictEqual(P('1 kilo'), { unit: 'g', amount: 1000 });
  assert.deepStrictEqual(P('1,5 kilogram'), { unit: 'g', amount: 1500 });
  assert.deepStrictEqual(P('2 kgrams'), { unit: 'g', amount: 2000 });
  assert.deepStrictEqual(P('500 grm'), { unit: 'g', amount: 500 });
  assert.deepStrictEqual(P('250 grams'), { unit: 'g', amount: 250 });
  assert.deepStrictEqual(P('1,5 liters'), { unit: 'ml', amount: 1500 });
  assert.deepStrictEqual(P('20 zakjes'), { unit: 'st', amount: 20 });
  assert.deepStrictEqual(P('6 rollen'), { unit: 'st', amount: 6 });
  assert.deepStrictEqual(P('6-pack'), { unit: 'st', amount: 6 });
  assert.deepStrictEqual(P('6 x 0,33 l'), { unit: 'ml', amount: 1980 }, 'bestaand blijft');
  assert.deepStrictEqual(P('350 g'), { unit: 'g', amount: 350 }, 'bestaand blijft');
  assert.deepStrictEqual(P('5 stuks'), { unit: 'st', amount: 5 }, 'bestaand blijft');
});

const { findCandidates, findSame, findSameRaw, groupOthers, sizeLabel } = require('../lib/match');
const C = (key, items) => ({ key, items: items.map(([n, p, s]) => prepareItem({ n, p, s, l: key + '-' + n })) });
const cola = [
  C('plus', [['Coca-Cola Original taste', 0.89, 'Per 330 ml']]),
  C('jumbo', [['Coca-Cola Original Taste 330 ml', 0.95, '330 ml'], ['Coca-Cola Original Taste 6 x 330 ml', 4.99, '6 x 330 ml']]),
  C('hoogvliet', [['Coca-Cola Original', 0.71, '250 milliliter']]),
  C('dirk', [['Coca-Cola Zero', 0.74, '330 ml']]),
  C('ah', [['AH Cola', 0.45, '330 ml'], ['Coca-Cola Original Taste', 1.05, '330 ml']]),
  C('lidl', [['Coca-Cola', 1.19, '']]),
];
const qCola = buildQuery({ name: 'Coca-Cola Original Taste', brand: 'Coca-Cola', qty: '33 cl' });

test('sizeLabel: leesbare grootte, ook multipacks en onbekend', () => {
  const L = (n, s) => sizeLabel(prepareItem({ n, p: 1, s }));
  assert.strictEqual(L('x', 'Per 330 ml'), '33 cl');
  assert.strictEqual(L('x', '250 milliliter'), '25 cl');
  assert.strictEqual(L('x', '6 x 330 ml'), '6 × 33 cl');
  assert.strictEqual(L('x', '1,5 liter'), '1,5 l');
  assert.strictEqual(L('x', '125 ml'), '125 ml');
  assert.strictEqual(L('x', '350 g'), '350 g');
  assert.strictEqual(L('x', '1,5 kg'), '1,5 kg');
  assert.strictEqual(L('x', '5 stuks'), '5 stuks');
  assert.strictEqual(L('Coca-Cola', ''), 'grootte onbekend');
});

test('hetzelfde product: alleen zelfde grootte en smaak, zeker gekoppeld, op prijs', () => {
  assert.deepStrictEqual(findSame(cola, qCola).map((m) => [m.chain, m.price, m.confidence]), [['plus', 0.89, 'hoog'], ['jumbo', 0.95, 'hoog'], ['ah', 1.05, 'hoog']]);
});

test('kandidaten: andere grootte, multipack, andere smaak en onbekende grootte apart; huismerk eruit', () => {
  const c = findCandidates(cola, qCola);
  const by = (chain, price) => c.find((x) => x.chain === chain && x.price === price);
  assert.strictEqual(by('hoogvliet', 0.71).cls, 'size');
  assert.strictEqual(by('jumbo', 4.99).cls, 'size');
  assert.strictEqual(by('lidl', 1.19).cls, 'size');
  assert.strictEqual(by('dirk', 0.74).cls, 'variant');
  assert.deepStrictEqual(by('dirk', 0.74).variant, ['zero']);
  assert.ok(!by('ah', 0.45), 'AH Cola is een ander merk');
});

test('groepen: per grootte van laag naar hoog op prijs, varianten met naam', () => {
  const g = groupOthers(findCandidates(cola, qCola));
  assert.deepStrictEqual(g.size.map((x) => x.label), ['25 cl', 'grootte onbekend', '6 × 33 cl']);
  assert.deepStrictEqual(g.size[0].offers.map((o) => [o.chain, o.price, o.unit && o.unit.v]), [['hoogvliet', 0.71, 2.84]]);
  assert.strictEqual(g.size[2].q, 'Coca-Cola Original Taste 6 x 330 ml', 'grootte zit al in de naam');
  assert.deepStrictEqual(g.variant.map((x) => [x.label, x.offers.map((o) => o.chain).join(','), x.q]), [['Zero · 33 cl', 'dirk', 'Coca-Cola Zero 330 ml']]);
});

test('melk: volle melk is een andere variant, 2 liter een andere grootte', () => {
  const melk = [
    C('ah', [['AH Halfvolle melk', 1.15, '1 l'], ['AH Volle melk', 1.25, '1 l'], ['AH Halfvolle melk', 2.19, '2 l']]),
    C('dirk', [['Halfvolle melk', 0.99, '1 liter']]),
  ];
  const q = buildQuery({ q: 'halfvolle melk 1 l' });
  assert.deepStrictEqual(findSame(melk, q).map((m) => [m.chain, m.price]), [['dirk', 0.99], ['ah', 1.15]]);
  const g = groupOthers(findCandidates(melk, q));
  assert.deepStrictEqual(g.size.map((x) => x.label), ['2 l']);
  assert.deepStrictEqual(g.variant.map((x) => x.label), ['Volle · 1 l']);
});

test('zoeken zonder grootte: geen "zelfde", alles per grootte', () => {
  const q = buildQuery({ q: 'coca cola' });
  assert.deepStrictEqual(findSame(cola, q), []);
  const g = groupOthers(findCandidates(cola, q));
  const c33 = g.size.find((x) => x.label === '33 cl');
  assert.deepStrictEqual(c33.offers.map((o) => o.chain), ['plus', 'jumbo', 'ah']);
  assert.ok(g.variant.some((x) => x.label === 'Zero · 33 cl'));
});

test('findSameRaw: zelfde uitkomst op het ruwe bestand', () => {
  const raw = [{ n: 'plus', d: [{ n: 'Coca-Cola Original taste', p: 0.89, s: 'Per 330 ml', l: 'a' }] }, { n: 'dirk', d: [{ n: 'Coca-Cola Zero', p: 0.74, s: '330 ml', l: 'b' }] }];
  assert.deepStrictEqual(findSameRaw(raw, qCola).map((m) => [m.chain, m.price]), [['plus', 0.89]]);
});

test('veel producten van hetzelfde merk: de juiste grootte wordt niet weggedrukt', () => {
  const many = [C('jumbo', [
    ...Array.from({ length: 12 }, (_, i) => ['Coca-Cola Original Taste', 0.5 + i / 100, '1,5 l']),
    ['Coca-Cola Original Taste blik', 0.95, '330 ml'],
  ])];
  assert.deepStrictEqual(findSame(many, qCola).map((m) => [m.chain, m.price]), [['jumbo', 0.95]]);
});

test('groepen: altijd van laag naar hoog op prijs, ook met andere eenheden en onbekende grootte', () => {
  const extra = [...cola, C('spar', [['Coca-Cola Original Taste blikjes', 5.39, '8 stuks']])];
  const g = groupOthers(findCandidates(extra, qCola), qCola);
  assert.deepStrictEqual(g.size.map((x) => x.label), ['25 cl', '6 × 33 cl', '8 stuks']);
  assert.deepStrictEqual(g.unknown, [{ chain: 'lidl', name: 'Coca-Cola', price: 1.19 }], 'zelfde product, maar de winkel zegt niet hoeveel erin zit: apart');
});

test('grootte onbekend: niet noemen als die winkel al een prijs heeft die lager is; per winkel alleen de laagste', () => {
  const ch = [C('ah', [['Coca-Cola Original Taste', 1.05, '330 ml'], ['Coca-Cola Original Taste', 1.25, '']]), C('dirk', [['Coca-Cola Original', 0.99, ''], ['Coca-Cola Original', 0.89, '']])];
  assert.deepStrictEqual(groupOthers(findCandidates(ch, qCola), qCola).unknown, [{ chain: 'dirk', name: 'Coca-Cola Original', price: 0.89 }]);
  assert.strictEqual(groupOthers(findCandidates([ch[0]], qCola), qCola).unknown, undefined);
});

// Producten van KoopWizer en PrijsProfeet hebben hun merk apart (bt): lib/koopwizer.js item().
const withBrand = (key, rows) => ({ key, items: rows.map(([b, n, p, s]) => require('../lib/koopwizer').item({ name: n, brand: b, price: p, size: s })) });
test('zonder inhoud gezocht: een product dat precies zo heet en ook geen inhoud heeft is het product zelf', () => {
  const ch = [
    withBrand('aldi', [['ALDI', 'Scharreleieren', 2.69, ''], ['', 'Komkommer', 0.79, '']]),
    withBrand('dirk', [['1 de Beste', 'Scharreleieren', 2.49, '10 stuks'], ['', 'Komkommer', 0.85, 'per stuk']]),
    withBrand('vomar', [['Melkan', 'Halfvolle melk', 0.99, '']]),
  ];
  const same = (q) => findSame(ch, buildQuery({ q })).map((m) => [m.chain, m.price, !!m.nosize]);
  assert.deepStrictEqual(same('ALDI Scharreleieren'), [['aldi', 2.69, true]], 'aangetikt in de zoekresultaten');
  assert.deepStrictEqual(same('Komkommer'), [['aldi', 0.79, true]]);
  assert.deepStrictEqual(same('komkommer'), [], 'zelf getypt: eerst een grootte kiezen');
  assert.deepStrictEqual(same('Halfvolle melk'), [], 'van welk merk en hoeveel is niet gezegd');
});

test('zoeken op de soort: het merk van de winkel telt niet mee, een ander product wel', () => {
  const ch = [
    withBrand('dirk', [['Melkan', 'Halfvolle melk', 0.99, '1 l'], ['Melkan', 'Volle melk', 1.05, '1 l']]),
    withBrand('hoogvliet', [['Campina', 'Halfvolle melk', 1.39, '1 l'], ['', 'Halfvolle melk', 0.95, '1 l']]),
    withBrand('jumbo', [['Jumbo', 'Halfvolle melk', 1.02, '1 l'], ['Jumbo', 'Halfvolle melk', 1.45, '1,5 l']]),
  ];
  const same = (q) => findSame(ch, buildQuery({ q })).map((m) => [m.chain, m.price]);
  assert.deepStrictEqual(same('halfvolle melk 1 l'), [['hoogvliet', 0.95], ['dirk', 0.99], ['jumbo', 1.02]]);
  assert.deepStrictEqual(same('campina halfvolle melk 1 l'), [['hoogvliet', 1.39]], 'met een merk erbij: alleen dat merk');
});

test('zoeken op de soort: tomatensoep, gezeefde tomaten en kattenvoer met kip zijn iets anders', () => {
  const ch = [withBrand('ah', [['AH', 'Tomatensoep', 0.89, '500 g'], ['Mutti', 'Gezeefde tomaten', 1.99, '500 g'], ['AH', 'Tomaten', 1.49, '500 g']]), withBrand('dirk', [['Mutti', 'Gepelde tomaten', 1.29, '500 g']])];
  assert.deepStrictEqual(findSame(ch, buildQuery({ q: 'tomaten 500 g' })).map((m) => [m.chain, m.price]), [['ah', 1.49]]);
  assert.deepStrictEqual(findSame(ch, buildQuery({ q: 'gezeefde tomaten 500 g' })).map((m) => [m.chain, m.price]), [['ah', 1.99]], 'zoek je er zelf op, dan wel');
});

test('huismerk zonder inhoud: telt mee als er maar één zo heet, met de melding dat de inhoud niet bekend is', () => {
  const q = buildQuery({ name: 'Halfvolle melk', brand: 'Albert Heijn', qty: '1 l' });
  const one = withBrand('ah', [['AH', 'Halfvolle melk', 1.29, ''], ['AH', 'Volle melk', 1.35, '']]);
  assert.deepStrictEqual(findSame([one], q).map((m) => [m.price, m.nosize]), [[1.29, true]]);
  assert.deepStrictEqual(findSame([one], buildQuery({ name: 'Biologische halfvolle melk', brand: 'AH', qty: '1 l' })), [], 'biologisch is een ander product');
  const two = withBrand('ah', [['AH', 'Halfvolle melk', 1.29, ''], ['AH', 'Halfvolle melk', 1.89, '']]);
  assert.deepStrictEqual(findSame([two], q), [], 'staat het er twee keer (1 en 1,5 liter), dan weten we niet welke');
  assert.deepStrictEqual(groupOthers(findCandidates([two], q), q).unknown.map((x) => x.price), [1.29]);
});

test('pindakaas: "100%" maakt het verschil, "naturel" niet', () => {
  const pk = [
    C('dekamarkt', [['Calvé 100% pindakaas', 4.45, '350 g']]),
    C('lidl', [['Calvé pindakaas', 2.49, '350 g']]),
    C('ah', [['Calvé 100% Naturel pindakaas', 4.49, '350 g']]),
  ];
  const q = buildQuery({ name: '100% Naturel pindakaas', brand: 'Calvé', qty: '350 g' });
  assert.deepStrictEqual(findSame(pk, q).map((m) => m.chain), ['dekamarkt', 'ah']);
  assert.strictEqual(findCandidates(pk, q).find((c) => c.chain === 'lidl').cls, 'variant');
});

test('echte namen: Regular = Original Taste, "Cher" is Cherry, "reg12x0.33" is een tray van 12', () => {
  const real = [
    C('dirk', [['Coca-Cola Regular', 0.79, '330 ml']]),
    C('lidl', [['Coca Cola regular', 0.75, '330 ml'], ['Coca Cola Cher 0.33l', 0.79, '0.33 L'], ['Coca Cola reg12x0.33', 9.99, '0.33 L']]),
  ];
  assert.deepStrictEqual(findSame(real, qCola).map((m) => [m.chain, m.price]), [['lidl', 0.75], ['dirk', 0.79]]);
  const c = findCandidates(real, qCola), by = (p) => c.find((x) => x.price === p);
  assert.strictEqual(by(0.79 + 0) && c.filter((x) => x.price === 0.79).map((x) => x.cls).sort().join(','), 'same,variant');
  assert.deepStrictEqual(c.find((x) => x.chain === 'lidl' && x.price === 0.79).variant, ['cherry']);
  assert.strictEqual(by(9.99).cls, 'size');
  assert.strictEqual(by(9.99).sizeLabel, '12 × 33 cl');
});

test('tray zonder eenheid in de naam: totale inhoud telt mee voor prijs per liter', () => {
  const it = prepareItem({ n: 'Coca Cola reg12x0.33', p: 9.99, s: '0.33 L' });
  assert.deepStrictEqual(it.size, { unit: 'ml', amount: 3960 });
  assert.deepStrictEqual(prepareItem({ n: 'Calvé pindakaas 2x350g', p: 7, s: '700 g' }).size, { unit: 'g', amount: 700 }, 'eenheid in de naam: niets dubbel tellen');
  assert.deepStrictEqual(prepareItem({ n: 'Spa rood', p: 1, s: '1 l' }).size, { unit: 'ml', amount: 1000 });
});

test('een ander merk vooraan (Jack Daniel\'s met Coca-Cola) is niet hetzelfde product', () => {
  const mix = [
    C('jumbo', [["Jack Daniel's Perfectly Mixed with Coca-Cola 330 ml", 2.99, '330 ml']]),
    C('hoogvliet', [["Jack Daniels Jack daniel's & coca-cola", 2.84, '330 milliliter']]),
    C('spar', [['Coca Cola regular blik', 0.89, '330 Milliliter']]),
    C('ah', [['AH Coca-Cola Original Taste', 0.99, '330 ml']]),
  ];
  assert.deepStrictEqual(findSame(mix, qCola).map((m) => m.chain), ['spar', 'ah'], 'winkelnaam vooraan mag');
  assert.ok(findCandidates(mix, qCola).filter((c) => /Jack/.test(c.name)).every((c) => c.cls !== 'same'));
});

test("apostrof: Lay's en Lays zijn hetzelfde merk, pinda's blijft pinda", () => {
  const { tokens } = require('../lib/match');
  assert.deepStrictEqual(tokens("Lay's chips"), tokens('Lays chips'));
  assert.deepStrictEqual(tokens("pinda's"), tokens('pinda'));
});

test('pickSame kiest uit al berekende kandidaten hetzelfde als findSame', () => {
  const M = require('../lib/match');
  const chains = [
    { key: 'plus', items: [{ n: 'Coca-Cola Original taste', l: 'p1', p: 0.89, s: 'Per 330 ml' }].map(M.prepareItem) },
    { key: 'jumbo', items: [{ n: 'Coca-Cola Original Taste 330 ml', l: 'j1', p: 0.95, s: '330 ml' }, { n: 'Coca-Cola Original Taste 330ml', l: 'j2', p: 0.99, s: '330 ml' }, { n: 'Coca-Cola Zero', l: 'j3', p: 0.7, s: '330 ml' }].map(M.prepareItem) },
  ];
  const q = M.buildQuery({ name: 'Original Taste', brand: 'Coca-Cola', qty: '33 cl' });
  const cands = M.findCandidates(chains, q);
  const s = M.pickSame(cands);
  assert.deepStrictEqual(s, M.findSame(chains, q));
  assert.deepStrictEqual(s.map((x) => [x.chain, x.price]), [['plus', 0.89], ['jumbo', 0.95]]);
});

test('huismerk: winkelnaam als merk telt als hetzelfde product', () => {
  const M = require('../lib/match');
  const ch = [{ key: 'jumbo', items: [{ n: 'Jumbo Pindakaas 100% noten', l: 'a', p: 2.49, s: '350 g' }].map(M.prepareItem) },
    { key: 'ah', items: [{ n: 'AH Pindakaas 100% noten', l: 'b', p: 2.29, s: '350 g' }].map(M.prepareItem) }];
  const q = M.buildQuery({ name: 'Pindakaas 100% noten', brand: 'Jumbo', qty: '350 g' });
  assert.deepStrictEqual(M.findSame(ch, q).map((m) => m.chain), ['jumbo']);
  const j = M.buildQuery({ name: "Jack Daniel's & Coca-Cola", brand: "Jack Daniel's", qty: '33 cl' });
  const cola = [{ key: 'plus', items: [{ n: 'Coca-Cola Jack Daniel\'s', l: 'p', p: 2.5, s: '330 ml' }].map(M.prepareItem) }];
  assert.deepStrictEqual(M.findSame(cola, j), []);
});

test('echte varianten: choco, houdbaar, stukjes, bio, afkortingen hv en halfvol', () => {
  const M = require('../lib/match');
  const P = (key, arr) => ({ key, items: arr.map(([n, p, s]) => M.prepareItem({ n, l: n, p, s })) });
  const melk = [
    P('lidl', [['Halfvolle choco melk', 0.79, '1000 ml'], ['Halfvol. melk los 1L', 0.82, ''], ['Houdbare lactosevrije melk', 1.24, '1 L']]),
    P('ah', [['AH Halfvolle melk', 1.29, '1 l'], ['AH Houdbare halfvolle melk', 0.99, '1 l']]),
    P('dirk', [['Bio+ Biologische halfvolle melk', 1.29, '1 liter']]),
    P('vomar', [['Arla melk hv lactose vrij 1l', 1.79, '1L']]),
    P('poiesz', [['Schoenlettertjes melk', 1, '40 Gram']]),
  ];
  const q = M.buildQuery({ q: 'halfvolle melk 1 l' });
  const c = M.findCandidates(melk, q), by = (n) => c.find((x) => x.name === n);
  assert.deepStrictEqual(M.pickSame(c).map((m) => [m.chain, m.name]), [['lidl', 'Halfvol. melk los 1L'], ['ah', 'AH Halfvolle melk']]);
  const g = M.groupOthers(c, q), labels = g.variant.map((x) => x.label);
  assert.ok(labels.includes('Choco · 1 l'), labels.join(' | '));
  assert.ok(labels.includes('Houdbare · 1 l'), labels.join(' | '));
  assert.ok(labels.includes('Bio · 1 l'), labels.join(' | '));
  assert.ok(labels.includes('Lactosevrij · 1 l'), labels.join(' | '));
  assert.ok(labels.includes('Houdbare Lactosevrij · 1 l'), labels.join(' | '));
  assert.strictEqual(by('Schoenlettertjes melk'), undefined, 'gewicht hoort niet bij melk in liters');
  const pinda = [P('jumbo', [["Jumbo's Pindakaas met Stukjes 600 g", 2.79, '600 g'], ['Jumbo Pindakaas Naturel 600 g', 1.34, '600 g'], ['Jumbo Mango', 1.99, '']])];
  const qp = M.buildQuery({ name: 'Pindakaas', brand: 'Jumbo', qty: '600 g' });
  const cp = M.findCandidates(pinda, qp);
  assert.deepStrictEqual(M.pickSame(cp).map((m) => m.name), ['Jumbo Pindakaas Naturel 600 g']);
  assert.ok(M.groupOthers(cp, qp).variant.some((x) => x.label === 'Stukjes · 600 g'));
  assert.ok(!cp.some((x) => x.name === 'Jumbo Mango'), 'alleen het merk gemeen: geen kandidaat');
});

test('variant zonder bekend woord krijgt het onderscheidende woord uit de naam', () => {
  const M = require('../lib/match');
  const ch = [{ key: 'dirk', items: [{ n: 'De Ruijter Hagelslag puur', l: 'a', p: 3.39, s: '390 g' }, { n: 'De Ruijter Hagelslag melk', l: 'b', p: 3.39, s: '390 g' }].map(M.prepareItem) }];
  const q = M.buildQuery({ name: 'Hagelslag melk', brand: 'De Ruijter', qty: '390 g' });
  const g = M.groupOthers(M.findCandidates(ch, q), q);
  assert.deepStrictEqual(g.variant.map((x) => x.label), ['Puur · 390 g']);
});

test('hetzelfde product: het hele merk moet in de naam staan (merkloze "Cola" is geen Coca-Cola)', () => {
  const M = require('../lib/match');
  const ch = [{ key: 'lidl', items: [{ n: 'Cola', l: 'a', p: 0.39, s: '0.33 L' }, { n: 'Coca Cola regular', l: 'b', p: 1.25, s: '330 ml' }].map(M.prepareItem) }];
  const q = M.buildQuery({ name: 'Original Taste', brand: 'Coca-Cola', qty: '33 cl' });
  assert.deepStrictEqual(M.findSame(ch, q).map((m) => m.name), ['Coca Cola regular']);
  const only = [{ key: 'lidl', items: [M.prepareItem({ n: 'Cola', l: 'a', p: 0.39, s: '0.33 L' })] }];
  assert.deepStrictEqual(M.findSame(only, q), []);
});

test('groupOthers: per variantgroep of het een andere smaak is (cherry, puur) of een ander kenmerk (zero, bio, met stukjes)', () => {
  const Mx = require('../lib/match');
  const P = (n, p, s) => Mx.prepareItem({ n, p, s, l: n });
  const chains = [{ key: 'ah', items: [
    P('Coca-Cola Original taste', 1.05, '330 ml'), P('Coca-Cola Cherry', 1.09, '330 ml'), P('Coca-Cola Zero', 1.05, '330 ml'),
    P('Coca-Cola Zero cherry', 1.09, '330 ml'), P('Coca-Cola Original taste', 2.29, '1,5 l'),
  ] }];
  const q = Mx.buildQuery({ name: 'Original Taste', brand: 'Coca-Cola', qty: '33 cl' });
  const g = Mx.groupOthers(Mx.findCandidates(chains, q), q);
  const v = Object.fromEntries(g.variant.map((x) => [x.label, x.smaak]));
  assert.strictEqual(v['Cherry · 33 cl'], true, 'cherry is een smaak');
  assert.strictEqual(v['Zero · 33 cl'], false, 'zero is een ander kenmerk');
  assert.strictEqual(Object.entries(v).find(([k]) => /Zero/.test(k) && /Cherry/i.test(k))[1], true, 'zero cherry: ook een andere smaak');
  assert.ok(g.size.length >= 1, 'en 1,5 l bij de groottes');
  const pp = [{ key: 'jumbo', items: [P('Calvé Pindakaas', 3.09, '650 g'), P('Calvé Pindakaas met stukjes nootjes', 3.19, '650 g'), P('Calvé Pindakaas light', 3.49, '650 g'), P('Calvé Pindakaas 100% pinda', 3.29, '650 g')] }];
  const q2 = Mx.buildQuery({ name: 'Pindakaas', brand: 'Calvé', qty: '650 g' });
  const g2 = Mx.groupOthers(Mx.findCandidates(pp, q2), q2);
  assert.ok(g2.variant.length === 3 && g2.variant.every((x) => x.smaak === false), 'met stukjes, light en 100%: geen smaken: ' + JSON.stringify(g2.variant.map((x) => [x.label, x.smaak])));
});

test('groupOthers: één regel per variant, in dezelfde grootte als het product of anders de dichtstbijzijnde', () => {
  const Mx = require('../lib/match');
  const P = (n, p, s) => Mx.prepareItem({ n, p, s, l: n + s });
  const chains = [{ key: 'ah', items: [
    P('Coca-Cola Original taste', 1.05, '330 ml'), P('Coca-Cola Zero', 1.05, '330 ml'), P('Coca-Cola Zero', 2.29, '1,5 l'), P('Coca-Cola Zero 6 x 330 ml', 5.49, '6 x 330 ml'),
    P('Coca-Cola Cherry', 1.89, '500 ml'), P('Coca-Cola Cherry', 2.49, '1,5 l'),
  ] }, { key: 'dirk', items: [P('Coca-Cola Zero', 0.99, '330 ml')] }];
  const q = Mx.buildQuery({ name: 'Original Taste', brand: 'Coca-Cola', qty: '33 cl' });
  const g = Mx.groupOthers(Mx.findCandidates(chains, q), q);
  assert.deepStrictEqual(g.variant.map((x) => x.label).sort(), ['Cherry · 50 cl', 'Zero · 33 cl']);
  assert.deepStrictEqual(g.variant.find((x) => x.label === 'Zero · 33 cl').offers.map((o) => [o.chain, o.price]), [['dirk', 0.99], ['ah', 1.05]], 'alle winkels met die grootte');
  const q0 = Mx.buildQuery({ q: 'coca cola' }), g0 = Mx.groupOthers(Mx.findCandidates(chains, q0), q0);
  assert.strictEqual(g0.variant.filter((x) => /^Zero/.test(x.label)).length, 1, 'zonder grootte ook één regel per variant');
});

// Gevonden met een controle op het echte supermarktbestand (20 nov 2026): fouten bij zoeken op naam en bij multipacks.
test('zoeken op naam: het merk (eerste woord) moet kloppen — Elnett is geen Wella, Conimex geen huismerk, Coca-Cola geen Bacardí-mix', () => {
  const Mx = require('../lib/match');
  const C = (key, rows) => ({ key, items: rows.map(([n, p, s]) => Mx.prepareItem({ n, p, s, l: n })) });
  const chains = [
    C('ah', [['Elnett Haarlak extra sterk', 11.99, '400 ml'], ['Conimex Boemboe nasi goreng', 1.99, '95 g'], ['Coca-Cola Original', 0.85, '250 ml'], ['Wella Haarlak normaal', 4.99, '400 ml']]),
    C('dekamarkt', [['Wella Haarlak extra sterk', 4.89, '400 ml'], ['Elnett haarlak extra sterk', 10.99, '400 ml']]),
    C('jumbo', [['Bacardí Mixed with Coca-Cola Alc. 5% Vol. 250 ml', 2.69, '250 ml'], ['Coca-Cola Original 250 ml', 0.89, '']]),
    C('lidl', [['Boemboe nasi goreng', 0.99, '95 g']]),
    C('plus', [['Conimex Boemboe nasi goreng', 1.95, 'Per 95 g'], ['Halfvolle melk', 0.99, '1 l']]),
    C('dirk', [['AH Halfvolle melk', 1.15, '1 l']]),
  ];
  const same = (q) => Mx.findSame(chains, Mx.buildQuery({ q })).map((m) => m.chain + ': ' + m.name).sort();
  assert.deepStrictEqual(same('Elnett Haarlak extra sterk 400 ml'), ['ah: Elnett Haarlak extra sterk', 'dekamarkt: Elnett haarlak extra sterk']);
  assert.deepStrictEqual(same('Conimex Boemboe nasi goreng 95 g'), ['ah: Conimex Boemboe nasi goreng', 'plus: Conimex Boemboe nasi goreng']);
  assert.deepStrictEqual(same('Coca-Cola Original 250 ml'), ['ah: Coca-Cola Original', 'jumbo: Coca-Cola Original 250 ml']);
  assert.deepStrictEqual(same('halfvolle melk 1 l'), ['dirk: AH Halfvolle melk', 'plus: Halfvolle melk'], 'gewone woorden (melk) zijn geen merk');
});

test('multipacks: krat 24x30cl en 3x8x250 ml zijn het totaal, niet één flesje; een 8-pack is geen fles van 2 liter', () => {
  const Mx = require('../lib/match');
  const krat = Mx.prepareItem({ n: 'Alfa edel pils krat 24x30cl.', p: 19.49, s: '30CL', l: 'k' });
  assert.deepStrictEqual([krat.size, krat.pack, Mx.sizeLabel(krat)], [{ unit: 'ml', amount: 7200 }, 24, '24 × 30 cl']);
  assert.deepStrictEqual(Mx.parseSize('Coca-Cola Zero Sugar 3x8x250 ml'), { unit: 'ml', amount: 6000 });
  const tray = Mx.prepareItem({ n: 'Coca-Cola Zero Caffeine Zero Sugar 3x8x250 ml', p: 19.47, s: '250 ml', l: 't' });
  assert.deepStrictEqual([tray.size, tray.pack], [{ unit: 'ml', amount: 6000 }, 24]);
  const six = Mx.prepareItem({ n: 'Coca-Cola Original Taste 6 x 330 ml', p: 4.99, s: '6 x 330 ml', l: 's' });
  assert.strictEqual(six.pack, 6, 'pack ook uit de grootte');
  const chains = [{ key: 'vomar', items: [krat] }, { key: 'lidl', items: [Mx.prepareItem({ n: 'Coca-Cola regular', p: 1.79, s: '2 L', l: 'f' })] },
    { key: 'jumbo', items: [Mx.prepareItem({ n: 'Coca-Cola Original taste 8 x 0,25 l', p: 4.99, s: '8 x 250 ml', l: 'e' })] }];
  assert.deepStrictEqual(Mx.findSame(chains, Mx.buildQuery({ q: 'Alfa Edel pils 30cl' })), [], 'één flesje is geen krat');
  // Andersom niet: veel winkels noemen een multipack alleen bij het totaal (Hoogvliet "7up Regular (1,98 liter)"), dat moet blijven werken.
  const hv = [{ key: 'hoogvliet', items: [Mx.prepareItem({ n: '7up Regular', p: 4.65, s: '1.98 liter', l: 'h' })] }];
  assert.deepStrictEqual(Mx.findSame(hv, Mx.buildQuery({ q: '7up Regular blik 6-pack 6 x 0,33 l' })).map((m) => m.chain), ['hoogvliet'], '6-pack, bij de winkel als 1,98 liter');
  assert.deepStrictEqual(Mx.findSame(chains, Mx.buildQuery({ q: 'Coca-Cola regular 2 l' })).map((m) => m.chain), ['lidl'], 'fles van 2 liter: niet het 8-pack');
});

test('premium is een variant, geen ruis: Ketjap manis premium is niet de gewone', () => {
  const Mx = require('../lib/match');
  const chains = [{ key: 'plus', items: [Mx.prepareItem({ n: 'Conimex Ketjap manis', p: 1.98, s: 'Per 250 ml', l: 'a' }), Mx.prepareItem({ n: 'Conimex Ketjap manis premium', p: 4.59, s: '250 ml', l: 'b' })] }];
  assert.deepStrictEqual(Mx.findSame(chains, Mx.buildQuery({ q: 'Conimex Ketjap manis premium 250 ml' })).map((m) => m.price), [4.59]);
  assert.deepStrictEqual(Mx.findSame(chains, Mx.buildQuery({ q: 'Conimex Ketjap manis 250 ml' })).map((m) => m.price), [1.98]);
});

test('multipacks in stuks en "6-pack": 12 x 10 cups is 120 stuks, een 6-pack van 330 ml is 6 blikjes', () => {
  const Mx = require('../lib/match');
  assert.deepStrictEqual(Mx.parseSize('Starbucks Blonde Espresso Roast 12 x 10 Koffiecups'), { unit: 'st', amount: 120 });
  assert.deepStrictEqual(Mx.parseSize('Clipper Lemon & Ginger 4 x 20 Stuks'), { unit: 'st', amount: 80 });
  const g = Mx.prepareItem({ n: 'Grolsch Radler Citroen 0.0 Bier Blik 6-pack 330ML', p: 6.29, s: '', l: 'g' });
  assert.deepStrictEqual([g.size, g.pack], [{ unit: 'ml', amount: 1980 }, 6]);
  const j = Mx.prepareItem({ n: 'Jopen non ipa 4-pack 33cl bl.', p: 8.99, s: '33CL', l: 'j' });
  assert.deepStrictEqual([j.size, j.pack], [{ unit: 'ml', amount: 1320 }, 4]);
  const chains = [{ key: 'jumbo', items: [g] }];
  assert.deepStrictEqual(Mx.findSame(chains, Mx.buildQuery({ name: 'Radler citroen 0.0%', brand: 'Grolsch', qty: '330 ml' })), [], 'één blikje is geen 6-pack');
});

test('zoeken op naam: woorden uit de zoekvraag moeten erin staan, en een algemene naam is geen merkproduct', () => {
  const Mx = require('../lib/match');
  const C = (key, rows) => ({ key, items: rows.map(([n, p, s]) => Mx.prepareItem({ n, p, s, l: key + n })) });
  const chains = [
    C('lidl', [['Gulden Draak', 6.99, '330 ml'], ['Stroopwafels', 1.19, '390 g']]),
    C('dirk', [['Milka Chocolademelk', 0.99, '750 ml'], ['Gulden Draak Imperial Stout', 3.29, '330 ml']]),
    C('hoogvliet', [["G'woon Stroopwafels roomboter", 2.99, '390 gram'], ["G'woon Appelmoes", 0.89, '355 g'], ["G'woon Pindakaas", 1.49, '600 g']]),
    C('plus', [['Häagen-Dazs Cookies & cream', 3.49, '460 ml']]),
  ];
  const same = (q) => Mx.findSame(chains, Mx.buildQuery({ q })).map((m) => m.chain + ': ' + m.name).sort();
  assert.deepStrictEqual(same('Gulden Draak Imperial Stout 330 ml'), ['dirk: Gulden Draak Imperial Stout'], 'niet de gewone Gulden Draak');
  assert.deepStrictEqual(same('Milka Chocolademelk karamel smaak 0,75 l'), [], 'karamel ontbreekt');
  assert.deepStrictEqual(same('Stroopwafels 390 g'), ['lidl: Stroopwafels'], 'niet G\'woon (merk)');
  assert.deepStrictEqual(same('Häagen-Dazs Cookies & cream pint 460 ml'), ['plus: Häagen-Dazs Cookies & cream'], 'een losse extra (pint) mag');
  const nut = [{ key: 'jumbo', items: [Mx.prepareItem({ n: 'Nutella 825 g', p: 7.99, s: '825 g', l: 'n' })] }];
  assert.deepStrictEqual(Mx.findSame(nut, Mx.buildQuery({ q: 'Nutella Hazelnootpasta 825 g' })).map((m) => m.name), ['Nutella 825 g'], 'korte naam bij de winkel (alleen het merk) blijft goed');
});

test('differs: "Gevonden als" alleen als de gevonden naam echt anders is', () => {
  const { differs } = require('../lib/match');
  assert.strictEqual(differs('Hagelslag puur', 'De Ruijter Hagelslag Puur 400g'), false, 'zelfde product, met merk en inhoud erbij');
  assert.strictEqual(differs('Calvé Pindakaas 650 g', 'calve pindakaas'), false, 'hoofdletters, accent en inhoud tellen niet');
  assert.strictEqual(differs('Hagelslag puur', 'Hagelslag melk'), true, 'puur ontbreekt: andere variant');
  assert.strictEqual(differs('', 'Pindakaas'), false, 'geen productnaam: niets om mee te vergelijken');
  assert.strictEqual(differs('8712345678906', 'Pindakaas'), true, 'alleen de barcode bekend: laat zien wat er gevonden is');
  assert.strictEqual(differs('Hagelslag puur', ''), false, 'geen gevonden naam');
});

// Gevonden in het echte bestand (1 jan 2027): "Coca-Cola Zero 1,5 l" kreeg bij Jumbo de prijs van 6 blikjes van 250 ml.
const inChain = (key, rows) => ({ key, items: rows.map(([n, p, s, l], i) => require('../lib/match').prepareItem({ n, p, s, l: l || key + i })) });
test('verpakking: 6 flesjes van 250 ml en één fles van 1,5 liter zijn niet hetzelfde', () => {
  const Mx = require('../lib/match');
  const chains = [
    inChain('jumbo', [['Coca-Cola Zero Sugar 6 x 250 ml', 6.49, '6 x 250 ml']]),
    inChain('dirk', [['Coca-Cola Zero', 2.59, '1,5 liter']]),
    inChain('plus', [['Coca-Cola Zero sugar', 2.59, 'Per 1500 ml', 'coca-cola-zero-sugar-fles-1500-ml-837291'], ['Coca-Cola Zero sugar', 6.95, 'Per 1500 ml', 'coca-cola-zero-sugar-set-1500-ml-712384']]),
  ];
  const same = (q) => Mx.findSame(chains, Mx.buildQuery(q)).map((m) => `${m.chain} ${m.price}`).sort();
  assert.deepStrictEqual(same({ name: 'Coca-Cola Zero Sugar', brand: 'Coca-Cola', qty: '1.5 l' }), ['dirk 2.59', 'plus 2.59'], 'één fles gescand');
  assert.deepStrictEqual(same({ name: 'Coca-Cola Zero Sugar', brand: 'Coca-Cola', qty: '6 x 250 ml' }), ['jumbo 6.49', 'plus 6.95'], 'zes flesjes gescand; bij Plus staat "set" in de link');
  const other = Mx.findCandidates(chains, Mx.buildQuery({ name: 'Coca-Cola Zero Sugar', brand: 'Coca-Cola', qty: '1.5 l' })).filter((c) => c.cls === 'size').map((c) => `${c.chain} ${c.sizeLabel}`);
  assert.ok(other.includes('jumbo 6 × 25 cl'), 'de zes flesjes staan bij andere groottes');
});
test('verpakking: 4 x 500 ml is geen 8 x 250 ml; 1,98 liter zonder aantal blijft gewoon het 6-pack; eten en losse porties blijven gelijk', () => {
  const Mx = require('../lib/match');
  const cola = [inChain('dirk', [['Coca-Cola Regular', 6.29, '4 x 500 ml'], ['Coca-Cola Regular 8x25 cl', 4.99, '2 liter']])];
  const q = (x) => Mx.buildQuery({ name: 'Coca-Cola Regular', brand: 'Coca-Cola', qty: x });
  assert.deepStrictEqual(Mx.findSame(cola, q('8 x 250 ml')).map((m) => m.price), [4.99]);
  assert.deepStrictEqual(Mx.findSame(cola, q('4 x 500 ml')).map((m) => m.price), [6.29]);
  const bier = [inChain('hoogvliet', [['Grolsch Radler citroen', 6.16, '1.98 liter']])];
  assert.deepStrictEqual(Mx.findSame(bier, Mx.buildQuery({ name: 'Radler citroen', brand: 'Grolsch', qty: '6 x 330 ml' })).map((m) => m.price), [6.16]);
  const yog = [inChain('hoogvliet', [['Activia Yoghurt Pruim', 2.75, '500 gram']])];
  assert.deepStrictEqual(Mx.findSame(yog, Mx.buildQuery({ name: 'Yoghurt pruim', brand: 'Activia', qty: '4 x 125 g' })).map((m) => m.price), [2.75]);
  const zeep = [inChain('spar', [["Marcel's Green soap afwasmiddel", 3.79, '500 Milliliter']])];
  assert.deepStrictEqual(Mx.findSame(zeep, Mx.buildQuery({ name: "Green soap afwasmiddel", brand: "Marcel's", qty: '500 x 1 ml' })).map((m) => m.price), [3.79], 'raar genoteerd: geen 500 flesjes');
});

test('merk al in de naam: niet dubbel in de zoektekst', () => {
  assert.equal(buildQuery({ name: 'Red Bull', brand: 'Red Bull', qty: '355ml' }).text, 'Red Bull');
  assert.equal(buildQuery({ name: 'Pindakaas', brand: 'Calvé' }).text, 'Calvé Pindakaas');
  assert.ok(buildQuery({ name: 'Red Bull', brand: 'Red Bull' }).brand.has('bull'));
});

test('huismerk van Lidl of Aldi zonder inhoud: heet het precies zo, dan is het dat product', () => {
  const K = require('../lib/koopwizer'), it = (name, brand, price, size) => K.item({ name, brand, price, size });
  const ch = [{ key: 'lidl', items: [it('Roomboter stroopwafels', 'SONDEY', 2.29), it('Roomboter stroopwafels', 'SONDEY', 2.29), it('Mini roomboterstroopwafels', 'SONDEY', 2.26)] },
    { key: 'aldi', items: [it('Smeuïge Pindakaas', 'Calvé', 4.65), it('Halfvolle melk', 'MILSANI', 0.99), it('Halfvolle melk', 'MILSANI', 1.35)] }, { key: 'dirk', items: [it('Smeuïge Pindakaas', 'Calvé', 4.35)] }];
  const same = (name, brand, qty) => findSame(ch, buildQuery({ name, brand, qty })).map((m) => [m.chain, m.price, !!m.nosize]);
  assert.deepStrictEqual(same('Roomboter stroopwafels', 'Sondey', '400 g'), [['lidl', 2.29, true]], 'twee keer dezelfde naam en prijs is één product');
  assert.deepStrictEqual(same('Halfvolle melk', 'Milsani', '1 l'), [], 'twee prijzen: dan weten we niet welke');
  assert.deepStrictEqual(same('Smeuïge Pindakaas', 'Calvé', '650 g'), [], 'een merk dat ook bij andere winkels ligt: niet zonder inhoud');
});
