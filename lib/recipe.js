'use strict';
// Laden na search.js, aisles.js en real.js (build-static.py zet ze in die volgorde).
// Recept → lijstje: ingrediëntregels lezen ("400 g spaghetti", "2 tenen knoflook, geperst") en per ingrediënt het
// meest basale product kiezen dat precies dat woord heeft, bij jouw winkel als die het heeft. Niets wordt gegokt:
// staat het woord niet als los woord in een productnaam, dan komt het ingrediënt als tekst op je lijstje.
const M = typeof module !== 'undefined' && module.exports ? require('./match') : globalThis.Match;
const S = typeof module !== 'undefined' && module.exports ? require('./search') : globalThis.Search;
const A = typeof module !== 'undefined' && module.exports ? require('./aisles') : globalThis.Aisles;

const X = typeof module !== 'undefined' && module.exports ? require('./real') : globalThis.Real;

const UNITS = { g: ['g', 'gr', 'gram', 'grams'], kg: ['kg', 'kilo'], ml: ['ml'], l: ['l', 'liter', 'ltr'], dl: ['dl'], cl: ['cl'],
  el: ['el', 'eetl', 'eetlepel', 'eetlepels', 'tbsp'], tl: ['tl', 'theel', 'theelepel', 'theelepels', 'tsp'], snufje: ['snufje', 'snufjes', 'snuf'],
  scheutje: ['scheut', 'scheutje', 'scheutjes'], teen: ['teen', 'tenen', 'teentje', 'teentjes'], stuk: ['stuk', 'stuks', 'stukje', 'stukjes'], stronk: ['stronk', 'stronken'], snee: ['snee', 'sneden', 'sneetje', 'sneetjes'], fles: ['fles', 'flessen'], blaadje: ['blaadje', 'blaadjes'],
  blik: ['blik', 'blikken', 'blikje', 'blikjes'], pak: ['pak', 'pakken', 'pakje', 'pakjes'], zak: ['zak', 'zakken', 'zakje', 'zakjes'],
  bos: ['bos', 'bosje', 'bosjes', 'bossen'], takje: ['takje', 'takjes'], plak: ['plak', 'plakken', 'plakje', 'plakjes'],
  kop: ['kop', 'koppen', 'kopje', 'kopjes', 'cup', 'cups'], handje: ['handje', 'handjes', 'handvol'], mespunt: ['mespunt', 'mespuntje'],
  pot: ['pot', 'potten', 'potje', 'potjes'], bakje: ['bakje', 'bakjes'], krop: ['krop', 'kroppen'], stengel: ['stengel', 'stengels'], pond: ['pond'], ons: ['ons'] };
const UNIT_OF = new Map(Object.entries(UNITS).flatMap(([k, a]) => a.map((w) => [w, k])));
const NUMS = { een: 1, 'één': 1, twee: 2, drie: 3, vier: 4, vijf: 5, zes: 6, half: 0.5, halve: 0.5, anderhalf: 1.5, anderhalve: 1.5 };
const FRAC = { '½': 0.5, '¼': 0.25, '¾': 0.75, '⅓': 0.33, '⅔': 0.67 };
const PANTRY = new Set(['zout', 'peper', 'zwarte peper', 'zout en peper', 'peper en zout', 'water', 'kraanwater', 'warm water', 'lauw water', 'koud water', 'koffie', 'olie', 'olijfolie', 'zonnebloemolie', 'bakolie', 'suiker', 'bloem', 'bakpoeder', 'azijn', 'ijsblokjes']);
const HEAD = /^(ingredi[eë]nten|benodigdheden|bereiding|werkwijze|recept|boodschappen|nodig)\b/i;

const num = (s) => Number(String(s).replace(',', '.'));

