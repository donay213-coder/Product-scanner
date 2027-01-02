'use strict';
const test = require('node:test');
const assert = require('node:assert');
const Real = require('../lib/real');
const K = require('../lib/koopwizer');
const Search = require('../lib/search');

// Echte productnamen uit de antwoorden van KoopWizer en PrijsProfeet (1-1-2027): eerst wat het wél is, dan wat er alleen op lijkt.
const CASES = {
  spekkoek: [['JAVA FOOD Spekkoek Pandan', 'AH Spekkoek pandansmaak', 'Oriental Spekkoek Chocolade (Kwart)'], ['Zeeuws spek', "G'woon Spekkenpret", 'Peijnenburg Ontbijtkoek']],
  spek: [['Zeeuws spek', 'DekaVers Gerookt spek ambachtelijk', 'Noordertrots Vette Spekblokjes', 'AH Katenspek', 'Jumbo Zeeuws Spek 160 g'], ['JAVA FOOD Spekkoek Pandan', "G'woon Spekkenpret", '1 de Beste Spekken', 'Haricot verts met spek', 'Verstegen Kruidenmix voor speklapjes', '11Er Spek Rösti', 'Angus burgers of hamburgers met spek']],
  ham: [['AH Achterham', 'ALDI Luchtgedroogde rauwe ham', 'Slagers kwaliteit Hamblokjes'], ['AH Smeerkaas ham 15+', "Lay's Hamka's Chips 125 gr", 'MANO DUONA ham-kaascroissant', 'Knorr Maaltijdmix ovenpasta ham-kaas', 'Johma Oet Twente Ham-Prei Salade', 'Jumbo Champignons']],
  ei: [['AH Scharreleieren', 'Vrije Uitloop Ei M L Wit'], ['Johma Ei salade', 'AH Aardbeien', 'Westland Luxe ei schotel']],
  eend: [['AH Eendenborst'], ['WC-Eend Toiletblok aqua blue 4 in 1', 'Jumbo Hondenpaté Adult Eend', 'Hema badbruis eend']],
  kip: [['Bio+ Kipfilet', "G'woon Kip sate"], ['Johma Kip-kerrie salade', "G'woon Bouillon blokjes kip", "G'woon Kattenvoer mousse kip", 'Mora Kip Oriëntal style Loempia', 'Catisfactions Kip']],
  bloem: [["G'woon Tarwebloem", 'Il Molino Bloem "00" voor pizza'], ["G'woon Bloemkoolroosjes", "G'woon Allesreinigersdoekjes bloemen", 'Het Zuiden Bloemen honing helder vloeibaar', 'AH Excellent Servetten ecru met bloemen']],
  wijn: [['Zuidkaap Witte wijn', 'Simply 0 Rode wijn alcoholvrij'], ["G'woon Witte Wijn Azijn", 'Colgate Max White Tandpasta Tegen Koffie, Thee Wijn Vlekken', 'GOURMET Rode wijn-portsaus']],
  roomboter: [['Lurpak Roomboter ongezouten', 'Zuivelmeester Roomboter gezouten wikkel', 'Echte Boter Roomboter maar dan gezouten'], ["G'woon Roomboter stroopwafels", 'Roomboter croissant', 'Jumbo Roomboter Kransjes Greinsuiker 200 g']],
  suiker: [['Van Gilse Fijne kristalsuiker', 'Sundale Suiker'], ['Taksi Jungle fruit geen suiker toegevoegd', 'Royal Club Tonic classic 0% suiker', 'Jumbo Kingsize Suiker Pinda\'s 325 g']],
  paprika: [['AH Paprika rood', 'Bio+ Biologische Puntpaprika Rood'], ['Pringles Paprika', "Lay's Paprika Chips 200 gr", 'Verstegen Strooier Paprika Mild', 'Zonnatura Paprika spread 67% groente']],
  tomaten: [['Trostomaten los', 'Heinz Tomaten blokjes naturel'], ['Heinz Tomaten Ketchup', 'Knorr Tomaten wraps', 'Akfa Tomaten puree']],
  peren: [['Hollandse Conference peren', 'conference handperen', 'Stoofperen Gieser Wildeman'], ['Raak Vruchtensiroop peren zero sugar', '1Fruit Peer drink', "G'woon Fruitijsjes peren"]],
  karnemelk: [['Arla Bio karnemelk'], ['Zuivelmeester Halfvolle melk']],
  zout: [['Jozo Zout fijn zonder jodium', 'Ambtman Keukenzout fijn', 'Drogheria Middellandse zeezout'], ['Venco Zwartwitjes Hard Zout', 'Maza Hoemoes minder zout', 'Maggi Jus naturel minder zout', 'American Microwave Pop Corn Zout']],
  melk: [['Zuivelmeester Halfvolle melk', 'Melkunie Volle Melk'], ['Arla Bio karnemelk', 'Verkade Melk chocoladereep', 'Biologische kokosmelk', 'AH Excellent Luxe gespoten kransjes melk puur wit']],
  soep: [["Unox Soep In Blik Stevige Erwtensoep", "Jumbo's Goedgevulde Soep Boerenkool, Worst en Knolselderij 500 g"], ['Maggi Groente bouillon blokjes voordeelpak']],
  drop: [["G'woon Engelse drop", 'Venco Dropmix zacht & zoet voordeel', 'Klene Ademin Suikervrije Drop Keelpastille Zak'], []],
  olijfolie: [['Bertolli Classico olijfolie', "G'woon Olijfolie extra vierge"], ['Vis Marine Ansjovis in Olijfolie', "Lay's Gourmet Zeezout Olijfolie & Kruiden Chips 145 gr"]],
  billendoekjes: [['Zwitsal Baby lotion billendoekjes'], []],
  'rode ui': [['Rode Uien', 'AH Biologisch Rode uien'], ["G'woon Rode bieten met ui", 'AH Gele uien']],
  'pizza salami': [['AH Verse pizza salami piccante', "G'woon Steenoven pizza salami"], ['Stegeman Salami']],
  'kip kerrie salade': [['Johma Pikante kip-kerrie salade', 'DekaVers Salade kip-kerrie'], ['Johma Ei salade']],
  eiersalade: [['Johma Ei salade', 'AH Eiersalade bieslook'], ['Scharreleieren m/l', 'Johma Tonijn salade']],
  havermelk: [['Oatly Haverdrink', "Alpro Haver drink"], ['Halfvolle melk']],
  gemberbier: [['Fever-Tree Ginger Beer'], ['Hertog Jan bier']],
};
for (const [q, [yes, no]] of Object.entries(CASES)) test('zoeken op ' + q, () => {
  for (const n of yes) assert.ok(Real.isIt(q, n), `${n} is ${q}`);
  for (const n of no) assert.ok(!Real.isIt(q, n), `${n} is geen ${q}`);
});

