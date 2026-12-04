// Vaste boodschappen automatisch op je lijstje (Meer): op de gekozen dag, niet dubbel, wat er al op staat blijft.
const setup = require('./harness');
const today = new Date().getDay();
const favs = [{ code: '8711200428953', name: 'Calvé Pindakaas 350 g', price: 2.49, shop: 'Lidl', t: 1 }, { q: 'halfvolle melk 1 l', name: 'Halfvolle melk 1 l', price: 1.05, shop: 'Lidl', t: 1 }];
const lists = { Lidl: [{ id: 'm', ean: '', name: 'Halfvolle melk 1 l', price: 1.05, qty: 2, done: false, pm: {} }] };
(async () => {
  const ls = { hist: JSON.stringify([{ code: '1', name: 'Oud' }]), favs: JSON.stringify(favs), lists: JSON.stringify(lists), listShop: '"Lidl"', favAuto: JSON.stringify({ every: 7, day: today }) };
  const t = setup({ ls });
  await t.wait(80);
  let L = JSON.parse(ls.lists).Lidl;
  t.ok(L.length === 2 && L.some((x) => x.name === 'Calvé Pindakaas 350 g' && x.ean === '8711200428953'), 'pindakaas op het lijstje gezet');
  t.ok(L.find((x) => x.id === 'm').qty === 2, 'melk stond er al op: niet nog een keer');
  t.ok(/1 vaste boodschap op je lijstje gezet/.test(t.mk('toast').textContent), 'melding: ' + t.mk('toast').textContent);
  const u = setup({ ls }); await u.wait(80);
  t.ok(JSON.parse(ls.lists).Lidl.length === 2, 'app opnieuw open dezelfde dag: niet dubbel');
  u.fire('favEvery', 'change', { target: { value: '14' } }); await u.wait(10);
  t.ok(JSON.parse(ls.favAuto).every === 14 && /Volgende keer/.test(u.mk('favAutoInfo').textContent), 'om de week, met de volgende datum: ' + u.mk('favAutoInfo').textContent);
  u.fire('favEvery', 'change', { target: { value: '0' } }); await u.wait(10);
  t.ok(JSON.parse(ls.favAuto).every === 0, 'uitzetten kan');
})().catch((e) => { console.error(e); process.exitCode = 1; });
