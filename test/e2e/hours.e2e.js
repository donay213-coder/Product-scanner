// Openingstijden (OpenStreetMap) bij het winkeladvies en bij je lijstje; winkels bij mij in de buurt in de winkelzoeker.
const N = require('../../lib/nearby');
const setup = require('./harness');
const T = new Date(2026, 11, 2, 12, 0).getTime(); // woensdag 2 december 2026, 12:00
const it = (id, name, pm) => ({ id, ean: '', name, qty: 1, done: false, price: null, pm, upd: T });
const start = { Lidl: [it('a', 'Koffie', { Lidl: 5, Dirk: 3.5 }), it('b', 'Melk', { Lidl: 2, Dirk: 3.6 })] };
const ME = [52.091, 5.121];
const NEAR = { at: T, me: ME, stores: { Lidl: [[52.0910, 5.1210, 'Mo-Sa 08:00-21:00; Su 10:00-18:00']], Dirk: [[52.0912, 5.1240, 'Mo-Sa 08:00-11:00']] },
  local: [{ name: 'Toko Lim', pt: [52.092, 5.122], hours: 'Mo-Sa 09:00-18:00', m: 150 }, { name: 'Buurtsuper Jansen', pt: [52.095, 5.13], hours: '', m: 700 }] };
const OSM = { elements: [{ type: 'node', lat: 52.0920, lon: 5.1220, tags: { shop: 'convenience', name: 'Toko Lim', opening_hours: 'Mo-Sa 09:00-18:00' } },
  { type: 'node', lat: 52.0910, lon: 5.1210, tags: { shop: 'supermarket', brand: 'Lidl' } }] };
const CELLS = N.toCells(N.collect(OSM));
const routes = (u, r) => {
  const m = /^https:\/\/cat\.test\/winkels\/c\/(.+)\.json$/.exec(u);
  if (m) return CELLS[m[1]] ? r(CELLS[m[1]]) : r({}, 404);
  if (u.includes('prices.openfoodfacts.org/api/v1/locations')) return r({ items: [] });
};
const extra = { CATALOG_BASE: 'https://cat.test/catalogus/' };
(async () => {
  // 1. advies en lijstje: open tot, dicht
  const ls = { lists: JSON.stringify(start), listShop: '"Lidl"', nearby: JSON.stringify(NEAR) };
  const t = setup({ ls, extra, routes, clock: { t: T } });
  t.click('tabList'); t.click('listPickHead'); await t.wait(20);
  const b = t.strip(t.mk('basket').innerHTML).replace(/ /g, ' ');
  t.ok(/Lidl \(\d+ m, open tot 21:00\)/.test(b) || /open tot 21:00/.test(b), 'advies: Lidl open tot 21:00: ' + b.slice(0, 240));
  t.ok(/Dirk \(\d+ m, dicht, opent morgen om 08:00\)/.test(b) || /dicht, opent morgen om 08:00/.test(b), 'advies: Dirk nu dicht: ' + b.slice(0, 320));
  const near = t.strip(t.mk('shopNear').textContent);
  t.ok(t.mk('shopNear').hidden === false && /Dichtstbijzijnde Lidl: \d+ m · open tot 21:00/.test(near), 'bij het lijstje: ' + near);
  // 2. winkelzoeker: winkels bij mij in de buurt
  t.ok(t.mk('shopPanel').hidden === false && t.mk('basketCard').hidden === false, 'winkel zoeken staat in het keuzescherm');
  t.mk('shopName').value = 'toko'; t.fire('shopName', 'input');
  const h = t.mk('shopHits').innerHTML;
  t.ok(/data-local="Toko Lim"/.test(h) && /Toko Lim.*150 m/.test(t.strip(h)) && !/data-new=/.test(h), 'buurtwinkel gevonden met afstand, geen losse toevoegknop: ' + t.strip(h));
  t.click('shopHits', { local: 'Toko Lim' }); await t.wait(80);
  t.ok(JSON.parse(ls.customShops).includes('Toko Lim') && ls.listShop === '"Toko Lim"', 'toegevoegd en gekozen');
  t.ok(JSON.parse(ls.nearby).stores['Toko Lim'].length === 1, 'afstand en tijden van deze winkel onthouden');
  t.ok(/Dichtstbijzijnde Toko Lim: \d+ m · open tot 18:00/.test(t.strip(t.mk('shopNear').textContent)), 'bij het lijstje: ' + t.mk('shopNear').textContent);
  t.ok(t.calls.some((c) => /osm_name__like=Toko%20Lim/.test(c)), 'en producten gezocht');
  // 3. nog geen locatie: knop "Ook winkels bij mij in de buurt"
  const u = setup({ ls: { lists: JSON.stringify(start), listShop: '"Lidl"' }, extra, routes, clock: { t: T },
    navigator: { geolocation: { getCurrentPosition: (ok) => ok({ coords: { latitude: 52.0907, longitude: 5.1214 } }) } } });
  u.click('tabList'); u.click('listPickHead');
  u.ok(!u.mk('shopNear').textContent, 'zonder locatie: geen afstand bij het lijstje');
  u.mk('shopName').value = 'toko'; u.fire('shopName', 'input');
  u.ok(/data-near="1"/.test(u.mk('shopHits').innerHTML), 'knop: ook winkels bij mij in de buurt');
  u.click('shopHits', { near: '1' }); await u.wait(150);
  u.ok(/data-local="Toko Lim"/.test(u.mk('shopHits').innerHTML), 'na locatie: buurtwinkel in de zoeker: ' + u.strip(u.mk('shopHits').innerHTML));
  u.ok(JSON.parse(u.ls.nearby).local[0].name === 'Toko Lim', 'buurtwinkels op de telefoon bewaard');
})().catch((e) => { console.error(e); process.exitCode = 1; });
