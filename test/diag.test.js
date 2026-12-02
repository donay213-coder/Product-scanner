const test = require('node:test');
const assert = require('node:assert');
const D = require('../lib/diag');

const full = { product_name: 'Nutella', nutriscore_grade: 'e', categories_tags: ['en:spreads'], allergens_tags: ['en:milk'], ingredients_analysis_tags: ['en:vegetarian'], states_tags: ['en:ingredients-completed'], labels_tags: ['en:green-dot'], ingredients_tags: ['en:sugar'] };

test('checkProduct: ook de velden voor halal worden gecontroleerd', () => {
  const p = { ...full }; delete p.labels_tags;
  assert.deepStrictEqual(D.checkProduct({ status: 1, product: p }), { level: 'warn', detail: 'Nutella gevonden, maar velden ontbreken: labels_tags' });
});

test('checkProduct: compleet antwoord is in orde', () => {
  assert.deepStrictEqual(D.checkProduct({ status: 1, product: full }), { level: 'ok', detail: 'Nutella gevonden, alle velden aanwezig' });
});

test('checkProduct: ontbrekende velden geven een waarschuwing met de namen', () => {
  const p = { ...full }; delete p.allergens_tags; delete p.states_tags;
  assert.deepStrictEqual(D.checkProduct({ status: 1, product: p }), { level: 'warn', detail: 'Nutella gevonden, maar velden ontbreken: allergens_tags, states_tags' });
});

test('checkProduct: product niet gevonden of onleesbaar is een probleem', () => {
  assert.strictEqual(D.checkProduct({ status: 0 }).level, 'fail');
  assert.strictEqual(D.checkProduct(null).level, 'fail');
});

test('checkSearch: scorefilter werkt als alle resultaten in de gevraagde scores vallen', () => {
  const j = { count: 40, products: [{ nutriscore_grade: 'a' }, { nutriscore_grade: 'c' }] };
  assert.deepStrictEqual(D.checkSearch(j, ['a', 'b', 'c']), { level: 'ok', detail: '40 producten, scorefilter werkt' });
});

test('checkSearch: genegeerd filter is een waarschuwing, geen resultaten ook', () => {
  assert.deepStrictEqual(D.checkSearch({ count: 3, products: [{ nutriscore_grade: 'e' }] }, ['a', 'b']), { level: 'warn', detail: '3 producten, maar het scorefilter werd genegeerd (de app filtert dan zelf)' });
  assert.strictEqual(D.checkSearch({ count: 0, products: [] }, ['a']).level, 'warn');
  assert.strictEqual(D.checkSearch({}, ['a']).level, 'fail');
});

test('httpProblem: limiet is een waarschuwing, de rest een probleem', () => {
  assert.deepStrictEqual(D.httpProblem(429), { level: 'warn', detail: 'limiet bereikt, probeer het over een minuut opnieuw' });
  assert.deepStrictEqual(D.httpProblem(503), { level: 'fail', detail: 'server antwoordt met fout 503' });
  assert.deepStrictEqual(D.httpProblem(0, 'timeout'), { level: 'fail', detail: 'geen antwoord binnen 20 seconden' });
  assert.deepStrictEqual(D.httpProblem(0, 'Failed to fetch'), { level: 'fail', detail: 'niet bereikbaar (Failed to fetch)' });
});

test('fmtBytes in Nederlandse notatie', () => {
  assert.strictEqual(D.fmtBytes(512), '512 B');
  assert.strictEqual(D.fmtBytes(2048), '2 kB');
  assert.strictEqual(D.fmtBytes(3.6 * 1024 * 1024), '3,6 MB');
});

test('summary en report', () => {
  const r = [{ name: 'A', level: 'ok', detail: 'x' }, { name: 'B', level: 'warn', detail: 'y' }, { name: 'C', level: 'fail', detail: 'z' }, { name: 'D', level: 'fail', detail: 'w' }];
  assert.strictEqual(D.summary(r.slice(0, 1)), 'Alles werkt');
  assert.strictEqual(D.summary(r.slice(0, 2)), '1 waarschuwing');
  assert.strictEqual(D.summary(r), '2 problemen, 1 waarschuwing');
  assert.strictEqual(D.summary([r[2]]), '1 probleem');
  const t = D.report(r, { version: 'v1', ua: 'UA', at: '2026-11-20 02:00' });
  assert.strictEqual(t.split('\n')[0], 'Prijsscanner test 2026-11-20 02:00 (versie v1)');
  assert.ok(t.includes('✓ A: x') && t.includes('! B: y') && t.includes('✗ C: z'));
  assert.ok(t.trim().endsWith('Apparaat: UA'));
});

test('checkSearch: ook het antwoord van de nieuwe zoekdienst (hits in plaats van products)', () => {
  assert.deepStrictEqual(D.checkSearch({ count: 40, hits: [{ nutriscore_grade: 'a' }, { nutriscore_grade: 'b' }] }, ['a', 'b']), { level: 'ok', detail: '40 producten, scorefilter werkt' });
  assert.strictEqual(D.checkSearch({ count: 0, hits: [] }, ['a']).level, 'warn');
  assert.strictEqual(D.checkSearch({ hits: [{ nutriscore_grade: 'e' }] }, ['a']).level, 'warn');
  assert.deepStrictEqual(D.checkSearch({ errors: [{ title: 'QueryParseError' }] }, ['a']), { level: 'fail', detail: 'antwoord onleesbaar' });
});
