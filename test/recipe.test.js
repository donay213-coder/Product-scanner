'use strict';
const test = require('node:test');
const assert = require('node:assert');
const R = require('../lib/recipe.js');
const S = require('../lib/search.js');
const M = require('../lib/match.js');
const short = (x) => x && { qty: x.qty, unit: x.unit, name: x.name, pantry: x.pantry };

test('regels uit een recept: hoeveelheid, eenheid en ingrediënt', () => {
  assert.deepEqual(short(R.parseLine('400 g spaghetti')), { qty: 400, unit: 'g', name: 'spaghetti', pantry: false });
  assert.deepEqual(short(R.parseLine('- 1 rode ui, gesnipperd')), { qty: 1, unit: '', name: 'rode ui', pantry: false });
  assert.deepEqual(short(R.parseLine('2-3 tenen knoflook (geperst)')), { qty: 3, unit: 'teen', name: 'knoflook', pantry: false });
  assert.deepEqual(short(R.parseLine('• 1 blik tomatenblokjes (400 g)')), { qty: 1, unit: 'blik', name: 'tomatenblokjes', pantry: false });
  assert.deepEqual(short(R.parseLine('200ml kookroom')), { qty: 200, unit: 'ml', name: 'kookroom', pantry: false });
  assert.deepEqual(short(R.parseLine('1,5 kg kruimige aardappelen')), { qty: 1.5, unit: 'kg', name: 'kruimige aardappelen', pantry: false });
  assert.deepEqual(short(R.parseLine('½ citroen')), { qty: 0.5, unit: '', name: 'citroen', pantry: false });
  assert.deepEqual(short(R.parseLine('een snufje zout')), { qty: 1, unit: 'snufje', name: 'zout', pantry: true });
  assert.deepEqual(short(R.parseLine('2 el olijfolie')), { qty: 2, unit: 'el', name: 'olijfolie', pantry: true });
  assert.deepEqual(short(R.parseLine('Zout en peper naar smaak')), { qty: null, unit: '', name: 'zout en peper', pantry: true });
  assert.deepEqual(short(R.parseLine('geraspte kaas')), { qty: null, unit: '', name: 'geraspte kaas', pantry: false });
});

test('kopjes, lege regels en bereidingszinnen worden overgeslagen', () => {
  assert.equal(R.parseLine(''), null);
  assert.equal(R.parseLine('Voor de saus:'), null);
  assert.equal(R.parseLine('Ingrediënten'), null);
  assert.equal(R.parseLine('Breng een grote pan water met zout aan de kook en kook de pasta beetgaar volgens de verpakking.'), null);
  const all = R.parse('Ingrediënten (4 personen)\n400 g spaghetti\n\nVoor de saus:\n1 ui\n2 el olijfolie\n1 ui');
  assert.deepEqual(all.map((x) => x.name), ['spaghetti', 'ui', 'olijfolie'], 'dubbele regels één keer');
});

test('product kiezen: het woord zelf, bij jouw winkel, het meest basale en dan het goedkoopste', () => {
  const chains = [
    { key: 'lidl', items: [{ n: 'Spaghetti', p: 0.89, s: '500 g' }, { n: 'Spaghettisaus classico', p: 1.19, s: '500 g' }, { n: 'Volkoren spaghetti biologisch', p: 1.49, s: '500 g' }, { n: 'Uien', p: 0.99, s: '1 kg' }, { n: 'Rode uien', p: 1.29, s: '500 g' }, { n: 'Hagelslag melk', p: 1.59, s: '400 g' }, { n: 'Halfvolle melk', p: 0.99, s: '1 l' }, { n: 'Paprika rood', p: 0.79, s: '1 stuk' }] },
    { key: 'ah', items: [{ n: 'AH Spaghetti', p: 1.09, s: '500 g' }, { n: 'AH Kookroom light', p: 1.39, s: '250 ml' }, { n: 'AH Kookroom', p: 1.29, s: '250 ml' }, { n: 'Grolsch Radler citroen', p: 0.76, s: '330 ml' }, { n: 'AH Citroenen', p: 1.49, s: '3 stuks' }, { n: 'AH Spaghetti met eieren', p: 1.39, s: '500 g' }, { n: 'AH Scharreleieren', p: 2.99, s: '10 stuks' }, { n: 'AH Basilicum', p: 0.99, s: '15 g' }, { n: 'Oma\'s tomatensoep met verse basilicum', p: 2.99, s: '500 ml' }] },
  ].map((c) => ({ key: c.key, items: c.items.map((p) => M.prepareItem(p)) }));
  const idx = S.buildIndex(chains, (k) => ({ lidl: 'Lidl', ah: 'Albert Heijn' })[k]);
  const find = (name, shop) => R.pick(S.searchLocal(idx, R.searchQuery(name), { max: 300 }), name, shop);
  assert.equal(find('spaghetti', 'Lidl').name, 'Spaghetti');
  assert.equal(find('spaghetti', 'Lidl').price, 0.89);
  assert.equal(find('spaghetti', 'Albert Heijn').name, 'AH Spaghetti');
  assert.equal(find('ui', 'Lidl').name, 'Uien', 'meervoud telt mee');
  assert.equal(find('rode ui', 'Lidl').name, 'Rode uien');
  assert.equal(find('kookroom', 'Albert Heijn').name, 'AH Kookroom', 'kortste naam (basis) vóór light');
  const other = find('kookroom', 'Lidl');
  assert.equal(other.name, 'AH Kookroom', 'niet bij jouw winkel: toch voorstellen');
  assert.equal(other.price, null, 'maar zonder prijs van jouw winkel');
  assert.equal(find('saffraan', 'Lidl'), null);
  assert.equal(find('melk', 'Lidl').name, 'Halfvolle melk', 'niet de hagelslag melk');
  assert.equal(find('citroen', 'Albert Heijn').name, 'AH Citroenen', 'niet de Radler citroen');
  assert.equal(find('eieren', 'Albert Heijn').name, 'AH Scharreleieren', 'niet de spaghetti met eieren');
  assert.equal(find('rode paprika', 'Lidl').name, 'Paprika rood', 'rode = rood');
  assert.equal(find('verse basilicum', 'Albert Heijn').name, 'AH Basilicum', 'verse hoeft niet in de naam');
});

