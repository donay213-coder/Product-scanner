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
  const h = mk('basket').innerHTML;
  ok(/data-act="moveall" data-shop="Lidl"/.test(h) && /data-act="moveall" data-shop="Dirk"/.test(h), 'plusknop bij Lidl en Dirk');
  ok(!/data-shop="Jumbo"/.test(h), 'geen plusknop bij de winkel van het lijstje zelf');
  ok(/aria-label="Alles op het lijstje van Lidl"/.test(h), 'knop zegt wat hij doet');
  click('basket', { act: 'moveall', shop: 'Lidl' });
  const L = JSON.parse(ls.lists);
  ok(JSON.stringify((L.Lidl || []).map((x) => [x.name, x.qty, x.price])) === JSON.stringify([['Melk', 2, 0.89], ['Pindakaas', 1, 1.38]]), 'melk en pindakaas naar Lidl, met Lidl-prijs');
  ok(JSON.stringify((L.Jumbo || []).map((x) => x.name)) === JSON.stringify(['Kaas']), 'kaas (niet bij Lidl) blijft op het Jumbo-lijstje');
  ok(mk('listShop').value === 'Lidl', 'je ziet nu het Lidl-lijstje');
  ok(/Terugzetten/.test(strip(mk('basket').innerHTML)), 'terugzetten kan');
  click('basket', { act: 'unsplit' });
  ok(JSON.stringify(JSON.parse(ls.lists)) === JSON.stringify(start) && mk('listShop').value === 'Jumbo', 'teruggezet');
})();
