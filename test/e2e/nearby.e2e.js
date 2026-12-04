// Afstand meetellen bij "één winkel of meer": winkels in de buurt uit OpenStreetMap (per vak van ~25 km op GitHub);
// je locatie gaat nergens heen, alleen het vak wordt opgehaald.
const N = require('../../lib/nearby');
const setup = require('./harness');
const OSM = { elements: [
  { type: 'node', lat: 52.0910, lon: 5.1210, tags: { shop: 'supermarket', brand: 'Lidl', name: 'Lidl' } },
  { type: 'way', center: { lat: 52.0912, lon: 5.1240 }, tags: { shop: 'supermarket', brand: 'Dirk', name: 'Dirk van den Broek' } },
] };
const it = (id, name, pm) => ({ id, ean: '', name, qty: 1, done: false, price: null, pm, upd: Date.now() });
const start = { Lidl: [it('a', 'Koffie', { Lidl: 5, Dirk: 3.5 }), it('b', 'Melk', { Lidl: 2, Dirk: 3.6 })] };
let asked = [];
const CELLS = N.toCells(N.collect(OSM));
(async () => {
  const ls = { lists: JSON.stringify(start), listShop: '"Lidl"' };
  const t = setup({ ls, extra: { CATALOG_BASE: 'https://cat.test/catalogus/' }, navigator: { geolocation: { getCurrentPosition: (ok) => ok({ coords: { latitude: 52.0907, longitude: 5.1214 } }) } },
    routes: (u, r) => { const m = /^https:\/\/cat\.test\/winkels\/c\/(.+)\.json$/.exec(u); if (m) { asked.push(u); return CELLS[m[1]] ? r(CELLS[m[1]]) : r({}, 404); } } });
  t.click('tabList');
  t.click('listPickHead');
  let b = t.strip(t.mk('basket').innerHTML);
  t.ok(/Advies € 7,00 Alles bij Lidl/.test(b) && /data-act="nearby"/.test(t.mk('basket').innerHTML), 'zonder afstand: € 1,50 is te weinig; knop Afstand meetellen');
  t.click('basket', { act: 'nearby' }); await t.wait(100);
  b = t.strip(t.mk('basket').innerHTML).replace(/ /g, ' ');
  t.ok(asked.length === 1 && /c\/52\.00_5\.00\.json$/.test(asked[0]), 'alleen het vak rond je plek opgehaald (geen locatie verstuurd): ' + asked.join(', '));
  t.ok(/Goedkoopst € 5,50 Verdeeld: (Lidl en Dirk|Dirk en Lidl)/.test(b) && /(Dirk ligt vlak bij Lidl|Lidl ligt vlak bij Dirk) \(206 m\)/.test(b), 'Dirk ligt naast Lidl: 2 winkels loont al: ' + b.slice(0, 260));
  t.ok(/Lidl \(\d+ m\)/.test(b) && /Dirk \(\d+ m\)/.test(b), "afstand tot de winkels erbij (meters onder 1 km)");
  t.ok(JSON.stringify(JSON.parse(ls.nearby).me) === '[52.091,5.121]', 'op de telefoon bewaard: plek op ~100 m en de winkels');
  t.click('basket', { act: 'nearbyOff' }); await t.wait(10);
  t.ok(!ls.nearby && /Advies € 7,00 Alles bij Lidl/.test(t.strip(t.mk('basket').innerHTML)), 'uitzetten: weer zonder afstand');
  const u = setup({ ls: { lists: JSON.stringify(start), listShop: '"Lidl"' }, extra: { CATALOG_BASE: 'https://cat.test/catalogus/' }, navigator: { geolocation: { getCurrentPosition: (ok, err) => err({ code: 1 }) } }, routes: () => null });
  u.click('tabList'); u.click('listPickHead'); u.click('basket', { act: 'nearby' }); await u.wait(50);
  u.ok(/locatie/i.test(u.state.toast || u.mk('toast').textContent || ''), 'geen toestemming: uitleg, niets kapot');
})().catch((e) => { console.error(e); process.exitCode = 1; });
