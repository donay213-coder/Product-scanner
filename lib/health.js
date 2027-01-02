'use strict';
// Voorkeuren (vegetarisch, vegan, allergenen) en gezondere alternatieven op basis van Open Food Facts-gegevens.
// Uitgangspunt: gegevens van vrijwilligers zijn vaak onvolledig. Alleen een expliciete melding telt als "ja";
// ontbrekende gegevens zijn "onbekend" en nooit "geen". Dit is geen medisch of allergie-advies.

const ALLERGENS = [
  { key: 'en:gluten', nl: 'Gluten' }, { key: 'en:milk', nl: 'Melk' }, { key: 'en:eggs', nl: 'Eieren' },
  { key: 'en:peanuts', nl: "Pinda's" }, { key: 'en:nuts', nl: 'Noten' }, { key: 'en:soybeans', nl: 'Soja' },
  { key: 'en:fish', nl: 'Vis' }, { key: 'en:crustaceans', nl: 'Schaaldieren' }, { key: 'en:molluscs', nl: 'Weekdieren' },
  { key: 'en:celery', nl: 'Selderij' }, { key: 'en:mustard', nl: 'Mosterd' }, { key: 'en:sesame-seeds', nl: 'Sesamzaad' },
  { key: 'en:lupin', nl: 'Lupine' }, { key: 'en:sulphur-dioxide-and-sulphites', nl: 'Sulfiet' },
];
const mainBrand = (b) => (typeof module !== 'undefined' && module.exports ? require('./koopwizer') : globalThis.KoopWizer).mainBrand(b);
const GRADES = 'abcde';
const GENERIC = new Set(['en:foods', 'en:food-and-beverages', 'en:plant-based-foods-and-beverages', 'en:plant-based-foods', 'en:beverages', 'en:snacks', 'en:groceries']);
const FIELDS = 'code,product_name,product_name_nl,brands,quantity,nutriscore_grade,image_front_small_url,ingredients_analysis_tags,allergens_tags,traces_tags,states_tags,labels_tags,ingredients_tags';

const lc = (a) => (Array.isArray(a) ? a : []).map((t) => String(t).toLowerCase());
const rank = (g) => (/^[a-e]$/.test(g) ? GRADES.indexOf(g) : 9); // onbekende score sorteert achteraan
const allergenName = (key) => (ALLERGENS.find((a) => a.key === key) || { nl: String(key).replace(/^[a-z]{2}:/, '').replace(/-/g, ' ') }).nl;

function dietStatus(p, diet) {
  const t = lc(p && p.diet);
  if (diet === 'vegan') {
    if (t.includes('en:vegan')) return 'ja';
    if (t.includes('en:non-vegan')) return 'nee';
    if (t.includes('en:maybe-vegan')) return 'misschien';
    return 'onbekend';
  }
  if (t.includes('en:vegetarian') || t.includes('en:vegan')) return 'ja';
  if (t.includes('en:non-vegetarian')) return 'nee';
  if (t.includes('en:maybe-vegetarian')) return 'misschien';
  return 'onbekend';
}

// Halal: Open Food Facts rekent dit niet zelf uit. "ja" alleen met een halal-keurmerk (alle certificeerders vallen onder en:halal);
// varkensvlees (alles met "pork", en reuzel) en alcoholische dranken in de ingrediënten maken het "nee".
const ALCOHOL = new Set(['en:alcohol', 'en:wine', 'en:beer', 'en:rum', 'en:liqueur', 'en:spirit', 'en:brandy', 'en:cognac', 'en:whisky', 'en:vodka', 'en:gin']);
function halalInfo(o) {
  const labs = lc(o && o.labels_tags), ings = lc(o && o.ingredients_tags), bad = [];
  for (const t of ings) {
    const w = ALCOHOL.has(t) ? 'alcohol' : t.includes('pork') || t === 'en:lard' ? 'varkensvlees' : '';
    if (w && !bad.includes(w)) bad.push(w);
  }
  return { halalLab: labs.includes('en:halal'), halalBad: bad, gelatin: ings.includes('en:gelatin') || ings.includes('en:e428') };
}
function halalStatus(p) {
  if (p && Array.isArray(p.halalBad) && p.halalBad.length) return 'nee';
  return p && p.halalLab ? 'ja' : 'onbekend';
}

