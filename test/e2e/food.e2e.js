// "Wat zit erin?" (ingrediënten, voedingswaarde, E-nummers) pas bij openklappen, en een korte beschrijving onder de productnaam.
const setup = require('./harness');
const HAGEL = {
  product_name: 'Hagelslag puur', brands: 'De Ruijter', quantity: '400 g', lang: 'nl', nutriscore_grade: 'e',
  generic_name_nl: 'pure chocoladehagel', origins: 'Nederland', categories_tags: ['en:spreads', 'en:sweet-spreads', 'en:chocolate-sprinkles'],
  labels_tags: ['en:vegetarian', 'en:fairtrade-international', 'en:green-dot'], allergens_tags: ['en:soybeans'], states_tags: ['en:ingredients-completed'],
};
const HAGEL_DETAIL = {
  ...HAGEL, ingredients_text_nl: 'suiker, cacaomassa, cacaoboter, emulgator (_soja_lecithine), vanille-aroma',
  nutriments: { 'energy-kj_100g': 2160, 'energy-kcal_100g': 516, fat_100g: 26, 'saturated-fat_100g': 16, carbohydrates_100g: 62, sugars_100g: 58, proteins_100g: 5.4, salt_100g: 0.02 },
  additives_tags: ['en:e322', 'en:e322i'], ingredients_analysis_tags: ['en:palm-oil-free'],
};
const DRINK = { product_name: 'Cola', brands: 'Merk', quantity: '1,5 l', lang: 'de' };
const DRINK_DETAIL = { ...DRINK, ingredients_text_en: 'water, sugar, _barley_ malt', serving_size: '250 ml', nutriments: { 'energy-kj_100g': 180, sugars_100g: 10.6, 'energy-kj_serving': 450, sugars_serving: 26.5 } };
const BARE = { product_name: 'Iets', brands: 'Merk', quantity: '1 st', lang: 'nl' };
const OFF = { 8710000000077: [BARE, BARE], 8712345678906: [HAGEL, HAGEL_DETAIL], 5000000000017: [DRINK, DRINK_DETAIL], 8710000000099: [BARE, BARE], 8710000000088: [BARE, BARE], 222: [null, { product_name: 'Coca-Cola Zero', quantity: '33 cl', ingredients_text_nl: 'water, koolzuur', nutriments: { 'energy-kcal_100g': 0.3 } }] };
const CREAM = { product_name: 'Handcrème', brands: 'Merk', quantity: '75 ml', ingredients_text: 'Aqua, Glycerin, Parfum', additives_tags: ['en:e422'], ingredients_analysis_tags: ['en:palm-oil-free'] };
const HITS = { count: 1, hits: [{ code: '222', product_name: 'Coca-Cola Zero', brands: ['Coca-Cola'], quantity: '33 cl', countries: ['en:netherlands'] }] };
const BOOK = { 'ISBN:9780140328721': { title: 'Fantastic Mr. Fox', authors: [{ name: 'Roald Dahl' }], publishers: [{ name: 'Puffin' }], publish_date: '2007', number_of_pages: 96 } };
const flags = { down: true, busy: true };
const t = setup({
  routes: (u, r) => {
    const m = /^https:\/\/world\.openfoodfacts\.org\/api\/v2\/product\/(\d+)\.json\?fields=(.*)$/.exec(u);
    if (m) {
      const detail = m[2].includes('nutriments');
      if (m[1] === '8710000000088' && detail && flags.down) return r({}, 503);
      if (m[1] === '8710000000077' && detail && flags.busy) return r({}, 429);
      const p = OFF[m[1]] && OFF[m[1]][detail ? 1 : 0];
      return r(p ? { status: 1, product: p } : { status: 0 }, p ? 200 : 404);
    }
    if (u.startsWith('https://world.openbeautyfacts.org/api/v2/product/3600000000000.json')) return r({ status: 1, product: CREAM });
    if (u.startsWith('https://world.openfoodfacts.org/api/v2/taxonomy?tagtype=categories')) return r({ 'en:chocolate-sprinkles': { name: { nl: 'Chocoladehagel' } }, 'en:sweet-spreads': { name: { nl: 'Zoet broodbeleg' } } });
    if (u.startsWith('https://world.openfoodfacts.org/api/v2/taxonomy?tagtype=labels')) return r({ 'en:vegetarian': { name: { nl: 'Vegetarisch' } }, 'en:fairtrade-international': { name: { nl: 'Fairtrade' } } });
    if (u === 'enummers.json') return r({ e322: ['E322', 'Lecithinen'], e322i: ['E322(i)', 'Lecithine'] });
    if (u.startsWith('https://openlibrary.org/api/books')) return r(u.includes('ISBN:9780140328721') ? BOOK : {});
    if (u.startsWith('https://search.openfoodfacts.org/')) return r(JSON.parse(JSON.stringify(HITS)));
    if (u.includes('prices.openfoodfacts')) return r({ items: [] });
    if (u.includes('cdn.jsdelivr.net')) return r([]);
  },
});
const { ok, strip, scan, mk, fire, wait, submit, calls } = t;
const detailCalls = () => calls.filter((u) => /\/api\/v2\/product\/\d+\.json\?fields=.*nutriments/.test(String(u)));
const open = async (v = true) => { mk('foodBox').open = v; fire('foodBox', 'toggle', {}); await wait(300); };
const out = () => mk('foodOut').innerHTML, txt = () => strip(out()).replace(/ /g, ' ');
(async () => {
  // 1. Beschrijving onder de naam, blok "Wat zit erin?" dicht en nog niets extra opgehaald
  await scan('8712345678906'); await wait(300);
  const prod = strip(mk('prod').innerHTML);
  ok(prod.includes('Pure chocoladehagel. Zoet broodbeleg. Vegetarisch, Fairtrade. Herkomst: Nederland.'), 'beschrijving onder de productnaam: ' + prod);
  ok(mk('foodBox').hidden === false && mk('foodBox').open === false, 'blok "Wat zit erin?" zichtbaar en dicht');
  ok(detailCalls().length === 0 && !calls.includes('enummers.json'), 'nog niets opgehaald zolang het dicht is');
  const first = calls.find((u) => String(u).includes('/product/8712345678906.json'));
  ok(/generic_name_nl/.test(first) && /origins/.test(first), 'omschrijving en herkomst komen mee met de eerste opvraging');

  // 2. Openklappen: ingrediënten met allergenen vet, voedingswaarde, E-nummers met naam, palmolie, bron
  await open();
  let s = txt();
  ok(/<b>soja<\/b>/.test(out()) && s.includes('suiker, cacaomassa'), 'ingrediënten, allergeen vetgedrukt: ' + s.slice(0, 120));
  ok(/per 100 g/.test(s) && s.includes('Energie') && s.includes('2160 kJ / 516 kcal') && s.includes('waarvan suikers') && s.includes('58 g') && s.includes('5,4 g'), 'voedingswaarde per 100 g');
  ok(/<table class="nut"/.test(out()) && !/per portie/.test(s), 'tabel zonder portiekolom als die onbekend is');
  ok(s.includes('E322 lecithinen') && s.includes('E322(i) lecithine'), 'E-nummers met Nederlandse naam');
  ok(/Palmolie: geen/.test(s), 'palmolie');
  ok(/Open Food Facts/.test(s) && /controleer altijd de verpakking/i.test(s), 'bron en waarschuwing');
  ok(detailCalls().length === 1 && calls.filter((u) => u === 'enummers.json').length === 1, 'één opvraging plus de E-nummertabel');
  await open(false); await open(true);
  ok(detailCalls().length === 1, 'nogmaals openklappen: niet opnieuw ophalen');
  t.ctx.render(); ok(mk('foodBox').open === true && /soja/.test(out()), 'blijft open bij opnieuw tekenen');

  // 3. Drank: per 100 ml, per portie, ingrediënten alleen in het Engels, geen E-nummers
  await scan('5000000000017'); await wait(300);
  ok(mk('foodBox').open === false, 'nieuw product: blok weer dicht');
  await open(); s = txt();
  ok(/per 100 ml/.test(s) && /per portie \(250 ml\)/.test(s) && s.includes('180 kJ / 43 kcal') && s.includes('450 kJ / 108 kcal'), 'per 100 ml en per portie: ' + s);
  ok(/alleen in het Engels bekend/.test(s) && /<b>barley<\/b>/.test(out()), 'taal van de ingrediënten vermeld');
  ok(!/E-nummers/.test(s) && calls.filter((u) => u === 'enummers.json').length === 1, 'geen E-nummers: tabel niet opnieuw nodig');

  // 4. Niets bekend: eerlijk zeggen en naar Open Food Facts verwijzen
  await scan('8710000000099'); await wait(300); await open(); s = txt();
  ok(/nog geen ingrediënten of voedingswaarden/.test(s) && /href="https:\/\/world\.openfoodfacts\.org\/product\/8710000000099"/.test(out()), 'geen gegevens: melding met link: ' + s);
  ok(!/Herkomst/.test(strip(mk('prod').innerHTML)), 'zonder gegevens ook geen beschrijving');

  // 5. Storing: melding, later opnieuw proberen lukt
  await scan('8710000000088'); await wait(300); await open();
  ok(/Kon de gegevens niet ophalen/.test(txt()), 'storing: duidelijke melding');
  flags.down = false; await open(false); await open(true);
  ok(/nog geen ingrediënten/.test(txt()), 'opnieuw openklappen probeert het opnieuw');
  await scan('8710000000077'); await wait(300); await open();
  ok(/Open Food Facts is even druk/.test(txt()), 'te veel verzoeken (429): zeggen dat het zo weer lukt: ' + txt());
  flags.busy = false; await open(false); await open(true);
  ok(/nog geen ingrediënten/.test(txt()), 'daarna lukt het wel');

  // 6. Verzorging (Open Beauty Facts): ingrediënten, geen voedingswaarde
  await scan('3600000000000'); await wait(300);
  ok(mk('foodBox').hidden === false, 'ook bij verzorgingsproducten');
  await open(); s = txt();
  ok(calls.some((u) => /^https:\/\/world\.openbeautyfacts\.org\/api\/v2\/product\/3600000000000\.json\?fields=.*ingredients_text/.test(u)), 'opgehaald bij Open Beauty Facts');
  ok(s.includes('Aqua, Glycerin, Parfum') && !/<table/.test(out()) && /Open Beauty Facts/.test(s), 'ingrediënten, geen tabel, juiste bron: ' + s);
  ok(!/E-nummers|E422|Palmolie/.test(s), 'bij verzorging geen E-nummers of palmolie (dat zijn begrippen voor eten)');

  // 7. Boek: beschrijving uit Open Library, geen "Wat zit erin?"
  await scan('9780140328721'); await wait(400);
  ok(strip(mk('prod').innerHTML).includes('Boek van Roald Dahl. Uitgegeven door Puffin, 2007.'), 'beschrijving van het boek: ' + strip(mk('prod').innerHTML));
  ok(mk('foodBox').hidden === true, 'geen "Wat zit erin?" bij een boek');

  // 8. Op naam gezocht: product via de zoekdienst, met de gevonden naam erbij
  mk('nameInput').value = 'Coca-Cola Zero 33 cl'; submit('nameForm'); await wait(400);
  ok(mk('foodBox').hidden === false, 'ook bij zoeken op naam');
  await open(); s = txt();
  ok(/Op naam gevonden als/.test(s) && /Coca-Cola Zero/.test(s) && /Controleer of dit hetzelfde product is/.test(s), 'gevonden naam en controle: ' + s.slice(0, 160));
  ok(s.includes('water, koolzuur') && s.includes('1 kJ / 0,3 kcal'), 'gegevens van het gevonden product: ' + s);
})().catch((e) => { console.error(e); process.exitCode = 1; });
