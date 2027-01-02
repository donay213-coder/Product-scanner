const test = require('node:test');
const assert = require('node:assert');
const M = require('../lib/match');
const D = require('../lib/deals');

const L = (v) => ({ v, label: 'l' });

test('bestDeal: andere grootte die per liter flink goedkoper is', () => {
  const same = [{ chain: 'plus', price: 0.89, unit: L(2.697) }, { chain: 'lidl', price: 1.25, unit: L(3.79) }];
  const six = { label: '6 × 33 cl', q: 'Coca-Cola 6 x 330 ml', offers: [{ chain: 'jumbo', price: 4.99, unit: L(2.52) }] };
  const two = { label: '2 l', q: 'Coca-Cola regular 2 l', offers: [{ chain: 'plus', price: 5.96, unit: L(2.98) }, { chain: 'lidl', price: 1.79, unit: L(0.895) }] };
  const st = { label: '8 stuks', q: 'x', offers: [{ chain: 'ah', price: 2, unit: { v: 0.25, label: 'stuk' } }] };
  const d = D.bestDeal(same, { size: [six, two, st], variant: [] });
  assert.deepStrictEqual(d, { label: '2 l', q: 'Coca-Cola regular 2 l', chain: 'lidl', price: 1.79, unit: L(0.895), pct: 67 });
  assert.strictEqual(D.bestDeal(same, { size: [six, st], variant: [] }), null, '7% goedkoper is geen tip waard');
  const weird = { label: '1 l', q: 'y', offers: [{ chain: 'ah', price: 0.1, unit: L(0.1) }] };
  assert.strictEqual(D.bestDeal(same, { size: [weird], variant: [] }), null, '96% goedkoper is vast een fout in de data');
  assert.strictEqual(D.bestDeal([], { size: [two], variant: [] }), null);
  assert.strictEqual(D.bestDeal(same, null), null);
});

const P = (key, arr) => ({ key, items: arr.map(([n, p, s]) => M.prepareItem({ n, l: n, p, s })) });
const chains = [
  P('ah', [['AH Cola', 0.45, '330 ml'], ['AH Cola Zero', 0.45, '330 ml'], ['Coca-Cola Original Taste', 1.05, '330 ml'], ['AH Cola', 0.99, '1,5 l'], ['AH Pindakaas', 2.19, '600 g']]),
  P('jumbo', [['Jumbo Cola Regular', 1.09, '1,5 l']]),
  P('plus', [['PLUS Cola light', 0.4, '330 ml']]),
  P('dirk', [['1 de Beste Cola', 0.42, '330 ml']]),
  P('lidl', [['Cola', 0.39, '0.33 L'], ['Coca Cola reg 250ml', 1.25, '250 ml'], ['Calvé pindakaas', 4.35, '650 g']]),
];
const HOUSE = { ah: ['ah'], jumbo: ['jumbo', 'jumbos'], plus: ['plus'], dirk: ['1 de beste'] };
const GENERIC = ['lidl'];

test('findHouse: huismerk van hetzelfde soort product, zelfde smaak, met besparing per liter', () => {
  const q = M.buildQuery({ name: 'Original Taste', brand: 'Coca-Cola', qty: '33 cl' });
  const same = [{ chain: 'plus', price: 0.89, unit: L(2.697) }];
  const h = D.findHouse(chains, q, same, HOUSE, GENERIC);
  assert.deepStrictEqual(h.map((r) => [r.chain, r.name, r.price, r.pct, r.same]), [
    ['jumbo', 'Jumbo Cola Regular', 1.09, 73, false],
    ['lidl', 'Cola', 0.39, 56, true],
    ['dirk', '1 de Beste Cola', 0.42, 53, true],
    ['ah', 'AH Cola', 0.45, 50, true],
  ]);
  assert.strictEqual(h[3].sizeLabel, '33 cl');
  assert.strictEqual(h[0].q, 'Jumbo Cola Regular 1,5 l');
});

