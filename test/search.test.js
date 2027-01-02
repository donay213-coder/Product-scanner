const test = require('node:test');
const assert = require('node:assert');
const M = require('../lib/match');
const S = require('../lib/search');

const NAMES = { ah: 'Albert Heijn', jumbo: 'Jumbo', dirk: 'Dirk' };
const chains = [
  { key: 'ah', items: [{ n: 'Calvé Pindakaas', p: 3.19, s: '650 g' }, { n: 'AH Pindakaas naturel', p: 2.19, s: '600 g' }, { n: 'AH Halfvolle melk', p: 1.15, s: '1 l' }, { n: 'Calvé Pindakaas', p: 1.99, s: '350 g' }] },
  { key: 'jumbo', items: [{ n: 'Calvé Pindakaas', p: 3.09, s: '650 g' }, { n: 'Jumbo Pindakaas met stukjes pinda', p: 2.29, s: '600 g' }, { n: 'Pindarotsjes melk', p: 1.89, s: '200 g' }] },
  { key: 'dirk', items: [{ n: 'Calvé pindakaas', p: 2.99, s: '650 gram' }, { n: 'Halfvolle melk', p: 0.99, s: '1 liter' }] },
].map((c) => ({ key: c.key, items: c.items.map(M.prepareItem) }));
const idx = S.buildIndex(chains, (k) => NAMES[k] || k);

test('zoeken: een deel van een woord is genoeg ("pinda" vindt pindakaas)', () => {
  const r = S.searchLocal(idx, 'pinda');
  assert.ok(r.length >= 3);
  assert.ok(r.every((g) => /pinda/i.test(g.name)));
});

test('zoeken: hetzelfde product bij meerdere ketens wordt één resultaat met laagste prijs', () => {
  const r = S.searchLocal(idx, 'calve pindakaas');
  const g = r.find((x) => x.size === '650 g' || x.size === '650 gram');
  assert.ok(g, 'groep 650 g');
  assert.strictEqual(g.shops, 3, 'AH, Jumbo en Dirk (650 g en 650 gram is hetzelfde)');
  assert.strictEqual(g.minPrice, 2.99);
  assert.strictEqual(g.cheapest, 'Dirk');
  assert.deepStrictEqual(g.offers.map((o) => o.shop), ['Dirk', 'Jumbo', 'Albert Heijn']);
  assert.ok(r.some((x) => x.size === '350 g' && x.shops === 1), 'andere inhoud is een apart resultaat');
  assert.strictEqual(r[0], g, 'meeste winkels en volledige naam eerst');
});

test('zoeken: alle woorden moeten voorkomen, hoofdletters en accenten maken niet uit', () => {
  const r = S.searchLocal(idx, 'MELK halfvolle');
  assert.deepStrictEqual(r.map((g) => g.name).sort(), ['AH Halfvolle melk', 'Halfvolle melk']);
  assert.strictEqual(S.searchLocal(idx, 'calvé').length, 2);
  assert.deepStrictEqual(S.searchLocal(idx, 'chocoladevla'), []);
});

test('zoeken: een woordbegin telt zwaarder dan een stukje middenin', () => {
  const r = S.searchLocal(idx, 'melk');
  assert.ok(r.findIndex((g) => g.name === 'Pindarotsjes melk') > -1);
  const first = r[0].name;
  assert.ok(/melk/i.test(first));
});

test('zoeken: inhoud in de zoekterm geeft voorrang aan die inhoud', () => {
  const r = S.searchLocal(idx, 'calve pindakaas 350 g');
  assert.strictEqual(r[0].size, '350 g');
});

test('zoeken: te kort, leeg of alleen stopwoorden geeft niets; maximum aantal', () => {
  assert.deepStrictEqual(S.searchLocal(idx, 'p'), []);
  assert.deepStrictEqual(S.searchLocal(idx, '   '), []);
  assert.deepStrictEqual(S.searchLocal(idx, 'de het'), []);
  assert.strictEqual(S.searchLocal(idx, 'a', { max: 2 }).length, 0);
  assert.strictEqual(S.searchLocal(idx, 'pinda', { max: 2 }).length, 2);
});

test('zoeken: q is de tekst om prijzen te vergelijken (naam en inhoud)', () => {
  const g = S.searchLocal(idx, 'naturel')[0];
  assert.strictEqual(g.q, 'AH Pindakaas naturel 600 g');
});

test('Open Food Facts: eerst de nieuwe zoekdienst, dan de oude, met dezelfde velden', () => {
  const u = S.offUrls('pinda kaas');
  assert.strictEqual(u.length, 2);
  assert.ok(u[0].url.startsWith('https://search.openfoodfacts.org/search?q=pinda%20kaas'));
  assert.ok(u[1].url.startsWith('https://world.openfoodfacts.org/cgi/search.pl?search_terms=pinda%20kaas'));
  assert.ok(u[1].url.includes('json=1'));
  for (const x of u) for (const f of ['code', 'product_name', 'nutriscore_grade', 'allergens_tags', 'countries_tags', 'labels_tags', 'ingredients_tags']) assert.ok(x.url.includes(f), x.src + ' ' + f);
});

