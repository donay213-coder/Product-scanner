'use strict';
const test = require('node:test');
const assert = require('node:assert');
const R = require('../lib/recipe.js');
const BOOK = require('../public/recepten.json');
const find = (q) => R.find(BOOK, q).map((x) => x.n);

test('het receptenboek: elk recept is compleet en elke regel is leesbaar', () => {
  assert.ok(BOOK.length > 140);
  const names = new Set();
  for (const r of BOOK) {
    assert.ok(r.n && !names.has(r.n), 'naam één keer: ' + r.n); names.add(r.n);
    assert.ok(r.m > 0 && Array.isArray(r.a) && r.i.length >= 3 && r.b.length >= 2, r.n);
    const ps = r.i.map((x) => R.parseLine(x));
    ps.forEach((p, k) => assert.ok(p, `${r.n}: ${r.i[k]}`));
    assert.equal(new Set(ps.map((p) => p.name)).size, ps.length, r.n + ': geen dubbele ingrediënten');
    for (const line of r.i) for (const f of [0.25, 0.5, 1.5, 2.5]) { const p = R.parseLine(R.scale(line, f)); assert.ok(p && !/NaN|undefined/.test(R.scale(line, f)), `${r.n}: ${line} × ${f} = ${R.scale(line, f)}`); }
  }
});

test('zoeken op de naam van het gerecht, ook los, aan elkaar, in een andere volgorde of met een tikfout', () => {
  assert.equal(find('lasagne')[0], 'Lasagne');
  assert.equal(find('Lasagna')[0], 'Lasagne');
  assert.equal(find('boerenkoolstamppot')[0], 'Stamppot boerenkool');
  assert.equal(find('tomaten soep')[0], 'Tomatensoep');
  assert.equal(find('pannekoeken')[0], 'Pannenkoeken');
  assert.equal(find('spagetti bolognese')[0], 'Spaghetti bolognese');
  assert.equal(find('spekkoek')[0], 'Spekkoek');
  assert.equal(find('recept voor pompoensoep')[0], 'Pompoensoep');
  assert.ok(find('soep').length > 10 && find('soep').slice(0, 10).every((n) => /soep|minestrone|gazpacho|ramen/i.test(n)), find('soep').join());
});

test('zoeken op ingrediënt: alle woorden moeten erin zitten', () => {
  const k = find('kip');
  assert.ok(k.length > 12 && !k.includes('Hummus') && !k.includes('Dahl'), k.join());
  const kb = find('recepten met kip en rijst');
  assert.ok(kb.includes('Kip kerrie') && !kb.includes('Kipschnitzel'), kb.join());
  assert.ok(find('ei').includes('Omelet') && !find('ei').includes('Dahl'));
  assert.ok(!find('ui').includes('Cake'), 'ui zit niet in vanillesuiker');
  assert.ok(find('zonder vlees').length > 30 && find('vegetarisch').includes('Dahl') && !find('vegetarisch').includes('Lasagne'));
  assert.deepEqual(find('wasmiddel'), []);
  assert.deepEqual(R.find(BOOK, 'kaars', true), [], 'kaars is geen kaas');
  assert.equal(find('').length, BOOK.length, 'niets getypt: het hele boek');
});

test('precies dit gerecht (voor de regel bovenaan bij producten)', () => {
  assert.deepEqual(R.exact(BOOK, 'lasagne').map((x) => x.n), ['Lasagne']);
  assert.deepEqual(R.exact(BOOK, 'bolognese saus'), []);
  assert.deepEqual(R.exact(BOOK, 'kip'), []);
  assert.deepEqual(R.exact(BOOK, 'melk'), []);
  assert.equal(R.recipeWords('recept lasagne'), 'lasagne');
  assert.equal(R.recipeWords('recepten met kip'), 'kip');
  assert.equal(R.recipeWords('recepten'), '');
  assert.equal(R.recipeWords('lasagne'), null);
});

test('hoeveelheden omrekenen: ronde getallen en het goede woord', () => {
  assert.equal(R.scale('400 g spaghetti', 0.5), '200 g spaghetti');
  assert.equal(R.scale('75 g geraspte kaas', 0.75), '55 g geraspte kaas');
  assert.equal(R.scale('1 kg vastkokende aardappelen', 0.5), '500 g vastkokende aardappelen');
  assert.equal(R.scale('750 ml halfvolle melk', 2), '1,5 liter halfvolle melk');
  assert.equal(R.scale('1 ui', 2), '2 uien');
  assert.equal(R.scale('1 ui', 0.5), '½ ui');
  assert.equal(R.scale('1 rode paprika', 2), "2 rode paprika's");
  assert.equal(R.scale("2 rode paprika's", 0.5), '1 rode paprika');
  assert.equal(R.scale('2 tenen knoflook', 0.5), '1 teen knoflook');
  assert.equal(R.scale('1 teen knoflook', 3), '3 tenen knoflook');
  assert.equal(R.scale('3 eieren', 0.5), '2 eieren', 'geen half ei');
  assert.equal(R.scale('1 ei', 0.25), '1 ei');
  assert.equal(R.scale('2 blikken tonijn', 0.5), '1 blik tonijn');
  assert.equal(R.scale('8 stronken witlof', 0.125), '1 stronk witlof');
  assert.equal(R.scale('1 el citroensap', 0.25), '¼ el citroensap');
  assert.equal(R.scale('1 zakje vanillesuiker', 2), '2 zakjes vanillesuiker');
  assert.equal(R.scale('olijfolie', 3), 'olijfolie');
  assert.equal(R.scale('snufje nootmuskaat', 3), 'snufje nootmuskaat');
  assert.equal(R.scale('1,25 liter groentebouillon', 1), '1,25 liter groentebouillon', 'zelfde aantal personen: precies de regel zelf');
});
