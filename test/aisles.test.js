'use strict';
const test = require('node:test');
const assert = require('node:assert');
const A = require('../lib/aisles.js');

test('productnamen komen in de goede afdeling', () => {
  const cases = {
    groente: ['Bananen', 'AH Komkommer', 'Rode uien 1 kg', 'Jumbo Cherrytomaten', 'Elstar appels', 'Verse spinazie', 'Champignons'],
    brood: ['AH Volkorenbrood heel', 'Croissants 4 stuks', 'Krentenbollen', 'Beschuit'],
    vlees: ['Kipfilet 500 g', 'Rundergehakt', 'Zalmfilet', 'Vegetarische burger', 'Kipnuggets', 'Speklapjes'],
    kaas: ['Jong belegen kaas plakken', 'Beemster 48+', 'Achterham', 'Salami plakken', 'Rookworst'],
    zuivel: ['Halfvolle melk 1 L', 'Griekse yoghurt', 'Roomboter', 'Scharreleieren 10 stuks', 'Vla vanille', 'Kwark'],
    ontbijt: ['Calvé Pindakaas 350 g', 'Hagelslag melk', 'Nutella hazelnootpasta', 'Aardbeienjam', 'Cruesli', 'Havermout'],
    pasta: ['Spaghetti', 'Basmatirijst', 'Penne rigate', 'Kokosmelk', 'Mie nestjes', 'Tortilla wraps'],
    conserven: ['Tomatenpuree', 'Heinz tomatenketchup', 'Kidneybonen', 'Appelmoes', 'Unox rookworst soep', 'Mayonaise'],
    snoep: ['Lay\'s chips paprika', 'Tony\'s Chocolonely melk', 'Stroopwafels', 'Drop', 'Haribo Goudbeertjes', 'Gezouten pinda\'s'],
    dranken: ['Coca-Cola Zero 1,5 L', 'Spa rood', 'Appelsap', 'Douwe Egberts koffiebonen', 'Pickwick thee', 'Lipton ice tea'],
    alcohol: ['Heineken bier 6 x 33 cl', 'Rode wijn', 'Grolsch krat'],
    diepvries: ['Diepvries doperwten', 'Iglo vissticks', 'Magnum ijs', 'Patat', 'Pizza margherita'],
    drogist: ['Tandpasta', 'Shampoo', 'Deodorant', 'Pampers luiers', 'Paracetamol'],
    huishouden: ['Wc-papier', 'Afwasmiddel', 'Vaatwastabletten', 'Wasmiddel', 'Kattenvoer', 'Vuilniszakken'],
  };
  for (const [k, names] of Object.entries(cases))
    for (const n of names) assert.equal(A.byName(n), k, `${n} → ${A.byName(n)}, verwacht ${k}`);
});

test('onbekend blijft onbekend (geen gok)', () => {
  assert.equal(A.byName('Cadeaukaart'), null);
  assert.equal(A.byName(''), null);
  assert.equal(A.byName(null), null);
});

test('categorieën van Open Food Facts gaan voor de naam', () => {
  assert.equal(A.byCats(['en:plant-based-foods-and-beverages', 'en:spreads', 'en:nut-butters', 'en:peanut-butters']), 'ontbijt');
  assert.equal(A.byCats(['en:dairies', 'en:cheeses']), 'kaas');
  assert.equal(A.byCats(['en:dairies', 'en:milks']), 'zuivel');
  assert.equal(A.byCats(['en:beverages', 'en:alcoholic-beverages', 'en:beers']), 'alcohol');
  assert.equal(A.byCats(['en:frozen-foods', 'en:vegetables']), 'diepvries');
  assert.equal(A.byCats(['en:canned-foods', 'en:vegetables']), 'conserven');
  assert.equal(A.byCats(['en:beverages', 'en:sodas']), 'dranken');
  assert.equal(A.byCats(['en:plant-based-foods-and-beverages']), null);
  assert.equal(A.byCats(null), null);
});

test('afdeling van een lijstproduct: eigen keuze, dan categorie, dan naam, anders Overig', () => {
  assert.equal(A.of({ name: 'Bananen' }), 'groente');
  assert.equal(A.of({ name: 'Bananen', ac: 'snoep' }), 'snoep');
  assert.equal(A.of({ name: 'Bananen', ac: 'snoep', ai: 'brood' }), 'brood');
  assert.equal(A.of({ name: 'Bananen' }, { bananen: 'diepvries' }), 'diepvries');
  assert.equal(A.of({ name: 'Cadeaukaart' }), 'overig');
  assert.equal(A.of({ name: 'X', ai: 'bestaatniet' }), 'overig');
});

