// Duitse winkels: kiesbaar bij Mijn winkels en lijstjes, met zoekknoppen naar hun eigen site als je ze kiest.
const setup = require('./harness');
const CODE = '8711200428953';
const routes = (u, r) => {
  if (u.includes(`/api/v2/product/${CODE}.json`)) return r({ status: 1, product: { product_name: 'Pindakaas', brands: 'Calvé', quantity: '350 g', lang: 'nl' } });
  if (u.includes('cdn.jsdelivr.net/gh/supermarkt')) return r([{ n: 'ah', d: [{ n: 'Calvé Pindakaas', l: 'a', p: 3.49, s: '350 g' }] }]);
  if (u.startsWith('https://search.openfoodfacts.org/')) return r({ hits: [] });
};
(async () => {
  const OLD = { hist: JSON.stringify([{ code: '1', name: 'Oud' }]) };
  const t = setup({ routes, ls: { ...OLD } });
  await t.wait(50);
  const ms = t.mk('myShops').innerHTML;
  t.ok(/Duitsland/.test(ms) && /data-shop="REWE"/.test(ms) && /data-shop="Aldi Süd"/.test(ms) && ms.indexOf('REWE') > ms.indexOf('Duitsland'), 'Mijn winkels: aparte groep Duitsland');
  t.ok(/REWE/.test(t.mk('listShop').innerHTML) && /label="Duitsland"/.test(t.mk('listShop').innerHTML), 'lijstjes: groep Duitsland');
  t.ok(/label="Duitsland"/.test(t.mk('shop').innerHTML), 'eigen prijs invoeren kan ook bij Duitse winkels');
  await t.scan(CODE); await t.wait(400);
  t.ok(!/site%3Arewe\.de/.test(t.mk('otherTop').innerHTML), 'zonder Duitse winkels gekozen: geen Duitse knoppen');
  t.click('myShops', { shop: 'REWE' }); t.click('myShops', { shop: 'dm' }); await t.wait(100);
  const ot = t.mk('otherTop').innerHTML;
  t.ok(t.mk('otherCard').hidden === false && /site%3Arewe\.de/.test(ot) && /site%3Adm\.de/.test(ot) && /REWE ↗/.test(t.strip(ot)), 'met Duitse winkels: zoekknoppen naar hun site: ' + t.strip(ot).slice(0, 120));
  t.ok(/Albert Heijn/.test(t.strip(t.mk('best').innerHTML)), 'geen prijs bij jouw (Duitse) winkels: gewoon de goedkoopste bekende');
  t.ok(!/Gamma|Praxis/.test(ot), 'bij een levensmiddel met prijzen: geen bouwmarkten tussen de Duitse knoppen');
})().catch((e) => { console.error(e); process.exitCode = 1; });
