// Vertaallaag: Nederlandse teksten op het scherm naar het Engels, met ⟨x⟩ voor getallen en namen.
const test = require('node:test');
const assert = require('node:assert');
const I = require('../lib/i18n');

const D = I.compile([
  ['Lijstjes', 'Lists'],
  ['Nog niets op het lijstje van ⟨x⟩. Voeg hierboven iets toe.', 'Nothing on the ⟨1⟩ list yet. Add something above.'],
  ['⟨x⟩ product⟨x⟩', '⟨1⟩ product⟨s1⟩'],
  ['Gevonden bij ⟨x⟩', 'Found at ⟨1⟩'],
  ['open tot ⟨x⟩', 'open until ⟨1⟩'],
  ['aanbieding', 'offer'],
  ['Open Prices', 'Open Prices'],
  ['niet', 'not'],
  ['Dit is ⟨x⟩ gevonden', 'This was ⟨1⟩ found'],
]);

test('exacte tekst; spaties eromheen blijven; witruimte binnenin telt niet', () => {
  assert.strictEqual(I.text('Lijstjes', D), 'Lists');
  assert.strictEqual(I.text('  Lijstjes\n', D), '  Lists\n');
  assert.strictEqual(I.text('Nog niets op het lijstje van Jumbo.\n   Voeg hierboven iets toe.', D), 'Nothing on the Jumbo list yet. Add something above.');
});

test('patronen: namen en getallen blijven staan; meervoud in het Engels', () => {
  assert.strictEqual(I.text('Gevonden bij Buurtsuper Jansen', D), 'Found at Buurtsuper Jansen');
  assert.strictEqual(I.text('9 producten', D), '9 products');
  assert.strictEqual(I.text('1 product', D), '1 product');
  assert.strictEqual(I.text('Dit is niet gevonden', D), 'This was not found', 'Nederlands woord in de opening wordt ook vertaald');
});

test('met " · " samengesteld: per deel; onbekende delen (namen) blijven', () => {
  assert.strictEqual(I.text('Open Prices · Utrecht · open tot 21:00', D), 'Open Prices · Utrecht · open until 21:00');
  assert.strictEqual(I.text('Jumbo · Utrecht', D), null, 'niets te vertalen: niets doen');
});

test('veiligheid: een kort patroon slokt geen hele zin op; " · "-delen gaan voor', () => {
  const E = I.compile([['⟨x⟩ winkel⟨x⟩', '⟨1⟩ shop⟨s1⟩'], ['Open Prices (gebruikersprijzen)', 'Open Prices (user prices)'], ['⟨n⟩ product⟨x⟩', '⟨1⟩ product⟨s1⟩']]);
  const s = 'Supermarktprijzen uit Checkjebon (4 winkels gekoppeld) · Open Prices (gebruikersprijzen)';
  assert.strictEqual(I.text(s, E), 'Supermarktprijzen uit Checkjebon (4 winkels gekoppeld) · Open Prices (user prices)');
  assert.strictEqual(I.text('Supermarktprijzen uit Checkjebon (4 winkels gekoppeld, bijgewerkt vandaag)', E), null, 'weggelaten stuk te lang: patroon telt niet');
  assert.strictEqual(I.text('3 winkels', E), '3 shops');
  assert.strictEqual(I.text('12 producten', E), '12 products');
  assert.strictEqual(I.text('alle 2 producten', E), null, '⟨n⟩ is alleen een getal');
});

test('stukken met § gelden alleen binnen een andere zin', () => {
  const E = I.compile([['§⟨x⟩ en ⟨x⟩', '⟨1⟩ and ⟨2⟩'], ['Alles bij ⟨x⟩', 'Everything at ⟨1⟩']]);
  assert.strictEqual(I.text('Alles bij Albert Heijn en Lidl', E), 'Everything at Albert Heijn and Lidl');
  assert.strictEqual(I.text('Hagelslag Mix Puur en Vanille', E), null, 'productnaam blijft');
});

test('alinea zonder eigen vertaling: per zin (ook zonder punt in de woordenlijst)', () => {
  const E = I.compile([['Supermarktprijzen zijn online prijzen', 'Supermarket prices are online prices'], ['Verzendkosten staan erbij.', 'Shipping costs are shown.'], ['Alles bij ⟨x⟩', 'Everything at ⟨1⟩']]);
  assert.strictEqual(I.text('Supermarktprijzen zijn online prijzen. Verzendkosten staan erbij.', E), 'Supermarket prices are online prices. Shipping costs are shown.');
  assert.strictEqual(I.text('Onbekende zin. Verzendkosten staan erbij.', E), 'Onbekende zin. Shipping costs are shown.');
  assert.strictEqual(I.text('Calvé 2.5 kg. Nog iets.', E), null);
});

test('niets te vertalen: null (ook voor getallen, prijzen en lege tekst)', () => {
  for (const s of ['', '   ', '€ 1,19', '12', 'Coca-Cola Zero', 'Lists']) assert.strictEqual(I.text(s, D), null, JSON.stringify(s));
});

test('woordenlijst Engels: geldig, geen dubbele, alle ⟨x⟩ hebben een plek', () => {
  const W = require('../lib/i18n-en');
  const seen = new Set();
  for (const [nl, en] of W) {
    const k = I.norm(nl);
    assert.ok(!seen.has(k), 'dubbel: ' + k);
    seen.add(k);
    const n = (k.match(/⟨[xn]⟩/g) || []).length;
    for (const m of String(en).matchAll(/⟨s?(\d)⟩/g)) assert.ok(+m[1] >= 1 && +m[1] <= n, `⟨${m[1]}⟩ bestaat niet in: ${k}`);
    assert.ok(typeof en === 'string' && en.length, 'leeg: ' + k);
  }
  assert.ok(I.compile(W).exact.size > 100);
});

test('meerdere zinnen: een patroon van één zin slokt de volgende zin niet op (per zin vertaald)', () => {
  const E = I.compile([['Past in je weekbudget: nog ⟨x⟩, na dit lijstje ⟨x⟩.', 'Fits your weekly budget: ⟨1⟩ left, ⟨2⟩ after this list.'],
    ['⟨n⟩ ⟨x⟩ geen prijs en ⟨x⟩ niet mee.', '⟨1⟩ product⟨s1⟩ without a price, not counted.']]);
  assert.strictEqual(I.text('Past in je weekbudget: nog € 5,00, na dit lijstje € 3,00. 1 product heeft geen prijs en telt niet mee.', E),
    'Fits your weekly budget: € 5,00 left, € 3,00 after this list. 1 product without a price, not counted.');
});
