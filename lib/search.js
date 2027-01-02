'use strict';
// Zoeken op naam: lokaal in de supermarktdata (tijdens het typen, niets verlaat de telefoon)
// en in Open Food Facts (pas bij "Zoek", vanwege de limiet van 10 zoekopdrachten per minuut).
const M = typeof module !== 'undefined' && module.exports ? require('./match') : globalThis.Match;
const H = typeof module !== 'undefined' && module.exports ? require('./health') : globalThis.Health;

// Enkelvoud en meervoud op één stam: tomaten/tomaat → tomat, bananen/banaan → banan, peren/peer → per, eieren → ei, druiven/druif → druif.
function stem(w) {
  w = String(w || '');
  if (w.length > 5 && w.endsWith('eren')) w = w.slice(0, -4);
  else if (w.length > 4 && w.endsWith('en')) w = w.slice(0, -2);
  else if (w.length > 4 && w.endsWith('s')) w = w.slice(0, -1);
  return w.replace(/([aeou])\1([^aeiou]+)$/, '$1$2').replace(/v$/, 'f').replace(/z$/, 's');
}
// Synoniemen (genormaliseerd; woordgroepen mogen): de eerste is de sleutel.
const SYN = [['wcpapier', 'wc papier', 'toiletpapier', 'closetpapier'], ['deo', 'deodorant'], ['friet', 'patat', 'frites'], ['mayo', 'mayonaise'],
  ['yoghurt', 'yogurt'], ['zakdoek', 'tissue'], ['keukenrol', 'keukenpapier'], ['douchegel', 'showergel', 'douchecreme'],
  ['energiedrank', 'energy drink', 'energydrink'], ['sinaasappelsap', 'jus d orange'], ['aardappel', 'pieper'], ['wasverzachter', 'wasverzachtmiddel'],
  ['vaatwastablet', 'vaatwasser tablet', 'vaatwastabletten'], ['koffiepad', 'koffie pad', 'senseo pad'], ['scheermes', 'scheermesje'], ['luier', 'pamper'],
  // Plantaardige melk mag in de winkel geen melk heten.
  ['haverdrink', 'havermelk', 'haver drink'], ['amandeldrink', 'amandelmelk', 'amandel drink'], ['sojadrink', 'sojamelk', 'soja drink'], ['rijstdrink', 'rijstmelk', 'rijst drink'], ['ginger beer', 'gemberbier'],
  ['wortel', 'wortels', 'wortelen', 'worteltjes', 'winterpeen', 'waspeen', 'bospeen', 'peen']];