test('het merk telt niet als soort, en een merk zoeken geeft alles van dat merk', () => {
  const o = (own, brand) => ({ own, brand });
  assert.ok(Real.isIt('red bull', 'Red Bull Energy drink suikervrij', o('energy drink suikervrij', 'Red Bull')));
  assert.ok(!Real.isIt('red bull', 'LEGO SPEED CHAMPIONS Oracle Red Bull Racing RB20 F1 racewagen', o('speed champions oracle red bull racing rb20 f1 racewagen', 'LEGO')));
  assert.ok(Real.isIt("lay's paprika", "Lay's Chips paprika", o('chips paprika', "Lay's")), 'merk erbij: dan zijn chips juist goed');
  assert.ok(Real.isIt('spekkoek', 'JAVA FOOD Spekkoek Pandan', o('spekkoek pandan', 'JAVA FOOD')));
});

test('de afdeling helpt: paprika in de groente, niet bij de chips', () => {
  assert.ok(!Real.isIt('melk', 'Melk hele hazelnoot', { aisle: 'snoep' }));
  assert.ok(!Real.isIt('kersen', 'Geurkaars kersen', { aisle: 'huishouden' }));
  assert.ok(Real.isIt('kersen', 'Kersen zonder pit op siroop', { aisle: 'conserven' }));
  assert.ok(!Real.isIt('appel', 'Van de Boom Appel', { size: '1 l' }), 'een liter appel is sap');
  assert.ok(Real.isIt('appel', 'Elstar appels', { size: '1,5 kg' }));
});

