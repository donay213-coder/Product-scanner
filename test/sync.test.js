'use strict';
const test = require('node:test');
const assert = require('node:assert');
const Y = require('../lib/sync.js');

const DAY = 86400e3;
const it = (id, name, o = {}) => ({ id, name, qty: 1, done: false, su: 10, du: 10, ...o });
const doc = (items, o = {}) => Y.norm({ name: 'Huis', n: 0, mu: 1, items, tomb: {}, ...o });
const names = (d) => d.items.map((x) => x.name).sort();
const one = (d, id = 'a') => d.items.find((x) => x.id === id);
// Samenvoegen moet op elke telefoon hetzelfde geven, in welke volgorde ook.
function both(a, b, now = 1000) {
  const m = Y.merge(a, b, now), k = Y.merge(b, a, now);
  assert.ok(Y.same(m, k), 'zelfde uitkomst op beide telefoons');
  assert.ok(Y.same(Y.merge(m, a, now), m) && Y.same(Y.merge(m, b, now), m), 'nog eens samenvoegen verandert niets');
  return m;
}

test('allebei iets toegevoegd: alles staat erop, op volgorde van toevoegen', () => {
  const m = both(doc([it('a', 'Melk'), it('c', 'Kaas')]), doc([it('a', 'Melk'), it('b', 'Brood')]));
  assert.deepEqual(m.items.map((x) => x.name), ['Melk', 'Brood', 'Kaas']);
});

test('tegelijk afvinken, aantal wijzigen, "ik haal dit" en prijzen verversen: alles blijft', () => {
  const m = [it('a', 'Melk', { done: true, dw: 'Noor', dk: 'n1', du: 20 }), it('a', 'Melk', { qty: 3, su: 25 }), it('a', 'Melk', { cs: 'Lidl', cw: 'Daan', ck: 'd1', cu: 18 }), it('a', 'Melk', { pm: { Lidl: 1.05 }, pu: 30 })]
    .map((x) => doc([x])).reduce((x, y) => both(x, y));
  const x = one(m);
  assert.deepEqual([x.done, x.dw, x.qty, x.cs, x.cw, x.pm], [true, 'Noor', 3, 'Lidl', 'Daan', { Lidl: 1.05 }]);
});

test('precies dezelfde tijd, verschillende inhoud: beide telefoons kiezen hetzelfde', () => {
  assert.ok([2, 5].includes(one(both(doc([it('a', 'Melk', { qty: 2 })]), doc([it('a', 'Melk', { qty: 5 })]))).qty));
  assert.ok(['Thuis', 'Huis'].includes(both(doc([], { name: 'Thuis' }), doc([], { name: 'Huis' })).name));
});

test('weghalen wint van een oudere wijziging, niet van een nieuwere', () => {
  assert.deepEqual(names(both(doc([], { tomb: { a: 30 } }), doc([it('a', 'Melk', { su: 10, du: 20 })]))), []);
  const m = both(doc([], { tomb: { a: 30 } }), doc([it('a', 'Melk', { su: 10, du: 31 })]));
  assert.deepEqual(names(m), ['Melk'], 'iemand zette hem net terug op het lijstje');
  assert.deepEqual(m.tomb, {});
  assert.deepEqual(names(both(doc([], { tomb: { a: 30 } }), doc([it('a', 'Melk', { pm: { AH: 1 }, pu: 99 })]))), [], 'verse prijzen halen iets niet terug');
});

test('weggehaald blijft 90 dagen onthouden, zo lang als het lijstje bewaard wordt', () => {
  assert.deepEqual(Y.merge(doc([], { tomb: { x: 1, y: 40 * DAY } }), doc([]), 100 * DAY).tomb, { y: 40 * DAY });
});

test('naam en aantal winkels van de groep: de nieuwste wijziging', () => {
  const m = both(doc([], { name: 'Huis', n: 2, mu: 5 }), doc([], { name: 'Ons huis', n: 0, mu: 9 }));
  assert.deepEqual([m.name, m.n], ['Ons huis', 0]);
});

test('een klok die achterloopt: de laatste handeling telt toch', () => {
  assert.equal(Y.later(500, 100, undefined), 500);
  assert.equal(Y.later(500, 900, 200), 901, 'na de vorige wijziging, ook als de klok van deze telefoon achterloopt');
});

test('oud gedeeld lijstje (vast aan een winkel): naam en prijs van die winkel blijven', () => {
  const d = Y.norm({ v: 4, shop: 'Lidl', items: [{ id: 'a', name: 'Melk', qty: 2, done: true, price: 1.05, su: 10 }], tomb: { z: 5 } });
  assert.deepEqual([d.name, d.n, d.mu, d.tomb], ['Lidl', 0, 0, { z: 5 }]);
  assert.deepEqual([one(d).pm, one(d).done, one(d).du], [{ Lidl: 1.05 }, true, 10]);
});

