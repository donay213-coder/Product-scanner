'use strict';
// Laden na search.js en aisles.js (build-static.py zet ze in die volgorde).
// Recept → lijstje: ingrediëntregels lezen ("400 g spaghetti", "2 tenen knoflook, geperst") en per ingrediënt het
// meest basale product kiezen dat precies dat woord heeft, bij jouw winkel als die het heeft. Niets wordt gegokt:
// staat het woord niet als los woord in een productnaam, dan komt het ingrediënt als tekst op je lijstje.
const M = typeof module !== 'undefined' && module.exports ? require('./match') : globalThis.Match;
const S = typeof module !== 'undefined' && module.exports ? require('./search') : globalThis.Search;
const A = typeof module !== 'undefined' && module.exports ? require('./aisles') : globalThis.Aisles;

const UNITS = { g: ['g', 'gr', 'gram', 'grams'], kg: ['kg', 'kilo'], ml: ['ml'], l: ['l', 'liter', 'ltr'], dl: ['dl'], cl: ['cl'],
  el: ['el', 'eetl', 'eetlepel', 'eetlepels', 'tbsp'], tl: ['tl', 'theel', 'theelepel', 'theelepels', 'tsp'], snufje: ['snufje', 'snufjes', 'snuf'],
  scheutje: ['scheut', 'scheutje', 'scheutjes'], teen: ['teen', 'tenen', 'teentje', 'teentjes'], stuk: ['stuk', 'stuks'],
  blik: ['blik', 'blikken', 'blikje', 'blikjes'], pak: ['pak', 'pakken', 'pakje', 'pakjes'], zak: ['zak', 'zakken', 'zakje', 'zakjes'],
  bos: ['bos', 'bosje', 'bosjes', 'bossen'], takje: ['takje', 'takjes'], plak: ['plak', 'plakken', 'plakje', 'plakjes'],
  kop: ['kop', 'koppen', 'kopje', 'kopjes', 'cup', 'cups'], handje: ['handje', 'handjes', 'handvol'], mespunt: ['mespunt', 'mespuntje'],
  pot: ['pot', 'potten', 'potje', 'potjes'], bakje: ['bakje', 'bakjes'], krop: ['krop', 'kroppen'], stengel: ['stengel', 'stengels'], pond: ['pond'], ons: ['ons'] };
const UNIT_OF = new Map(Object.entries(UNITS).flatMap(([k, a]) => a.map((w) => [w, k])));
const NUMS = { een: 1, 'één': 1, twee: 2, drie: 3, vier: 4, vijf: 5, zes: 6, half: 0.5, halve: 0.5, anderhalf: 1.5, anderhalve: 1.5 };
const FRAC = { '½': 0.5, '¼': 0.25, '¾': 0.75, '⅓': 0.33, '⅔': 0.67 };
const PANTRY = new Set(['zout', 'peper', 'zwarte peper', 'zout en peper', 'peper en zout', 'water', 'kraanwater', 'warm water', 'koud water', 'olie', 'olijfolie', 'zonnebloemolie', 'bakolie', 'suiker', 'bloem', 'bakpoeder', 'azijn', 'ijsblokjes']);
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
  kruimige: 'kruimig', vastkokende: 'vastkokend', grote: 'groot', kleine: 'klein', fijne: 'fijn', jonge: 'jong', belegen: 'belegen', biologische: 'biologisch', bio: 'biologisch' };
const OPTIONAL = new Set(['vers', 'groot', 'klein', 'fijn', 'biologisch', 'middelgroot', 'middelgrote', 'ongezouten', 'gezouten']);
const canon = (w) => ADJ[w] || w;
const ADJ_FORMS = new Set(Object.values(ADJ));
const NOISE = new Set(['per', 'stuk', 'stuks', 'st', 'ca', 'los', 'tros', 'bak', 'zak', 'pak', 'nl', 'ongezouten', 'gezouten', 'middelgroot']);
const words = (s) => M.norm(s).split(' ').filter((w) => w && !STOPW.has(w) && !/^\d/.test(w)).map(canon);
function tokOk(t, w) {
  return t === w || S.stem(t) === S.stem(w) || [w + 'en', w + 's', w + 'n', w + w.slice(-1) + 'en', w + 'jes'].includes(t)
    || (w.length >= 4 && !ADJ_FORMS.has(w) && t.length >= w.length + 3 && t.endsWith(w)); // samenstelling: scharreleieren (niet: borrelb-rood)
}
// Zoekterm voor de supermarktdata: zonder vormen als "rode" en "verse" (de winkel schrijft "Paprika rood"); pick() controleert ze daarna.
function searchQuery(name) {
  const ws = M.norm(name).split(' ').filter((w) => w && !STOPW.has(w) && !/^\d/.test(w));
  const core = ws.filter((w) => !ADJ[w] && !OPTIONAL.has(w));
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
function pick(results, name, shop, need) {
  const all = words(name), ws = all.filter((w) => !OPTIONAL.has(w));
  if (!ws.length) return null;
  const aisle = A ? A.byName(name) : null;
  const sh = String(shop || '').toLowerCase(), nd = needOf(need);
  const c = [];
  for (const r of results || []) {
    const toks = words(r.name);
    if (!ws.every((w) => toks.some((t) => tokOk(t, w)))) continue;
    if (aisle) { const pa = A.byName(r.name); if (pa && pa !== aisle) continue; }
    const at = (r.offers || []).find((o) => String(o.shop).toLowerCase() === sh);
    const price = at ? at.price : r.minPrice;
    if (!(price >= 0.05)) continue; // actie-artikelen van 1 cent (speelgoedminiaturen) zijn geen boodschappen
    const size = M.parseSize(r.size) || M.parseSize(r.name);
    if (aisle === 'groente' && size && size.unit === 'ml') continue; // "banaan" is geen bananendrank
    const fits = nd && size && size.unit === nd.unit ? (size.amount >= nd.amount * 0.95 ? 1 : -1) : 0;
    const up = size ? M.unitPrice(price, size) : null;
    const rest = toks.filter((t) => !all.some((w) => tokOk(t, w)) && !OPTIONAL.has(t) && !NOISE.has(t) && !M.STORE_WORDS.has(t));
    // Extra woorden die zelf een soort product zijn (broodjes, salade, saus, een merk soep of pot): ander product.
    const nouns = A ? rest.filter((t) => t.length >= 3 && A.byName(t)).length : 0;
    c.push({ r, at, price, fits, up: up ? up.v : null, uu: up ? up.label : '', nouns, extra: rest.length });
  }
  if (!c.length) return null;
  const far = (x) => (x.extra > 2 ? 1 : 0); // "Korean BBQ met lente-ui" is geen lente-ui, ook niet bij jouw winkel
  c.sort((a, b) => a.nouns - b.nouns || far(a) - far(b) || (b.at ? 1 : 0) - (a.at ? 1 : 0) || a.extra - b.extra || b.fits - a.fits
    || (a.fits === 1 && b.fits === 1 ? a.price - b.price : 0) // genoeg erin: de kleinste verpakking
    || (a.up != null && b.up != null && a.uu === b.uu ? a.up - b.up : 0) || a.price - b.price);
  const { r, at } = c[0];
  return { name: r.name, size: r.size || '', q: r.q, price: at ? at.price : null, shop: at ? at.shop : r.cheapest, offers: r.offers };
}

const API = { parseLine, parse, pick, searchQuery };
if (typeof module !== 'undefined' && module.exports) module.exports = API; else globalThis.Recipe = API;
