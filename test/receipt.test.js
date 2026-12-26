'use strict';
const test = require('node:test');
const assert = require('node:assert');
const R = require('../lib/receipt.js');

const AH = `ALBERT HEIJN
Albert Heijn 1234
Hoofdstraat 1, Utrecht
OMSCHRIJVING        BEDRAG
AH HALFV MELK          1,O5
CALVE PINDAKAAS        3,49
BONUS CALVE           -0,50
2 X AH BANANEN   1,79  3,58
STATIEGELD             0,15
SUBTOTAAL              7,77
BONUSKAART: xx1234
TOTAAL                 7,77
PINNEN                 7,77
BTW   OVER   EUR
9%    7,13   0,64
04-12-2026 14:32`;

const LIDL = `Lidl
Melk halfvol              1,05 A
Pindakaas                 1,99 A
Bananen                   2,58 A
  2 x 1,29
Courgette                 0,79 A
Totaal                    6,41
Pin                       6,41
BTW%   Bedrag   BTW
A 9%   6,41    0,53`;

const JUMBO = `JUMBO Supermarkten
JUMBO RUNDERGEHAKT    4,15
KOMKOMMER             0,79
0,512 kg x 2,99 EUR/kg
TOMATEN LOS           1,53
Totaal                6,47
Datum: 3/12/26`;

const pick = (r) => r.items.map((x) => [x.name, x.qty, x.price, x.paid]);

test('Albert Heijn: bonus van het product af, aantal, statiegeld apart, totaal klopt, datum', () => {
  const r = R.parse(AH);
  assert.equal(r.shop, 'Albert Heijn');
  assert.deepEqual(pick(r), [['AH halfv melk', 1, 1.05, 1.05], ['Calve pindakaas', 1, 3.49, 2.99], ['AH bananen', 2, 1.79, 3.58]]);
  assert.equal(r.deposit, 0.15);
  assert.equal(r.total, 7.77);
  assert.equal(r.ok, true);
  assert.equal(r.date, '2026-12-04');
});

test('Lidl: aantal op de regel eronder, btw-letter achter de prijs', () => {
  const r = R.parse(LIDL);
  assert.equal(r.shop, 'Lidl');
  assert.deepEqual(pick(r), [['Melk halfvol', 1, 1.05, 1.05], ['Pindakaas', 1, 1.99, 1.99], ['Bananen', 2, 1.29, 2.58], ['Courgette', 1, 0.79, 0.79]]);
  assert.equal(r.ok, true);
});

test('Jumbo: gewogen regel overslaan, korte datum', () => {
  const r = R.parse(JUMBO);
  assert.equal(r.shop, 'Jumbo');
  assert.deepEqual(r.items.map((x) => x.name), ['Jumbo rundergehakt', 'Komkommer', 'Tomaten los']);
  assert.equal(r.ok, true);
  assert.equal(r.date, '2026-12-03');
});

test('klopt het totaal niet (slecht gelezen), dan ok:false; geen totaal: ok:null', () => {
  assert.equal(R.parse(LIDL.replace('2,58 A', '2,68 A')).ok, false);
  assert.equal(R.parse('Melk 1,05\nBrood 2,19').ok, null);
  assert.deepEqual(R.parse('').items, []);
});

test('regels koppelen aan je lijstje (afkortingen op de bon)', () => {
  const list = [{ id: 'a', name: 'AH Halfvolle melk 1 l', done: false }, { id: 'b', name: 'Calvé Pindakaas 350 g', done: false }, { id: 'c', name: 'Bananen', done: false }, { id: 'd', name: 'Komkommer', done: false }];
  const m = R.match(R.parse(AH).items, list);
  assert.deepEqual(m, ['a', 'b', 'c']);
  assert.deepEqual(R.match([{ name: 'Wc papier' }, { name: 'Melk' }], [{ id: 'x', name: 'Halfvolle melk' }, { id: 'y', name: 'Volle melk' }]), [null, 'x'], 'elk product één keer; onbekend: niets');
});

const REWE = `REWE Markt GmbH
Hauptstr. 1, 10115 Berlin
EUR
JA! H-MILCH 1,5%       1,05 B
COCA COLA 1,0L         1,49 A
PFAND 0,25 EURO        0,25 A
BROETCHEN              1,58 B
2 Stk x 0,79
LEERGUT               -0,75 A
--------------------------------
SUMME           EUR    3,62
Geg. EC-Cash    EUR    3,62
Steuer   %   Netto   Steuer   Brutto
A= 19,0%   1,46    0,28    1,74
04.12.2026 18:02`;
const LIDLDE = `Lidl
Milch 3,5%                 0,99 A
Bananen                    1,29 A
 0,964 kg x 1,34 EUR/kg
Pfand                      0,25 B
zu zahlen                  2,53`;

