// Producten die geen eten zijn: herkend via Open Beauty Facts / Open Products Facts, met zoekknoppen naar andere winkels.
const setup = require('./harness');
const cjb = [{ n: 'plus', d: [{ n: 'Coca-Cola Original taste', l: 'p1', p: 0.89, s: 'Per 330 ml' }] }];
const t = setup({
  ls: { prefs: JSON.stringify({ veg: true }) },
  routes: (u, r) => {
    if (u.includes('world.openfoodfacts.org/api/v2/product/5449000000996')) return r({ status: 1, product: { product_name: 'Original Taste', brands: 'Coca-Cola', quantity: '33 cl', allergens_tags: [] } });
    if (u.includes('world.openfoodfacts.org/api/v2/product/')) return r({ status: 0 });
    if (u.includes('openbeautyfacts.org/api/v2/product/8710447000001')) return r({ status: 0 });
    if (u.includes('openproductsfacts.org/api/v2/product/8710447000001')) return r({ status: 1, product: { product_name: 'Accuboormachine 18V', brands: 'Bosch', quantity: '1 stuk' } });
    if (u.includes('openbeautyfacts.org/api/v2/product/4005900000002')) return r({ status: 1, product: { product_name: 'Douchegel', brands: 'Nivea', quantity: '250 ml' } });
    if (u.includes('openproductsfacts.org')) return r({ status: 0 });
    if (u.includes('prices.openfoodfacts')) return r({ items: [{ price: 89.99, currency: 'EUR', date: '2026-11-10', location: { osm_name: 'Gamma', osm_address_city: 'Utrecht' } }] });
    if (u.includes('cdn.jsdelivr.net')) return r(JSON.parse(JSON.stringify(cjb)));
  },
});
const { ok, scan, wait, strip, mk, click } = t;
(async () => {
  await scan('8710447000001'); await wait(300);
  const prod = strip(mk('prod').innerHTML);
  ok(/Accuboormachine 18V/.test(prod) && /Bosch/.test(prod), 'gereedschap herkend via Open Products Facts: ' + prod);
  ok(mk('allergens').innerHTML === '' && mk('prefBadge').innerHTML === '', 'geen allergenen of voorkeuren bij gereedschap');
  ok(/Gamma/.test(strip(mk('prices').innerHTML)) && /€ 89,99/.test(strip(mk('prices').innerHTML)), 'ingestuurde prijs bij Gamma (Open Prices) staat erbij');
  ok(mk('otherCard').hidden === false && /Gamma/.test(strip(mk('otherTop').innerHTML)) && /Hema/.test(strip(mk('otherTop').innerHTML)), 'zoekknoppen naar andere winkels staan bovenaan');
  ok(mk('promoCard').hidden === true, 'geen supermarktacties bij gereedschap');
  ok(mk('grades').innerHTML === '' && mk('oldWrap').hidden === true, 'geen Nutri-Score en geen supermarktprijzen van vorige maand bij gereedschap');
  await scan('4005900000002'); await wait(300);
  ok(/Douchegel/.test(strip(mk('prod').innerHTML)), 'verzorging herkend via Open Beauty Facts');
  await scan('5449000000996'); await wait(300);
  ok(mk('otherCard').hidden === true && mk('promoCard').hidden === false && /Gamma/.test(strip(mk('otherShops').innerHTML)), 'eten: andere winkels onder Meer opties, supermarktacties zichtbaar');
  // lijstjes: andere winkels kiesbaar
  click('tabList');
  ok(/<optgroup label="Andere winkels">.*Gamma.*Hema/.test(mk('listShop').innerHTML), 'Gamma en Hema kiesbaar voor je lijstjes');
})();
