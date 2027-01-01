// KoopWizer eerst, Checkjebon als reserve; oude prijzen met de echte datum (op het product, bij zoeken en op het lijstje).
const setup = require('./harness');
const DAY = 864e5, NOW = Date.now(), iso = (d) => new Date(NOW - d * DAY).toISOString(), nl = (t) => new Date(t).toLocaleDateString('nl-NL', { day: 'numeric', month: 'short', year: 'numeric' });
const CJB = [
  { n: 'ah', c: 'Albert Heijn', d: [{ n: 'Calvé Pindakaas pot', p: 4.49, s: '650 g', l: 'wi220739/calve-pindakaas-pot' }, { n: 'AH Halfvolle melk', p: 1.19, s: '1 l', l: 'wi1/melk' }] },
  { n: 'dirk', c: 'Dirk', d: [{ n: 'Calvé Pindakaas', p: 3.99, s: '650 g', l: '44287' }] },
  { n: 'plus', c: 'Plus', d: [{ n: 'Calvé Pindakaas', p: 4.09, s: 'Per 650 g', l: 'calve-pindakaas-pot-650-g-1' }] },
];
const of = (retailer, priceCents, url, more = {}) => ({ retailer, retailerName: retailer, priceCents, regularPriceCents: null, url, observedAt: iso(0.3), promo: null, ...more });
const KW = { meta: { canonical: 'https://www.koopwizer.com/search?q=calv%C3%A9+pindakaas' }, data: [{ id: 'g1', name: 'Smeuïge Pindakaas Regular', brand: 'Calvé', offers: [
  of('dirk', 435, 'https://www.dirk.nl/boodschappen/broodbeleg/calve-pindakaas/44287'),
  of('aldi', 465, 'https://www.aldi.nl/product/pindakaas-91225251.html'),
  of('albertheijn', 475, 'https://www.ah.nl/producten/product/wi220739/calve-pindakaas-pot', { promo: { type: 'BUNDLE_PRICE', label: '2 voor 8.00', minQuantity: 2, validUntil: iso(-3) } }),
  of('jumbo', 475, 'https://www.jumbo.com/producten/calve-pindakaas-regular-650-g-216435STK')] }] };
const OLD = { bestand: iso(20).slice(0, 10), winkels: { ah: { h: 'a', d: iso(20).slice(0, 10) }, dirk: { h: 'b', d: iso(20).slice(0, 10) }, plus: { h: 'c', d: iso(200).slice(0, 10) } } };
const routes = ({ kw = KW, dates = OLD, cjb = CJB } = {}) => async (u, resp) => {
  if (u.includes('koopwizer.com/api')) { if (kw instanceof Function) return kw(u, resp); return resp(kw); }
  if (u.includes('supermarkten.json')) return dates ? resp(dates) : resp({}, 404);
  if (u.includes('supermarkets.json')) return cjb ? resp(cjb) : resp({}, 500);
  if (u.includes('openfoodfacts.org/api/v2/product')) return resp({ status: 1, product: { product_name: 'Pindakaas', brands: 'Calvé', quantity: '650 g' } });
  if (u.includes('api/v1/prices')) return resp({ items: [] });
  return null;
};
const KWCALL = (t) => t.calls.filter((u) => String(u).includes('koopwizer.com/api'));
const extra = { CATALOG_BASE: 'https://cat.test/' };
const rowsOf = (t) => t.strip(t.els.prices.innerHTML);

