const test = require('node:test');
const assert = require('node:assert');
const Multi = require('../lib/multi');
const t = (s) => { const r = Multi.split(s); return r && r.items.map((x) => (x.qty > 1 ? x.qty + '× ' : '') + x.name).join(' | ') + (r.sure ? '' : ' ?'); };
const gelijk = (rows) => { for (const [a, b] of rows) assert.equal(t(a), b, a); };

test('met komma\'s en "en"', () => gelijk([
  ['melk, brood, eieren en kaas', 'Melk | Brood | Eieren | Kaas'],
  ['Melk, brood, eieren, en kaas.', 'Melk | Brood | Eieren | Kaas'],
  ['melk,brood,kaas', 'Melk | Brood | Kaas'],
  ['melk en brood', 'Melk | Brood'],
  ['melk\nbrood\nkaas', 'Melk | Brood | Kaas'],
  ['halfvolle melk, volkoren brood en jong belegen kaas', 'Halfvolle melk | Volkoren brood | Jong belegen kaas'],
  ['Cola zero 1,5 l, chips', 'Cola zero 1,5 l | Chips'],
  ['milk, bread and cheese', 'Milk | Bread | Cheese'],
  ['melk; brood\n- kaas', 'Melk | Brood | Kaas'],
]));

test('ingesproken: zonder komma\'s, of met "komma" en punten', () => gelijk([
  ['melk brood eieren en kaas', 'Melk | Brood | Eieren | Kaas'],
  ['melk brood eieren kaas', 'Melk | Brood | Eieren | Kaas'],
  ['halfvolle melk bruin brood en roomboter', 'Halfvolle melk | Bruin brood | Roomboter'],
  ['melk komma brood komma kaas', 'Melk | Brood | Kaas'],
  ['Melk. Brood. Kaas.', 'Melk | Brood | Kaas'],
  ['nog melk en ook wat brood', 'Melk | Brood'],
  ['mac en cheese brood en bier', 'Mac en cheese | Brood | Bier'],
  ['melk jong belegen kaas brood en kipfilet', 'Melk | Jong belegen kaas | Brood | Kipfilet'],
  ['wc papier tandpasta shampoo en luiers', 'Wc papier | Tandpasta | Shampoo | Luiers'],
  ['cola zero chips en bier', 'Cola zero | Chips | Bier'],
]));

test('aantallen', () => gelijk([
  ['2 melk, 3 broden', '2× Melk | 3× Broden'],
  ['twee pakken melk en een brood', '2× Melk | Brood'],
  ['2x cola en 3 zakken chips', '2× Cola | 3× Chips'],
  ['500 gram gehakt, 6 eieren, 7 up', '500 gram gehakt | 6 eieren | 7 up'],
  ['2 kg aardappels en 1 komkommer', '2 kg aardappels | Komkommer'],
  ['melk, brood, melk', '2× Melk | Brood'],
  ['twee melk drie brood', '2× Melk | 3× Brood'],
  ['melk yoghurt vla en twee pakken thee', 'Melk | Yoghurt | Vla | 2× Thee'],
]));

test('één product blijft één product', () => gelijk([
  ['melk', null], ['halfvolle melk', null], ['mac en cheese', null], ['fish & chips', null], ['ben en jerry\'s', null], ['Head en shoulders shampoo', null],
  ['ham en kaas croissant', null], ['zout en peper chips', null], ['tomaten ketchup', null], ['appel sap', null], ['rode wijn', null],
  ['Calvé pindakaas met stukjes pinda', null], ['Coca-Cola Zero Sugar, 1,5 l', null], ['cola 1,5 l', null], ['AH Halfvolle melk 1 l', null],
  ['Page toiletpapier kussenzacht, 12 rollen', null], ['', null], [', ,', null], ['8710908000017', null], ['wc papier', null], ['red bull energy drink watermeloen 25 cl', null],
  ['7up', null], ['melk zonder lactose', null], ['kaas croissant', null], ['soep van de dag', null], ['zout en peper', 'Zout | Peper'], ['7 up', null], ['4 kazen pizza', null], ['melk,', null], ['kip filet', null], ['pinda kaas', null],
]));

test('mac en cheese tussen andere producten blijft heel', () => gelijk([
  ['melk, mac en cheese en brood', 'Melk | Mac en cheese | Brood'],
  ['melk, mac en cheese, brood', 'Melk | Mac en cheese | Brood'],
]));

test('onzeker: alleen een voorstel', () => gelijk([['aardbeien melk yoghurt', 'Aardbeien | Melk | Yoghurt ?'], ['kip kaas salade', null]]));

test('een merk of een vreemd woord zonder komma: niet knippen', () => gelijk([
  ['Venz Hagelslag rimboe bananen split', null], ['Chocolade brownie roomijs', null], ['rode en gele paprika', null], ['Gekookte en gepelde garnalen', null],
  ['Paté met rund en kip', null], ['Beschuit zonnebloem- en pompoenpitten', null], ['Satésaus kant en klaar', null], ['Unox Vegetarische erwtensoep', null], ['LU Tuc paprika', null], ['Theelichten LED incl. batterijen', null],
]));

test('veel en vreemde tekst', () => {
  assert.equal(Multi.split(Array.from({ length: 99 }, (_, i) => 'ding' + 'abcdefghij'[i % 10] + 'xyz'[i % 3] + String.fromCharCode(97 + (i % 26)) + 'q'.repeat(i % 7)).join(', ')).items.length <= 40, true);
  assert.equal(t('<b>melk</b>, brood'), '<b>melk</b> | Brood'); // de app maakt het veilig bij het tekenen
  assert.equal(Multi.split(null), null);
});
