// Besparen op de productpagina: tip "beste koop per liter" en goedkoper huismerk.
const setup = require('./harness');
const cjb = [
  { n: 'plus', d: [{ n: 'Coca-Cola Original taste', l: 'p1', p: 0.89, s: 'Per 330 ml' }, { n: 'PLUS Cola', l: 'p2', p: 0.35, s: '330 ml' }] },
  { n: 'jumbo', d: [{ n: 'Coca-Cola Original Taste 330 ml', l: 'j1', p: 0.95, s: '330 ml' }, { n: 'Jumbo Cola Regular', l: 'j2', p: 1.09, s: '1,5 l' }] },
  { n: 'lidl', d: [{ n: 'Coca Cola regular 2 l', l: 'l1', p: 1.79, s: '2 l' }, { n: 'Cola', l: 'l2', p: 0.39, s: '0.33 L' }] },
  { n: 'ah', d: [{ n: 'AH Cola Zero', l: 'wi1/ah-cola-zero', p: 0.45, s: '330 ml' }] },
];
const t = setup({
  routes: (u, r) => {
    if (u.includes('/api/v2/product/5449000000996')) return r({ status: 1, product: { product_name: 'Original Taste', brands: 'Coca-Cola', quantity: '33 cl' } });
    if (u.includes('prices.openfoodfacts')) return r({ items: [] });
    if (u.includes('cdn.jsdelivr.net')) return r(JSON.parse(JSON.stringify(cjb)));
  },
});
const { ok, strip, scan, click, mk, submit, wait } = t;
(async () => {
  await scan('5449000000996'); await wait(300);
  const o = strip(mk('others').innerHTML), h = strip(mk('house').innerHTML);
  console.log('TIP:', o.slice(0, 160)); console.log('HUISMERK:', h);
  ok(/Tip: 2 l bij Lidl is per liter 67% goedkoper: € 1,79 \(€ 0,90\/l\)/.test(o), 'tip: 2 l bij Lidl per liter 67% goedkoper');
  ok(/data-oq="Coca Cola regular 2 l"/.test(mk('others').innerHTML), 'tip heeft een knop Bekijk');
  ok(/<details class="oth" data-sec="house"><summary>Goedkoper huismerk \(3\) · tot 73% goedkoper<\/summary>/.test(mk('house').innerHTML), 'ingeklapt: goedkoper huismerk (3), tot 73%');
  ok(/Jumbo Cola Regular .*Jumbo · 1,5 l \(andere grootte\) .*€ 1,09 \(€ 0,73\/l\) · 73% goedkoper per liter/.test(h), 'Jumbo: 1,5 l, per liter vergeleken');
  ok(/Cola .*Lidl · 33 cl .*€ 0,39/.test(h) && /PLUS Cola .*Plus · 33 cl .*€ 0,35/.test(h), 'Lidl (zonder merknaam) en PLUS');
  ok(!/Zero/.test(h), 'geen Cola Zero: andere smaak');
  click('house', { oq: 'Jumbo Cola Regular 1,5 l' }); await wait(400);
  ok(/Jumbo/.test(strip(mk('prices').innerHTML)) && /€ 1,09/.test(strip(mk('prices').innerHTML)), 'Bekijk: het huismerk opzoeken');
  ok(mk('house').innerHTML === '', 'bij een huismerk zelf geen huismerkblok');
  mk('nameInput').value = 'coca cola 330 ml'; submit('nameForm'); await wait(500);
  ok(mk('house').innerHTML === '', 'zonder merk (zoeken op naam): geen huismerkblok');
})();
