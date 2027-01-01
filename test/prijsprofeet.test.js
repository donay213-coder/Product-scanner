// PrijsProfeet: aanbiedingen omzetten, 24 uur bewaren, en wat wel en niet als prijs telt.
const test = require('node:test');
const assert = require('node:assert');
const P = require('../lib/prijsprofeet'), F = require('../lib/folders'), M = require('../lib/match');
const H = 36e5, T = Date.parse('2027-01-01T09:00:00Z');
const X = (o) => ({ r: 'plus', n: 'Calvé Pindakaas', b: 'Calvé', q: '650 g', p: 3.49, o: 4.99, t: 'percentage', d: ['30% korting'], f: '2026-12-28', u: '2027-01-03', url: 'https://www.plus.nl/product/1', ...o });
const one = (o) => P.parse({ items: [X(o)] })[0];

test('gewone korting: prijs, van-prijs, geldigheid, winkelnaam en link', () => {
  const o = one();
  assert.deepStrictEqual([o.key, o.shop, o.product, o.size, o.price, o.normal, o.deal, o.from, o.until, o.pp], ['plus', 'Plus', 'Calvé Pindakaas', '650 g', 3.49, 4.99, '30% korting', '2026-12-28', '2027-01-03', true]);
  assert.strictEqual(F.label(o), '30% korting · € 3,49 · normaal € 4,99');
  assert.strictEqual(one({ n: 'Pindakaas' }).product, 'Calvé Pindakaas', 'merk ervoor als het ontbreekt');
  assert.strictEqual(one({ r: 'albert_heijn' }).shop, 'Albert Heijn');
  assert.strictEqual(one({ o: 3.49 }).normal, null, 'van-prijs gelijk aan de prijs is geen korting');
});

test('wat niet voor één stuk geldt, telt niet als prijs maar staat er wel bij', () => {
  for (const x of [{ t: 'one_plus_one', d: ['1+1 gratis'], p: 2.5, mq: 2, mp: 4.99 }, { t: 'percentage', d: ['2e halve prijs'] }, { t: null, d: ['2e halve prijs'] }, { t: 'volume', d: ['10% volumevoordeel'] }, { t: 'starting', d: ['vanaf 1.99'] }, { t: null, d: ['3 stuks 5.00'] }, { t: 'multi_buy', d: [] }, { t: 'one_plus_one', d: [] }, { t: null, d: [], mq: 2, mp: 5 }]) {
    const o = one(x);
    assert.strictEqual(o.price, null, JSON.stringify(x)); assert.ok(o.deal, JSON.stringify(x)); assert.strictEqual(o.normal, 4.99);
  }
  assert.strictEqual(one({ t: 'multi_buy', d: ['2 VOOR 5.00'], mq: 2, mp: 5 }).deal, '2 voor € 5,00');
  assert.strictEqual(one({ r: 'aldi', t: 'multi_buy', d: ['2 VOOR 0.79'], p: 0.79, mq: 2, mp: 0.79 }).price, null, 'Aldi geeft het totaal van de bundel als prijs');
  assert.strictEqual(one({ t: 'one_plus_one', d: ['1+1 gratis'], mq: 2, mp: 4.99 }).deal, '1+1 gratis');
  assert.strictEqual(one({ t: 'limited', d: ['OP=OP'] }).price, 3.49);
});

test('kaart, ledenprijs en alleen in de winkel staan als opmerking erbij; een ledenprijs is nooit de prijs', () => {
  assert.strictEqual(one({ c: 'Bonuskaart' }).note, 'met Bonuskaart');
  const l = one({ r: 'lidl', lp: 2.99, l: 'Lidl Plus', s: true });
  assert.deepStrictEqual([l.price, l.note], [3.49, 'met Lidl Plus € 2,99 · alleen in de winkel']);
  assert.strictEqual(one({ on: true }).note, 'alleen online');
});

