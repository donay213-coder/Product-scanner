// Prijsbalkjes per winkel: hoeveel duurder dan de goedkoopste (de duurste = volle lengte). "Gevonden als" alleen als de naam echt anders is.
const setup = require('./harness');
const OFF = (name) => ({ status: 1, product: { product_name: name, brands: 'De Ruijter', quantity: '400 g' } });
const mk = (rows, name = 'Hagelslag puur') => setup({ routes: (u, r) => {
  if (u.includes('/api/v2/product/8710400000017')) return r(OFF(name));
  if (u.includes('prices.openfoodfacts')) return r({ items: [] });
  if (u.includes('cdn.jsdelivr.net')) return r(rows);
} });
const row = (chain, n, p) => ({ n: chain, d: [{ n, l: chain + '1', p, s: '400 g' }] });
const lis = (t) => t.mk('prices').innerHTML.split('<li').slice(1);
(async () => {
  // vier winkels: 3,39 / 3,69 / 3,75 / 4,19 → verschil 0 / 0,30 / 0,36 / 0,80
  let t = mk([row('dirk', 'De Ruijter Hagelslag Puur', 3.39), row('dekamarkt', 'De Ruijter hagelslag puur 400g', 3.69), row('jumbo', 'De Ruijter Hagelslag Puur', 3.75), row('spar', 'De Ruijter Hagelslag Puur', 4.19)]);
  await t.scan('8710400000017'); await t.wait(400);
  let L = lis(t);
  t.ok(L.length === 4, 'vier winkels: ' + L.length);
  t.ok(/class="pbar best"/.test(L[0]) && !/width:/.test(L[0].split('pbar')[1] || ''), 'goedkoopste: kort geel streepje zonder breedte');
  t.ok(/class="pbar"><i style="width:38%"/.test(L[1]), 'DekaMarkt +0,30 van 0,80 → 38%: ' + (L[1].match(/pbar[^>]*><i[^>]*>/) || [''])[0]);
  t.ok(/class="pbar"><i style="width:45%"/.test(L[2]), 'Jumbo +0,36 → 45%');
  t.ok(/class="pbar"><i style="width:100%"/.test(L[3]), 'duurste: volle lengte');
  t.ok(!/Gevonden als/.test(L.join('')), 'zelfde naam (met merk/inhoud): geen "Gevonden als"');
  t.ok(!/online prijs/.test(L.join('')), 'geen "online prijs" op elke regel (staat al in de uitleg)');
  // gevonden naam mist een woord van de productnaam: wel "Gevonden als"
  t = mk([row('dirk', 'De Ruijter Hagelslag Puur', 3.39)], 'Hagelslag puur extra'); await t.scan('8710400000017'); await t.wait(400);
  t.ok(/Gevonden als: De Ruijter Hagelslag Puur/.test(t.strip(t.mk('prices').innerHTML)), 'naam echt anders ("extra" ontbreekt): wel "Gevonden als"');
  // één winkel: geen balkje
  t = mk([row('dirk', 'De Ruijter Hagelslag Puur', 3.39)]); await t.scan('8710400000017'); await t.wait(400);
  t.ok(!/pbar/.test(t.mk('prices').innerHTML), 'één winkel: geen balkje');
  // alle prijzen gelijk: geen balkje
  t = mk([row('dirk', 'De Ruijter Hagelslag Puur', 3.39), row('jumbo', 'De Ruijter Hagelslag Puur', 3.39)]); await t.scan('8710400000017'); await t.wait(400);
  t.ok(!/pbar/.test(t.mk('prices').innerHTML), 'alle prijzen gelijk: geen balkje');
})().catch((e) => { console.error(e); process.exitCode = 1; });
