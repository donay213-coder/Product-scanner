// Halal-voorkeur: alleen "past" met halal-keurmerk, waarschuwing bij varkensvlees of alcohol, anders "niet zeker".
const setup = require('./harness');
const path = require('path'), fs = require('fs');
const cjb = JSON.parse(fs.readFileSync(path.join(__dirname, '../fixtures/fake.json'), 'utf8'));
cjb[1].d.push({ n: 'Unox Rookworst', l: 'r', p: 2.99, s: '275 g' }, { n: 'Halal kipfilet', l: 'k', p: 4.49, s: '300 g' });
const P = {
  '8710000000101': { product_name: 'Halal kipfilet', brands: '', quantity: '300 g', nutriscore_grade: 'a', labels_tags: ['en:halal'], ingredients_tags: ['en:chicken', 'en:meat'], ingredients_analysis_tags: ['en:non-vegetarian'], allergens_tags: [], states_tags: ['en:ingredients-completed'] },
  '8710000000102': { product_name: 'Rookworst', brands: 'Unox', quantity: '275 g', nutriscore_grade: 'e', labels_tags: [], ingredients_tags: ['en:pork-meat', 'en:pork', 'en:meat', 'en:salt'], allergens_tags: [], states_tags: ['en:ingredients-completed'] },
  '8710000000103': { product_name: 'Snoepjes', brands: 'Merk', quantity: '200 g', nutriscore_grade: 'e', labels_tags: [], ingredients_tags: ['en:sugar', 'en:gelatin'], allergens_tags: [], states_tags: ['en:ingredients-completed'] },
  '8710000000104': { product_name: 'Pindakaas', brands: 'Calvé', quantity: '650 g', nutriscore_grade: 'd', categories_tags: ['en:spreads', 'en:peanut-butters'], labels_tags: [], ingredients_tags: ['en:peanut'], allergens_tags: ['en:peanuts'], states_tags: ['en:ingredients-completed'] },
};
const t = setup({
  routes: (u, r) => {
    if (u.includes('/api/v2/search')) return r({ count: 1, products: [{ code: '3000000000001', product_name: 'Pindakaas halal', brands: 'X', nutriscore_grade: 'a', labels_tags: ['en:halal'], ingredients_tags: ['en:peanut'], states_tags: ['en:ingredients-completed'] }] });
    if (u.includes('/api/v2/product/')) { const c = u.match(/product\/(\d+)/)[1]; return r(P[c] ? { status: 1, product: P[c] } : { status: 0 }); }
    if (u.includes('prices.openfoodfacts')) return r({ items: [] });
    if (u.includes('cdn.jsdelivr.net')) return r(JSON.parse(JSON.stringify(cjb)));
  },
});
const { els, ls, ok, strip, scan, click, fire, mk, wait, addIdx, calls } = t;
const badge = () => strip(els.prefBadge.innerHTML);
(async () => {
  ok(els.prefHalal !== undefined && t.handlers.prefHalal && t.handlers.prefHalal.change, 'knop Halal in Mijn voorkeuren');
  await scan('8710000000101');
  ok(calls.some((u) => u.includes('/api/v2/product/8710000000101') && u.includes('labels_tags') && u.includes('ingredients_tags')), 'productgegevens met keurmerken en ingrediënten opgevraagd');
  ok(/halal-keurmerk/.test(strip(els.allergens.innerHTML)), 'halal-keurmerk zichtbaar bij het product, ook zonder voorkeur');
  mk('prefHalal').checked = true; fire('prefHalal', 'change');
  ok(JSON.parse(ls.prefs).halal === true, 'halal-voorkeur bewaard');
  ok(/halal/.test(els.prefsSummary.textContent), 'samenvatting noemt halal: ' + els.prefsSummary.textContent);
  ok(/✓ Past bij je voorkeuren/.test(badge()), 'product met halal-keurmerk: past');
  await scan('8710000000102');
  ok(/⚠ Past niet bij je voorkeuren: niet halal: bevat varkensvlees/.test(badge()), 'varkensvlees: past niet: ' + badge());
  await scan('8710000000103');
  ok(/\? Niet zeker of het past: geen halal-keurmerk bekend, bevat gelatine van onbekende herkomst/.test(badge()), 'zonder keurmerk, met gelatine: niet zeker: ' + badge());
  // gezondere keuzes zoeken alleen halal-gekeurde producten
  await scan('8710000000104');
  click('altBtn'); await wait(700);
  ok(calls.some((u) => u.includes('/api/v2/search') && u.includes('labels_tags=en%3Ahalal')), 'gezondere keuzes: alleen producten met halal-keurmerk gezocht');
  ok(/Pindakaas halal/.test(strip(els.altOut.innerHTML)), 'halal-gekeurd alternatief getoond');
  // lijstjes waarschuwen
  await scan('8710000000102'); click('prices', { add: addIdx('Jumbo') });
  await scan('8710000000101'); click('prices', { add: addIdx('Jumbo') });
  const it = JSON.parse(ls.lists).Jumbo;
  ok(JSON.stringify(it[0].al.halalBad) === '["varkensvlees"]' && it[1].al.halalLab === true, 'halalgegevens bewaard bij toevoegen');
  click('tabList');
  const l = strip(els.listItems.innerHTML); console.log('LIJST:', l);
  ok(/Unox Rookworst.*⚠ niet halal: bevat varkensvlees/.test(l), 'lijst: ⚠ bij rookworst');
  ok(!/Halal kipfilet[^○]*⚠/.test(l) && !/Halal kipfilet[^○]*niet zeker/.test(l), 'lijst: geen melding bij halal-gekeurd product');
  // uitzetten
  mk('prefHalal').checked = false; fire('prefHalal', 'change');
  ok(!/niet halal/.test(strip(els.listItems.innerHTML)), 'halal uit: waarschuwing weg');
  ok(JSON.parse(ls.prefs).halal === false, 'uit bewaard');
  // uitleg in het voorkeurenpaneel
  const html = fs.readFileSync(process.env.HTML || path.join(__dirname, '../../dist/index.html'), 'utf8');
  const note = (html.match(/<p class="mut" id="prefsNote">([\s\S]*?)<\/p>/) || [])[1] || '';
  ok(/halal-keurmerk/i.test(note) && /varkensvlees/.test(note), 'uitleg over halal in het voorkeurenpaneel');
})();