test('verpakking: genoeg voor het recept, laagste prijs per kilo; geen 1-centartikelen of drank bij groente', () => {
  const chains = [{ key: 'ah', items: [{ n: 'AH Kipfilet', p: 1.99, s: '100 g' }, { n: 'AH Kipfilet', p: 4.49, s: '300 g' }, { n: 'AH Kipfilet', p: 6.99, s: '600 g' },
    { n: 'Mini Banaan', p: 0.01, s: '1 stuk' }, { n: 'Protein drink banaan', p: 1.99, s: '330 ml' }, { n: 'AH Bananen', p: 1.79, s: '5 stuks' }] }]
    .map((c) => ({ key: c.key, items: c.items.map((p) => M.prepareItem(p)) }));
  const idx = S.buildIndex(chains, () => 'Albert Heijn');
  const it = R.parseLine('500 g kipfilet');
  const p = R.pick(S.searchLocal(idx, R.searchQuery(it.name), { max: 300 }), it.name, 'Albert Heijn', it);
  assert.equal(p.size, '600 g', 'genoeg voor 500 g');
  const b = R.pick(S.searchLocal(idx, 'bananen', { max: 300 }), 'bananen', 'Albert Heijn', { qty: 2, unit: '' });
  assert.equal(b.name, 'AH Bananen');
});

test('opties per ingrediënt: alleen echte kandidaten, eerst bij jouw winkel, per soort één verpakking, hooguit 6', () => {
  const chains = [
    { key: 'lidl', items: [{ n: 'Halfvolle melk', p: 0.99, s: '1 l' }, { n: 'Halfvolle melk', p: 1.79, s: '2 l' }, { n: 'Volle melk', p: 1.09, s: '1 l' }, { n: 'Magere melk', p: 0.95, s: '1 l' },
      { n: 'Hagelslag melk', p: 1.59, s: '400 g' }, { n: 'Roomboter ongezouten', p: 2.19, s: '250 g' }, { n: 'Roomboter taartjes', p: 2.19, s: '500 g' }] },
    { key: 'ah', items: [{ n: 'Campina Halfvolle melk', p: 1.49, s: '1 l' }, { n: 'AH Roomboter gezouten', p: 2.49, s: '250 g' }] },
  ].map((c) => ({ key: c.key, items: c.items.map((p) => M.prepareItem(p)) }));
  const idx = S.buildIndex(chains, (k) => ({ lidl: 'Lidl', ah: 'Albert Heijn' })[k]);
  const opts = (name, shop, need) => R.options(S.searchLocal(idx, R.searchQuery(name), { max: 300 }), name, shop, need);
  const melk = opts('melk', 'Lidl', { qty: 1, unit: 'l' });
  assert.deepEqual(melk.map((o) => [o.name, o.size, o.price]), [['Magere melk', '1 l', 0.95], ['Halfvolle melk', '1 l', 0.99], ['Volle melk', '1 l', 1.09], ['Campina Halfvolle melk', '1 l', null]]);
  assert.equal(melk[3].low.shop, 'Albert Heijn', 'niet bij Lidl: waar dan wel, en voor hoeveel');
  assert.ok(!melk.some((o) => /Hagelslag/.test(o.name)), 'geen hagelslag melk');
  const boter = opts('roomboter', 'Lidl', null);
  assert.deepEqual(boter.map((o) => o.name), ['Roomboter ongezouten', 'AH Roomboter gezouten'], 'geen roombotertaartjes');
  assert.deepEqual(opts('saffraan', 'Lidl', null), []);
});

