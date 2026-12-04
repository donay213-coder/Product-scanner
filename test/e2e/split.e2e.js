// Eén winkel of meer: advies (extra winkel pas vanaf € 3), wat meer winkels toch zouden schelen, knop om toch zo te verdelen
// en terug te zetten.
const setup = require('./harness');
const it = (id, name, qty, pm, ean = '') => ({ id, ean, name, qty, done: false, price: pm.Jumbo ?? null, pm, upd: Date.now() });
const start = { Jumbo: [
  it('m', 'Melk', 2, { Dirk: 0.99, 'Albert Heijn': 1.29, Jumbo: 1.19 }, '8710000000001'),
  it('p', 'Pindakaas', 1, { Dirk: 3.5, 'Albert Heijn': 2.49, Jumbo: 2.79 }),
  it('c', 'Cola', 1, { Dirk: 0.77, 'Albert Heijn': 1.05 }),
  it('k', 'Kaas', 1, { Dirk: 5.99, 'Albert Heijn': 4.99, Jumbo: 5.49 }),
] };
const t = setup({ ls: { lists: JSON.stringify(start), listShop: '"Jumbo"' } });
const { ok, strip, click, mk, ls } = t;
(async () => {
  click('tabList');
  const b = strip(mk('basket').innerHTML); console.log('MANDJE:', b);
  ok(/Advies Alles bij Albert Heijn € 11,11/.test(b), 'advies: alles bij Albert Heijn (2 winkels scheelt minder dan € 3)');
  ok(/2 winkels \(Albert Heijn en Dirk\): € 10,23, € 0,88 goedkoper/.test(b) && /minder dan € 3/.test(b), 'maar wel wat 2 winkels zou schelen: € 0,88');
  ok(/Albert Heijn: Pindakaas, Kaas/.test(b) && /Dirk: 2x Melk, Cola/.test(b), 'wat koop je waar');
  ok(!/Elk product bij de goedkoopste winkel/.test(b), 'geen dubbele mix-regel als die gelijk is aan de verdeling');
  ok(/data-act="split" data-n="2"/.test(mk('basket').innerHTML) && /Toch zo verdelen/.test(b), 'knop om toch zo te verdelen');
  click('basket', { act: 'split', n: '2' });
  let L = JSON.parse(ls.lists);
  ok((L.Jumbo || []).length === 0, 'Jumbo-lijstje is leeg');
  ok(JSON.stringify((L['Albert Heijn'] || []).map((x) => [x.name, x.price])) === JSON.stringify([['Pindakaas', 2.49], ['Kaas', 4.99]]), 'AH: pindakaas en kaas met AH-prijs');
  ok(JSON.stringify((L.Dirk || []).map((x) => [x.name, x.qty, x.price, x.ean])) === JSON.stringify([['Melk', 2, 0.99, '8710000000001'], ['Cola', 1, 0.77, '']]), 'Dirk: 2x melk en cola met Dirk-prijs, barcode bewaard');
  ok(/data-act="unsplit"/.test(mk('basket').innerHTML) && /Terugzetten/.test(strip(mk('basket').innerHTML)), 'knop terugzetten');
  ok(mk('listShop').value === 'Albert Heijn', 'na verdelen zie je het eerste nieuwe lijstje');
  t.fire('basketAll', 'change', {}); mk('basketAll').checked = true; t.fire('basketAll', 'change', {});
  ok(/staan al zo verdeeld/.test(strip(mk('basket').innerHTML)) && !/data-act="split"/.test(mk('basket').innerHTML), 'alle lijstjes samen: al verdeeld, geen nieuwe verdeelknop');
  mk('basketAll').checked = false; t.fire('basketAll', 'change', {});
  click('basket', { act: 'unsplit' });
  ok(JSON.stringify(JSON.parse(ls.lists)) === JSON.stringify(start), 'terugzetten: alles weer zoals het was');
  ok(mk('listShop').value === 'Jumbo', 'en je ziet weer het Jumbo-lijstje');
  // terugzetten mag niet als je intussen iets hebt veranderd
  click('basket', { act: 'split', n: '2' });
  t.fire('listShop', 'change', { target: { value: 'Dirk' } }); click('listItems', { act: 'done', id: 'm' });
  ok(JSON.parse(ls.lists).Dirk[0].done === true, 'melk afgevinkt op het Dirk-lijstje');
  click('basket', { act: 'unsplit' });
  ok(JSON.parse(ls.lists).Dirk && JSON.parse(ls.lists).Dirk[0].done === true, 'na een wijziging niet terugzetten (niets kwijtraken)');
})();
