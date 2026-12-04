// Eén lijstje: "Op je lijstje" bij een product gaat naar de gekozen winkel (of nog zonder winkel); de plusknop in een rij naar die winkel.
const fs = require('fs'), path = require('path');
const setup = require('./harness');
const fake = fs.readFileSync(path.join(__dirname, '../fixtures/fake.json'), 'utf8');
const routes = (u, r) => {
  if (u.includes('world.openfoodfacts')) return r({ status: 1, product: { product_name: 'Pindakaas', brands: 'Calvé', quantity: '650 g' } });
  if (u.includes('prices.openfoodfacts')) return r({ items: [] });
  if (u.includes('cdn.jsdelivr.net')) return r(JSON.parse(fake));
};
const PINDA = '8712100000000';
const L = (t) => JSON.parse(t.ls.lists || '{}');
const all = (t) => Object.entries(L(t)).flatMap(([s, a]) => a.map((x) => [s, x]));
(async () => {
  // 1. nog geen winkel: "Op je lijstje" → nog zonder winkel, met alle prijzen
  let t = setup({ routes, ls: { introDone: 'true' } });
  await t.scan(PINDA); await t.wait(300);
  const b = t.mk('best').innerHTML;
  t.ok(/data-add="\d+">[\s\S]*Op je lijstje<\/button>/.test(b) && !/Op lijstje Jumbo<\/button>/.test(b), 'knop heet "Op je lijstje": ' + t.strip(b).slice(-60));
  t.click('best', { add: '0' });
  let it = (L(t)[''] || [])[0];
  t.ok(it && it.price === null && it.pm.Jumbo === 3.09 && it.pm['Albert Heijn'] === 3.19, 'nog zonder winkel, met alle prijzen: ' + JSON.stringify(it && it.pm));
  t.ok(/Staat op je lijstje/.test(t.mk('toast').textContent), 'melding: ' + t.mk('toast').textContent);
  t.click('best', { add: '0' });
  t.ok(all(t).length === 1 && L(t)[''][0].qty === 2, 'nog een keer: aantal 2, geen tweede regel');
  // plusknop bij Albert Heijn: dat product gaat naar Albert Heijn (verplaatst, aantal +1)
  t.click('prices', { add: t.addIdx('Albert Heijn') });
  t.ok(all(t).length === 1 && L(t)['Albert Heijn'][0].qty === 3 && L(t)['Albert Heijn'][0].price === 3.19, 'plusknop bij AH: naar Albert Heijn, aantal 3, AH-prijs');
  // 2. alles bij Lidl gekozen: "Op je lijstje" → Lidl, zonder prijs (Lidl heeft het niet)
  const it2 = (id, name, pm) => ({ id, ean: '', name, qty: 1, done: false, price: pm.Lidl ?? null, pm, upd: Date.now() });
  t = setup({ routes, ls: { introDone: 'true', lists: JSON.stringify({ Lidl: [it2('m', 'Melk', { Lidl: 1.09 })] }), listShop: '"Lidl"' } });
  await t.scan(PINDA); await t.wait(300);
  t.click('best', { add: '0' });
  it = (L(t).Lidl || []).find((x) => x.ean === PINDA);
  t.ok(it && it.price === null && it.pm.Jumbo === 3.09, 'gekozen winkel Lidl: pindakaas bij Lidl, zonder Lidl-prijs');
  t.ok(/Staat op je lijstje, bij Lidl/.test(t.mk('toast').textContent), 'melding noemt Lidl: ' + t.mk('toast').textContent);
  // 3. vaste boodschap: ook naar de gekozen winkel
  t = setup({ routes, ls: { introDone: 'true', lists: JSON.stringify({ Lidl: [it2('m', 'Melk', { Lidl: 1.09 })] }), listShop: '"Lidl"',
    favs: JSON.stringify([{ code: '', q: 'kaas', name: 'Kaas', price: 4.99, shop: 'Jumbo' }]) } });
  await t.wait(50);
  const fk = (t.mk('favs').innerHTML.match(/data-fadd="([^"]+)"/) || [])[1];
  t.fire('favs', 'click', { target: { dataset: { fadd: fk }, closest: () => null } });
  it = (L(t).Lidl || []).find((x) => x.name === 'Kaas');
  t.ok(it && it.price === null && it.pm.Jumbo === 4.99 && !L(t).Jumbo, 'vaste boodschap bij Lidl (Jumbo-prijs bewaard): ' + JSON.stringify(L(t)));
})().catch((e) => { console.error(e); process.exitCode = 1; });