test('onbruikbare regels eruit, dubbele één keer; een fout antwoord is geen leeg antwoord', () => {
  assert.strictEqual(P.parse({ error: 'onbekend adres' }), null); assert.strictEqual(P.parse(null), null);
  assert.deepStrictEqual(P.parse({ items: [X({ r: 'onbekend' }), X({ n: '' }), X({ p: 0, d: [] }), null] }), []);
  assert.strictEqual(P.parse({ items: [X(), X({ url: 'https://www.plus.nl/product/2' })] }).length, 1);
  assert.strictEqual(one({ url: 'javascript:alert(1)' }).url, '');
});

test('alleen wat vandaag geldt', () => {
  const o = one();
  assert.deepStrictEqual(['2026-12-27', '2026-12-28', '2027-01-03', '2027-01-04'].map((d) => P.live(o, d)), [false, true, true, false]);
  assert.ok(P.live(one({ f: '', u: '' }), '2027-01-01'));
});

test('bewaren: 12 uur niet opnieuw vragen, bij storing tot 18 uur, daarna echt weg (samen met de server hooguit 24 uur)', () => {
  const db = P.put(P.empty(), 'calvé', P.parse({ items: [X()] }), T);
  assert.strictEqual(P.get(db, 'calvé', T + 11 * H).length, 1);
  assert.strictEqual(P.get(db, 'calvé', T + 13 * H), null); assert.strictEqual(P.get(db, 'calvé', T + 13 * H, true).length, 1);
  assert.strictEqual(P.get(db, 'calvé', T + 19 * H, true), null); assert.deepStrictEqual(P.all(db, T + 19 * H), []);
  assert.strictEqual(P.get(db, 'constructor', T), null);
  assert.deepStrictEqual(P.prune(db, T + 19 * H).q, {});
  assert.ok(P.KEEP + 6 * H <= 24 * H);
  P.put(db, 'a', P.parse({ items: [X()] }), T); P.put(db, 'b', P.parse({ items: [X(), X({ r: 'spar' })] }), T);
  assert.strictEqual(P.all(db, T).length, 2, 'zonder dubbele');
  for (let i = 0; i < 200; i++) P.put(db, 'z' + i, [], T + i);
  assert.ok(Object.keys(db.q).length <= 150); assert.deepStrictEqual(P.valid({ v: 0 }), P.empty());
});

const q = M.buildQuery({ brand: 'Calvé', name: 'Pindakaas', qty: '650 g' });
const list = P.parse({ items: [X(), X({ r: 'spar', q: '350 g', p: 1.99 }), X({ r: 'jumbo', t: 'one_plus_one', d: ['1+1 gratis'], mq: 2, mp: 4.99 }), X({ r: 'dirk', n: 'Calvé Pindakaas met stukjes', p: 2.5 }),
  X({ r: 'vomar', n: 'Broodbeleg actie', b: '', q: '', e: '08712100000000', p: 3.2 }), X({ r: 'coop', n: 'Calvé Pindakaas of hagelslag', p: 1.5 })] });

test('als prijs: alleen precies dit product (naam, variant en grootte, of de barcode)', () => {
  assert.deepStrictEqual(F.priceRows(list, q).map((r) => [r.offer.key, r.offer.price]), [['plus', 3.49]]);
  assert.ok(Math.abs(F.priceRows(list, q)[0].unit.v - 3.49 / 0.65) < 0.01);
  assert.deepStrictEqual(F.priceRows(list, q, '8712100000000').map((r) => r.offer.key), ['vomar', 'plus']);
});

test('PrijsProfeet gaat voor de folder van dezelfde winkel; andere winkels uit de folder blijven', () => {
  const fl = F.flatten({ shops: { plus: { ok: true, offers: [{ product: 'Calvé Pindakaas', size: '650 g', price: 3.99 }] }, nettorama: { ok: true, name: 'Nettorama', offers: [{ product: 'Calvé Pindakaas', size: '650 g', price: 3.79 }] } } }, '2027-01-01');
  assert.deepStrictEqual(F.priceRows([...list, ...fl], q).map((r) => [r.offer.key, r.offer.price]), [['plus', 3.49], ['nettorama', 3.79]]);
  assert.deepStrictEqual(F.search([...list, ...fl], 'pindakaas').filter((o) => o.key === 'plus').length, 1);
});

