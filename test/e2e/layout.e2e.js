// Nieuwe opzet: onderbalk met Meer, camera klapt in na een scan, zoeken op naam alleen als het nodig is, winkelknoppen.
const setup = require('./harness');
const cjb = [{ n: 'plus', d: [{ n: 'Coca-Cola Original taste', l: 'p1', p: 0.89, s: 'Per 330 ml' }] }];
const t = setup({
  ls: { lists: JSON.stringify({ Jumbo: [{ id: 'a', ean: '', name: 'Melk', qty: 1, done: false, price: 1.19 }], Dirk: [{ id: 'b', ean: '', name: 'Kaas', qty: 1, done: false, price: 5.99 }] }), listShop: '"Jumbo"' },
  routes: (u, r) => {
    if (u.includes('/api/v2/product/5449000000996')) return r({ status: 1, product: { product_name: 'Original Taste', brands: 'Coca-Cola', quantity: '33 cl', allergens_tags: [], states_tags: [] } });
    if (u.includes('/api/v2/product/')) return r({ status: 0 });
    if (u.includes('prices.openfoodfacts')) return r({ items: [] });
    if (setup.isKw(u)) return r(setup.kw(cjb, u));
  },
});
const { ok, click, mk, scan, wait, strip, fire, ls } = t;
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
  // één lijstje: alle producten samen, per winkel een kopje; geen winkelknoppen meer
  click('tabList');
  ok(!/id="shopChips"/.test(require('fs').readFileSync(process.env.HTML || require('path').join(__dirname, '../../dist/index.html'), 'utf8')), 'geen winkelknoppen meer');
  const li = strip(mk('listItems').innerHTML);
  ok(/Melk/.test(li) && /Kaas/.test(li) && /Bij Dirk · 1/.test(li) && /Bij Jumbo · 1/.test(li), 'melk (Jumbo) en kaas (Dirk) samen op het lijstje: ' + li);
  ok(mk('pickLbl').textContent === 'Winkels' && /^(Dirk en Jumbo|Jumbo en Dirk)$/.test(mk('pickVal').textContent) && mk('listPickHead').hidden === false, 'kop: verdeeld over twee winkels');
  ok(mk('basketCard').hidden === true, 'winkelkeuze ingeklapt');
  click('listPickHead');
  ok(mk('basketCard').hidden === false && mk('shopPanel').hidden === false, 'tik op de kop: keuzescherm met winkel zoeken');
  fire('listShop', 'change', { target: { value: 'Lidl' } });
  const L = JSON.parse(ls.lists);
  ok((L.Lidl || []).length === 2 && mk('basketCard').hidden === true && mk('listShop').value === 'Lidl', 'andere winkel gekozen: alles daarheen, keuzescherm dicht');
})();