const words = (s) => M.norm(s).split(' ').filter(Boolean);
// Los of aan elkaar is hetzelfde: redbull = Red Bull. Geeft de plekken in ws die samen t vormen, of null. "en" mag wegvallen (benjerrys).
const bare = (w) => w.replace(/[^a-z0-9]/g, '');
function run(t, ws) {
  if (t.length < 4) return null;
  for (let i = 0; i + 1 < ws.length; i++) {
    let s = bare(ws[i]);
    if (!s || !t.startsWith(s)) continue;
    for (let j = i + 1; j < ws.length && s.length < t.length; j++) {
      const w = bare(ws[j]), x = (w === 'en' ? ['en', 'and', ''] : [w]).find((y) => t.startsWith(s + y));
      if (x == null) break;
      s += x;
      if (s === t && x) return Array.from({ length: j - i + 1 }, (_, k) => i + k);
    }
  }
  return null;
}
// Andersom: twee getypte woorden die samen één woord in de naam zijn ("kip filet" in Kipfilet).
function glueTo(q, ws) {
  for (let i = 0; i + 1 < q.length; i++) { const t = q[i] + q[i + 1]; if (t.length >= 4 && ws.some((w) => w === t || stem(w) === stem(t))) return [...q.slice(0, i), t, ...q.slice(i + 2)]; }
  return q;
}
const hasPhrase = (nn, p) => (' ' + nn).includes(' ' + p);
// Alle vormen van een woord als één patroon: peer → pe(e)r + (en|s|e|eren); druif → drui(f|v)…; banaan → ba(a)n…
function formBody(t) {
  const st = stem(t).replace(/[.*+?^${}()|[\]\\]/g, '');
  if (st === 'ei') return st;
  if (st.length < 3) return null;
  return st.replace(/([aeou])([^aeiou]+)$/, '$1{1,2}$2').replace(/f$/, '[fv]').replace(/s$/, '[sz]');
}
function forms(t) { const b = formBody(t); return b ? new RegExp('(^| )' + b + '(en|s|e|eren|ers)?( |$)') : null; }
const wordForm = (t) => { const b = formBody(t); return b ? new RegExp('^' + b + '(en|s|e|eren|ers)?$') : null; };
// Verse groente en fruit: "trostomaten" zijn ook tomaten en "handsinaasappels" ook sinaasappels. Aardappels zijn geen appels.
// Hetzelfde geldt voor "scharreleieren", "tarwebloem", "roomboter" en "speltbrood", maar chocolademelk is geen melk.
const WHOLE = { groente: /./, zuivel: /^(ei|boter)$/, ontbijt: /^(bloem|suiker)$/, brood: /^brood$/, vlees: /^gehakt$/ };
const compound = (t) => { const b = formBody(t); return b ? new RegExp('(^| )[a-z]{3,}' + b + '(en|s|e|eren|ers)?( |$)') : null; };
const notApple = (t, nn) => (stem(t) === 'appel' && /(aard|sinaas|granaat)appel/.test(nn)) || (stem(t) === 'ei' && /bei/.test(nn)); // en aardbei is geen ei
// Twee woorden voor hetzelfde product: wortels en winterpeen.
const synonyms = (p) => SYN.find((g) => g.includes(p)) || [];
const sameWord = (a, b) => SYN.some((g) => g.includes(a) && g.includes(b));
// Het product zelf of alleen een smaak? "Elstar appels" gaat over appels, "Rode kool met appel", "Appel & perzik" en
// "Appel Banaan Peer" niet: dan staat het woord na met/en/stukjes/smaak of naast een ander smaakwoord.
const FLAVOR_BEFORE = new Set(['met', 'en', 'stukjes', 'smaak', 'van', 'op', 'in', 'zonder', 'geen', 'voor']), FLAVOR_AFTER = new Set(['en', 'met', 'smaak']);
const FLAVORS = new Set(('appel appels banaan bananen peer peren perzik perziken aardbei aardbeien framboos frambozen mango kaneel rozijn rozijnen bosvruchten ' +
  'vanille chocolade karamel ui ham kaas paprika kip honing citroen sinaasappel kers kersen ananas abrikoos pompoen spinazie tomaat zout peper ' +
  'knoflook kruiden munt hazelnoot noten pinda kokos limoen bosbes bosbessen cranberry granaatappel').split(' '));
function isHead(nn, wre) {
  const ws = nn.split(' ');
  for (let i = 0; i < ws.length; i++) {
    if (!wre.test(ws[i])) continue;
    const prev = ws[i - 1], next = ws[i + 1];
    if (FLAVOR_BEFORE.has(prev) || FLAVOR_AFTER.has(next) || FLAVORS.has(prev) || FLAVORS.has(next)) continue;
    return true;
  }
  return false;
}
// Zoekvraag naar termen: synoniemgroepen worden één term (§n), de rest gewone woorden.
function queryTerms(query) {
  let qn = M.canon(M.stripSize(query));
  const groups = [];
  SYN.forEach((g, i) => {
    for (const p of [...g].sort((a, b) => b.length - a.length)) {
      if (hasPhrase(qn, p)) { groups.push(i); qn = (' ' + qn + ' ').replace(' ' + p + ' ', ' ').trim(); break; }
    }
  });
  return { groups, terms: M.tokens(qn).filter((t) => t.length >= 2) };
}

