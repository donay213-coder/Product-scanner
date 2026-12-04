const test = require('node:test');
const assert = require('node:assert');
const F = require('../lib/food');

const HAGEL = {
  product_name: 'Hagelslag puur', brands: 'De Ruijter', quantity: '400 g', lang: 'nl',
  generic_name_nl: 'pure chocoladehagel', origins: 'Nederland',
  labels_tags: ['en:vegetarian', 'en:fairtrade-international', 'en:green-dot', 'en:nutriscore'],
  ingredients_text_nl: 'suiker, cacaomassa, cacaoboter, emulgator (_soja_lecithine), vanille-aroma',
  nutriments: { 'energy-kj_100g': 2160, 'energy-kcal_100g': 516, fat_100g: 26, 'saturated-fat_100g': 16, carbohydrates_100g: 62, sugars_100g: 58, proteins_100g: 5.4, salt_100g: 0.02 },
  additives_tags: ['en:e322', 'en:e322i', 'en:e322'],
  ingredients_analysis_tags: ['en:palm-oil-free', 'en:vegetarian'],
};

test('detailUrl: alleen de velden voor "Wat zit erin?", per database', () => {
  const u = F.detailUrl('world.openfoodfacts.org', '8710400000000');
  assert.ok(u.startsWith('https://world.openfoodfacts.org/api/v2/product/8710400000000.json?fields='));
  for (const f of ['ingredients_text_nl', 'ingredients_text', 'nutriments', 'serving_size', 'additives_tags', 'ingredients_analysis_tags']) assert.ok(u.includes(f), f);
  assert.ok(F.detailUrl('world.openbeautyfacts.org', '1').startsWith('https://world.openbeautyfacts.org/'));
  assert.strictEqual(F.detailUrl('evil.example', '1'), '', 'alleen de Open Food Facts-familie');
  assert.strictEqual(F.detailUrl('world.openfoodfacts.org', '12a'), '', 'alleen cijfers als barcode');
});

test('descInfo + describe: korte feitelijke beschrijving zonder ruis', () => {
  const i = F.descInfo(HAGEL);
  assert.deepStrictEqual(i, { gen: 'pure chocoladehagel', origins: 'Nederland', labels: ['en:vegetarian', 'en:fairtrade-international'] }, 'groene punt en Nutri-Score-label zijn geen kenmerk van het product');
  assert.strictEqual(F.describe(i, { cats: ['Broodbeleg', 'Chocoladehagel'], labels: ['Vegetarisch', 'Fairtrade'] }),
    'Pure chocoladehagel. Broodbeleg. Vegetarisch, Fairtrade. Herkomst: Nederland.', 'soort die al in de omschrijving staat niet herhalen');
  assert.strictEqual(F.describe({ gen: '', origins: '', labels: [] }, { cats: ['Frisdranken'], labels: [] }), 'Frisdranken.');
  assert.strictEqual(F.describe({ gen: '', origins: '', labels: [] }, {}), '', 'niets bekend: geen beschrijving');
  assert.strictEqual(F.describe(null, {}), '');
});

test('descInfo: omschrijving in een andere taal alleen als er geen Nederlandse is en het product Nederlands is', () => {
  assert.strictEqual(F.descInfo({ lang: 'fr', generic_name: 'pâte à tartiner' }).gen, '');
  assert.strictEqual(F.descInfo({ lang: 'nl', generic_name: 'pindakaas' }).gen, 'pindakaas');
  assert.strictEqual(F.descInfo({ lang: 'fr', origins: 'France' }).origins, '', 'herkomst alleen in het Nederlands');
  assert.strictEqual(F.descInfo({ lang: 'nl', labels_tags: ['en:a', 'en:b', 'en:c', 'en:d', 'en:e', 'en:f'] }).labels.length, 4, 'hooguit 4 keurmerken');
});

test('ingredients: Nederlandse tekst eerst, allergenen (tussen _ _) apart gemarkeerd', () => {
  const r = F.ingredients(HAGEL);
  assert.strictEqual(r.lang, 'nl');
  assert.deepStrictEqual(r.segs, [
    { t: 'suiker, cacaomassa, cacaoboter, emulgator (', b: false }, { t: 'soja', b: true }, { t: 'lecithine), vanille-aroma', b: false },
  ]);
  assert.strictEqual(F.ingredients({ lang: 'nl', ingredients_text: 'water, _gerst_mout' }).lang, 'nl', 'hoofdtaal Nederlands telt ook');
  assert.strictEqual(F.ingredients({ lang: 'de', ingredients_text: 'Wasser', ingredients_text_en: 'water' }).lang, 'en', 'liever Engels dan Duits');
  assert.strictEqual(F.ingredients({ lang: 'de', ingredients_text: 'Wasser' }).lang, 'de');
  assert.strictEqual(F.ingredients({ ingredients_text_nl: '   ' }), null, 'lege tekst is geen ingrediëntenlijst');
  assert.strictEqual(F.ingredients({}), null);
});

