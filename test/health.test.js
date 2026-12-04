const test = require('node:test');
const assert = require('node:assert');
const H = require('../lib/health');

const P = (o) => ({ diet: [], alg: [], traces: [], ingDone: false, ...o });

test('dietStatus: alleen een expliciete tag telt als ja, onzeker en onbekend zijn aparte uitkomsten', () => {
  assert.strictEqual(H.dietStatus(P({ diet: ['en:vegan', 'en:vegetarian'] }), 'vegan'), 'ja');
  assert.strictEqual(H.dietStatus(P({ diet: ['en:non-vegan'] }), 'vegan'), 'nee');
  assert.strictEqual(H.dietStatus(P({ diet: ['en:maybe-vegan'] }), 'vegan'), 'misschien');
  assert.strictEqual(H.dietStatus(P({ diet: ['en:vegan-status-unknown'] }), 'vegan'), 'onbekend');
  assert.strictEqual(H.dietStatus(P({}), 'vegan'), 'onbekend');
  assert.strictEqual(H.dietStatus(P({ diet: ['en:vegetarian'] }), 'vegetarian'), 'ja');
  assert.strictEqual(H.dietStatus(P({ diet: ['en:vegan'] }), 'vegetarian'), 'ja', 'vegan is ook vegetarisch');
  assert.strictEqual(H.dietStatus(P({ diet: ['en:non-vegetarian'] }), 'vegetarian'), 'nee');
  assert.strictEqual(H.dietStatus(P({ diet: ['en:non-vegan', 'en:vegetarian'] }), 'vegetarian'), 'ja');
  assert.strictEqual(H.dietStatus(P({ diet: ['EN:VEGAN'] }), 'vegan'), 'ja', 'hoofdletters worden genegeerd');
});

test('allergenStatus: geen melding alleen als de ingrediënten compleet zijn gemarkeerd', () => {
  assert.strictEqual(H.allergenStatus(P({ alg: ['en:milk'] }), 'en:milk'), 'bevat');
  assert.strictEqual(H.allergenStatus(P({ alg: ['en:milk'], ingDone: true }), 'en:milk'), 'bevat');
  assert.strictEqual(H.allergenStatus(P({ traces: ['en:nuts'] }), 'en:nuts'), 'sporen');
  assert.strictEqual(H.allergenStatus(P({ alg: ['en:milk'], traces: ['en:milk'] }), 'en:milk'), 'bevat', 'bevat gaat voor sporen');
  assert.strictEqual(H.allergenStatus(P({ ingDone: true }), 'en:gluten'), 'geen');
  assert.strictEqual(H.allergenStatus(P({ ingDone: false }), 'en:gluten'), 'onbekend', 'onvolledige gegevens zijn nooit "geen"');
});

test('checkPrefs: zonder voorkeuren geen oordeel', () => {
  assert.deepStrictEqual(H.checkPrefs(P({}), {}), { verdict: null, issues: [] });
  assert.deepStrictEqual(H.checkPrefs(P({}), { vegetarian: false, vegan: false, allergens: [] }), { verdict: null, issues: [] });
  assert.deepStrictEqual(H.checkPrefs(P({}), null), { verdict: null, issues: [] });
});

test('checkPrefs: vegan', () => {
  assert.strictEqual(H.checkPrefs(P({ diet: ['en:vegan'] }), { vegan: true }).verdict, 'ja');
  const no = H.checkPrefs(P({ diet: ['en:non-vegan'] }), { vegan: true });
  assert.strictEqual(no.verdict, 'nee');
  assert.deepStrictEqual(no.issues, [{ kind: 'nee', text: 'niet vegan' }]);
  const maybe = H.checkPrefs(P({ diet: ['en:maybe-vegan'] }), { vegan: true });
  assert.strictEqual(maybe.verdict, 'onbekend');
  assert.deepStrictEqual(maybe.issues, [{ kind: 'onbekend', text: 'niet zeker of het vegan is' }]);
  assert.strictEqual(H.checkPrefs(P({}), { vegan: true }).verdict, 'onbekend');
});

test('checkPrefs: vegetarisch, en vegan dekt vegetarisch zonder dubbele melding', () => {
  assert.strictEqual(H.checkPrefs(P({ diet: ['en:vegetarian'] }), { vegetarian: true }).verdict, 'ja');
  assert.deepStrictEqual(H.checkPrefs(P({ diet: ['en:non-vegetarian', 'en:non-vegan'] }), { vegetarian: true }).issues, [{ kind: 'nee', text: 'niet vegetarisch' }]);
  const both = H.checkPrefs(P({ diet: ['en:non-vegetarian', 'en:non-vegan'] }), { vegetarian: true, vegan: true });
  assert.deepStrictEqual(both.issues, [{ kind: 'nee', text: 'niet vegan' }]);
});