test('verhuizen van een oud gedeeld lijstje: niet verstuurde wijzigingen gaan mee', () => {
  const st = { id: 'x', v: 3, base: { items: [{ id: 'a', name: 'Melk', qty: 1, done: false, su: 10 }, { id: 'b', name: 'Brood', qty: 1, done: false, su: 10 }], tomb: { q: 7 } } };
  const d = Y.fromOld(st, [{ id: 'a', name: 'Melk', qty: 1, done: true, pm: { Lidl: 1.05, AH: 1.2 }, upd: 40 }, { id: 'c', name: 'Kaas', qty: 1, done: false, price: 4, pm: {} }], 'Lidl', 50);
  assert.equal(d.name, 'Lidl');
  assert.deepEqual([one(d).su, one(d).du, one(d).pm, one(d).pu], [10, 50, { AH: 1.2, Lidl: 1.05 }, 40], 'alleen afvinken is nieuw');
  assert.deepEqual([one(d, 'c').su, one(d, 'c').pm], [50, { Lidl: 4 }]);
  assert.deepEqual(d.tomb, { b: 50, q: 7 }, 'brood was weggehaald');
  const server = Y.norm({ v: 3, shop: 'Lidl', ...st.base });
  assert.deepEqual(names(Y.merge(d, server, 60)), ['Kaas', 'Melk']);
});

test('klein en netjes: grenzen, rare invoer, dubbele producten', () => {
  const pm = Object.fromEntries(Array.from({ length: 30 }, (_, i) => ['Winkel ' + String(i).padStart(2, '0'), 30 - i]));
  const f = Y.fields({ id: 'a', name: 'x'.repeat(500), qty: 99999, done: 1, dw: 'y'.repeat(50), ean: '871', q: 'melk', img: 'javascript:1', pm: { ...pm, nul: 0, tekst: 'x' }, su: '12', cw: 'los' });
  assert.deepEqual([f.name.length, f.qty, f.done, f.dw.length, f.img, f.su, f.du], [120, 999, true, 20, undefined, 12, 12]);
  assert.equal(Object.keys(f.pm).length, 20, 'hoogstens 20 winkels');
  assert.equal(Math.min(...Object.values(f.pm)), 1, 'de goedkoopste blijven');
  assert.equal(f.cw, undefined, 'zonder code van een telefoon haalt niemand het');
  assert.equal(Y.norm({ items: [it('a', 'Melk'), it('a', 'Melk'), null, { name: 'zonder id' }] }).items.length, 1);
  const many = doc(Array.from({ length: 310 }, (_, i) => it('i' + String(i).padStart(3, '0'), 'P' + i, i < 15 ? { done: true, du: 100 - i } : {})));
  assert.equal(many.items.length, 300);
  assert.equal(many.items.filter((x) => x.done).length, 5, 'eerst gaat weg wat het langst geleden gekocht is');
  assert.ok(one(many, 'i000') && !one(many, 'i014'));
});

test('handtekening: zelfde inhoud zelfde tekst, anders niet; ids', () => {
  assert.equal(Y.sig(doc([it('a', 'Melk'), it('b', 'Brood')])), Y.sig(doc([it('b', 'Brood'), it('a', 'Melk')])));
  assert.notEqual(Y.sig(doc([it('a', 'Melk')])), Y.sig(doc([it('a', 'Melk', { qty: 2 })])));
  assert.equal(Y.validId('AbC_-0123456789abcdefgh'.slice(0, 22)), true);
  assert.equal(Y.validId('../etc'), false);
});

test('willekeurige wijzigingen op vijf telefoons: in elke volgorde samengevoegd hetzelfde', () => {
  let seed = 7; const rnd = (n) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed % n; };
  for (let round = 0; round < 200; round++) {
    const docs = Array.from({ length: 5 }, () => {
      const items = [], tomb = {};
      for (const id of ['a', 'b', 'c', 'd']) {
        if (rnd(4) === 0) tomb[id] = 1 + rnd(12);
        else if (rnd(4)) items.push(it(id, 'P' + rnd(2), { qty: 1 + rnd(3), su: 1 + rnd(12), du: 1 + rnd(12), done: !rnd(2), dk: 'k' + rnd(3), cu: rnd(9), ck: rnd(2) ? 'k' + rnd(3) : '', cs: 'Lidl', pm: { AH: 1 + rnd(3) }, pu: rnd(9) }));
      }
      return doc(items, { tomb, mu: 1 + rnd(3), name: 'N' + rnd(3) });
    });
    const all = (order) => order.map((i) => docs[i]).reduce((x, y) => Y.merge(x, y, 100));
    const first = all([0, 1, 2, 3, 4]);
    for (const o of [[4, 3, 2, 1, 0], [2, 0, 4, 1, 3]]) assert.ok(Y.same(first, all(o)), 'ronde ' + round);
  }
});