test('nutrition: tabel per 100 g in de volgorde van het etiket, getallen op zijn Nederlands', () => {
  const n = F.nutrition(HAGEL);
  assert.strictEqual(n.per, '100 g');
  assert.strictEqual(n.serving, '');
  assert.deepStrictEqual(n.rows.map((r) => [r.label, r.v, r.sub]), [
    ['Energie', '2160 kJ / 516 kcal', false], ['Vet', '26 g', false], ['waarvan verzadigd', '16 g', true],
    ['Koolhydraten', '62 g', false], ['waarvan suikers', '58 g', true], ['Eiwitten', '5,4 g', false], ['Zout', '0,02 g', false],
  ], 'vezels ontbreken: geen lege regel');
});

test('nutrition: dranken per 100 ml, per portie als die bekend is, ontbrekende energie-eenheid omgerekend', () => {
  const n = F.nutrition({ quantity: '1,5 l', serving_size: '250 ml', nutriments: { 'energy-kj_100g': 180, sugars_100g: 10.6, 'sugars_serving': 26.5, 'energy-kj_serving': 450, carbohydrates_100g: '10.6', salt_100g: 0 } });
  assert.strictEqual(n.per, '100 ml');
  assert.strictEqual(n.serving, '250 ml');
  const e = n.rows.find((r) => r.label === 'Energie');
  assert.strictEqual(e.v, '180 kJ / 43 kcal');
  assert.strictEqual(e.s, '450 kJ / 108 kcal');
  assert.strictEqual(n.rows.find((r) => r.label === 'waarvan suikers').s, '26,5 g');
  assert.strictEqual(n.rows.find((r) => r.label === 'Koolhydraten').v, '10,6 g', 'getallen als tekst ook');
  assert.strictEqual(n.rows.find((r) => r.label === 'Zout').v, '0 g', 'nul is een echte waarde');
  assert.strictEqual(F.nutrition({ quantity: '33 cl', nutriments: { sugars_100g: 1 } }).per, '100 ml');
});

test('nutrition: geen of onzinnige waarden geven geen tabel', () => {
  assert.strictEqual(F.nutrition({}), null);
  assert.strictEqual(F.nutrition({ nutriments: { fat_100g: '', sugars_100g: 'abc', salt_100g: -1 } }), null);
  assert.strictEqual(F.nutrition({ nutriments: { 'energy-kcal_100g': 52 } }).rows[0].v, '218 kJ / 52 kcal');
});

test('fmt: genoeg decimalen voor kleine getallen, geen duizendtallen-punt', () => {
  assert.strictEqual(F.fmt(0.0025), '0,003');
  assert.strictEqual(F.fmt(0.25), '0,25');
  assert.strictEqual(F.fmt(12.345), '12,3');
  assert.strictEqual(F.fmt(2160.4), '2160');
  assert.strictEqual(F.fmt(0), '0');
});

test('additives: unieke E-nummers in volgorde, met Nederlandse naam uit de tabel', () => {
  assert.deepStrictEqual(F.additives(HAGEL), ['e322', 'e322i']);
  assert.deepStrictEqual(F.additives({ additives_tags: ['fr:x', 'en:e330', 'EN:E330'] }), ['e330']);
  const T = { e322: ['E322', 'Lecithinen'], e322i: ['E322(i)', 'Lecithine'] };
  assert.strictEqual(F.additiveLabel('e322i', T), 'E322(i) lecithine');
  assert.strictEqual(F.additiveLabel('e999', T), 'E999', 'onbekend: alleen het nummer');
  assert.strictEqual(F.additiveLabel('e322', null), 'E322');
});

test('palmOil: alleen wat Open Food Facts uit de ingrediënten afleidt', () => {
  assert.strictEqual(F.palmOil(HAGEL), 'geen');
  assert.strictEqual(F.palmOil({ ingredients_analysis_tags: ['en:palm-oil'] }), 'bevat');
  assert.strictEqual(F.palmOil({ ingredients_analysis_tags: ['en:may-contain-palm-oil'] }), 'mogelijk');
  assert.strictEqual(F.palmOil({ ingredients_analysis_tags: ['en:palm-oil-content-unknown'] }), '');
});

