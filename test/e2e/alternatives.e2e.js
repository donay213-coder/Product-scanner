// Alternatieven per soort (categorie): goedkoper (ook als de naam anders is) en gezonder, met ★ voor allebei.
const setup = require('./harness');
const NUTELLA = { product_name: 'Nutella', brands: 'Nutella, Ferrero', quantity: '400 g', nutriscore_grade: 'e', categories_tags: ['en:spreads', 'en:sweet-spreads', 'en:hazelnut-spreads'],
  ingredients_analysis_tags: [], allergens_tags: ['en:milk', 'en:nuts'], states_tags: ['en:ingredients-completed'], labels_tags: [], ingredients_tags: [] };
const TAX = { 'en:hazelnut-spreads': { name: { nl: "Hazelnootpasta's" } }, 'en:sweet-spreads': { name: { nl: 'Zoete smeerpasta' } } };
const cjb = [
  { n: 'jumbo', d: [{ n: 'Nutella', l: 'j1', p: 3.19, s: '400 g' }, { n: 'Jumbo Hazelnootpasta zonder palmolie', l: 'j2', p: 2.29, s: '350 g' }] },
  { n: 'ah', d: [{ n: 'Nutella', l: 'a1', p: 3.29, s: '400 g' }, { n: 'AH Hazelnootpasta', l: 'a2', p: 1.89, s: '400 g' }] },
  { n: 'lidl', d: [{ n: 'Lidl Hazelnootpasta', l: 'l1', p: 2.49, s: '750 g' }, { n: 'Choco Nussa hazelnootpasta', l: 'l2', p: 1.99, s: '750 g' }] },
  { n: 'plus', d: [{ n: 'Zonnatura Biologische notenpasta', l: 'p1', p: 3.99, s: '250 g' }] },
];
const HITS = { count: 2, hits: [
  { code: '8710000000201', product_name: 'Hazelnootpasta zonder palmolie', brands: ['Jumbo'], quantity: '350 g', nutriscore_grade: 'c', states: ['en:ingredients-completed'], countries: ['en:netherlands'] },
  { code: '8710000000202', product_name: 'Biologische notenpasta', brands: ['Zonnatura'], quantity: '250 g', nutriscore_grade: 'b', states: ['en:ingredients-completed'], countries: ['en:netherlands'] },
] };
const mk = (o = {}) => setup({
  routes: (u, r) => {
    if (u.includes('/api/v2/product/8000500310427')) return r({ status: 1, product: NUTELLA });
    if (u.includes('/api/v2/product/')) return r({ status: 0 });
    if (u.includes('/api/v2/taxonomy')) return o.taxDown ? r({}, 503) : r(TAX);
    if (u.startsWith('https://search.openfoodfacts.org/')) return r(HITS);
    if (u.includes('prices.openfoodfacts')) return r({ items: [] });
    if (u.includes('cdn.jsdelivr.net')) return r(JSON.parse(JSON.stringify(cjb)));
  },
});
(async () => {
  const t = mk();
  await t.scan('8000500310427'); await t.wait(500);
  const h = t.strip(t.mk('house').innerHTML);
  console.log('GOEDKOPER:', h.slice(0, 300));
  t.ok(t.calls.some((u) => u.includes('/api/v2/taxonomy') && u.includes('en:hazelnut-spreads') && u.includes('lc=nl')), 'Nederlandse naam van de soort opgevraagd');
  t.ok(/Goedkopere hazelnootpasta's \(3\) · tot 58% goedkoper/.test(h), "kop: goedkopere hazelnootpasta's (3), tot 58%");
  t.ok(h.indexOf('AH Hazelnootpasta') >= 0 && h.indexOf('AH Hazelnootpasta') < h.indexOf('Jumbo Hazelnootpasta') && h.indexOf('Jumbo Hazelnootpasta') < h.indexOf('Lidl Hazelnootpasta'), 'prijs van laag naar hoog: AH 1,89, Jumbo 2,29, Lidl 2,49');
  t.ok(!/Choco Nussa/.test(h), 'andere smaak (choco) niet, ook al is die goedkoper');
  t.ok(/Lidl · 750 g .*€ 2,49 \(€ 3,32\/kg\) · 58% goedkoper per kilo/.test(h), 'per kilo vergeleken met de goedkoopste Nutella');
  t.ok(!/Nutella/.test(h) && !/Zonnatura/.test(h), 'geen Nutella zelf, geen duurdere notenpasta');
  t.ok(/data-oq="AH Hazelnootpasta 400 g"/.test(t.mk('house').innerHTML), 'Bekijk zoekt het alternatief op');
  // gezonder: ★ voor gezonder én goedkoper, bovenaan
  t.fire('altBtn', 'click', {}); await t.wait(700);
  const a = t.strip(t.mk('altOut').innerHTML);
  console.log('GEZONDER:', a.slice(0, 300));
  t.ok(/hazelnootpasta's/.test(a), 'soort genoemd bij de gezondere keuzes');
  t.ok(/★ 1 keuze is gezonder én goedkoper per kilo/.test(a), 'telling ★');
  t.ok(a.indexOf('Hazelnootpasta zonder palmolie') >= 0 && a.indexOf('Hazelnootpasta zonder palmolie') < a.indexOf('Biologische notenpasta'), 'gezonder én goedkoper bovenaan');
  t.ok((a.match(/★ ook goedkoper/g) || []).length === 1, 'alleen de goedkopere krijgt ★');
  // taxonomie niet bereikbaar: geen categorieblok, verder alles gewoon
  const d = mk({ taxDown: true });
  await d.scan('8000500310427'); await d.wait(500);
  d.ok(d.mk('house').innerHTML === '' && /€ 3,19/.test(d.strip(d.mk('prices').innerHTML)), 'zonder soortnaam: geen blok, prijzen gewoon');
})();
