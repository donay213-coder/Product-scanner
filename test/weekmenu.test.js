const test = require('node:test'), assert = require('node:assert');
const W = require('../lib/weekmenu'), R = require('../lib/recipe'), D = require('../lib/dinner');
const BOOK = require('../public/recepten.json');
const r = (n, ...i) => ({ n, m: 30, i, b: ['x'] }), all = (...l) => W.merge(l.map((x) => (x.r ? x : { r: x, f: 1 })));
const texts = (...l) => all(...l).map((x) => x.text), find = (l, key) => l.find((x) => x.key === key);

test('zelfde ingrediënt telt bij elkaar op', () => {
  assert.deepEqual(texts(r('A', '400 g rundergehakt', '1 ui'), r('B', '300 g rundergehakt', '4 uien')), ['700 g rundergehakt', '5 uien']);
  assert.deepEqual(texts(r('A', '400 g rundergehakt'), r('B', '1 kg rundergehakt')), ['1,4 kg rundergehakt']);
  assert.deepEqual(texts(r('A', '500 ml runderbouillon'), r('B', '1,5 liter runderbouillon')), ['2 liter runderbouillon']);
  assert.deepEqual(texts(r('A', '1 rode paprika'), r('B', "2 rode paprika's")), ["3 rode paprika's"]);
  assert.deepEqual(texts(r('A', '2 tenen knoflook'), r('B', '1 teen knoflook')), ['3 tenen knoflook']);
  assert.deepEqual(texts(r('A', '1 ei'), r('B', '3 eieren')), ['4 eieren']);
});

test('verschillende maten van hetzelfde worden één regel', () => {
  assert.deepEqual(texts(r('A', '2 tl sambal oelek'), r('B', '1 el sambal oelek')), ['1½ el sambal oelek'], 'theelepels en eetlepels');
  assert.deepEqual(texts(r('A', '4 tomaten'), r('B', '1 kg tomaten')), ['1,4 kg tomaten'], 'stuks en kilo');
  assert.deepEqual(texts(r('A', '1 winterpeen'), r('B', '1 kg winterpeen')), ['1,15 kg winterpeen']);
  assert.deepEqual(texts(r('A', '1 bosje peterselie'), r('B', '1 el peterselie')), ['1 bosje peterselie'], 'een bosje is genoeg');
  assert.ok(!/,\d{2,}|NaN|undefined/.test(W.merge(BOOK.map((x) => ({ r: x, f: 1 }))).map((x) => x.text).join('|').replace(/\d,\d\d? (kg|liter)/g, '')), 'alle recepten samen: nette getallen');
});

test('aantal personen en voor welke gerechten', () => {
  const a = { r: r('A', '400 g rijst', '1 ui', '1 blik mais'), f: 0.5 }, b = { r: r('B', '300 g rijst'), f: 0.5 }, l = all(a, b);
  assert.deepEqual(l.map((x) => x.text), ['350 g rijst', '1 ui', '1 blik mais'], 'een half blik of een halve ui koop je niet');
  assert.deepEqual(find(l, 'rijst').from, ['A', 'B']);
  const z = all(r('A', 'zout', 'olijfolie', '400 g rijst'));
  assert.deepEqual(z.map((x) => x.pantry), [true, true, false]);
});

test('elk ingrediënt uit alle recepten geeft een leesbare regel die de app zelf ook weer begrijpt', () => {
  for (const x of BOOK) for (const it of W.merge([{ r: x, f: 1 }])) {
    assert.ok(it.name && !/undefined|NaN/.test(it.text), x.n + ': ' + it.text);
    if (it.need && !it.how.includes('+')) { const p = R.parseLine(it.text); assert.ok(p && p.qty > 0, x.n + ': ' + it.text); }
  }
});

test('hoeveel pakken', () => {
  const it = (line) => W.merge([{ r: r('A', line), f: 1 }])[0], z = (unit, amount) => ({ unit, amount });
  assert.equal(W.packs(it('1,4 kg rundergehakt'), z('g', 500)), 3);
  assert.equal(W.packs(it('375 g rijst'), z('g', 350)), 1, 'een klein beetje te weinig mag');
  assert.equal(W.packs(it('6 uien'), z('g', 1000)), 1, 'zes uien zitten in een kilo');
  assert.equal(W.packs(it('12 eieren'), null), 2, 'eieren gaan per doos');
  assert.equal(W.packs(it('2 blikken tonijn'), null), 2);
  assert.equal(W.packs(it('3 el ketjap manis'), z('ml', 250)), 1);
  assert.equal(W.packsFor('1,4 kg', 'Rundergehakt', { name: 'Rundergehakt', size: '300 g' }), 5);
  assert.equal(W.packsFor('6', 'Uien', { name: 'Gele uien', size: '1 kg' }), 1);
});

test('wat kost het ongeveer', () => {
  const it = W.merge([{ r: r('A', '800 g rundergehakt'), f: 1 }])[0], p = (shop, price, size = '400 g') => ({ name: shop + ' Rundergehakt', size, offers: [{ shop, price }] });
  const opts = [p('Jumbo', 4), p('Dirk', 3), p('Plus', 5)];
  assert.deepEqual([W.cost(it, opts).price, W.cost(it, opts).packs], [8, 2], 'de middelste winkel, twee pakken');
  assert.equal(W.cost(it, opts, [], ['Dirk']).price, 6, 'alleen jouw winkel');
  assert.equal(W.cost(it, opts, [], ['Aldi']), null);
  const deal = { key: 'lidl', shop: 'Lidl', product: 'Rundergehakt', size: '500 g', price: 3, normal: 5, deal: '', note: '', until: '2099-01-01' };
  const c = W.cost(it, opts, [deal]);
  assert.deepEqual([c.price, c.shop, c.deal], [6, 'Lidl', true], 'een aanbieding als die lager is');
  assert.equal(W.cost(it, opts, [{ ...deal, product: 'Gehaktkruiden' }]).price, 8, 'iets anders telt niet');
  assert.equal(W.cost(it, [], []), null, 'niets gevonden: geen prijs');
  const ui = W.merge([{ r: r('A', '4 uien'), f: 1 }])[0];
  assert.equal(W.cost(ui, [{ name: 'Uien', size: '', offers: [{ shop: 'Dirk', price: 1.2 }] }]).price, 1.2, 'maat onbekend: uien zitten in een zak');
});

test('gerechten kiezen: avondeten, met afwisseling, en eerst wat goedkoop is', () => {
  let s = 1; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 40; i++) {
    const l = W.choose(BOOK, [], 5, { rnd });
    assert.equal(new Set(l).size, 5); assert.ok(l.every(D.dinner));
    assert.ok(l.filter((x) => x.i.some((y) => /spaghetti|penne|macaroni|fusilli|tagliatelle|lasagne/.test(y))).length <= 2, 'niet elke dag pasta: ' + l.map((x) => x.n));
    assert.ok(l.filter((x) => /soep/i.test(x.n)).length <= 2);
  }
  const first = ['Hutspot', 'Nasi goreng'].map((n) => BOOK.find((x) => x.n === n)), have = [BOOK.find((x) => x.n === 'Lasagne')];
  const l = W.choose(BOOK, have, 4, { first, rnd });
  assert.ok(first.every((x) => l.includes(x)) && !l.includes(have[0]));
  assert.ok(W.choose(BOOK, [], 5, { ok: (x) => x.v, rnd }).every((x) => x.v));
  assert.equal(W.choose(BOOK, [], 5, { ok: () => false }).length, 0);
});