test('enummers: Nederlandse namen uit de taxonomie van Open Food Facts, Engels als er geen Nederlandse is', () => {
  const txt = [
    'en: E322, Lecithins, Phosphatides', 'nl: E322, Lecithinen, Fosfatiden', '',
    '< en: E322', 'en: E322(i), Lecithin', 'de: E322(i), Lecithin', '',
    '# comment', 'en: E101a, E101a food additive', '',
    'en: E999, Quillaia extract', 'fr: E999, extrait de quillaia', '',
    'en: Lecithin family', 'nl: lecithinefamilie', '',
    'en: E330, Citric acid', 'xx: E330', 'vegetarian:en: yes', 'nl: E330, E330, Citroenzuur, C6H8O7',
  ].join('\n');
  assert.deepStrictEqual(F.enummers(txt), { e322: ['E322', 'Lecithinen'], e322i: ['E322(i)', 'Lecithin'], e101a: ['E101a', ''], e999: ['E999', 'Quillaia extract'], e330: ['E330', 'Citroenzuur'] }, 'herhaald nummer overslaan');
});

test('taxUrl: namen van keurmerken in het Nederlands', () => {
  assert.strictEqual(F.taxUrl('labels', ['en:organic', 'en:fairtrade']), 'https://world.openfoodfacts.org/api/v2/taxonomy?tagtype=labels&tags=en:organic,en:fairtrade&fields=name&lc=nl');
  assert.strictEqual(F.taxUrl('evil', ['x']), '');
});

test('ingredients: allergenen in HOOFDLETTERS (zoals op echte etiketten) ook vet, behalve als alles in hoofdletters staat', () => {
  const r = F.ingredients({ ingredients_text_nl: 'Suiker, palmolie, HAZELNOTEN 13%, magere MELKPOEDER 6,6%, emulgatoren: lecithinen [SOJA], vanilline.' });
  assert.deepStrictEqual(r.segs.filter((x) => x.b).map((x) => x.t), ['HAZELNOTEN', 'MELKPOEDER', 'SOJA']);
  assert.strictEqual(r.segs.map((x) => x.t).join(''), r.text, 'tekst blijft precies gelijk');
  assert.deepStrictEqual(F.ingredients({ ingredients_text_nl: 'water, EI, _tarwe_bloem' }).segs.filter((x) => x.b).map((x) => x.t), ['EI', 'tarwe']);
  assert.ok(F.ingredients({ ingredients_text_nl: 'AQUA, GLYCERIN, CETEARYL ALCOHOL, Parfum' }).segs.every((x) => !x.b), 'alles in hoofdletters: niets vet');
  assert.ok(F.ingredients({ ingredients_text_nl: 'suiker, kleurstof E150d' }).segs.every((x) => !x.b), 'E-nummer is geen allergeen');
});

test('describe: geen dubbele soorten (meervoud, of de ene soort zit in de andere)', () => {
  assert.strictEqual(F.describe({ gen: 'Hazelnootpasta', origins: '', labels: [] }, { cats: ['Choco-hazelnootpastas', 'hazelnootpastas'], labels: ['Vegetarisch'] }), 'Hazelnootpasta. Vegetarisch.');
  assert.strictEqual(F.describe({ gen: '', origins: '', labels: [] }, { cats: ['Chocoladehagelslag puur', 'chocoladehagelslag', 'Zoet broodbeleg'] }), 'Chocoladehagelslag puur, zoet broodbeleg.');
  assert.strictEqual(F.describe({ gen: '', origins: '', labels: [] }, { cats: ["Cola's", 'frisdranken'] }), "Cola's, frisdranken.");
});

test('nutrition: portie als hoeveelheid, ook als Open Food Facts er Engelse woorden omheen zet', () => {
  const n = (s) => F.nutrition({ serving_size: s, nutriments: { sugars_100g: 1, sugars_serving: 2 } }).serving;
  assert.strictEqual(n('1 portion (330 ml)'), '330 ml');
  assert.strictEqual(n('2 biscuits (25,5 g)'), '25,5 g');
  assert.strictEqual(n('15g'), '15 g');
  assert.strictEqual(n('1 slice'), '1 slice', 'geen hoeveelheid: laten zoals het is');
});