// Eén keer per geladen dataset: platte lijst met genormaliseerde namen en een groepssleutel per product.
// Dranken: ook het aantal flesjes of blikjes hoort bij de groep (6 x 250 ml en één fles van 1,5 liter zijn niet hetzelfde).
// Zegt een winkel alleen dat het er meer zijn, of noemt hij alleen "1,98 liter", dan hoort het bij het enige aantal dat de andere
// winkels noemen; zijn er meer aantallen, dan blijft het apart.
function entryOf(shop, it) {
  const z = it.size, sizeKey = z ? `${z.unit}:${Math.round(z.amount)}` : M.norm(it.s);
  // groep: zelfde woorden (zonder omschrijvingen als "original", "bier" of "sugar") en zelfde grootte
  const core = [...it.tokens].filter((t) => !M.NOISE.has(t)), g = core.length ? core : [...it.tokens];
  return { shop, it, nn: M.canon(it.n), gkey: g.sort().join(' ') + '|' + sizeKey };
}
const packCounts = new WeakMap(); // index → groep → welke aantallen er genoemd worden
function countPacks(counts, e) { if (e.it.packs > 1) { let c = counts.get(e.gkey); if (!c) counts.set(e.gkey, (c = new Set())); c.add(e.it.packs); } }
function packKey(counts, e) { const c = counts.get(e.gkey), n = e.it.packs; if (c && n !== 1) e.gkey += '|x' + (n > 1 ? n : c.size === 1 ? [...c][0] : ''); }
function buildIndex(chains, chainName) {
  const out = [], counts = new Map();
  for (const c of chains || []) {
    const shop = chainName ? chainName(c.key) : c.key;
    for (const it of c.items || []) { const e = entryOf(shop, it); countPacks(counts, e); out.push(e); }
  }
  if (counts.size) for (const e of out) packKey(counts, e);
  packCounts.set(out, counts);
  return out;
}
// Later toegevoegde producten (verse prijzen): erbij zetten zonder alles opnieuw te bouwen. list: [{shop, item}]
function addToIndex(index, list) {
  const counts = packCounts.get(index) || new Map(), es = (list || []).map((x) => entryOf(x.shop, x.item));
  for (const e of es) countPacks(counts, e);
  for (const e of es) { packKey(counts, e); index.push(e); }
  vocabs.delete(index);
}

// Tikfouten: een woord dat nergens in de supermarktdata voorkomt (ook niet als begin, stam of synoniem) wordt het dichtstbijzijnde
// woord dat minstens 5 keer voorkomt (1 letter verschil tot 5 letters, anders 2). De app meldt dat en laat toch op het eigen woord zoeken.
const vocabs = new WeakMap();
function vocabOf(index) {
  let v = vocabs.get(index);
  if (v) return v;
  const count = new Map(), stems = new Set();
  for (const e of index) for (const w of e.nn.split(' ')) { if (w.length >= 3 && !/\d/.test(w)) count.set(w, (count.get(w) || 0) + 1); stems.add(stem(w)); }
  v = { count, stems, list: [...count.keys()] };
  vocabs.set(index, v);
  return v;
}
function lev(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) { cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); best = Math.min(best, cur[j]); }
    if (best > max) return max + 1;
    prev = cur;
  }
  return prev[b.length];
}
function correct(index, query) {
  const q = String(query || '');
  if (!index || !index.length) return { text: q, fixes: [] };
  const v = vocabOf(index), ws = words(q), fixes = [];
  const synWords = new Set(SYN.flat().flatMap((p) => p.split(' ')));
  const out = ws.map((w) => {
    if (w.length < 4 || /\d/.test(w) || v.count.has(w) || synWords.has(w) || v.stems.has(stem(w))) return w;
    if (v.list.some((x) => x.startsWith(w))) return w; // nog aan het typen
    const max = w.length <= 7 ? 1 : 2; // iphone mag geen inhome worden
    let best = null, bd = max + 1, bc = 0;
    for (const x of v.list) {
      const c = v.count.get(x);
      if (c < 5 || x[0] !== w[0] || Math.abs(x.length - w.length) > max) continue;
      const d = lev(w, x, max);
      if (d < bd || (d === bd && c > bc)) { best = x; bd = d; bc = c; }
    }
    if (!best || bd > max) return w;
    fixes.push({ from: w, to: best });
    return best;
  });
  return { text: fixes.length ? out.join(' ') : q, fixes };
}