test('Open Food Facts: leest beide antwoordvormen en ruime veldvormen', () => {
  const sal = { hits: [
    { code: '1', product_name: 'Pindakaas', brands: ['Calvé', 'Unilever'], quantity: '650 g', nutriscore_grade: 'c', countries_tags: ['en:belgium'] },
    { code: '2', product_name: { nl: 'Pindakaas naturel', main: 'Peanut butter' }, brands: 'AH', nutriscore_grade: 'b', countries_tags: ['en:netherlands'] },
    { code: '3', product_name: '', brands: 'X' },
    { code: '2', product_name: 'dubbel', countries_tags: ['en:netherlands'] },
  ] };
  const r = S.parseOff(sal);
  assert.deepStrictEqual(r.map((x) => x.code), ['2', '1'], 'NL eerst, zonder naam en dubbelen eruit');
  assert.strictEqual(r[0].name, 'Pindakaas naturel');
  assert.strictEqual(r[1].brand, 'Calvé');
  assert.strictEqual(r[0].nl, true);
  const old = { count: 1, products: [{ code: '9', product_name: 'Vla', brands: 'Melkunie', nutriscore_grade: 'd' }] };
  assert.deepStrictEqual(S.parseOff(old).map((x) => [x.code, x.name, x.grade]), [['9', 'Vla', 'd']]);
  assert.strictEqual(S.parseOff({ error: 'x' }), null, 'onleesbaar');
  assert.strictEqual(S.parseOff(null), null);
});

test('Open Food Facts: met voorkeuren eerst wat past, dan onbekend, dan wat niet past', () => {
  const items = [
    { code: 'a', name: 'A', diet: ['en:non-vegan'], alg: [], traces: [], ingDone: true },
    { code: 'b', name: 'B', diet: [], alg: [], traces: [], ingDone: false },
    { code: 'c', name: 'C', diet: ['en:vegan'], alg: [], traces: [], ingDone: true },
  ];
  assert.deepStrictEqual(S.rankForPrefs(items, { vegan: true, allergens: [] }).map((x) => [x.code, x.verdict]), [['c', 'ja'], ['b', 'onbekend'], ['a', 'nee']]);
  assert.deepStrictEqual(S.rankForPrefs(items, {}).map((x) => [x.code, x.verdict]), [['a', null], ['b', null], ['c', null]], 'zonder voorkeuren: volgorde blijft');
});

test('zoeken: "melk" zet Halfvolle melk vóór Karnemelk (woordbegin wint van stukje middenin)', () => {
  const ix = S.buildIndex([{ key: 'ah', items: [{ n: 'Karnemelk', p: 0.89, s: '1 l' }, { n: 'Halfvolle melk', p: 1.15, s: '1 l' }].map(M.prepareItem) }], () => 'AH');
  assert.deepStrictEqual(S.searchLocal(ix, 'melk').map((g) => g.name), ['Halfvolle melk', 'Karnemelk']);
});

test('nieuwe zoekdienst: allergens/traces/labels/countries/states/ingredients_analysis worden gelezen als de oude _tags-velden', () => {
  const r = S.parseOff({ hits: [{ code: '5', product_name: { main: 'Pindakaas', nl: 'Pindakaas' }, brands: ['calve'], nutriscore_grade: 'a',
    allergens: ['en:peanuts'], traces: ['en:milk'], labels: ['en:halal'], states: ['en:ingredients-completed'], ingredients_analysis: ['en:vegan'], countries: ['en:netherlands'], ingredients_tags: ['en:peanut'] }] });
  const p = r[0];
  assert.deepStrictEqual(p.alg, ['en:peanuts'], 'allergenen');
  assert.deepStrictEqual(p.traces, ['en:milk'], 'sporen');
  assert.strictEqual(p.ingDone, true, 'ingrediënten compleet');
  assert.ok(p.diet.includes('en:vegan'), 'vegan');
  assert.strictEqual(p.nl, true, 'Nederland');
  assert.strictEqual(p.halalLab, true, 'halal-keurmerk');
  const f = new URL(S.offUrls('pindakaas')[0].url).searchParams.get('fields').split(',');
  for (const x of ['allergens', 'traces', 'labels', 'countries', 'states', 'ingredients_analysis']) assert.ok(f.includes(x), 'zoekdienst vraagt ' + x);
});

