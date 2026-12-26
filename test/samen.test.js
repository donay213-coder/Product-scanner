'use strict';
const test = require('node:test');
const assert = require('node:assert');
const S = require('../lib/samen.js');
const Sync = require('../lib/sync.js');

const IK = { k: 'ik1', name: 'Sam' }, NOOR = { k: 'noor1', name: 'Noor' }, STIL = { k: 'stil1', name: '' };
const P = {
  melk: ['Halfvolle melk 1 l', { Lidl: 1.05, Dirk: 1.09, Jumbo: 1.19, 'Albert Heijn': 1.25 }], pinda: ['Calvé pindakaas 650 g', { Dirk: 3.99, Jumbo: 4.79, 'Albert Heijn': 4.99 }],
  brood: ['Volkorenbrood', { Lidl: 1.29, Dirk: 1.49, Jumbo: 1.79, 'Albert Heijn': 1.99 }], kip: ['Kipfilet 500 g', { Jumbo: 4.99, Dirk: 5.29, Lidl: 5.39, 'Albert Heijn': 5.99 }],
  appel: ['Elstar appels 1 kg', { Jumbo: 1.89, Lidl: 1.99, Dirk: 2.19, 'Albert Heijn': 2.49 }], shampoo: ['Andrélon shampoo', { Kruidvat: 2.49, Dirk: 2.99, Jumbo: 3.29, 'Albert Heijn': 3.59 }],
  banaan: ['Bananen', null],
};
function huis(keys = Object.keys(P)) {
  const doc = S.create('Huis', [], 1000), id = {};
  for (const k of keys) id[k] = S.add(doc, { name: P[k][0], q: P[k][1] ? P[k][0] : '', pm: P[k][1] }, 1000);
  return { doc, id };
}
const x = (d, id) => d.items.find((i) => i.id === id);
const sec = (v) => v.sections.map((s) => `${s.shop || '-'}:${s.items.map((i) => i.name.split(' ')[0]).join('+')}`).join(' ');

test('per product de goedkoopste winkel, met de bedragen uit het voorbeeld', () => {
  const { doc } = huis(), v = S.view(doc, IK, []);
  assert.equal(sec(v), 'Dirk:Calvé Jumbo:Kipfilet+Elstar Kruidvat:Andrélon Lidl:Halfvolle+Volkorenbrood -:Bananen');
  assert.deepEqual(v.sections.map((s) => s.sum), [3.99, 6.88, 2.49, 2.34, 0]);
  assert.equal(v.total, 15.7);
  assert.deepEqual(v.opts.map((o) => [o.n, o.on, o.sum, o.miss]), [[1, false, 17.04, 0], [2, false, 16.44, 0], [3, false, 15.94, 0], [0, true, 15.7, 0]]);
  assert.deepEqual(v.extra, { shop: 'Dirk', more: 1.34 });
  assert.equal(v.sections.at(-1).kind, 'prijsloos');
  assert.equal(v.rest, false);
});

test('aantal winkels kiezen: 1 of 2 winkels, geldt voor de hele groep', () => {
  const { doc } = huis();
  S.meta(doc, { n: 1 }, 2000);
  let v = S.view(doc, IK, []);
  assert.equal(sec(v), 'Dirk:Halfvolle+Calvé+Volkorenbrood+Kipfilet+Elstar+Andrélon -:Bananen');
  assert.deepEqual([v.total, v.extra], [17.04, null]);
  S.meta(doc, { n: 2 }, 2001);
  v = S.view(doc, IK, []);
  assert.deepEqual([v.total, v.shops], [16.44, ['Dirk', 'Jumbo']]);
});

test('"Ik haal dit": blijft bij die winkel staan, ook als er minder winkels gekozen worden', () => {
  const { doc, id } = huis();
  S.claim(doc, [id.melk, id.brood], 'Lidl', NOOR, 2000);
  S.meta(doc, { n: 1 }, 2001);
  const v = S.view(doc, IK, []), lidl = v.sections.find((s) => s.shop === 'Lidl');
  assert.deepEqual([lidl.who, lidl.mine, lidl.free.length, lidl.items.length], ['Noor', false, 0, 2]);
  assert.equal(v.rest, true, 'kop wordt: hoeveel winkels voor de rest');
  assert.deepEqual(v.opts.map((o) => o.sum), [16.8, 16.2, 15.7, 15.7], 'zoals in het voorbeeld: wat Noor haalt plus de rest bij 1, 2, 3 of alle winkels');
  const mij = S.view(doc, NOOR, []).sections.find((s) => s.shop === 'Lidl');
  assert.deepEqual([mij.mine, mij.items.every((i) => i.mine)], [true, true]);
  assert.equal(S.view(doc, NOOR, []).sections[0].shop, 'Lidl', 'wat jij haalt staat bovenaan');
});

