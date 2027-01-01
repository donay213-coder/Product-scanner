// Andere winkels: één rustige regel per winkel (naam en prijs), goedkoopste eerst, zonder balkjes. "Gevonden als" alleen als de naam echt anders is.
const setup = require('./harness');
const OFF = (name) => ({ status: 1, product: { product_name: name, brands: 'De Ruijter', quantity: '400 g' } });
const mk = (rows, name = 'Hagelslag puur') => setup({ routes: (u, r) => {
  if (u.includes('/api/v2/product/8710400000017')) return r(OFF(name));
  if (u.includes('prices.openfoodfacts')) return r({ items: [] });
  if (setup.isKw(u)) return r(setup.kw(rows, u));
} });
const row = (chain, n, p) => ({ n: chain, d: [{ n, l: chain + '1', p, s: '400 g' }] });
const lis = (t) => t.mk('prices').innerHTML.split('<li').slice(1);
(async () => {
  // vier winkels: 3,39 / 3,69 / 3,75 / 4,19 → verschil 0 / 0,30 / 0,36 / 0,80
  let t = mk([row('dirk', 'De Ruijter Hagelslag Puur', 3.39), row('dekamarkt', 'De Ruijter hagelslag puur 400g', 3.69), row('jumbo', 'De Ruijter Hagelslag Puur', 3.75), row('spar', 'De Ruijter Hagelslag Puur', 4.19)]);
  await t.scan('8710400000017'); await t.wait(400);
  let L = lis(t);
  t.ok(L.length === 4, 'vier winkels: ' + L.length);
  t.ok(L.map((x) => (t.strip(x.slice(x.indexOf('>') + 1)).match(/^(\S+).*€ (\d,\d\d)$/) || []).slice(1).join(' ')).join() === 'Dirk 3,39,DekaMarkt 3,69,Jumbo 3,75,SPAR 4,19', 'goedkoopste eerst, met naam en prijs: ' + L.map((x) => t.strip(x.slice(x.indexOf('>') + 1))).join(' | '));
  t.ok(L.every((x) => /<button type="button" class="rij kaal prow" data-row="\d+"/.test(x)) && !/pbar/.test(L.join('')), 'de hele regel is de knop, geen balkjes');
  t.ok(!/Gevonden als/.test(L.join('')), 'zelfde naam (met merk/inhoud): geen "Gevonden als"');
  t.ok(!/online prijs/.test(L.join('')), 'geen "online prijs" op elke regel (staat al in de uitleg)');
  // gevonden naam mist een woord van de productnaam: wel "Gevonden als"
  t = mk([row('dirk', 'De Ruijter Hagelslag Puur', 3.39)], 'Hagelslag puur extra'); await t.scan('8710400000017'); await t.wait(400);
  t.ok(/Gevonden als: De Ruijter Hagelslag Puur/.test(t.strip(t.mk('prices').innerHTML)), 'naam echt anders ("extra" ontbreekt): wel "Gevonden als"');
  // één winkel: de regel "Andere winkels" zegt dat er geen andere prijs is
  t = mk([row('dirk', 'De Ruijter Hagelslag Puur', 3.39)]); await t.scan('8710400000017'); await t.wait(400);
  t.ok(lis(t).length === 1 && t.mk('rowShopsV').textContent === 'geen andere prijs', 'één winkel: ' + t.mk('rowShopsV').textContent);
  // alle prijzen gelijk: allebei in de lijst
  t = mk([row('dirk', 'De Ruijter Hagelslag Puur', 3.39), row('jumbo', 'De Ruijter Hagelslag Puur', 3.39)]); await t.scan('8710400000017'); await t.wait(400);
  t.ok(lis(t).length === 2 && /vanaf € 3,39/.test(t.strip(t.mk('rowShopsV').textContent)), 'zelfde prijs bij twee winkels: ' + t.mk('rowShopsV').textContent);
})().catch((e) => { console.error(e); process.exitCode = 1; });