test('pickImage: foto van precies hetzelfde product (merk, variant en grootte), anders niets', () => {
  const h = (name, brand, qty, img) => ({ name, brand, qty, img });
  const hits = [
    h('Coca-Cola Original Taste', 'Coca-Cola', '33 cl', 'a33'), h('Coca-Cola Original Taste', 'Coca-Cola', '1,5 l', 'a15'),
    h('Coca-Cola Zero Sugar', 'Coca-Cola', '330 ml', 'z33'), h('Coca-Cola Zero', 'Coca-Cola', '1,5 l', ''),
    h('Hazelnootpasta', 'Jumbo', '350 g', 'jh'), h('Coca-Cola Original Taste', 'Coca-Cola', '6 x 33 cl', 'a6'),
  ];
  assert.strictEqual(S.pickImage(hits, { name: 'Coca-Cola Original Taste 1,5 l' }), 'a15');
  assert.strictEqual(S.pickImage(hits, { name: 'Coca-Cola Original taste', size: 'Per 330 ml' }), 'a33', 'grootte los meegegeven');
  assert.strictEqual(S.pickImage(hits, { name: 'Coca-Cola Original Taste 6 x 330 ml' }), 'a6', 'multipack');
  assert.strictEqual(S.pickImage(hits, { name: 'Coca-Cola Zero 330 ml' }), 'z33', 'variant zero bij zero');
  assert.strictEqual(S.pickImage(hits, { name: 'Coca-Cola 330 ml' }), 'a33', 'zonder variantwoord geen zero-foto');
  assert.strictEqual(S.pickImage(hits, { name: 'Coca-Cola Zero 1,5 l' }), '', 'hit zonder foto telt niet');
  assert.strictEqual(S.pickImage(hits, { name: 'Coca-Cola Original Taste 25 cl' }), '', 'andere grootte: geen foto');
  assert.strictEqual(S.pickImage(hits, { name: 'AH Hazelnootpasta 350 g' }), '', 'ander merk: geen foto');
  assert.strictEqual(S.pickImage(hits, { name: 'Jumbo Hazelnootpasta 350 g' }), 'jh');
  assert.strictEqual(S.pickImage(hits, { name: 'Coca-Cola Original Taste' }), 'a33', 'grootte onbekend: best passende');
  assert.strictEqual(S.pickImage(null, { name: 'x' }), '');
  assert.strictEqual(S.pickImage(hits, {}), '');
});

test('pickHit: passend product ook zonder foto (de zoekdienst geeft geen foto, wel de barcode)', () => {
  const hits = [
    { code: '8718452570980', name: 'Biologisch volle koffiemelk', brand: 'JUMBO', qty: '188 ml', img: '' },
    { code: '8718452720347', name: 'Volle koffiemelk', brand: 'JUMBO', qty: '500 g, 471 ml', img: '' },
    { code: '', name: 'Biologisch volle koffiemelk', brand: 'Jumbo', qty: '188 ml', img: '' },
  ];
  assert.strictEqual(S.pickHit(hits, { name: 'Jumbo Biologisch Volle Koffiemelk 188 ml' }).code, '8718452570980');
  assert.strictEqual(S.pickHit(hits, { name: 'Jumbo Volle Koffiemelk 188 ml' }), null, 'zonder "biologisch": niet de bio-variant');
  assert.strictEqual(S.pickHit(hits.slice(2), { name: 'Jumbo Biologisch Volle Koffiemelk 188 ml' }), null, 'zonder barcode en zonder foto: niets');
  assert.strictEqual(S.pickImage(hits, { name: 'Jumbo Biologisch Volle Koffiemelk 188 ml' }), '', 'pickImage blijft alleen foto-adressen geven');
});

// Slimmer zoeken: enkelvoud/meervoud, synoniemen en tikfouten (met melding).
const SM = [
  { key: 'ah', items: [['Cherry tomaten', 1.99, '250 g'], ['Chiquita Bananen', 2.49, '1 kg'], ['Conference peren', 2.29, '1 kg'], ['Perzik op sap', 1.59, '410 g'],
    ['Page Toiletpapier', 4.99, '8 rollen'], ['Rexona Deodorant spray', 3.99, '150 ml'], ['AH Patat', 2.19, '1 kg'], ['Lay\'s Chips paprika', 1.99, '200 g']] },
  { key: 'jumbo', items: [['Calvé Pindakaas', 3.09, '650 g'], ['Jumbo Pindakaas naturel', 1.99, '600 g'], ['Calvé Pindakaas met stukjes', 3.19, '650 g'],
    ['Jumbo Pindakaas extra crunchy', 2.09, '600 g'], ['Pindakaas 100% pinda', 2.49, '350 g'], ['Edet wc-papier', 5.49, '9 rollen'], ['Verse friet', 2.49, '1 kg']] },
].map((c) => ({ key: c.key, items: c.items.map(([n, p, s]) => M.prepareItem({ n, p, s, l: c.key + n })) }));
const sidx = S.buildIndex(SM, (k) => k);
const names = (q) => S.searchLocal(sidx, q, { max: 20 }).map((g) => g.name);

test('zoeken: enkelvoud en meervoud (tomaat/tomaten, banaan/bananen, peer/peren), zonder "perzik" bij "peer"', () => {
  assert.deepStrictEqual(names('tomaat'), ['Cherry tomaten']);
  assert.deepStrictEqual(names('banaan'), ['Chiquita Bananen']);
  assert.deepStrictEqual(names('peer'), ['Conference peren']);
  assert.deepStrictEqual(names('peren'), ['Conference peren']);
});

test('zoeken: synoniemen (wc papier = toiletpapier, deo = deodorant, friet = patat)', () => {
  assert.deepStrictEqual(names('wc papier').sort(), ['Edet wc-papier', 'Page Toiletpapier']);
  assert.deepStrictEqual(names('toiletpapier').sort(), ['Edet wc-papier', 'Page Toiletpapier']);
  assert.deepStrictEqual(names('deo'), ['Rexona Deodorant spray']);
  assert.deepStrictEqual(names('friet').sort(), ['AH Patat', 'Verse friet']);
});