test('met de namen van KoopWizer: één ei, rode uien, winterpeen, tarwebloem en half-om-half gehakt', () => {
  assert.deepEqual(['2 grote rode uien', 'verse basilicum', '1 ei', 'volle melk', 'verse'].map((x) => R.askText(x)), ['rode uien', 'basilicum', 'ei', 'volle melk', 'verse']);
  const K = require('../lib/koopwizer');
  const it = (name, price, aisle, size) => { const x = K.item({ name, brand: '', price, size }); x.aisle = aisle; return x; };
  const idx = S.buildIndex([{ key: 'dirk', items: [it('Scharreleieren M/L', 2.49, 'zuivel'), it('Ei salade', 1.99, 'kaas'), it('Surprise ei', 1.29, 'snoep'), it('Rode uien', 0.95, 'groente'), it('Uien', 0.79, 'groente'),
    it('Winterpeen', 0.98, 'groente', '1 kg'), it('Luchtverfrisser bloemen', 0.85, 'huishouden'), it('Tarwebloem', 0.8, 'ontbijt'), it('Kruidenmix voor gehakt', 0.69, 'conserven', '40 g'), it('Half-om-half gehakt', 3.49, 'vlees')] }], () => 'Dirk');
  const names = (name) => R.options(S.searchLocal(idx, R.searchQuery(name), { max: 300 }), name, 'Dirk', {}).map((o) => o.name);
  assert.deepEqual(names('ei'), ['Scharreleieren M/L']);
  assert.deepEqual(names('rode ui'), ['Rode uien']);
  assert.deepEqual(names('wortels'), ['Winterpeen']);
  assert.deepEqual(names('bloem'), ['Tarwebloem']);
  assert.deepEqual(names('gehakt'), ['Half-om-half gehakt']);
});

test('recept: winkelnamen, blikjes en verpakkingswoorden', () => {
  assert.deepEqual(short(R.parseLine('1 stukje gember')), { qty: 1, unit: 'stuk', name: 'gember', pantry: false });
  assert.deepEqual(short(R.parseLine('8 stronken witlof')), { qty: 8, unit: 'stronk', name: 'witlof', pantry: false });
  assert.equal(R.parseLine('300 ml lauw water').pantry, true);
  assert.equal(R.askText('ham'), 'achterham');
  assert.equal(R.askText('preien'), 'prei');
  assert.equal(R.askText('geraspte Parmezaanse kaas'), 'parmigiano reggiano');
  const it = (n, p, s, aisle) => ({ ...M.prepareItem({ n, l: n, p, s }), aisle });
  const index = S.buildIndex([{ key: 'dirk', items: [it('Tonijn in zonnebloemolie', 1.79, '145 g', 'conserven'), it('Tonijnsalade', 1.69, '175 g', 'kaas'), it('Kattenvoer tonijn', 0.49, '85 g', 'dieren'), it('Elstar appels', 1.99, '1 kg', 'groente'),
    it('Appel kaneelcake', 0.99, '400 g', 'ontbijt'), it('Achterham', 1.55, '80 g', 'kaas'), it('Ham kaas croissant', 0.88, '', 'brood')] }], (k) => k);
  const opt = (line) => { const p = R.parseLine(line); return R.options(S.searchLocal(index, R.searchQuery(p.name), { max: 300 }), p.name, '', p).map((x) => x.name); };
  assert.deepEqual(opt('2 blikken tonijn'), ['Tonijn in zonnebloemolie']);
  assert.deepEqual(opt('1 appel'), ['Elstar appels']);
  assert.deepEqual(opt('200 g ham'), ['Achterham']);
});