test('findHouse: niets bij een huismerk, een onbekend merk of als het soort product niet te bepalen is', () => {
  const same = [{ chain: 'ah', price: 0.45, unit: L(1.36) }];
  assert.deepStrictEqual(D.findHouse(chains, M.buildQuery({ name: 'Cola', brand: 'AH', qty: '33 cl' }), same, HOUSE, GENERIC), []);
  assert.deepStrictEqual(D.findHouse(chains, M.buildQuery({ q: 'cola 33 cl' }), same, HOUSE, GENERIC), []);
  assert.deepStrictEqual(D.findHouse(chains, M.buildQuery({ name: 'Nutella', brand: 'Nutella', qty: '400 g' }), [{ chain: 'ah', price: 3.99, unit: { v: 9.98, label: 'kg' } }], HOUSE, GENERIC), []);
  assert.deepStrictEqual(D.findHouse(chains, M.buildQuery({ name: 'Original Taste', brand: 'Coca-Cola', qty: '33 cl' }), [], HOUSE, GENERIC), [], 'zonder eigen prijs geen vergelijking');
});

test('findHouse: duurder huismerk wordt niet getoond', () => {
  const q = M.buildQuery({ name: 'Pindakaas', brand: 'Calvé', qty: '650 g' });
  const cheap = [{ chain: 'lidl', price: 1.0, unit: { v: 1.54, label: 'kg' } }];
  assert.deepStrictEqual(D.findHouse(chains, q, cheap, HOUSE, GENERIC), []);
  const dear = [{ chain: 'lidl', price: 4.35, unit: { v: 6.69, label: 'kg' } }];
  assert.deepStrictEqual(D.findHouse(chains, q, dear, HOUSE, GENERIC).map((r) => [r.chain, r.name, r.pct]), [['ah', 'AH Pindakaas', 45]]);
});

const basket = [
  { name: 'Melk', qty: 2, pm: { Dirk: 0.99, 'Albert Heijn': 1.29, Jumbo: 1.19 } },
  { name: 'Pindakaas', qty: 1, pm: { Dirk: 3.5, 'Albert Heijn': 2.49, Jumbo: 2.79 } },
  { name: 'Cola', qty: 1, pm: { Dirk: 0.77, 'Albert Heijn': 1.05 } },
  { name: 'Kaas', qty: 1, pm: { Dirk: 5.99, 'Albert Heijn': 4.99, Jumbo: 5.49 } },
];

test('bestPair: goedkoopste verdeling over twee winkels, vergeleken met de beste enkele winkel', () => {
  const r = D.bestPair(basket);
  assert.deepStrictEqual(r.shops, ['Albert Heijn', 'Dirk']);
  assert.strictEqual(r.total, 10.23);
  assert.strictEqual(r.have, 4);
  assert.deepStrictEqual(r.single, { shop: 'Albert Heijn', total: 11.11, have: 4 });
  assert.strictEqual(r.saving, 0.88);
  assert.deepStrictEqual(r.picks.map((p) => [p.name, p.shop, p.price, p.qty]), [['Melk', 'Dirk', 0.99, 2], ['Pindakaas', 'Albert Heijn', 2.49, 1], ['Cola', 'Dirk', 0.77, 1], ['Kaas', 'Albert Heijn', 4.99, 1]]);
});

test('bestPair: geen advies als één winkel al het goedkoopst is of er te weinig is', () => {
  const one = basket.map((b) => ({ ...b, pm: { ...b.pm, Lidl: 0.1 } }));
  assert.strictEqual(D.bestPair(one), null, 'Lidl is overal het goedkoopst');
  assert.strictEqual(D.bestPair(basket.slice(0, 1)), null, 'één product');
  assert.strictEqual(D.bestPair([]), null);
  const gap = [{ name: 'A', qty: 1, pm: { X: 1 } }, { name: 'B', qty: 1, pm: { Y: 1 } }];
  const g = D.bestPair(gap);
  assert.deepStrictEqual([g.shops, g.have, g.single.have], [['X', 'Y'], 2, 1], 'twee winkels hebben samen alles, één winkel niet');
});

