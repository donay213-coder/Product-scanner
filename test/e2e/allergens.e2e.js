// Allergenen zichtbaar bij elk product, eigen allergenen gemarkeerd, waarschuwingen in de lijstjes.
const setup = require('./harness');
const path = require('path'), fs = require('fs');
const cjb = JSON.parse(fs.readFileSync(path.join(__dirname, '../fixtures/fake.json'), 'utf8'));
const P = {
  '8712100000000': { product_name: 'Pindakaas', brands: 'Calvé', quantity: '650 g', nutriscore_grade: 'd', categories_tags: ['en:spreads', 'en:peanut-butters'], ingredients_analysis_tags: ['en:vegan', 'en:vegetarian'], allergens_tags: ['en:peanuts'], traces_tags: ['en:nuts'], states_tags: ['en:ingredients-completed'] },
  '8710000000011': { product_name: 'Melkchocolade', brands: 'Merk', quantity: '100 g', nutriscore_grade: 'e', ingredients_analysis_tags: ['en:non-vegan', 'en:vegetarian'], allergens_tags: ['en:milk', 'en:soybeans'], traces_tags: ['en:nuts'], states_tags: ['en:ingredients-completed'] },
  '8710000000022': { product_name: 'Halfvolle melk', brands: '', quantity: '1 l', nutriscore_grade: 'b', ingredients_analysis_tags: [], states_tags: [] },
  '8710000000033': { product_name: 'Rijstwafels', brands: 'Merk', quantity: '130 g', nutriscore_grade: 'b', ingredients_analysis_tags: ['en:vegan'], allergens_tags: [], traces_tags: [], states_tags: ['en:ingredients-completed'] },
  '8710000000044': { product_name: 'Fruitsalade', brands: 'Merk', quantity: '250 g', nutriscore_grade: 'a', ingredients_analysis_tags: ['en:non-vegetarian', 'en:non-vegan'], allergens_tags: ['en:kiwi'], states_tags: ['en:ingredients-completed'] },
};
const t = setup({
  routes: (u, r) => {
    if (u.includes('world.openfoodfacts.org/api/v2/product/')) { const c = u.match(/product\/(\d+)/)[1]; return r(P[c] ? { status: 1, product: P[c] } : { status: 0 }); }
    if (u.includes('prices.openfoodfacts')) return r({ items: [] });
    if (u.includes('cdn.jsdelivr.net')) return r(JSON.parse(JSON.stringify(cjb)));
  },
});
const { els, ls, ok, strip, scan, click, fire, mk, wait, addIdx } = t;
const A = () => strip(els.allergens && els.allergens.innerHTML);
(async () => {
  // 1. zonder voorkeuren: allergenen staan altijd bij het product
  await scan('8712100000000');
  let a = A(); console.log('CALVE:', a);
  ok(/Bevat: pinda's/.test(a), 'bevat pinda\'s');
  ok(/Kan sporen bevatten: noten/.test(a), 'kan sporen bevatten: noten');
  ok(/vegan/.test(a), 'vegan getoond');
  ok(/Open Food Facts/.test(a) && /controleer altijd de verpakking/i.test(a), 'bron en "controleer altijd de verpakking" bij de allergenen');
  ok(!/class="hit"/.test(els.allergens.innerHTML), 'zonder eigen allergenen niets gemarkeerd');
  ok(/data-open-prefs/.test(els.allergens.innerHTML) && /Mijn allergieën instellen/.test(a), 'knop om je allergieën in te stellen');
  click('allergens', { openPrefs: '1' });
  ok(els.prefsBox.open === true && (els.prefsWrap.scrolled || 0) > 0, 'die knop opent "Mijn voorkeuren" en scrollt ernaartoe');
  // 2. eigen allergeen noten: gemarkeerd
  fire('prefAlg', 'change', { target: { dataset: { alg: 'en:nuts' }, checked: true } });
  ok(/<b class="hit">noten<\/b>/.test(els.allergens.innerHTML), 'jouw allergeen (noten) wordt gemarkeerd');
  ok(!/Mijn allergieën instellen/.test(A()), 'instelknop verdwijnt zodra je voorkeuren hebt');
  ok(/kan sporen van noten bevatten/.test(strip(els.prefBadge.innerHTML)), 'voorkeur-badge waarschuwt ook');
  // 3. meerdere allergenen, vegetarisch maar niet vegan
  await scan('8710000000011');
  a = A(); console.log('CHOCO:', a);
  ok(/Bevat: melk, soja/.test(a), 'bevat melk, soja');
  ok(/vegetarisch \(niet vegan\)/.test(a), 'vegetarisch (niet vegan)');
  // 4. onvolledige gegevens
  await scan('8710000000022');
  a = A();
  ok(/Allergenen onbekend/.test(a) && /onvolledig/.test(a), 'onvolledige ingrediënten: allergenen onbekend: ' + a);
  ok(!/Bevat:/.test(a) && !/Geen allergenen/.test(a), 'nooit "geen allergenen" bij onvolledige gegevens');
  // 5. compleet zonder allergenen
  await scan('8710000000033');
  ok(/Geen allergenen gemeld/.test(A()), 'complete ingrediëntenlijst zonder allergenen: geen gemeld');
  // 6. allergeen buiten de lijst van 14 en niet vegetarisch
  await scan('8710000000044');
  a = A();
  ok(/Bevat: kiwi/.test(a) && /niet vegetarisch/.test(a), 'onbekend allergeen (kiwi) en niet vegetarisch: ' + a);
  // 7. lijstjes waarschuwen
  fire('prefAlg', 'change', { target: { dataset: { alg: 'en:milk' }, checked: true } });
  await scan('8712100000000'); click('prices', { add: addIdx('Jumbo') });
  await scan('8710000000022'); click('prices', { add: addIdx('Jumbo') });
  mk('liName').value = 'brood'; mk('liPrice').value = ''; t.submit('listAdd');
  const it = JSON.parse(ls.lists).Jumbo;
  ok(it[0].al && it[0].al.traces.includes('en:nuts') && it[0].al.ingDone === true, 'allergeengegevens bewaard bij toevoegen: ' + JSON.stringify(it[0].al));
  click('tabList');
  let l = strip(els.listItems.innerHTML); console.log('LIJST:', l);
  ok(/Calvé Pindakaas.*⚠ kan sporen van noten bevatten/.test(l), 'lijst: ⚠ bij pindakaas (sporen van noten)');
  ok(/Halfvolle melk.*\? niet zeker of het past/.test(l), 'lijst: ? bij product met onvolledige gegevens');
  ok(!/brood[^○]*(⚠|\?)/.test(l), 'lijst: geen melding bij eigen product zonder gegevens');
  fire('prefAlg', 'change', { target: { dataset: { alg: 'en:nuts' }, checked: false } });
  fire('prefAlg', 'change', { target: { dataset: { alg: 'en:milk' }, checked: false } });
  l = strip(els.listItems.innerHTML);
  ok(!/⚠/.test(l) && !/niet zeker of het past/.test(l), 'voorkeuren uit: waarschuwingen in de lijst verdwijnen');
})();