const byBest = (a, b) => b.score - a.score || b.shops - a.shops || a.len - b.len || a.minPrice - b.minPrice;
function searchLocal(index, query, { max = 8 } = {}) {
  const out = searchOne(index, query), ws = words(M.canon(M.stripSize(query)));
  // "kip filet": ook wat in de winkel Kipfilet heet.
  for (let i = 0; i + 1 < ws.length; i++) {
    const t = ws[i] + ws[i + 1];
    if (t.length < 4 || !index.some((e) => hasPhrase(e.nn, t))) continue;
    const had = new Set(out.map((g) => g.q));
    for (const g of searchOne(index, [...ws.slice(0, i), t, ...ws.slice(i + 2)].join(' '))) if (!had.has(g.q)) out.push(g);
  }
  return out.sort(byBest).slice(0, max);
}
// Zoals de winkels het schrijven, voor de andere bronnen: "redbull" → "red bull". Alleen als het los vaker voorkomt dan aan elkaar.
function respace(index, query) {
  return words(query).map((w) => {
    if (w.length < 4) return w;
    let whole = 0, loose = 0, as = '';
    for (const e of index) { if (hasPhrase(e.nn, w)) { whole++; continue; } const ws = (e.ws = e.ws || e.nn.split(' ')), r = run(w, ws); if (r) { loose++; as = as || r.map((i) => bare(ws[i])).join(' '); } }
    return loose > whole ? as : w;
  }).join(' ');
}
function searchOne(index, query) {
  const { groups: syn, terms } = queryTerms(query);
  if (!terms.length && !syn.length) return [];
  const rx = terms.map(forms), wr = terms.map(wordForm), cx = terms.map(compound);
  const qs = M.parseSize(query), whole = M.canon(M.stripSize(query));
  const groups = new Map();
  for (const e of index) {
    let sc = 0;
    for (const g of syn) { if (SYN[g].some((p) => hasPhrase(e.nn, p))) sc += 3; else { sc = -1; break; } }
    if (sc < 0) continue;
    for (let k = 0; k < terms.length; k++) {
      const t = terms[k];
      if (e.nn.startsWith(t) || e.nn.includes(' ' + t) || (rx[k] && rx[k].test(e.nn))) sc += 3 + (wr[k] && isHead(e.nn, wr[k]) ? 2 : 0);
      else if (cx[k] && WHOLE[e.it.aisle] && WHOLE[e.it.aisle].test(stem(t)) && cx[k].test(e.nn) && !notApple(t, e.nn)) sc += 5;
      else if (e.nn.includes(t)) sc += 1;
      else if (run(t, (e.ws = e.ws || e.nn.split(' ')))) sc += 3;
      else { sc = -1; break; }
    }
    if (sc < 0) continue;
    const own = e.it.own || e.nn; // zonder merk: wie "halfvolle melk" zoekt, bedoelt elk merk
    const exact = e.nn === whole || own === whole;
    if (exact) sc += 2;
    if (qs && e.it.size) sc += M.sizeCompare(qs, e.it.size) === 'same' ? 3 : -1;
    let g = groups.get(e.gkey);
    if (!g) groups.set(e.gkey, (g = { name: e.it.n, size: e.it.s, pack: e.it.pack, score: sc, fit: 0, len: own.length, aisle: '', own: e.it.own || '', byShop: new Map() }));
    else if (e.it.pack > 1 && !(g.pack > 1)) { g.name = e.it.n; g.size = e.it.s; g.pack = e.it.pack; } // de naam waar "6 x" in staat: daarmee zoekt de app verder
    g.score = Math.max(g.score, sc); g.fit = Math.max(g.fit, exact ? sc - 2 : sc); g.len = Math.min(g.len, own.length); g.aisle = g.aisle || e.it.aisle || '';
    const old = g.byShop.get(e.shop);
    if (!old || e.it.p < old.p) g.byShop.set(e.shop, e.it);
  }
  return [...groups.values()].map((g) => {
    const offers = [...g.byShop].map(([shop, it]) => ({ shop, price: it.p, ...(it.at ? { at: it.at } : {}), ...(it.pp ? { pp: true } : {}) })).sort((a, b) => a.price - b.price);
    const u = M.unitPrice(offers[0].price, M.parseSize(g.size) || M.parseSize(g.name));
    return { name: g.name, size: g.size, score: g.score, fit: g.fit, len: g.len, ...(g.own ? { own: g.own } : {}), ...(g.aisle ? { aisle: g.aisle } : {}), ...(u ? { unit: u } : {}), offers, shops: offers.length, minPrice: offers[0].price, cheapest: offers[0].shop, q: [g.name, g.size].filter(Boolean).join(' ') };
  });
}

