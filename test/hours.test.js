// Openingstijden uit OpenStreetMap (opening_hours) lezen: open nu, tot wanneer, of wanneer weer open.
const test = require('node:test');
const assert = require('node:assert');
const H = require('../lib/hours');

// Woensdag 2 december 2026, plaatselijke tijd.
const at = (day, hm) => { const [h, m] = hm.split(':').map(Number); return new Date(2026, 10, 29 + day, h, m); }; // 29 nov 2026 = zondag (day 0)
const WO = 3, ZA = 6, ZO = 0, MA = 1;

test('gewone tijden: open tot, dicht en wanneer weer open', () => {
  const s = 'Mo-Sa 08:00-21:00; Su 10:00-18:00';
  assert.deepStrictEqual(H.status(s, at(WO, '12:00')), { open: true, until: '21:00', soon: false });
  assert.strictEqual(H.label(H.status(s, at(WO, '12:00'))), 'open tot 21:00');
  assert.strictEqual(H.label(H.status(s, at(WO, '20:40'))), 'open tot 21:00, nog 20 min');
  assert.strictEqual(H.label(H.status(s, at(WO, '07:15'))), 'dicht, opent om 08:00');
  assert.strictEqual(H.label(H.status(s, at(ZA, '22:00'))), 'dicht, opent morgen om 10:00');
  assert.strictEqual(H.label(H.status('Mo-Fr 08:00-20:00', at(ZA, '10:00'))), 'dicht, opent ma om 08:00');
});

test('meerdere blokken, komma tussen regels, over middernacht, 24/7', () => {
  assert.strictEqual(H.label(H.status('Mo-Fr 08:00-12:00,13:00-18:00', at(WO, '12:30'))), 'dicht, opent om 13:00');
  assert.strictEqual(H.label(H.status('Mo-Fr 08:00-20:00, Sa 09:00-17:00', at(ZA, '10:00'))), 'open tot 17:00');
  assert.strictEqual(H.label(H.status('Mo-Su 18:00-02:00', at(WO, '01:00'))), 'open tot 02:00', 'nog open van gisteravond');
  assert.strictEqual(H.label(H.status('Mo-Su 18:00-02:00', at(WO, '23:00'))), 'open tot 02:00');
  assert.strictEqual(H.label(H.status('24/7', at(WO, '03:00'))), '24 uur open');
  assert.strictEqual(H.label(H.status('Mo-Su 00:00-24:00', at(ZO, '03:00'))), '24 uur open');
  assert.strictEqual(H.label(H.status('Mo-Sa 07:00-22:00', at(WO, '21:00'))), 'open tot 22:00');
  assert.strictEqual(H.label(H.status('Mo 08:00-12:00,12:00-18:00', at(MA, '11:00'))), 'open tot 18:00', 'aansluitende blokken samen');
});

test('later regel gaat voor; off; feestdagen overgeslagen; dagbereik over het weekeinde', () => {
  assert.strictEqual(H.label(H.status('Mo-Su 08:00-22:00; Su off', at(ZO, '12:00'))), 'dicht, opent morgen om 08:00');
  assert.strictEqual(H.label(H.status('Mo-Sa 08:00-20:00; PH off', at(WO, '12:00'))), 'open tot 20:00');
  assert.strictEqual(H.label(H.status('Mo-Sa 08:00-20:00; Su,PH 12:00-17:00', at(ZO, '13:00'))), 'open tot 17:00');
  assert.strictEqual(H.label(H.status('Sa-Mo 10:00-16:00', at(ZO, '11:00'))), 'open tot 16:00');
  assert.strictEqual(H.label(H.status('Mo,We,Fr 09:00-17:00', at(WO, '10:00'))), 'open tot 17:00');
  assert.strictEqual(H.label(H.status('08:00-20:00', at(ZO, '09:00'))), 'open tot 20:00', 'zonder dagen: elke dag');
  assert.strictEqual(H.label(H.status('Mo-Su off', at(WO, '12:00'))), 'dicht');
});

test('onbekend of te ingewikkeld: niets zeggen (liever geen tijd dan een verkeerde)', () => {
  for (const s of ['', null, 'Jan-Mar Mo-Fr 08:00-18:00', 'Mo-Fr 08:00+', 'Mo-Fr sunrise-sunset', 'Mo-Fr 08:00-18:00 "op afspraak"', 'by appointment', 'Mo-Fr 8-18', 'Mo-Sa']) {
    assert.strictEqual(H.status(s, at(WO, '12:00')), null, String(s));
    assert.strictEqual(H.label(H.status(s, at(WO, '12:00'))), '', String(s));
  }
});