function allergenStatus(p, key) {
  if (lc(p && p.alg).includes(key)) return 'bevat';
  if (lc(p && p.traces).includes(key)) return 'sporen';
  return p && p.ingDone ? 'geen' : 'onbekend';
}

function checkPrefs(p, prefs) {
  const none = { verdict: null, issues: [] };
  if (!prefs) return none;
  const vegan = !!prefs.vegan, veg = !!prefs.vegetarian && !vegan, algs = prefs.allergens || [];
  if (!vegan && !veg && !algs.length && !prefs.halal) return none;
  const issues = [];
  const diet = (want, label) => {
    const s = dietStatus(p, want);
    if (s === 'nee') issues.push({ kind: 'nee', text: `niet ${label}` });
    else if (s !== 'ja') issues.push({ kind: 'onbekend', text: `niet zeker of het ${label} is` });
  };
  if (vegan) diet('vegan', 'vegan');
  if (veg) diet('vegetarian', 'vegetarisch');
  if (prefs.halal) {
    const h = halalStatus(p);
    if (h === 'nee') issues.push({ kind: 'nee', text: `niet halal: bevat ${p.halalBad.join(', ')}` });
    else if (h === 'onbekend') issues.push({ kind: 'onbekend', text: 'geen halal-keurmerk bekend' + (p && p.gelatin ? ', bevat gelatine van onbekende herkomst' : '') });
  }
  const unknown = [];
  for (const key of algs) {
    const s = allergenStatus(p, key), name = allergenName(key).toLowerCase();
    if (s === 'bevat') issues.push({ kind: 'nee', text: `bevat ${name}` });
    else if (s === 'sporen') issues.push({ kind: 'nee', text: `kan sporen van ${name} bevatten` });
    else if (s === 'onbekend') unknown.push(name);
  }
  if (unknown.length) issues.push({ kind: 'onbekend', text: `ingrediënten onvolledig, allergenen onzeker: ${unknown.join(', ')}` });
  const verdict = issues.some((i) => i.kind === 'nee') ? 'nee' : issues.length ? 'onbekend' : 'ja';
  return { verdict, issues };
}

// Meest specifieke categorie eerst (Open Food Facts zet de specifieke achteraan); algemene en niet-Engelse tags overslaan.
function catCandidates(tags, max = 2) {
  const out = [];
  for (const t of lc(tags).reverse()) {
    if (!t.startsWith('en:') || GENERIC.has(t) || out.includes(t)) continue;
    out.push(t);
  }
  return out.slice(0, max);
}

function betterGrades(grade) {
  const i = rank(String(grade || '').toLowerCase());
  return i === 9 ? ['a', 'b'] : GRADES.split('').slice(0, i);
}

function searchUrl(tag, grades, { halal = false } = {}) {
  let u = `https://world.openfoodfacts.org/api/v2/search?categories_tags=${encodeURIComponent(tag)}&countries_tags_en=netherlands&sort_by=popularity_key&page_size=60&fields=${FIELDS}`;
  if (grades && grades.length) u += `&nutrition_grades_tags=${encodeURIComponent(grades.join('|'))}`;
  if (halal) u += `&labels_tags=${encodeURIComponent('en:halal')}`;
  return u;
}

// Nieuwe zoekdienst (Search-a-licious, search.openfoodfacts.org): dezelfde vraag als filter in Lucene-zoektaal.
// De oude /api/v2/search geeft onder drukte een 503 zonder CORS-kop; op de iPhone heet dat "Load failed".
// Let op: de zoekdienst heeft eigen veldnamen (categories, countries, labels, allergens, states …), de oude
// _tags-namen weigert hij met fout 400. Search.parseOff zet de antwoorden terug naar de oude namen.
const SAL_FIELDS = 'code,product_name,brands,quantity,nutriscore_grade,ingredients_analysis,allergens,traces,states,labels,ingredients_tags,countries';
function salUrl(tag, grades, { halal = false } = {}) {
  const q = [`categories:"${tag}"`, 'countries:"en:netherlands"'];
  if (grades && grades.length) q.push(`nutriscore_grade:(${grades.join(' OR ')})`);
  if (halal) q.push('labels:"en:halal"');
  const p = new URLSearchParams({ q: q.join(' AND '), sort_by: '-unique_scans_n', page_size: '60', langs: 'nl,en', fields: SAL_FIELDS });
  return 'https://search.openfoodfacts.org/search?' + p.toString().replace(/\+/g, '%20');
}