test('sort: het product zelf voorop, de rest blijft bewaard, één afdeling bij wat het is', () => {
  const r = (name, aisle) => ({ name, aisle, offers: [] });
  const { real, rest } = Real.sort([r('Theedoeken', 'diepvries'), r('Theedoek grijs', 'huishouden'), r('Theedoek blauw', 'huishouden'), r('Theedoekenrek', 'huishouden')], 'theedoeken');
  assert.deepStrictEqual(real.map((x) => x.name + ':' + x.aisle), ['Theedoeken:huishouden', 'Theedoek grijs:huishouden', 'Theedoek blauw:huishouden']);
  assert.strictEqual(rest.length, 1);
  const g = Real.sort([r('Sperziebonen', 'groente'), r('Sperziebonen fijn', 'conserven'), r('Sperziebonen vriesvers', 'diepvries')], 'sperziebonen');
  assert.deepStrictEqual(g.real.map((x) => x.aisle), ['groente', 'conserven', 'diepvries'], 'vers, blik en diepvries blijven apart');
  assert.deepStrictEqual(Real.sort([], 'spek'), { real: [], rest: [] });
  assert.deepStrictEqual(Real.sort(null, 'spek'), { real: [], rest: [] });
});

test('andere schrijfwijzen: aan elkaar of los', () => {
  assert.deepStrictEqual(Real.spellings('spek koek'), ['spekkoek']);
  assert.deepStrictEqual(Real.spellings('pinda kaas'), ['pindakaas']);
  assert.deepStrictEqual(Real.spellings('eiersalade'), ['ei salade']);
  assert.deepStrictEqual(Real.spellings('rode wijn'), [], 'een bijvoeglijk woord hoort niet vast');
  assert.deepStrictEqual(Real.spellings('spekkoek'), []);
  assert.deepStrictEqual(Real.spellings(''), []);
});

test('aanbieding met meer dingen: één ervan is genoeg, "met kaas" niet', () => {
  assert.ok(Real.inOffer('spek', 'Gebakken tapas spek, coburger, gerookte slagersham of ambachtelijk gebraden gehakt naturel, met kaas of ui'));
  assert.ok(!Real.inOffer('kaas', 'Grillworst stuk naturel of met kaas'));
  assert.ok(Real.inOffer('koek', 'alle LU Koek'));
  assert.ok(!Real.inOffer('spek', ''));
});

test('wat de app vraagt: haverdrink bij havermelk, kipfilet erbij bij kip', () => {
  assert.strictEqual(K.queryText({ q: 'havermelk' }), 'haverdrink');
  assert.strictEqual(K.queryText({ q: 'Alpro amandelmelk 1 l' }), 'Alpro amandeldrink');
  assert.strictEqual(K.queryText({ q: 'gemberbier' }), 'ginger beer');
  assert.strictEqual(K.queryText({ q: 'kokosmelk' }), 'kokosmelk');
  const items = [{ b: 'Merk' }];
  for (const [q, want] of [['kip', 'kipfilet'], ['Zalm', 'zalmfilet'], ['ham', 'achterham'], ['peren', 'conference peren'], ['druiven', 'witte druiven'], ['roomboter', 'roomboter ongezouten']]) assert.deepStrictEqual(K.more(q, { items, all: true }), [{ q: want }], q);
  assert.ok(Search.synonyms('havermelk').includes('haverdrink'));
});

test('een bijvoeglijk woord mag erachter staan: Paprika rood is rode paprika', () => {
  for (const [q, n] of [['rode paprika', 'Paprika rood'], ['groene pesto', 'Pesto Groen'], ['kruimige aardappelen', 'Aardappelen kruimig los'], ['halfvolle melk', 'Melk halfvol'], ['tortellini', 'Tortellini kaas']]) assert.ok(Real.isIt(q, n), `${n} is ${q}`);
  for (const [q, n] of [['rode kool', 'Witte kool'], ['rode paprika', 'Paprika groen'], ['honing', 'Honing ringen']]) assert.ok(!Real.isIt(q, n), `${n} is geen ${q}`);
});

