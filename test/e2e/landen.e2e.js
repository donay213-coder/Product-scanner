// Prijzen uit: standaard alleen je eigen land; bij Over deze prijzen (productscherm) kies je "Alle landen". Prijzen uit het buitenland
// staan nooit tussen de winkels van hier, maar apart onder "Andere landen".
const setup = require('./harness');
const CODE = '8712345678906';
const P = (shop, city, land, cc, price) => ({ price, currency: 'EUR', date: '2026-11-28', location: { osm_name: shop, osm_address_city: city, osm_address_country: land, osm_address_country_code: cc } });
const routes = (u, r) => {
  if (u.includes(`/api/v2/product/${CODE}`)) return r({ status: 1, product: { product_name: 'Hagelslag puur', brands: 'De Ruijter', quantity: '400 g', states_tags: [] } });
  if (u.includes('prices.openfoodfacts.org/api/v1/prices')) return r({ items: [P('Esselunga', 'Milano', 'Italia', 'IT', 1.59), P('Lidl', 'Kleve', 'Deutschland', 'DE', 1.79), P('Jumbo', 'Utrecht', 'Nederland', 'NL', 2.49)] });
};
(async () => {
  const t = setup({ routes, ls: { introDone: 'true', lists: JSON.stringify({}) } });
  await t.scan(CODE); await t.wait(300);
  let best = t.strip(t.mk('best').innerHTML), pr = t.strip(t.mk('prices').innerHTML);
  t.ok(/Jumbo is het goedkoopst/.test(best) && /€ 2,49/.test(best), 'standaard: alleen Nederland, Jumbo het goedkoopst: ' + best.slice(0, 80));
  t.ok(!/Esselunga|Kleve/.test(pr), 'geen buitenlandse prijzen tussen de winkels: ' + pr);
  const hint = t.mk('scopeHint');
  t.ok(hint.hidden === false && /Alleen prijzen uit Nederland: 2 prijzen uit het buitenland verborgen/.test(hint.textContent) && /Over deze prijzen/.test(hint.textContent) && !/data-scope/.test(t.mk('prices').innerHTML), 'regel: verborgen, aan te zetten bij Over deze prijzen (geen knop hier): ' + hint.textContent);
  t.ok(t.mk('border').hidden === true, 'geen buurlanden');
  const sp = t.mk('scopePick').innerHTML;
  t.ok(/data-scope="home" aria-pressed="true">Alleen Nederland/.test(sp) && /data-scope="all" aria-pressed="false">Alle landen/.test(sp), 'knop bij Over deze prijzen: Alleen Nederland gekozen');
  // Op je lijstje: alleen prijzen van hier
  t.click('best', { add: '0' });
  const it = (JSON.parse(t.ls.lists)[''] || [])[0];
  t.ok(it && JSON.stringify(it.pm) === '{"Jumbo":2.49}', 'op je lijstje alleen met prijzen van hier: ' + JSON.stringify(it && it.pm));
  // Alle landen
  t.fire('scopePick', 'click', { target: { dataset: { scope: 'all' }, closest: () => null } }); await t.wait(20);
  best = t.strip(t.mk('best').innerHTML); pr = t.strip(t.mk('prices').innerHTML);
  const b = t.strip(t.mk('border').innerHTML);
  t.ok(t.ls.priceScope === '"all"' && /data-scope="all" aria-pressed="true"/.test(t.mk('scopePick').innerHTML), 'Alle landen gekozen en bewaard');
  t.ok(/Jumbo is het goedkoopst/.test(best) && !/Esselunga|Kleve/.test(pr) && t.mk('scopeHint').hidden === true, 'nog steeds niet tussen de winkels van hier');
  t.ok(t.mk('border').hidden === false && /Andere landen/.test(b) && /Italië Esselunga, Milano[^€]*€ 1,59/.test(b) && /Duitsland Lidl, Kleve[^€]*€ 1,79/.test(b), 'apart onder Andere landen, ook Italië: ' + b.slice(0, 160));
  // Duitsland als land: alleen Duitsland
  const d = setup({ routes, ls: { introDone: 'true', country: '"de"' } });
  await d.scan(CODE); await d.wait(300);
  const dp = d.strip(d.mk('prices').innerHTML);
  d.ok(/Lidl/.test(dp) && /Kleve/.test(dp) && !/Utrecht|Esselunga/.test(dp), 'Duitsland: alleen Duitse prijzen: ' + dp.slice(0, 160));
  d.ok(/data-scope="home" aria-pressed="true">Alleen Duitsland/.test(d.mk('scopePick').innerHTML), 'knop heet Alleen Duitsland');
})().catch((e) => { console.error(e); process.exitCode = 1; });
