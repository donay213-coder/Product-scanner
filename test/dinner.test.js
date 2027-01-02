const test = require('node:test'), assert = require('node:assert');
const D = require('../lib/dinner'), R = require('../lib/recipe');
const BOOK = require('../public/recepten.json');
const o = (shop, product, size, price, normal, deal = '') => ({ key: shop.toLowerCase(), shop, product, size, price, normal, deal, note: '', until: '2099-01-01' });
const fits = (line, product, size = '', b) => D.fits({ ...o('AH', product, size, 2, 3), ...(b ? { b } : {}) }, R.parseLine(line));

test('alleen het echte ingrediënt telt', () => {
  for (const [l, p, s] of [['400 g rundergehakt', 'Extra mager rundergehakt', '400 g'], ['400 g rundergehakt', 'Half-om-Half Gehakt', 'Per kilo'], ['400 g kipfilet', 'Jumbo Scharrel Kipfilet', '300 g'], ['1 courgette', 'Jumbo Courgette', ''],
    ['300 g garnalen', 'Cocktailgarnalen', '400 g'], ['1 rookworst', 'Unox Gelderse rookworst', '285 g'], ['2 preien', 'Prei', '2 stuks'], ['150 g geraspte kaas', 'AH Geraspte kaas speciaal voor pizza', '150 g'], ['4 hamburgers', 'Runderhamburgers', '540 g']])
    assert.ok(fits(l, p, s, p.startsWith('Unox') ? 'Unox' : ''), l + ' ← ' + p);
  for (const [l, p, s, b] of [['400 g kipfilet', 'Gerookte Kipfilet', '300 g'], ['400 g kipfilet', 'Kipfilet gebraden', '300 g'], ['1 rode paprika', 'Croky paprika', '200 g', 'Croky'], ['2 blikken tonijn', 'Plus Pizza tonijn', '355 g'],
    ['2 blikken tonijn', 'Pets Unlimited Delidrink tonijn', '135 g'], ['1 appel', 'AH Appel witlof M', '335 g'], ['125 g mozzarella', 'AH Focaccia mozzarella', ''], ['600 g spinazie', 'Hak Spinazie', '630 g', 'Hak'], ['600 g spinazie', 'Marqt Spinazie pesto', '400 g'],
    ['4 hamburgers', 'Silvo Mix voor hamburger', '38 g'], ['1 rookworst', 'Zuurkoolstamppot met rookworst', '500 g'], ['300 g garnalen', 'Gyoza met garnalen', '400 g'], ['4 tomaten', 'Heinz Tomaten Gepeld', '400 g', 'Heinz'], ['2 biefstukken', 'Redefine meat Biefstuk', '200 g', 'Redefine meat'],
    ['400 g rundergehakt', 'Biologisch PLUS Rundergehakt', '500 g', 'Biologisch PLUS'], ['1,5 kg kruimige aardappelen', 'Kruimige of vastkokende aardappelen', '1 kg']])
    assert.ok(!fits(l, p, s, b), l + ' ↚ ' + p);
  assert.ok(!fits('400 g kipfilet', 'Kipfilet', '100 g'), 'een pakje van 100 gram is te weinig');
  assert.ok(!D.fits({ ...o('AH', 'Kipfilet', '400 g', 2, 3), note: 'alleen online' }, R.parseLine('400 g kipfilet')));
});

test('hoeveel scheelt een aanbieding', () => {
  const s = (...a) => D.saves(o('AH', 'x', '', ...a));
  assert.equal(s(3, 4), 1);
  assert.equal(s(null, 4, '1+1 gratis'), 2);
  assert.equal(s(null, 3, '2+1 gratis'), 1);
  assert.equal(s(null, 4, '2e halve prijs'), 1);
  assert.equal(s(null, 3, '2 voor € 5,00'), 0.5);
  assert.equal(s(null, 7.49, '2 voor € 7,49'), 0, 'gewone prijs is ook al voor twee');
  assert.equal(s(null, 3, 'korting bij meer stuks'), 0);
  assert.equal(s(5, null), 0.4, 'gewone prijs onbekend: telt een klein beetje');
});

