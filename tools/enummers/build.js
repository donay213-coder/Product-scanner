'use strict';
// Maakt public/enummers.json (E-nummer → Nederlandse naam) uit de taxonomie van Open Food Facts.
// Gebruik: curl -sS -o /tmp/additives.txt https://raw.githubusercontent.com/openfoodfacts/openfoodfacts-server/main/taxonomies/additives.txt
//          node tools/enummers/build.js /tmp/additives.txt
const fs = require('fs'), path = require('path');
const Food = require('../../lib/food');
const src = process.argv[2];
if (!src) { console.error('Geef het pad naar additives.txt'); process.exit(1); }
const t = Food.enummers(fs.readFileSync(src, 'utf8'));
const out = path.join(__dirname, '../../public/enummers.json');
fs.writeFileSync(out, JSON.stringify(t));
console.log(Object.keys(t).length, 'E-nummers,', fs.statSync(out).size, 'bytes →', path.relative(process.cwd(), out));