test('correct: tikfout naar een veelgebruikt woord uit de supermarktdata, met melding; onbekende woorden blijven', () => {
  assert.deepStrictEqual(S.correct(sidx, 'pindakas'), { text: 'pindakaas', fixes: [{ from: 'pindakas', to: 'pindakaas' }] });
  assert.deepStrictEqual(S.correct(sidx, 'calve pindakas 600 g'), { text: 'calve pindakaas 600 g', fixes: [{ from: 'pindakas', to: 'pindakaas' }] });
  assert.deepStrictEqual(S.correct(sidx, 'pindakaas'), { text: 'pindakaas', fixes: [] });
  assert.deepStrictEqual(S.correct(sidx, 'airfryer'), { text: 'airfryer', fixes: [] }, 'geen supermarktwoord in de buurt');
  assert.deepStrictEqual(S.correct(sidx, 'tomaat'), { text: 'tomaat', fixes: [] }, 'meervoud is geen tikfout');
  assert.deepStrictEqual(S.correct(sidx, 'wc papier'), { text: 'wc papier', fixes: [] }, 'synoniem is geen tikfout');
  assert.deepStrictEqual(S.correct(null, 'x'), { text: 'x', fixes: [] });
});

test('parseOff: merken van de nieuwe zoekdienst ("xx:g-woon") leesbaar, en alle merken bewaard', () => {
  const [a, b] = S.parseOff({ hits: [
    { code: '1', product_name: 'Hagelslag puur', brands: ['xx:kiekeboe'], quantity: '600 g' },
    { code: '2', product_name: 'Nutella', brands: ['xx:ferrero', 'xx:nutella'], quantity: '400 g' },
  ] });
  assert.strictEqual(a.brand, 'Kiekeboe');
  assert.strictEqual(b.brand, 'Ferrero');
  assert.deepStrictEqual(b.brands, ['Ferrero', 'Nutella']);
  assert.deepStrictEqual(S.parseOff({ products: [{ code: '3', product_name: 'X', brands: "G'woon, Superunie" }] })[0].brands, ["G'woon", 'Superunie']);
});

const P = (code, brand, name, qty, nl = true) => ({ code, brand, brands: brand ? brand.split(', ') : [], name, qty, nl });
const PINDA = [
  P('1', "G'woon", 'Pindakaas', '15 gram'), P('2', 'Calvé', 'Pindakaas', '350 g'), P('3', 'Calvé', 'Pindakaas', '650 g'),
  P('4', 'Calvé', 'Pindakaas 100% Stukjes pinda', '350 g'), P('5', 'Albert Heijn', 'Pindakaas naturel', '600 g'),
  P('6', 'AH', 'Pindakaas', '350 g'), P('7', 'Jumbo', 'Pindakaas met stukjes', '600 g'), P('8', 'Ferrero, Nutella', 'Nutella', '400 g'),
];
test('foodCandidates: met merk in de zoekvraag alleen dat merk; precies één passend product wordt gekozen', () => {
  const c = S.foodCandidates(PINDA, 'Calvé pindakaas');
  assert.strictEqual(c.pick.code, '2', 'Calvé Pindakaas, niet de variant met stukjes en niet een ander merk');
  assert.strictEqual(S.foodCandidates(PINDA, 'calve pindakaas 650 g').pick.code, '3', 'met grootte: die grootte');
  assert.strictEqual(S.foodCandidates(PINDA, 'Calvé pindakaas stukjes').pick.code, '4');
  assert.strictEqual(S.foodCandidates(PINDA, 'Nutella').pick.code, '8', 'merk mag ook het tweede merk zijn');
});
test('foodCandidates: huismerk AH is ook Albert Heijn; meer dan één soort van het merk is kiezen', () => {
  const c = S.foodCandidates(PINDA, 'AH pindakaas');
  assert.strictEqual(c.pick && c.pick.code, '6', 'AH Pindakaas zonder extra woorden');
  const n = S.foodCandidates(PINDA, 'AH pindakaas naturel');
  assert.strictEqual(n.pick && n.pick.code, '5', 'Albert Heijn telt als AH');
  const j = S.foodCandidates(PINDA, 'Jumbo pindakaas');
  assert.strictEqual(j.pick, null, 'alleen "met stukjes" van Jumbo: niet zelf kiezen');
  assert.deepStrictEqual(j.choices.map((x) => x.code), ['7']);
});
test('foodCandidates: zonder merk nooit gokken, maar laten kiezen (één per soort, Nederlandse eerst)', () => {
  const c = S.foodCandidates([...PINDA, P('9', 'Skippy', 'Peanut butter pindakaas', '340 g', false)], 'pindakaas');
  assert.strictEqual(c.pick, null);
  assert.deepStrictEqual(c.choices.map((x) => x.code), ['1', '2', '4', '5', '6', '7'], 'Calvé 650 g is dezelfde soort als 350 g; buitenlandse weg als er Nederlandse zijn');
  assert.ok(c.choices.length <= 8);
  assert.deepStrictEqual(S.foodCandidates(PINDA, 'appelstroop'), { pick: null, choices: [] }, 'niets passends');
  assert.deepStrictEqual(S.foodCandidates(null, 'x'), { pick: null, choices: [] });
});
test('foodCandidates: alleen zelf kiezen als het hele merk genoemd is (echte gegevens: "Jumbo pindakaas" als merk, AH Terra)', () => {
  const rare = [P('10', 'Jumbo pindakaas', 'Pindakaas', ''), ...PINDA];
  const g = S.foodCandidates(rare, 'pindakaas');
  assert.strictEqual(g.pick, null, '"pindakaas" is hier geen merk');
  assert.ok(g.choices.length > 1 && g.choices.some((x) => x.code === '2'), 'gewoon het keuzelijstje met alle merken');
  const terra = [P('11', 'Albert Heijn Terra', '100% Pindakaas', '600 g'), P('5', 'Albert Heijn', 'Pindakaas naturel', '600 g'), P('2', 'Calvé', 'Pindakaas', '350 g')];
  const t = S.foodCandidates(terra, 'ah pindakaas');
  assert.strictEqual(t.pick, null, 'AH Terra is een andere lijn: niet zelf kiezen');
  assert.deepStrictEqual(t.choices.map((x) => x.code), ['11', '5'], 'wel alleen AH-producten om uit te kiezen');
  assert.strictEqual(S.foodCandidates(terra, 'ah terra pindakaas').pick.code, '11', 'wie Terra noemt, krijgt Terra');
  assert.strictEqual(S.foodCandidates([P('8', 'Ferrero, Nutella', 'Nutella', '400 g')], 'nutella').pick.code, '8', 'fabrikant ernaast mag');
});

