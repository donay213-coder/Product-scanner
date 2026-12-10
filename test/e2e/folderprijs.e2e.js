// Folderprijzen tellen mee als prijs: Aldi (niet in de supermarktprijzen) staat erbij met "folderprijs t/m …";
// bij een winkel die al een prijs heeft, telt de folder alleen als die goedkoper is.
const setup = require('./harness');
const fs = require('fs'), path = require('path');
const cjb = JSON.parse(fs.readFileSync(path.join(__dirname, '../fixtures/fake.json'), 'utf8'));
const day = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
const W = { shops: {
  aldi: { ok: true, name: 'Aldi', validFrom: day(-1), validUntil: day(3), offers: [{ product: 'Calvé Pindakaas', size: '650 g', price: 2.79, normalPrice: 3.29 }, { product: 'Calvé pindakaas of hagelslag', size: '650 g', price: 1.5 }] },
  jumbo: { ok: true, name: 'Jumbo', validFrom: day(-1), validUntil: day(3), offers: [{ product: 'Calvé Pindakaas', size: '650 g', price: 2.59, deal: '25% korting' }] },
} };
const routes = (u, r) => {
  if (u.includes('folder_scraper')) return r(JSON.parse(JSON.stringify(W)));
  if (u.includes('world.openfoodfacts')) return r({ status: 1, product: { product_name: 'Pindakaas', brands: 'Calvé', quantity: '650 g' } });
  if (u.includes('prices.openfoodfacts')) return r({ items: [] });
  if (u.includes('cdn.jsdelivr.net/gh/supermarkt') || u.includes('checkjebon')) return r(JSON.parse(JSON.stringify(cjb)));
};
(async () => {
  const t = setup({ routes, ls: { introDone: 'true' }, extra: { AbortSignal: { timeout: () => undefined } } });
  const { mk, ok, strip, scan, wait } = t;
  await wait(30);
  await scan('8712100000000'); await wait(300);
  const p = strip(mk('prices').innerHTML);
  ok(/Aldi\s*Folder\s*aanbieding/.test(p) && /folderprijs t\/m/.test(p) && /€ 2,79/.test(p), 'Aldi met folderprijs: ' + p.slice(0, 260));
  ok(!/1,50/.test(p), 'keuze-aanbieding ("pindakaas of hagelslag") telt niet');
  ok(/Jumbo\s*aanbieding/.test(p) && /€ 2,59/.test(p) && /van € 3,09/.test(p), 'Jumbo: folder goedkoper dan de gewone prijs → folderprijs, "van € 3,09"');
  ok(/€ 2,59/.test(strip(mk('best').innerHTML)), 'goedkoopste is nu de folderprijs bij Jumbo');
})().catch((e) => { console.error(e); process.exitCode = 1; });