test('groeperen volgt de looproute; lege afdelingen vallen weg', () => {
  const items = [{ id: 1, name: 'Shampoo' }, { id: 2, name: 'Bananen' }, { id: 3, name: 'Cadeaukaart' }, { id: 4, name: 'Appels' }];
  const g = A.group(items);
  assert.deepEqual(g.map((x) => x.key), ['groente', 'drogist', 'overig']);
  assert.deepEqual(g[0].items.map((x) => x.id), [2, 4]);
  assert.equal(g[0].label, 'Groente en fruit');
});

test('eigen keuze onthouden per productnaam', () => {
  assert.equal(A.fixKey('  AH Bananen  '), A.fixKey('ah bananen'));
});

test('echte namen uit zoekresultaten: snoep en fruit gescheiden, drank en babyvoeding apart', () => {
  const cases = {
    snoep: ['Red Band Zoete appels 180 g', "M&M's Pinda 125 g", 'Lonka Soft nougat pinda puur 220 g', 'Lambertz Pindarotsjes melk 250 g', 'Bolletje Pinda pepsels 115 g', 'Ongezouten pinda‘s 200 g', "G'woon Pindas gezouten 250 g", 'Cheetos Chipito kaas 125 g'],
    groente: ['Jonagold appels los.', 'Kanzi Appels zak 1 kg', 'Elstar appels 1500 Gram', 'SPRANK Appels zak 1 kg', 'Kanzi Appels 4 Stuks'],
    dranken: ['Flevosap Appel 1 l', "G'woon Tintelfruit appel-perzik 1,5 liter", 'DubbelFrisss Appel & perzik 1,5 l', 'Wicky Appel 1,5 liter', 'Appelsientje Sinaasappelsap 1 l'],
    drogist: ['Olvarit 8+ Maanden Appel Banaan Peer 200 g', 'Bonbébé Appel 4+ maanden 125 g'],
    zuivel: ['Almhof Roomyoghurt Spaanse sinaasappel 500 g', 'Optimel Magere kwark appel kaneel 500 g'],
    ontbijt: ['Calvé Pindakaas pot 650 g', "G'woon Pindakaas 350 g"],
  };
  Object.assign(cases, {
    snoep2: ['Millies Pinda knabbels 110 gram', 'Pretzel snack pinda', 'Duyvis Tijgernootjes bacon-kaas 275 g', "PLUS Pinda choco's Fairtrade Per 250 g", "Hero B'tween pinda 25 g", "Hero B'tween pinda pindakaas 150 g", 'Jumbo Cashew Pinda Mix 200 g', "G'woon Cashew-pinda mix honing en zout 200 g"],
    dranken2: ['Van de Boom Appel 1 l', 'Appelsientje Frisfruit appel 1 liter'],
    brood: ['Koopmans Appel kruimeltaart mix 410 g'],
  });
  for (const k of ['snoep2', 'dranken2']) { cases[k.slice(0, -1)] = [...cases[k.slice(0, -1)], ...cases[k]]; delete cases[k]; }
  for (const [k, names] of Object.entries(cases))
    for (const n of names) assert.equal(A.byName(n), k, `${n} → ${A.byName(n)}, verwacht ${k}`);
});

test('indeling van de winkels zelf (KoopWizer): de meeste stemmen winnen, bij gelijk beslist de naam', () => {
  const B = (name, ...cats) => A.byShop(cats, name);
  assert.equal(B('Trostomaten los', 'Aardappelen, groente & fruit', 'Groente'), 'groente');
  assert.equal(B('Tomaten Ketchup', 'Soepen, conserven, sauzen, smaakmakers, olie & zuren', 'Ketchup', 'voorraadkast > soepen conserven sauzen smaakmakers'), 'conserven');
  assert.equal(B('Schuurpoeder citroen fris', 'Huishouden en dieren', 'Schuurmiddel'), 'huishouden');
  assert.equal(B('Wokkels Paprika Chips', 'Koek, snoep, chocolade en chips', 'Paprika chips'), 'snoep');
  assert.equal(B('Chocolademelk halfvol', 'Zuivel, eieren', 'Houdbare melk en chocolademelk'), 'zuivel');
  assert.equal(B('Fruit Banaan 4+ maanden', 'Baby en kind', 'Fruithapjes'), 'drogist');
  assert.equal(B('Broccoli Roosjes', 'Diepvries', 'Diepvries groente'), 'diepvries');
  assert.equal(B('Jong belegen plakken', 'Zuivel & kaas', 'Plakken kaas', 'Kaas, vleeswaren, tapas'), 'kaas');
  assert.equal(B('Appelsap', 'Aardappelen, groente & fruit', 'Vruchtensappen'), 'dranken', 'één tegen één: de naam zegt sap');
  assert.equal(B('Iets', 'Food', 'ALDI merken > Offers'), null);
  assert.equal(A.byShop(undefined, 'Melk'), null);
});