function parseLine(line) {
  let s = String(line || '').trim().replace(/^[-*•·▢☐□✓✔–—]+\s*/, '').trim();
  if (!s || /:\s*$/.test(s) || HEAD.test(s)) return null;
  if (s.split(/\s+/).length > 9 || (s.length > 60 && /[.!?]/.test(s))) return null; // bereidingszin
  s = s.toLowerCase().replace(/(\d)\s*([½¼¾⅓⅔])/g, (m, d, f) => String(Number(d) + FRAC[f])).replace(/[½¼¾⅓⅔]/g, (f) => String(FRAC[f]));
  let qty = null, unit = '';
  const m = /^(\d+(?:[.,]\d+)?)(?:\s*\/\s*(\d+))?(?:\s*(?:-|–|à|a|tot)\s*(\d+(?:[.,]\d+)?))?\s*/.exec(s);
  if (m && m[0]) {
    qty = m[3] ? num(m[3]) : m[2] ? Math.round((num(m[1]) / Number(m[2])) * 100) / 100 : num(m[1]);
    s = s.slice(m[0].length);
  } else {
    let w = /^(\S+)\s+/.exec(s);
    while (w && NUMS[w[1]] != null) { qty = w[1] === 'een' && qty != null ? qty : NUMS[w[1]]; s = s.slice(w[0].length); w = /^(\S+)\s+/.exec(s); }
  }
  const u = /^([a-zé]+)\.?(?:\s+|$)/.exec(s);
  if (u && UNIT_OF.has(u[1]) && s.slice(u[0].length).trim()) { unit = UNIT_OF.get(u[1]); s = s.slice(u[0].length); }
  let name = s.replace(/\([^)]*\)/g, ' ').split(',')[0]
    .replace(/\s+(naar smaak|om te .*|voor het .*|voor de .*|ter garnering.*|optioneel)$/, '')
    .replace(/^(van de|van het|van)\s+/, '').replace(/[.;]+$/, '').replace(/\s+/g, ' ').trim();
  if (!/[a-zà-ÿ]{2}/.test(name)) return null;
  return { line: String(line).trim(), qty, unit, name, pantry: PANTRY.has(name) };
}

function parse(text) {
  const out = [], seen = new Set();
  for (const l of String(text || '').split(/\r?\n/).slice(0, 80)) {
    const x = parseLine(l);
    if (!x || seen.has(x.name)) continue;
    seen.add(x.name); out.push(x);
  }
  return out;
}

const STOPW = new Set(['en', 'van', 'de', 'het', 'met', 'of']);
// Bijvoeglijke vormen gelijk (rode ui = Paprika rood); "verse", "grote" … hoeven niet in de productnaam te staan.
const ADJ = { rode: 'rood', gele: 'geel', groene: 'groen', witte: 'wit', zwarte: 'zwart', verse: 'vers', volle: 'vol', halfvolle: 'halfvol', magere: 'mager',
  kruimige: 'kruimig', vastkokende: 'vastkokend', rijpe: 'rijp', grote: 'groot', kleine: 'klein', fijne: 'fijn', jonge: 'jong', belegen: 'belegen', biologische: 'biologisch', bio: 'biologisch' };
