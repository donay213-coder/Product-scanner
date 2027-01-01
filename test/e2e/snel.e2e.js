// Snel in beeld: de winkelprijzen wachten niet op trage bronnen, en wat later komt vult zich aan.
const setup = require('./harness');
const P = (n, p, s) => ({ n, l: 'x', p, s });
const cjb = [{ n: 'ah', d: [P('Calvé Pindakaas', 3.19, '650 g'), P('AH Pindakaas', 2.19, '600 g')] }, { n: 'dirk', d: [P('Calvé Pindakaas', 2.99, '650 g')] }];
const na = (ms, x) => new Promise((ok) => setTimeout(() => ok(x), ms));
const TRAAG = 1800, EAN = '8710908000017';
const routes = (u, r) => {
  if (setup.isKw(u)) return r(setup.kw(cjb, u));
  if (u.includes('/api/v2/product/' + EAN)) return na(150, r({ status: 1, product: { product_name: 'Pindakaas', brands: 'Calvé', quantity: '650 g' } }));
  if (u.includes('prices.openfoodfacts')) return na(TRAAG, r({ items: [{ price: 2.5, currency: 'EUR', date: '2026-12-30', location: { osm_name: 'Dorpswinkel', osm_address_city: 'Ede', osm_address_country: 'Nederland', osm_address_country_code: 'NL' } }] }));
  return na(TRAAG, r({ hits: [], products: [], items: [], docs: [], count: 0 }));
};
(async () => {
  const t = setup({ routes, ls: { introDone: 'true' } }), { mk, ok, strip, wait } = t, txt = (id) => strip(mk(id).innerHTML);
  await wait(30);
  // Scannen: eerst de naam, dan de winkelprijzen, dan de trage bron erbij
  mk('eanInput').value = EAN; t.submit('eanForm');
  await wait(190); ok(/Pindakaas/.test(txt('prod')), 'scan: de naam staat er al: ' + txt('prod').slice(0, 80));
  await wait(1300); ok(/2,99/.test(txt('best')) && !/Dorpswinkel/.test(txt('best') + txt('prices')), 'scan: winkelprijzen zonder op de trage bron te wachten: ' + txt('best').slice(0, 80));
  await wait(900); ok(/Dorpswinkel/.test(txt('best') + txt('prices')) && /2,50/.test(txt('best')), 'scan: de trage prijs komt erbij en is nu de goedkoopste: ' + txt('best').slice(0, 80));
  // Tabblad Zoeken
  t.click('zoekMore'); mk('zoekInput').value = 'pindakaas'; t.submit('zoekForm'); await wait(500);
  ok(/Calvé Pindakaas/.test(txt('zoekOut')) && /2,99/.test(txt('zoekOut')), 'zoeken: prijzen meteen in beeld'); ok(/productdatabases…/.test(txt('zoekOut')), 'en je ziet dat hij nog bezig is');
  await wait(3800); ok(/Calvé Pindakaas/.test(txt('zoekOut')) && !/productdatabases…/.test(txt('zoekOut')), 'daarna is hij klaar');
  // Snel iets anders openen: het late antwoord van de eerste scan mag dat niet overschrijven
  t.click('tabScan'); mk('eanInput').value = EAN; t.submit('eanForm'); await wait(20);
  mk('eanInput').value = 'ah pindakaas'; t.click('searchOut', { sq: 'AH Pindakaas 600 g' }); await wait(3500);
  ok(/AH Pindakaas/.test(txt('prod')) && /2,19/.test(txt('best')), 'het laatst geopende product blijft staan: ' + txt('prod').slice(0, 60));
})().catch((e) => { console.error(e); process.exitCode = 1; });