test('parseOff: bekende Nederlandse merken goed geschreven', () => {
  const r = S.parseOff({ hits: [{ code: '1', product_name: 'Pindakaas', brands: ['xx:g-woon'] }, { code: '2', product_name: 'Speculaas', brands: ['xx:1-de-beste'] }, { code: '3', product_name: 'Melk', brands: ['xx:ah'] }] });
  assert.deepStrictEqual(r.map((x) => x.brand), ["G'woon", '1 de Beste', 'AH']);
});

test('pickHit (foto\'s bij zoeken op naam): zelfde strenge regel als "Wat zit erin?", liever geen foto dan een verkeerde', () => {
  const hits = [P('1', "G'woon", 'Pindakaas', '350 g'), P('2', 'Calvé', 'Pindakaas', '350 g'), P('5', 'Albert Heijn', 'AH Pindakaas naturel', '600 g'), P('7', 'Jumbo', 'Hagelslag melk', '400 g')];
  assert.strictEqual(S.pickHit(hits, { name: 'Pindakaas 350 g' }), null, 'zonder merk: geen foto van een willekeurig merk');
  assert.strictEqual(S.pickHit(hits, { name: 'Hagelslag melk', size: '400 g' }), null, 'merkloze winkelnaam (Lidl): niet de Jumbo-foto');
  assert.strictEqual(S.pickHit(hits, { name: 'Calvé pindakaas', size: '350 g' }).code, '2');
  assert.strictEqual(S.pickHit(hits, { name: 'AH Pindakaas naturel 600 g' }).code, '5', 'huismerk AH = Albert Heijn');
  assert.strictEqual(S.pickImage([{ name: 'Pindakaas', brand: 'Calvé', qty: '350 g', img: 'c' }], { name: 'Calvé pindakaas 350 g' }), 'c', 'foto zonder barcode telt bij pickImage');
});

test('pickHit met echte gevallen uit de wekelijkse controle: verpakkingswoorden, "Bio+" als merk, dubbele invoer', () => {
  assert.strictEqual(S.pickHit([P('1', 'CAMPINA', 'Halfvolle melk PET', '1L')], { name: 'Campina Halfvolle melk 1 l' }).code, '1', '"PET" is de fles, geen ander product');
  assert.strictEqual(S.pickHit([P('2', 'Calvé', 'Pindakaas', '650 g')], { name: 'Calvé Pindakaas pot 650 g' }).code, '2', '"pot" in de winkelnaam hoeft niet in de productnaam');
  assert.strictEqual(S.pickHit([P('3', 'Calvé', 'Pindakaas pot 2-pack', '2 stuks')], { name: 'Calvé Pindakaas pot 650 g' }), null, 'tweepak is iets anders');
  const cola = [P('4', 'Coca-Cola', 'Coca-Cola Zero Sugar', '1,5 l'), P('5', 'Coca Cola', 'Coca cola Zero', '1,5l'), P('6', 'The Coca Cola Company', 'Coca Cola Zero', '1.5L')];
  assert.ok(['4', '5'].includes((S.pickHit(cola, { name: 'Coca-Cola Zero 1,5 liter' }) || {}).code), 'dezelfde cola meerdere keren in de database: gewoon kiezen');
  const eggs = [P('7', 'Jumbo', 'Jumbo Biologisch Eieren S/M/L', '6 Stuks'), P('8', 'Bio', 'Bio+ Biologische eieren s/m/l', '10 stuks')];
  assert.strictEqual(S.pickHit(eggs, { name: 'Bio+ Biologische eieren s/m/l 10 stuks' }).code, '8', '"Bio+" is het merk');
  assert.strictEqual(S.pickHit(eggs, { name: 'Biologische eieren 10 stuks' }), null, 'zonder merk: geen foto');
  assert.strictEqual(S.foodCandidates([P('9', 'Nutella', 'Nutella', '1000g'), P('10', 'Ferrero, Nutella', 'Nutella', '400 g')], 'nutella').pick.code, '9', 'zelfde product, alleen de fabrikant erbij: kiezen');
});

