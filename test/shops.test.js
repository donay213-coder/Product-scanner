const test = require('node:test');
const assert = require('node:assert');
const S = require('../lib/shops');

test('andere winkels: bouwmarkten, Hema en drogisten met een werkende zoeklink', () => {
  const o = S.links('accuboormachine 18V').others;
  const by = Object.fromEntries(o.map((x) => [x.name, x.url]));
  for (const n of ['Gamma', 'Karwei', 'Praxis', 'Hornbach', 'Hubo', 'Hema', 'Blokker', 'Xenos', 'Action', 'Kruidvat', 'Etos']) assert.ok(by[n], 'ontbreekt: ' + n);
  assert.strictEqual(by.Hornbach, 'https://www.hornbach.nl/s/accuboormachine%2018V');
  assert.strictEqual(by.Gamma, 'https://duckduckgo.com/?q=site%3Agamma.nl%20accuboormachine%2018V');
  assert.strictEqual(by.Hema, 'https://duckduckgo.com/?q=site%3Ahema.nl%20accuboormachine%2018V');
  const w = S.links('x').webshops.map((x) => x.name);
  assert.ok(!w.includes('Kruidvat') && !w.includes('Action'), 'niet dubbel bij de webshops');
  assert.deepStrictEqual(S.OTHER_SHOPS.slice(0, 3), ['Gamma', 'Karwei', 'Praxis']);
});

test('badge: korte naam en kleur per winkel, op sleutel of op naam', () => {
  const S = require('../lib/shops');
  assert.deepStrictEqual(S.badge('ah'), S.badge('Albert Heijn'));
  assert.strictEqual(S.badge('Albert Heijn').abbr, 'AH');
  assert.strictEqual(S.badge('jumbo').abbr, 'J');
  assert.strictEqual(S.badge('Jan Linders').abbr, 'JL');
  assert.strictEqual(S.badge('bol').abbr, 'bol');
  assert.strictEqual(S.badge('eBay').abbr, 'eB');
  assert.ok(/^#[0-9a-f]{6}$/i.test(S.badge('Lidl').bg) && /^#[0-9a-f]{6}$/i.test(S.badge('Lidl').fg));
  const o = S.badge('Praxis');
  assert.strictEqual(o.abbr, 'PRA', 'onbekende winkel: eerste letters');
  assert.strictEqual(o.bg, S.badge('Gamma').bg, 'onbekende winkels: neutrale kleur');
  assert.strictEqual(S.badge('').abbr, '?');
});
