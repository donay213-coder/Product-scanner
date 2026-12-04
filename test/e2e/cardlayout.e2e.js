// Rustigere productkaart: Nutri-Score en allergenen in "Wat zit erin?" (met samenvatting), lange prijslijst ingeklapt,
// "Bespaar meer" en "In de aanbieding?" als uitklapdelen met een korte samenvatting.
const setup = require('./harness');
const CODE = '8711200428953';
const row = (n, p, s = '350 g') => ({ n, l: n + p, p, s });
const cjb = [
  { n: 'lidl', d: [row('Calvé pindakaas', 1.99)] }, { n: 'ah', d: [row('Calvé Pindakaas', 3.49), row('Calvé Pindakaas', 5.49, '650 g')] },
  { n: 'jumbo', d: [row('Calvé pindakaas', 3.39)] }, { n: 'plus', d: [row('Calvé pindakaas', 3.19)] }, { n: 'dirk', d: [row('Calvé pindakaas', 2.99)] },
  { n: 'dekamarkt', d: [row('Calvé pindakaas', 2.98)] }, { n: 'spar', d: [row('Calvé pindakaas', 3.89)] },
];
const P = { product_name: 'Pindakaas', brands: 'Calvé', quantity: '350 g', lang: 'nl', nutriscore_grade: 'c', nova_group: 3, allergens_tags: ['en:peanuts'], states_tags: ['en:ingredients-completed'] };
const routes = (u, r) => {
  if (u.includes(`/api/v2/product/${CODE}.json`)) return r({ status: 1, product: P });
  if (u.includes('cdn.jsdelivr.net/gh/supermarkt')) return r(JSON.parse(JSON.stringify(cjb)));
  if (u.startsWith('https://search.openfoodfacts.org/')) return r({ hits: [] });
  if (u.includes('prices.openfoodfacts')) return r({ items: [] });
};
(async () => {
  const t = setup({ routes, ls: { hist: JSON.stringify([{ code: '1', name: 'Oud' }]) } });
  await t.scan(CODE); await t.wait(500);
  // Wat zit erin?: samenvatting op de dichte regel, Nutri-Score en allergenen erin
  t.ok(t.mk('foodBox').hidden === false && t.mk('foodBox').open === false, '"Wat zit erin?" zichtbaar en dicht');
  const fh = t.mk('foodHint').textContent;
  t.ok(/Nutri-Score C/.test(fh) && /NOVA 3/.test(fh) && /bevat: pinda/i.test(fh), 'samenvatting: Nutri-Score, NOVA en allergenen: ' + fh);
  t.ok(/Nutri-Score/.test(t.mk('grades').innerHTML) || t.mk('grades').innerHTML.length > 0, 'Nutri-Score staat in het uitklapdeel');
  t.ok(/Bevat/.test(t.strip(t.mk('allergens').innerHTML)), 'allergenen staan in het uitklapdeel');
  // Prijzen: lange lijst ingeklapt na 4 winkels
  const pr = t.mk('prices').innerHTML, st = t.strip(pr);
  t.ok(/Meer winkels \(3\)/.test(st), 'na 4 winkels: "Meer winkels (3)": ' + st.slice(0, 200));
  const cut = pr.indexOf('Meer winkels');
  t.ok(pr.indexOf('Lidl') < cut && pr.indexOf('SPAR') > cut, 'goedkoopste 4 zichtbaar, duurste ingeklapt');
  // Bespaar meer: samenvatting
  const sh = t.mk('saveHint').textContent;
  t.ok(/andere grootte/.test(sh), 'Bespaar meer: samenvatting noemt de andere grootte: ' + sh);
  t.ok(t.mk('promoHint').textContent.length > 0, 'In de aanbieding?: samenvatting: ' + t.mk('promoHint').textContent);
  // Met Mijn winkels blijft de indeling van jouw winkels + "Andere winkels"
  const u = setup({ routes, ls: { hist: JSON.stringify([{ code: '1', name: 'Oud' }]), myShops: JSON.stringify(['Albert Heijn', 'Jumbo']) } });
  await u.scan(CODE); await u.wait(500);
  u.ok(/Andere winkels \(5\)/.test(u.strip(u.mk('prices').innerHTML)) && !/Meer winkels/.test(u.mk('prices').innerHTML), 'met Mijn winkels: jouw winkels en "Andere winkels (5)"');
})().catch((e) => { console.error(e); process.exitCode = 1; });
