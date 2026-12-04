// Tabblad Zoeken: alle bronnen tegelijk, nieuw/tweedehands/buitenland apart, van laag naar hoog, en links naar sites zonder koppeling.
const setup = require('./harness');
const cjb = [{ n: 'ah', d: [{ n: 'Philips Airfryer XL', l: 'a1', p: 149, s: 'per stuk' }, { n: 'AH Pindakaas', l: 'a2', p: 2.19, s: '600 g' }] }];
const CAT = { v: 1, updated: '2026-12-02T04:00:00Z', shard: 2000, shops: ['MediaMarkt', 'Blokker'], items: [
  ['Philips Airfryer XL HD9270', 12900, 0, '8710103999999'], ['Bakpapier voor Airfryer XL', 999, 1, '8710000000001'],
] };
const BOL = [{ ean: '8710103999999', name: 'Philips Airfryer XL HD9270', price: 119, url: 'https://partner.bol.com/a', img: 'https://media.s-bol.com/a.jpg' }];
const EBAY = { markets: ['NL', 'DE', 'BE'], errors: [], items: [
  { id: '1', title: 'Philips Airfryer XL HD9270 zwart', price: 65, ship: 6.95, cond: 'gebruikt', used: true, img: 'https://i.ebayimg.com/1.jpg', url: 'https://www.ebay.nl/itm/1', country: 'NL', market: 'NL' },
  { id: '2', title: 'Philips Airfryer XL HD9270', price: 104.9, ship: 14.99, cond: 'nieuw', used: false, img: '', url: 'https://www.ebay.de/itm/2', country: 'DE', market: 'DE' },
  { id: '3', title: 'Philips Airfryer XL nieuw in doos', price: 99, ship: null, cond: 'nieuw', used: false, img: '', url: 'https://www.ebay.nl/itm/3', country: 'NL', market: 'NL' },
  { id: '4', title: 'Bakpapier voor Philips Airfryer XL', price: 9.99, ship: 0, cond: 'nieuw', used: false, img: '', url: 'https://www.ebay.nl/itm/4', country: 'NL', market: 'NL' },
] };
// De volledige versie van het tabblad Zoeken (Nieuw/Tweedehands/Buitenland) staat tijdelijk uit beeld; zoekAlles zet hem aan.
const mkT = (srv) => setup({
  ls: { zoekAlles: 'true' },
  extra: { CATALOG_BASE: 'https://cat.test/', ...(srv ? { BOL_BASE: 'https://srv.test/' } : {}) },
  routes: (u, r) => {
    if (u === 'https://cat.test/catalog.json') return r(JSON.parse(JSON.stringify(CAT)));
    if (u.includes('cdn.jsdelivr.net')) return r(JSON.parse(JSON.stringify(cjb)));
    if (u.startsWith('https://srv.test/zoek?')) return r({ items: BOL });
    if (u.startsWith('https://srv.test/ean/8710103999999')) return r({ found: true, ...BOL[0] });
    if (u.startsWith('https://srv.test/ebay?')) return r(JSON.parse(JSON.stringify(EBAY)));
    if (u.startsWith('https://search.openfoodfacts.org/')) return r(/pindakaas/i.test(decodeURIComponent(u)) ? { hits: [
      { code: '8710000000101', product_name: 'Pindakaas naturel', brands: ['Calvé'], quantity: '650 g' },
      { code: '8710000000102', product_name: 'Hagelslag', brands: ['De Ruijter'], quantity: '400 g' } ] } : { hits: [] });
    if (u.includes('/api/v2/product/8710000000101.json?fields=image_front_small_url')) return r({ status: 1, product: { image_front_small_url: 'https://images.openfoodfacts.org/pk.jpg' } });
    if (u.startsWith('https://world.openbeautyfacts.org/cgi/search.pl')) return r({ products: /pindakaas/i.test(u) ? [{ code: '3600000000001', product_name: 'Pindakaas lippenbalsem', brands: 'Merk X', image_front_small_url: 'https://images.openbeautyfacts.org/lb.jpg' }] : [] });
    if (u.startsWith('https://world.openproductsfacts.org/cgi/search.pl')) return r({ products: [] });
    if (u.startsWith('https://openlibrary.org/search.json')) return r({ docs: /pindakaas/i.test(u) ? [{ title: 'Het pindakaas kookboek', author_name: ['Jan Jansen'], isbn: ['9789031234567'], cover_i: 5 }] : [] });
    if (u.includes('prices.openfoodfacts.org/api/v1/prices?product_code=8710000000101')) return r({ items: [{ price: 3.19, currency: 'EUR', date: '2026-11-20', location: { osm_name: 'Jumbo', osm_address_city: 'Utrecht' } }] });
    if (u.includes('prices.openfoodfacts')) return r({ items: [] });
  },
});
const prices = (h) => [...h.matchAll(/€\s?([\d.]+,\d\d)/g)].map((m) => Number(m[1].replace('.', '').replace(',', '.')));
const part = (h, a, b) => { const i = h.indexOf(a); if (i < 0) return ''; const j = b ? h.indexOf(b, i + 1) : -1; return h.slice(i, j < 0 ? undefined : j); };
(async () => {
  const t = mkT(true);
  const { ok, strip, mk, click, submit, wait, calls } = t;
  click('tabZoek');
  ok(mk('zoekView').hidden === false && mk('scanView').hidden === true, 'tabblad Zoeken opent');
  mk('zoekInput').value = 'philips airfryer xl'; submit('zoekForm'); await wait(600);
  const h = mk('zoekOut').innerHTML, s = strip(h);
  ok(/Nieuw in Nederland/.test(s) && /Tweedehands/.test(s) && /Buitenland/.test(s) && /Zoek ook op/.test(s), 'groepen: nieuw, tweedehands, buitenland, zoek ook op');
  const nw = strip(part(h, 'Nieuw in Nederland', 'Tweedehands')).replace(/ /g, ' ');
  ok(JSON.stringify(prices(nw)) === JSON.stringify([99, 119, 149]), 'nieuw van laag naar hoog: eBay 99, bol/webshop 119, supermarkt 149: ' + prices(nw).join(' · '));
  ok(/2 winkels/.test(nw), 'bol en webshop samen: 2 winkels');
  ok(!/Bakpapier/.test(s), 'accessoire niet getoond');
  const tw = strip(part(h, 'Tweedehands', 'Buitenland')).replace(/ /g, ' ');
  ok(/gebruikt/.test(tw) && /\+ € 6,95 verzending/.test(tw) && /€ 65,00/.test(tw), 'tweedehands met staat en verzendkosten: ' + tw);
  const bu = strip(part(h, 'Buitenland', 'Zoek ook op')).replace(/ /g, ' ');
  ok(/Duitsland/.test(bu) && /\+ € 14,99 verzending/.test(bu), 'buitenland met land en verzendkosten');
  ok(/verzendkosten onbekend/.test(nw), 'eBay zonder verzendkosten: dat staat erbij');
  ok(/href="https:\/\/www\.marktplaats\.nl\/q\/philips\+airfryer\+xl\/"[^>]*target="_blank"/.test(h), 'link naar Marktplaats-zoekresultaten');
  ok(/href="https:\/\/www\.ebay\.de\/itm\/2"[^>]*rel="sponsored noopener"/.test(h), 'eBay-resultaat opent de advertentie');
  ok(/eBay[^.]*Nederland, Duitsland, België/.test(mk('zoekNote').textContent), 'onderin: waar gezocht is: ' + mk('zoekNote').textContent);
  ok(calls.filter((u) => String(u).startsWith('https://srv.test/ebay?q=philips%20airfryer%20xl')).length === 1, 'één eBay-verzoek via de eigen server');

  click('zoekFilter', { f: 'tweedehands' });
  const f = strip(mk('zoekOut').innerHTML);
  ok(/Tweedehands/.test(f) && !/Nieuw in Nederland/.test(f) && !/Buitenland/.test(f), 'filter: alleen tweedehands');
  click('zoekFilter', { f: 'alles' });

  mk('zoekInput').value = '8710103999999'; submit('zoekForm'); await wait(600);
  const hb = strip(mk('zoekOut').innerHTML).replace(/ /g, ' ');
  ok(/Philips Airfryer XL HD9270/.test(hb) && /€ 119,00/.test(hb), 'barcode: naam erbij gezocht, bol-prijs: ' + hb.slice(0, 120));
  ok(calls.some((u) => String(u).startsWith('https://srv.test/ebay?q=8710103999999')), 'eBay op barcode');
  ok(!/Bakpapier/.test(hb), 'ook bij barcode geen accessoires');

  mk('zoekInput').value = 'philips airfryer xl'; submit('zoekForm'); await wait(600);
  click('zoekOut', { sq: 'Philips Airfryer XL per stuk' }); await wait(400);
  ok(mk('scanView').hidden === false, 'supermarktresultaat: opent de prijsvergelijking');

  const t2 = mkT(false);
  t2.click('tabZoek'); t2.mk('zoekInput').value = 'pindakaas'; t2.submit('zoekForm'); await t2.wait(600);
  const s2 = t2.strip(t2.mk('zoekOut').innerHTML).replace(/ /g, ' ');
  t2.ok(/AH Pindakaas/.test(s2) && /€ 2,19/.test(s2), 'zonder eigen server: supermarkten wel');
  t2.ok(/Marktplaats/.test(s2), 'en de links');
  t2.ok(/eigen server/.test(t2.mk('zoekNote').textContent) && !t2.calls.some((u) => String(u).includes('srv.test')), 'bol en eBay: uitleg, geen verzoeken');
  await t2.wait(600);
  const h3 = t2.mk('zoekOut').innerHTML, p3 = t2.strip(h3.slice(h3.indexOf('Alle producten'))).replace(/\u00a0/g, ' ');
  t2.ok(/Alle producten/.test(h3), 'blok Alle producten');
  t2.ok(/Pindakaas naturel/.test(p3) && h3.includes('https://images.openfoodfacts.org/pk.jpg'), 'Open Food Facts-product met foto (via de barcode)');
  t2.ok(/€ 3,19/.test(p3) && /Jumbo/.test(p3) && /gebruikersprijs/.test(p3), 'gebruikersprijs uit Open Prices met winkel');
  t2.ok(/Pindakaas lippenbalsem/.test(p3) && h3.includes('https://images.openbeautyfacts.org/lb.jpg'), 'Open Beauty Facts');
  t2.ok(/Het pindakaas kookboek/.test(p3) && h3.includes('https://covers.openlibrary.org/b/id/5-M.jpg'), 'boek uit Open Library met omslag');
  t2.ok(!/Hagelslag/.test(p3), 'wat niet past niet');
  t2.ok(p3.indexOf('Pindakaas naturel') < p3.indexOf('lippenbalsem'), 'met prijs eerst');
  t2.ok(/Open Library/.test(t2.mk('zoekNote').textContent), 'onderin: ook de productdatabases');
  t2.click('zoekOut', { code: '9789031234567' }); await t2.wait(400);
  t2.ok(t2.mk('scanView').hidden === false, 'tikken op een product opent de prijsvergelijking');
})();