test('allergenTable: woorden per allergeen en taal uit de taxonomie van Open Food Facts, plus Nederlandse aanvulling', () => {
  const txt = ['en: milk, lactose, butter', 'nl: melk, boter, room', 'de: Milch', 'it: latte', '',
    'en: fish, cod', 'nl: vis', '', 'en: orange', '', 'en: sesame seeds, sesame', 'nl: sesam'].join('\n');
  const t = F.allergenTable(txt, ['en:milk', 'en:fish', 'en:sesame-seeds']);
  assert.deepStrictEqual(t['en:milk'].en, ['milk', 'lactose', 'butter']);
  assert.deepStrictEqual(t['en:milk'].de, ['milch']);
  assert.strictEqual(t['en:milk'].it, undefined, 'alleen nl, en, de, fr');
  assert.ok(t['en:milk'].nl.includes('melk') && t['en:milk'].nl.includes('weipoeder'), 'aanvulling: wei ontbreekt bij Open Food Facts');
  assert.ok(t['en:fish'].nl.includes('zalm') && t['en:fish'].nl.includes('vis'));
  assert.deepStrictEqual(Object.keys(t).sort(), ['en:fish', 'en:milk', 'en:sesame-seeds'], 'alleen gevraagde allergenen');
});

test('allergenWords: woorden voor jouw allergenen in de taal van de ingrediënten', () => {
  const T = { 'en:milk': { nl: ['melk', 'boter'], en: ['milk'] }, 'en:soybeans': { nl: ['soja'], en: ['soy'] } };
  assert.deepStrictEqual(F.allergenWords(T, ['en:milk', 'en:soybeans'], 'nl'), ['melk', 'boter', 'soja']);
  assert.deepStrictEqual(F.allergenWords(T, ['en:milk'], 'en'), ['milk']);
  assert.deepStrictEqual(F.allergenWords(T, ['en:milk'], 'it'), [], 'taal zonder lijst: niets markeren');
  assert.deepStrictEqual(F.allergenWords(null, ['en:milk'], 'nl'), []);
});

test('highlight: hele woorden en Nederlandse samenstellingen, geen valse meldingen (cacaoboter, kokosmelk, pindakaas, melkzuur)', () => {
  const segs = F.ingredients({ ingredients_text_nl: 'suiker, cacaoboter, volle melkpoeder, magere melk, kokosmelk, pindakaas, sojalecithine, melkzuur, weipoeder, ROOM, nootmuskaat, _noten_' }).segs;
  const h = F.highlight(segs, ['melk', 'boter', 'room', 'kaas', 'wei', 'soja', 'noten', 'noot'], 'nl');
  assert.deepStrictEqual(h.filter((x) => x.a).map((x) => x.t), ['melkpoeder', 'melk', 'sojalecithine', 'weipoeder', 'ROOM', 'noten']);
  assert.strictEqual(h.map((x) => x.t).join(''), segs.map((x) => x.t).join(''), 'tekst blijft gelijk');
  assert.ok(h.find((x) => x.t === 'ROOM').b && h.find((x) => x.t === 'noten').b, 'vet blijft vet');
  assert.deepStrictEqual(F.highlight(segs, [], 'nl'), segs, 'geen allergenen: niets veranderd');
});

test('highlight: Engels, met uitzonderingen als cocoa butter en coconut milk', () => {
  const segs = F.ingredients({ ingredients_text_en: 'sugar, cocoa butter, whole milk powder, coconut milk, peanut butter, butter' }).segs;
  assert.deepStrictEqual(F.highlight(segs, ['milk', 'butter', 'milk powder'], 'en').filter((x) => x.a).map((x) => x.t), ['milk powder', 'butter']);
});

test('in het Engels: soorten, keurmerken, omschrijving en ingrediënten in het Engels', () => {
  assert.ok(F.taxUrl('labels', ['en:vegetarian'], 'en').endsWith('&lc=en'));
  assert.ok(F.taxUrl('labels', ['en:vegetarian']).endsWith('&lc=nl'), 'standaard Nederlands');
  const o = { lang: 'nl', generic_name: 'chocoladehagel', generic_name_nl: 'Pure chocoladehagel', generic_name_en: 'Dark chocolate sprinkles', origins: 'Nederland',
    ingredients_text_nl: 'suiker, cacaomassa', ingredients_text_en: 'sugar, cocoa mass' };
  assert.strictEqual(F.descInfo(o, 'en').gen, 'Dark chocolate sprinkles');
  assert.strictEqual(F.descInfo({ lang: 'nl', generic_name_nl: 'Pure chocoladehagel' }, 'en').gen, '', 'geen Engelse omschrijving: liever niets dan Nederlands');
  assert.strictEqual(F.descInfo({ lang: 'en', generic_name: 'Peanut butter' }, 'en').gen, 'Peanut butter');
  assert.strictEqual(F.ingredients(o, 'en').lang, 'en');
  assert.match(F.ingredients(o, 'en').text, /sugar/);
  assert.match(F.ingredients({ lang: 'nl', ingredients_text_nl: 'suiker' }, 'en').text, /suiker/, 'geen Engelse ingrediënten: dan de Nederlandse');
  assert.ok(F.DESC_FIELDS.includes('generic_name_en'));
});