test('bij het product: "dit product" ook bij 1+1 gratis; een andere grootte of variant is vergelijkbaar', () => {
  const r = F.forProduct(list, { name: 'Pindakaas', brand: 'Calvé', q, ean: '8712100000000' }), by = Object.fromEntries(r.map((o) => [o.key, o.exact]));
  assert.deepStrictEqual([by.plus, by.jumbo, by.vomar, by.spar], [true, true, true, false]);
  const it = F.forItems(list, [{ key: 'n:x', name: 'Calvé Pindakaas 650 g' }, { key: 'n:y', name: 'Halfvolle melk' }]);
  assert.deepStrictEqual(it.map((x) => x.key), ['n:x']); assert.strictEqual(it[0].offers[0].shop, 'Plus');
});

// Echte antwoorden van 1-1-2027
test('echte gevallen: lege actietekst, tegenstrijdige bedragen, dubbele en schreeuwende teksten', () => {
  const d = (o) => { const r = one(o); return [r.price, r.deal]; };
  assert.deepStrictEqual(d({ p: 8.32, o: 16.65, t: 'one_plus_one', mq: 2, mp: 16.65, d: [] }), [null, '1+1 gratis'], 'Hoogvliet, Page');
  assert.deepStrictEqual(d({ p: 2.99, o: 3.99, t: 'one_plus_one', mq: 2, mp: 5.99, d: [] }), [null, '2e halve prijs'], 'Plus, Rosewood');
  assert.deepStrictEqual(d({ p: 1.19, o: 1.79, t: 'one_plus_one', mq: 6, mp: 7.16, d: [] }), [null, '4+2 gratis'], 'Plus, Sheba');
  assert.deepStrictEqual(d({ p: 2, o: 2.09, t: 'multi_buy', mq: 2, mp: 4, d: [] }), [null, '2 voor € 4,00'], 'Plus, kipfilet');
  assert.deepStrictEqual(d({ p: 9.99, o: 13.49, t: 'multi_buy', d: [] }), [null, 'korting bij meer stuks'], 'Plus, Ariel');
  assert.deepStrictEqual(d({ p: 4.95, o: null, t: 'one_plus_one', d: [] }), [null, 'korting bij meer stuks'], 'Coop, Page');
  assert.deepStrictEqual(d({ p: 5.89, o: null, t: null, d: ['per stuk 3,99'] }), [null, 'per stuk € 3,99'], 'DekaMarkt, Magnum: de tekst noemt een ander bedrag');
  assert.deepStrictEqual(d({ p: 0.67, o: 0.84, d: ['12-pack 7,99'] }), [null, '12-pack € 7,99'], 'DekaMarkt: één blikje');
  assert.deepStrictEqual(d({ p: 7.99, o: 9.79, d: ['12-pack 7,99'] }), [7.99, ''], 'DekaMarkt: het hele pak');
  assert.deepStrictEqual(d({ p: 2.63, o: 3.49, d: ['100 GRAM VOOR 2.39'] }), [null, '100 gram voor € 2,39'], 'AH, per gewicht');
  assert.deepStrictEqual(d({ p: 0.99, o: 2.29, d: ['VOOR 0.99'] }), [0.99, '']);
  assert.deepStrictEqual(d({ p: 2.99, o: 4.49, d: ['per stuk 2,99'] }), [2.99, '']);
  assert.deepStrictEqual(d({ p: 2.99, o: 5.49, d: ['Actie'] }), [2.99, '']);
  assert.deepStrictEqual(d({ p: 3.49, d: ['50% korting', '50% KORTING'] }), [3.49, '50% korting']);
  assert.deepStrictEqual(d({ t: 'one_plus_one', mq: 3, mp: 4.99, d: ['1 + 2 GRATIS'] }), [null, '1+2 gratis']);
  assert.deepStrictEqual(d({ t: 'one_plus_one', mq: 2, mp: 4.99, d: ['1 + 1 gratis', '1 + 1 GRATIS'] }), [null, '1+1 gratis']);
  assert.deepStrictEqual(d({ t: 'multi_buy', mq: 2, mp: 12, d: ['2 VOOR 12.00'] }), [null, '2 voor € 12,00']);
  assert.deepStrictEqual(d({ t: 'limited', p: 11.99, o: null, d: ['OP=OP'] }), [11.99, 'OP=OP']);
  assert.strictEqual(d({ t: 'one_plus_one', mq: 2, mp: 7.49, o: 4.99, d: ['2e Halve Prijs', '2E HALVE PRIJS'] })[1], '2e halve prijs');
});