test('zoeken: het product zelf vóór een smaak (appels vóór rode kool met appel en babyhapjes met appel)', () => {
  const it = (n, p, s) => M.prepareItem({ n, p, s });
  const ix = S.buildIndex([
    { key: 'ah', items: [it('Rode kool met appel', 0.54, '340 g'), it('Olvarit Appel Banaan Peer', 1.29, '200 g'), it('Elstar appels', 2.99, '1,5 kg'), it('Appelmoes', 0.99, '355 g')] },
    { key: 'jumbo', items: [it('Rode kool met appel', 0.59, '340 g'), it('Olvarit Appel Banaan Peer', 1.35, '200 g')] },
    { key: 'dirk', items: [it('Olvarit Appel Banaan Peer', 1.31, '200 g'), it('Rode kool met appel', 0.55, '340 g')] },
  ], (k) => NAMES[k] || k);
  const r = S.searchLocal(ix, 'appel').map((g) => g.name);
  assert.strictEqual(r[0], 'Elstar appels', r.join(' | '));
  assert.ok(r.includes('Rode kool met appel') && r.includes('Olvarit Appel Banaan Peer') && r.includes('Appelmoes'));
});

test('groupKinds: vanzelf per soort; de groep met het product zelf eerst; per groep de populairste, goedkoopste bovenaan', () => {
  const it = (n, p, s) => M.prepareItem({ n, p, s });
  const ix = S.buildIndex([
    { key: 'ah', items: [it('Calvé Pindakaas', 3.19, '650 g'), it('AH Pindakaas', 2.19, '600 g'), it('Calvé Pindasaus mild', 2.49, '350 g'), it("G'woon Pindas gezouten", 0.85, '250 g')] },
    { key: 'jumbo', items: [it('Calvé Pindakaas', 3.09, '650 g'), it("Duyvis Pinda's", 2.34, '225 g'), it("G'woon Pindas gezouten", 0.89, '250 g')] },
    { key: 'dirk', items: [it('Calvé Pindakaas', 2.99, '650 g'), it("Duyvis Pinda's", 2.39, '225 g'), it('Pinda rotsjes', 1.49, '200 g')] },
  ], (k) => NAMES[k] || k);
  const A = require('../lib/aisles');
  const g = S.groupKinds(S.searchLocal(ix, 'pinda', { max: 50 }), A.byName, { groups: 3, per: 2 });
  assert.deepStrictEqual(g.map((x) => x.key), ['snoep', 'ontbijt', 'conserven'], JSON.stringify(g.map((x) => [x.key, x.items.map((i) => i.name)])));
  assert.strictEqual(g[0].total, 3);
  assert.deepStrictEqual(g[0].items.map((i) => i.name), ["G'woon Pindas gezouten", "Duyvis Pinda's"], 'twee per groep: populairste gekozen, goedkoopste eerst');
  assert.deepStrictEqual(g[1].items.map((i) => i.name), ['AH Pindakaas', 'Calvé Pindakaas']);
  assert.deepStrictEqual(S.groupKinds([], A.byName), []);
  const one = S.groupKinds(S.searchLocal(ix, 'pindakaas'), A.byName);
  assert.strictEqual(one.length, 1, 'alleen pindakaas: één groep');
  assert.strictEqual(S.groupKinds(S.searchLocal(ix, 'pinda'), () => null)[0].key, 'overig', 'onbekende soort: overig');
});

test('groupKinds: de inhoud telt mee bij het indelen (appel-perensap van 750 ml is drinken, geen fruit)', () => {
  const A = require('../lib/aisles');
  const g = S.groupKinds([{ name: 'Smaakt Appel perensap', size: '750 ml', score: 5, shops: 2, minPrice: 2.99 }], A.byName);
  assert.strictEqual(g[0].key, 'dranken');
});

test('groupKinds: onbekende soort (overig) altijd onderaan', () => {
  const r = [{ name: 'Iets onbekends pinda', score: 5, shops: 3, minPrice: 1 }, { name: 'Calvé Pindakaas', score: 3, shops: 3, minPrice: 4 }];
  assert.deepStrictEqual(S.groupKinds(r, require('../lib/aisles').byName).map((g) => g.key), ['ontbijt', 'overig']);
});

test('groupKinds: de soort met de meeste producten waar het woord echt het product is, eerst (appels vóór appeldrank, ook als er meer drank is)', () => {
  const r = (name, score) => ({ name, score, shops: 2, minPrice: 1 });
  const res = [r('Elstar appels', 5), r('Kanzi appels', 5), r('Wicky Appel 1,5 l', 5), r('Appelsap 1 l', 3), r('Appeldrank 1 l', 3), r('Appelsientje Appelsap 1 l', 3)];
  assert.deepStrictEqual(S.groupKinds(res, require('../lib/aisles').byName).map((g) => g.key), ['groente', 'dranken']);
});

