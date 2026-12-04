// Winkels in de buurt: één keer per week alle vestigingen van de ketens (met openingstijden) en alle supermarkten en buurtwinkels
// met een naam in Nederland en Duitsland uit OpenStreetMap (Overpass),
// per vak van 0,25° in een klein bestand. De app haalt alleen het vak rond je plek op (zie lib/nearby.js).
// Gebruik: node tools/winkels/build.js <uitvoermap>
'use strict';
const fs = require('fs');
const path = require('path');
const N = require('../../lib/nearby');

const OUT = process.argv[2] || 'out';
// Meerdere openbare Overpass-servers: is de eerste druk (502/504/429), dan de volgende.
const SERVERS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter', 'https://overpass.private.coffee/api/interpreter', 'https://maps.mail.ru/osm/tools/overpass/api/interpreter'];
// Een server waarvan de database stuk is ("No such file or directory"), slaan we de rest van de run over.
const broken = new Set();
const UA = 'Prijsscanner/1.0 (weekly store list; https://github.com/donay213-coder/Product-scanner)';
// Gebied per land (met een randje over de grens: winkels net over de grens tellen ook mee) en in hoeveel vakken.
// Iets kleinere vakken dan eerst: sinds ook alle supermarkten en buurtwinkels meegaan, is elk antwoord groter.
const AREAS = { NL: { bbox: [50.70, 3.30, 53.60, 7.30], rows: 3, cols: 3 }, DE: { bbox: [47.20, 5.80, 55.10, 15.10], rows: 6, cols: 4 } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// Minimaal verwacht (anders niet publiceren: liever de oude lijst dan een lege).
const MIN = { NL: { 'albert heijn': 800, jumbo: 500, lidl: 350 }, DE: { rewe: 2500, edeka: 2500, lidl: 2500 } };

async function fetchTile(bbox) {
  let last;
  for (let attempt = 0; attempt < 10; attempt++) {
    const ok = SERVERS.filter((u) => !broken.has(u)), url = (ok.length ? ok : SERVERS)[attempt % (ok.length || SERVERS.length)];
    try {
      const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded', 'user-agent': UA }, body: 'data=' + encodeURIComponent(N.overpassQuery(bbox)) });
      if (!r.ok) throw new Error(`${new URL(url).host} ${r.status}`);
      const text = await r.text();
      if (!text.trimStart().startsWith('{')) { // Overpass meldt een time-out of drukte als XML/HTML: de reden in het logboek
        const plain = text.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
        const why = (/(?:Error|runtime error|remark)\s*:?\s*(.{0,160})/i.exec(plain) || [, plain.slice(0, 160)])[1].trim();
        throw new Error(`${new URL(url).host}: ${why.slice(0, 160)}`);
      }
      const j = JSON.parse(text);
      if (j.remark && /error|timed out|out of memory/i.test(j.remark)) throw new Error(`${new URL(url).host}: ${String(j.remark).slice(0, 160)}`);
      return j;
    } catch (e) {
      last = e;
      if (/No such file or directory|osm3s_osm_base/.test(e.message)) broken.add(url);
      console.log(`vak ${bbox.join(',')}: poging ${attempt + 1} mislukt (${e.message})`);
      await sleep(Math.min(120000, 20000 * (attempt + 1))); // druk: steeds langer wachten, hooguit 2 minuten
    }
  }
  throw last;
}
(async () => {
  const counts = {};
  const all = {};
  for (const [iso, area] of Object.entries(AREAS)) {
    const byKey = {};
    for (const bbox of N.tiles(area.bbox, area.rows, area.cols)) { N.collect(await fetchTile(bbox), byKey); await sleep(5000); } // rustig aan
    counts[iso] = Object.fromEntries(Object.entries(byKey).map(([k, v]) => [k, v.length]).sort());
    for (const [k, n] of Object.entries(MIN[iso])) if ((byKey[k] || []).length < n) throw new Error(`${iso}: maar ${(byKey[k] || []).length} vestigingen van ${k} (verwacht minstens ${n}); niet gepubliceerd`);
    for (const [k, pts] of Object.entries(byKey)) (all[k] = all[k] || []).push(...pts);
    console.log(iso, JSON.stringify(counts[iso]));
  }
  // Dubbel (vakken overlappen aan de rand, NL en DE overlappen aan de grens): één keer per plek.
  // (winkels zonder keten: plek + naam; ketens: alleen de plek)
  for (const k of Object.keys(all)) all[k] = [...new Map(all[k].map((p) => [p.slice(0, k === '_' ? 3 : 2).join(','), p])).values()];
  const cells = N.toCells(all);
  fs.mkdirSync(path.join(OUT, 'c'), { recursive: true });
  for (const [id, doc] of Object.entries(cells)) fs.writeFileSync(path.join(OUT, 'c', id + '.json'), JSON.stringify(doc));
  fs.writeFileSync(path.join(OUT, 'meta.json'), JSON.stringify({ v: 1, updated: new Date().toISOString(), step: N.STEP, cells: Object.keys(cells).length, counts,
    source: 'OpenStreetMap-bijdragers, ODbL (https://www.openstreetmap.org/copyright)' }));
  console.log('vakken:', Object.keys(cells).length);
})().catch((e) => { console.error(e.message); process.exit(1); });
