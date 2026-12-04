// Statiegeld: bij een blikje of plastic fles frisdrank/water tonen we het bedrag dat er bij de kassa bij komt,
// alleen als het zeker is (verpakking en soort bekend). In het lijstje per product en opgeteld.
const setup = require('./harness');
const CAN = '5449000000996', JUICE = '8710000001236', ROW = '8710000004565';
const cjb = [
  { n: 'ah', d: [{ n: 'Coca-Cola Zero sugar blik', l: 'a1', p: 0.99, s: '330 ml' }, { n: 'AH Appelsap', l: 'a2', p: 1.29, s: '1 l' }, { n: 'Fanta Orange PET fles', l: 'a3', p: 2.19, s: '1,5 l' }] },
  { n: 'jumbo', d: [{ n: 'Coca-Cola Zero blik', l: 'j1', p: 0.95, s: '330 ml' }] },
];
const routes = (u, r) => {
  if (u.includes(`/api/v2/product/${CAN}.json`)) return r({ status: 1, product: { product_name: 'Zero sugar', brands: 'Coca-Cola', quantity: '330 ml', lang: 'nl', categories_tags: ['en:beverages', 'en:carbonated-drinks', 'en:sodas'], packaging_tags: ['en:can', 'en:aluminium'] } });
  if (u.includes(`/api/v2/product/${JUICE}.json`)) return r({ status: 1, product: { product_name: 'Appelsap', brands: 'AH', quantity: '1 l', lang: 'nl', categories_tags: ['en:beverages', 'en:juices'], packaging_tags: ['en:bottle', 'en:plastic'] } });
  if (u.includes(`/api/v2/product/${ROW}.json`)) return r({ status: 1, product: { product_name: 'Fanta Orange', brands: 'Fanta', quantity: '1,5 l', lang: 'nl', categories_tags: ['en:beverages', 'en:sodas'] } });
  if (u.includes('cdn.jsdelivr.net/gh/supermarkt')) return r(JSON.parse(JSON.stringify(cjb)));
  if (u.startsWith('https://search.openfoodfacts.org/')) return r({ hits: [] });
  if (u.includes('prices.openfoodfacts')) return r({ items: [] });
};
(async () => {
  const ls = { hist: JSON.stringify([{ code: '1', name: 'Oud' }]) };
  const t = setup({ routes, ls });
  await t.scan(CAN); await t.wait(400);
  t.ok(t.calls.some((u) => u.includes(CAN) && u.includes('packaging_tags')), 'verpakking wordt opgevraagd bij Open Food Facts');
  let b = t.strip(t.mk('best').innerHTML);
  t.ok(/\+ € 0,15 statiegeld/.test(b) && /blikje/.test(b), 'blikje: + € 0,15 statiegeld bij het goedkoopste: ' + b);
  const i = (t.mk('best').innerHTML.match(/data-add="(\d+)"/) || [])[1];
  t.click('best', { add: i }); await t.wait(20);
  const L = JSON.parse(ls.lists), shop = Object.keys(L)[0], it = L[shop][0];
  t.ok(it.dep && it.dep.each === 0.15 && it.dep.n === 1, 'statiegeld bewaard bij het product op het lijstje');
  t.click('listItems', { act: 'inc', id: it.id }); await t.wait(10);
  t.ok(/\+ € 0,30 statiegeld/.test(t.strip(t.mk('listItems').innerHTML)), 'in het lijstje: statiegeld × aantal');
  t.ok(/€ 0,30 statiegeld/.test(t.strip(t.mk('listNote').textContent)) && /terug/.test(t.strip(t.mk('listNote').textContent)), 'onder het totaal: statiegeld bij de kassa, krijg je terug: ' + t.strip(t.mk('listNote').textContent));
  t.mk('liName').value = 'Cola zero 6 x 330 ml blik'; t.mk('liPrice').value = ''; t.submit('listAdd'); await t.wait(10);
  t.ok(/€ 1,20 statiegeld/.test(t.strip(t.mk('listNote').textContent)), 'zelf getypt product telt mee (0,30 + 0,90): ' + t.strip(t.mk('listNote').textContent));

  await t.scan(JUICE); await t.wait(400);
  t.ok(!/statiegeld/.test(t.mk('best').innerHTML), 'sap in plastic fles: geen statiegeld');

  await t.scan(ROW); await t.wait(400);
  b = t.strip(t.mk('best').innerHTML);
  t.ok(/\+ € 0,25 statiegeld/.test(b) && /grote fles/.test(b), 'verpakking uit de naam bij de supermarkt (PET fles 1,5 l): € 0,25: ' + b);
})().catch((e) => { console.error(e); process.exitCode = 1; });