test('lijstje: geen aanbieding van een duidelijk andere grootte, per winkel de beste, en precies dit product eerst', () => {
  const list = P.parse({ source: 'PrijsProfeet', items: [
    { r: 'dirk', n: 'Coca-Cola Zero', b: 'Coca-Cola', q: '330 ml', p: 0.59, o: 0.77, t: 'percentage', d: ['Actie'] },
    { r: 'jumbo', n: 'Coca-Cola Zero Sugar 6 x 1,5 L', b: 'Coca-Cola', q: '6 x 1.5 L', p: 12.46, o: 15, t: 'percentage', d: [] },
    { r: 'albert_heijn', n: 'Coca-Cola Zero sugar', b: 'Coca-Cola', q: '1,5 l', p: 1.99, o: 2.69, t: 'percentage', d: ['25% korting'] },
    { r: 'albert_heijn', n: 'Coca-Cola Zero sugar lemon', b: 'Coca-Cola', q: '1,5 l', p: 1.89, o: 2.69, t: 'percentage', d: ['25% korting'] },
    { r: 'coop', n: 'Coca-Cola Zero', b: 'Coca-Cola', q: 'fles', p: 2.29, o: 2.69, t: 'percentage', d: [] },
  ] });
  const r = F.forItems(list, [{ key: 'a', name: 'Coca-Cola Zero 1,5 l' }])[0].offers.map((o) => [o.shop, o.price, o.exact]);
  assert.deepStrictEqual(r, [['Albert Heijn', 1.99, true], ['Coop', 2.29, false]]);
  assert.strictEqual(F.forItems(list, [{ key: 'a', name: 'Coca-Cola Zero' }])[0].offers.length, 3, 'zonder grootte op het lijstje: alles wat erop lijkt');
});

test('lijstje: gewone woorden vinden het echte product, geen Regular bij Zero, en iets anders met dat woord erin niet', () => {
  const list = P.parse({ source: 'PrijsProfeet', items: [
    { r: 'aldi', n: 'Langlekker houdbare melk', b: 'CAMPINA', q: '1 l', p: 0.89, t: 'limited', d: ['OP=OP'] },
    { r: 'aldi', n: 'Halfvolle koffiemelk', b: 'Melkan', q: '500 ml', p: 0.8, t: 'percentage', d: [] },
    { r: 'vomar', n: 'Scharreleieren', b: '', q: 'Tray 20 stuks, maat S/M', p: 3.99, t: 'percentage', d: [] },
    { r: 'dirk', n: 'Magere kwark aardbei', b: 'Optimel', q: '500 g', p: 1.69, t: 'percentage', d: [] },
    { r: 'dirk', n: 'Coca-Cola Regular', b: 'Coca-Cola', q: '330 ml', p: 0.59, t: 'percentage', d: [] },
    { r: 'coop', n: 'Compleet Schoon toiletpapier', b: 'Page', q: 'pak 6 rollen', p: 4.95, t: 'percentage', d: [] },
  ] });
  const of = (name) => (F.forItems(list, [{ key: 'a', name }])[0] || { offers: [] }).offers.map((o) => o.product);
  assert.deepStrictEqual(of('melk'), ['CAMPINA Langlekker houdbare melk']);
  assert.deepStrictEqual(of('eieren'), ['Scharreleieren']);
  assert.deepStrictEqual(of('Coca-Cola Zero'), []);
  assert.deepStrictEqual(of('wc papier'), ['Page Compleet Schoon toiletpapier']);
  assert.strictEqual(P.ask('wc papier'), 'toiletpapier');
});
