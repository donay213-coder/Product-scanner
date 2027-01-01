const test = require('node:test');
const assert = require('node:assert');
const { hashes, resolve } = require('../tools/datums/build');
const K = require('../lib/koopwizer');

// 40 dagelijkse versies, nieuwste eerst. ah verandert elke dag, plus voor het laatst op versie 25, spar nooit.
const day = (i) => new Date(Date.parse('2026-12-12') - i * 864e5).toISOString().slice(0, 10);
const commits = Array.from({ length: 40 }, (_, i) => ({ sha: 's' + i, date: day(i) }));
const file = (i) => [{ n: 'ah', d: [{ n: 'Melk', l: 'wi1', p: 1 + i / 100, s: '1 l' }] }, { n: 'plus', d: [{ n: 'Melk', l: 'm', p: i <= 25 ? 1.09 : 0.99, s: '1 l' }] },
  { n: 'spar', d: [{ n: 'Melk', l: 'm', p: 1.29, s: '1 l' }] }, { n: 'aldi', d: [] }];
const loader = () => { const seen = []; return { seen, load: async (sha) => { seen.push(sha); return file(+sha.slice(1)); } }; };

test('datums: zoekt per winkel terug sinds wanneer de prijzen stilstaan', async () => {
  const l = loader(), r = await resolve(commits, l.load, null);
  assert.deepStrictEqual(Object.fromEntries(Object.entries(r.winkels).map(([k, x]) => [k, x.d])), { ah: day(0), plus: day(25), spar: day(39) });
  assert.strictEqual(r.bestand, '2026-12-12');
  assert.ok(l.seen.length <= 16, 'weinig downloads: ' + l.seen.length);
  assert.strictEqual(new Set(l.seen).size, l.seen.length, 'elke versie hooguit één keer');
});

test('datums: daarna één download per dag; alleen een veranderde winkel krijgt de nieuwe datum', async () => {
  const eerst = await resolve(commits, loader().load, null), l = loader();
  const nieuw = [{ sha: 'x', date: '2026-12-13' }, ...commits];
  const r = await resolve(nieuw, async (sha) => { l.seen.push(sha); return file(sha === 'x' ? -1 : 0); }, eerst);
  assert.deepStrictEqual(l.seen, ['x']);
  assert.deepStrictEqual([r.winkels.ah.d, r.winkels.plus.d, r.bestand], ['2026-12-13', day(25), '2026-12-13']);
});

test('datums: lukt terugzoeken niet, dan geen datum voor die winkel (en dus geen bewering in de app)', async () => {
  const r = await resolve(commits, async (sha) => { if (sha !== 's0') throw new Error('weg'); return file(0); }, null);
  assert.deepStrictEqual(r.winkels, {});
  assert.deepStrictEqual(K.readDates(r), {});
});

test('datums: de volgorde van de producten maakt niet uit, een prijs wel; de app leest het bestand', async () => {
  const a = { n: 'x', d: [{ n: 'A', p: 1 }, { n: 'B', p: 2 }] }, b = { n: 'x', d: [{ n: 'B', p: 2 }, { n: 'A', p: 1 }] }, c = { n: 'x', d: [{ n: 'B', p: 2.1 }, { n: 'A', p: 1 }] };
  assert.strictEqual(hashes([a]).x, hashes([b]).x);
  assert.notStrictEqual(hashes([a]).x, hashes([c]).x);
  assert.strictEqual(K.readDates(await resolve(commits, loader().load, null)).plus, Date.parse(day(25)));
});

test('datums: tien winkels die op verschillende dagen stilvielen, ver terug: allemaal een datum binnen de grens', async () => {
  const lang = Array.from({ length: 1500 }, (_, i) => ({ sha: 's' + i, date: day(i) })), sinds = [0, 3, 30, 134, 390, 410, 595, 700, 1100, 1499];
  const seen = [], r = await resolve(lang, async (sha) => { const i = +sha.slice(1); seen.push(i); return sinds.map((v, k) => ({ n: 'w' + k, d: [{ n: 'Melk', p: i <= v ? 1 : 2 }] })); }, null);
  assert.deepStrictEqual(sinds.map((_, k) => r.winkels['w' + k] && r.winkels['w' + k].d), sinds.map(day));
  assert.ok(seen.length <= 90, 'downloads: ' + seen.length);
});

test('datums: een bestand van de vorige versie (te kort teruggekeken) wordt helemaal opnieuw uitgezocht', async () => {
  const goed = await resolve(commits, loader().load, null), fout = { bestand: goed.bestand, winkels: { ...goed.winkels, plus: { h: goed.winkels.plus.h, d: '2026-12-01' } } };
  assert.strictEqual((await resolve(commits, loader().load, fout)).winkels.plus.d, day(25));
  assert.strictEqual((await resolve(commits, loader().load, { ...fout, v: goed.v })).winkels.plus.d, '2026-12-01');
});
