// "Zoek bij de winkel" bij een product zonder prijzen: is het eten of drinken (zoals Red Bull), dan eerst supermarkten
// en drogisterijen, bouwmarkten onder "Meer winkels". Bij een boormachine blijven de bouwmarkten vooraan.
const setup = require('./harness');
const routes = (u, r) => {
  if (u.includes('cdn.jsdelivr.net')) return r([{ n: 'ah', d: [{ n: 'Halfvolle melk', l: 'x', p: 1.15, s: '1 l' }] }]);
  if (u.startsWith('https://search.openfoodfacts.org/')) return r({ hits: [] });
  if (u.includes('/cgi/search.pl')) return r({ count: 0, products: [] });
  if (u.includes('prices.openfoodfacts')) return r({ items: [] });
};
const open = async (t, q) => { t.click('searchOut', { q }); await t.wait(500); return t.mk('otherTop').innerHTML; };
(async () => {
  const t = setup({ routes, ls: { introDone: 'true' } });
  await t.wait(30);
  let h = await open(t, 'Red Bull Pistache Berry');
  const before = h.split('<details')[0], more = h.split('<details')[1] || '';
  t.ok(t.mk('otherCard').hidden === false, 'kaart "Zoek bij de winkel" staat er');
  t.ok(/Albert Heijn ↗/.test(before) && /Jumbo ↗/.test(before) && /Kruidvat ↗/.test(before), 'drinken: supermarkten en drogisterijen vooraan: ' + t.strip(before).slice(0, 160));
  t.ok(!/Gamma ↗/.test(before) && /Gamma ↗/.test(more), 'bouwmarkten blijven, onder "Meer winkels"');
  t.ok(before.indexOf('Albert Heijn') < before.indexOf('Kruidvat'), 'eerst supermarkten, dan drogisterijen');

  h = await open(t, 'Bosch accuboormachine');
  t.ok(/^<a[^>]*>Gamma ↗/.test(h) && !/Albert Heijn ↗/.test(h.split('<details')[0]), 'boormachine: bouwmarkten vooraan, geen supermarkten: ' + t.strip(h).slice(0, 120));
})().catch((e) => { console.error(e); process.exitCode = 1; });
