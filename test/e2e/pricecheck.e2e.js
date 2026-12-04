// "Is dit een goede prijs?" bij het goedkoopste, uit het prijsverloop van die winkel (27 metingen, afgelopen jaar).
const setup = require('./harness');
const H = require('../../lib/history');
const cjb = [{ n: 'jumbo', d: [{ n: 'Coca-Cola Original Taste 330 ml', l: 'j1', p: 0.79, s: '330 ml' }] }, { n: 'ah', d: [{ n: 'Coca-Cola Original Taste', l: 'a1', p: 1.05, s: '330 ml' }] }];
const dates = Array.from({ length: 27 }, (_, i) => new Date(Date.UTC(2025, 11, 2) + i * 14 * 864e5).toISOString().slice(0, 10));
const META = { v: 1, dates, shards: 256, stepDays: 14, updated: '2026-12-01T04:41:00Z', products: 2 };
const mk = (jumbo, now) => {
  const SH = {};
  for (const [k, a] of [['jumbo|j1', jumbo], ['ah|a1', Array(27).fill(105)]]) (SH[H.shardOf(k)] = SH[H.shardOf(k)] || {})[k] = a;
  const data = JSON.parse(JSON.stringify(cjb)); data[0].d[0].p = now;
  return setup({ extra: { CATALOG_BASE: 'https://cat.test/catalogus/' }, routes: (u, r) => {
    if (u.includes('/api/v2/product/5449000000996')) return r({ status: 1, product: { product_name: 'Original Taste', brands: 'Coca-Cola', quantity: '33 cl' } });
    if (u.includes('prices.openfoodfacts')) return r({ items: [] });
    if (u.includes('cdn.jsdelivr.net')) return r(data);
    if (u === 'https://cat.test/prijsverloop/meta.json') return r(META);
    const m = /^https:\/\/cat\.test\/prijsverloop\/s\/([0-9a-f]{2})\.json$/.exec(u);
    if (m) return r(SH[m[1]] || {});
  } });
};
const best = (t) => t.strip(t.mk('best').innerHTML).replace(/ /g, ' ');
(async () => {
  let t = mk([...Array(14).fill(89), ...Array(13).fill(95)], 0.79); await t.scan('5449000000996'); await t.wait(400);
  t.ok(/✓ Laagste prijs in een jaar \(meestal € 0,89\)/.test(best(t)), 'goedkoper dan het hele jaar: ' + best(t));
  t.ok(/class="asub pvv ok"/.test(t.mk('best').innerHTML), 'groen');
  t = mk(Array(27).fill(69), 0.79); await t.scan('5449000000996'); await t.wait(400);
  t.ok(/Nu duurder dan normaal: meestal € 0,69/.test(best(t)) && /pvv hi/.test(t.mk('best').innerHTML), 'meer dan 10% boven normaal: rood: ' + best(t));
  t = mk(Array.from({ length: 27 }, (_, i) => (i % 2 ? 85 : 75)), 0.79); await t.scan('5449000000996'); await t.wait(400);
  t.ok(/Normale prijs: het afgelopen jaar € 0,75 tot € 0,85/.test(best(t)), 'daartussen: normale prijs: ' + best(t));
  t = mk(Array(27).fill(79), 0.79); await t.scan('5449000000996'); await t.wait(400);
  t.ok(/Al een jaar dezelfde prijs/.test(best(t)), 'al een jaar hetzelfde');
})().catch((e) => { console.error(e); process.exitCode = 1; });
