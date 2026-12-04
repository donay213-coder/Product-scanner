// Aanbiedingen voor jouw boodschappen: vaste boodschappen en lijstje tegen de folders van deze week.
const setup = require('./harness');
const day = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
const W = { shops: {
  ah: { ok: true, validFrom: day(-1), validUntil: day(3), offers: [{ product: 'Calvé pindakaas', price: 2.49, normalPrice: 3.49, deal: '1+1 gratis' }, { product: 'Hagelslag puur', price: 1.99 }] },
  jumbo: { ok: true, name: 'Jumbo', validFrom: day(-1), validUntil: day(3), offers: [{ product: 'Calvé pindakaas', price: 2.39, deal: '25% korting' }] },
} };
const routes = (u, r) => { if (u.includes('folder_scraper')) return r(JSON.parse(JSON.stringify(W))); };
const base = () => ({
  hist: JSON.stringify([{ code: '1', name: 'Oud' }]),
  favs: JSON.stringify([{ code: '8711200428953', name: 'Calvé Pindakaas 350 g', price: 3.49, p0: 3.49, shop: 'Albert Heijn' }]),
  lists: JSON.stringify({ Jumbo: [{ id: 'a', ean: '', name: 'Hagelslag puur', price: 2.1, qty: 1, done: false, pm: {} }, { id: 'b', ean: '', name: 'Halfvolle melk', price: 1.1, qty: 1, done: false, pm: {} }] }),
  listShop: '"Jumbo"',
});
(async () => {
  const X = { AbortSignal: { timeout: () => undefined } };
  const t = setup({ routes, ls: base(), extra: X });
  await t.wait(2500);
  const d = t.strip(t.mk('deals').innerHTML);
  t.ok(t.mk('dealWrap').hidden === false, 'scanscherm: "Deze week in de aanbieding"');
  t.ok(/Calvé Pindakaas 350 g/.test(d) && /Jumbo/.test(d) && /25% korting/.test(d) && d.indexOf('Jumbo') < d.indexOf('Albert Heijn'), 'vaste boodschap: goedkoopste aanbieding eerst: ' + d);
  t.ok(/Hagelslag puur/.test(d) && /1,99/.test(d), 'ook wat op je lijstje staat');
  t.ok(!/Halfvolle melk/.test(d), 'alleen wat echt in de folder staat');
  t.ok(/t\/m/.test(d), 'tot wanneer');
  const li = t.strip(t.mk('listItems').innerHTML);
  t.ok(/In de folder bij Albert Heijn/.test(li), 'op het lijstje: "In de folder bij …" bij het item: ' + li.slice(0, 200));
  t.click('deals', { dk: 'c:8711200428953' }); await t.wait(200);
  t.ok(/8711200428953/.test(t.strip(t.mk('prod').innerHTML)), 'tik: product open');

  const u = setup({ routes, ls: { ...base(), myShops: JSON.stringify(['Jumbo']) }, extra: X });
  await u.wait(2500);
  const e = u.strip(u.mk('deals').innerHTML);
  u.ok(/Calvé/.test(e) && !/Albert Heijn/.test(e) && !/Hagelslag/.test(e), 'met Mijn winkels: alleen aanbiedingen bij jouw winkels: ' + e);

  const v = setup({ routes: () => null, ls: base(), extra: X });
  await v.wait(2500);
  v.ok(v.mk('dealWrap').hidden === true, 'geen folders bereikbaar: geen blok');
})().catch((e) => { console.error(e); process.exitCode = 1; });
