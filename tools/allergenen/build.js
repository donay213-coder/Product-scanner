'use strict';
// Maakt public/allergenen.json (woorden per allergeen in nl, en, de, fr) uit de taxonomie van Open Food Facts.
// Gebruik: curl -sS -o /tmp/allergens.txt https://raw.githubusercontent.com/openfoodfacts/openfoodfacts-server/main/taxonomies/allergens.txt
//          node tools/allergenen/build.js /tmp/allergens.txt
const fs = require('fs'), path = require('path');
const Food = require('../../lib/food'), Health = require('../../lib/health');
const src = process.argv[2];
if (!src) { console.error('Geef het pad naar allergens.txt'); process.exit(1); }
const keys = Health.ALLERGENS.map((a) => a.key);
const t = Food.allergenTable(fs.readFileSync(src, 'utf8'), keys);
const missing = keys.filter((k) => !t[k]);
if (missing.length) { console.error('Ontbreekt in de taxonomie:', missing.join(', ')); process.exit(1); }
const out = path.join(__dirname, '../../public/allergenen.json');
fs.writeFileSync(out, JSON.stringify(t));
console.log(Object.keys(t).length, 'allergenen,', fs.statSync(out).size, 'bytes →', path.relative(process.cwd(), out));
