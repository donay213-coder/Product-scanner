// Instellingen voor de eigen server (Cloudflare Worker), zodat Cloudflare hem rechtstreeks uit GitHub kan zetten:
// niets kopiëren of plakken, en de opslag (KV) maakt Cloudflare zelf aan.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const raw = fs.readFileSync(path.join(root, 'wrangler.jsonc'), 'utf8');
const cfg = JSON.parse(raw.replace(/^\s*\/\/.*$/gm, ''));

test('wrangler: naam en code van de eigen server', () => {
  assert.strictEqual(cfg.name, 'prijsscanner-server');
  assert.ok(fs.existsSync(path.join(root, cfg.main)), cfg.main + ' bestaat');
  assert.match(cfg.main, /bol-worker\.mjs$/);
  assert.match(cfg.compatibility_date, /^20\d\d-\d\d-\d\d$/);
});

test('wrangler: opslag LISTS zonder vast id (Cloudflare maakt hem aan), en geen sleutels in het bestand', () => {
  assert.deepStrictEqual(cfg.kv_namespaces, [{ binding: 'LISTS' }]);
  const worker = fs.readFileSync(path.join(root, cfg.main), 'utf8');
  assert.ok(worker.includes('env.LISTS'), 'de server gebruikt dezelfde naam');
  assert.ok(!/key|secret|token|password|account_id/i.test(JSON.stringify(cfg)), 'geen sleutels of accountgegevens');
  assert.strictEqual(cfg.keep_vars, true, 'zelf ingevulde sleutels in Cloudflare blijven staan');
});