test('deels gehaald: naam bij het product, de rest kan een ander nemen; overnemen en toch niet', () => {
  const { doc, id } = huis();
  S.claim(doc, [id.melk], 'Lidl', STIL, 2000);
  let s = S.view(doc, IK, []).sections.find((g) => g.shop === 'Lidl');
  assert.deepEqual([s.who, s.free, s.items.map((i) => [i.claimed, i.who])], [null, [id.brood], [[true, ''], [false, '']]]);
  S.claim(doc, [id.melk, id.brood], 'Lidl', IK, 2001);
  s = S.view(doc, IK, []).sections.find((g) => g.shop === 'Lidl');
  assert.deepEqual([s.who, s.mine], ['Sam', true]);
  S.claim(doc, [id.melk, id.brood], null, IK, 2002);
  assert.deepEqual(S.view(doc, IK, []).sections.find((g) => g.shop === 'Lidl').free.length, 2);
});

test('in de winkel afvinken: de rest springt niet naar een andere winkel', () => {
  const { doc, id } = huis(['melk', 'kip', 'appel']); // samen het goedkoopst bij Jumbo (8,07); alleen melk is goedkoper bij Lidl
  S.meta(doc, { n: 1 }, 2000);
  assert.equal(sec(S.view(doc, IK, [], 3000)), 'Jumbo:Halfvolle+Kipfilet+Elstar');
  S.tick(doc, id.kip, true, IK, 3000); S.tick(doc, id.appel, true, IK, 3001);
  assert.equal(sec(S.view(doc, IK, [], 3002)), 'Jumbo:Halfvolle');
  assert.equal(sec(S.view(doc, IK, [], 3002 + 13 * 3600e3)), 'Lidl:Halfvolle', 'een dag later telt alleen wat nog moet');
});

test('product zonder prijs: iemand kan het toch halen', () => {
  const { doc, id } = huis(['banaan']);
  S.claim(doc, [id.banaan], '', NOOR, 2000);
  const s = S.view(doc, IK, []).sections[0];
  assert.deepEqual([s.kind, s.items[0].claimed, s.items[0].who, s.items[0].price], ['prijsloos', true, 'Noor', null]);
});

test('altijd bij één winkel: geldt voor iedereen, ook zonder prijs, en verhuist mee met wie het haalt', () => {
  const { doc, id } = huis();
  S.claim(doc, [id.kip], 'Jumbo', IK, 2000);
  S.pin(doc, id.kip, 'Albert Heijn', 2001); S.pin(doc, id.banaan, 'Lidl', 2001);
  let v = S.view(doc, IK, []);
  const ah = v.sections.find((s) => s.shop === 'Albert Heijn');
  assert.deepEqual([ah.items[0].name, ah.items[0].price, ah.items[0].pinned, ah.mine], ['Kipfilet 500 g', 5.99, true, true]);
  assert.ok(v.sections.find((s) => s.shop === 'Lidl').items.some((i) => i.name === 'Bananen' && i.price === null));
  S.pin(doc, id.kip, '', 2002);
  v = S.view(doc, IK, []);
  assert.ok(v.sections.find((s) => s.shop === 'Jumbo').items.some((i) => i.id === id.kip && i.mine), 'weer het goedkoopst');
});

test('Mijn winkels: alleen die tellen; heeft een product daar geen prijs, dan toch de goedkoopste elders', () => {
  const { doc } = huis(), v = S.view(doc, IK, ['albert heijn', 'Jumbo']);
  assert.equal(sec(v), 'Jumbo:Halfvolle+Calvé+Volkorenbrood+Kipfilet+Elstar+Andrélon -:Bananen');
  const w = S.view(doc, IK, ['Kruidvat']);
  assert.ok(w.sections.find((s) => s.shop === 'Jumbo') && w.sections.find((s) => s.shop === 'Kruidvat'));
});

test('winkel heeft iets niet: apart, met waar het wel is', () => {
  const { doc } = huis(['melk', 'shampoo']);
  x(doc, doc.items[1].id).pm = { Kruidvat: 2.49 };
  S.meta(doc, { n: 1 }, 2000);
  const v = S.view(doc, IK, []), el = v.sections.at(-1);
  assert.deepEqual([el.kind, el.items[0].price, el.items[0].at], ['elders', 2.49, 'Kruidvat']);
  assert.deepEqual([v.opts[0].miss, v.total], [1, 1.05]);
});

test('afvinken: naar Gekocht met naam en bon, terug kan; laatst gekocht bovenaan', () => {
  const { doc, id } = huis();
  S.tick(doc, id.melk, true, NOOR, 2000); S.tick(doc, id.kip, true, IK, 2001, { bon: true });
  let v = S.view(doc, IK, []);
  assert.deepEqual(v.done.map((d) => [d.name, d.who, d.mine, d.bon]), [['Kipfilet 500 g', 'Sam', true, true], ['Halfvolle melk 1 l', 'Noor', false, false]]);
  assert.equal(v.total, 9.66);
  S.tick(doc, id.kip, false, IK, 1500);
  v = S.view(doc, IK, []);
  assert.deepEqual([v.done.length, x(doc, id.kip).du], [1, 2002], 'klok loopt achter: telt toch als laatste');
});