const OPTIONAL = new Set(['vers', 'rijp', 'groot', 'klein', 'fijn', 'biologisch', 'middelgroot', 'middelgrote', 'ongezouten', 'gezouten']);
// Zo heet het in de winkel.
const AT_SHOP = [[/^(plakken |plakjes )?ham$/, 'achterham'], [/^(geraspte )?parmezaan(se)?( kaas)?$/, 'parmigiano reggiano'], [/^bruine basterdsuiker$/, 'donkere basterdsuiker'],
  [/^(\S+)poeder$/, (m, w) => (/^(komijn|koriander)$/.test(w) ? w + ' gemalen' : m)], [/^kippendrumsticks?$/, 'kip drumsticks'], [/^biefreepjes$/, 'beefreepjes'],
  [/^winterpenen$/, 'winterpeen'], [/^preien$/, 'prei'], [/^lente-?uitjes$/, 'bosui'], [/^jus$/, 'jus naturel'], [/^biefstukken$/, 'biefstuk'], [/^(kip|zalm|vis)filets$/, '$1filet'], [/^(courgette|aubergine)s$/, '$1'],
  [/^naanbroden$/, 'naanbrood'], [/^tacoschelpen$/, 'taco schelpen'], [/^(taco|burrito)kruiden$/, '$1 kruidenmix'], [/^salsasaus$/, 'salsa mild'], [/^hotdogworsten$/, 'hotdogs'], [/^diepvriesfriet$/, 'ovenfriet'],
  [/^peultjes$/, 'peulen'], [/^geraspte gruy[eè]re$/, 'gruyere'], [/^tikka masala kruiden$/, 'tikka masala kruidenpasta'],
  [/^paellarijst$/, 'paella rijst'], [/^mosselgroenten$/, 'mosselgroente'], [/^caesardressing$/, 'caesar dressing'], [/^bamikruiden$/, 'bami kruiden'], [/^tomaat$/, 'tomaten'], [/^bastognekoeken$/, 'bastogne koekjes'], [/^kersenvlaaivulling$/, 'vlaaifruit kersen']];
const atShop = (name) => { const n = String(name).toLowerCase(), f = AT_SHOP.find(([re]) => re.test(n)); return f ? n.replace(f[0], f[1]) : name; };
const canon = (w) => ADJ[w] || (w === 'ei' ? 'eieren' : w);
const ADJ_FORMS = new Set(Object.values(ADJ));
const NOISE = new Set(['per', 'stuk', 'stuks', 'st', 'ca', 'los', 'tros', 'bak', 'zak', 'pak', 'nl', 'ongezouten', 'gezouten', 'middelgroot', 's', 'm', 'l', 'xl', 'half', 'om', 'plak', 'plakken', 'extra', 'gele', 'geel']);
const words = (s) => M.norm(s).split(' ').filter((w) => w && !STOPW.has(w) && !/^\d/.test(w)).map(canon);
function tokOk(t, w) {
  return t === w || S.stem(t) === S.stem(w) || S.sameWord(t, w) || [w + 'en', w + 's', w + 'n', w + w.slice(-1) + 'en', w + 'jes'].includes(t) || ONE.get(w) === t || ONE.get(t) === w
    || (w.length >= 4 && !ADJ_FORMS.has(w) && t.length >= w.length + 3 && t.endsWith(w)); // samenstelling: scharreleieren (niet: borrelb-rood)
}
// Zoekterm voor de supermarktdata: zonder vormen als "rode" en "verse" (de winkel schrijft "Paprika rood"); pick() controleert ze daarna.
function searchQuery(name) {
  const ws = M.norm(atShop(name)).split(' ').filter((w) => w && !STOPW.has(w) && !/^\d/.test(w));
  const core = ws.map((w) => (w === 'ei' ? 'eieren' : w)).filter((w) => !ADJ[w] && !OPTIONAL.has(w));
  return (core.length ? core : ws).join(' ');
}

// Wat de app aan KoopWizer vraagt: mét "rode" of "volle" (anders komen er alleen gele uien), zonder "grote" of "verse".
const SIZE = new Set(['vers', 'rijp', 'groot', 'klein', 'fijn', 'middelgroot', 'middelgrote']);
function askText(name) {
  const ws = M.norm(atShop(name)).split(' ').filter((w) => w && !STOPW.has(w) && !/^\d/.test(w)), core = ws.filter((w) => !SIZE.has(canon(w)));
  return (core.length ? core : ws).join(' ');
}