// Iets wat ervan gemaakt is of ernaar smaakt, is een ander product: groentesap met wortel, yoghurtmousse, kattenvoer met zalm.
const MADE = /(sap|smoothie|shot|soep|saus|dip|dips|drink|limonade|koek|koeken|koekjes|taart|taartje|croissants?|chips|chipito|krokantjes?|crackers|toast|popcorn|salade|salades|pizza|mousse|pudding|dessert|reep|repen|schotel|maaltijd|maaltijdmix|maaltijdsalade|verspakket|roerbakgroente|roerbakmix|noedels|wraphapjes|burgers?|cordonbleus?|pizzatopping|vogels|kattenmousse|kattenvoer|hondenvoer|smaakje|handlepels|servetten|conditioner|masker|blok|block|toiletblok|aroma)$/;
const MADE_WORDS = new Set('gevulde gedroogd gedroogde gepofte gemarineerd gemarineerde krokante catisfactions sheba whiskas felix delidrink delistrips mix pakket gourmetschotel cordon bleu hair haar wc vochtig gist capsules splits split croky ketchup whey isolate isolaat geiten schapen plantaardig plantaardige soja haver amandel kokos'.split(' '));
// Hoe goed past dit product bij wat iemand intikte? null: dit is iets anders. Anders het aantal woorden dat er nog bij staat:
// bij "bananen" past "Chiquita bananen" beter dan iets met een lange naam. Bij "melk" wel "Arla Bio halfvolle melk", geen koffiemelk.
// Strenger dan zoeken: bij een aanbieding kiest niemand zelf uit een lijst. aisle(naam) → afdeling.
const plain = new Map(); // naam → zoals we hem vergelijken; dezelfde aanbiedingen komen bij elk product op het lijstje langs
function plainOf(name) {
  let n = plain.get(name);
  if (n === undefined) { if (plain.size > 10000) plain.clear(); plain.set(name, (n = M.canon(M.stripSize(name)))); }
  return n;
}
function kindOf(query, name, aisle, brand) {
  const { groups, terms } = queryTerms(query), nn = plainOf(name), self = aisle(M.stripSize(query)), of = aisle(name);
  if ((!groups.length && !terms.length) || (self && of && self !== of)) return null;
  if (!groups.every((g) => SYN[g].some((p) => hasPhrase(nn, p)))) return null;
  const asked = ' ' + M.canon(query) + ' ', ws = nn.split(' ').filter((w) => w.length > 1 && !/^\d/.test(w)), used = new Set();
  for (const g of groups) for (const p of SYN[g]) if (hasPhrase(nn, p)) p.split(' ').forEach((w) => used.add(w));
  for (const t of terms) {
    const w = wordForm(t), whole = self === 'groente' || t === 'koffie' || Object.entries(WHOLE).some(([a, re]) => a !== 'groente' && re.test(stem(t))), c = whole ? compound(t) : null;
    const hit = ws.filter((x) => (w ? w.test(x) : x === t) || (c && c.test(x) && !notApple(t, x) && x !== 'ijskoffie'));
    if (!hit.length || (w && hit.every((x) => w.test(x)) && !isHead(nn, w))) return null;
    hit.forEach((x) => used.add(x));
  }
  const own = new Set(M.canon(brand || '').split(' ')), extra = ws.filter((w) => !used.has(w) && !own.has(w) && !M.NOISE.has(w));
  if (ws.some((w) => (MADE.test(w) || MADE_WORDS.has(w) || /^(kerst|paas)/.test(w)) && !(self === 'snoep' && w === 'chips') && !asked.includes(' ' + w + ' ') && !used.has(w))) return null;
  return extra.length <= 4 ? extra.length : null;
}

const OFF_FIELDS = 'code,product_name,product_name_nl,brands,quantity,nutriscore_grade,image_front_small_url,ingredients_analysis_tags,allergens_tags,traces_tags,states_tags,countries_tags,labels_tags,ingredients_tags';
function offUrls(q) {
  const e = encodeURIComponent(q);
  return [
    { src: 'search.openfoodfacts.org', url: `https://search.openfoodfacts.org/search?q=${e}&langs=nl,en&page_size=24&fields=${OFF_FIELDS},${H.SAL_FIELDS}` },
    { src: 'de oude zoekfunctie', url: `https://world.openfoodfacts.org/cgi/search.pl?search_terms=${e}&search_simple=1&action=process&json=1&page_size=24&fields=${OFF_FIELDS}` },
  ];
}