test('los of aan elkaar is hetzelfde: redbull is Red Bull', () => {
  const pairs = [['redbull', 'Red Bull', 'energy drink'], ['Redbull', 'Red Bull', 'energy drink suikervrij'], ['red bull', 'Red Bull', 'energy drink'], ['cocacola', 'Coca-Cola', 'zero sugar'], ['dubbel frisss', 'DubbelFrisss', 'appel perzik'], ['chocomel', 'Chocomel', 'chocolademelk vol'], ['drpepper', 'Dr. Pepper', 'regular'], ['dr pepper', 'Dr. Pepper', 'regular'],
    ['benjerrys', "Ben & Jerry's", 'ijs cookie dough'], ['tictac', 'Tic Tac', '100 mint'], ['hertogjan', 'Hertog Jan', 'natuurzuiver pils'], ['oralb', 'Oral-B', 'tandpasta'], ['kit kat', 'Kitkat', 'melkchocoladereep'], ['headandshoulders', 'Head & Shoulders', 'classic shampoo'],
    ['grandmama', 'Grand Mama', 'appeltaart'], ['grand mama', 'Grandmama', 'appeltaart']]; // de laatste twee staan in geen enkele lijst
  for (const [q, brand, own] of pairs) assert.ok(Real.isIt(q, `${brand} ${own}`, { brand, own }), `${brand} is ${q}`);
  assert.ok(Real.isIt('kip filet', 'Hoogvliet Kipfilet')); assert.ok(Real.isIt('7 up', '7UP Regular 6-pack'));
  for (const [q, n] of [['redbull', 'Bullit Energy drink'], ['redbull', 'Red Band winegums'], ['kit kat', 'Kattenvoer kitten met verse kip']]) assert.ok(!Real.isIt(q, n), `${n} is geen ${q}`);
});

test('wat er in het merk zit telt niet mee als het product zelf', () => {
  assert.ok(!Real.isIt('kaas', 'Catisfactions Kaas', { own: 'kaas' }), 'kattensnoep is geen kaas');
  assert.ok(!Real.isIt('zout', 'Boerderij Chips Chips zeezout', { own: 'chips zeezout' }), 'chips zijn geen zout');
  assert.ok(Real.isIt('chips', 'Boerderij Chips Chips zeezout', { own: 'chips zeezout' }));
  assert.ok(Real.isIt('kattensnoep', 'Catisfactions Kattensnoep', { own: 'kattensnoep' }));
});

test('"stroopwafels van Sondey": het woordje van hoeft niet in de naam te staan, de rest wel', () => {
  const o = { brand: 'SONDEY', own: 'roomboter stroopwafels' };
  assert.strictEqual(Real.isIt('stroopwafels van sondey', 'SONDEY Roomboter stroopwafels', o), true);
  assert.strictEqual(Real.isIt('stroopwafels van markus', 'SONDEY Roomboter stroopwafels', o), false);
  assert.strictEqual(Real.isIt('van gilse', 'Jozo Zout'), false);
  assert.deepStrictEqual(Real.spellings('spek van koek'), ['spekkoek']);
});

test('"Dr. Oetker Ristorante 4 kazen" is een pizza, geen kaas', () => {
  const n = 'Dr. Oetker Ristorante 4 kazen', o = { brand: 'Dr. Oetker' };
  for (const q of ['kaas', 'spinazie']) assert.strictEqual(Real.isIt(q, n, o), false, q);
  for (const q of ['dr oetker', 'dr. oetker ristorante', 'ristorante']) assert.strictEqual(Real.isIt(q, n, o), true, q);
  assert.strictEqual(require('../lib/aisles').byName(n), 'diepvries');
  assert.strictEqual(Real.isIt('kaas', 'MILBONA Plakken Goudse jonge kaas', { brand: 'MILBONA' }), true);
});

test('rum cola is geen cola, tenzij je erom vraagt', () => {
  assert.strictEqual(Real.isIt('cola', 'Rum cola'), false);
  assert.strictEqual(Real.isIt('tonic', "Gordon's Gin Tonic 250 ml", { brand: "Gordon's" }), false);
  assert.strictEqual(Real.isIt('rum cola', 'Rum cola'), true);
  assert.strictEqual(Real.isIt('bacardi cola', 'Bacardi Cola 250 ml', { brand: 'Bacardi' }), true);
  assert.strictEqual(Real.isIt('cola', 'FREEWAY Cola', { brand: 'FREEWAY' }), true);
});