// results: Search.searchLocal(...); shop: de winkel van het lijstje; need: {qty, unit} uit het recept. Geeft het gekozen product of null.
// Het woord moet als los woord in de naam staan én het product moet in dezelfde afdeling vallen: "citroen" is geen
// Radler citroen, "eieren" geen spaghetti met eieren en "melk" geen hagelslag melk. Daarna: bij jouw winkel, zo min mogelijk
// extra woorden (het basisproduct), een verpakking waar genoeg in zit, de laagste prijs per kilo/liter/stuk.
const NEED_UNIT = { g: ['g', 1], kg: ['g', 1000], ml: ['ml', 1], l: ['ml', 1000], dl: ['ml', 100], cl: ['ml', 10] };
function needOf(need) {
  if (!need || !(need.qty > 0)) return null;
  if (!need.unit) return { unit: 'st', amount: need.qty };
  const u = NEED_UNIT[need.unit];
  return u ? { unit: u[0], amount: need.qty * u[1] } : null;
}
// Ligt het in dezelfde afdeling? De winkel weet het het best, maar deelt het soms net anders in (bloem bij ontbijt of bij de
// voorraad): dan beslist de naam. Een surprise-ei (snoep) is nooit een ei (zuivel).
const NEAR = [['conserven', 'ontbijt', 'pasta', 'snoep', 'brood'], ['zuivel', 'kaas', 'vlees', 'diepvries']];
function sameAisle(r, aisle) {
  const own = A.byName(r.name);
  if (!r.aisle) return !own || own === aisle;
  return r.aisle === aisle || (own === aisle && NEAR.some((g) => g.includes(r.aisle) && g.includes(aisle)));
}
// Alle bruikbare kandidaten voor een ingrediënt, best passende eerst (zie pick).
const FILLED = /^(tortellini|tortelloni|ravioli|cappelletti)$/; // gevulde pasta: kaas of vlees hoort erbij
function candidates(results, asked, shop, need) {
  const name = atShop(asked), all = words(name), ws = all.filter((w) => !OPTIONAL.has(w));
  if (!ws.length) return [];
  const aisle = need && need.unit === 'blik' ? 'conserven' : A ? A.byName(name) : null, filled = ws.some((w) => FILLED.test(w));
  const sh = String(shop || '').toLowerCase(), nd = needOf(need);
  const core = name.split(' ').filter((w) => !OPTIONAL.has(canon(w.toLowerCase()))).join(' '); // rijpe bananen: bananen
  const c = [];
  for (const r of results || []) {
    const toks = words(r.name);
    if (!ws.every((w) => toks.some((t) => tokOk(t, w)))) continue;
    const self = M.norm(r.own || r.name) === M.norm(name) && !(aisle === 'groente' && r.aisle === 'dranken'); // heet precies zo: dan telt het, waar de winkel het ook neerzet
    if (aisle && !self && !sameAisle(r, aisle)) continue;
    const at = (r.offers || []).find((o) => String(o.shop).toLowerCase() === sh);
    const price = at ? at.price : r.minPrice;
    if (!(price >= 0.05)) continue; // actie-artikelen van 1 cent (speelgoedminiaturen) zijn geen boodschappen
    const size = M.parseSize(r.size) || M.parseSize(r.name);
    if (aisle === 'groente' && size && size.unit === 'ml') continue; // "banaan" is geen bananendrank
    const fits = nd && size && size.unit === nd.unit ? (size.amount >= nd.amount * 0.95 ? 1 : -1) : 0;
    const up = size ? M.unitPrice(price, size) : null;
    const own = r.own ? words(r.own) : toks, brand = new Set(r.own ? toks.slice(0, Math.max(0, toks.length - own.length)) : []);
    const rest = (aisle === 'conserven' ? words(r.name.replace(/ in (een )?(vleugje )?(eigen )?(water|nat|sap|siroop|\S*olie)(?= |$).*/i, '')) : toks).filter((t) => !all.some((w) => tokOk(t, w)) && !OPTIONAL.has(t) && !NOISE.has(t) && !M.STORE_WORDS.has(t) && !brand.has(t));
    // Extra woorden die zelf een soort product zijn (broodjes, salade, saus, een merk soep of pot): ander product.
    const kind = (t) => { const k = A.byName(t); return !!k && k !== aisle; }; // een elstar is ook een appel
    const nouns = filled ? rest.filter((t) => /maaltijd|salade|soep/.test(t)).length : A ? rest.filter((t) => t.length >= 3 && kind(t)).length : 0;
    c.push({ r, at, price, fits, up: up ? up.v : null, uu: up ? up.label : '', nouns, extra: rest.length, most: [...brand].some((t) => !M.STORE_WORDS.has(t)) ? 1 : 2, real: !X || X.isIt(core, r.name, r) });
  }
  const far = (x) => (x.extra > 2 ? 1 : 0); // "Korean BBQ met lente-ui" is geen lente-ui, ook niet bij jouw winkel
  return c.sort((a, b) => (b.real ? 1 : 0) - (a.real ? 1 : 0) || a.nouns - b.nouns || far(a) - far(b) || (b.at ? 1 : 0) - (a.at ? 1 : 0) || a.extra - b.extra || b.fits - a.fits
    || (a.fits === 1 && b.fits === 1 ? a.price - b.price : 0) // genoeg erin: de kleinste verpakking
    || (a.up != null && b.up != null && a.uu === b.uu ? a.up - b.up : 0) || a.price - b.price);
}
const optionOf = ({ r, at }) => {
  const low = (r.offers || [])[0] || null;
  return { name: r.name, size: r.size || '', q: r.q, price: at ? at.price : null, shop: at ? at.shop : r.cheapest, low, offers: r.offers, ...(r.own ? { own: r.own } : {}) };
};
function pick(results, name, shop, need) {
  const c = candidates(results, name, shop, need);
  return c.length ? optionOf(c[0]) : null;
}
// Om zelf te kiezen (welke melk, welke boter): alleen echte kandidaten (geen ander soort product), per productnaam één
// verpakking (die waar genoeg in zit), eerst wat jouw winkel heeft en dan van goedkoop naar duur. Hooguit 6.
function options(results, name, shop, need, max = 6) {
  const c = candidates(results, name, shop, need).filter((x) => !x.nouns && x.extra <= x.most && x.real);
  // Zelfde soort verpakking: staat in het recept een eenheid (250 ml melk), of hebben de meest basale producten (alleen het
  // woord zelf, plus merk) allemaal dezelfde eenheid, dan vallen producten met een andere eenheid af (melkbiscuits in gram,
  // roomboter "per stuk" = gebak).
  const unitOf = (x) => { const z = M.parseSize(x.r.size) || M.parseSize(x.r.name); return z ? z.unit : null; };
  const nd = needOf(need), basic = [...new Set(c.filter((x) => x.extra === 0).map(unitOf).filter(Boolean))];
  const want = nd && nd.unit !== 'st' ? nd.unit : basic.length === 1 ? basic[0] : null;
  const fitting = c.filter((x) => !want || !unitOf(x) || unitOf(x) === want);
  const seen = new Set(), out = [];
  for (const x of fitting.length ? fitting : c.filter((y) => !y.extra)) { // 200 ml saus staat in de winkel soms in gram
    const k = M.norm(x.r.name);
    if (seen.has(k)) continue; // al de best passende verpakking van dit product
    seen.add(k); out.push(x);
  }
  // Eerst wat jouw winkel heeft, dan het meest basale (minste extra woorden), dan goedkoop.
  out.sort((a, b) => (b.at ? 1 : 0) - (a.at ? 1 : 0) || a.extra - b.extra || a.price - b.price);
  return out.slice(0, max).map(optionOf);
}

