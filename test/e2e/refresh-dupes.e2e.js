// Oud lijstje van voor "één lijstje": hetzelfde product bij twee winkels. Verversen vraagt Open Prices één keer en laat de
// prijs bij de andere winkel staan.
const fs = require('fs'), path = require('path');
const setup = require('./harness');
const data = JSON.parse(fs.readFileSync(path.join(__dirname, '../fixtures/fake.json'), 'utf8'));
const H = 3600e3, clock = { t: Date.UTC(2026, 10, 20, 8, 0, 0) };
const old = clock.t - 13 * H, EAN = '8712100000000';
const pinda = (id, price) => ({ id, ean: EAN, name: 'Calvé Pindakaas', qty: 1, done: false, price, pm: { Jumbo: 3.09, 'Albert Heijn': 3.19 }, upd: old, mq: { name: 'Pindakaas', brand: 'Calvé', qty: '650 g' } });
data[1].d[0].p = 2.79; // Jumbo pindakaas 3,09 → 2,79
const routes = (u, r) => {
  if (u.includes('prices.openfoodfacts')) return r({ items: [] });
  if (u.includes('cdn.jsdelivr.net')) return r(JSON.parse(JSON.stringify(data)));
};
(async () => {
  const t = setup({ routes, clock, ls: { introDone: 'true', autoRefresh: 'false', lists: JSON.stringify({ Jumbo: [pinda('j', 3.09)], 'Albert Heijn': [pinda('a', 3.19)] }) } });
  await t.wait(30); t.click('tabList');
  const n0 = t.calls.length;
  t.click('refreshBtn'); await t.wait(600);
  t.ok(t.calls.slice(n0).filter((u) => u.includes('prices.openfoodfacts')).length === 1, 'zelfde barcode bij twee winkels: Open Prices één keer gevraagd');
  const L = JSON.parse(t.ls.lists);
  t.ok(L.Jumbo[0].price === 2.79, 'Jumbo-prijs bijgewerkt naar € 2,79');
  t.ok(L['Albert Heijn'][0].price === 3.19 && L['Albert Heijn'][0].chg === undefined, 'Albert Heijn-prijs ongewijzigd, geen wijzigingsmarkering');
})().catch((e) => { console.error(e); process.exitCode = 1; });
