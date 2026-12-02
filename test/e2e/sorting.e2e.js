// Prijzen altijd van laag naar hoog, ook in de zoekresultaten (eerst de best passende kiezen, dan op prijs tonen).
const setup = require('./harness');
const cjb = [{ n: 'lidl', d: [
  { n: 'Boormachine', l: 'b1', p: 59.99, s: 'per stuk' },
  { n: 'Accu-boormachine 20V', l: 'b2', p: 24.99, s: 'per stuk' },
  { n: 'Boormachine accessoireset', l: 'b3', p: 9.99, s: 'per stuk' },
  { n: 'Klopboormachine', l: 'b4', p: 39.99, s: 'per stuk' },
] }];
const CAT = { v: 1, updated: '2026-12-02T04:00:00Z', shard: 2000, shops: ['Praxis', 'Gamma'], items: [
  ['Bosch boormachine GSR 18V', 12900, 0, '3165140123456'], ['Einhell boormachine TC-ID', 4995, 1, '4006825612345'], ['Makita boormachine DF333', 8900, 0, '0088381123456'],
] };
const prices = (html) => [...html.matchAll(/€\s?([\d.]+,\d\d)/g)].map((m) => Number(m[1].replace('.', '').replace(',', '.')));
const up = (a) => a.length > 1 && a.every((x, i) => i === 0 || a[i - 1] <= x);
const t = setup({
  extra: { CATALOG_BASE: 'https://cat.test/' },
  routes: (u, r) => {
    if (u === 'https://cat.test/catalog.json') return r(JSON.parse(JSON.stringify(CAT)));
    if (u.includes('cdn.jsdelivr.net')) return r(JSON.parse(JSON.stringify(cjb)));
    if (u.startsWith('https://search.openfoodfacts.org/')) return r({ hits: [] });
  },
});
(async () => {
  t.mk('eanInput').value = 'boormachine'; t.fire('eanInput', 'input'); await t.wait(600);
  const h = t.mk('searchOut').innerHTML, cut = h.indexOf('In webshops');
  const sup = prices(t.strip(h.slice(0, cut))), web = prices(t.strip(h.slice(cut)));
  t.ok(up(sup), 'supermarkt: van laag naar hoog: ' + sup.join(' · '));
  t.ok(up(web), 'webshops: van laag naar hoog: ' + web.join(' · '));
  t.submit('eanForm'); await t.wait(600);
  const h2 = t.mk('searchOut').innerHTML, c2 = h2.indexOf('In webshops');
  t.ok(up(prices(t.strip(h2.slice(0, c2)))) && up(prices(t.strip(h2.slice(c2, h2.indexOf('Alle voedingsmiddelen'))))), 'na Zoek ook van laag naar hoog');
})();