// Is dit gewoon wat er gevraagd werd? "Spaghetti" → AH Spaghetti 500 g wel; "brood" → pitabroodjes of "melk" → volle melk niet:
// daar moet je zelf kiezen. Alleen het merk, de maat en woorden die niets veranderen mogen erbij staan.
const SAME = new Set(['scharrel', 'vrije', 'uitloop', 'fris', 'geschild', 'hollands', 'nederlands', 'net', 'stukken', 'fles', 'blikje', 'blik', 'pot', 'rol', 'rollen', 'l', 'xl', 'standaard', 'klasse', 'kilo', 'kg']);
const LOOSE = /^(?:melk|brood|kaas|vlees|vis|groente|fruit|worst|snoep|koek|koekjes|saus|soep|pizza|pasta|vla|ijs|thee|wijn|bier|chips|drop|sap|frisdrank|beleg|noten|salade|taart|toetjes?)$/;
// Bij deze woorden geeft de prijzenbron vooral bijzondere soorten terug (oploskoffie, vochtig papier): dan vragen we ook naar de gewone.
const ALSO = { kip: ['kipfilet', 'kipdijfilet', 'kippenpoten'], koffie: ['filterkoffie', 'koffiebonen', 'koffiepads'], zout: ['keukenzout', 'zeezout'], 'wc papier': ['toiletpapier 4 laags', 'toiletpapier 3 laags', 'toiletpapier 2 laags'], toiletpapier: ['toiletpapier 4 laags', 'toiletpapier 3 laags', 'toiletpapier 2 laags'],
  kaas: ['jonge kaas', 'jong belegen kaas', 'oude kaas', 'geraspte kaas'], brood: ['volkoren brood', 'wit brood', 'bruin brood', 'tijgerbrood'] };