test('checkPrefs: allergenen bevat, sporen en onvolledige gegevens', () => {
  const prefs = { allergens: ['en:milk', 'en:nuts'] };
  const bev = H.checkPrefs(P({ alg: ['en:milk'], ingDone: true }), prefs);
  assert.strictEqual(bev.verdict, 'nee');
  assert.deepStrictEqual(bev.issues, [{ kind: 'nee', text: 'bevat melk' }]);
  const spo = H.checkPrefs(P({ traces: ['en:nuts'], ingDone: true }), prefs);
  assert.strictEqual(spo.verdict, 'nee');
  assert.deepStrictEqual(spo.issues, [{ kind: 'nee', text: 'kan sporen van noten bevatten' }]);
  const ok = H.checkPrefs(P({ ingDone: true }), prefs);
  assert.deepStrictEqual(ok, { verdict: 'ja', issues: [] });
  const onb = H.checkPrefs(P({ ingDone: false }), prefs);
  assert.strictEqual(onb.verdict, 'onbekend');
  assert.deepStrictEqual(onb.issues, [{ kind: 'onbekend', text: 'ingrediënten onvolledig, allergenen onzeker: melk, noten' }]);
});

test('checkPrefs: één onwenselijk punt weegt zwaarder dan onbekende punten', () => {
  const r = H.checkPrefs(P({ diet: ['en:non-vegan'], ingDone: false }), { vegan: true, allergens: ['en:gluten'] });
  assert.strictEqual(r.verdict, 'nee');
  assert.strictEqual(r.issues.length, 2);
});

test('catCandidates: specifiek eerst, algemene categorieën en niet-Engelse tags overgeslagen', () => {
  const tags = ['en:plant-based-foods-and-beverages', 'en:plant-based-foods', 'en:spreads', 'nl:iets', 'en:peanut-butters'];
  assert.deepStrictEqual(H.catCandidates(tags), ['en:peanut-butters', 'en:spreads']);
  assert.deepStrictEqual(H.catCandidates(tags, 1), ['en:peanut-butters']);
  assert.deepStrictEqual(H.catCandidates(['en:foods', 'en:beverages']), []);
  assert.deepStrictEqual(H.catCandidates(undefined), []);
});

test('betterGrades en rank', () => {
  assert.deepStrictEqual(H.betterGrades('d'), ['a', 'b', 'c']);
  assert.deepStrictEqual(H.betterGrades('b'), ['a']);
  assert.deepStrictEqual(H.betterGrades('a'), []);
  assert.deepStrictEqual(H.betterGrades(''), ['a', 'b']);
  assert.deepStrictEqual(H.betterGrades('x'), ['a', 'b']);
});

test('searchUrl: categorie, land, velden en optioneel scorefilter', () => {
  const u = H.searchUrl('en:peanut-butters', ['a', 'b']);
  assert.ok(u.startsWith('https://world.openfoodfacts.org/api/v2/search?'));
  assert.ok(u.includes('categories_tags=en%3Apeanut-butters'));
  assert.ok(u.includes('countries_tags_en=netherlands'));
  assert.ok(u.includes('nutrition_grades_tags=a%7Cb'));
  for (const f of ['code', 'product_name', 'brands', 'quantity', 'nutriscore_grade', 'ingredients_analysis_tags', 'allergens_tags', 'traces_tags', 'states_tags']) assert.ok(u.includes(f), f);
  assert.ok(!H.searchUrl('en:peanut-butters').includes('nutrition_grades_tags'));
  assert.ok(u.includes('labels_tags') && u.includes('ingredients_tags'), 'velden voor halal');
  assert.ok(!u.includes('labels_tags=en'), 'zonder halal geen labelfilter');
  assert.ok(H.searchUrl('en:peanut-butters', ['a'], { halal: true }).includes('&labels_tags=en%3Ahalal'), 'met halal alleen producten met halal-keurmerk');
});

