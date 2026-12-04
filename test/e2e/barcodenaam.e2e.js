// Zoeken op barcode (tabblad Zoeken): de naam uit Open Food Facts krijgt het merk er niet dubbel voor
// ("Red Bull" + "Red Bull Pistache Berry" is "Red Bull Pistache Berry", niet "Red Bull Red Bull Pistache Berry").
const setup = require('./harness');
const CODE = '9002490000001';
const routes = (u, r) => {
  if (u.includes(`/api/v2/product/${CODE}.json`)) return r({ status: 1, product: { product_name: 'Red Bull Pistache Berry', brands: 'Red Bull' } });
  if (u.includes('/api/v2/product/')) return r({ status: 0 });
  if (u.includes('cdn.jsdelivr.net')) return r([{ n: 'ah', d: [{ n: 'Halfvolle melk', l: 'x', p: 1.15, s: '1 l' }] }]);
  if (u.includes('prices.openfoodfacts')) return r({ items: [] });
};
(async () => {
  const t = setup({ routes, ls: { introDone: 'true' } });
  await t.wait(30);
  t.click('tabZoek'); t.mk('zoekInput').value = CODE; t.submit('zoekForm'); await t.wait(700);
  const o = t.strip(t.mk('zoekOut').innerHTML) + ' ' + t.calls.filter((u) => /zoeken|search|q=/.test(String(u))).join(' ');
  t.ok(/Red Bull Pistache Berry/.test(o), 'naam bij de barcode gevonden: ' + t.strip(t.mk('zoekOut').innerHTML).slice(0, 160));
  t.ok(!/Red Bull Red Bull/i.test(decodeURIComponent(o)), 'merk niet dubbel');
})().catch((e) => { console.error(e); process.exitCode = 1; });
