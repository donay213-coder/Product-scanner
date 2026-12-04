const test = require('node:test');
const assert = require('node:assert');
const B = require('../lib/backup');

const mem = (o = {}) => ({ d: { ...o }, getItem(k) { return this.d[k] ?? null; }, setItem(k, v) { this.d[k] = String(v); }, removeItem(k) { delete this.d[k]; }, key(i) { return Object.keys(this.d)[i] ?? null; }, get length() { return Object.keys(this.d).length; } });
const S = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, JSON.stringify(v)]));
const lists = { Jumbo: [{ id: 'a', name: 'Melk', qty: 1, price: 1.05 }], AH: [{ id: 'b', name: 'Brood', qty: 2, price: null }, { id: 'c', name: 'Kaas', qty: 1, price: 4.5 }] };

test('exportData: alleen eigen gegevens, geen cache of onbekende sleutels', () => {
  const st = mem({ ...S({ lists, customShops: ['Buurtsuper'], prefs: { vegan: true, allergens: [] }, 'mine:8712': [{ shop: 'Shell', price: 1.5 }], cjbTs: 123, other: 'x' }), broken: '{niet json' });
  const e = B.exportData(st, Date.UTC(2026, 10, 20, 2, 0));
  assert.strictEqual(e.app, 'prijsscanner');
  assert.strictEqual(e.version, 1);
  assert.strictEqual(e.at, '2026-11-20T02:00:00.000Z');
  assert.deepStrictEqual(Object.keys(e.data).sort(), ['customShops', 'lists', 'mine:8712', 'prefs']);
  assert.deepStrictEqual(e.data.lists, lists);
});

test('parseBackup: leest een geldige back-up met samenvatting', () => {
  const txt = JSON.stringify({ app: 'prijsscanner', version: 1, at: '2026-11-20T02:00:00.000Z', data: { lists, customShops: ['Buurtsuper'], 'mine:1': [{ shop: 'A', price: 1 }], 'mine:2': [{ shop: 'B', price: 2 }], prefs: { vegan: true } } });
  const r = B.parseBackup(txt);
  assert.strictEqual(r.ok, true);
  assert.deepStrictEqual(r.summary, { lists: 2, items: 3, prices: 2, shops: 1, prefs: true, at: '2026-11-20T02:00:00.000Z' });
  assert.deepStrictEqual(r.skipped, []);
});

test('parseBackup: weigert ander bestand, kapotte JSON en een nieuwere versie', () => {
  assert.deepStrictEqual(B.parseBackup('{kapot'), { ok: false, error: 'Dit bestand is geen geldige back-up (geen JSON).' });
  assert.deepStrictEqual(B.parseBackup(JSON.stringify({ app: 'iets', version: 1, data: {} })), { ok: false, error: 'Dit bestand is geen back-up van Prijsscanner.' });
  assert.deepStrictEqual(B.parseBackup(JSON.stringify({ app: 'prijsscanner', version: 2, data: {} })), { ok: false, error: 'Deze back-up komt van een nieuwere versie van de app. Werk de app eerst bij.' });
  assert.strictEqual(B.parseBackup(JSON.stringify({ app: 'prijsscanner', version: 1, data: {} })).ok, false, 'lege back-up');
});

test('parseBackup: onderdelen met een verkeerde vorm worden overgeslagen en genoemd', () => {
  const txt = JSON.stringify({ app: 'prijsscanner', version: 1, data: { lists: { Jumbo: 'geen lijst' }, customShops: [1, 2], names: { '123': 'Reep' }, 'mine:9': [{ shop: 'A', price: 'duur' }], evil: 'x', autoRefresh: false } });
  const r = B.parseBackup(txt);
  assert.strictEqual(r.ok, true);
  assert.deepStrictEqual(Object.keys(r.data).sort(), ['autoRefresh', 'names']);
  assert.deepStrictEqual(r.skipped.sort(), ['customShops', 'evil', 'lists', 'mine:9']);
});

test('applyBackup: vervangt eigen gegevens, laat de rest staan', () => {
  const st = mem({ ...S({ lists: { Oud: [] }, customShops: ['Oud'], 'mine:old': [{ shop: 'X', price: 9 }], cjbTs: 5 }), sw: 'blijft' });
  B.applyBackup(st, { lists, prefs: { vegan: true } });
  assert.deepStrictEqual(JSON.parse(st.getItem('lists')), lists);
  assert.deepStrictEqual(JSON.parse(st.getItem('prefs')), { vegan: true });
  assert.strictEqual(st.getItem('customShops'), null, 'oude eigen winkels weg');
  assert.strictEqual(st.getItem('mine:old'), null, 'oude eigen prijzen weg');
  assert.strictEqual(st.getItem('cjbTs'), '5', 'cache blijft');
  assert.strictEqual(st.getItem('sw'), 'blijft');
});

test('fileName met datum', () => {
  assert.strictEqual(B.fileName(Date.UTC(2026, 10, 20, 2, 0)), 'prijsscanner-backup-2026-11-20.json');
});

test('back-up neemt ook vaste boodschappen, Mijn winkels, bespaarteller en afdelingen mee', () => {
  const own = { favs: [{ code: '871', name: 'Calvé', p0: 2.49, t: 1 }], myShops: ['Lidl'], spent: [{ id: 'a', t: 1, name: 'X', shop: 'Lidl', price: 1, qty: 1, saved: null }],
    listGroup: true, aisleFix: { cadeaukaart: 'snoep' }, scanSound: false, tankType: 'e10', country: 'de' };
  const e = B.exportData(mem(S(own)), 0);
  assert.deepStrictEqual(Object.keys(e.data).sort(), Object.keys(own).sort());
  const p = B.parseBackup(JSON.stringify(e));
  assert.ok(p.ok && !p.skipped.length, JSON.stringify(p.skipped));
  const bad = B.parseBackup(JSON.stringify({ ...e, data: { listGroup: true, aisleFix: { a: 5 }, spent: [{ t: 'x' }], myShops: [1], country: 'fr' } }));
  assert.deepStrictEqual([...bad.skipped].sort(), ['aisleFix', 'country', 'myShops', 'spent']);
});
