// Prijsverloop over een jaar: GitHub maakt per product (winkel + productcode) een prijsreeks uit oude versies van het
// supermarktbestand, verdeeld over 256 kleine bestanden; de app haalt alleen het bestand van het product op.
const test = require('node:test');
const assert = require('node:assert');
const H = require('../lib/history');
const B = require('../tools/prijsverloop/build');

test('histKey en shardOf: vaste sleutel per winkel en productcode, altijd 2 tekens (00–ff)', () => {
  assert.strictEqual(H.histKey('AH', 'wi123/cola', 'Coca-Cola'), 'ah|wi123/cola');
  assert.strictEqual(H.histKey('lidl', '', 'Cola'), 'lidl|Cola', 'zonder code: de naam');
  const s = H.shardOf('ah|wi123/cola');
  assert.match(s, /^[0-9a-f]{2}$/);
  assert.strictEqual(H.shardOf('ah|wi123/cola'), s, 'altijd hetzelfde');
  const spread = new Set(Array.from({ length: 2000 }, (_, i) => H.shardOf('jumbo|p' + i)));
  assert.ok(spread.size > 200, 'netjes verdeeld: ' + spread.size);
});

test('pickDates: elke 14 dagen terug tot een jaar, telkens de laatste versie op of voor die dag, oud naar nieuw', () => {
  const day = 86400e3, now = Date.parse('2026-12-02T12:00:00Z');
  const commits = Array.from({ length: 400 }, (_, i) => ({ sha: 'c' + i, date: now - i * day - 3600e3 }));
  const p = B.pickDates(commits, now);
  assert.strictEqual(p.length, 27);
  assert.strictEqual(p[p.length - 1].sha, 'c0', 'nieuwste eerst gekozen, achteraan in de lijst');
  assert.strictEqual(p[0].sha, 'c364', '26 × 14 = 364 dagen terug');
  assert.ok(p.every((x, i) => i === 0 || x.date > p[i - 1].date));
  const gaps = [{ sha: 'a', date: now - 2 * day }, { sha: 'b', date: now - 100 * day }];
  assert.deepStrictEqual(B.pickDates(gaps, now).map((x) => x.sha), ['b', 'a'], 'geen dubbele bij gaten in de geschiedenis');
});

test('build: per product een reeks in centen, null als het product toen niet bestond; meta met datums', () => {
  const snaps = [
    { date: '2026-06-01', data: [{ n: 'ah', d: [{ n: 'Coca-Cola', l: 'wi1/cola', p: 1.99, s: '1,5 l' }] }, { n: 'lidl', d: [{ n: 'Cola', l: '', p: 0.79, s: '1,5 l' }] }] },
    { date: '2026-09-01', data: [{ n: 'ah', d: [{ n: 'Coca-Cola', l: 'wi1/cola', p: 2.19, s: '1,5 l' }, { n: 'Nieuw', l: 'wi2/nieuw', p: 1, s: '' }] }] },
    { date: '2026-12-01', data: [{ n: 'ah', d: [{ n: 'Coca-Cola', l: 'wi1/cola', p: 2.29, s: '1,5 l' }, { n: 'Nieuw', l: 'wi2/nieuw', p: 1.1, s: '' }, { n: 'Kapot', l: 'x', p: 'n.v.t.', s: '' }] }] },
  ];
  const out = B.build(snaps, '2026-12-02T05:00:00Z');
  assert.deepStrictEqual(out.meta.dates, ['2026-06-01', '2026-09-01', '2026-12-01']);
  assert.strictEqual(out.meta.shards, 256);
  const get = (k) => (out.shards[H.shardOf(k)] || {})[k];
  assert.deepStrictEqual(get('ah|wi1/cola'), [199, 219, 229]);
  assert.deepStrictEqual(get('ah|wi2/nieuw'), [null, 100, 110]);
  assert.deepStrictEqual(get('lidl|Cola'), [79, null, null]);
  assert.strictEqual(get('ah|x'), undefined, 'geen geldige prijs: niet opgenomen');
});

test('seriesFor, lowestSeries en yearSummary: reeks in euro, laagste per meetmoment, verschil in procenten', () => {
  const meta = { dates: ['2026-06-01', '2026-09-01', '2026-12-01'] };
  const shard = { 'ah|wi1': [199, 219, 229], 'lidl|x': [209, null, 199] };
  const ah = H.seriesFor(meta, shard, 'ah|wi1'), li = H.seriesFor(meta, shard, 'lidl|x');
  assert.deepStrictEqual(ah, [{ date: '2026-06-01', price: 1.99 }, { date: '2026-09-01', price: 2.19 }, { date: '2026-12-01', price: 2.29 }]);
  assert.deepStrictEqual(li.map((p) => p.date), ['2026-06-01', '2026-12-01'], 'gaten overgeslagen');
  assert.deepStrictEqual(H.lowestSeries([ah, li]), [{ date: '2026-06-01', price: 1.99 }, { date: '2026-09-01', price: 2.19 }, { date: '2026-12-01', price: 1.99 }]);
  assert.deepStrictEqual(H.yearSummary(ah), { first: ah[0], last: ah[2], min: 1.99, max: 2.29, pct: 15 });
  assert.strictEqual(H.yearSummary([]), null);
  assert.deepStrictEqual(H.seriesFor(meta, null, 'x'), []);
});