// Velden kunnen bij de nieuwe zoekdienst een lijst of per taal zijn; neem de bruikbare waarde.
const pick = (v) => (Array.isArray(v) ? v[0] : v && typeof v === 'object' ? v.nl || v.main || Object.values(v)[0] : v);
// Veldnamen van de nieuwe zoekdienst → de namen van Open Food Facts zelf (alleen als die ontbreken).
const SAL_NAMES = { allergens: 'allergens_tags', traces: 'traces_tags', labels: 'labels_tags', countries: 'countries_tags', states: 'states_tags', ingredients_analysis: 'ingredients_analysis_tags' };
// De nieuwe zoekdienst geeft merken als labels ("xx:g-woon", "xx:albert-heijn"): maak er weer een merknaam van.
const BRAND_NAMES = { 'g-woon': "G'woon", '1-de-beste': '1 de Beste', ah: 'AH', calve: 'Calvé', 'coca-cola': 'Coca-Cola' };
const prettyBrand = (b) => {
  const s = String(b == null ? '' : b).trim();
  if (!/^[a-z]{2}:/.test(s)) return s;
  const slug = s.slice(3);
  return BRAND_NAMES[slug] || slug.split('-').filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join(' ');
};
function normHit(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const o = { ...raw };
  const brands = (Array.isArray(o.brands) ? o.brands : String(o.brands || '').split(',')).map(prettyBrand).filter(Boolean);
  for (const [n, old] of Object.entries(SAL_NAMES)) if (o[old] == null && o[n] != null) o[old] = Array.isArray(o[n]) ? o[n] : [o[n]];
  const p = H.normProduct({
    ...o, product_name: pick(o.product_name) || '', product_name_nl: pick(o.product_name_nl) || '',
    brands: brands.join(', '), quantity: pick(o.quantity) || '',
  });
  return p && { ...p, brands, nl: (Array.isArray(o.countries_tags) ? o.countries_tags : []).map((t) => String(t).toLowerCase()).includes('en:netherlands') };
}
function parseOff(json) {
  const arr = json && (Array.isArray(json.hits) ? json.hits : Array.isArray(json.products) ? json.products : null);
  if (!arr) return null;
  const seen = new Set(), out = [];
  for (const o of arr) {
    const p = normHit(o);
    if (!p || !p.code || !p.name || seen.has(p.code)) continue;
    seen.add(p.code); out.push(p);
  }
  return out.map((p, i) => [p, i]).sort(([a, i], [b, j]) => (b.nl - a.nl) || i - j).map(([p]) => p);
}

const ORDER = { ja: 0, onbekend: 1, nee: 2 };
function rankForPrefs(items, prefs) {
  const out = (items || []).map((x) => { const c = H.checkPrefs(x, prefs); return { ...x, verdict: c.verdict, issues: c.issues }; });
  if (!out.some((x) => x.verdict)) return out;
  return out.map((x, i) => [x, i]).sort(([a, i], [b, j]) => ORDER[a.verdict] - ORDER[b.verdict] || i - j).map(([x]) => x);
}

