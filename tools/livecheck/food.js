'use strict';
// Controle met echte gegevens: haalt een paar echte producten op bij Open Food Facts precies zoals de app dat doet
// en toont wat "Wat zit erin?" en de beschrijving ervan maken. Draait op GitHub (workflow "Controle met echte producten").
// Geen sleutels nodig; er wordt niets opgeslagen.
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '../..');
const Food = require(path.join(root, 'lib/food')), Health = require(path.join(root, 'lib/health')), Search = require(path.join(root, 'lib/search'));
const E = JSON.parse(fs.readFileSync(path.join(root, 'public/enummers.json'), 'utf8'));
const html = fs.readFileSync(path.join(root, 'public/index.html'), 'utf8');
const FIRST = /world\.openfoodfacts\.org\/api\/v2\/product\/\$\{code\}\.json\?fields=([^`]+)`/.exec(html)[1]; // velden van de eerste opvraging in de app
const UA = { 'User-Agent': 'Prijsscanner-controle/1.0 (github.com/donay213-coder/Product-scanner)' };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// Open Food Facts begrenst het aantal verzoeken per minuut (429); dan even wachten en opnieuw (GitHub deelt adressen met anderen)
async function get(url) {
  for (let i = 0; ; i++) {
    const r = await fetch(url, { headers: UA });
    if (r.status === 429 && i < 4) { await sleep(20000 * (i + 1)); continue; }
    if (!r.ok) throw new Error(String(r.status));
    return r.json();
  }
}
const lines = [], log = (s = '') => { console.log(s); lines.push(s); };

async function names(type, tags) {
  if (!tags.length) return [];
  try { return Health.catNames(await get(Food.taxUrl(type, tags)), tags).map((x) => x.nl); } catch (e) { return [`(namen ${type} niet opgehaald: ${e.message})`]; }
}
async function check(code, host, label) {
  const r = { code, label, ok: false, ing: false, nut: false };
  try {
    let desc = '';
    if (host === 'world.openfoodfacts.org') {
      const j = await get(`https://world.openfoodfacts.org/api/v2/product/${code}.json?fields=${FIRST}`);
      const p = j.product || {}, info = Food.descInfo(p);
      const cats = await names('categories', Health.catCandidates(p.categories_tags || [], 3));
      const labs = await names('labels', info.labels);
      desc = Food.describe(info, { cats, labels: labs });
    }
    const j = await get(Food.detailUrl(host, code)), o = j.status === 1 ? j.product : null;
    log(`### ${label}: ${o ? [o.brands, o.product_name_nl || o.product_name, o.quantity].filter(Boolean).join(' · ') : '(niet gevonden)'} (${code})`);
    if (!o) return r;
    log(`- Beschrijving: ${desc || '(geen)'}`);
    const ing = Food.ingredients(o), nut = Food.nutrition(o), add = Food.additives(o), palm = Food.palmOil(o);
    log(`- Ingrediënten (${ing ? ing.lang : '-'}): ${ing ? ing.segs.map((x) => (x.b ? `**${x.t}**` : x.t)).join('').slice(0, 220) : '(geen)'}`);
    log(`- Voedingswaarde per ${nut ? nut.per : '-'}${nut && nut.serving ? ` en per portie (${nut.serving})` : ''}: ${nut ? nut.rows.map((x) => `${x.label} ${x.v || '–'}${x.s ? ` / ${x.s}` : ''}`).join('; ') : '(geen)'}`);
    log(`- E-nummers: ${add.length ? add.map((k) => Food.additiveLabel(k, E)).join(', ') : '(geen)'}${add.some((k) => !E[k]) ? '  ← niet in de tabel: ' + add.filter((k) => !E[k]).join(',') : ''}`);
    log(`- Palmolie: ${palm || '(onbekend)'}`);
    Object.assign(r, { ok: true, ing: !!ing, nut: !!nut, add: add.length, missE: add.filter((k) => !E[k]) });
  } catch (e) { log(`### ${label} (${code}): FOUT ${e.message}`); r.err = e.message; }
  log('');
  return r;
}

(async () => {
  log('## Controle "Wat zit erin?" met echte producten'); log('');
  const todo = [['3017620422003', 'world.openfoodfacts.org', 'Vaste barcode'], ['5449000000996', 'world.openfoodfacts.org', 'Vaste barcode']];
  // Zoeken op naam zoals de app (zoekdienst van Open Food Facts), met de controle die de app op de gevonden naam doet
  for (const q of ['calvé pindakaas', 'ah pindakaas', 'pindakaas', 'nutella', 'jumbo halfvolle melk', 'hagelslag puur', 'coca cola zero']) {
    let items = null, src = '';
    for (const u of Search.offUrls(q)) { try { items = Search.parseOff(await get(u.url)); src = u.src; if (items && items.length) break; } catch (e) { log(`Zoeken "${q}" via ${u.src}: ${e.message}`); } await sleep(1500); }
    const c = Search.foodCandidates(items || [], q), lab = (h) => `${h.brand ? h.brand + ' · ' : ''}${h.name} · ${h.qty || '?'} (${h.code})`;
    log(`Zoeken op naam "${q}" (${src || 'geen antwoord'}): ${items ? items.length : 0} resultaten → ${c.pick ? 'de app toont meteen: ' + lab(c.pick) : c.choices.length ? `de app laat kiezen uit ${c.choices.length}: ` + c.choices.map(lab).join(' | ') : 'de app zegt dat er niets precies past'}`);
    if (c.pick) todo.push([c.pick.code, 'world.openfoodfacts.org', `Gekozen bij "${q}"`]);
    await sleep(6500); // zoekdienst: rustig aan
  }
  log('');
  try {
    const j = await get('https://world.openbeautyfacts.org/cgi/search.pl?search_terms=handcreme&search_simple=1&json=1&page_size=3&fields=code');
    (j.products || []).slice(0, 2).forEach((p) => p.code && todo.push([p.code, 'world.openbeautyfacts.org', 'Verzorging']));
  } catch (e) { log(`Open Beauty Facts zoeken: ${e.message}`); }
  const seen = new Set(), res = [];
  for (const [c, h, l] of todo) { if (seen.has(c)) continue; seen.add(c); res.push(await check(c, h, l)); await sleep(3000); }
  const food = res.filter((r) => r.ok && r.label !== 'Verzorging');
  const sum = `Samen: ${res.length} producten, ${res.filter((r) => r.ok).length} gevonden, ${food.filter((r) => r.ing).length}/${food.length} eten met ingrediënten, ${food.filter((r) => r.nut).length}/${food.length} met voedingswaarde, ${res.filter((r) => r.err).length} fouten.`;
  log(sum);
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, lines.join('\n') + '\n');
  // Mislukt als de velden niet meer kloppen: dan zou de app bij (bijna) alles "nog geen gegevens" tonen
  if (!food.length || food.filter((r) => r.ing && r.nut).length < Math.ceil(food.length / 2) || res.some((r) => r.err && r.err !== '404')) process.exitCode = 1;
})();