test('lijstje delen: inpakken en uitpakken, ook met vreemde tekens', () => {
  const items = [{ name: "Dr. Oetker's pizza & co", qty: 2, ean: '8718452000000', price: 3.49, mq: { name: 'Pizza', brand: 'Dr. Oetker', qty: '350 g' }, pm: { Jumbo: 3.49 }, done: false }, { name: 'Melk', qty: 1, ean: '', price: null, done: true }];
  const s = D.encodeList('Jumbo', items);
  assert.ok(!/[\s#&]/.test(s), 'veilig in een link: ' + s.slice(0, 40));
  const back = D.decodeList(s);
  assert.deepStrictEqual(back, { shop: 'Jumbo', items: [{ name: "Dr. Oetker's pizza & co", qty: 2, ean: '8718452000000', price: 3.49, mq: { name: 'Pizza', brand: 'Dr. Oetker', qty: '350 g' } }, { name: 'Melk', qty: 1, ean: '', price: null }] });
});

test('lijstje delen: onbetrouwbare links worden opgeschoond of geweigerd', () => {
  assert.strictEqual(D.decodeList('geen json'), null);
  assert.strictEqual(D.decodeList(encodeURIComponent(JSON.stringify({ v: 1, s: 'Jumbo', i: [] }))), null, 'leeg lijstje');
  const bad = encodeURIComponent(JSON.stringify({ v: 1, s: '<b>' + 'x'.repeat(100), i: [['<img src=x>', 1e9, 'abc123', -5, { name: 7, q: 'y'.repeat(500) }], ['', 1], ...Array.from({ length: 300 }, (_, k) => ['p' + k, 1])] }));
  const r = D.decodeList(bad);
  assert.strictEqual(r.shop.length, 40);
  assert.deepStrictEqual(r.items[0], { name: '<img src=x>', qty: 99, ean: '123', price: null, mq: { q: 'y'.repeat(200) } });
  assert.strictEqual(r.items.length, 200, 'lege naam overgeslagen, hooguit 200 producten');
});

test('findHouse: "Biologisch PLUS" blijft biologisch (geen gewone melk)', () => {
  const ch = [P('plus', [['Biologisch PLUS Halfvolle melk', 0.99, '1 l'], ['PLUS Halfvolle melk', 1.05, '1 l']])];
  const q = M.buildQuery({ name: 'Halfvolle melk', brand: 'Campina', qty: '1 l' });
  const h = D.findHouse(ch, q, [{ chain: 'ah', price: 1.46, unit: L(1.46) }], { plus: ['plus', 'biologisch plus'] }, []);
  assert.deepStrictEqual(h.map((r) => r.name), ['PLUS Halfvolle melk']);
});

test('cheaperInCategory: zelfde soort (categorie), ander merk, goedkoper per kilo; geen merk zelf, geen andere smaak, geen datafouten', () => {
  const M = require('../lib/match');
  const P = (n, p, s) => M.prepareItem({ n, p, s, l: n });
  const chains = [
    { key: 'ah', items: [P('AH Hazelnootpasta', 1.89, '400 g'), P('AH Hazelnootpasta zero suiker', 2.29, '350 g'), P('Nutella', 3.29, '400 g')] },
    { key: 'lidl', items: [P('Choco Nussa hazelnootpasta', 1.99, '750 g'), P('Lidl Hazelnootpasta', 2.49, '750 g'), P('Lidl Hazelnootpasta', 1.39, '400 g')] },
    { key: 'jumbo', items: [P('Jumbo Hazelnootpasta drink', 1.99, '1 l'), P('Jumbo Hazelnootpasta', 0.10, '400 g')] },
    { key: 'plus', items: [P('Pindakaas', 1.49, '350 g'), P('Ferrero hazelnootpasta', 2.0, '400 g')] },
  ];
  const q = M.buildQuery({ name: 'Nutella', brand: 'Ferrero', qty: '400 g' });
  const same = [{ chain: 'jumbo', price: 3.19, unit: { v: 7.975, label: 'kg' } }];
  const r = D.cheaperInCategory(chains, "Hazelnootpasta's", q, same);
  assert.deepStrictEqual(r.map((x) => [x.chain, x.name, x.pct]), [['lidl', 'Lidl Hazelnootpasta', 58], ['ah', 'AH Hazelnootpasta', 41]],
    'per winkel de goedkoopste per kilo; andere smaak (choco, ook al goedkoper), zero, liter, 97% goedkoper (datafout) en het eigen merk vallen af');
  assert.ok(r.every((x) => x.unit.label === 'kg' && x.sizeLabel && x.q && x.kind === 'categorie'));
  assert.deepStrictEqual(D.cheaperInCategory(chains, "Hazelnootpasta's", q, []), [], 'zonder eigen prijs niets te vergelijken');
  assert.deepStrictEqual(D.cheaperInCategory(chains, '', q, same), []);
  // gescand product met smaak (zero): alleen alternatieven met dezelfde smaak
  const z = M.buildQuery({ name: 'Coca-Cola Zero', brand: 'Coca-Cola', qty: '1,5 l' });
  const colas = [{ key: 'ah', items: [P('AH Cola zero', 0.99, '1,5 l'), P('AH Cola', 0.89, '1,5 l')] }];
  assert.deepStrictEqual(D.cheaperInCategory(colas, "Cola's", z, [{ chain: 'ah', price: 2.29, unit: { v: 1.527, label: 'l' } }]).map((x) => x.name), ['AH Cola zero']);
  // smaak: per winkel liever dezelfde smaak, ook als een andere smaak goedkoper is
  const plain = M.buildQuery({ name: 'Coca-Cola', brand: 'Coca-Cola', qty: '1,5 l' });
  const two = [{ key: 'ah', items: [P('AH Cola', 0.89, '1,5 l'), P('AH Cola cherry', 0.69, '1,5 l')] }];
  assert.deepStrictEqual(D.cheaperInCategory(two, "Cola's", plain, [{ chain: 'ah', price: 2.29, unit: { v: 1.527, label: 'l' } }]).map((x) => x.name), ['AH Cola'], 'gewone cola, niet de goedkopere cherry');
  const only = [{ key: 'lidl', items: [P('Lidl Cola cherry', 0.69, '1,5 l')] }];
  assert.deepStrictEqual(D.cheaperInCategory(only, "Cola's", plain, [{ chain: 'ah', price: 2.29, unit: { v: 1.527, label: 'l' } }]), [], 'alleen een andere smaak: geen alternatief');
});

test('shopPlan: advies 1 winkel als meer winkels minder dan de drempel (€ 3) scheelt, met wat je dan wel zou besparen', () => {
  const p = D.shopPlan(basket);
  assert.equal(p.advice, 1);
  assert.equal(p.reason, 'single');
  assert.deepStrictEqual(p.options.map((o) => [o.n, o.shops, o.total, o.saving]), [[1, ['Albert Heijn'], 11.11, 0], [2, ['Albert Heijn', 'Dirk'], 10.23, 0.88]]);
  assert.equal(p.options.find((o) => o.n === 3), undefined, 'derde winkel levert niets op: geen optie');
  const low = D.shopPlan(basket, { threshold: 0.5 });
  assert.deepStrictEqual([low.advice, low.reason], [2, 'cheaper']);
});

test('shopPlan: drie winkels als elke extra winkel genoeg scheelt; drempel geldt per extra winkel', () => {
  const b3 = [{ name: 'P1', qty: 1, pm: { X: 5, Y: 10, Z: 10 } }, { name: 'P2', qty: 1, pm: { X: 10, Y: 5, Z: 10 } }, { name: 'P3', qty: 1, pm: { X: 10, Y: 10, Z: 5 } }];
  const p = D.shopPlan(b3);
  assert.equal(p.advice, 3);
  assert.deepStrictEqual(p.options.map((o) => [o.n, o.total, o.saving]), [[1, 25, 0], [2, 20, 5], [3, 15, 10]]);
  assert.equal(D.shopPlan(b3, { threshold: 6 }).advice, 1, '2 winkels scheelt 5 (< 6); 3 winkels 10 (< 2 × 6)');
  assert.equal(D.shopPlan(b3, { max: 2 }).options.length, 2, 'hooguit 2 winkels als je dat kiest');
});

test('shopPlan: alleen Mijn winkels; geen van jouw winkels heeft prijzen: alle winkels', () => {
  const p = D.shopPlan(basket, { mine: ['dirk', 'Jumbo'] });
  assert.equal(p.mine, 'used');
  assert.deepStrictEqual(p.options.map((o) => [o.shops, o.total, o.have]), [[['Dirk'], 12.24, 4], [['Jumbo', 'Dirk'], 11.03, 4]]);
  assert.equal(D.shopPlan(basket, { mine: ['Lidl'] }).mine, 'none');
  assert.equal(D.shopPlan(basket, { mine: ['Lidl'] }).options[0].shops[0], 'Albert Heijn');
  assert.equal(D.shopPlan(basket).mine, 'all');
});

test('shopPlan: heeft geen enkele winkel alles, dan meer winkels om alles te hebben', () => {
  const gap = [{ name: 'A', qty: 1, pm: { X: 1 } }, { name: 'B', qty: 1, pm: { Y: 1 } }];
  const p = D.shopPlan(gap);
  assert.deepStrictEqual([p.advice, p.reason, p.options[1].have, p.options[0].have], [2, 'complete', 2, 1]);
  assert.equal(p.options[1].saving, null, 'niet te vergelijken: de ene winkel heeft minder');
  assert.equal(D.shopPlan([]), null);
});

test('gedeeld lijstje zonder winkel (één lijstje, nog geen winkel gekozen)', () => {
  const back = D.decodeList(D.encodeList('', [{ name: 'Melk', qty: 1, ean: '', price: 1.09 }]));
  assert.deepStrictEqual(back, { shop: '', items: [{ name: 'Melk', qty: 1, ean: '', price: 1.09 }] });
});

const S = require('../lib/shops');
test('huismerken: ook de merken van Superunie (Melkan …), AH (Perla, De Zaanse Hoeve …), Jumbo, PLUS, SPAR, Lidl en Aldi', () => {
  for (const k of ['plus', 'spar', 'dirk', 'dekamarkt', 'hoogvliet', 'vomar', 'poiesz', 'coop', 'janlinders']) {
    assert.ok(S.HOUSE[k].includes('melkan') && S.HOUSE[k].includes('daily chef'), `${k}: Superunie-merken`);
  }
  assert.ok(['perla', 'delicata', 'de zaanse hoeve', 'care', 'etos'].every((p) => S.HOUSE.ah.includes(p)), 'AH');
  assert.ok(['la place', 'hema'].every((p) => S.HOUSE.jumbo.includes(p)), 'Jumbo');
  assert.ok(S.HOUSE.plus.includes('gijs') && ['bakkershart', 'foodclub'].every((p) => S.HOUSE.spar.includes(p)), 'PLUS en SPAR');
  assert.ok(['milbona', 'solevita', 'crownfield'].every((p) => S.HOUSE.lidl.includes(p)), 'Lidl');
  assert.ok(['milsani', 'moser roth', 'tandil'].every((p) => S.HOUSE.aldi.includes(p)), 'Aldi');
  assert.ok(!S.HOUSE.ah.includes('melkan') && !S.HOUSE.jumbo.includes('melkan'), 'Superunie-merken niet bij AH of Jumbo');
  // alles in de vorm waarin de supermarktdata vergeleken wordt (kleine letters, zonder accenten of leestekens)
  for (const [k, ps] of Object.entries(S.HOUSE)) for (const p of ps) assert.strictEqual(p, M.norm(p), `${k}: ${p}`);
});

test('findHouse: Melkan bij Dirk is een huismerk; een gescand huismerk (Melkan, Milbona) krijgt geen tip', () => {
  const ch = [P('dirk', [['Melkan Halfvolle melk', 0.99, '1 l'], ['Campina Halfvolle melk', 1.65, '1 l']]), P('ah', [['De Zaanse Hoeve Halfvolle melk', 0.95, '1 l']])];
  const same = [{ chain: 'dirk', price: 1.65, unit: L(1.65) }];
  const h = D.findHouse(ch, M.buildQuery({ name: 'Halfvolle melk', brand: 'Campina', qty: '1 l' }), same, S.HOUSE, S.HOUSE_GENERIC);
  assert.deepStrictEqual(h.map((r) => [r.chain, r.name]), [['ah', 'De Zaanse Hoeve Halfvolle melk'], ['dirk', 'Melkan Halfvolle melk']]);
  for (const brand of ['Melkan', 'Milbona', "G'woon", 'Perla']) {
    assert.deepStrictEqual(D.findHouse(ch, M.buildQuery({ name: 'Halfvolle melk', brand, qty: '1 l' }), same, S.HOUSE, S.HOUSE_GENERIC), [], brand);
  }
});

test('findHouse: een huismerk van één woord telt alleen vooraan in het merk (Dove Men+Care is geen huismerk)', () => {
  const ch = [P('ah', [['Care Shower gel', 1.79, '300 ml']])];
  const same = [{ chain: 'ah', price: 4.99, unit: L(19.96) }];
  const q = (brand) => M.buildQuery({ name: 'Shower gel', brand, qty: '250 ml' });
  assert.deepStrictEqual(D.findHouse(ch, q('Dove Men+Care'), same, S.HOUSE, S.HOUSE_GENERIC).map((r) => r.name), ['Care Shower gel']);
  assert.deepStrictEqual(D.findHouse(ch, q('Care'), same, S.HOUSE, S.HOUSE_GENERIC), []);
  assert.deepStrictEqual(D.findHouse(ch, q('Albert Heijn, Care'), same, S.HOUSE, S.HOUSE_GENERIC), [], 'AH-merk');
});

test('findHouse: smaak als "vanillesmaak" telt als smaak (vanille): naturel blijft naturel', () => {
  const ch = [P('ah', [['De Zaanse Hoeve Yoghurt Griekse stijl vanillesmaak', 1.49, '1 kg'], ['De Zaanse Hoeve Yoghurt Griekse stijl 10% vet', 1.69, '1 kg']]),
    P('plus', [['Melkan yoghurt Griekse stijl aardbeiensmaak', 1.29, '1 kg']])];
  const same = [{ chain: 'jumbo', price: 3.49, unit: { v: 3.49, label: 'kg' } }];
  const h = D.findHouse(ch, M.buildQuery({ name: 'Yoghurt Griekse stijl', brand: 'Mona', qty: '1 kg' }), same, S.HOUSE, S.HOUSE_GENERIC);
  assert.deepStrictEqual(h.map((r) => r.name), ['De Zaanse Hoeve Yoghurt Griekse stijl 10% vet'], 'geen vanille of aardbei bij naturel');
  const v = D.findHouse(ch, M.buildQuery({ name: 'Yoghurt Griekse stijl vanille', brand: 'Mona', qty: '1 kg' }), same, S.HOUSE, S.HOUSE_GENERIC);
  assert.deepStrictEqual(v.map((r) => r.name), ['De Zaanse Hoeve Yoghurt Griekse stijl vanillesmaak'], 'vanille = vanillesmaak');
  const a = D.findHouse(ch, M.buildQuery({ name: 'Yoghurt Griekse stijl aardbei', brand: 'Mona', qty: '1 kg' }), same, S.HOUSE, S.HOUSE_GENERIC);
  assert.deepStrictEqual(a.map((r) => r.name), ['Melkan yoghurt Griekse stijl aardbeiensmaak'], 'aardbei = aardbeiensmaak');
});

test('huismerken: ook merken die alleen bij één winkel liggen (Streeckgenoten, Koggelandse, Vleeschmeesters, Kraakman, Wapenaer)', () => {
  assert.ok(S.HOUSE.ah.includes('streeckgenoten') && S.HOUSE.hoogvliet.includes('koggelandse') && S.HOUSE.dirk.includes('vleeschmeesters'));
  assert.ok(['kraakman', 'wapenaer'].every((p) => S.HOUSE.jumbo.includes(p)));
});

test('lijstje delen: hoeveel je nodig hebt gaat mee', () => {
  const back = D.decodeList(D.encodeList('', [{ name: 'Rundergehakt', qty: 1, amt: '1,4 kg' }, { name: 'Melk', qty: 2 }]));
  assert.equal(back.items[0].amt, '1,4 kg'); assert.equal(back.items[0].mq, undefined); assert.equal(back.items[1].amt, undefined);
});
