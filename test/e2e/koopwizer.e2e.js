// Supermarktprijzen van KoopWizer: per product of zoekwoord gevraagd, bewaard op de telefoon; oude prijzen met de echte datum
// (op het product, bij zoeken en op het lijstje); storing, drukte en geen bereik.
const setup = require('./harness');
const DAY = 864e5, NOW = Date.now(), iso = (d) => new Date(NOW - d * DAY).toISOString(), nl = (t) => new Date(t).toLocaleDateString('nl-NL', { day: 'numeric', month: 'short', year: 'numeric' });
const of = (retailer, priceCents, url, more = {}) => ({ retailer, retailerName: retailer, priceCents, regularPriceCents: null, url, observedAt: iso(0.3), promo: null, ...more });
const OUD = iso(45);
const PK = { id: 'g1', name: 'Smeuïge Pindakaas Regular', brand: 'Calvé', offers: [
  of('dirk', 435, 'https://www.dirk.nl/boodschappen/broodbeleg/calve-pindakaas/44287'),
  of('aldi', 465, 'https://www.aldi.nl/product/pindakaas-91225251.html'),
  of('albertheijn', 475, 'https://www.ah.nl/producten/product/wi220739/calve-pindakaas-pot', { promo: { type: 'BUNDLE_PRICE', label: '2 voor 8.00', minQuantity: 2, validUntil: iso(-3) } }),
  of('jumbo', 475, 'https://www.jumbo.com/producten/calve-pindakaas-regular-650-g-216435STK'),
  of('hoogvliet', 409, 'https://www.hoogvliet.com/product/calve-pindakaas-650-gram', { observedAt: OUD }),
  of('vomar', 199, 'https://www.vomar.nl/producten/calve-pindakaas-650-g', { observedAt: null }),
  of('poiesz', 189, 'https://webwinkel.poiesz-supermarkten.nl/calve-pindakaas-650-g', { observedAt: iso(120) })] };
const KW = { meta: { canonical: 'https://www.koopwizer.com/search?q=calv%C3%A9+pindakaas' }, data: [PK] };
const MELK = [{ n: 'dirk', d: [...Array.from({ length: 25 }, (_, i) => ({ n: 'Halfvolle melk', b: 'Merk' + i, p: 2 + i / 100, s: '1 l' })), { n: 'Halfvolle melk', b: '1 de Beste', p: 1.05, s: '1 l' }] }]; // het huismerk staat achteraan, zoals in het echt
const routes = ({ kw = KW } = {}) => async (u, resp) => {
  if (setup.isKw(u)) return kw instanceof Function ? kw(u, resp) : resp(kw);
  if (u.includes('openfoodfacts.org/api/v2/product')) return resp({ status: 1, product: { product_name: 'Pindakaas', brands: 'Calvé', quantity: '650 g' } });
  if (u.includes('api/v1/prices')) return resp({ items: [] });
  return null;
};
const ASK = (t) => t.calls.filter(setup.isKw).map((u) => { const p = new URL(u).searchParams; return p.get('q') + (p.get('sort') ? ' (goedkoopste)' : '') + (p.get('retailers') ? ` (${p.get('retailers')})` : ''); });
const rowsOf = (t) => t.strip(t.els.prices.innerHTML);

