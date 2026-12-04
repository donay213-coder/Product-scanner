'use strict';
const test = require('node:test');
const assert = require('node:assert');
const D = require('../lib/deposit.js');
const amt = (x) => (x ? { each: x.each, n: x.n, total: x.total, kind: x.kind } : null);

test('blikjes frisdrank en bier: 15 cent per blikje (ook in multipacks)', () => {
  assert.deepEqual(amt(D.of({ name: 'Coca-Cola Zero', qty: '330 ml', cats: ['en:beverages', 'en:carbonated-drinks', 'en:sodas'], pack: ['en:can', 'en:aluminium'] })), { each: 0.15, n: 1, total: 0.15, kind: 'blikje' });
  assert.deepEqual(amt(D.of({ name: 'Coca-Cola Zero 6 x 330 ml blik' })), { each: 0.15, n: 6, total: 0.9, kind: 'blikje' });
  assert.deepEqual(amt(D.of({ name: 'Heineken Pilsener blik 6 x 330 ml' })), { each: 0.15, n: 6, total: 0.9, kind: 'blikje' });
  assert.deepEqual(amt(D.of({ name: 'Red Bull blikje' })), { each: 0.15, n: 1, total: 0.15, kind: 'blikje' });
  assert.deepEqual(amt(D.of({ name: 'Red Bull 4-pack 250 ml blik' })), { each: 0.15, n: 4, total: 0.6, kind: 'blikje' });
});

test('plastic flessen water en frisdrank: onder 1 liter 15 cent, 1 tot en met 3 liter 25 cent', () => {
  const pet = ['en:bottle', 'en:pet-1-polyethylene-terephthalate', 'en:cap', 'en:plastic'];
  assert.deepEqual(amt(D.of({ name: 'Spa Reine', qty: '1,5 l', cats: ['en:waters'], pack: pet })), { each: 0.25, n: 1, total: 0.25, kind: 'grote fles' });
  assert.deepEqual(amt(D.of({ name: 'Spa Reine', qty: '500 ml', cats: ['en:waters'], pack: ['en:plastic-bottle'] })), { each: 0.15, n: 1, total: 0.15, kind: 'kleine fles' });
  assert.equal(D.of({ name: 'Sourcy', qty: '1 l', cats: ['en:waters'], pack: pet }).each, 0.25);
  assert.deepEqual(amt(D.of({ name: 'Pepsi Max PET 1,5 liter' })), { each: 0.25, n: 1, total: 0.25, kind: 'grote fles' });
  assert.deepEqual(amt(D.of({ name: 'Fanta Orange 4 x 1,5 L', pack: pet, cats: ['en:sodas'] })), { each: 0.25, n: 4, total: 1, kind: 'grote fles' });
  assert.equal(D.of({ name: 'Spa Reine 5 liter', cats: ['en:waters'], pack: pet }), null, 'groter dan 3 liter: geen statiegeld');
});

test('geen statiegeld (of niet zeker): sap, zuivel, siroop, glas, eten in blik, verpakking onbekend', () => {
  const plastic = ['en:bottle', 'en:plastic'];
  assert.equal(D.of({ name: 'Appelsap', qty: '1 l', cats: ['en:beverages', 'en:juices'], pack: plastic }), null);
  assert.equal(D.of({ name: 'Jus d\'orange PET 1 l' }), null);
  assert.equal(D.of({ name: 'Halfvolle melk', qty: '1 l', cats: ['en:dairies', 'en:milks'], pack: plastic }), null);
  assert.equal(D.of({ name: 'Optimel drinkyoghurt', qty: '1 l', cats: ['en:beverages'], pack: plastic }), null);
  assert.equal(D.of({ name: 'Karvan Cevitam siroop', qty: '750 ml', cats: ['en:beverages'], pack: ['en:plastic-bottle'] }), null);
  assert.equal(D.of({ name: 'Royal Club Tonic', qty: '200 ml', cats: ['en:sodas'], pack: ['en:bottle', 'en:glass', 'en:plastic', 'en:cap'] }), null);
  assert.equal(D.of({ name: 'Heineken Pilsener 6 x 30 cl', cats: ['en:beers'], pack: ['en:bottle', 'en:glass'] }), null);
  assert.equal(D.of({ name: 'Heineken Pilsener 6 x 30 cl' }), null);
  assert.equal(D.of({ name: 'Coca-Cola 1,5 L' }), null, 'zonder verpakking niet zeker');
  assert.equal(D.of({ name: 'Kidneybonen blik 400 g' }), null);
  assert.equal(D.of({ name: 'Fanta', cats: ['en:sodas'], pack: ['en:plastic-bottle'] }), null, 'grootte onbekend bij fles: klein of groot niet zeker');
  assert.equal(D.of({ name: 'Cola blik', pack: ['en:bottle', 'en:plastic'] }), null, 'blik en fles tegelijk: niet zeker');
  assert.equal(D.of({ name: 'Rode wijn blik 250 ml' }), null, 'andere drank in blik: niet zeker');
  assert.equal(D.of(null), null);
});

