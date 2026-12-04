const test = require('node:test');
const assert = require('node:assert');
const H = require('../lib/history');
const M = require('../lib/match');
const D = 24 * 3600e3;

test('commitsUrl: laatste versie van het supermarktbestand tot een datum', () => {
  const u = H.commitsUrl(Date.UTC(2026, 9, 21, 8));
  assert.ok(u.startsWith('https://api.github.com/repos/supermarkt/checkjebon/commits?'));
  const p = new URL(u).searchParams;
  assert.strictEqual(p.get('path'), 'data/supermarkets.json');
  assert.strictEqual(p.get('until'), '2026-10-21T08:00:00.000Z');
  assert.strictEqual(p.get('per_page'), '1');
});

test('pickCommit: sha en datum, of niets bij een fout of leeg antwoord', () => {
  assert.deepStrictEqual(H.pickCommit([{ sha: 'abc123', commit: { committer: { date: '2026-10-20T05:33:54Z' } } }]), { sha: 'abc123', date: Date.parse('2026-10-20T05:33:54Z') });
  assert.strictEqual(H.pickCommit([]), null);
  assert.strictEqual(H.pickCommit({ message: 'API rate limit exceeded' }), null);
  assert.strictEqual(H.pickCommit([{ sha: 'x' }]), null);
});

test('snapshotUrls: jsDelivr eerst, GitHub als terugval', () => {
  assert.deepStrictEqual(H.snapshotUrls('abc123'), [
    'https://cdn.jsdelivr.net/gh/supermarkt/checkjebon@abc123/data/supermarkets.json',
    'https://raw.githubusercontent.com/supermarkt/checkjebon/abc123/data/supermarkets.json',
  ]);
});

test('snapshotFresh: bewaarde versie bruikbaar als hij 25 tot 37 dagen oud is', () => {
  const now = 100 * D;
  assert.strictEqual(H.snapshotFresh({ sha: 'a', date: now - 30 * D }, now), true);
  assert.strictEqual(H.snapshotFresh({ sha: 'a', date: now - 26 * D }, now), true);
  assert.strictEqual(H.snapshotFresh({ sha: 'a', date: now - 20 * D }, now), false);
  assert.strictEqual(H.snapshotFresh({ sha: 'a', date: now - 40 * D }, now), false);
  assert.strictEqual(H.snapshotFresh(null, now), false);
});

test('compareThenNow: per winkel toen en nu, met productnaam en zekerheid; altijd van laag naar hoog (nu, anders toen)', () => {
  const m = (chain, price, name, confidence = 'hoog', size = '650 g') => ({ chain, price, name, size, confidence });
  const r = H.compareThenNow([m('jumbo', 3.09, 'Calvé Pindakaas'), m('ah', 3.19, 'Calvé Pindakaas')], [m('dirk', 2.99, 'Calvé pindakaas', 'middel'), m('jumbo', 2.79, 'Calvé Pindakaas'), m('plus', 2.59, 'Calvé Pindakaas')]);
  assert.deepStrictEqual(r, [
    { chain: 'plus', then: null, now: 2.59, diff: null, name: 'Calvé Pindakaas', size: '650 g', sure: true, other: false },
    { chain: 'jumbo', then: 3.09, now: 2.79, diff: -0.3, name: 'Calvé Pindakaas', size: '650 g', sure: true, other: false },
    { chain: 'dirk', then: null, now: 2.99, diff: null, name: 'Calvé pindakaas', size: '650 g', sure: false, other: false },
    { chain: 'ah', then: 3.19, now: null, diff: null, name: 'Calvé Pindakaas', size: '650 g', sure: true, other: false },
  ]);
  assert.deepStrictEqual(H.compareThenNow([], []), []);
});

test('compareThenNow: toen een ander product gevonden dan nu: geen verschil berekenen', () => {
  const r = H.compareThenNow([{ chain: 'lidl', price: 2.49, name: 'Calvé pindakaas', size: '350 g', confidence: 'hoog' }], [{ chain: 'lidl', price: 2.69, name: 'Calvé 100% pindakaas', size: '350 g', confidence: 'hoog' }]);
  assert.strictEqual(r[0].diff, null);
  assert.strictEqual(r[0].other, true);
  assert.strictEqual(r[0].then, 2.49);
});

test('findMatchesRaw: zelfde uitkomst als findMatches, zonder alle producten voor te bereiden', () => {
  const raw = [
    { n: 'ah', d: [{ n: 'Calvé Pindakaas', l: 'a', p: 3.19, s: '650 g' }, { n: 'AH Halfvolle melk', l: 'b', p: 1.15, s: '1 l' }] },
    { n: 'jumbo', d: [{ n: 'Calvé Pindakaas', l: 'c', p: 3.09, s: '650 g' }, { n: 'Hagelslag', l: 'd', p: 2, s: '400 g' }] },
  ];
  const q = M.buildQuery({ name: 'Pindakaas', brand: 'Calvé', qty: '650 g' });
  const prepared = raw.map((c) => ({ key: c.n, items: c.d.map(M.prepareItem) }));
  assert.deepStrictEqual(M.findMatchesRaw(raw, q), M.findMatches(prepared, q));
  assert.strictEqual(M.findMatchesRaw(raw, q).length, 2);
  assert.deepStrictEqual(M.findMatchesRaw(raw, M.buildQuery({ q: 'chocoladevla' })), []);
});

test('priceVerdict: laagste prijs in maanden, duurder dan normaal, normale prijs, al een jaar gelijk', () => {
  const H2 = require('../lib/history');
  const ser = (prices) => prices.map((p, i) => ({ date: new Date(Date.UTC(2026, 0, 1) + i * 14 * 864e5).toISOString().slice(0, 10), price: p }));
  // 27 metingen (een jaar); laatste half jaar steeds 2,49, daarvoor 2,29
  const a = ser([...Array(14).fill(2.29), ...Array(13).fill(2.49)]);
  assert.deepStrictEqual(H2.priceVerdict(a, 1.99), { kind: 'low', months: 12, min: 2.29, max: 2.49, typical: 2.29 });
  const b = ser([...Array(14).fill(1.99), ...Array(13).fill(2.49)]);
  assert.equal(H2.priceVerdict(b, 2.19).kind, 'low', 'onder alles van het laatste half jaar');
  assert.equal(H2.priceVerdict(b, 2.19).months, 6);
  const c = ser([...Array(20).fill(1.99), ...Array(7).fill(2.09)]);
  const v = H2.priceVerdict(c, 2.49);
  assert.deepStrictEqual([v.kind, v.typical], ['high', 1.99], 'minstens 10% boven wat je meestal betaalt');
  assert.equal(H2.priceVerdict(c, 2.09).kind, 'normal', 'zoals de laatste maanden, niet het laagste');
  assert.deepStrictEqual([H2.priceVerdict(c, 2.05).kind, H2.priceVerdict(c, 2.05).months], ['low', 3], 'lager dan de laatste 3 maanden');
  assert.equal(H2.priceVerdict(ser(Array(27).fill(1.5)), 1.5).kind, 'flat');
  assert.equal(H2.priceVerdict(ser([1.99, 1.99, ...Array(25).fill(0.99)]), 0.99).kind, 'normal', 'al bijna een jaar zo laag: geen koopje meer');
  assert.equal(H2.priceVerdict(ser([...Array(16).fill(2.39), ...Array(11).fill(1.99)]), 1.99).kind, 'low', 'laagste én lager dan meestal');
  assert.equal(H2.priceVerdict(ser([1, 2]), 1), null, 'te weinig metingen');
  assert.equal(H2.priceVerdict([], 1), null);
});
