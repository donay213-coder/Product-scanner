// Prijzen van een maand geleden: alleen op verzoek, uit de bewaarde versies van de supermarktdata.
const setup = require('./harness');
const fs = require('fs'), path = require('path');
const NOW = JSON.parse(fs.readFileSync(path.join(__dirname, '../fixtures/fake.json'), 'utf8'));
const OLD = JSON.parse(JSON.stringify(NOW)); OLD[1].d[0].p = 3.39; OLD[2].d[0].p = 0.95;
const clock = { t: Date.UTC(2026, 10, 20, 8, 0, 0) }, DAY = 864e5;
const mk = (flags, ls = {}) => setup({
  clock, ls, extra: { File },
  routes: (u, r) => {
    if (u.startsWith('https://api.github.com/repos/supermarkt/checkjebon/commits')) return flags.gh === 'ok' ? r([{ sha: 'deadbeef', commit: { committer: { date: '2026-10-21T05:00:00Z' } } }]) : r({ message: 'API rate limit exceeded' }, 403);
    if (u.includes('checkjebon@deadbeef')) return flags.cdnOld === 'ok' ? r(JSON.parse(JSON.stringify(OLD))) : r({}, 404);
    if (u.includes('raw.githubusercontent.com/supermarkt/checkjebon/deadbeef')) return r(JSON.parse(JSON.stringify(OLD)));
    if (u.includes('cdn.jsdelivr.net')) return r(JSON.parse(JSON.stringify(NOW)));
    if (u.includes('world.openfoodfacts')) return r({ status: 1, product: { product_name: 'Pindakaas', brands: 'Calvé', quantity: '650 g' } });
    if (u.includes('prices.openfoodfacts')) return r({ items: [] });
  },
});
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const n = (t, s) => t.calls.filter((u) => u.includes(s)).length;
(async () => {
  const a = mk({ gh: 'ok', cdnOld: 'ok' });
  await a.scan('8712100000000');
  ok(a.els.oldWrap.hidden === false && a.els.oldOut.innerHTML === '', 'knop bij het product, niets automatisch getoond');
  ok(n(a, 'api.github.com') === 0 && n(a, '@deadbeef') === 0, 'niets opgehaald zonder te tikken');
  a.click('oldBtn'); await a.wait(600);
  const g = a.calls.find((u) => u.includes('api.github.com')) || '';
  ok(new URL(g).searchParams.get('until') === '2026-10-21T08:00:00.000Z', 'versie van precies 30 dagen geleden gevraagd');
  let o = a.strip(a.els.oldOut.innerHTML); console.log('PRODUCT:', o);
  ok(/Supermarktprijzen op 21 okt\.? en nu/.test(o), 'datum van de oude versie');
  ok(/Jumbo Calvé Pindakaas \(650 g\) € 3,39 → nu € 3,09 \( ?▼ € 0,30 ?\)/.test(o), 'Jumbo toen en nu met verschil, en welk product');
  ok(/Albert Heijn Calvé Pindakaas \(650 g\) € 3,19 → nu € 3,19 \(gelijk\)/.test(o), 'Albert Heijn gelijk gebleven');
  ok(JSON.parse(a.ls.cjbOld).sha === 'deadbeef', 'welke versie het was wordt onthouden');
  ok(/Dirk Halfvolle melk/.test(o) === false, 'alleen winkels met dit product');
  a.click('oldBtn'); await a.wait(300);
  ok(n(a, 'api.github.com') === 1 && n(a, '@deadbeef') === 1, 'nog een keer: uit het geheugen, geen nieuwe download');
  // lijstje: verloop pas na tikken
  a.click('prices', { add: a.addIdx('Jumbo') }); a.click('tabList');
  const id = JSON.parse(a.ls.lists).Jumbo[0].id;
  let l = a.strip(a.els.listItems.innerHTML);
  ok(/data-act="hist"/.test(a.els.listItems.innerHTML) && !/maand geleden|laagste|Nog geen prijswijziging/.test(l) && !/class="spark"/.test(a.els.listItems.innerHTML), 'lijst: alleen een knop Prijsverloop, niets automatisch');
  a.click('listItems', { act: 'hist', id });
  l = a.strip(a.els.listItems.innerHTML); console.log('PANEEL:', l);
  ok(/Nog geen prijswijziging/.test(l), 'paneel: nog geen eigen geschiedenis');
  ok(/21 okt\.? bij Jumbo: € 3,39, nu € 3,09 \( ?▼ € 0,30 ?\)/.test(l), 'paneel: prijs van een maand geleden direct (al opgehaald)');
  a.click('listItems', { act: 'hist', id });
  ok(!/21 okt/.test(a.strip(a.els.listItems.innerHTML)), 'nog een tik: paneel dicht');
  // nieuw apparaat/sessie: knop in het paneel haalt op
  const b = mk({ gh: 'ok', cdnOld: 'ok' }, { lists: JSON.stringify({ Jumbo: [{ id: 'x', ean: '8712100000000', name: 'Calvé Pindakaas', price: 3.09, qty: 1, done: false, pm: { Jumbo: 3.09 }, mq: { name: 'Pindakaas', brand: 'Calvé', qty: '650 g' }, upd: clock.t }] }), listShop: '"Jumbo"' });
  b.click('tabList'); b.click('listItems', { act: 'hist', id: 'x' });
  ok(/data-act="old"/.test(b.els.listItems.innerHTML) && /ongeveer 2 MB/.test(b.strip(b.els.listItems.innerHTML)), 'paneel: knop om de prijs van een maand geleden op te halen, met downloadgrootte');
  b.click('listItems', { act: 'old', id: 'x' }); await b.wait(600);
  ok(/21 okt\.? bij Jumbo: € 3,39, nu € 3,09/.test(b.strip(b.els.listItems.innerHTML)), 'na ophalen staat de prijs in het paneel');
  // GitHub-limiet
  const c = mk({ gh: '403', cdnOld: 'ok' });
  await c.scan('8712100000000'); c.click('oldBtn'); await c.wait(500);
  ok(/beperkt aantal opvragingen per uur/.test(c.strip(c.els.oldOut.innerHTML)), 'limiet van GitHub: duidelijke melding');
  // jsDelivr faalt: terugval op GitHub
  const d = mk({ gh: 'ok', cdnOld: 'fout' });
  await d.scan('8712100000000'); d.click('oldBtn'); await d.wait(600);
  ok(n(d, 'raw.githubusercontent.com') === 1 && /Jumbo Calvé Pindakaas \(650 g\) € 3,39/.test(d.strip(d.els.oldOut.innerHTML)), 'terugval op GitHub als jsDelivr faalt');
  // bekende versie: GitHub hoeft niet opnieuw gevraagd
  const e = mk({ gh: 'ok', cdnOld: 'ok' }, { cjbOld: JSON.stringify({ sha: 'deadbeef', date: clock.t - 30 * DAY }) });
  await e.scan('8712100000000'); e.click('oldBtn'); await e.wait(600);
  ok(n(e, 'api.github.com') === 0 && n(e, '@deadbeef') === 1 && /Jumbo Calvé Pindakaas \(650 g\) € 3,39/.test(e.strip(e.els.oldOut.innerHTML)), 'bekende versie: alleen het bestand opnieuw, geen vraag aan GitHub');
})();