test('normProduct: velden uit Open Food Facts omzetten en ontbrekend aankunnen', () => {
  const p = H.normProduct({ code: '123', product_name: 'Pindakaas', product_name_nl: '', brands: 'Jumbo, Anders', quantity: '350 g', nutriscore_grade: 'B', image_front_small_url: 'http://x/i.jpg',
    ingredients_analysis_tags: ['EN:vegan'], allergens_tags: ['en:peanuts'], traces_tags: ['en:nuts'], states_tags: ['en:ingredients-completed'], categories_tags: ['en:peanut-butters'] });
  assert.deepStrictEqual(p, { code: '123', name: 'Pindakaas', brand: 'Jumbo', qty: '350 g', grade: 'b', img: 'http://x/i.jpg', diet: ['en:vegan'], alg: ['en:peanuts'], traces: ['en:nuts'], ingDone: true, cats: ['en:peanut-butters'], halalLab: false, halalBad: [], gelatin: false });
  const q = H.normProduct({ code: '9' });
  assert.deepStrictEqual(q, { code: '9', name: '', brand: '', qty: '', grade: '', img: '', diet: [], alg: [], traces: [], ingDone: false, cats: [], halalLab: false, halalBad: [], gelatin: false });
  assert.strictEqual(H.normProduct({ code: '1', nutriscore_grade: 'unknown' }).grade, '');
  assert.strictEqual(H.normProduct(null), null);
});

const mk = (code, grade, extra = {}) => P({ code, name: 'P' + code, brand: '', qty: '', grade, img: '', cats: [], ...extra });

test('pickAlternatives: alleen strikt betere score, niet het huidige product, geen dubbelen, op score gesorteerd', () => {
  const cur = { code: '1', grade: 'd' };
  const r = H.pickAlternatives([mk('1', 'a'), mk('2', 'c'), mk('3', 'a'), mk('4', 'd'), mk('5', 'e'), mk('3', 'a'), mk('6', ''), mk('7', 'b')], cur, null);
  assert.deepStrictEqual(r.items.map((x) => x.code), ['3', '7', '2']);
  assert.strictEqual(r.skippedUnknown, 0);
});

test('pickAlternatives: onbekende score bij het huidige product geeft alleen A en B', () => {
  const r = H.pickAlternatives([mk('2', 'c'), mk('3', 'a'), mk('4', 'b')], { code: '1', grade: '' }, null);
  assert.deepStrictEqual(r.items.map((x) => x.code), ['3', '4']);
});

test('pickAlternatives: met voorkeuren alleen uitkomst "ja"; onbekend en niet geschikt worden geteld', () => {
  const prefs = { vegan: true, allergens: ['en:milk'] };
  const okP = mk('2', 'b', { diet: ['en:vegan'], ingDone: true });
  const milk = mk('3', 'a', { diet: ['en:vegan'], ingDone: true, alg: ['en:milk'] });
  const unk = mk('4', 'a', { diet: ['en:vegan'], ingDone: false });
  const nonv = mk('5', 'a', { diet: ['en:non-vegan'], ingDone: true });
  const r = H.pickAlternatives([milk, unk, nonv, okP], { code: '1', grade: 'd' }, prefs);
  assert.deepStrictEqual(r.items.map((x) => x.code), ['2']);
  assert.strictEqual(r.items[0].verdict, 'ja');
  assert.strictEqual(r.skippedUnknown, 1);
  assert.strictEqual(r.skippedNo, 2);
});

test('pickAlternatives: maximum aantal', () => {
  const many = ['2', '3', '4', '5', '6', '7', '8', '9', '10'].map((c) => mk(c, 'a'));
  assert.strictEqual(H.pickAlternatives(many, { code: '1', grade: 'e' }, null).items.length, 8);
  assert.strictEqual(H.pickAlternatives(many, { code: '1', grade: 'e' }, null, { max: 3 }).items.length, 3);
});

test('sortAlternatives: score, dan laagste prijs, onbekende prijs achteraan, daarna oorspronkelijke volgorde', () => {
  const items = [
    { code: 'a', grade: 'b', price: null }, { code: 'b', grade: 'a', price: 3 }, { code: 'c', grade: 'a', price: 2 },
    { code: 'd', grade: 'b', price: 1 }, { code: 'e', grade: 'a', price: null }, { code: 'f', grade: 'a', price: null },
  ];
  assert.deepStrictEqual(H.sortAlternatives(items).map((x) => x.code), ['c', 'b', 'e', 'f', 'd', 'a']);
});