test('wat kost het voor dit recept', () => {
  const c = (line, ...a) => D.costs(o('AH', ...a), R.parseLine(line));
  assert.equal(c('400 g rundergehakt', 'Gehakt', '1 kg', 6, 9), 2.4);
  assert.equal(c('4 zalmfilets', 'Zalmfilet', '500 g', 8, 12), 8);
  assert.equal(c('1 broccoli', 'Broccoli', '400 g', 1.99, 2.5), 1.99);
});

const week = [o('Lidl', 'Rundergehakt', '500 g', 4, 6), o('Lidl', 'Geraspte kaas', '150 g', 1, 2), o('Jumbo', 'Zalmfilet', '500 g', 5.5, 9), o('AH', 'Broccoli', '400 g', 1, 2), o('Dirk', 'Rookworst', '275 g', 2, 4), o('Plus', 'Kipfilet', '500 g', 4, 6)];
test('vandaag: drie gerechten, elke dag andere, met de winkel erbij', () => {
  const d = (n, l = week, x = {}) => D.today(BOOK, l, { n, ...x }), a = d(20000);
  assert.equal(a.length, 3);
  assert.equal(new Set(a.map((x) => x.main)).size, 3, 'niet drie keer gehakt');
  assert.deepEqual(a.map((x) => x.r.n), d(20000).map((x) => x.r.n), 'de hele dag hetzelfde');
  const all = [0, 1, 2, 3, 4, 5, 6].map((n) => d(20000 + n).map((x) => x.r.n));
  for (let i = 1; i < 7; i++) assert.ok(!all[i].some((n) => all[i - 1].includes(n)), 'niet hetzelfde als gisteren: ' + all[i]);
  assert.ok(new Set(all.flat()).size >= 15, 'afwisseling in een week');
  for (const x of a) { assert.ok(D.dinner(x.r) && x.shop && x.items.length && x.items.every((i) => i.offer.shop === x.shop && x.r.i[i.i]), x.r.n); }
  const mac = [...Array(40).keys()].flatMap((n) => d(n)).find((x) => x.main === 'gehakt' && x.items.length > 1);
  assert.deepEqual(mac.items.map((i) => i.name).slice(0, 2), ['gehakt', 'geraspte kaas'], 'eerst waar het om draait');
  assert.deepEqual(d(1, []), []); assert.deepEqual(d(1, [o('AH', 'Geraspte kaas', '150 g', 1, 2)]), [], 'alleen kaas maakt nog geen goedkoop recept');
  assert.ok(!d(3, [o('AH', 'Broccoli', '400 g', 1, 2)]).some((x) => x.r.i.some((i) => /zalm|kipfilet/.test(i))), 'zalm met broccoli is niet goedkoop door de broccoli');
  assert.deepEqual(d(1, [o('AH', 'Runderriblappen', '500 g', 9, 12)]), [], 'ook met korting te duur');
});

test('maat bij de prijs', () => {
  const s = (z) => D.sizeText(o('AH', 'Kipfilet', z, 2, 3));
  assert.deepEqual([s('500 g'), s('Per kilo'), s('schaal 250 gram'), s('1,5 l'), s('2 stuks'), s('')], ['500 g', '1 kg', '250 g', '1,5 l', '', '']);
});

test('voorkeuren', () => {
  const l = (p) => [...Array(20).keys()].flatMap((n) => D.today(BOOK, week, { n, ok: D.okFor(p) })).map((x) => x.r);
  assert.ok(l({ vegetarian: true }).length && l({ vegetarian: true }).every((r) => r.v));
  assert.equal(l({ vegan: true }).length, 0);
  assert.ok(l({ halal: true }).length && !l({ halal: true }).some((r) => r.i.some((i) => /gehakt|kip|worst|spek|ham\b|wijn|bier/.test(i))));
});

test('snel genoeg voor een telefoon', () => {
  const many = [...Array(900).keys()].map((i) => ({ ...week[i % week.length], product: week[i % week.length].product + (i % 3 ? ' soort' + i : '') })), t = process.hrtime.bigint();
  D.today(BOOK, many, { n: 1 });
  assert.ok(Number(process.hrtime.bigint() - t) / 1e6 < 1500);
});
