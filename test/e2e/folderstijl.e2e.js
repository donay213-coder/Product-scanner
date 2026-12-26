// Folder-stijl: de goedkoopste prijs staat in een rode sticker. Een lange prijs (vanaf € 10,00) krijgt een kleinere letter,
// zodat hij niet buiten de sticker valt.
const setup = require('./harness');
const cjb = (p) => [{ n: 'dirk', d: [{ n: 'Calvé Pindakaas', l: 'a', p, s: '650 g' }] }, { n: 'jumbo', d: [{ n: 'Calvé Pindakaas', l: 'b', p: p + 0.5, s: '650 g' }] }];
const run = async (price) => {
  const routes = (u, r) => {
    if (u.includes('world.openfoodfacts')) return r({ status: 1, product: { product_name: 'Pindakaas', brands: 'Calvé', quantity: '650 g' } });
    if (u.includes('cdn.jsdelivr.net/gh/supermarkt') || u.includes('checkjebon')) return r(cjb(price));
  };
  const t = setup({ routes, ls: { introDone: 'true' }, extra: { AbortSignal: { timeout: () => undefined } } });
  await t.wait(30);
  await t.scan('8712100000000'); await t.wait(300);
  return { t, html: t.mk('best').innerHTML };
};
(async () => {
  const short = await run(3.39);
  short.t.ok(/class="big">€\s3,39</.test(short.html), 'korte prijs: gewone sticker ' + short.html.slice(0, 200));
  const long = await run(12.49);
  long.t.ok(/class="big long">€\s12,49</.test(long.html), 'lange prijs: kleinere letter in de sticker ' + long.html.slice(0, 200));
})().catch((e) => { console.error(e); process.exitCode = 1; });
