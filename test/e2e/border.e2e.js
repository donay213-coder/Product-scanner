// Andere landen (bij Meer opties: Alle landen) bij een gescand product: laagste prijs per land naast je eigen land.
const setup = require('./harness');
const CODE = '5449000214911';
const OP = (shop, city, cc, country, price, date = '2026-11-20') => ({ price, currency: 'EUR', date, location: { osm_name: shop, osm_address_city: city, osm_address_country: country, osm_address_country_code: cc } });
const mk = (op) => (u, r) => {
  if (u.includes(`/api/v2/product/${CODE}.json`)) return r({ status: 1, product: { product_name: 'Coca-Cola Zero', brands: 'Coca-Cola', quantity: '1,5 l', lang: 'nl', categories_tags: ['en:beverages'] } });
  if (u.includes('cdn.jsdelivr.net/gh/supermarkt')) return r([{ n: 'jumbo', d: [{ n: 'Coca-Cola Zero', l: 'j1', p: 1.19, s: '1,5 l' }] }]);
  if (u.startsWith('https://search.openfoodfacts.org/')) return r({ hits: [] });
  if (u.includes('prices.openfoodfacts.org/api/v1/prices?product_code=')) return r({ items: op });
  if (u.includes('prices.openfoodfacts')) return r({ items: [] });
};
const OLD = { hist: JSON.stringify([{ code: '1', name: 'Oud' }]), priceScope: '"all"' };
const FOREIGN = [OP('REWE', 'Aachen', 'DE', 'Deutschland', 0.99), OP('Delhaize', 'Gent', 'BE', 'België', 1.49), OP('Kaufland', 'Köln', 'DE', 'Deutschland', 0.5, '2024-01-01')];
(async () => {
  const t = setup({ routes: mk(FOREIGN), ls: { ...OLD }, clock: { t: new Date('2026-12-04T12:00:00Z').getTime() } });
  await t.scan(CODE); await t.wait(400);
  const b = t.strip(t.mk('border').innerHTML).replace(/ /g, ' ');
  t.ok(t.mk('border').hidden === false && /Andere landen/.test(b), 'blok Andere landen zichtbaar');
  t.ok(/Duitsland .*€ 0,99 € 0,20 goedkoper/.test(b) && /REWE, Aachen/.test(b), 'Duitsland goedkoper: ' + b);
  t.ok(/België .*€ 1,49 € 0,30 duurder/.test(b), 'België duurder');
  t.ok(/Nederland: € 1,19 bij Jumbo/.test(b), 'vergeleken met Nederland');
  t.ok(!/0,50/.test(b), 'prijs van bijna drie jaar oud telt niet');
  // vanuit Duitsland: Nederland is het buurland
  const d = setup({ routes: mk(FOREIGN), ls: { ...OLD, country: '"de"' }, clock: { t: new Date('2026-12-04T12:00:00Z').getTime() } });
  await d.scan(CODE); await d.wait(400);
  const db = d.strip(d.mk('border').innerHTML).replace(/ /g, ' ');
  d.ok(/Nederland .*€ 1,19 € 0,20 duurder/.test(db) && /Duitsland: € 0,99 bij REWE/.test(db), 'vanuit Duitsland: ' + db);
  // geen buitenlandse prijzen: niets
  const n = setup({ routes: mk([]), ls: { ...OLD } });
  await n.scan(CODE); await n.wait(400);
  n.ok(n.mk('border').hidden === true && !n.mk('border').innerHTML, 'zonder prijzen uit andere landen geen blok');
})().catch((e) => { console.error(e); process.exitCode = 1; });
