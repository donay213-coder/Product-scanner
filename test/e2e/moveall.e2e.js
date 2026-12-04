// Plusknop per winkel in "Waar is je lijstje het goedkoopst?": alles in één keer naar het lijstje van die winkel.
const setup = require('./harness');
const it = (id, name, qty, pm) => ({ id, ean: '', name, qty, done: false, price: pm.Jumbo ?? null, pm, upd: Date.now() });
const start = { Jumbo: [
  it('m', 'Melk', 2, { Lidl: 0.89, Jumbo: 1.19, Dirk: 0.99 }),
  it('p', 'Pindakaas', 1, { Lidl: 1.38, Jumbo: 2.79 }),
  it('k', 'Kaas', 1, { Jumbo: 5.49, Dirk: 5.99 }),
] };
const t = setup({ ls: { lists: JSON.stringify(start), listShop: '"Jumbo"' } });
const { ok, strip, click, mk, ls } = t;
(async () => {
  click('tabList');
  click('listPickHead');
  const h = mk('basket').innerHTML;
  ok(/data-act="moveall" data-shop="Lidl"/.test(h) && /data-act="moveall" data-shop="Dirk"/.test(h) && /data-act="moveall" data-shop="Jumbo"/.test(h), 'elke winkel is te kiezen, ook de huidige');
  ok(/<button type="button" class="pkrow" data-act="moveall" data-shop="Lidl">/.test(h) && /Lidl/.test(strip(h)), 'de hele rij is de knop, met de naam van de winkel');
  click('basket', { act: 'moveall', shop: 'Lidl' });
  const L = JSON.parse(ls.lists);
  ok(JSON.stringify((L.Lidl || []).map((x) => [x.name, x.qty, x.price])) === JSON.stringify([['Melk', 2, 0.89], ['Pindakaas', 1, 1.38], ['Kaas', 1, null]]), 'alles naar Lidl, met Lidl-prijs; kaas zonder prijs');
  ok(!(L.Jumbo || []).length, 'niets meer bij Jumbo');
  ok(/Niet bij Lidl gevonden · bij Jumbo € 5,49/.test(strip(mk('listItems').innerHTML)), 'bij kaas: niet bij Lidl, wel bij Jumbo');
  ok(mk('listShop').value === 'Lidl' && mk('basketCard').hidden === true, 'je haalt het nu bij Lidl; keuzescherm dicht');
  click('listPickHead');
  ok(/Vorige keuze terugzetten/.test(strip(mk('basket').innerHTML)), 'terugzetten kan');
  click('basket', { act: 'unsplit' });
  ok(JSON.stringify(JSON.parse(ls.lists)) === JSON.stringify(start) && mk('listShop').value === 'Jumbo', 'teruggezet');
})();