// Nederlandse naam van een categorie ("en:hazelnut-spreads" → "Hazelnootpasta's") uit de taxonomie van Open Food Facts.
function catNamesUrl(tags, lc = 'nl') {
  const p = new URLSearchParams({ tagtype: 'categories', tags: (tags || []).join(','), fields: 'name', lc: lc === 'en' ? 'en' : 'nl' });
  return 'https://world.openfoodfacts.org/api/v2/taxonomy?' + p.toString().replace(/%2C/g, ',').replace(/%3A/g, ':');
}
// Naam per soort in de taal van de app (lc); het veld heet om historische redenen 'nl'.
function catNames(json, tags, lc = 'nl') {
  if (!json || typeof json !== 'object') return [];
  const L = lc === 'en' ? 'en' : 'nl';
  return (tags || []).map((tag) => ({ tag, nl: json[tag] && json[tag].name && typeof json[tag].name[L] === 'string' ? json[tag].name[L].trim() : '' })).filter((x) => x.nl);
}

function normProduct(o) {
  if (!o) return null;
  const g = String(o.nutriscore_grade || '').toLowerCase();
  return {
    code: String(o.code || ''), name: o.product_name_nl || o.product_name || '', brand: mainBrand(o.brands),
    qty: o.quantity || '', grade: /^[a-e]$/.test(g) ? g : '', img: o.image_front_small_url || '',
    diet: lc(o.ingredients_analysis_tags), alg: lc(o.allergens_tags), traces: lc(o.traces_tags),
    ingDone: lc(o.states_tags).includes('en:ingredients-completed'), cats: lc(o.categories_tags), ...halalInfo(o),
  };
}

// results: genormaliseerde producten uit de zoekopdracht; current: {code, grade}.
function pickAlternatives(results, current, prefs, { max = 8 } = {}) {
  const allowed = betterGrades(current && current.grade), seen = new Set();
  const items = [];
  let skippedUnknown = 0, skippedNo = 0;
  for (const p of results || []) {
    if (!p || !p.code || !p.name || p.code === (current && current.code) || seen.has(p.code) || !allowed.includes(p.grade)) continue;
    seen.add(p.code);
    const c = checkPrefs(p, prefs);
    if (c.verdict === 'nee') { skippedNo++; continue; }
    if (c.verdict === 'onbekend') { skippedUnknown++; continue; }
    items.push({ ...p, verdict: c.verdict, issues: c.issues });
  }
  items.sort((a, b) => rank(a.grade) - rank(b.grade)); // stabiel: bij gelijke score blijft de populariteitsvolgorde
  return { items: items.slice(0, max), skippedUnknown, skippedNo };
}

function sortAlternatives(items) {
  return (items || []).map((x, i) => [x, i]).sort(([a, i], [b, j]) =>
    rank(a.grade) - rank(b.grade) || (a.price == null) - (b.price == null) || (a.price ?? 0) - (b.price ?? 0) || i - j).map(([x]) => x);
}

// Wat een product volgens Open Food Facts bevat; prefs markeert de eigen allergenen.
function allergenSummary(p, prefs) {
  const mine = new Set((prefs && prefs.allergens) || []);
  const item = (key) => ({ key, name: allergenName(key).toLowerCase(), hit: mine.has(key) });
  const contains = [...new Set(lc(p && p.alg))].map(item);
  const traces = [...new Set(lc(p && p.traces))].filter((k) => !contains.some((c) => c.key === k)).map(item);
  const status = contains.length || traces.length ? 'bekend' : p && p.ingDone ? 'geen' : 'onbekend';
  const veg = dietStatus(p, 'vegetarian'), vegan = dietStatus(p, 'vegan');
  const diet = vegan === 'ja' ? 'vegan' : veg === 'ja' ? (vegan === 'nee' ? 'vegetarisch (niet vegan)' : 'vegetarisch') : veg === 'nee' ? 'niet vegetarisch' : '';
  return { contains, traces, status, diet, halal: !!(p && p.halalLab) };
}

const API = { ALLERGENS, allergenName, allergenSummary, halalInfo, halalStatus, dietStatus, allergenStatus, checkPrefs, catCandidates, betterGrades, searchUrl, salUrl, SAL_FIELDS, catNamesUrl, catNames, normProduct, pickAlternatives, sortAlternatives };
if (typeof module !== 'undefined' && module.exports) module.exports = API; else globalThis.Health = API;
