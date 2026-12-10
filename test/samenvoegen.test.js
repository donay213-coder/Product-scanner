'use strict';
// Hetzelfde product onder een andere naam bij een andere winkel: samen in één groep, en bij scannen gevonden.
const test = require('node:test');
const assert = require('node:assert');
const M = require('../lib/match');
const S = require('../lib/search');
const C = (n, d) => ({ key: n, items: d.map(([name, p, s]) => M.prepareItem({ n: name, p, s })).filter(Boolean) });
const chains = [
  C('dirk', [['Haribo Goudbeertjes', 1.74, '250 g'], ['Coca-Cola Regular', 2.59, '1,5 liter'], ['Amstel Pils', 0.99, '330 ml']]),
  C('hoogvliet', [['Haribo Goudberen', 1.75, '250 gram'], ['Coca-Cola Original', 2.39, '1.5 liter']]),
  C('plus', [['Haribo Goudberen', 1.79, 'Per 250 g'], ['Coca-Cola Original taste', 2.59, 'Per 1500 ml'], ['Coca-Cola Zero sugar', 2.59, 'Per 1500 ml']]),
  C('ah', [['Coca-Cola Original taste', 2.79, '1,5 l'], ['Amstel Pilsener bier', 1.05, '330 ml'], ['Fanta Exotic zero sugar', 2.19, '1,5 l']]),
  C('dekamarkt', [['Coca-Cola Zero', 2.49, '1,5 liter'], ['Fanta Exotic no sugar', 1.99, '1,5 liter'], ['Ehrmann Grand dessert chocolate', 1.29, '190 g']]),
  C('jumbo', [['Ehrmann Grand Dessert Chocolade', 1.39, '190 g'], ['Melkunie Vla Caramel', 1.49, '1 l']]),
  C('spar', [['Melkunie Karamel vla', 1.69, '1 l']]),
];
const idx = S.buildIndex(chains, (k) => k);
const shopsFor = (q) => { const g = S.searchLocal(idx, q, { max: 1 })[0]; return g ? g.offers.map((o) => o.shop).sort() : []; };

test('zoeken: Goudbeertjes en Goudberen zijn één product', () => {
  assert.deepStrictEqual(shopsFor('haribo goudbeertjes'), ['dirk', 'hoogvliet', 'plus']);
  assert.deepStrictEqual(shopsFor('haribo goudberen'), ['dirk', 'hoogvliet', 'plus']);
});
test('zoeken: Coca-Cola Regular, Original en Original taste (1,5 l) zijn één product; Zero blijft apart', () => {
  assert.deepStrictEqual(shopsFor('coca-cola 1,5 l'), ['ah', 'dirk', 'hoogvliet', 'plus']);
  assert.deepStrictEqual(shopsFor('coca-cola zero 1,5 l'), ['dekamarkt', 'plus']);
});
test('zoeken: pils, pilsener en "bier" erbij; zero sugar en no sugar; chocolate en chocolade; caramel en karamel', () => {
  assert.deepStrictEqual(shopsFor('amstel pils 330 ml'), ['ah', 'dirk']);
  assert.deepStrictEqual(shopsFor('fanta exotic zero'), ['ah', 'dekamarkt']);
  assert.deepStrictEqual(shopsFor('ehrmann grand dessert chocolade'), ['dekamarkt', 'jumbo']);
  assert.deepStrictEqual(shopsFor('melkunie vla karamel'), ['jumbo', 'spar']);
});
test('scannen: Haribo Goudberen vindt ook Goudbeertjes', () => {
  const got = M.findSame(chains, M.buildQuery({ brand: 'Haribo', name: 'Goudberen', qty: '250 g' })).map((x) => x.chain).sort();
  assert.deepStrictEqual(got, ['dirk', 'hoogvliet', 'plus']);
});
test('niet samenvoegen: bij bier blijft de soort tellen (Pils ≠ Dubbelbock) en 0.0 blijft apart', () => {
  const beer = [C('dirk', [['Brand Dubbelbock', 7.99, '6 x 300 ml'], ['Brand Pils', 6.49, '6 x 300 ml'], ['Heineken Pils 0.0', 5.99, '6 x 330 ml']]), C('spar', [['Heineken pils blik', 6.49, '6 x 330 ml']])];
  assert.deepStrictEqual(M.findSame(beer, M.buildQuery({ brand: 'Brand', name: 'Pilsener', qty: '6 x 0,3 l' })).map((x) => x.name), ['Brand Pils']);
  assert.deepStrictEqual(M.findSame(beer, M.buildQuery({ brand: 'Heineken', name: 'Pilsner 0.0%', qty: '6 x 0,33 l' })).map((x) => x.name), ['Heineken Pils 0.0']);
});
test('zonder suiker heet overal anders: 0% suiker, 0.0% suiker, zonder toegevoegde suiker, zero sugar, suikervrij en Free zijn hetzelfde', () => {
  const t = (s) => M.tokens(s).filter((w) => !M.NOISE.has(w)).join(' ');
  assert.equal(t('Chocomel 0% suiker toegevoegd'), 'chocomel zero');
  assert.equal(t('Chocomel 0.0% suiker'), 'chocomel zero');
  assert.equal(t('7UP Free'), '7up zero');
  assert.equal(t('Pepsi Max zero sugar'), 'pepsi max zero');
  assert.equal(t('Bullit Energy Drink Suikervrij'), 'bullit zero');
  assert.equal(t('Calvé Pindakaas zonder toegevoegde suiker'), 'calve pindakaa zero');
  assert.equal(t('Heineken 0.0'), 'heineken alcoholvrij', '0.0 zonder "suiker" blijft alcoholvrij');
  assert.equal(t('Coca-Cola Light'), 'coca cola light', 'light is niet zero');
});
test('niet samenvoegen: Chocomel Dark of Protein is niet gewone Chocomel', () => {
  const ch = [C('spar', [['Chocomel', 2.09, '1 Liter'], ['Chocomel Chocolademelk Protein', 1.49, '300 ml']]), C('lidl', [['Chocomel in fles', 0.99, '300 ml']])];
  assert.deepStrictEqual(M.findSame(ch, M.buildQuery({ brand: 'Chocomel', name: 'Dark', qty: '1 l' })), []);
  assert.deepStrictEqual(M.findSame(ch, M.buildQuery({ brand: 'Chocomel', name: 'Protein', qty: '300 ml' })).map((x) => x.chain), ['spar']);
});
test('niet samenvoegen: andere smaak of variant blijft apart', () => {
  assert.notDeepStrictEqual(shopsFor('coca-cola zero 1,5 l'), shopsFor('coca-cola 1,5 l'));
  assert.ok(!M.tokens('Chocomel vol').includes('halfvolle') && M.tokens('Chocomel halfvol').includes('halfvolle') && M.tokens('Chocomel vol').includes('volle'));
});
