// Winkels in de buurt: één keer per week alle vestigingen van de ketens in Nederland en Duitsland uit OpenStreetMap (Overpass),
// per vak van 0,25° in een klein bestand. De app haalt alleen het vak rond je plek op (zie lib/nearby.js).
// Gebruik: node tools/winkels/build.js <uitvoermap>
'use strict';
const fs = require('fs');
const path = require('path');
const N = require('../../lib/nearby');

const OUT = process.argv[2] || 'out';
const URL = 'https://overpass-api.de/api/interpreter';
const UA = 'Prijsscanner/1.0 (weekly store list; https://github.com/donay213-coder/Product-scanner)';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// Minimaal verwacht (anders niet publiceren: liever de oude lijst dan een lege).
const MIN = { NL: { 'albert heijn': 800, jumbo: 500, lidl: 350 }, DE: { rewe: 2500, edeka: 2500, lidl: 2500 } };

async function country(iso) {
  let last;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const r = await fetch(URL, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded', 'user-agent': UA }, body: 'data=' + encodeURIComponent(N.overpassQuery(iso)) });
      if (r.status === 429 || r.status >= 500) throw new Error('Overpass ' + r.status);
      if (!r.ok) throw new Error('Overpass ' + r.status);
      return await r.json();
    } catch (e) { last = e; console.log(`${iso}: poging ${attempt} mislukt (${e.message}), even wachten`); await sleep(60000 * attempt); }
  }
  throw last;
}

(async () => {
  const counts = {};
  const all = {};
  for (const iso of ['NL', 'DE']) {
    const json = await country(iso);
    const byKey = N.collect(json);
    counts[iso] = Object.fromEntries(Object.entries(byKey).map(([k, v]) => [k, v.length]).sort());
    for (const [k, n] of Object.entries(MIN[iso])) if ((byKey[k] || []).length < n) throw new Error(`${iso}: maar ${(byKey[k] || []).length} vestigingen van ${k} (verwacht minstens ${n}); niet gepubliceerd`);
    for (const [k, pts] of Object.entries(byKey)) (all[k] = all[k] || []).push(...pts);
    console.log(iso, JSON.stringify(counts[iso]));
    await sleep(20000); // rustig aan met de openbare dienst
  }
  const cells = N.toCells(all);
  fs.mkdirSync(path.join(OUT, 'c'), { recursive: true });
  for (const [id, doc] of Object.entries(cells)) fs.writeFileSync(path.join(OUT, 'c', id + '.json'), JSON.stringify(doc));
  fs.writeFileSync(path.join(OUT, 'meta.json'), JSON.stringify({ v: 1, updated: new Date().toISOString(), step: N.STEP, cells: Object.keys(cells).length, counts,
    source: 'OpenStreetMap-bijdragers, ODbL (https://www.openstreetmap.org/copyright)' }));
  console.log('vakken:', Object.keys(cells).length);
})().catch((e) => { console.error(e.message); process.exit(1); });
