// Bestellen met keuzes: eerst kiezen (alles bij één winkel die bezorgt, of verdeeld als dat goedkoper is), dan per winkel het mandje.
const setup = require('./harness');
const it = (id, name, pm, qty = 1) => ({ id, ean: '', name, qty, done: false, price: null, pm });
const lists = {
  Lidl: [it('m', 'Halfvolle melk', { Lidl: 0.95, 'Albert Heijn': 1.29, Jumbo: 1.19 }, 2)],
  Jumbo: [it('p', 'Calvé Pindakaas', { 'Albert Heijn': 2.49, Jumbo: 2.79 })],
  Hema: [it('k', 'Kaarsen', {})],
};
(async () => {
  const ls = { lists: JSON.stringify(lists), listShop: '"Jumbo"' };
  const t = setup({ ls, routes: () => null });
  t.click('tabList');
  t.click('orderBtn'); await t.wait(300);
  const h = t.mk('orderOut').innerHTML, o = t.strip(h).replace(/ /g, ' ');
  t.ok(/Hoe wil je bestellen\?/.test(o) && /bezorgkosten/.test(o), 'eerst kiezen, met uitleg over bezorgkosten: ' + o.slice(0, 120));
  t.ok(/Alles bij Albert Heijn .*alles in één keer in je mandje.*€ 5,07/.test(o), 'alles bij AH in één keer in het mandje: € 5,07');
  t.ok(/2 winkels: Albert Heijn en Jumbo .*€ 0,20 goedkoper dan alles bij Albert Heijn.*Jumbo: per product toevoegen.*€ 4,87/.test(o), 'verdeeld: € 0,20 goedkoper, Jumbo per product');
  t.ok(/Zoals je lijstjes nu staan .*Lidl: niet online/.test(o), 'zoals nu: Lidl kan niet online');
  t.ok(!/Lidl \(/.test(o) && !/Alles bij Lidl/.test(o), 'Lidl telt niet mee als winkel om te bestellen');
  t.ok(JSON.parse(ls.lists).Lidl.length === 1, 'kiezen verandert de lijstjes niet');
  // kies: alles bij AH
  t.click('orderOut', { ochoice: '0' }); await t.wait(50);
  let p = t.strip(t.mk('orderOut').innerHTML);
  t.ok(/Andere keuze/.test(p) && /Albert Heijn · 2 producten/.test(p) && /Halfvolle melk/.test(p) && /Calvé Pindakaas/.test(p), 'AH-bestelling met beide producten: ' + p.slice(0, 160));
  t.ok(/Hema.*Niet online te bestellen.*Kaarsen/.test(p), 'product zonder prijs blijft bij zijn eigen winkel');
  // terug en verdeeld kiezen
  t.click('orderOut', { oback: '1' }); await t.wait(20);
  t.ok(/Hoe wil je bestellen\?/.test(t.strip(t.mk('orderOut').innerHTML)), 'terug naar de keuzes');
  t.click('orderOut', { ochoice: '1' }); await t.wait(50);
  p = t.strip(t.mk('orderOut').innerHTML);
  t.ok(/Albert Heijn · 1 product.*Calvé Pindakaas/.test(p) && /Jumbo · 1 product.*Halfvolle melk/.test(p), 'verdeeld: pindakaas bij AH, melk bij Jumbo: ' + p.slice(0, 200));
  t.ok(/2× Halfvolle melk/.test(p), 'aantal blijft (2×)');
  // nog eens op de knop: dicht
  t.click('orderBtn'); await t.wait(20);
  t.ok(!t.mk('orderOut').innerHTML, 'dicht');
})().catch((e) => { console.error(e); process.exitCode = 1; });
