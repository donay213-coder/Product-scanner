// Klopt de prijs? KoopWizer loopt bij Albert Heijn en Jumbo achter. De gewone prijs van PrijsProfeet en wat iemand zelf invult gaan dan voor.
const test = require('node:test');
const assert = require('node:assert');
const K = require('../lib/koopwizer');
const P = require('../lib/prijsprofeet');
const M = require('../lib/match');
const NOW = Date.parse('2027-01-01T19:20:00Z'), SEEN = '2027-01-01T01:49:15.051385+00:00';
const JUMBO = 'https://www.jumbo.com/producten/red-bull-energy-drink-4-x-250ml-539078PAK', DIRK = 'https://www.dirk.nl/boodschappen/dranken/red%20bull%204x25%20cl/84794';
const AH = 'https://www.ah.nl/producten/product/wi67881/red-bull-energy-drink-4-pack';
const answer = (jumbo = 695, extra = {}, at = SEEN) => ({ data: [{ id: 'g1', name: 'Energy Drink 4-pack', brand: 'Red Bull', categories: [], offers: [
  { retailer: 'dirk', priceCents: 669, regularPriceCents: null, url: DIRK, observedAt: at, promo: null },
  { retailer: 'jumbo', priceCents: jumbo, regularPriceCents: null, url: JUMBO, observedAt: at, promo: null, ...extra }] }], meta: {} });
const shops = (...a) => { const c = []; K.apply(c, K.parse(answer(...a)).items, { now: NOW }); return c; };
const of = (c, k) => c.find((x) => x.key === k).items[0];

test('artikel bij de winkel: aan de link te herkennen, hoe de naam ook geschreven is', () => {
  assert.strictEqual(K.artOf('jumbo', JUMBO), 'jumbo|539078PAK');
  assert.strictEqual(K.artOf('jumbo', 'https://www.jumbo.com/producten/coca-cola-zero-sugar-6-x-1,5-l-712419pak?utm=1'), 'jumbo|712419PAK');
  assert.strictEqual(K.artOf('ah', AH), 'ah|wi67881');
  assert.strictEqual(K.artOf('dirk', DIRK), K.artOf('dirk', DIRK + '/?x=1'));
  for (const u of ['', null, 'https://www.jumbo.com/']) assert.strictEqual(K.artOf('jumbo', u), '');
});

test('gewone prijs van PrijsProfeet gaat voor bij Jumbo, en telt als nagekeken', () => {
  const c = shops(), t = NOW - 3600e3;
  K.correct(c, { normal: { 'jumbo|539078PAK': { p: 7.15, t } }, own: {} });
  assert.deepStrictEqual([of(c, 'jumbo').p, of(c, 'jumbo').ok, of(c, 'jumbo').at, of(c, 'dirk').p], [7.15, true, t, 6.69]);
  K.correct(c, { normal: {}, own: {} });
  assert.deepStrictEqual([of(c, 'jumbo').p, !!of(c, 'jumbo').ok, of(c, 'jumbo').at], [6.95, false, Date.parse(SEEN)], 'weet PrijsProfeet het niet meer, dan weer de bron');
});

test('loopt er een actie bij KoopWizer, dan blijft de actieprijs staan en klopt alleen de "van"-prijs', () => {
  const c = shops(500, { regularPriceCents: 695 });
  K.correct(c, { normal: { 'jumbo|539078PAK': { p: 7.15, t: NOW } }, own: {} });
  assert.deepStrictEqual([of(c, 'jumbo').p, of(c, 'jumbo').was], [5, 7.15]);
});

test('zelf ingevulde prijs: geldt zolang de bron dezelfde foute prijs geeft', () => {
  const own = { 'jumbo|539078PAK': { p: 7.15, w: 6.95, t: NOW } }, c = shops();
  K.correct(c, { normal: {}, own });
  assert.deepStrictEqual([of(c, 'jumbo').p, of(c, 'jumbo').fix], [7.15, 'jumbo|539078PAK']);
  K.correct(c, { normal: {}, own });
  assert.strictEqual(of(c, 'jumbo').p, 7.15, 'twee keer is hetzelfde als één keer');
  K.apply(c, K.parse(answer(729, {}, '2027-01-02T01:49:15+00:00')).items, { now: NOW + 864e5 }); K.correct(c, { normal: {}, own });
  assert.deepStrictEqual([of(c, 'jumbo').p, !!of(c, 'jumbo').fix], [7.29, false], 'de bron is bijgewerkt: dan geldt die weer');
  const d = shops(); K.correct(d, { normal: { 'jumbo|539078PAK': { p: 7.15, t: NOW } }, own: { 'jumbo|539078PAK': { p: 7.05, w: 6.95, t: NOW } } });
  assert.deepStrictEqual([of(d, 'jumbo').p, !!of(d, 'jumbo').fix], [7.15, false], 'PrijsProfeet weet het ondertussen ook');
});

test('een nieuw antwoord van KoopWizer met dezelfde oude prijs maakt de verbetering niet ongedaan', () => {
  const own = { 'jumbo|539078PAK': { p: 7.15, w: 6.95, t: NOW } }, c = shops();
  K.correct(c, { normal: {}, own });
  K.apply(c, K.parse(answer(695, {}, '2027-01-02T01:49:15+00:00')).items, { now: NOW }); K.correct(c, { normal: {}, own });
  assert.strictEqual(of(c, 'jumbo').p, 7.15);
});