test('Duitse bonnen: SUMME / zu zahlen, Pfand en Leergut apart, "2 Stk x", winkelnaam zoals in de app', () => {
  const r = R.parse(REWE);
  assert.equal(r.shop, 'REWE');
  assert.deepEqual(r.items.map((x) => [x.name, x.qty, x.price]), [['Ja! h-milch 1,5%', 1, 1.05], ['Coca cola 1,0l', 1, 1.49], ['Broetchen', 2, 0.79]]);
  assert.equal(r.deposit, -0.5, 'Pfand 0,25 min Leergut 0,75');
  assert.equal(r.total, 3.62);
  assert.equal(r.ok, true);
  assert.equal(r.date, '2026-12-04');
  const l = R.parse(LIDLDE);
  assert.equal(l.shop, 'Lidl Duitsland', 'Lidl met een Duitse bon');
  assert.deepEqual(l.items.map((x) => x.name), ['Milch 3,5%', 'Bananen']);
  assert.equal(l.ok, true);
  assert.equal(R.parse('ALDI SÜD\nMilch 0,99\nSumme 0,99').shop, 'Aldi Süd');
});

// Voor het samen-lijstje vinkt de bon vanzelf af: daarom alleen wat zeker klopt, en bij twijfel een vraag.
const VOORBEELD = `JUMBO
Voorbeeldstraat 1
JUMBO KIPFILET          4,99
ELSTAR APPELS           1,89
BANANEN                 1,49
PINDAKAAS NATUREL       2,79
KNAKWORST               1,29
Totaal                 12,45
26-12-2026 12:31`;
const lijst = (...names) => names.map((name, i) => ({ id: String(i), name, done: false }));
const koppel = (bon, ...names) => R.link(bon.map((name) => ({ name })), lijst(...names)).map((x) => (x ? x.id + (x.sure ? '' : '?') : null));

test('zeker of twijfel: de bon uit het voorbeeld', () => {
  const r = R.parse(VOORBEELD);
  assert.equal(r.ok, true);
  const l = lijst('Halfvolle melk 1 l', 'Calvé pindakaas 650 g', 'Volkorenbrood', 'Kipfilet 500 g', 'Elstar appels 1 kg', 'Andrélon shampoo', 'Bananen');
  assert.deepEqual(R.link(r.items, l).map((x) => x && [x.id, x.sure]), [['3', true], ['4', true], ['6', true], ['1', false], null]);
});

test('zeker: afkortingen naast een heel woord, enkelvoud en meervoud, merk en winkelnaam', () => {
  assert.deepEqual(koppel(['AH halfv melk'], 'AH Halfvolle melk 1 l'), ['0']);
  assert.deepEqual(koppel(['Andrelon shamp'], 'Andrélon shampoo'), ['0']);
  assert.deepEqual(koppel(['Appel elstar'], 'Elstar appels'), ['0']);
  assert.deepEqual(koppel(['Calve pindakaas'], 'Calvé Pindakaas 350 g'), ['0']);
});

test('twijfel: lijkt erop maar kan iets anders zijn', () => {
  assert.deepEqual(koppel(['Tomaten'], 'Tomatenketchup'), ['0?']);
  assert.deepEqual(koppel(['Volle melk'], 'Halfvolle melk 1 l'), ['0?']);
  assert.deepEqual(koppel(['Melk'], 'Halfvolle melk'), ['0?']);
  assert.deepEqual(koppel(['Vrije uitloop eieren'], 'Eieren 10 stuks'), ['0?']);
  assert.deepEqual(koppel(['Melk chocolade'], 'Melk'), ['0?']);
  assert.deepEqual(koppel(['Knakworst', 'Kaas', 'Zak'], 'Rookworst', 'Rode ui', 'Zakdoekjes'), [null, null, null]);
});

test('zeker gaat voor twijfel, en elk product hoort bij hoogstens één regel', () => {
  assert.deepEqual(koppel(['Volle melk', 'Halfvolle melk'], 'Halfvolle melk'), [null, '0']);
  assert.deepEqual(koppel(['Halfvolle melk', 'Halfvolle melk'], 'Halfvolle melk'), ['0', null]);
});

test('zelf al afgevinkt: gaat na wat nog gekocht moet worden, en geen vraag over iets wat al gekocht is', () => {
  const l = [{ id: 'oud', name: 'Bananen', done: true }, { id: 'nieuw', name: 'Bananen', done: false }, { id: 'p', name: 'Calvé pindakaas', done: true }];
  assert.deepEqual(R.link([{ name: 'Bananen' }, { name: 'Bananen' }, { name: 'Pindakaas naturel' }], l), [{ id: 'nieuw', sure: true }, { id: 'oud', sure: true }, null]);
});

test('naam wel gelezen, prijs niet: apart teruggeven (genoeg om af te vinken), nooit als product met prijs', () => {
  const r = R.parse('JUMBO\nMarktstraat 12\nJUMBO KIPFILET 4,99\nPINDAKAAS NATUREL IS\nKNAKWORST VZS\nBonuskaart 1234\nHALFV MELK\n0,512 kg x 2,99 eur/kg\nTOTAAL 12,45\nPINNEN 12A5');
  assert.deepEqual(r.items.map((x) => x.name), ['Jumbo kipfilet']);
  assert.deepEqual(r.loose, ['Jumbo', 'Marktstraat', 'Pindakaas naturel', 'Knakworst', 'Halfv melk']);
  assert.equal(r.ok, false);
});