test('zoeken: 6 flesjes en één grote fles met dezelfde inhoud staan niet in één regel', () => {
  const I = (n, p, s, l) => M.prepareItem({ n, p, s, l: l || n });
  const chains = [
    { key: 'jumbo', items: [I('Coca-Cola Zero Sugar 6 x 250 ml', 6.49, '6 x 250 ml')] },
    { key: 'dekamarkt', items: [I('Coca-Cola Zero 6x25 cl', 5.99, '1,5 liter'), I('Coca-Cola Zero', 2.49, '1,5 liter')] },
    { key: 'dirk', items: [I('Coca-Cola Zero', 2.59, '1,5 liter')] },
    { key: 'plus', items: [I('Coca-Cola Zero', 6.95, 'Per 1500 ml', 'coca-cola-zero-set-1500-ml-1')] },
  ];
  const res = S.searchLocal(S.buildIndex(chains, (k) => k), 'coca cola zero').map((g) => g.offers.map((o) => `${o.shop} ${o.price}`).join(', ')).sort();
  assert.deepStrictEqual(res, ['dekamarkt 2.49, dirk 2.59', 'dekamarkt 5.99, jumbo 6.49, plus 6.95']);
  const six = [{ key: 'ah', items: [I('7up Regular 6-pack', 4.5, '6 x 0,33 l')] }, { key: 'hoogvliet', items: [I('7up Regular', 4.2, '1,98 liter')] }];
  assert.strictEqual(S.searchLocal(S.buildIndex(six, (k) => k), '7up regular').length, 1, '1,98 liter is gewoon het 6-pack');
});

// Producten zoals KoopWizer ze geeft: merk apart en de afdeling van de winkels erbij.
const KW = require('../lib/koopwizer');
const shopItem = (name, brand, price, size, aisle) => { const it = KW.item({ name, brand, price, size }); if (aisle) it.aisle = aisle; return it; };

test('zoeken op een soort: elk merk telt even zwaar, en het goedkoopste per liter komt altijd in beeld', () => {
  const ch = [
    { key: 'dirk', items: [shopItem('Halfvolle melk', '1 de Beste', 1.05, '1 l', 'zuivel'), shopItem('Halfvolle melk', 'Melkunie', 1.39, '1 l', 'zuivel'), shopItem('Halfvolle melk', 'Campina', 1.49, '1 l', 'zuivel'), shopItem('Halfvolle melk', 'Arla', 1.69, '1 l', 'zuivel')] },
    { key: 'ah', items: [shopItem('Halfvolle melk', 'Campina', 1.55, '1 l', 'zuivel'), shopItem('Halfvolle melk', 'Arla', 1.79, '1 l', 'zuivel'), shopItem('Halfvolle melk', 'Melkunie', 1.45, '1 l', 'zuivel'), shopItem('Halfvolle melk', 'AH', 0.79, '500 ml', 'zuivel')] },
  ];
  const r = S.searchLocal(S.buildIndex(ch), 'halfvolle melk', { max: 50 });
  assert.strictEqual(new Set(r.map((x) => x.score)).size, 1, 'een langere merknaam maakt niet uit');
  assert.deepStrictEqual(S.pickTop(r, 3).map((x) => x.name).sort(), ['1 de Beste Halfvolle melk', 'Campina Halfvolle melk', 'Melkunie Halfvolle melk'], 'twee die bij meer winkels te koop zijn, en het goedkoopste per liter');
  assert.deepStrictEqual(S.pickTop(r.slice(0, 2), 3).length, 2);
});

test('zoeken op verse groente en fruit: trostomaten zijn tomaten, aardappels geen appels, en vers staat vóór chips', () => {
  const A = require('../lib/aisles');
  const ch = [{ key: 'dirk', items: [
    shopItem('Trostomaten', '', 1.9, '', 'groente'), shopItem('Tomaten Ketchup', 'Heinz', 1.99, '400 ml', 'conserven'), shopItem('Handsinaasappels', '', 1.98, '1 kg', 'groente'), shopItem('Sinaasappel', 'Taksi', 1.99, '1,5 l', 'dranken'),
    shopItem('Elstar appels', '', 1.99, '', 'groente'), shopItem('Zoete aardappels', '', 1.49, '', 'groente'), shopItem('Paprika', 'Pringles', 1.32, '', 'snoep'), shopItem('Paprika rood', '', 0.89, '', 'groente'), shopItem('Winterpeen', '', 0.98, '1 kg', 'groente'), shopItem('Wortelen extra fijn', 'Hak', 1.49, '370 g', 'conserven'),
    shopItem('Scharreleieren M/L', 'AH', 2.59, '', 'zuivel'), shopItem('Ei salade', 'Johma', 2.19, '', 'kaas'), shopItem('Chocolademelk', 'Chocomel', 2.1, '1 l', 'zuivel'), shopItem('Halfvolle melk', 'Campina', 1.49, '1 l', 'zuivel')] }];
  const ix = S.buildIndex(ch), kinds = (q) => S.groupKinds(S.searchLocal(ix, q, { max: 50 }).filter((r) => r.score >= 3), A.byName, { q }).map((g) => [g.key, g.items.map((i) => i.name).join()]);
  assert.deepStrictEqual(kinds('tomaten'), [['groente', 'Trostomaten'], ['conserven', 'Heinz Tomaten Ketchup']]);
  assert.deepStrictEqual(kinds('sinaasappels'), [['groente', 'Handsinaasappels'], ['dranken', 'Taksi Sinaasappel']]);
  assert.deepStrictEqual(kinds('appels'), [['groente', 'Elstar appels']]);
  assert.deepStrictEqual(kinds('paprika'), [['groente', 'Paprika rood'], ['snoep', 'Pringles Paprika']]);
  for (const q of ['ei', 'eieren']) assert.strictEqual(kinds(q)[0].join(), 'zuivel,AH Scharreleieren M/L', q);
  assert.deepStrictEqual(kinds('melk'), [['zuivel', 'Campina Halfvolle melk']], 'chocolademelk is geen melk');
  assert.deepStrictEqual(kinds('wortels'), [['groente', 'Winterpeen'], ['conserven', 'Hak Wortelen extra fijn']]);
});

