// Aanbiedingen van PrijsProfeet via de eigen server: als prijs (alleen een gewone korting), bij het product, bij Zoeken en bij je boodschappen.
const setup = require('./harness');
const DAY = 864e5, day = (n) => { const d = new Date(Date.now() + n * DAY); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
const CJB = [
  { n: 'dirk', c: 'Dirk', d: [{ n: 'Calvé Pindakaas', p: 3.99, s: '650 g', l: '44287' }] },
  { n: 'plus', c: 'Plus', d: [{ n: 'Calvé Pindakaas', p: 4.09, s: '650 g', l: 'calve' }] },
];
const X = (o) => ({ r: 'plus', n: 'Calvé Pindakaas', b: 'Calvé', q: '650 g', p: 3.49, o: 4.99, t: 'percentage', d: ['30% korting'], f: day(-2), u: day(3), url: 'https://www.plus.nl/product/1', ...o });
const PP = { items: [X(), X({ r: 'lidl', p: 3.29, o: 4.19, d: ['ACTIE'], lp: 2.99, l: 'Lidl Plus', url: 'https://www.lidl.nl/p/1' }), X({ r: 'jumbo', t: 'one_plus_one', d: ['1+1 gratis'], p: 2.5, mq: 2, mp: 4.99 }),
  X({ r: 'spar', q: '350 g', p: 1.11 }), X({ r: 'vomar', p: 0.99, u: day(-1) }), X({ r: 'coop', p: 0.89, f: day(2) })], source: 'PrijsProfeet' };
const FOLDER = { shops: { nettorama: { ok: true, name: 'Nettorama', validFrom: day(-1), validUntil: day(3), offers: [{ product: 'Calvé Pindakaas', size: '650 g', price: 3.89 }] } } };
const BOL = 'https://eigen.test/';
const routes = ({ pp = PP, folder = null } = {}) => async (u, resp) => {
  if (u.startsWith(BOL + 'acties')) return pp instanceof Function ? pp(u, resp) : resp(JSON.parse(JSON.stringify(pp)));
  if (u.startsWith(BOL)) return resp({ items: [], found: false }, u.includes('/ean/') ? 404 : 200);
  if (u.includes('folder_scraper')) return folder ? resp(folder) : resp({}, 500);
  if (u.includes('supermarkten.json')) return resp({ bestand: day(-20), winkels: { dirk: { d: day(-2) }, plus: { d: day(-400) } } });
  if (u.includes('supermarkets.json')) return resp(CJB);
  if (u.includes('openfoodfacts.org/api/v2/product')) return resp({ status: 1, product: { product_name: 'Pindakaas', brands: 'Calvé', quantity: '650 g' } });
  if (u.includes('api/v1/prices')) return resp({ items: [] });
  return null;
};
const extra = { BOL_BASE: BOL, CATALOG_BASE: 'https://cat.test/', AbortSignal: { timeout: () => undefined } };
const ASK = (t) => t.calls.filter((u) => String(u).startsWith(BOL + 'acties'));
const LINK = /Aanbiedingen via <a href="https:\/\/www\.prijsprofeet\.nl"[^>]*>PrijsProfeet<\/a>/;
const html = (t, id) => t.els[id].innerHTML, txt = (t, id) => t.strip(html(t, id));

const delen = [async () => {
  // 1. Een scan
  const t = setup({ routes: routes({ folder: FOLDER }), extra }), ok = t.ok;
  await t.scan('8712100000000'); await t.wait(200);
  const rows = txt(t, 'prices'), best = txt(t, 'best');
  ok(/Plus aanbieding van € 4,99 · aanbieding t\/m \d\d-\d\d · 30% korting/.test(rows) && /€ 3,49/.test(rows) && !/4,09/.test(rows), 'Plus: de aanbieding in plaats van de oude prijs: ' + rows.slice(0, 400));
  ok(!/kan oud zijn/.test(rows), 'een aanbieding van deze week is niet oud');
  ok(/Lidl\s*PrijsProfeet/.test(rows) && /€ 3,29/.test(rows) && /met Lidl Plus € 2,99/.test(rows), 'Lidl komt erbij; de ledenprijs is alleen een opmerking');
  ok(/Lidl/.test(best) && /€ 3,29/.test(best), 'goedkoopst: Lidl, niet de ledenprijs: ' + best.slice(0, 120));
  ok(!/2,50|1,11|0,99|0,89/.test(rows), 'geen prijs van "1+1 gratis", een andere grootte, een verlopen of een komende aanbieding');
  ok(/Nettorama\s*Folder/.test(rows), 'de weekfolder blijft voor een winkel die PrijsProfeet hier niet heeft');
  ok(LINK.test(html(t, 'kwSrc')) && t.els.kwSrc.hidden === false, 'bron met link onder de prijzen');
  const fd = txt(t, 'folderDeals');
  ok(/Dit product in de aanbieding/.test(fd) && /Jumbo.*1\+1 gratis/.test(fd) && /Vergelijkbaar|Ook in de aanbieding/.test(fd) && LINK.test(html(t, 'folderDeals')), 'blok bij het product, met 1+1 gratis en de bron: ' + fd.slice(0, 260));
  ok(!/Vomar|Coop/.test(fd), 'alleen wat vandaag geldt');
  ok(/Dit product is in de aanbieding/.test(t.els.promoHint.innerHTML), 'melding bij de acties');
  ok(ASK(t).length === 1 && ASK(t)[0].endsWith('q=' + encodeURIComponent('Calvé Pindakaas')), 'één vraag, met merk en naam: ' + ASK(t));
  ok(!t.calls.some((u) => /prijsprofeet\.nl/.test(String(u))), 'nooit rechtstreeks naar PrijsProfeet');
  await t.scan('8712100000000'); await t.wait(100);
  ok(ASK(t).length === 1, 'hetzelfde product: niet nog eens vragen');
  ok(t.els.ppFoot.hidden === false, 'bron ook onderaan elk scherm');
}, async () => {
  // 2. Zoeken: pas na Zoek
  const w = setup({ routes: routes(), extra }), ok = w.ok;
  w.mk('eanInput').value = 'calve pindakaas'; w.fire('eanInput', 'input', { target: w.els.eanInput }); await w.wait(600);
  ok(ASK(w).length === 0, 'tijdens het typen gaat er niets weg');
  w.mk('zoekInput').value = 'calve pindakaas'; w.submit('zoekForm'); await w.wait(500);
  const z = txt(w, 'zoekOut');
  ok(ASK(w).length === 1 && /Deze week in de aanbieding/.test(z) && /30% korting/.test(z) && LINK.test(html(w, 'zoekOut')), 'tabblad Zoeken: aanbiedingen met bron: ' + z.slice(0, 260));
}, async () => {
  // 3. Vaste boodschappen en lijstje
  const ls = { introDone: 'true', favs: JSON.stringify([{ code: '8712100000000', name: 'Calvé Pindakaas 650 g', price: 4.09, p0: 4.09, shop: 'Plus' }]), lists: JSON.stringify({ Dirk: [{ id: 'a', ean: '', name: 'Calvé Pindakaas 650 g', price: 3.99, qty: 1, done: false, pm: {} }, { id: 'b', ean: '', name: 'Halfvolle melk', price: 1.1, qty: 1, done: false, pm: {} }] }), listShop: '"Dirk"' };
  const l = setup({ routes: routes(), extra, ls: { ...ls } }), ok = l.ok; await l.wait(2600);
  const d = txt(l, 'deals');
  ok(l.els.dealWrap.hidden === false && /Calvé/.test(d) && /Lidl/.test(d) && !/Halfvolle melk/.test(d), '"Deze week in de aanbieding": ' + d.slice(0, 200));
  ok(LINK.test(html(l, 'dealSrc')), 'met de bron');
  ok(/Aanbieding bij Lidl/.test(txt(l, 'listItems')), 'ook bij het product op het lijstje');
  ok(ASK(l).length === 2, 'per product één vraag: ' + ASK(l).length);
}, async () => {
  // 4. Storing, te druk, oude server of onleesbaar: gewoon verder met de folders, en niet blijven proberen
  await Promise.all([['storing', (u, r) => r({ error: 'x' }, 502)], ['te druk', (u, r) => r({ error: 'x' }, 429)], ['oude server', (u, r) => r({ error: 'onbekend adres' }, 404)], ['onleesbaar', { raar: 1 }], ['hangt', () => new Promise(() => {})]].map(async ([naam, pp]) => {
    const s = setup({ routes: routes({ pp, folder: FOLDER }), extra }), ok = s.ok;
    await s.scan('8712100000000'); await s.wait(naam === 'hangt' ? 4200 : 150);
    const r = txt(s, 'prices');
    ok(/Dirk/.test(r) && /€ 4,09/.test(r) && /Nettorama/.test(r) && s.els.kwSrc.hidden && /Vergelijkbaar in de folder/.test(txt(s, 'folderDeals')), naam + ': prijzen en weekfolders blijven werken');
    s.mk('nameInput').value = 'calve pindakaas 350 g'; s.submit('nameForm'); await s.wait(300);
    ok(ASK(s).length === 1, naam + ': even met rust gelaten');
  }));
}, async () => {
  // 5. Zonder eigen server: uit, en geen bron genoemd
  const n = setup({ routes: routes({ folder: FOLDER }), extra: { ...extra, BOL_BASE: '' } }), ok = n.ok;
  await n.scan('8712100000000'); await n.wait(100);
  ok(ASK(n).length === 0 && n.els.ppFoot.hidden === true && /Nettorama/.test(txt(n, 'prices')), 'zonder eigen server: alleen de weekfolders');
}];
Promise.all(delen.map((f) => f())).catch((e) => { console.error(e); process.exitCode = 1; }); // onafhankelijk van elkaar: tegelijk
