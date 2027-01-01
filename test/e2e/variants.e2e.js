// Blikjes, flesjes, groottes en varianten apart: bovenaan alleen hetzelfde product, de rest ingeklapt.
const setup = require('./harness');
const cjb = [
  { n: 'plus', d: [{ n: 'Coca-Cola Original taste', l: 'p1', p: 0.89, s: 'Per 330 ml' }] },
  { n: 'jumbo', d: [{ n: 'Coca-Cola Original Taste 330 ml', l: 'cola-330-1STK', p: 0.95, s: '330 ml' }, { n: 'Coca-Cola Original Taste 6 x 330 ml', l: 'cola-6-2PAK', p: 4.99, s: '6 x 330 ml' }] },
  { n: 'hoogvliet', d: [{ n: 'Coca-Cola Original', l: 'h1', p: 0.71, s: '250 milliliter' }] },
  { n: 'dirk', d: [{ n: 'Coca-Cola Zero', l: 'd1', p: 0.74, s: '330 ml' }] },
  { n: 'ah', d: [{ n: 'AH Cola', l: 'wi9/ah-cola', p: 0.45, s: '330 ml' }, { n: 'Coca-Cola Original Taste', l: 'wi8/coca-cola', p: 1.05, s: '330 ml' }] },
  { n: 'lidl', d: [{ n: 'Coca-Cola', l: 'l1', p: 1.19, s: '' }] },
];
const t = setup({
  routes: (u, r) => {
    if (u.includes('/api/v2/product/5449000000996')) return r({ status: 1, product: { product_name: 'Original Taste', brands: 'Coca-Cola', quantity: '33 cl', nutriscore_grade: 'e' } });
    if (u.includes('prices.openfoodfacts')) return r({ items: [] });
    if (setup.isKw(u)) return r(setup.kw(cjb, u));
  },
});
const { els, ls, ok, strip, scan, click, mk, submit, wait, addIdx } = t;
const P = () => strip(els.prices.innerHTML), O = () => strip(mk('others').innerHTML);
(async () => {
  await scan('5449000000996');
  let p = P(), o = O(); console.log('PRIJZEN:', p); console.log('ANDERE:', o);
  ok(/Plus/.test(p) && /€ 0,89/.test(p) && /Jumbo/.test(p) && /€ 0,95/.test(p) && /Albert Heijn/.test(p) && /€ 1,05/.test(p), 'bovenaan: Plus, Jumbo en AH met hetzelfde blikje 33 cl');
  ok(!/Hoogvliet|Dirk|Lidl/.test(p), 'geen 25 cl, Zero of onbekende grootte bij de prijzen');
  ok(/Plus/.test(strip(els.best.innerHTML)) && /€ 0,89/.test(strip(els.best.innerHTML)), 'goedkoopste: Plus € 0,89');
  ok(/<details class="oth" data-sec="size"><summary>Andere groottes en verpakkingen \(2\)<\/summary>/.test(mk('others').innerHTML), 'ingeklapt: andere groottes en verpakkingen (2)');
  ok(/<details class="oth" data-sec="variant"><summary>Andere smaken en varianten \(1\)<\/summary>/.test(mk('others').innerHTML), 'ook met andere groottes: andere smaken en varianten (zero), ingeklapt');
  ok(/6 × 33 cl.*Jumbo € 4,99 \(€ 2,52\/l\)/.test(o), 'multipack met prijs per liter');
  ok(/25 cl.*Hoogvliet € 0,71 \(€ 2,84\/l\)/.test(o), '25 cl apart, met prijs per liter');
  ok(o.indexOf('25 cl') > -1 && o.indexOf('25 cl') < o.indexOf('6 × 33 cl'), 'groepen op prijs van laag naar hoog (0,71 · 4,99)');
  ok(/Ook gevonden, maar de winkel zegt niet hoeveel erin zit: Lidl € 1,19 \( ?Coca-Cola ?\)\. Kijk op de verpakking\./.test(o), 'grootte onbekend: apart genoemd, telt niet mee als goedkoopste');
  ok(/Zero · 33 cl.*Dirk € 0,74/.test(o), 'Zero getoond, in dezelfde grootte');
  ok(!/AH Cola/.test(o + p), 'huismerk niet bij dit product');
  // op het lijstje: alleen prijzen van hetzelfde product
  click('prices', { add: addIdx('Jumbo') });
  const it = JSON.parse(ls.lists).Jumbo[0];
  ok(JSON.stringify(Object.keys(it.pm).sort()) === JSON.stringify(['Albert Heijn', 'Jumbo', 'Plus']), 'lijstje bewaart alleen prijzen van hetzelfde product: ' + JSON.stringify(it.pm));
  // alleen andere smaken (geen andere grootte): dan wel, om te bekijken
  const t2 = setup({ routes: (u, r) => {
    if (u.includes('/api/v2/product/5449000000996')) return r({ status: 1, product: { product_name: 'Original Taste', brands: 'Coca-Cola', quantity: '33 cl', nutriscore_grade: 'e' } });
    if (u.includes('prices.openfoodfacts')) return r({ items: [] });
    if (setup.isKw(u)) return r(setup.kw([{ n: 'plus', d: [{ n: 'Coca-Cola Original taste', l: 'p1', p: 0.89, s: 'Per 330 ml' }] }, { n: 'dirk', d: [{ n: 'Coca-Cola Zero', l: 'd1', p: 0.74, s: '330 ml' }] }], u));
  } });
  await t2.scan('5449000000996'); await t2.wait(300);
  t2.ok(/<details class="oth" data-sec="variant"><summary>Andere smaken en varianten \(1\)<\/summary>/.test(t2.mk('others').innerHTML), 'geen andere grootte: wel andere smaken (1), ingeklapt');
  const zq = (t2.mk('others').innerHTML.match(/data-oq="(Coca-Cola Zero[^"]*)"/) || [])[1];
  t2.ok(zq === 'Coca-Cola Zero 33 cl', 'knop om de variant te bekijken: ' + zq);
  t2.click('others', { oq: zq }); await t2.wait(400);
  t2.ok(/Dirk/.test(t2.strip(t2.els.prices.innerHTML)) && /€ 0,74/.test(t2.strip(t2.els.prices.innerHTML)), 'Zero bekijken: Dirk € 0,74 bovenaan');
  // andere groottes én andere smaken/varianten: dan alleen de smaken (cherry), niet de varianten (zero)
  const t3 = setup({ routes: (u, r) => {
    if (u.includes('/api/v2/product/5449000000996')) return r({ status: 1, product: { product_name: 'Original Taste', brands: 'Coca-Cola', quantity: '33 cl', nutriscore_grade: 'e' } });
    if (u.includes('prices.openfoodfacts')) return r({ items: [] });
    if (setup.isKw(u)) return r(setup.kw([{ n: 'plus', d: [{ n: 'Coca-Cola Original taste', l: 'p1', p: 0.89, s: 'Per 330 ml' }, { n: 'Coca-Cola Original taste', l: 'p2', p: 2.29, s: '1,5 l' }, { n: 'Coca-Cola Cherry', l: 'p3', p: 0.95, s: '330 ml' }] }, { n: 'dirk', d: [{ n: 'Coca-Cola Zero', l: 'd1', p: 0.74, s: '330 ml' }, { n: 'Coca-Cola Zero', l: 'd2', p: 1.99, s: '1,5 l' }] }], u));
  } });
  await t3.scan('5449000000996'); await t3.wait(300);
  const o3 = t3.mk('others').innerHTML;
  t3.ok(/<summary>Andere groottes en verpakkingen \(1\)<\/summary>/.test(o3), 'andere grootte (1,5 l) getoond');
  t3.ok(/<details class="oth" data-sec="variant"><summary>Andere smaken en varianten \(2\)<\/summary>/.test(o3) && /Cherry · 33 cl/.test(t3.strip(o3)) && /Zero · 33 cl/.test(t3.strip(o3)), 'smaken én varianten (cherry, zero), ingeklapt');
  t3.ok(!/Zero · 1,5 l/.test(t3.strip(o3)), 'zero maar één keer: niet ook in andere groottes');
  // zoeken op naam zonder grootte: per grootte
  mk('nameInput').value = 'coca cola'; submit('nameForm'); await wait(400);
  p = P(); o = O(); console.log('ZONDER GROOTTE:', o.slice(0, 200));
  ok(/Kies welk product je zoekt/.test(p) && /Coca-Cola/.test(p) && mk('best').innerHTML === '', 'zonder grootte: geen "zelfde" prijzen, wel de producten om uit te kiezen: ' + p.slice(0, 160));
  ok(/Kies hieronder een grootte/.test(o) && /<details class="oth" data-sec="size" open><summary>Andere groottes en verpakkingen/.test(mk('others').innerHTML), 'groottes staan dan open');
  ok(/33 cl.*Plus € 0,89/.test(o), 'groep 33 cl met Plus');
})();
