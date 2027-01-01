// Een product dat precies zo bij geen winkel ligt (blikje van 355 ml): de maten die er wel zijn staan meteen in beeld, met prijs.
const setup = require('./harness');
const P = (n, p, s) => ({ n, l: 'x', p, s });
const cjb = [
  { n: 'ah', d: [P('Red Bull Energy drink', 1.75, '250 ml'), P('Red Bull Energy drink 4-pack', 6.69, '4 x 250 ml'), P('Red Bull Energy drink suikervrij', 1.75, '250 ml')] },
  { n: 'dirk', d: [P('Red Bull Energy drink', 1.69, '250 ml'), P('Red Bull Energy drink watermeloen', 1.65, '250 ml')] },
];
const EAN = '90162602', GEWOON = '90162565';
const prod = (q, n) => ({ status: 1, product: { product_name: n, brands: 'Red Bull', quantity: q } });
const routes = (u, r) => {
  if (setup.isKw(u)) return r(setup.kw(cjb, u));
  if (u.includes('/api/v2/product/' + EAN)) return r(prod('355ml', 'Red Bull'));
  if (u.includes('/api/v2/product/' + GEWOON)) return r(prod('250 ml', 'Red Bull Energy drink'));
  if (u.includes('prices.openfoodfacts')) return r({ items: [] });
  return r({ hits: [], products: [], items: [], docs: [], count: 0 });
};
(async () => {
  const t = setup({ routes, ls: { introDone: 'true' } }), { mk, ok, strip, wait } = t, txt = (id) => strip(mk(id).innerHTML);
  await wait(30); await t.scan(EAN); await wait(300);
  const h = mk('prices').innerHTML, o = txt('prices'); console.log('355 ml:', o.slice(0, 300));
  ok(/Precies dit product vinden we bij geen enkele winkel/.test(o), 'eerlijk: precies dit product is er niet');
  ok(/Red Bull Energy drink/.test(o) && /25 cl · Dirk vanaf € 1,69 2 winkels/.test(o), 'de gewone maat staat er meteen, met de goedkoopste winkel');
  ok(o.indexOf('1,69') < o.indexOf('6,69') && /watermeloen/.test(o), 'daarna grotere verpakkingen en andere smaken');
  const q = (h.match(/data-sq="(Red Bull Energy drink 25[^"]+)"/) || [])[1]; t.click('prices', { sq: q }); await wait(500);
  ok(/is het goedkoopst/.test(txt('best')) && /1,69/.test(txt('best')), 'tikken opent die maat met alle winkels: ' + q);
  await t.scan(GEWOON); await wait(300);
  ok(!/geen enkele winkel/.test(txt('prices')) && !/data-sq/.test(mk('prices').innerHTML), 'wel een prijs: gewoon de winkels, zonder dit blok');
})().catch((e) => { console.error(e); process.exitCode = 1; });
