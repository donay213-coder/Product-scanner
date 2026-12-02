// Lijstje delen via een link: alles zit in de link, de ontvanger voegt het toe na bevestiging.
const setup = require('./harness');
const D = require('../../lib/deals');
const loc = { origin: 'https://x.github.io', pathname: '/product-scanner/', href: 'https://x.github.io/product-scanner/', search: '', hash: '' };
(async () => {
  // versturen
  let shared = null;
  const a = setup({ location: loc, navigator: { share: async (o) => { shared = o; } }, ls: { listShop: '"Jumbo"', lists: JSON.stringify({ Jumbo: [
    { id: 'p', ean: '8712100000000', name: 'Calvé Pindakaas 650 g', qty: 2, done: false, price: 4.79, pm: { Jumbo: 4.79 }, mq: { name: 'Pindakaas', brand: 'Calvé', qty: '650 g' } },
    { id: 'k', ean: '', name: 'Kaas', qty: 1, done: true, price: 5.49 },
  ] }) } });
  a.click('tabList'); await a.fire('listShare', 'click'); await a.wait(20);
  a.ok(shared && /Boodschappen Jumbo/.test(shared.text), 'deelt de tekst van het lijstje');
  const link = (shared.text.match(/https:\/\/x\.github\.io\/product-scanner\/#lijst=(\S+)/) || [])[1];
  a.ok(!!link, 'met een link naar de app erin');
  const got = link && D.decodeList(link);
  a.ok(got && got.shop === 'Jumbo' && got.items.length === 1 && got.items[0].name === 'Calvé Pindakaas 650 g' && got.items[0].qty === 2 && got.items[0].mq.brand === 'Calvé', 'link bevat alleen wat nog gekocht moet worden: ' + JSON.stringify(got));
  // ontvangen
  const b = setup({ location: { ...loc, hash: '#lijst=' + link }, ls: { lists: JSON.stringify({ Jumbo: [{ id: 'x', ean: '8712100000000', name: 'Pindakaas', qty: 1, done: false, price: 4.79 }] }) } });
  const bar = b.mk('importBar');
  b.ok(bar.hidden === false && /Gedeeld lijstje ontvangen: Jumbo, 1 product/.test(b.strip(bar.innerHTML)), 'melding: gedeeld lijstje ontvangen');
  b.ok(b.ls.lists === JSON.stringify({ Jumbo: [{ id: 'x', ean: '8712100000000', name: 'Pindakaas', qty: 1, done: false, price: 4.79 }] }), 'nog niets toegevoegd zonder bevestiging');
  b.click('importBar', { act: 'import' });
  const L = JSON.parse(b.ls.lists).Jumbo;
  b.ok(L.length === 1 && L[0].qty === 2, 'zelfde product (barcode) wordt samengevoegd, aantal 2');
  b.ok(bar.hidden === true && b.mk('listShop').value === 'Jumbo', 'melding weg, Jumbo-lijstje open');
  // een nieuw product + een vreemde naam
  const evil = D.encodeList('Jumbo', [{ name: '<img src=x onerror=alert(1)>', qty: 1 }]);
  const c = setup({ location: { ...loc, hash: '#lijst=' + evil } });
  c.ok(!/<img/.test(c.mk('importBar').innerHTML), 'naam uit de link komt niet als HTML op het scherm');
  c.click('importBar', { act: 'import' });
  const L2 = JSON.parse(c.ls.lists).Jumbo;
  c.ok(L2.length === 1 && L2[0].name === '<img src=x onerror=alert(1)>' && L2[0].done === false && typeof L2[0].id === 'string', 'nieuw product toegevoegd');
  c.ok(!/<img/.test(c.mk('listItems').innerHTML), 'en ook op het lijstje als tekst');
  // negeren en kapotte link
  const d = setup({ location: { ...loc, hash: '#lijst=' + link } });
  d.click('importBar', { act: 'skip' });
  d.ok(d.mk('importBar').hidden === true && !d.ls.lists, 'negeren: niets toegevoegd');
  const e = setup({ location: { ...loc, hash: '#lijst=kapot%7B' } });
  e.ok(!/ontvangen/.test(e.strip(e.mk('importBar').innerHTML)), 'kapotte link: geen melding');
})();
