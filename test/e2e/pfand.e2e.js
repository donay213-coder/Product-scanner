// Duitsland: Pfand (€ 0,25 per wegwerpfles van plastic en per blikje) bij Duitse winkels en als al je winkels Duits zijn.
const setup = require('./harness');
const CODE = '5449000214911';
const routes = (u, r) => {
  if (u.includes(`/api/v2/product/${CODE}.json`)) return r({ status: 1, product: { product_name: 'Apfelschorle', brands: 'Lift', quantity: '1,5 l', lang: 'de', categories_tags: ['en:beverages', 'en:juices'], packaging_tags: ['en:bottle', 'en:plastic'] } });
  if (u.includes('cdn.jsdelivr.net/gh/supermarkt')) return r([{ n: 'ah', d: [{ n: 'Lift Apfelschorle', l: 'a1', p: 1.29, s: '1,5 l' }] }]);
  if (u.startsWith('https://search.openfoodfacts.org/')) return r({ hits: [] });
  if (u.includes('prices.openfoodfacts')) return r({ items: [] });
};
(async () => {
  const OLD = { hist: JSON.stringify([{ code: '1', name: 'Oud' }]) };
  const t = setup({ routes, ls: { ...OLD } });
  await t.scan(CODE); await t.wait(400);
  t.ok(!/statiegeld|Pfand/.test(t.mk('best').innerHTML), 'in Nederland: sap in plastic fles, geen statiegeld');
  const ls = { ...OLD, myShops: JSON.stringify(['REWE', 'Aldi Süd']), lists: JSON.stringify({}), listShop: '"REWE"' };
  const u = setup({ routes, ls });
  await u.scan(CODE); await u.wait(400);
  const b = u.strip(u.mk('best').innerHTML).replace(/ /g, ' ');
  u.ok(/\+ € 0,25 Pfand \(Duitsland\) \(fles\)/.test(b), 'al je winkels Duits: + € 0,25 Pfand, ook voor sap: ' + b);
  u.mk('liName').value = 'Mineralwasser 6 x 1,5 l PET'; u.mk('liPrice').value = ''; u.submit('listAdd'); await u.wait(20);
  const it = JSON.parse(ls.lists).REWE[0];
  u.ok(it.dep && it.dep.country === 'de' && it.dep.total === 1.5, 'op het REWE-lijstje: 6 flessen × € 0,25');
  u.ok(/€ 1,50 Pfand bij/.test(u.strip(u.mk('listNote').textContent).replace(/ /g, ' ')), 'onder het totaal heet het Pfand: ' + u.mk('listNote').textContent);
})().catch((e) => { console.error(e); process.exitCode = 1; });