// Het Open Food Facts-resultaat dat precies hetzelfde product is als een product uit de supermarktdata (die zelf geen foto's heeft):
// merk/naam, variant (zero, light, bio …) en grootte moeten kloppen. Liever niets dan het verkeerde product.
// De nieuwe zoekdienst geeft geen foto terug, wel de barcode: een resultaat met alleen een barcode telt ook (foto ophalen via de productpagina).
function pickHit(hits, item) {
  const name = String((item && item.name) || '');
  if (!name) return null;
  const q = M.parseSize(name) || !item.size ? name : `${name} ${item.size}`;
  return candidates(hits, q, (h) => h.code || h.img).pick;
}
// "Wat zit erin?" bij zoeken op naam: liever laten kiezen dan het verkeerde product tonen.
// - Staat er een merk in de zoekvraag (ook "AH" voor Albert Heijn), dan alleen producten van dat merk. Is er dan precies één soort
//   zonder extra woorden ("Calvé Pindakaas" bij "calve pindakaas", niet "… met stukjes"), dan is dat het product.
// - Zonder merk ("pindakaas") nooit zelf kiezen: een lijstje, één per soort, Nederlandse producten eerst.
const ALIAS = [[['albert', 'heijn'], 'ah']];
// Verpakking zegt niets over welk product het is ("Halfvolle melk PET 1L" = "Halfvolle melk 1 l"). Pot, fles, pak e.d. laat tokens() al weg.
const PACK = new Set(M.tokens('pet petfles flesje pakje blikje zakje bus beker tube emmer kuipje literpak glas pouch'));
function foodCandidates(hits, query) { return candidates(hits, query, (h) => h.code); }
// Gedeelde regel voor "Wat zit erin?" en foto's: ok(h) zegt welke resultaten bruikbaar zijn (barcode, of foto).
function candidates(hits, query, ok) {
  const none = { pick: null, choices: [] }, name = String(query || '');
  if (!Array.isArray(hits) || !name) return none;
  const size = M.parseSize(name);
  const meaningful = (ts) => [...ts].filter((t) => !M.NOISE.has(t) && !/^\d+$/.test(t) && !PACK.has(t));
  // Merkwoorden als losse woorden, niet als stam: "Bio+" blijft "bio", "Calvé" wordt "calve"
  const words = (x) => M.norm(x).split(/\s+/).filter((w) => w && !M.NOISE.has(w) && !/^\d+$/.test(w));
  const qs = new Set(meaningful(M.tokens(M.stripSize(name)))), qAll = new Set([...qs, ...words(M.stripSize(name))]);
  if (!qs.size) return none;
  const varsOf = (ts) => [...new Set([...ts].map(M.variantOf).filter(Boolean))].sort().join(',');
  const iv = varsOf(qAll);
  // Elk merk apart ("Ferrero, Nutella" zijn er twee). Een merk is genoemd als de zoekvraag het hele merk bevat ("ah" dekt
  // "Albert Heijn"), of een merkwoord dat niet ook in de productnaam staat ("Jumbo pindakaas" als merk maakt "pindakaas" geen merk).
  // Zelf kiezen alleen bij een volledig genoemd merk: "ah pindakaas" is niet "AH Terra".
  const entries = (h) => (h.brands && h.brands.length ? h.brands : [h.brand || '']).map((b) => {
    const e = new Set(words(b));
    for (const [ws, a] of ALIAS) if (ws.every((w) => e.has(w))) e.add(a);
    return e;
  }).filter((e) => e.size);
  const covers = (t) => qAll.has(t) || ALIAS.some(([ws, a]) => (ws.includes(t) && qAll.has(a)) || (a === t && ws.every((w) => qAll.has(w))));
  const info = (h) => {
    const es = entries(h), bt = new Set([...es.flatMap((e) => [...e]), ...M.tokens((h.brands || [h.brand || '']).join(' '))]);
    const nt = meaningful(M.tokens(M.stripSize(h.name || ''))), ns = new Set([...nt, ...words(M.stripSize(h.name || ''))]), all = new Set([...bt, ...nt]);
    const named = (e) => [...e].some((t) => qAll.has(t)), full = es.some((e) => named(e) && [...e].every(covers));
    const mention = full || es.some((e) => [...e].some((t) => qAll.has(t) && !ns.has(t)));
    // "Zero Sugar" is gewoon "Zero"; woorden die deel zijn van een zoekwoord ("pinda" in "pindakaas") zeggen niets extra.
    const extra = nt.filter((t) => !qs.has(t) && !bt.has(t) && ![...qs].some((q) => q.includes(t)) && !(qs.has('zero') && /^(sugar|suiker)$/.test(t)));
    const sameVar = varsOf(all) === iv;
    return { h, all, mention, full, extra, sameVar, key: [...new Set([...bt, ...nt])].filter((t) => !(qs.has('zero') && /^(sugar|suiker)$/.test(t))).sort().join(' ') };
  };
  // Varianten ("met stukjes", "zero") mogen in het keuzelijstje staan, maar worden nooit zelf gekozen.
  const fit = (hits.filter((h) => h && h.name && ok(h)).map(info)).filter((x) => {
    if ([...qs].filter((t) => x.all.has(t)).length / qs.size < 0.8) return false;
    if (size) { const hz = M.parseSize(x.h.qty || ''); if (!hz || M.sizeCompare(size, hz) !== 'same') return false; }
    return true;
  });
  const branded = fit.filter((x) => x.mention);
  let pool = branded.length ? branded : fit;
  if (pool.some((x) => x.h.nl)) pool = pool.filter((x) => x.h.nl);
  const seen = new Set(), choices = pool.filter((x) => !seen.has(x.key) && seen.add(x.key));
  const exact = branded.length ? choices.filter((x) => x.full && !x.extra.length && x.sameVar) : [];
  // Meerdere "precies passende" zijn hetzelfde product (alleen een fabrikant erbij, of dubbel ingevoerd): neem de eerste.
  return { pick: exact.length ? exact[0].h : null, choices: exact.length ? [] : choices.slice(0, 8).map((x) => x.h) };
}
// Alleen een foto-adres dat al in de resultaten staat.
function pickImage(hits, item) {
  const h = pickHit((hits || []).filter((x) => x && x.img), item);
  return h ? h.img : '';
}
// Zoekresultaten vanzelf per soort (classify: naam → soort, bv. Aisles.byName). Eerst de soort met de meeste producten
// waar het woord echt het product is (beste score: appels, niet appeldrank), dan de grootste; onbekend onderaan.
// Per groep de best passende en populairste, getoond met de goedkoopste bovenaan.
function groupKinds(results, classify, { groups = 4, per = 3, q = '' } = {}) {
  const by = new Map(), list = results || [], top = Math.max(...list.map((r) => r.score));
  for (const r of list) {
    const key = r.aisle || (classify && classify([r.name, r.size].filter(Boolean).join(' '))) || 'overig'; // met inhoud: 750 ml is drinken
    if (!by.has(key)) by.set(key, { key, head: 0, all: [] });
    const g = by.get(key); g.all.push(r); if (r.score === top) g.head++;
  }
  const self = q && classify ? classify(q) : ''; // waar het gezochte zelf ligt: bij "paprika" de groente vóór de chips
  const first = (g) => (g.key === self && g.all.some((r) => r.score >= top - 2) ? 0 : 1), unknown = (g) => (g.key === 'overig' ? 1 : 0); // een onbekende soort nooit boven een bekende
  return [...by.values()].sort((a, b) => unknown(a) - unknown(b) || first(a) - first(b) || b.head - a.head || b.all.length - a.all.length).slice(0, groups).map((g) => ({
    key: g.key, total: g.all.length,
    items: pickTop(g.all, per).sort((a, b) => b.score - a.score || a.minPrice - b.minPrice),
  }));
}
// Welke komen in beeld: wat de meeste winkels verkopen, en altijd ook de goedkoopste van wat het beste past: per kilo of liter,
// of gewoon de laagste prijs als de winkels meestal niet zeggen hoeveel erin zit (losse groente).
// Zo valt het huismerk van één winkel niet weg achter de grote merken.
function pickTop(list, n) {
  const s = [...(list || [])].sort((a, b) => b.score - a.score || b.shops - a.shops || a.minPrice - b.minPrice), out = s.slice(0, n);
  if (s.length <= n || n < 2) return out;
  const fit = (r) => r.fit || r.score, best = s.filter((r) => fit(r) === fit(s[0])), sized = best.filter((r) => r.unit), lab = sized.length ? sized[0].unit.label : '';
  const cheap = sized.length * 2 > best.length ? sized.filter((r) => r.unit.label === lab).sort((a, b) => a.unit.v - b.unit.v)[0] : best.sort((a, b) => a.minPrice - b.minPrice)[0];
  if (cheap && !out.includes(cheap)) out[n - 1] = cheap;
  return out;
}
// Wat Lidl en Aldi verkopen ligt nergens anders, dus "bij veel winkels" haalt het nooit: van elk het best passende erbij, als het nog niet in beeld staat.
function withOwn(shown, list) {
  const out = [...(shown || [])], at = (r, k) => (r.offers || []).some((o) => String(o.shop).toLowerCase() === k), fit = (r) => r.fit || r.score;
  for (const k of ['lidl', 'aldi']) {
    if (out.some((r) => at(r, k))) continue;
    const r = (list || []).filter((x) => at(x, k)).sort((a, b) => fit(b) - fit(a) || b.score - a.score || a.minPrice - b.minPrice)[0];
    if (r) out.push(r);
  }
  return out;
}
const API = { run, withOwn, glueTo, respace, lev, synonyms, buildIndex, addToIndex, searchLocal, groupKinds, pickTop, correct, stem, sameWord, kindOf, offUrls, parseOff, rankForPrefs, pickHit, pickImage, foodCandidates };
if (typeof module !== 'undefined' && module.exports) module.exports = API; else globalThis.Search = API;