test('recept: het merk telt niet als extra woord, en saus in ml mag in gram verkocht worden', () => {
  const it = (n, own, p, s, aisle) => ({ ...M.prepareItem({ n, l: n, p, s }), own, aisle });
  const index = S.buildIndex([{ key: 'dirk', items: [it('Hoogland Remouladesaus', 'remouladesaus', 0.99, '150 g', 'vlees'), it("G'woon Frambozen", 'frambozen', 2.95, '250 g', 'diepvries'), it('Wicky Framboos', 'framboos', 0.99, '1,5 l', 'dranken'),
    it('Altijd Handig Avocado Snijder', 'avocado snijder', 1.25, '', 'huishouden'), it('Eat me Avocado', 'avocado', 1.49, '', 'groente'), it('Sum & Sam Kokosmelk', 'kokosmelk', 1.29, '25 cl', 'pasta'),
    it('Zoete uien 3 stuks', 'zoete uien 3 stuks', 1.95, '3 stuks', 'groente'), it('Gele uien', 'gele uien', 0.89, '', 'groente')] }], (k) => k);
  const opt = (line) => { const p = R.parseLine(line); return R.options(S.searchLocal(index, R.searchQuery(p.name), { max: 300 }), p.name, '', p).map((x) => x.name); };
  assert.deepEqual(opt('200 ml remouladesaus'), ['Hoogland Remouladesaus']);
  assert.deepEqual(opt('250 g frambozen'), ["G'woon Frambozen"]);
  assert.deepEqual(opt('2 rijpe avocado\'s'), ['Eat me Avocado']);
  assert.deepEqual(opt('400 ml kokosmelk'), ['Sum & Sam Kokosmelk']);
  assert.deepEqual(opt('½ ui'), ['Gele uien', 'Zoete uien 3 stuks']);
});

test('zeker: alleen invullen wat gewoon is wat je vroeg', () => {
  const o = (name, own) => ({ name, own, size: '', offers: [{ shop: 'x', price: 1 }] });
  for (const [vraag, name, own] of [['spaghetti', 'AH Spaghetti', 'spaghetti'], ['eieren', 'Scharreleieren m/l 6 stuks', ''], ['tandpasta', 'DENTEX Tandpasta', 'tandpasta'], ['bananen', 'Del Monte Bananen 1 kg', 'bananen'], ['halfvolle melk', 'Halfvolle melk 1 l', ''], ['gehakt', 'Half-om-half gehakt', '']])
    if (name !== 'Half-om-half gehakt') assert.ok(R.certain(vraag, o(name, own)), `${vraag} → ${name}`);
  for (const [vraag, name, own] of [['melk', 'Melkunie Volle Melk 1 L', 'volle melk'], ['brood', 'Jumbo Pita Broodjes 4 stuks', 'pita broodjes'], ['kaas', 'Old Amsterdam Kaas 35+ plakken', 'kaas 35 plakken'], ['ketchup', 'Ketchup zero', 'ketchup zero'], ['hagelslag', 'Gekleurde hagelslag', 'gekleurde hagelslag'], ['koek', 'Spekkoek', 'spekkoek'], ['boter', 'Roomboter ongezouten', 'roomboter ongezouten']])
    assert.ok(!R.certain(vraag, o(name, own)), `${vraag} mag geen ${name} worden`);
});

test('bij koffie, zout en brood ook naar de gewone soorten vragen', () => {
  assert.deepEqual(R.also('Koffie'), ['filterkoffie', 'koffiebonen', 'koffiepads']);
  assert.equal(R.also('WC-papier').length, 3);
  assert.deepEqual(R.also('spaghetti'), []);
});

test('offerIs: een aanbieding bij een ingrediënt moet echt dat ingrediënt zijn', () => {
  const is = (name, product, b = '', size = '') => R.offerIs(name, { product, b, size });
  for (const [n, p, b] of [['Rundergehakt', 'Rundergehakt'], ['Knoflook', 'Verse knoflook'], ['Knoflook', 'Jumbo Knoflook 3 stuks', 'Jumbo'], ['Halfvolle melk', 'Arla Bio halfvolle melk', 'Arla'], ['Bloemkool', 'Bloemkool'], ['Citroenen', 'Citroenen los'], ['Kruimige aardappelen', 'Kruimige en/of vastkokende aardappelen'], ['Feta', 'Minos Feta', 'Minos']]) assert.ok(is(n, p, b), n + ' ← ' + p);
  for (const [n, p, b] of [['Knoflook', 'Vis Marine Garnalen knoflook', 'Vis Marine'], ['Knoflook', 'Jumbo Champignons Knoflook 100 g', 'Jumbo'], ['Mango', 'AH Slaverrijker bloemkool/mango', 'AH'], ['Basilicum', 'Heinz Tomaten blokjes basilicum', 'Heinz'], ['Bieslook', 'AH Scharrel kipfilet bieslook', 'AH'],
    ['Tonijn', 'AH Tonijn M', 'AH'], ['Appels', 'AH Appel witlof M', 'AH'], ['Amandelen', 'Jumbo Roomboter Kransen Amandel 250 g', 'Jumbo'], ['Kurkuma', 'Smaakt Zuurkool & gember/kurkuma bio', 'Smaakt']]) assert.ok(!is(n, p, b), n + ' ↚ ' + p);
});