test('de prijsrij weet of de prijs nagekeken, zelf ingevuld of onzeker is', () => {
  const row = (fix) => { const c = shops(); K.correct(c, { normal: {}, own: {}, ...fix }); return M.pickSame(M.findCandidates(c, M.buildQuery({ q: 'Red Bull Energy Drink 4 x 250 ml' }))); };
  const un = row({}), j = (r) => r.find((x) => x.chain === 'jumbo');
  assert.ok(K.unsure(j(un)) && !K.unsure(un.find((x) => x.chain === 'dirk')), 'Jumbo onzeker, Dirk niet');
  assert.ok(!K.unsure(j(row({ normal: { 'jumbo|539078PAK': { p: 7.15, t: NOW } } }))));
  const o = j(row({ own: { 'jumbo|539078PAK': { p: 7.15, w: 6.95, t: NOW } } }));
  assert.ok(!K.unsure(o)); assert.deepStrictEqual([o.fix, o.price, o.unit.v], ['jumbo|539078PAK', 7.15, 7.15]);
});

test('goedkoopste: zeker, of waarschijnlijk als een onzekere prijs er vlak onder zit', () => {
  const r = (chain, price, x = {}) => ({ source: 'Supermarkt', kw: true, chain, shop: chain, price, cur: 'EUR', ...x });
  assert.strictEqual(K.rival([r('jumbo', 6.60), r('dirk', 6.69)]).chain, 'dirk');
  assert.strictEqual(K.rival([r('dirk', 6.69), r('jumbo', 6.95)]), null, 'Dirk klopt');
  assert.strictEqual(K.rival([r('jumbo', 5.00), r('dirk', 6.69)]), null, 'groot verschil: gewoon het goedkoopst');
  assert.strictEqual(K.rival([r('jumbo', 6.60, { ok: true }), r('dirk', 6.69)]), null, 'nagekeken');
  assert.strictEqual(K.rival([r('jumbo', 6.60, { fix: 'x' }), r('dirk', 6.69)]), null, 'zelf ingevuld');
  assert.strictEqual(K.rival([r('jumbo', 6.60, { folder: true }), r('dirk', 6.69)]), null, 'aanbieding van deze week');
  assert.strictEqual(K.rival([r('jumbo', 6.60), r('ah', 6.62), r('dirk', 6.69)]).chain, 'dirk', 'liefst een winkel waarvan de prijs zeker is');
  assert.strictEqual(K.rival([r('jumbo', 6.60), r('ah', 6.62), r('dirk', 9)]).chain, 'ah', 'anders de eerstvolgende');
  assert.strictEqual(K.rival([r('jumbo', 6.60)]), null); assert.strictEqual(K.rival([]), null);
});

test('antwoord van de server: gewone prijzen apart, alleen nette waarden, hooguit 18 uur oud', () => {
  assert.deepStrictEqual(P.regular({ items: [], g: { 'jumbo|539078PAK': 7.15, 'ah|wi1': -1, 'ah|wi2': '3', 'x y': 2 } }), { 'jumbo|539078PAK': 7.15 });
  assert.deepStrictEqual(P.regular({ items: [] }), {});
  const db = P.empty(); P.put(db, 'cola', [], NOW - 3600e3, { 'jumbo|539078PAK': 7.05 }); P.put(db, 'red bull', [], NOW, { 'jumbo|539078PAK': 7.15 });
  assert.deepStrictEqual(P.normals(db, NOW), { 'jumbo|539078PAK': { p: 7.15, t: NOW } }, 'het nieuwste antwoord telt');
  assert.deepStrictEqual(P.normals(db, NOW + 19 * 3600e3), {});
  const old = P.empty(); P.put(old, 'x', [{ key: 'jumbo', url: JUMBO, normal: 7.15, price: 5 }, { key: 'dirk', url: DIRK, normal: 9 }], NOW);
  assert.deepStrictEqual(P.normals(old, NOW), { 'jumbo|539078PAK': { p: 7.15, t: NOW } }, 'ook uit een gewone aanbieding, alleen waar KoopWizer achterloopt');
});

test('eigen prijs bij een winkel zonder KoopWizer vervangt de foute prijs, niet ernaast', () => {
  const src = [{ source: 'PrijsProfeet', shop: 'Plus', price: 2, cur: 'EUR' }, { source: 'Supermarkt', shop: 'Dirk', price: 3, cur: 'EUR' }];
  const mine = [{ id: 'a', shop: 'Plus', price: 2.5, w: 2 }];
  assert.deepStrictEqual(M.withOwn(src, mine).map((x) => [x.shop, x.price, !!x.mine]), [['Dirk', 3, false], ['Plus', 2.5, true]]);
  assert.deepStrictEqual(M.withOwn([{ ...src[0], price: 1.5 }, src[1]], mine).map((x) => [x.shop, x.price]), [['Plus', 1.5], ['Dirk', 3]], 'andere prijs bij de bron: die geldt weer');
  assert.deepStrictEqual(M.withOwn(src, [{ id: 'b', shop: 'Plus', price: 2.2 }]).length, 3, 'zelf toegevoegd (zonder foute prijs): ernaast, zoals altijd');
  assert.strictEqual(M.minByShop(M.withOwn(src, mine)).Plus, 2.5, 'ook het lijstje rekent ermee');
});
