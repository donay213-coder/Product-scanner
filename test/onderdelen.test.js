// Elk onderdeel dat de app op naam opzoekt, $("naam"), moet ook echt op de pagina staan. De app-tests merken dat niet:
// die maken elk onderdeel vanzelf aan. Zo bleef het productscherm een keer hangen op "Bezig met zoeken…".
const test = require('node:test');
const assert = require('node:assert');
const html = require('fs').readFileSync(require('path').join(__dirname, '..', 'public', 'index.html'), 'utf8');

test('elk onderdeel dat de app gebruikt, staat op de pagina', () => {
  const ids = new Set([...html.matchAll(/\bid=\\?["']([\w-]+)/g)].map((m) => m[1]));
  const used = new Set([...html.matchAll(/(?:\$|getElementById)\(\s*["']([\w-]+)["']\s*\)/g)].map((m) => m[1]));
  assert.ok(used.size > 100, 'onderdelen gevonden: ' + used.size);
  assert.deepStrictEqual([...used].filter((u) => !ids.has(u)), []);
});