test('toevoegen: hetzelfde product twee keer is een stuk meer; al gekocht komt terug; aantal telt mee', () => {
  const { doc, id } = huis(['melk', 'banaan']);
  assert.equal(S.add(doc, { name: 'halfvolle melk 1 L ', pm: { Lidl: 0.99 } }, 2000), id.melk);
  assert.deepEqual([x(doc, id.melk).qty, x(doc, id.melk).pm.Lidl, S.view(doc, IK, []).total], [2, 0.99, 1.98]);
  S.claim(doc, [id.melk], 'Lidl', NOOR, 2001); S.tick(doc, id.melk, true, NOOR, 2002);
  assert.equal(S.add(doc, { name: 'Halfvolle melk 1 l' }, 2003), id.melk);
  assert.deepEqual([x(doc, id.melk).done, x(doc, id.melk).qty, x(doc, id.melk).cs], [false, 1, undefined], 'nieuwe ronde: één stuk en nog niemand haalt het');
  S.qty(doc, id.melk, -5, 2004); assert.equal(x(doc, id.melk).qty, 1);
  assert.equal(S.add(doc, { name: '  ' }, 2005), null);
});

test('naam ingevuld: ook bij wat je al haalt of kocht; van een ander blijft de naam', () => {
  const { doc, id } = huis();
  S.claim(doc, [id.melk], 'Lidl', STIL, 2000); S.claim(doc, [id.brood], 'Lidl', NOOR, 2000); S.tick(doc, id.kip, true, STIL, 2000);
  S.rename(doc, { k: STIL.k, name: 'Daan' }, 2001);
  assert.deepEqual([x(doc, id.melk).cw, x(doc, id.brood).cw, x(doc, id.kip).dw], ['Daan', 'Noor', 'Daan']);
});

test('alleen een naam op het lijstje: product erbij kiezen geeft prijzen', () => {
  const { doc, id } = huis(['banaan']);
  S.product(doc, id.banaan, { name: 'Bananen los 1 kg', q: 'Bananen los 1 kg', pm: { Lidl: 1.29 } }, 2000);
  assert.deepEqual([x(doc, id.banaan).name, x(doc, id.banaan).pm, S.view(doc, IK, []).total], ['Bananen los 1 kg', { Lidl: 1.29 }, 1.29]);
});

test('weghalen en gekochte weghalen: de rest van de groep ziet het ook', () => {
  const { doc, id } = huis(), other = Sync.norm(JSON.parse(JSON.stringify(doc)));
  S.tick(doc, id.kip, true, IK, 2000); S.remove(doc, id.banaan, 2001); assert.equal(S.clearDone(doc, 2002), 1);
  const m = Sync.merge(other, Sync.norm(doc), 3000);
  assert.deepEqual([m.items.length, m.items.some((i) => i.id === id.kip || i.id === id.banaan)], [5, false]);
});

test('vol: oude gekochte producten maken plaats, anders kan er niets meer bij', () => {
  const doc = S.create('Groot', [], 1);
  for (let i = 0; i < 300; i++) assert.ok(S.add(doc, { name: 'P' + i }, 10 + i));
  assert.equal(S.add(doc, { name: 'Te veel' }, 999), null);
  S.tick(doc, doc.items[4].id, true, IK, 1000);
  assert.ok(S.add(doc, { name: 'Past weer' }, 1001));
  assert.deepEqual([doc.items.length, doc.items.some((i) => i.name === 'P4')], [300, false]);
});

test('300 producten bij 20 winkels: snel genoeg voor een telefoon', () => {
  const doc = S.create('Groot', [], 1);
  for (let i = 0; i < 300; i++) S.add(doc, { name: 'P' + i, pm: Object.fromEntries(Array.from({ length: 20 }, (_, j) => ['W' + j, 1 + ((i * 7 + j * 13) % 50) / 10])) }, 10 + i);
  const t = Date.now(); S.view(doc, IK, []);
  assert.ok(Date.now() - t < 1000, Date.now() - t + ' ms');
});

test('beginnen met mijn lijstje: alleen wat nog gekocht moet worden, met prijzen; het document is meteen te versturen', () => {
  const doc = S.create('Huis', [{ id: 'q', name: 'Melk', qty: 2, ean: '871', pm: { Lidl: 1.05 }, done: false, tgt: 1 }, { name: 'Brood', done: true }, { name: 'Kaas', qty: 1, price: 4, done: false, shop: 'Jumbo' }], 50);
  assert.deepEqual(doc.items.map((i) => [i.name, i.qty, i.pm]), [['Melk', 2, { Lidl: 1.05 }], ['Kaas', 1, { Jumbo: 4 }]]);
  assert.ok(Sync.same(doc, Sync.norm(doc)));
  assert.equal(doc.mu, 50);
});
