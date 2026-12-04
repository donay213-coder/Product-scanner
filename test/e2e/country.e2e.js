// Duitsland-stand: één instelling. Duitse winkels en Duitse prijzen (Open Prices) tellen als de jouwe, Pfand, lijstjes bij een Duitse winkel.
const setup = require('./harness');
const CODE = '5449000214911';
const OP = (shop, city, cc, country, price) => ({ price, currency: 'EUR', date: '2026-11-20', location: { osm_name: shop, osm_address_city: city, osm_address_country: country, osm_address_country_code: cc } });
const routes = (u, r) => {
  if (u.includes(`/api/v2/product/${CODE}.json`)) return r({ status: 1, product: { product_name: 'Coca-Cola Zero', brands: 'Coca-Cola', quantity: '1,5 l', lang: 'nl', categories_tags: ['en:beverages', 'en:sodas'], packaging_tags: ['en:bottle', 'en:plastic'] } });
  if (u.includes('cdn.jsdelivr.net/gh/supermarkt')) return r([{ n: 'jumbo', d: [{ n: 'Coca-Cola Zero', l: 'j1', p: 1.19, s: '1,5 l' }] }]);
  if (u.startsWith('https://search.openfoodfacts.org/')) return r({ hits: [] });
  if (u.includes('prices.openfoodfacts.org/api/v1/prices?product_code=')) return r({ items: [OP('REWE', 'Berlin', 'DE', 'Deutschland', 1.69), OP('Carrefour', 'Lille', 'FR', 'France', 0.99)] });
  if (u.includes('prices.openfoodfacts')) return r({ items: [] });
};
const OLD = { hist: JSON.stringify([{ code: '1', name: 'Oud' }]) };
(async () => {
  // 1. standaard Nederland: alleen prijzen uit Nederland (Carrefour in Frankrijk telt niet mee)
  const n = setup({ routes, ls: { ...OLD } });
  await n.scan(CODE); await n.wait(400);
  const nb = n.strip(n.mk('best').innerHTML);
  n.ok(/Hier het goedkoopst Jumbo/.test(nb) && !/Carrefour/.test(n.mk('prices').innerHTML) && !/Pfand/.test(nb), 'Nederland: goedkoopste in Nederland, geen Pfand: ' + nb.slice(0, 80));
  n.ok(/data-country="nl"[^>]*aria-pressed="true"/.test(n.mk('countryPick').innerHTML), 'keuze Land staat op Nederland');
  // 2. kiezen in Meer
  n.click('countryPick', { country: 'de' }); await n.wait(20);
  n.ok(n.ls.country === '"de"' && /data-country="de"[^>]*aria-pressed="true"/.test(n.mk('countryPick').innerHTML), 'Duitsland gekozen en bewaard');
  n.ok(/Pfand/.test(n.mk('countryNote').textContent) && /Andere winkels/.test(n.mk('countryNote').textContent), 'uitleg: ' + n.mk('countryNote').textContent);
  // 3. Duitsland-stand: alleen Duitse prijzen (Nederland en Frankrijk verborgen, aan te zetten bij Meer opties), Pfand, Duitse zoekknoppen
  const d = setup({ routes, ls: { ...OLD, country: '"de"' } });
  await d.scan(CODE); await d.wait(400);
  const db = d.strip(d.mk('best').innerHTML).replace(/ /g, ' ');
  d.ok(/Bij jouw winkels het goedkoopst REWE/.test(db) && /€ 1,69/.test(db), 'goedkoopst bij jouw (Duitse) winkels: REWE: ' + db.slice(0, 100));
  d.ok(/€ 0,25 Pfand/.test(db), 'Pfand bij een Duitse winkel: ' + db);
  const dp = d.mk('prices').innerHTML;
  d.ok(/REWE/.test(dp) && !/Jumbo|Carrefour/.test(dp) && /Alleen prijzen uit Duitsland: 2 prijzen uit het buitenland verborgen/.test(d.mk('scopeHint').textContent), 'Jumbo en Carrefour verborgen: ' + d.strip(dp).slice(0, 160));
  d.ok(/google\.de\/search\?q=[^"]*site%3Arewe\.de/.test(d.mk('chips').innerHTML), 'zoekknop naar REWE');
  // 4. lijstje: geen winkel vooraf gekozen (die kies je bij je lijstje), Duitsland bovenaan de keuzelijst
  d.ok(d.mk('listShop').value === '', 'nog geen winkel gekozen');
  const opts = d.mk('listShop').innerHTML;
  d.ok(opts.indexOf('label="Duitsland"') >= 0 && opts.indexOf('label="Duitsland"') < opts.indexOf('label="Supermarkten en drogisten"'), 'Duitsland bovenaan de winkelkeuze');
  d.ok(/alle Duitse winkels/.test(d.mk('myShopsSum').textContent), 'Mijn winkels zonder keuze: ' + d.mk('myShopsSum').textContent);
  // 5. zelf gekozen winkels gaan voor
  const e = setup({ routes, ls: { ...OLD, country: '"de"', myShops: JSON.stringify(['Jumbo']) } });
  await e.scan(CODE); await e.wait(400);
  e.ok(/Bij jouw winkels het goedkoopst Jumbo/.test(e.strip(e.mk('best').innerHTML)), 'eigen keuze (Jumbo) blijft gelden: ' + e.strip(e.mk('best').innerHTML).slice(0, 80));
})().catch((e) => { console.error(e); process.exitCode = 1; });
