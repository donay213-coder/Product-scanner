// Alle lijstjes bestellen: AH in één keer in het winkelmandje, Jumbo per product, andere ketens via zoeken.
const setup = require('./harness');
const fs = require('fs'), path = require('path');
const cjb = JSON.parse(fs.readFileSync(path.join(__dirname, '../fixtures/fake.json'), 'utf8'));
const mq = { name: 'Pindakaas', brand: 'Calvé', qty: '650 g' };
const lists = {
  'Albert Heijn': [
    { id: '1', ean: '8712100000000', name: 'Calvé Pindakaas', qty: 2, done: false, mq },
    { id: '2', ean: '', q: 'halfvolle melk 1 l', name: 'halfvolle melk 1 l', qty: 1, done: false },
    { id: '3', ean: '', name: 'Wc-papier', qty: 1, done: false },
    { id: '4', ean: '', name: 'Gekocht', qty: 1, done: true },
  ],
  Jumbo: [{ id: '5', ean: '8712100000000', name: 'Calvé Pindakaas', qty: 1, done: false, mq }],
  Dirk: [{ id: '6', ean: '', q: 'halfvolle melk 1 l', name: 'halfvolle melk 1 l', qty: 1, done: false }],
  'Buurtsuper Jansen': [{ id: '7', ean: '', name: 'Brood', qty: 1, done: false }],
};
const mkT = (ls, cdn = true) => setup({ ls, routes: (u, r) => (u.includes('cdn.jsdelivr.net') || u.includes('raw.githubusercontent')) ? (cdn ? r(JSON.parse(JSON.stringify(cjb))) : r({}, 503)) : null });
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
(async () => {
  const t = mkT({ lists: JSON.stringify(lists), customShops: JSON.stringify(['Buurtsuper Jansen']) });
  t.click('tabList');
  ok(t.els.orderCard.hidden === false && t.mk('orderOut').innerHTML === '', 'knop "Alle lijstjes bestellen", overzicht pas na tikken');
  t.click('orderBtn'); await t.wait(500);
  const h = t.els.orderOut.innerHTML, o = t.strip(h); console.log('BESTELLEN:', o);
  ok(o.indexOf('Albert Heijn') < o.indexOf('Jumbo') && o.indexOf('Jumbo') < o.indexOf('Dirk') && o.indexOf('Dirk') < o.indexOf('Buurtsuper Jansen'), 'volgorde: AH, Jumbo, dan wat niet online kan (Dirk, eigen winkel)');
  ok(/href="https:\/\/www\.ah\.nl\/mijnlijst\/add-multiple\?p=1:2&amp;p=2:1"/.test(h) && /Alles in je AH-winkelmandje \(2 van 3 producten\)/.test(o), 'AH: één knop voor het winkelmandje met nummer en aantal');
  ok(/Niet gevonden op ah\.nl/.test(o) && /href="https:\/\/www\.ah\.nl\/zoeken\?query=Wc-papier"/.test(h), 'AH: niet gevonden product met zoeklink');
  ok(/href="https:\/\/www\.jumbo\.com\/producten\/x"/.test(h) && /tik op elk product/i.test(o), 'Jumbo: link naar de productpagina en uitleg');
  ok(!/dirk\.nl/.test(h) && /Dirk.*Niet online te bestellen.*halfvolle melk 1 l/.test(o), 'Dirk bezorgt niet: lijstje meenemen, geen zoeklink');
  ok(/Buurtsuper Jansen.*Niet online te bestellen.*Brood/.test(o), 'eigen winkel: niet online');
  ok(!/Gekocht/.test(o), 'afgevinkte producten niet bestellen');
  ok((h.match(/<a /g) || []).length === (h.match(/target="_blank" rel="noopener"/g) || []).length, 'alle links openen veilig in een nieuw tabblad');
  ok(/rekent? af in de webshop/i.test(o) && /prijzen kunnen afwijken/i.test(o), 'uitleg: afrekenen bij de winkel, prijzen kunnen afwijken');
  t.click('orderBtn');
  ok(t.els.orderOut.innerHTML === '', 'nog een tik: overzicht dicht');
  // supermarktdata onbereikbaar: toch bestellen via zoeklinks
  const u = mkT({ lists: JSON.stringify(lists) }, false);
  u.click('tabList'); u.click('orderBtn'); await u.wait(500);
  const uo = u.strip(u.els.orderOut.innerHTML);
  ok(/Supermarktdata niet bereikbaar/.test(uo) && /ah\.nl\/zoeken/.test(u.els.orderOut.innerHTML) && !/add-multiple/.test(u.els.orderOut.innerHTML), 'zonder supermarktdata: zoeklinks en een melding');
  // alles gevonden: "(alle 2 producten)" en "(1 product)" in plaats van "2 van 2"
  for (const [items, want] of [[lists['Albert Heijn'].slice(0, 2), /Alles in je AH-winkelmandje \(alle 2 producten\)/], [lists['Albert Heijn'].slice(0, 1), /Alles in je AH-winkelmandje \(1 product\)/]]) {
    const a = mkT({ lists: JSON.stringify({ 'Albert Heijn': items }) });
    a.click('tabList'); a.click('orderBtn'); await a.wait(500);
    ok(want.test(a.strip(a.els.orderOut.innerHTML)), 'AH-knop: ' + want.source.replace(/\\/g, ''));
  }
  // leeg
  const e = mkT({});
  e.click('tabList'); e.click('orderBtn'); await e.wait(200);
  ok(/Er staat niets op je lijstje om/.test(e.strip(e.els.orderOut.innerHTML)), 'lege lijstjes: duidelijke melding');
})();
