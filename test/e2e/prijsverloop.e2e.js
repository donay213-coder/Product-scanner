// Prijsverloop afgelopen jaar: pas bij openklappen één klein bestand per product; grafiek van de laagste prijs en per winkel toen en nu.
const setup = require('./harness');
const H = require('../../lib/history');
const cjb = [
  { n: 'jumbo', d: [{ n: 'Coca-Cola Original Taste 330 ml', l: 'j1', p: 0.95, s: '330 ml' }] },
  { n: 'ah', d: [{ n: 'Coca-Cola Original Taste', l: 'a1', p: 1.05, s: '330 ml' }] },
];
const META = { v: 1, dates: ['2025-12-02', '2026-06-01', '2026-11-30'], shards: 256, stepDays: 14, updated: '2026-12-01T04:41:00Z', products: 2 };
const SH = {};
for (const [k, a] of [['jumbo|j1', [89, 99, 95]], ['ah|a1', [99, 105, 105]]]) (SH[H.shardOf(k)] = SH[H.shardOf(k)] || {})[k] = a;
const mkT = (withBase) => setup({
  extra: withBase ? { CATALOG_BASE: 'https://cat.test/catalogus/' } : {},
  routes: (u, r) => {
    if (u.includes('/api/v2/product/5449000000996')) return r({ status: 1, product: { product_name: 'Original Taste', brands: 'Coca-Cola', quantity: '33 cl' } });
    if (u.includes('prices.openfoodfacts')) return r({ items: [] });
    if (u.includes('cdn.jsdelivr.net')) return r(JSON.parse(JSON.stringify(cjb)));
    if (u === 'https://cat.test/prijsverloop/meta.json') return r(META);
    const m = /^https:\/\/cat\.test\/prijsverloop\/s\/([0-9a-f]{2})\.json$/.exec(u);
    if (m) return r(SH[m[1]] || {});
  },
});
(async () => {
  const t = mkT(true);
  const { ok, strip, mk, scan, fire, click, wait, calls } = t;
  await scan('5449000000996'); await wait(300);
  ok(mk('pvBox').hidden === false, 'blok Prijsverloop zichtbaar bij supermarktprijzen');
  ok(calls.filter((u) => String(u).includes('/prijsverloop/meta.json')).length === 1, 'voor "goede prijs?" alvast het prijsverloop (één keer meta.json)');
  ok(!/pvv/.test(mk('best').innerHTML), 'te weinig metingen (3) voor een oordeel over de prijs: niets erbij');
  mk('pvBox').open = true; fire('pvBox', 'toggle', {}); await wait(300);
  const h = mk('pvOut').innerHTML, s = strip(h).replace(/ /g, ' ');
  ok(/<svg[^>]*class="pvchart"/.test(h) && /<path /.test(h), 'grafiek getekend');
  ok(/Laagste prijs bij de laatste meting/.test(s) && /€ 0,95/.test(s) && /\+7%/.test(s), 'samenvatting: laagste prijs nu € 0,95, +7% sinds dec 2025: ' + s.slice(0, 160));
  ok(s.indexOf('Jumbo') < s.indexOf('Albert Heijn'), 'per winkel van laag naar hoog (Jumbo 0,95 vóór AH 1,05)');
  ok(/laagst € 0,89/.test(s) && /hoogst € 0,99/.test(s), 'per winkel laagst en hoogst');
  ok(/sinds 2 dec\.? 2025 steeds € 1,05|steeds € 1,05/.test(s) === false && /Albert Heijn/.test(s), 'AH veranderde wel (0,99 → 1,05)');
  ok(/<path d="M[^"]*H[^"]*V/.test(h), 'traplijn: een prijs blijft gelijk tot de volgende meting');
  ok((h.match(/<circle[^>]*fill="var\(--ink\)"/g) || []).length === 1, 'alleen het laatste punt zichtbaar (de rest onzichtbaar aantikbaar)');
  ok(calls.filter((u) => String(u).includes('/prijsverloop/s/')).length === new Set(['jumbo|j1', 'ah|a1'].map(H.shardOf)).size, 'alleen de bestanden van deze producten');
  click('pvOut', { pi: '0' });
  ok(/2 dec\.? 2025: € 0,89/.test(mk('pvTip').textContent.replace(/ /g, ' ')), 'tik op een punt: datum en prijs: ' + mk('pvTip').textContent);
  // Gelijk gebleven prijs: kort, zonder rood.
  const t3 = mkT(true);
  SH[H.shardOf('jumbo|j1')]['jumbo|j1'] = [95, 95, 95]; // vóór het scannen: het prijsverloop wordt nu al bij de scan opgehaald
  await t3.scan('5449000000996'); await t3.wait(300);
  t3.mk('pvBox').open = true; t3.fire('pvBox', 'toggle', {}); await t3.wait(300);
  const h3 = t3.mk('pvOut').innerHTML, s3 = t3.strip(h3).replace(/\u00a0/g, ' ');
  t3.ok(/steeds € 0,95/.test(s3), 'gelijk gebleven: "steeds € 0,95"');
  t3.ok(/class="diff same">0%/.test(h3), '0% grijs, niet rood');
  const t2 = mkT(false);
  await t2.scan('5449000000996'); await t2.wait(300);
  t2.ok(t2.mk('pvBox').hidden === true, 'zonder prijsverloop-bron: geen blok');
})();