const also = (text) => ALSO[M.norm(text).replace(/^wc-?papier$/, 'wc papier')] || [];
function certain(text, o) {
  const name = (parseLine(text) || { name: '' }).name, all = words(atShop(name)), toks = words(o.own || o.name);
  if (!all.length || LOOSE.test(name)) return false;
  return toks.every((t) => all.some((w) => tokOk(t, w) && (t === w || t.length < w.length + 4 || /^scharrel/.test(t))) || OPTIONAL.has(t) || NOISE.has(t) || SAME.has(t) || M.STORE_WORDS.has(t) || /^\d/.test(t));
}

// ---------- Het receptenboek (public/recepten.json) ----------
// Een recept: n = naam, a = andere namen, m = minuten, s = wat eruit komt ("16 stuks"; anders voor 4 personen),
// v = zonder vlees of vis, i = ingrediëntregels, b = stappen.
const plain = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/['’]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const FILL = new Set(['met', 'en', 'of', 'van', 'de', 'het', 'een', 'voor', 'in', 'uit', 'a', 'la', 'the', 'and', 'with', 'for', 'maken', 'zelf', 'recept', 'recepten', 'recipe', 'recipes', 'gerecht', 'gerechten', 'maaltijd']);
const keys = (s) => plain(s).split(' ').filter((w) => w && !FILL.has(w));
const same = (a, b) => a === b || S.stem(a) === S.stem(b);
// t = woord van het gerecht of ingrediënt, w = getypt woord: begin ("lasag", "kip" in kipfilet) of eind ("soep" in tomatensoep).
const fits = (t, w) => same(t, w) || (w.length >= 3 && t.startsWith(w)) || (w.length >= 4 && (t.endsWith(w) || t.endsWith(S.stem(w))));
const glued = (ws) => ws.map((w) => S.stem(w)).sort().join('');
function isDish(label, ws) {
  const ls = keys(label);
  if (!ls.length || !ws.length) return false;
  if (ls.length === ws.length && ws.every((w) => ls.some((l) => same(l, w)))) return true;
  const q = ws.join(''), l = ls.join(''); // "tomaten soep" = Tomatensoep, "boerenkoolstamppot" = Stamppot boerenkool
  return same(q, l) || (ls.length === 2 && ws.length === 1 && same(q, ls[1] + ls[0])) || (ws.length > 1 && glued(ws) === glued(ls));
}
const NOMEAT = /^(vega|vegetarisch|vegetarische|vegetarian|zonder vlees|zonder vlees vis)$/;
const near = (a, b) => b.length >= 5 && S.lev(a, b, b.length >= 8 ? 2 : 1) <= (b.length >= 8 ? 2 : 1);
// Recepten bij wat je typt: eerst het gerecht zelf, dan gerechten met die woorden in de naam, dan op ingrediënt.
function find(book, query, strict) { // strict: geen tikfouten raden
  const ws = keys(query), all = book || [];
  if (!ws.length) return all.slice();
  if (NOMEAT.test(ws.join(' '))) return all.filter((r) => r.v);
  const rank = (f) => all.map((r) => {
    const labels = [r.n, ...(r.a || [])], name = keys(r.n), ing = r.i.flatMap((x) => keys((parseLine(x) || {}).name));
    const has = (ls) => ws.every((w) => ls.some((t) => f(t, w)));
    const inIng = (t, w) => (w === 'ei' ? t === 'ei' || t === 'eieren' : w.length < 3 ? same(t, w) : f(t, w));
    return { r, s: labels.some((l) => isDish(l, ws)) ? 4 : has(name) ? 3 : labels.some((l) => has(keys(l))) ? 2 : ws.every((w) => name.some((t) => f(t, w)) || ing.some((t) => inIng(t, w))) ? 1 : 0 };
  }).filter((x) => x.s).sort((a, b) => b.s - a.s).map((x) => x.r);
  const hit = rank(fits);
  return hit.length || strict ? hit : rank((t, w) => fits(t, w) || near(t, w)); // tikfout
}
const exact = (book, query) => { const ws = keys(query); return (book || []).filter((r) => [r.n, ...(r.a || [])].some((l) => isDish(l, ws))); };
// Typt iemand zelf "recept" erbij, dan zoekt die een recept: wat er dan overblijft. Anders null.
const recipeWords = (q) => (/(^|\s)(recept|recepten|recipe|recipes)(\s|$)/i.test(q) ? keys(q).join(' ') : null);

// Is deze aanbieding echt dit ingrediënt? "Garnalen knoflook" is geen knoflook, en "bloemkool/mango" is geen mango.
const FLAVOR = /^(knoflook|basilicum|bieslook|peterselie|dille|koriander|gember|citroen(en)?|limoen(en)?|honing|mosterd)$/; // staat vaak als smaak achteraan
const BARE = /^((verse?|bio|biologische?|losse?|gele|rode|witte|grote|grove|fijne|vloeibare|hollandse|nederlandse) )*$/;
function offerIs(name, o) {
  const b = o.b && o.product.toLowerCase().startsWith(o.b.toLowerCase() + ' ') ? o.b : '', own = o.product.slice(b ? b.length + 1 : 0).toLowerCase();
  if (FLAVOR.test(name.toLowerCase()) && !BARE.test(own.slice(0, Math.max(0, own.indexOf(single(name.toLowerCase())))))) return false;
  if (b === 'AH' && / [SML]$/.test(o.product) && !/ei/.test(own)) return false; // "Tonijn M" en "Appel witlof M" zijn bakjes salade
  return !/[a-z]{3,}\/[a-z]{3,}/i.test(o.product) && options([{ name: o.product, brand: b, size: o.size || '', offers: [], minPrice: 1, ...(b ? { own: o.product.slice(b.length + 1) } : {}) }], name, '', null).length > 0;
}

// Ingrediëntregel voor meer of minder mensen. Alleen het getal vooraan en het woord dat erbij hoort veranderen.
const MANY = new Map(Object.entries({ teen: 'tenen', blik: 'blikken', zak: 'zakken', zakje: 'zakjes', pak: 'pakken', pot: 'potten', krop: 'kroppen', bosje: 'bosjes', stengel: 'stengels', plak: 'plakken', snufje: 'snufjes',
  stronk: 'stronken', fles: 'flessen', blaadje: 'blaadjes', sneetje: 'sneetjes', stukje: 'stukjes', ui: 'uien', ei: 'eieren', prei: 'preien', winterpeen: 'winterpenen', paprika: "paprika's", peper: 'pepers', tomaat: 'tomaten',
  augurk: 'augurken', bouillonblokje: 'bouillonblokjes', laurierblaadje: 'laurierblaadjes', citroen: 'citroenen', limoen: 'limoenen', courgette: 'courgettes', aubergine: 'aubergines', komkommer: 'komkommers', rookworst: 'rookworsten',
  sjalot: 'sjalotten', appel: 'appels', banaan: 'bananen', bloemkool: 'bloemkolen', avocado: "avocado's", mango: "mango's", stokbrood: 'stokbroden', pompoen: 'pompoenen', kipfilet: 'kipfilets', biefstuk: 'biefstukken',
  zalmfilet: 'zalmfilets', kippendrumstick: 'kippendrumsticks', naanbrood: 'naanbroden', rotivel: 'rotivellen', tacoschelp: 'tacoschelpen', wrap: 'wraps', hamburger: 'hamburgers', hamburgerbroodje: 'hamburgerbroodjes',
  hotdogbroodje: 'hotdogbroodjes', hotdogworst: 'hotdogworsten', pitabroodje: 'pitabroodjes', pasteibakje: 'pasteibakjes', aardappel: 'aardappelen', amandel: 'amandelen', vanillestokje: 'vanillestokjes', kruidnagel: 'kruidnagels' }));
const ONE = new Map([...MANY].map(([a, b]) => [b, a]));
const shown = (n) => { const h = Math.floor(n), f = { 0.25: '¼', 0.5: '½', 0.75: '¾' }[Math.round((n - h) * 100) / 100]; return f ? (h || '') + f : String(Math.round(n * 100) / 100).replace('.', ','); };
function scale(line, f) {
  const m = /^(\d+(?:,\d+)?)\s+(.*)$/.exec(String(line || ''));
  if (!m || !(f > 0) || f === 1) return String(line || '');
  let q = num(m[1]) * f, rest = m[2], u = /^(g|kg|ml|liter)\s+(.*)$/.exec(rest);
  if (u) {
    let [, unit, what] = u;
    if (unit === 'kg' || unit === 'liter') { q *= 1000; unit = unit === 'kg' ? 'g' : 'ml'; }
    q = q < 20 ? Math.max(1, Math.round(q)) : q < 1000 ? Math.round(q / 5) * 5 : Math.round(q / 50) * 50;
    return q >= 1000 ? `${String(q / 1000).replace('.', ',')} ${unit === 'g' ? 'kg' : 'liter'} ${what}` : `${q} ${unit} ${what}`;
  }
  const egg = /(^|\s)(ei|eieren)(\s|$)/.test(rest);
  q = egg ? Math.max(1, Math.round(q)) : q >= 4 ? Math.round(q) : q >= 0.75 ? Math.round(q * 2) / 2 : q > 0.375 ? 0.5 : 0.25;
  const ws = rest.split(' '), swap = q >= 2 ? MANY : ONE, i = ws.findIndex((w) => MANY.has(w) || ONE.has(w));
  if (i >= 0 && swap.has(ws[i])) ws[i] = swap.get(ws[i]);
  return `${shown(q)} ${ws.join(' ')}`;
}

// Zelfde ingrediënt, één of meer: uien → ui, rode paprika's → rode paprika. Om bij elkaar op te tellen.
const single = (name) => String(name || '').split(' ').map((w) => ONE.get(w) || w).join(' ');
const many = (name) => { const ws = single(name).split(' '), i = ws.findIndex((w) => MANY.has(w)); if (i >= 0) ws[i] = MANY.get(ws[i]); return ws.join(' '); };

const API = { parseLine, parse, pick, options, certain, also, searchQuery, askText, find, exact, recipeWords, scale, single, many, offerIs };
if (typeof module !== 'undefined' && module.exports) module.exports = API; else globalThis.Recipe = API;