test('meer blikjes zonder aantal: alleen het bedrag per blikje', () => {
  assert.deepEqual(amt(D.of({ name: 'Desperados Original bier blik', qty: 'Per 1980 ml' })), { each: 0.15, n: 0, total: null, kind: 'blikje' });
  assert.deepEqual(amt(D.of({ name: 'Cola blikjes zero' })), { each: 0.15, n: 0, total: null, kind: 'blikje' });
  assert.deepEqual(amt(D.of({ name: 'Texels Skuumkoppe Bier blik 4-pak', qty: '1.32 liter' })), { each: 0.15, n: 4, total: 0.6, kind: 'blikje' });
  assert.equal(D.label(D.of({ name: 'Cola blikjes zero' })), '€ 0,15 per blikje');
});

test('tekst voor de app', () => {
  assert.equal(D.label(D.of({ name: 'Cola 6 x 330 ml blik' })), '6 blikjes × € 0,15');
  assert.equal(D.label(D.of({ name: 'Pepsi PET 1,5 liter' })), 'grote fles');
});

test('Duitsland (Pfand): € 0,25 per wegwerpfles van plastic en per blikje, ook sap en melk; glas en karton niet', () => {
  const de = { country: 'de' };
  const pet = ['en:bottle', 'en:plastic'];
  assert.deepEqual(amt(D.of({ name: 'Coca-Cola', qty: '1,5 l', cats: ['en:sodas'], pack: pet }, de)), { each: 0.25, n: 1, total: 0.25, kind: 'fles' });
  assert.deepEqual(amt(D.of({ name: 'Coca-Cola', qty: '330 ml', cats: ['en:sodas'], pack: ['en:can'] }, de)), { each: 0.25, n: 1, total: 0.25, kind: 'blikje' });
  assert.deepEqual(amt(D.of({ name: 'Apfelsaft', qty: '1 l', cats: ['en:beverages', 'en:juices'], pack: pet }, de)), { each: 0.25, n: 1, total: 0.25, kind: 'fles' }, 'sap ook');
  assert.deepEqual(amt(D.of({ name: 'H-Milch', qty: '1 l', cats: ['en:dairies', 'en:milks'], pack: pet }, de)), { each: 0.25, n: 1, total: 0.25, kind: 'fles' }, 'melk in plastic fles sinds 2024 ook');
  assert.deepEqual(amt(D.of({ name: 'Mineralwasser 6 x 1,5 l PET' }, de)), { each: 0.25, n: 6, total: 1.5, kind: 'fles' });
  assert.deepEqual(amt(D.of({ name: 'Red Bull Dose 250 ml' }, de)), { each: 0.25, n: 1, total: 0.25, kind: 'blikje' });
  assert.equal(D.of({ name: 'Bier 0,5 l', cats: ['en:beers'], pack: ['en:bottle', 'en:glass'] }, de), null, 'glas: statiegeld hangt af van mehrweg, niet zeker');
  assert.equal(D.of({ name: 'Milch', qty: '1 l', cats: ['en:milks'], pack: ['en:carton', 'en:tetra-pak'] }, de), null, 'karton: geen Pfand');
  assert.equal(D.of({ name: 'Sirup Himbeere', qty: '700 ml', pack: pet }, de), null, 'siroop is geen drank om zo te drinken');
  assert.equal(D.of({ name: 'Mineralwasser', qty: '5 l', cats: ['en:waters'], pack: pet }, de), null, 'groter dan 3 liter niet');
  assert.equal(D.label(D.of({ name: 'Mineralwasser 6 x 1,5 l PET' }, de)), '6 flessen × € 0,25');
});
