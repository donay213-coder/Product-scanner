// Draait alle app-tests (test/e2e/*.e2e.js) tegen dist/index.html. Eerst bouwen: python3 build-static.py
const { spawnSync } = require('child_process');
const fs = require('fs'), path = require('path');
const dir = __dirname;
let failed = 0, total = 0;
for (const f of fs.readdirSync(dir).filter((n) => n.endsWith('.e2e.js')).sort()) {
  const r = spawnSync(process.execPath, [path.join(dir, f)], { encoding: 'utf8', timeout: 60000 });
  const out = (r.stdout || '') + (r.stderr || '');
  const oks = (out.match(/^OK /gm) || []).length, fails = out.split('\n').filter((l) => l.startsWith('FAIL'));
  total += oks + fails.length;
  const bad = r.status !== 0 || fails.length > 0 || oks === 0;
  if (bad) { failed++; console.log(`✗ ${f}: ${oks} ok, ${fails.length} fout (exit ${r.status})`); for (const l of fails) console.log('    ' + l); if (r.status !== 0 && !fails.length) console.log(out.split('\n').slice(-8).join('\n')); }
  else console.log(`✓ ${f}: ${oks} ok`);
}
console.log(`\n${total} controles, ${failed ? failed + ' bestand(en) met fouten' : 'alles in orde'}`);
process.exit(failed ? 1 : 0);
