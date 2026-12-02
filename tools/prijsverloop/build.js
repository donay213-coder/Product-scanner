// Prijsverloop maken (draait wekelijks op GitHub, .github/workflows/prijsverloop.yml).
// Checkjebon bewaart elke versie van het supermarktbestand op GitHub. Dit script kiest het afgelopen jaar elke 14 dagen
// één versie, maakt per product (winkel + productcode) een prijsreeks in centen en verdeelt die over 256 kleine bestanden.
// Gebruik: node tools/prijsverloop/build.js <map met git-kopie van supermarkt/checkjebon> <uitvoermap>
'use strict';
const H = require('../../lib/history');
const DAY = 86400e3, FILE = 'data/supermarkets.json';

// commits: [{ sha, date (ms) }] in willekeurige volgorde. Per doeldatum de laatste versie op of voor die dag; oud naar nieuw.
function pickDates(commits, now, { points = 27, stepDays = 14 } = {}) {
  const desc = [...commits].sort((a, b) => b.date - a.date), out = [], seen = new Set();
  for (let k = 0; k < points; k++) {
    const target = now - k * stepDays * DAY, c = desc.find((x) => x.date <= target);
    if (c && !seen.has(c.sha)) { seen.add(c.sha); out.push(c); }
  }
  return out.sort((a, b) => a.date - b.date);
}

// snaps: [{ date: 'JJJJ-MM-DD', data: [{ n: winkel, d: [{ n, l, p, s }] }] }] oud naar nieuw.
function build(snaps, updated) {
  const N = snaps.length, all = new Map();
  snaps.forEach((snap, i) => {
    for (const c of snap.data || []) for (const it of (c && c.d) || []) {
      const price = Number(it && it.p);
      if (!(price > 0) || !it.n) continue;
      const key = H.histKey(c.n, it.l, it.n);
      let a = all.get(key);
      if (!a) all.set(key, (a = new Array(N).fill(null)));
      a[i] = Math.round(price * 100);
    }
  });
  const shards = {};
  for (const [key, a] of all) (shards[H.shardOf(key)] = shards[H.shardOf(key)] || {})[key] = a;
  return { meta: { v: 1, dates: snaps.map((s) => s.date), shards: 256, stepDays: 14, updated, products: all.size, source: 'Checkjebon (github.com/supermarkt/checkjebon)' }, shards };
}

if (require.main === module) {
  const { execFileSync } = require('child_process'), fs = require('fs'), path = require('path');
  const [repo, outDir] = process.argv.slice(2);
  if (!repo || !outDir) { console.error('gebruik: node build.js <checkjebon-map> <uitvoermap>'); process.exit(2); }
  const git = (args, big) => execFileSync('git', ['-C', repo, ...args], { encoding: 'utf8', maxBuffer: big ? 512e6 : 64e6 });
  const commits = git(['log', '--format=%H %cI', '--', FILE]).trim().split('\n').filter(Boolean).map((l) => { const [sha, d] = l.split(' '); return { sha, date: Date.parse(d) }; });
  const picked = pickDates(commits, Date.now());
  console.log(`${commits.length} versies, ${picked.length} gekozen`);
  const snaps = [];
  for (const c of picked) {
    const t0 = Date.now(), data = JSON.parse(git(['show', `${c.sha}:${FILE}`], true));
    snaps.push({ date: new Date(c.date).toISOString().slice(0, 10), data });
    console.log(`  ${snaps[snaps.length - 1].date} ${c.sha.slice(0, 7)} ${data.reduce((n, x) => n + ((x && x.d) || []).length, 0)} producten (${Date.now() - t0} ms)`);
  }
  const out = build(snaps, new Date().toISOString());
  fs.mkdirSync(path.join(outDir, 's'), { recursive: true });
  fs.writeFileSync(path.join(outDir, 'meta.json'), JSON.stringify(out.meta));
  let total = 0;
  for (const [s, obj] of Object.entries(out.shards)) { const txt = JSON.stringify(obj); total += txt.length; fs.writeFileSync(path.join(outDir, 's', s + '.json'), txt); }
  console.log(`${out.meta.products} producten in ${Object.keys(out.shards).length} bestanden, samen ${(total / 1e6).toFixed(1)} MB (gemiddeld ${(total / 256 / 1e3).toFixed(0)} kB per bestand, ongecomprimeerd)`);
}

module.exports = { pickDates, build };