test('kindOf: past een aanbieding bij wat iemand intikte? Het gewoonste product eerst, iets wat ervan gemaakt is niet', () => {
  const A = require('../lib/aisles'), k = (q, n, b) => S.kindOf(q, n, A.byName, b);
  for (const [q, n] of [['melk', 'Arla Bio halfvolle melk'], ['bananen', 'Chiquita Groene bananen'], ['eieren', 'Scharreleieren wit s/m 20 st.'], ['koffie', 'Douwe Egberts Mildcafé filterkoffie'],
    ['wc papier', 'Page Compleet schoon toiletpapier'], ['kaas', 'Old Amsterdam Kaas 35+ plakken'], ['Coca-Cola Zero', 'Coca-Cola Zero sugar 8-pack'], ["Lay's Paprika", "Lay's Chips paprika"], ['bloem', 'Luna E Terra Tarwebloem'], ['gehakt', 'Rundergehakt']])
    assert.notStrictEqual(k(q, n), null, `${q} ← ${n}`);
  for (const [q, n] of [['melk', 'Melkan halfvolle koffiemelk'], ['melk', 'Harvest Moon Plantaardige variatie op melk'], ['melk', 'Den Eelder Geiten melk'], ['bananen', 'Oriental Spekkoek Banaan'], ['bananen', 'XXL Nutrition Whey isolate banaan'], ['eieren', 'Plus Gevulde eieren'],
    ['eieren', 'Optimel Magere kwark aardbei'], ['koffie', 'Starbucks ijskoffie gekoeld'], ['wortels', 'AH 80% Groentesap paprika wortel'], ['zalm', 'Catisfactions Zalm'], ['Coca-Cola Zero', 'Coca-Cola Regular'], ['suiker', 'Taksi Tropisch fruit geen suiker toegevoegd'],
    ['appels', 'Jumbo Aardappelen Kruimig 1 kg'], ['rode ui', 'AH Excellent Chutney rode ui&balsamico'], ['', 'Melk'], ['melk', '']])
    assert.strictEqual(k(q, n), null, `${q} ≠ ${n}`);
  assert.ok(k('cola', 'First Choice cola', 'First Choice') < k('cola', 'Coca-Cola Lemon'), 'hoe gewoner, hoe beter');
});

test('los of aan elkaar: redbull vindt Red Bull en kip filet vindt Kipfilet', () => {
  const it = (n, p) => M.prepareItem({ n, p, s: '' });
  const ix = S.buildIndex([{ key: 'dirk', items: [it('Red Bull Energy drink', 1.69), it('Grand Mama Appeltaart', 2), it('Kipfilet naturel', 3), it('Kip filetreepjes', 4), it('Pindakaas', 1)] }], () => 'Dirk');
  const names = (q) => S.searchLocal(ix, q, { max: 9 }).map((x) => x.name);
  assert.deepEqual(names('redbull'), ['Red Bull Energy drink']);
  assert.deepEqual(names('grandmama'), ['Grand Mama Appeltaart']);
  assert.ok(names('kip filet').includes('Kipfilet naturel'));
  assert.deepEqual(names('pinda kaas'), ['Pindakaas']);
  assert.equal(S.respace(ix, 'redbull'), 'red bull');
  assert.equal(S.respace(ix, 'Pindakaas'), 'pindakaas');
  assert.equal(S.respace(ix, 'kipfilet'), 'kipfilet');
});

test('withOwn: van Lidl en Aldi altijd het best passende in beeld, want hun huismerken liggen nergens anders', () => {
  const r = (name, shop, score, minPrice) => ({ name, score, minPrice, offers: [{ shop, price: minPrice }] });
  const list = [r('A', 'Dirk', 9, 1), r('B', 'Jumbo', 9, 2), r('SONDEY Digestives', 'Lidl', 4, 0.75), r('SONDEY Roomboter stroopwafels', 'Lidl', 7, 2.29), r('HEERLIJCK Stroopwafels', 'Aldi', 9, 2.29)];
  assert.deepStrictEqual(S.withOwn(list.slice(0, 2), list).map((x) => x.name), ['A', 'B', 'SONDEY Roomboter stroopwafels', 'HEERLIJCK Stroopwafels']);
  assert.deepStrictEqual(S.withOwn([list[0], list[4]], list).map((x) => x.name), ['A', 'HEERLIJCK Stroopwafels', 'SONDEY Roomboter stroopwafels'], 'staat Aldi er al, dan niet nog een');
  assert.deepStrictEqual(S.withOwn(list.slice(0, 2), list.slice(0, 2)).length, 2);
});
