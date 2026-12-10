// Geen prijshistorie meer: geen "Prijzen van een maand geleden", geen "Prijsverloop afgelopen jaar" (en geen "laagste prijs in een jaar"),
// geen prijsverloop bij een product op je lijstje en geen "▼ was €…" na een prijswijziging. De prijzen zelf en het prijsalarm blijven.
const setup = require('./harness');
const fs = require('fs'), path = require('path');
const data = JSON.parse(fs.readFileSync(path.join(__dirname, '../fixtures/fake.json'), 'utf8'));
const html = fs.readFileSync(process.env.HTML || path.join(__dirname, '../../dist/index.html'), 'utf8');
const H = 3600e3, clock = { t: Date.UTC(2026, 10, 20, 8, 0, 0) };
(async () => {
  const t = setup({
    clock,
    routes: (u, r) => {
      if (u.includes('world.openfoodfacts')) return r({ status: 1, product: { product_name: 'Pindakaas', brands: 'Calvé', quantity: '650 g' } });
      if (u.includes('prices.openfoodfacts')) return r({ items: [] });
      if (u.includes('cdn.jsdelivr.net')) return r(JSON.parse(JSON.stringify(data)));
    },
  });
  const { els, ls, ok, strip, scan, click, wait, addIdx, calls } = t;
  ok(!/id="pvBox"|Prijsverloop afgelopen jaar/.test(html), 'geen "Prijsverloop afgelopen jaar"');
  ok(!/id="oldWrap"|Prijzen van een maand geleden|Prijs van een maand geleden/.test(html), 'geen "Prijzen van een maand geleden"');
  ok(!/commitsUrl|snapshotUrls|api\.github\.com|\/prijsverloop\//.test(html), 'de app haalt geen oude versies of prijsreeksen meer op');
  ok(!/Laagste prijs in|Nu duurder dan normaal|Normale prijs: het afgelopen jaar/.test(html), 'geen oordeel op basis van het afgelopen jaar');
  await scan('8712100000000');
  ok(/€ 3,09/.test(strip(els.best.innerHTML)), 'de prijs zelf staat er nog');
  click('prices', { add: addIdx('Jumbo') }); click('tabList'); await wait(10);
  const it = () => JSON.parse(ls.lists).Jumbo[0];
  ok(it().ph === undefined, 'geen prijsreeks bewaard bij toevoegen');
  click('listItems', { act: 'edit', id: it().id });
  ok(!/data-act="hist"/.test(els.listItems.innerHTML) && /data-act="alarm"/.test(els.listItems.innerHTML), 'open: geen "Prijsverloop", wel prijsalarm');
  // prijs verandert bij verversen: nieuwe prijs, maar geen "▼ was"
  data[1].d[0].p = 2.79; clock.t += 13 * H; click('refreshBtn'); await wait(600);
  ok(it().price === 2.79 && it().ph === undefined && it().chg === undefined, 'nieuwe prijs, geen reeks en geen wijziging bewaard');
  ok(!/was €/.test(strip(els.listItems.innerHTML)), 'geen "▼ was €…" op het lijstje: ' + strip(els.listItems.innerHTML).slice(0, 120));
  ok(!calls.some((u) => /api\.github\.com|prijsverloop/.test(String(u))), 'geen verzoeken naar oude versies');
  // oude bewaarde gegevens worden opgeruimd
  const u = setup({ ls: { lists: JSON.stringify({ Jumbo: [{ id: 'a', ean: '', name: 'Kaas', qty: 1, done: false, price: 3, ph: [[1, 3], [2, 3.2]], chg: { from: 3.2, at: 1 } }] }) } });
  await u.wait(30);
  const k = JSON.parse(u.ls.lists).Jumbo[0];
  u.ok(k.ph === undefined && k.chg === undefined && k.price === 3, 'bij openen: oude prijsreeks en wijziging weg, prijs blijft');
})().catch((e) => { console.error(e); process.exitCode = 1; });