(async () => {
  // 1. Een scan: verse prijzen, een winkel erbij, Plus nog uit Checkjebon met de echte datum
  const t = setup({ routes: routes(), extra });
  await t.scan('8710908000000');
  const rows = rowsOf(t), ok = t.ok, oud = `prijs van ${nl(OLD.winkels.plus.d)}, kan oud zijn`;
  ok(/Dirk.*€ 4,35/.test(rows) && !/3,99/.test(rows), 'Dirk: de prijs van KoopWizer, niet de oude van 3,99');
  ok(/Aldi.*€ 4,65/.test(rows) && /Jumbo.*€ 4,75/.test(rows), 'Aldi en Jumbo: alleen bij KoopWizer, staan erbij');
  ok(rows.includes(oud), 'Plus: uit Checkjebon, met datum en "kan oud zijn"');
  ok((rows.match(/kan oud zijn/g) || []).length === 1, 'bij de verse prijzen staat dat niet');
  ok(/actie: 2 voor 8,00/.test(rows), 'actie bij Albert Heijn: 2 voor 8,00');
  const best = t.strip(t.els.best.innerHTML);
  ok(best.includes('Plus') && best.includes('P' + oud.slice(1)) && /Goedkoopst met een nieuwe prijs: Dirk € 4,35/.test(best), 'bovenaan: oude prijs met datum, en de goedkoopste met een nieuwe prijs: ' + best);
  ok(/href="https:\/\/www\.koopwizer\.com\/search\?q=[^"]*"[^>]*>Bron: KoopWizer</.test(t.els.kwSrc.innerHTML) && t.els.kwSrc.hidden === false, 'Bron: KoopWizer, met link');
  ok(/KoopWizer/.test(t.els.pricesNote.textContent) && /Checkjebon/.test(t.els.pricesNote.textContent) && !t.els.pricesNote.textContent.includes(nl(OLD.bestand)), 'beide bronnen genoemd, zonder de datum van het hele bestand (die is nieuwer dan de prijzen zelf): ' + t.els.pricesNote.textContent);
  ok(KWCALL(t).length === 1 && KWCALL(t)[0].endsWith('q=' + encodeURIComponent('Calvé Pindakaas')), 'één vraag aan KoopWizer, met merk en naam: ' + KWCALL(t)[0]);
  ok(/href="https:\/\/www\.dirk\.nl\/boodschappen[^"]*44287"/.test(t.els.prices.innerHTML), 'link naar het product bij de winkel');

  // 2. Nog een keer: geen tweede vraag binnen zes uur
  await t.scan('8710908000000');
  ok(KWCALL(t).length === 1, 'hetzelfde product: niet nog eens vragen');

  // 3. Op het lijstje: de oude prijs van Plus wordt genoemd, een verse niet
  const add = (shop) => t.click('prices', { add: t.addIdx(shop) });
  add('Plus'); await t.wait(50);
  ok(JSON.parse(t.ls.lists).Plus[0].od.Plus > 0, 'lijstje onthoudt dat de prijs van Plus oud is');
  ok(t.els.listNote.textContent.includes(`1 prijs kan oud zijn (van ${nl(OLD.winkels.plus.d)}).`), 'melding onder het lijstje: ' + t.els.listNote.textContent);

  // 4. Typen: niets naar KoopWizer; na Zoek wel
  const z = setup({ routes: routes(), extra });
  z.mk('eanInput').value = 'calve pindakaas'; z.fire('eanInput', 'input', { target: z.els.eanInput }); await z.wait(600);
  ok(KWCALL(z).length === 0, 'tijdens het typen gaat er niets naar KoopWizer');
  const typed = z.strip(z.els.searchOut.innerHTML);
  ok(/3,99/.test(typed) && /Deze prijzen kunnen oud zijn\. Druk op Zoek/.test(typed), 'typen: bewaarde prijzen, met de melding: ' + typed.slice(0, 200));
  z.submit('eanForm'); await z.wait(500);
  const full = z.strip(z.els.searchOut.innerHTML);
  ok(KWCALL(z).length === 1 && /5 winkels/.test(full) && !/3,99/.test(full), 'na Zoek: verse prijzen, ook van Aldi en Jumbo: ' + full.slice(0, 200));
  ok(/Bron: KoopWizer/.test(full) && full.includes(oud), 'na Zoek: bron genoemd, en de oude prijs van Plus met datum');
  const w = setup({ routes: routes(), extra });
  w.mk('zoekInput').value = 'calve pindakaas'; w.submit('zoekForm'); await w.wait(500);
  const world = w.strip(w.els.zoekOut.innerHTML);
  ok(KWCALL(w).length === 1 && /5 winkels/.test(world) && /Bron: KoopWizer/.test(world) && world.includes(oud), 'tabblad Zoeken: hetzelfde: ' + world.slice(0, 200));

  // 5. Storing, te druk of onleesbaar: gewoon de prijzen van Checkjebon, en niet blijven proberen
  await Promise.all([['storing', (u, r) => r({}, 500)], ['te druk', (u, r) => r({}, 429)], ['onleesbaar', { raar: 1 }], ['hangt', () => new Promise(() => {})]].map(async ([naam, kw]) => {
    const s = setup({ routes: routes({ kw }), extra });
    await s.scan('8710908000000'); if (naam === 'hangt') await s.wait(4100);
    const r = rowsOf(s);
    ok(/Dirk.*€ 3,99/.test(r) && /KoopWizer niet bereikbaar/.test(s.els.pricesNote.textContent) && s.els.kwSrc.hidden, `${naam}: prijzen van Checkjebon`);
    ok((r.match(/kan oud zijn/g) || []).length === 3, `${naam}: alle drie met de datum erbij`);
    s.mk('nameInput').value = 'calve pindakaas 350 g'; s.submit('nameForm'); await s.wait(300);
    ok(KWCALL(s).length === 1, `${naam}: een minuut met rust gelaten`);
  }));

  // 6. Andersom: Checkjebon onbereikbaar, KoopWizer niet
  const c = setup({ routes: routes({ cjb: null }), extra });
  await c.scan('8710908000000');
  ok(/Dirk.*€ 4,35/.test(rowsOf(c)) && !/Plus/.test(rowsOf(c)), 'Checkjebon stuk: de prijzen van KoopWizer zijn er nog');

  // 7. Geen datums bekend: dan beweert de app niets
  const n = setup({ routes: routes({ dates: null }), extra });
  await n.scan('8710908000000');
  ok(/Plus.*€ 4,09/.test(rowsOf(n)) && !/kan oud zijn/.test(rowsOf(n)), 'datum onbekend: geen bewering');

  // 8. Lijstje verversen: verse prijs erin, en de melding verdwijnt
  const it = (shop, price) => ({ id: shop, ean: '', q: 'Calvé Pindakaas 650 g', name: 'Calvé Pindakaas 650 g', price, qty: 1, done: false, alt: null, pm: { [shop]: price }, upd: 1, od: { [shop]: NOW - 99 * DAY } });
  const l = setup({ routes: routes(), extra, ls: { lists: JSON.stringify({ Dirk: [it('Dirk', 3.99)], Plus: [it('Plus', 4.09)] }), autoRefresh: 'false' } });
  l.click('refreshBtn'); await l.wait(600);
  const L = JSON.parse(l.ls.lists);
  ok(L.Dirk[0].price === 4.35 && !(L.Dirk[0].od || {}).Dirk, 'verversen: Dirk € 4,35, niet meer oud');
  ok(L.Plus[0].price === 4.09 && L.Plus[0].od.Plus === Date.parse(OLD.winkels.plus.d), 'verversen: Plus nog steeds de oude prijs, met de echte datum');

  // 9. Engels: de samengestelde zinnen worden helemaal vertaald
  const I = require('../../lib/i18n'), D = I.compile(require('../../lib/i18n-en')), en = (x) => I.text(x, D) || x, d = nl(OLD.winkels.plus.d);
  for (const [x, want] of [[t.els.listNote.textContent, `1 price may be outdated (from ${d}).`], [`650 g · prijs van ${d}, kan oud zijn`, `650 g · price from ${d}, may be outdated`],
    [`Prijs van ${d}, kan oud zijn`, `Price from ${d}, may be outdated`], ['actie: 2 voor 8,00 · € 7,31 per kg', 'deal: 2 for 8,00 · € 7,31 per kg'], ['Goedkoopst met een nieuwe prijs: Dirk € 4,35', 'Cheapest with a recent price: Dirk € 4,35'],
    [`3 prijzen kunnen oud zijn (de oudste is van ${d}).`, `3 prices may be outdated (the oldest is from ${d}).`]]) ok(en(x) === want, 'Engels: ' + en(x));
  ok(!/\b(van|uit|winkels|oud|niet|kunnen)\b/.test(en(t.els.pricesNote.textContent)), 'Engels, bronnen: ' + en(t.els.pricesNote.textContent));
})();
