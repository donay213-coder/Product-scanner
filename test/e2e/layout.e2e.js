// Nieuwe opzet: onderbalk met Meer, camera klapt in na een scan, zoeken op naam alleen als het nodig is, winkelknoppen.
const setup = require('./harness');
const cjb = [{ n: 'plus', d: [{ n: 'Coca-Cola Original taste', l: 'p1', p: 0.89, s: 'Per 330 ml' }] }];
const t = setup({
  ls: { lists: JSON.stringify({ Jumbo: [{ id: 'a', ean: '', name: 'Melk', qty: 1, done: false, price: 1.19 }], Dirk: [{ id: 'b', ean: '', name: 'Kaas', qty: 1, done: false, price: 5.99 }] }), listShop: '"Jumbo"' },
  routes: (u, r) => {
    if (u.includes('/api/v2/product/5449000000996')) return r({ status: 1, product: { product_name: 'Original Taste', brands: 'Coca-Cola', quantity: '33 cl', allergens_tags: [], states_tags: [] } });
    if (u.includes('/api/v2/product/')) return r({ status: 0 });
    if (u.includes('prices.openfoodfacts')) return r({ items: [] });
    if (u.includes('cdn.jsdelivr.net')) return r(JSON.parse(JSON.stringify(cjb)));
  },
});
const { ok, click, mk, scan, wait, strip, fire } = t;
(async () => {
  // onderbalk
  click('tabMore');
  ok(mk('moreView').hidden === false && mk('scanView').hidden === true && mk('listView').hidden === true, 'Meer: alleen het tabblad Meer zichtbaar');
  click('tabScan');
  ok(mk('moreView').hidden === true && mk('scanView').hidden === false, 'terug naar Scannen');
  // camera klapt in na een scan, Nieuwe scan zet terug
  const html = require('fs').readFileSync(require('path').join(__dirname, '../../dist/index.html'), 'utf8');
  ok(/<section id="scanBox">/.test(html) && /id="backBar" hidden>/.test(html) && /id="moreView" hidden>/.test(html), 'bij openen: camera zichtbaar, geen terugbalk, Meer dicht');
  await scan('5449000000996'); await wait(300);
  ok(mk('scanBox').hidden === true && mk('backBar').hidden === false, 'na een scan: camera ingeklapt, terugbalk zichtbaar');
  ok(mk('nameForm').hidden === true && mk('fixName').hidden === false, 'bekend product met prijzen: zoeken op naam achter "Verkeerd product?"');
  click('fixName');
  ok(mk('nameForm').hidden === false, 'Verkeerd product? opent het zoekveld');
  click('newScan');
  ok(mk('scanBox').hidden === false && mk('result').hidden === true && mk('backBar').hidden === true, 'Nieuwe scan: camera terug, product weg');
  await scan('8711111111111'); await wait(300);
  ok(mk('nameForm').hidden === false, 'onbekend product: zoekveld op naam meteen zichtbaar');
  // allergieën instellen gaat naar Meer
  mk('allergens').innerHTML = ''; // de knop zit in de allergenenregel; de klik telt via data-open-prefs
  fire('allergens', 'click', { target: { dataset: { openPrefs: '1' } } });
  ok(mk('moreView').hidden === false && mk('prefsBox').open === true, '"Mijn allergieën instellen" opent Meer met de voorkeuren');
  // winkelknoppen op de lijstjes
  click('tabList');
  const c = mk('shopChips').innerHTML;
  ok(/data-shop="Jumbo"/.test(c) && /data-shop="Dirk"/.test(c) && !/data-shop="Lidl"/.test(c), 'winkelknoppen: winkels met producten');
  ok(/aria-pressed="true"[^>]*>Jumbo|data-shop="Jumbo"[^>]*aria-pressed="true"/.test(c), 'huidige winkel is ingedrukt');
  click('shopChips', { shop: 'Dirk' });
  ok(mk('listShop').value === 'Dirk' && /Kaas/.test(strip(mk('listItems').innerHTML)), 'klik op Dirk: Dirk-lijstje');
  ok(mk('shopPanel').hidden === true, 'winkelkeuze ingeklapt');
  click('shopChips', { act: 'shops' });
  ok(mk('shopPanel').hidden === false, '"+ winkel" opent de volledige winkelkeuze');
  fire('listShop', 'change', { target: { value: 'Lidl' } });
  ok(/data-shop="Lidl"/.test(mk('shopChips').innerHTML), 'net gekozen winkel zonder producten staat ook als knop');
})();