test('allergenSummary: bevat, sporen (zonder dubbelen), eigen allergenen gemarkeerd, onbekende namen leesbaar', () => {
  const s = H.allergenSummary(P({ alg: ['en:milk', 'en:peanuts', 'fr:kiwi-jaune'], traces: ['en:nuts', 'en:milk'], ingDone: true, diet: ['en:vegetarian', 'en:non-vegan'] }), { allergens: ['en:nuts'] });
  assert.deepStrictEqual(s.contains, [{ key: 'en:milk', name: 'melk', hit: false }, { key: 'en:peanuts', name: "pinda's", hit: false }, { key: 'fr:kiwi-jaune', name: 'kiwi jaune', hit: false }]);
  assert.deepStrictEqual(s.traces, [{ key: 'en:nuts', name: 'noten', hit: true }]);
  assert.strictEqual(s.status, 'bekend');
  assert.strictEqual(s.diet, 'vegetarisch (niet vegan)');
});

test('allergenSummary: geen gemeld alleen bij complete ingrediënten, anders onbekend', () => {
  assert.strictEqual(H.allergenSummary(P({ ingDone: true }), null).status, 'geen');
  assert.strictEqual(H.allergenSummary(P({ ingDone: false }), null).status, 'onbekend');
  assert.strictEqual(H.allergenSummary(P({ alg: ['en:gluten'], ingDone: false }), null).status, 'bekend');
});

test('allergenSummary: dieetlabel alleen bij expliciete gegevens', () => {
  assert.strictEqual(H.allergenSummary(P({ diet: ['en:vegan', 'en:vegetarian'] })).diet, 'vegan');
  assert.strictEqual(H.allergenSummary(P({ diet: ['en:vegetarian'] })).diet, 'vegetarisch');
  assert.strictEqual(H.allergenSummary(P({ diet: ['en:non-vegetarian', 'en:non-vegan'] })).diet, 'niet vegetarisch');
  assert.strictEqual(H.allergenSummary(P({ diet: ['en:maybe-vegan', 'en:maybe-vegetarian'] })).diet, '');
});

test('halalInfo: keurmerk uit labels, varkensvlees en alcohol uit ingrediënten, gelatine apart', () => {
  assert.deepStrictEqual(H.halalInfo({ labels_tags: ['en:organic', 'en:halal'], ingredients_tags: ['en:beef', 'en:meat'] }), { halalLab: true, halalBad: [], gelatin: false });
  assert.deepStrictEqual(H.halalInfo({ ingredients_tags: ['en:pork-meat', 'en:pork', 'en:meat', 'en:lard'] }).halalBad, ['varkensvlees']);
  assert.deepStrictEqual(H.halalInfo({ ingredients_tags: ['en:bacon', 'en:pork'] }).halalBad, ['varkensvlees'], 'spek met varkensvlees als bovenliggend ingrediënt');
  assert.deepStrictEqual(H.halalInfo({ ingredients_tags: ['en:bacon'] }).halalBad, [], 'spek zonder meer kan ook van kalkoen zijn: niet als varkensvlees melden');
  assert.deepStrictEqual(H.halalInfo({ ingredients_tags: ['en:red-wine', 'en:wine', 'en:pork-fat'] }).halalBad, ['alcohol', 'varkensvlees']);
  assert.deepStrictEqual(H.halalInfo({ ingredients_tags: ['en:wine-vinegar', 'en:vinegar'] }).halalBad, [], 'wijnazijn is geen alcohol');
  assert.strictEqual(H.halalInfo({ ingredients_tags: ['en:gelatin'] }).gelatin, true);
  assert.strictEqual(H.halalInfo({ ingredients_tags: ['en:e428'] }).gelatin, true);
  assert.deepStrictEqual(H.halalInfo({}), { halalLab: false, halalBad: [], gelatin: false });
  assert.deepStrictEqual(H.halalInfo(null), { halalLab: false, halalBad: [], gelatin: false });
});

test('halalStatus: ja alleen met keurmerk en zonder varkensvlees of alcohol', () => {
  assert.strictEqual(H.halalStatus({ halalLab: true, halalBad: [] }), 'ja');
  assert.strictEqual(H.halalStatus({ halalLab: true, halalBad: ['varkensvlees'] }), 'nee', 'tegenstrijdige gegevens: veilige kant');
  assert.strictEqual(H.halalStatus({ halalLab: false, halalBad: ['alcohol'] }), 'nee');
  assert.strictEqual(H.halalStatus({ halalLab: false, halalBad: [] }), 'onbekend');
  assert.strictEqual(H.halalStatus({}), 'onbekend');
});