const delen = [async () => {
  // 1. Een scan: verse prijzen, en een oude met de echte datum
  const t = setup({ routes: routes() });
  await t.scan('8710908000000');
  const rows = rowsOf(t), ok = t.ok, oud = `prijs van ${nl(OUD)}, kan oud zijn`;
  ok(/Dirk.*€ 4,35/.test(rows) && /Aldi.*€ 4,65/.test(rows) && /Jumbo.*€ 4,75/.test(rows), 'Dirk, Aldi en Jumbo: ' + rows.slice(0, 300));
  ok(/Hoogvliet.*€ 4,09/.test(rows) && rows.includes(oud), 'Hoogvliet: met datum en "kan oud zijn"');
  ok((rows.match(/kan oud zijn/g) || []).length === 1, 'bij de verse prijzen staat dat niet');
  ok(!/Vomar|Poiesz/.test(rows), 'geen prijs zonder datum, en geen prijs die al maanden niet meer gezien is');
  ok(/actie: 2 voor 8,00/.test(rows), 'actie bij Albert Heijn: 2 voor 8,00');
  const best = t.strip(t.els.best.innerHTML);
  ok(best.includes('Hoogvliet') && best.includes('P' + oud.slice(1)) && /Goedkoopst met een nieuwe prijs: Dirk € 4,35/.test(best), 'bovenaan: oude prijs met datum, en de goedkoopste met een nieuwe prijs: ' + best);
  ok(/^https:\/\/www\.koopwizer\.com\/search\?q=/.test(t.mk('srcKw').href), 'de bronregel onderaan linkt naar de bladzijde van KoopWizer: ' + t.mk('srcKw').href);
  ok(/Supermarktprijzen kunnen een dag oud zijn/.test(t.els.pricesNote.textContent) && !/KoopWizer/.test(t.els.pricesNote.textContent), 'uitleg zonder bron: ' + t.els.pricesNote.textContent);
  ok(ASK(t)[0] === 'Calvé Pindakaas' && ASK(t).filter((q) => /Calvé/.test(q)).length === 1, 'één vraag over het product, met merk en naam en zonder inhoud: ' + ASK(t));
  ok(ASK(t).length <= 5 && ASK(t).slice(1).every((q) => /^Pindakaas/.test(q)), 'en voor goedkopere keuzes het soort product');
  ok(/href="https:\/\/www\.dirk\.nl\/boodschappen[^"]*44287"/.test(t.row(t.addIdx('Dirk'))), 'link naar het product bij de winkel');

  // Nog een keer: geen nieuwe vraag binnen zes uur
  await t.wait(600); const n = ASK(t).length; // eerst de vragen voor goedkopere keuzes laten uitlopen
  await t.scan('8710908000000');
  ok(ASK(t).length === n, 'hetzelfde product: niet nog eens vragen');

  // Op het lijstje: de oude prijs wordt genoemd, een verse niet
  t.click('prices', { add: t.addIdx('Hoogvliet') }); await t.wait(50);
  ok(JSON.parse(t.ls.lists).Hoogvliet[0].od.Hoogvliet > 0, 'lijstje onthoudt dat de prijs van Hoogvliet oud is');
  ok(t.els.listNote.textContent.includes(`1 prijs kan oud zijn (van ${nl(OUD)}).`), 'melding onder het lijstje: ' + t.els.listNote.textContent);

  // Engels: de samengestelde zinnen worden helemaal vertaald
  const I = require('../../lib/i18n'), D = I.compile(require('../../lib/i18n-en')), en = (x) => I.text(x, D) || x, d = nl(OUD);
  for (const [x, want] of [[t.els.listNote.textContent, `1 price may be outdated (from ${d}).`], [`650 g · prijs van ${d}, kan oud zijn`, `650 g · price from ${d}, may be outdated`],
    [`Prijs van ${d}, kan oud zijn`, `Price from ${d}, may be outdated`], ['actie: 2 voor 8,00 · € 7,31 per kg', 'deal: 2 for 8,00 · € 7,31 per kg'], ['Goedkoopst met een nieuwe prijs: Dirk € 4,35', 'Cheapest with a recent price: Dirk € 4,35'],
    [`3 prijzen kunnen oud zijn (de oudste is van ${d}).`, `3 prices may be outdated (the oldest is from ${d}).`]]) ok(en(x) === want, 'Engels: ' + en(x));
  ok(!/\b(van|uit|winkels|oud|niet|kunnen)\b/.test(en(t.els.pricesNote.textContent)), 'Engels, bronnen: ' + en(t.els.pricesNote.textContent));
}, async () => {
  // 2. Typen: pas vragen als je even stopt, en alleen waar je gestopt bent
  const z = setup({ routes: routes() }), ok = z.ok, typ = async (v, ms) => { z.mk('eanInput').value = v; z.fire('eanInput', 'input', { target: z.els.eanInput }); await z.wait(ms); };
  for (const v of ['pi', 'pin', 'pind', 'pinda', 'pindak']) await typ(v, 120);
  ok(ASK(z).length === 0, 'tijdens het typen gaat er niets weg'); await z.wait(150);
  ok(/Zoeken bij alle supermarkten…/.test(z.strip(z.els.searchOut.innerHTML)), 'de app zegt dat hij gaat zoeken');
  await typ('pindakaas', 900);
  ok(ASK(z).length >= 1 && ASK(z).every((q) => /^pindakaas/.test(q)), 'even gestopt: één zoekwoord gevraagd: ' + ASK(z));
  const typed = z.strip(z.els.searchOut.innerHTML);
  ok(/Calvé Smeuïge Pindakaas Regular/.test(typed) && /5 winkels/.test(typed) && !/KoopWizer/.test(typed), 'de resultaten staan er vanzelf, zonder bron tussendoor: ' + typed.slice(0, 200));
  const n = ASK(z).length; z.submit('eanForm'); await z.wait(500);
  ok(ASK(z).length === n, 'daarna op Zoek: niet nog eens vragen');
}, async () => {
  const w = setup({ routes: routes() }), ok = w.ok;
  w.mk('zoekInput').value = 'calve pindakaas'; w.submit('zoekForm'); await w.wait(500);
  const world = w.strip(w.els.zoekOut.innerHTML);
  ok(/5 winkels/.test(world) && !/KoopWizer/.test(world) && world.includes(`prijs van ${nl(OUD)}, kan oud zijn`), 'tabblad Zoeken: hetzelfde, met de datum bij de oude prijs: ' + world.slice(0, 200));
}, async () => {
  // 3. Een soort product: ook de goedkoopste erbij vragen, anders mist het huismerk
  const s = setup({ routes: routes({ kw: (u, r) => r(setup.kw(MELK, u)) }) }), ok = s.ok;
  s.mk('eanInput').value = 'halfvolle melk'; s.submit('eanForm'); await s.wait(500);
  ok(ASK(s).join() === 'halfvolle melk,halfvolle melk (goedkoopste),halfvolle melk (lidl,aldi),halfvolle melk (ekoplaza)' && /€ 1,05/.test(s.strip(s.els.searchOut.innerHTML)), 'halfvolle melk: ook de goedkoopste en de huismerken gevraagd, en de goedkoopste staat erbij: ' + ASK(s));
}, async () => {
  // 4. Storing, te druk, onleesbaar of geen antwoord: duidelijke melding, en niet blijven proberen
  await Promise.all([['storing', (u, r) => r({}, 500)], ['te druk', (u, r) => r({}, 429)], ['onleesbaar', { raar: 1 }], ['hangt', () => new Promise(() => {})]].map(async ([naam, kw]) => {
    const s = setup({ routes: routes({ kw }) }), ok = s.ok;
    await s.scan('8710908000000'); if (naam === 'hangt') await s.wait(6200);
    ok(/Pindakaas/.test(s.strip(s.els.prod.innerHTML)) && /Supermarktprijzen nu niet bereikbaar/.test(s.els.pricesNote.textContent), `${naam}: product gevonden, en gezegd dat de prijzen er nu niet zijn`);
    s.mk('nameInput').value = 'calve pindakaas 350 g'; s.submit('nameForm'); await s.wait(300);
    ok(ASK(s).length === 1, `${naam}: een minuut met rust gelaten: ` + ASK(s).length);
    s.mk('zoekInput').value = 'hagelslag'; s.submit('zoekForm'); await s.wait(400);
    ok(/supermarktprijzen zijn nu niet bereikbaar/.test(s.strip(s.els.zoekOut.innerHTML)), `${naam}: ook bij zoeken gezegd: ` + s.strip(s.els.zoekOut.innerHTML).slice(0, 160));
  }));
}, async () => {
  // 5. Storing terwijl de telefoon de prijzen nog weet: die blijven staan
  let stuk = false; const clock = { t: NOW };
  const s = setup({ clock, routes: routes({ kw: (u, r) => (stuk ? r({}, 500) : r(KW)) }) }), ok = s.ok;
  await s.scan('8710908000000'); stuk = true; clock.t += 7 * 3600e3;
  const n = ASK(s).length; await s.scan('8710908000000');
  ok(ASK(s).length > n, 'na zes uur vraagt de app opnieuw');
  ok(/Dirk.*€ 4,35/.test(rowsOf(s)) && /van eerder \(nu niet bereikbaar\)/.test(s.els.pricesNote.textContent), 'storing: de bewaarde prijzen, en dat staat erbij: ' + s.els.pricesNote.textContent);
}, async () => {
  // 6. Lijstje verversen: verse prijs erin, en de melding verdwijnt
  const it = (shop, price) => ({ id: shop, ean: '', q: 'Calvé Pindakaas 650 g', name: 'Calvé Pindakaas 650 g', price, qty: 1, done: false, alt: null, pm: { [shop]: price }, upd: 1, od: { [shop]: NOW - 99 * DAY } });
  const l = setup({ routes: routes(), ls: { lists: JSON.stringify({ Dirk: [it('Dirk', 3.99)], Hoogvliet: [it('Hoogvliet', 3.89)] }), autoRefresh: 'false' } }), ok = l.ok;
  l.click('refreshBtn'); await l.wait(600);
  const L = JSON.parse(l.ls.lists);
  ok(L.Dirk[0].price === 4.35 && !(L.Dirk[0].od || {}).Dirk, 'verversen: Dirk € 4,35, niet meer oud');
  ok(L.Hoogvliet[0].price === 4.09 && L.Hoogvliet[0].od.Hoogvliet === Date.parse(OUD), 'verversen: Hoogvliet met de echte datum van de prijs');
}];
Promise.all(delen.map((f) => f())).catch((e) => { console.error(e); process.exitCode = 1; }); // onafhankelijk van elkaar: tegelijk
