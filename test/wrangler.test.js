// Instellingen voor de eigen server (Cloudflare Worker), zodat Cloudflare hem rechtstreeks uit GitHub kan zetten:
// niets kopiëren of plakken, en de opslag (KV) maakt Cloudflare zelf aan.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const raw = fs.readFileSync(path.join(root, 'wrangler.jsonc'), 'utf8');
const cfg = JSON.parse(raw.replace(/^\s*\/\/.*$/gm, ''));

test('wrangler: naam en code van de eigen server', () => {
  assert.strictEqual(cfg.name, 'product-scanner');
  assert.ok(fs.existsSync(path.join(root, cfg.main)), cfg.main + ' bestaat');
  assert.match(fs.readFileSync(path.join(root, cfg.main), 'utf8'), /from '\.\/bol-worker\.mjs'/, 'index.mjs begint bij bol-worker.mjs');
  assert.match(cfg.compatibility_date, /^20\d\d-\d\d-\d\d$/);
});

test('wrangler: opslag OPSLAG zonder vast id (Cloudflare maakt hem aan), en geen sleutels in het bestand', () => {
  assert.deepStrictEqual(cfg.kv_namespaces, [{ binding: 'OPSLAG' }]);
  const worker = fs.readFileSync(path.join(root, 'worker/bol-worker.mjs'), 'utf8');
  assert.ok(worker.includes('env.OPSLAG'), 'de server gebruikt dezelfde naam');
  assert.ok(!/key|secret|token|password|account_id/i.test(JSON.stringify(cfg)), 'geen sleutels of accountgegevens');
  assert.strictEqual(cfg.keep_vars, true, 'zelf ingevulde sleutels in Cloudflare blijven staan');
});

test('wrangler: elk samen-lijstje en elke telefoon met meldingen een eigen opslagvak (Durable Object, gratis plan)', async () => {
  assert.deepStrictEqual(cfg.durable_objects, { bindings: [{ name: 'LIJSTEN', class_name: 'Lijst' }, { name: 'MELDINGEN', class_name: 'Melding' }, { name: 'PRIJZEN', class_name: 'Prijzen' }] });
  assert.deepStrictEqual(cfg.migrations, [{ tag: 'v1', new_sqlite_classes: ['Lijst'] }, { tag: 'v2', new_sqlite_classes: ['Melding'] }, { tag: 'v3', new_sqlite_classes: ['Prijzen'] }], 'niet wijzigen: Cloudflare onthoudt welke stappen al gedaan zijn');
  const mod = await import(require('url').pathToFileURL(path.join(root, cfg.main)).href);
  assert.strictEqual(typeof mod.Lijst, 'function', 'de server levert dit vak');
  assert.strictEqual(typeof mod.Melding, 'function', 'en dit vak');
  assert.strictEqual(typeof mod.Prijzen, 'function', 'en dit vak');
});

test('publiceren: de app wijst naar de server die Cloudflare uit deze repository bouwt, in een vorm die de build aanneemt', () => {
  const wf = fs.readFileSync(path.join(root, '.github/workflows/app.yml'), 'utf8');
  const url = (wf.match(/vars\.BOL_BASE \|\| '([^']+)'/) || [])[1];
  assert.ok(url, 'standaardadres in app.yml');
  assert.ok(url.startsWith(`https://${cfg.name}.`) && url.endsWith('.workers.dev/'), url);
});