test('checkPrefs: halal', () => {
  const pr = { halal: true };
  assert.deepStrictEqual(H.checkPrefs(P({ halalLab: true, halalBad: [] }), pr), { verdict: 'ja', issues: [] });
  assert.deepStrictEqual(H.checkPrefs(P({ halalBad: ['varkensvlees', 'alcohol'] }), pr), { verdict: 'nee', issues: [{ kind: 'nee', text: 'niet halal: bevat varkensvlees, alcohol' }] });
  assert.deepStrictEqual(H.checkPrefs(P({}), pr), { verdict: 'onbekend', issues: [{ kind: 'onbekend', text: 'geen halal-keurmerk bekend' }] });
  assert.deepStrictEqual(H.checkPrefs(P({ gelatin: true }), pr).issues, [{ kind: 'onbekend', text: 'geen halal-keurmerk bekend, bevat gelatine van onbekende herkomst' }]);
  assert.strictEqual(H.checkPrefs(P({ halalLab: true, diet: ['en:non-vegan'] }), { halal: true, vegan: true }).verdict, 'nee', 'combinatie met vegan');
  assert.deepStrictEqual(H.checkPrefs(P({}), { halal: false }), { verdict: null, issues: [] });
});

test('allergenSummary: halal-keurmerk zichtbaar', () => {
  assert.strictEqual(H.allergenSummary(P({ halalLab: true })).halal, true);
  assert.strictEqual(H.allergenSummary(P({})).halal, false);
});

test('salUrl: nieuwe zoekdienst (Search-a-licious) met de veldnamen van die dienst', () => {
  const u = new URL(H.salUrl('en:peanut-butters', ['a', 'b']));
  assert.strictEqual(u.origin + u.pathname, 'https://search.openfoodfacts.org/search');
  const q = u.searchParams.get('q');
  assert.ok(q.includes('categories:"en:peanut-butters"'), q);
  assert.ok(q.includes('countries:"en:netherlands"'), q);
  assert.ok(q.includes('nutriscore_grade:(a OR b)'), q);
  assert.ok(!/\w+_tags:/.test(q), 'geen oude _tags-velden in de vraag (die weigert de dienst met fout 400): ' + q);
  assert.strictEqual(u.searchParams.get('sort_by'), '-unique_scans_n');
  assert.strictEqual(u.searchParams.get('page_size'), '60');
  const f = u.searchParams.get('fields').split(',');
  for (const x of ['code', 'product_name', 'brands', 'quantity', 'nutriscore_grade', 'ingredients_analysis', 'allergens', 'traces', 'states', 'labels', 'ingredients_tags', 'countries']) assert.ok(f.includes(x), x);
  assert.ok(!new URL(H.salUrl('en:peanut-butters')).searchParams.get('q').includes('nutriscore_grade'), 'zonder scores geen scorefilter');
  assert.ok(new URL(H.salUrl('en:x', ['a'], { halal: true })).searchParams.get('q').includes('labels:"en:halal"'), 'halal');
  assert.ok(!q.includes('labels'), 'zonder halal geen labelfilter');
});

test('categorienamen in het Nederlands: taxonomie-adres en uitlezen', () => {
  const u = new URL(H.catNamesUrl(['en:hazelnut-spreads', 'en:spreads']));
  assert.strictEqual(u.origin + u.pathname, 'https://world.openfoodfacts.org/api/v2/taxonomy');
  assert.strictEqual(u.searchParams.get('tagtype'), 'categories');
  assert.strictEqual(u.searchParams.get('tags'), 'en:hazelnut-spreads,en:spreads');
  assert.strictEqual(u.searchParams.get('fields'), 'name');
  assert.strictEqual(u.searchParams.get('lc'), 'nl');
  const j = { 'en:hazelnut-spreads': { name: { nl: "Hazelnootpasta's", en: 'Hazelnut spreads' } }, 'en:spreads': { name: { en: 'Spreads' } } };
  assert.deepStrictEqual(H.catNames(j, ['en:hazelnut-spreads', 'en:spreads']), [{ tag: 'en:hazelnut-spreads', nl: "Hazelnootpasta's" }], 'zonder Nederlandse naam overslaan');
  assert.deepStrictEqual(H.catNames(null, ['en:x']), []);
});

test('soortnamen in het Engels', () => {
  assert.match(H.catNamesUrl(['en:spreads'], 'en'), /lc=en/);
  assert.deepStrictEqual(H.catNames({ 'en:spreads': { name: { en: 'Spreads', nl: 'Broodbeleg' } } }, ['en:spreads'], 'en'), [{ tag: 'en:spreads', nl: 'Spreads' }]);
  assert.deepStrictEqual(H.catNames({ 'en:spreads': { name: { en: 'Spreads', nl: 'Broodbeleg' } } }, ['en:spreads']), [{ tag: 'en:spreads', nl: 'Broodbeleg' }]);
});
