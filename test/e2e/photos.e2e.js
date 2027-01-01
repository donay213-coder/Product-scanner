// Productfoto's en winkellabels: foto met de goedkoopste winkel erop, labels in de prijslijst,
// foto's bij andere groottes pas bij openklappen (één zoekopdracht), in zoekresultaten en op het lijstje.
const setup = require('./harness');
const IMG = (n) => `https://images.openfoodfacts.org/${n}.jpg`;
const cjb = [
  { n: 'plus', d: [{ n: 'Coca-Cola Original taste', l: 'p1', p: 0.89, s: 'Per 330 ml' }, { n: 'Coca-Cola Original taste', l: 'p2', p: 2.19, s: '1,5 l' }] },
  { n: 'jumbo', d: [{ n: 'Coca-Cola Original Taste 330 ml', l: 'j1', p: 0.95, s: '330 ml' }] },
  { n: 'ah', d: [{ n: 'Coca-Cola Original Taste', l: 'a1', p: 1.05, s: '330 ml' }] },
  { n: 'hoogvliet', d: [{ n: 'Coca-Cola Original', l: 'h1', p: 0.71, s: '250 milliliter' }] },
  { n: 'dirk', d: [{ n: 'Coca-Cola Zero', l: 'd1', p: 0.74, s: '330 ml' }] },
];
cjb[1].d.push({ n: 'Jumbo Biologisch Volle Koffiemelk 188 ml', l: 'jk', p: 1.39, s: '188 ml' }, { n: 'Jumbo Volle Koffiemelk 188 ml', l: 'jv', p: 1.09, s: '188 ml' });
// Zoals de echte zoekdienst (search-a-licious): géén fotoveld, wel de barcode. De foto komt van de productpagina.
const HITS = { count: 3, hits: [
  { code: '111', product_name: 'Coca-Cola Original Taste', brands: ['Coca-Cola'], quantity: '1,5 l', countries: ['en:netherlands'] },
  { code: '222', product_name: 'Coca-Cola Zero', brands: ['Coca-Cola'], quantity: '33 cl', countries: ['en:netherlands'] },
  { code: '8718452570980', product_name: 'Biologisch volle koffiemelk', brands: ['JUMBO'], quantity: '188 ml', countries: ['en:netherlands'] },
] };
const PHOTO = { 111: 'cola15', 222: 'zero33', 8718452570980: 'koffiemelk' };
const t = setup({
  routes: (u, r) => {
    if (u.includes('/api/v2/product/5449000000996')) return r({ status: 1, product: { product_name: 'Original Taste', brands: 'Coca-Cola', quantity: '33 cl', image_front_small_url: IMG('cola33'), nutriscore_grade: 'e' } });
    const pc = /\/api\/v2\/product\/(\d+)\.json/.exec(u);
    if (pc && PHOTO[pc[1]] && u.includes('world.openfoodfacts.org')) return r({ status: 1, product: { image_front_small_url: IMG(PHOTO[pc[1]]) } });
    if (u.includes('prices.openfoodfacts')) return r({ items: [] });
    if (setup.isKw(u)) return r(setup.kw(cjb, u));
    if (u.startsWith('https://search.openfoodfacts.org/')) return r(JSON.parse(JSON.stringify(HITS)));
  },
});
const { ok, strip, scan, mk, click, fire, wait, submit, ls, calls, addIdx } = t;
const sal = () => calls.filter((u) => String(u).startsWith('https://search.openfoodfacts.org/')).length;
(async () => {
  await scan('5449000000996'); await wait(300);
  const prod = mk('prod').innerHTML;
  ok(prod.includes(IMG('cola33')), 'productfoto van Open Food Facts');
  ok(!/class="shb"/.test(prod) && /€ 0,89 Plus is het goedkoopst/.test(strip(mk('best').innerHTML)), 'foto zonder stickers; de goedkoopste winkel (Plus) staat groot eronder: ' + strip(mk('best').innerHTML).slice(0, 80));
  const pr = mk('prices').innerHTML;
  ok((pr.match(/data-shop="/g) || []).length >= 3 && /Albert Heijn/.test(pr) && !/class="shb"/.test(pr), 'prijslijst: gewoon de naam van de winkel, zonder stickers');

  let o = mk('others').innerHTML;
  ok(/class="th no"/.test(o) && />HV</.test(o), 'andere groottes: fotovakje met label van de goedkoopste winkel (Hoogvliet)');
  ok(!o.includes(IMG('cola15')) && sal() === 0, 'nog geen foto en geen zoekopdracht zolang het blok dicht is');
  fire('others', 'toggle', { target: { open: true, dataset: { sec: 'size' } } }); await wait(300);
  o = mk('others').innerHTML;
  ok(o.includes(IMG('cola15')), 'na openklappen: foto bij 1,5 l');
  ok(/<details class="oth" data-sec="size" open>/.test(o), 'het blok blijft open');
  ok(sal() === 1, 'één zoekopdracht: ' + sal());
  fire('others', 'toggle', { target: { open: true, dataset: { sec: 'variant' } } }); await wait(300);
  ok(mk('others').innerHTML.includes(IMG('zero33')), 'varianten opengeklapt: foto bij Zero 33 cl');
  const n = sal();
  ok(n <= 2, 'hooguit één zoekopdracht per blok: ' + n);
  fire('others', 'toggle', { target: { open: true, dataset: { sec: 'variant' } } }); await wait(200);
  ok(sal() === n, 'nogmaals openklappen: geen nieuwe zoekopdracht');
  fire('others', 'toggle', { target: { open: false, dataset: { sec: 'size' } } });
  t.ctx.render(); ok(/<details class="oth" data-sec="size">/.test(mk('others').innerHTML), 'dichtgeklapt blijft dicht bij opnieuw tekenen');

  click('prices', { add: addIdx('Plus') });
  const item = JSON.parse(ls.lists).Plus[0];
  ok(item.img === IMG('cola33'), 'op het lijstje: met foto');
  ok(mk('listItems').innerHTML.includes(IMG('cola33')), 'lijstje toont de foto');

  mk('eanInput').value = 'coca cola'; submit('eanForm'); await wait(500);
  const so = mk('searchOut').innerHTML;
  ok(so.includes(IMG('cola15')) && /class="th"/.test(so), 'zoekresultaat supermarkt: foto bij Coca-Cola 1,5 l');
  ok(so.includes(IMG('zero33')), 'resultaten van Open Food Facts met foto');

  click('searchOut', { sq: 'Coca-Cola Original taste 1,5 l' }); await wait(500);
  ok(mk('prod').innerHTML.includes(IMG('cola15')), 'zoeken op naam: productfoto erbij gezocht');
  click('searchOut', { sq: 'Jumbo Volle Koffiemelk 188 ml' }); await wait(500);
  ok(/Biologisch/.test(mk('others').innerHTML), 'koffiemelk: biologisch staat bij de varianten');
  fire('others', 'toggle', { target: { open: true, dataset: { sec: 'variant' } } }); await wait(400);
  const last = calls.filter((u) => String(u).startsWith('https://search.openfoodfacts.org/')).pop();
  ok(/[?&]q=Jumbo%20Koffiemelk&/.test(last), 'varianten zoeken zonder variantwoord (volle): ' + decodeURIComponent(String(last).split('&')[0]));
  ok(mk('others').innerHTML.includes(IMG('koffiemelk')), 'foto bij de biologische variant, via de barcode');
  click('searchOut', { sq: 'Jumbo Biologisch Volle Koffiemelk 188 ml' }); await wait(500);
  ok(mk('prod').innerHTML.includes(IMG('koffiemelk')), 'Bekijk op die variant: foto op de productpagina');
})();
