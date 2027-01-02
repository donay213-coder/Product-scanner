'use strict';
// Productnamen en verpakkingsgroottes normaliseren en supermarktproducten aan elkaar koppelen.
// Er bestaat geen gedeelde EAN-database voor supermarkten, dus we matchen op merk + naam + inhoud.

const STOP = new Set(['de', 'het', 'een', 'en', 'met', 'van', 'voor', 'per', 'stuk', 'stuks', 'pak', 'fles', 'blik', 'zak', 'doos', 'pot', 'tray', 'x', 'bio', 'a', 'of', 'in', 'op', 'the', 'and']);
// Langere eenheden eerst, anders pakt de regex 'l' uit 'liters' of 'kg' uit 'kgrams'.
const UNIT = 'kilograms?|kilo|kgrams?|kg|grams?|grm|gr|g|milliliters?|mililiters?|millilitres?|ml|centiliters?|cl|dl|liters?|litres?|ltr|l';
const MULTI = new RegExp(`(\\d+)\\s*[x×]\\s*(\\d+(?:[.,]\\d+)?)\\s*(${UNIT})\\b`, 'gi');
const MULTI2 = new RegExp(`(\\d+)\\s*[x×]\\s*(\\d+)\\s*[x×]\\s*(\\d+(?:[.,]\\d+)?)\\s*(${UNIT})\\b`, 'gi'); // 3x8x250 ml: 3 trays van 8
const SINGLE = new RegExp(`(\\d+(?:[.,]\\d+)?)\\s*(${UNIT})\\b`, 'gi');
const COUNT = /(\d+)\s*-?\s*(?:stuks|stuk|st|zakjes|zakje|rollen|rol|pack)\b/gi;
const COUNTMULTI = /(\d+)\s*[x×]\s*(\d+)\s*-?\s*(?:stuks|stuk|st|zakjes|zakje|rollen|rol|cups|capsules|koffiecups|pads|tabletten)\b/gi; // 12 x 10 koffiecups
const PACKN = /(\d+)\s*-?\s*pack\b/i; // 6-pack
// Dezelfde patronen zonder 'g': één keer gemaakt (per product opnieuw maken kost bij 100.000 producten merkbaar tijd).
const MULTI2_1 = new RegExp(MULTI2.source, 'i'), MULTI_1 = new RegExp(MULTI.source, 'i'), SINGLE_1 = new RegExp(SINGLE.source, 'i');
const COUNTMULTI_1 = new RegExp(COUNTMULTI.source, 'i'), COUNT_1 = new RegExp(COUNT.source, 'i');

const num = (s) => parseFloat(String(s).replace(',', '.'));

function toBase(n, u) {
  u = u.toLowerCase();
  if (/^(kg|kilo|kilograms?|kgrams?)$/.test(u)) return { unit: 'g', amount: n * 1000 };
  if (/^(g|gr|grm|grams?)$/.test(u)) return { unit: 'g', amount: n };
  if (/^(l|ltr|liters?|litres?)$/.test(u)) return { unit: 'ml', amount: n * 1000 };
  if (u === 'dl') return { unit: 'ml', amount: n * 100 };
  if (/^(cl|centiliters?)$/.test(u)) return { unit: 'ml', amount: n * 10 };
  return { unit: 'ml', amount: n }; // ml, milliliter(s), mililiter(s), millilitre(s)
}

function parseSize(s) {
  s = String(s || '').toLowerCase();
  if (!s) return null;
  if (/per\s*stuk/.test(s)) return { unit: 'st', amount: 1 };
  let m = MULTI2_1.exec(s);
  if (m) { const b = toBase(num(m[3]), m[4]); return { unit: b.unit, amount: b.amount * Number(m[1]) * Number(m[2]) }; }
  m = MULTI_1.exec(s);
  if (m) { const b = toBase(num(m[2]), m[3]); return { unit: b.unit, amount: b.amount * Number(m[1]) }; }
  m = SINGLE_1.exec(s);
  if (m) return toBase(num(m[1]), m[2]);
  m = COUNTMULTI_1.exec(s);
  if (m) return { unit: 'st', amount: Number(m[1]) * Number(m[2]) };
  m = COUNT_1.exec(s);
  if (m) return { unit: 'st', amount: Number(m[1]) };
  return null;
}

function norm(s) {
  s = String(s || '').toLowerCase();
  if (/[^\x00-\x7f]/.test(s)) s = s.replace(/ß/g, 'ss').normalize('NFD').replace(/[̀-ͯ]/g, ''); // accenten weg (alleen als er iets anders dan ASCII in staat)
  return s
    .replace(/['’`´]s\b/g, 's') // Lay's = Lays, pinda's = pindas
    .replace(/&/g, ' en ').replace(/[^a-z0-9%,. ]+/g, ' ').replace(/\s+/g, ' ').trim();
}

// Aantal in een multipack ("6 x 330 ml" → 6, "3x8x250 ml" → 24); 0 als het er niet staat.
function multiCount(s) {
  s = String(s || '');
  let m = MULTI2_1.exec(s);
  if (m) return Number(m[1]) * Number(m[2]);
  m = MULTI_1.exec(s) || COUNTMULTI_1.exec(s);
  return m && Number(m[1]) > 1 ? Number(m[1]) : 0;
}
const packN = (s) => { const m = PACKN.exec(String(s || '')); return m && Number(m[1]) > 1 ? Number(m[1]) : 0; };
const packCount = (s) => multiCount(s) || packN(s);
const stripSize = (s) => String(s || '').replace(MULTI2, ' ').replace(MULTI, ' ').replace(COUNTMULTI, ' ').replace(SINGLE, ' ').replace(COUNT, ' ');

// Hetzelfde woord, andere schrijfwijze per winkel: één vorm, zodat "Goudberen" en "Goudbeertjes" of "Pilsener" en "Pils"
// hetzelfde product zijn. Alleen echte synoniemen, nooit een andere smaak of variant (die staan in VARIANT).
const SAME = new Map(Object.entries({ goudberen: 'goudbeertje', pilsener: 'pils', pilsner: 'pils', chocolate: 'chocolade', chocola: 'chocolade',
  caramel: 'karamel', strawberry: 'aardbei', vanilla: 'vanille', caffeine: 'cafeine', halfvol: 'halfvolle', vol: 'volle',
  biologische: 'biologisch', chocoladehagel: 'hagelslag', chocoladehagelslag: 'hagelslag', koffiecapsule: 'koffiecup',
  limonadesiroop: 'siroop', koekje: 'koek', no: 'zero', suikervrij: 'zero', suikervrije: 'zero', free: 'zero', proteine: 'protein', eiwitrijk: 'protein', weissbier: 'weis', weizenbier: 'weizen', sugarfree: 'zero', icetea: 'icetea', '0.0': 'alcoholvrij', '0,0': 'alcoholvrij' }));
const same = (w) => SAME.get(w) || (w.length > 4 && w.endsWith('s') && SAME.get(w.slice(0, -1))) || w;
// Naam met die vaste vormen (voor zoeken op tekst): "haribo goudberen" → "haribo goudbeertje".
// Zonder suiker heet overal anders: "0% suiker", "0.0% suiker", "zonder (toegevoegde) suiker", "zero sugar", "suikervrij", "Free" → zero.
const SUGARFREE = /(^|\s)(?:0(?:[.,]0)?\s*%?\s*(?:suiker|sugar)(?:\s+toegevoegd)?|zonder\s+(?:toegevoegde?\s+)?suikers?|zero\s+sugar|no\s+sugar)(?=\s|$)/g;
const NOCAF = /(^|\s)(?:(?:zero|zonder|geen|no)\s+caff?eine|caff?eine\s*(?:vrij|free))(?=\s|$)/g; // cafeïnevrij is een eigen soort
const ICETEA = /(^|\s)ice\s*-?\s*tea(?=\s|$)/g; // "Ice Tea" is de soort drank, geen "ice"-editie
const AHNAME = /(^|\s)albert heijn(?=[\s,]|$)/g; // op de verpakking en bij de winkel heet het huismerk AH
// Merken die vaak los of juist aan elkaar worden getypt, zoals ze in de winkel heten. Andere woorden: run() in lib/search.js.
const TYPED = { redbull: 'red bull', cocacola: 'coca cola', drpepper: 'dr pepper', 'ben ?(?:en|n|and)? ?jerry ?s?': 'ben en jerrys', 'head ?(?:en|and)? ?shoulders?': 'head en shoulders', tictac: 'tic tac', hertogjan: 'hertog jan', caprisun: 'capri sun',
  douweegberts: 'douwe egberts', 'jackdaniels?': 'jack daniels', aftereight: 'after eight', 'tonys? ?chocolonely': 'tonys chocolonely', cupasoup: 'cup a soup', 'dr\\.? ?oetker': 'dr oetker', monsterenergy: 'monster energy', wceend: 'wc eend',
  lachouffe: 'la chouffe', sanpellegrino: 'san pellegrino', oralb: 'oral b', fuzetea: 'fuze tea', 'kit kat': 'kitkat', '7 up|seven ?up': '7up', 'dubbel ?fris+': 'dubbelfrisss', 'choco mel': 'chocomel', 'baby bel': 'babybel', 'cool best': 'coolbest', mms: 'm en ms' };
const TYPED_RE = Object.entries(TYPED).map(([a, b]) => [new RegExp(`(^|\\s)(?:${a})(?=\\s|$)`, 'g'), '$1' + b]);
const TYPED_ANY = new RegExp(`\\b(?:${Object.keys(TYPED).join('|')})\\b`); // eerst één snelle blik: bijna elke naam heeft dit niet
const typed = (t) => (TYPED_ANY.test(t) ? TYPED_RE.reduce((s, [re, b]) => s.replace(re, b), t) : t);
const unsugar = (t) => typed(t).replace(AHNAME, '$1ah').replace(ICETEA, '$1icetea').replace(NOCAF, '$1cafeinevrij').replace(SUGARFREE, '$1zero');
const canon = (s) => unsugar(norm(s)).split(' ').map(same).join(' ');

function tokens(s) {
  const out = [];
  for (let w of unsugar(norm(s)).split(' ')) {
    w = w.replace(/^[.,%]+|[.,%]+$/g, '');
    if (!w || STOP.has(w)) continue;
    if (w.length < 2 && !/\d/.test(w)) continue;
    if (w.length > 4 && w.endsWith('s')) w = w.slice(0, -1); // chips ~ chip, kruidenthee ~ kruidenthee
    w = SAME.get(w) || w;
    out.push(w);
  }
  return out;
}

function sizeCompare(a, b) {
  if (!a || !b) return 'unknown';
  if (a.unit !== b.unit) return 'diff';
  return Math.abs(a.amount - b.amount) / Math.max(a.amount, b.amount) < 0.03 ? 'same' : 'diff';
}

// Verpakking bij dranken: 6 flesjes van 250 ml en één fles van 1,5 liter zijn samen even groot, maar niet hetzelfde product.
// Hoeveel flesjes of blikjes: een getal, MANY (wel meerdere, aantal niet genoemd), 1 (één fles) of 0 (niet te zien: "1,98 liter").
const MANY = -1;
const BOTTLES = new Set([500, 700, 750, 1000, 1250, 1500, 1750, 2000]); // gewone flessen en pakken: zonder aantal is dat er één
const SETLINK = /(?:^|[-/])(?:set|tray|krimp|multipack|mixpack)(?:[-/]|$)/i; // Plus en SPAR zetten het alleen in de link
const PACKLINK = /(?:^|[-/])(\d+)-?pack(?:[-/]|$)/i;
function packsOf(size, pack, link) {
  if (!size || size.unit !== 'ml') return 0;
  if (pack > 1 && size.amount / pack >= 50) return pack; // "500 x 1 ml" is geen 500 flesjes
  const m = link && PACKLINK.exec(link);
  if (m && m[1] > 1) return Number(m[1]);
  if (link && SETLINK.test(link)) return MANY;
  return BOTTLES.has(Math.round(size.amount)) ? 1 : 0;
}
const samePacks = (a, b) => !a || !b || a === b || (a === MANY && b > 1) || (b === MANY && a > 1);

function buildQuery({ name, brand, qty, q } = {}) {
  const dubbel = brand && name && (' ' + norm(name) + ' ').includes(' ' + norm(brand) + ' '); // niet "Red Bull Red Bull"
  const text = q || [dubbel ? '' : brand, name].filter(Boolean).join(' ');
  const toks = new Set(tokens(stripSize(text)));
  const brandToks = new Set(q ? [] : tokens(brand));
  for (const t of brandToks) toks.add(t);
  // Typt iemand zelf een naam, dan bepaalt die tekst het product; de inhoud van de gescande barcode telt dan niet mee.
  const size = q ? parseSize(text) : parseSize(qty) || parseSize(text), pack = q ? packCount(text) : packCount(qty) || packCount(text);
  return { text, tokens: toks, brand: brandToks, size, pack, packs: packsOf(size, pack), fromText: !!q };
}

function prepareItem(p) {
  const price = Number(p.p);
  if (!p || !p.n || !Number.isFinite(price) || price <= 0) return null;
  let size = parseSize(p.s) || parseSize(p.n), pack = packCount(p.s) || packCount(p.n);
  if (pack > 1 && size) {
    const nz = parseSize(p.n);
    // "krat 24x30cl" met als grootte alleen "30CL": de naam geeft het totaal.
    if (nz && nz.unit === size.unit && nz.amount > size.amount && Math.abs(nz.amount / pack - size.amount) < 0.01 * size.amount) size = nz;
    // "6-pack 330ML": de grootte is per blikje (alleen bij gewone blik- en flesgroottes, niet als er al een totaal staat).
    else if (!multiCount(p.s) && !multiCount(p.n) && size.unit !== 'st' && size.amount <= 750) size = { unit: size.unit, amount: size.amount * pack };
  }
  // "Coca Cola reg12x0.33" met grootte "0.33 L": een tray van 12, de grootte is per blikje. Alleen als het getal na de x gelijk is aan de grootte.
  const m = /(\d+)\s*[x×]\s*(\d+(?:[.,]\d+)?)/i.exec(String(p.n)), withUnit = MULTI_1;
  if (m && size && !withUnit.test(String(p.n)) && !withUnit.test(String(p.s || ''))) {
    const sNum = (String(p.s || '').replace(',', '.').match(/\d+(?:\.\d+)?/) || [])[0];
    if (sNum && Math.abs(num(m[2]) - Number(sNum)) < 1e-9 && Number(m[1]) > 1) { pack = Number(m[1]); size = { unit: size.unit, amount: size.amount * pack }; }
  }
  return { n: String(p.n), l: p.l || '', p: price, s: p.s || '', tokens: new Set(tokens(stripSize(p.n))), size, pack, packs: packsOf(size, pack, String(p.l || '')) };
}

function score(q, it) {
  let ov = 0;
  for (const t of q.tokens) if (it.tokens.has(t)) ov++;
  if (!ov || !it.tokens.size) return 0;
  const rec = ov / q.tokens.size, prec = ov / it.tokens.size;
  let f = 0.6 * rec + 0.4 * prec;
  if (q.brand.size) {
    let hit = false;
    for (const t of q.brand) if (it.tokens.has(t)) { hit = true; break; }
    if (!hit) f *= 0.35; // ander merk of huismerk: niet hetzelfde product
  }
  const sc = sizeCompare(q.size, it.size);
  if (sc === 'same') f = Math.min(1, f + 0.15);
  else if (sc === 'diff') f *= 0.4;
  return f;
}

function unitPrice(price, size) {
  if (!size || !size.amount) return null;
  if (size.unit === 'g') return { v: (price / size.amount) * 1000, label: 'kg' };
  if (size.unit === 'ml') return { v: (price / size.amount) * 1000, label: 'l' };
  return { v: price / size.amount, label: 'stuk' };
}

// Beste match per keten. chains: [{key, items:[prepared]}]
// Zoals findMatches, maar op het ruwe bestand: alleen producten waarin een zoekwoord voorkomt worden voorbereid
// (scheelt veel geheugen bij een tweede, oude versie van de supermarktdata).
function findMatchesRaw(raw, q, opts) {
  const toks = [...q.tokens];
  const chains = (raw || []).filter((c) => c && Array.isArray(c.d)).map((c) => ({
    key: String(c.n), items: c.d.filter((it) => it && it.n && toks.some((t) => norm(it.n).includes(t))).map(prepareItem).filter(Boolean),
  }));
  return findMatches(chains, q, opts);
}

function findMatches(chains, q, { min = 0.6, high = 0.85 } = {}) {
  if (!q.tokens.size) return [];
  const out = [];
  for (const c of chains) {
    let best = null, bs = 0;
    for (const it of c.items) {
      const s = score(q, it);
      if (s > bs || (s === bs && best && s > 0 && it.p < best.p)) { bs = s; best = it; }
    }
    if (best && bs >= min) {
      out.push(toRow(c.key, best, bs, high));
    }
  }
  return out.sort((a, b) => a.price - b.price);
}


// Mandje vergelijken. items: [{name, qty, pm:{winkel: prijs}}]; pm = prijzen per winkel op het moment van toevoegen.
const r2 = (n) => Math.round(n * 100) / 100;
function compareBasket(items) {
  const priced = (items || []).filter((it) => it && it.pm && Object.keys(it.pm).length);
  const shops = new Set();
  priced.forEach((it) => Object.keys(it.pm).forEach((s) => shops.add(s)));
  const rows = [...shops].map((shop) => {
    let total = 0, have = 0;
    const missing = [];
    for (const it of priced) {
      const p = it.pm[shop];
      if (p == null) missing.push(it.name); else { have++; total += p * (it.qty || 1); }
    }
    return { shop, total: r2(total), have, missing, complete: have === priced.length };
  }).sort((a, b) => b.have - a.have || a.total - b.total);
  let mixTotal = 0;
  const picks = [], used = new Set();
  for (const it of priced) {
    const [shop, price] = Object.entries(it.pm).sort((a, b) => a[1] - b[1])[0];
    mixTotal += price * (it.qty || 1); used.add(shop);
    picks.push({ name: it.name, qty: it.qty || 1, shop, price });
  }
  const bestComplete = rows.find((r) => r.complete) || null;
  return {
    priced: priced.length, skipped: (items || []).length - priced.length, rows,
    mix: { total: r2(mixTotal), shops: [...used], picks },
    saving: bestComplete ? r2(Math.max(0, bestComplete.total - mixTotal)) : 0,
  };
}


// ---- Prijzen verversen ----
const HOUR = 3600e3;
// Laagste euro-prijs per winkel.
function minByShop(prices) {
  const pm = {};
  for (const x of prices || []) {
    if (!x || x.cur !== 'EUR' || !(x.price > 0) || x.weak) continue; // weak: nog maar door een of twee mensen gezien
    if (pm[x.shop] == null || x.price < pm[x.shop]) pm[x.shop] = x.price;
  }
  return pm;
}
// Prijzen met die van de gebruiker erbij. Was de prijs van de bron fout (w = die foute prijs), dan komt de eigen prijs ervoor in de plaats;
// geeft de bron ondertussen iets anders, dan is hij bijgewerkt en geldt die weer. src: de prijs van de bron, als andere gebruikers iets anders zagen.
function withOwn(prices, mine) {
  const out = [...(prices || [])], cents = (n) => Math.round(n * 100), src = (x) => cents(x.src || x.price);
  for (const m of mine || []) {
    if (m.w > 0) {
      const at = out.filter((x) => x.shop === m.shop && x.source !== 'Jij');
      if (at.length && !at.some((x) => src(x) === cents(m.w))) continue;
      for (let i = out.length - 1; i >= 0; i--) if (at.includes(out[i]) && src(out[i]) === cents(m.w)) out.splice(i, 1);
    }
    out.push({ ...m, cur: 'EUR', source: 'Jij', mine: true, ...(m.u ? { unit: { v: m.price, label: m.u === 'kg' ? 'kg' : 'stuk' } } : {}) });
  }
  return out;
}
// Is nieuwe data compleet genoeg om opgeslagen prijzen mee te vervangen? Anders blijven de oude staan.
function freshOk(s) {
  return !!(s && s.openprices !== 'niet bereikbaar' && s.supermarkten && s.supermarkten.status === 'ok');
}
const refreshable = (it) => !!(it && (it.ean || it.q) && it.name !== it.ean);
const isStale = (it, now, maxAge) => refreshable(it) && (!it.upd || now - it.upd > maxAge);
// Nieuw item op basis van verse prijzen per winkel; het origineel blijft ongemoeid.
function applyFresh(item, pm, shop, now) {
  const fresh = pm ? pm[shop] : undefined;
  const out = { ...item, pm: { ...pm }, upd: now, gone: false };
  if (fresh != null) {
    out.price = fresh;
    const best = Object.entries(pm).sort((a, b) => a[1] - b[1])[0];
    out.alt = best && best[0] !== shop && best[1] < fresh - 0.005 ? { shop: best[0], price: best[1] } : null;
  } else {
    out.gone = item.price != null;
    out.alt = null;
  }
  return out;
}
function ageText(ts, now) {
  if (!ts) return 'nog niet ververst';
  const m = Math.floor((now - ts) / 60e3);
  if (m < 2) return 'zojuist';
  if (m < 60) return `${m} minuten geleden`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} uur geleden`;
  const d = Math.floor(h / 24);
  return `${d} ${d === 1 ? 'dag' : 'dagen'} geleden`;
}


// ---- Prijsalarm ----
// Goedkoopste winkel op of onder de richtprijs (tgt), anders null.
function alarmHit(it) {
  if (!it || !(it.tgt > 0) || !it.pm) return null;
  const best = Object.entries(it.pm).sort((a, b) => a[1] - b[1])[0];
  return best && best[1] <= it.tgt + 0.005 ? { shop: best[0], price: best[1] } : null;
}
const newAlarm = (prev, hit) => !!hit && (!prev || hit.price < prev.price - 0.005);


// ---- Hetzelfde product, andere grootte of andere variant ----
// Woorden die een andere smaak of variant aanduiden; verschillen ze tussen zoekvraag en product, dan is het niet hetzelfde product.
const VARIANT = new Set([
  'dark', 'protein', 'intense', 'strong', 'cafeinevrij', 'silver', 'ice', 'pink', 'watermelon', 'tropical', 'coconut', // Chocomel Dark of Protein is niet gewone Chocomel; cafeïnevrij is een eigen soort
'zero', 'light', 'lite', 'cherry', 'vanilla', 'vanille', 'lime', 'lemon', 'citroen', 'mango', 'perzik', 'peach',
  'framboos', 'aardbei', 'sinaasappel', 'orange', 'suikervrij', 'sugarfree', 'alcoholvrij', 'cafeinevrij', 'decaf', 'lactosevrij',
  'glutenvrij', 'volle', 'halfvolle', 'magere', 'ongezouten', 'gezouten', 'pittig', 'spicy', 'max', '100', 'cher',
  'stukje', 'houdbare', 'choco', 'chocolade', 'bio', 'barista', 'premium']); // let op: woorden staan hier in de ingekorte vorm (stukjes → stukje)
// Andere schrijfwijzen en afkortingen van hetzelfde variantwoord.
const ALIAS = new Map(Object.entries({ cher: 'cherry', hv: 'halfvolle', halfvol: 'halfvolle', mager: 'magere', houdbaar: 'houdbare', lactosevrije: 'lactosevrij', lactofree: 'lactosevrij', lactose: 'lactosevrij',
  suikervrije: 'suikervrij', glutenvrije: 'glutenvrij', alcoholvrije: 'alcoholvrij', cafeinevrije: 'cafeinevrij', biologisch: 'bio', biologische: 'bio',
  aardbeien: 'aardbei', frambozen: 'framboos', perziken: 'perzik', citroenen: 'citroen', sinaasappelen: 'sinaasappel' }));
// "vanillesmaak", "aardbeiensmaak": de smaak is het woord ervoor (vanille, aardbei). Zo'n woord is altijd een smaak, ook als
// de smaak zelf niet in VARIANT staat ("kersensmaak").
const SMAAK = /^(.{3,}?)smaak$/;
const vt = (t) => { const m = SMAAK.exec(t), r = m ? m[1] : t; return ALIAS.get(r) || r; };
const isVar = (t) => VARIANT.has(vt(t)) || SMAAK.test(t);
// Kenmerken (geen smaak): zero, light, bio, lactosevrij, halfvol … en ook "met stukjes", 100%, max, houdbaar.
const KENMERK = new Set(['zero', 'light', 'lite', 'suikervrij', 'sugarfree', 'alcoholvrij', 'cafeinevrij', 'decaf', 'lactosevrij', 'glutenvrij',
  'volle', 'halfvolle', 'magere', 'ongezouten', 'gezouten', 'bio', 'houdbare', 'barista', 'premium']);
const NIET_SMAAK = new Set([...KENMERK, 'stukje', '100', 'max']);
// Is dit variantwoord (zoals getoond: "Cherry", "Puur", "Zero") een andere smaak? Onbekende woorden ("Puur", "Paprika") tellen als smaak.
const isSmaak = (w) => { const t = [...tokens(String(w || ''))][0]; return !!t && !NIET_SMAAK.has(vt(t)); };
// Woorden die in productnamen niets onderscheiden (Coca-Cola "Regular" = "Original Taste").
// 'vet' staat bij zuivel achter het vetpercentage ("10% vet"); het getal blijft wel meetellen, zodat 0% en 10% verschillen.
const NOISE = new Set(['original', 'originele', 'taste', 'regular', 'reg', 'classic', 'klassiek', 'los', 'vet',
  'sugar', 'gekoeld', 'bier', 'multipack', 'krat', 'draaidop', 'energy', 'drink', 'frisdrank',
  'icetea', 'flavour', 'flavor', 'value', 'pack', 'uitdeelzak', 'uitdeelverpakking', 'voordeelverpakking', 'voordeelpak', 'toegevoegd']); // extra omschrijving die sommige winkels erbij zetten (Amstel Pilsener bier, Coca-Cola Zero sugar); niet 'pils': bij een biermerk is dat de soort (Brand Pils ≠ Brand Dubbelbock) // niet 'premium': Ketjap manis premium is een ander product // '100' = 100% (pinda, fruit); 'naturel' staat vaak alleen in de naam
function toRow(key, it, s, high = 0.85) {
  const up = it.per ? { v: it.p, label: it.per === 'kg' ? 'kg' : 'stuk' } : unitPrice(it.p, it.size);
  return { chain: key, name: it.n, link: it.l, price: it.p, size: it.s, unit: up ? { v: Math.round(up.v * 100) / 100, label: up.label } : null, score: Math.round(s * 100) / 100, confidence: s >= high ? 'hoog' : 'middel',
    ...(it.at ? { at: it.at, ...(it.kw ? { kw: true, ...(it.ok ? { ok: true } : {}), ...(it.fix ? { fix: it.fix } : {}) } : {}), ...(it.pp ? { pp: true } : {}), ...(it.src ? { src: it.src } : {}), ...(it.seen ? { seen: it.seen } : {}), ...(it.hint ? { hint: it.hint } : {}), url: it.url || '', was: it.was || 0, deal: it.deal || '', ...(it.promo ? { promo: true } : {}) } : {}) }; // lib/koopwizer.js en lib/prijsprofeet.js
}
const fmtNum = (n) => String(Math.round(n * 100) / 100).replace('.', ',');
function fmtSize(z) {
  if (z.unit === 'ml') return z.amount >= 1000 ? `${fmtNum(z.amount / 1000)} l` : z.amount % 10 === 0 ? `${fmtNum(z.amount / 10)} cl` : `${fmtNum(z.amount)} ml`;
  if (z.unit === 'g') return z.amount >= 1000 ? `${fmtNum(z.amount / 1000)} kg` : `${fmtNum(z.amount)} g`;
  return `${fmtNum(z.amount)} ${z.amount === 1 ? 'stuk' : 'stuks'}`;
}
function sizeLabel(it) {
  const n = it.pack || (it.packs > 1 ? it.packs : 0);
  if (n && it.size) return `${n} × ${fmtSize({ unit: it.size.unit, amount: it.size.amount / n })}`;
  if (it.packs === MANY && it.size) return `${fmtSize(it.size)} (set)`;
  for (const src of [it.s, it.n]) {
    const m = MULTI_1.exec(String(src || ''));
    if (m) return `${m[1]} × ${fmtSize(toBase(num(m[2]), m[3]))}`;
  }
  return it.size ? fmtSize(it.size) : 'grootte onbekend';
}
// Score zonder grootte, op tokens zonder variantwoorden (zodat "Coca-Cola Zero" wel kandidaat is, maar als variant).
function baseScore(q, it, qt, itT) {
  let ov = 0;
  for (const t of qt) if (itT.has(t)) ov++;
  if (!ov || !itT.size || !qt.size) return 0;
  let f = 0.6 * (ov / qt.size) + 0.4 * (ov / itT.size);
  if (q.brand.size && ![...q.brand].some((t) => it.tokens.has(t))) f *= 0.35;
  return f;
}
const noVariant = (set) => { const o = new Set([...set].filter((t) => !isVar(t) && !NOISE.has(t))); return o.size ? o : set; };
// Hetzelfde product begint met het merk (eventueel na een winkelnaam): "Jack Daniel's ... Coca-Cola" is een ander product.
const STORE_WORDS = new Set(['ah', 'jumbo', 'plus', 'dirk', 'spar', 'lidl', 'aldi', 'coop', 'vomar', 'hoogvliet', 'dekamarkt', 'poiesz', 'picnic']);
const brandFirst = (q, it) => {
  if (!q.brand.size) return true;
  // winkelnamen vooraan overslaan, tenzij de winkel zelf het merk is (huismerk "Jumbo Pindakaas")
  const first = [...it.tokens].find((t) => q.brand.has(t) || !STORE_WORDS.has(t));
  return first == null || q.brand.has(first);
};
// Alle merkwoorden moeten in de naam staan: "Cola" is geen Coca-Cola, ook al lijkt de rest.
const brandAll = (q, it) => [...q.brand].every((t) => it.tokens.has(t) || STORE_WORDS.has(t));
const variantsOf = (set) => [...new Set([...set].filter(isVar).map(vt))];
// De woorden zoals ze in de productnaam staan (voor labels): "Stukjes", niet het ingekorte "stukje".
function nameWords(it, set) {
  const out = [];
  for (const w of norm(it.n).split(/\s+/)) {
    const t = [...tokens(w)][0];
    if (!t || !set.has(vt(t))) continue;
    const d = ALIAS.has(t) ? vt(t) : w;
    if (!out.includes(d)) out.push(d);
  }
  return out;
}
// Zoeken op naam (geen merk van Open Food Facts): is het eerste woord in de supermarktdata meestal het eerste woord van een
// productnaam (Elnett, Conimex, Coca), dan is het een merk en moet het kloppen. Gewone woorden (melk) staan meestal achter een merk.
const brandStats = new WeakMap();
function brandLike(chains) {
  const n = chains.reduce((a, c) => a + c.items.length, 0); // er komen producten bij zolang je zoekt: dan opnieuw tellen
  let st = brandStats.get(chains);
  if (st && st.n === n) return st;
  const first = new Map(), all = new Map(), sold = new Map();
  for (const c of chains) for (const it of c.items) {
    let f = null;
    if (it.bt && it.bt.size) { const k = [...it.bt].sort().join(' '); if (!sold.has(k)) sold.set(k, new Set()); sold.get(k).add(c.key); }
    for (const t of it.tokens) { all.set(t, (all.get(t) || 0) + 1); if (f == null && !it.bt && !STORE_WORDS.has(t)) f = t; }
    if (it.bt) f = [...it.bt].find((t) => !STORE_WORDS.has(t) && !isVar(t)); // het merk is bekend: dan hoeven we niet te raden
    if (f) first.set(f, (first.get(f) || 0) + 1);
  }
  st = { n, first, all, sold };
  brandStats.set(chains, st);
  return st;
}
const mainWord = (toks) => [...toks].find((x) => !STORE_WORDS.has(x) && !NOISE.has(x) && !isVar(x) && !/^\d/.test(x));
// Het product zonder zijn merk ("Melkan Halfvolle melk" → halfvolle melk), voor wie op de soort zoekt. Kenmerken blijven staan (Bio+).
function noBrand(it) {
  if (!it.gen) { const t = new Set([...it.tokens].filter((x) => !it.bt.has(x) || isVar(x))); it.gen = t.size ? { ...it, tokens: t, nv: noVariant(t) } : it; }
  return it.gen;
}
function isBrand(chains, t) {
  if (!t) return false;
  const { first, all } = brandLike(chains), a = all.get(t) || 0;
  return !!a && (first.get(t) || 0) / a >= 0.6;
}
function inferBrand(chains, q) {
  if (!q.fromText || q.brand.size) return null;
  const t = mainWord(q.tokens);
  return isBrand(chains, t) ? t : null;
}
// Zoek je op de soort ("tomaten"), dan is een product met zo'n woord erbij iets anders (tomatensoep, gezeefde tomaten).
const ANDERS = new Set(('soep saus puree ketchup sap salade chips stamppot gezeefde gezeefd gepelde gepeld passata stracciatella maaltijd pizza kattenvoer hondenvoer ' +
  'kattenbrokken hondenbrokken snoep drank ijs koek taart cake vlaai kroket burger spread dip kruiden mix bouillon babyvoeding hapje gegrild gegrilde gerookt gerookte gebraden flinterdun').split(' ').map((w) => [...tokens(w)][0]));
const andersIn = (q, it) => [...it.tokens].some((t) => ANDERS.has(t) && !q.tokens.has(t));
// Zegt de winkel niet hoeveel erin zit, dan is het toch het product zelf als het precies zo heet: je tikte die naam aan in een
// lijst ("ALDI Scharreleieren"), of je hebt het huismerk van die winkel ("AH Halfvolle melk 1 l"). Van een ander merk weten we het niet.
const coreOf = (set) => [...set].filter((t) => !NOISE.has(t) || isVar(t)).sort().join(' ');
const flat = (s) => String(s || '').replace(/\s+/g, ' ').trim();
// Lidl en Aldi zeggen bijna nooit hoeveel erin zit, en hun huismerken heten anders (Sondey, Milsani): een merk dat geen andere winkel heeft.
const ownBrand = (chains, key, it) => (key === 'lidl' || key === 'aldi') && !!it.bt && it.bt.size > 0 && (brandLike(chains).sold.get([...it.bt].sort().join(' ')) || { size: 2 }).size === 1;
const named = (q, it, chains, key) => !it.size && (q.size ? !!it.bt && ([...it.bt].some((t) => STORE_WORDS.has(t)) || ownBrand(chains, key, it)) && coreOf(it.tokens) === coreOf(q.tokens) : flat(q.text) === flat(it.n));
// Meer dan de helft van de betekenisvolle zoekwoorden moet in de naam staan: "Gulden Draak Imperial Stout" is niet "Gulden Draak".
// Pas vanaf drie zoekwoorden: bij "Nutella Hazelnootpasta" mag de winkel het kort houden ("Nutella 825 g").
function recallOk(qt, itT) {
  const qc = [...qt].filter((t) => !STORE_WORDS.has(t) && !/^\d+$/.test(t));
  return qc.length < 3 || qc.filter((t) => itT.has(t)).length / qc.length > 0.5;
}
// Zoek je zelf één fles of blikje, dan is een multipack (6 x 330 ml, 6-pack) niet hetzelfde.
// Andersom niet: veel winkels noemen een multipack alleen bij het totaal ("7up Regular (1,98 liter)").
// Bij dranken moet het aantal flesjes of blikjes kloppen, voor zover beide kanten dat laten zien.
const packOk = (q, it) => !(q.fromText && !(q.pack > 1) && it.pack > 1) && samePacks(q.packs, it.packs);
// cls: 'same' (zelfde grootte en variant, zeker gekoppeld), 'size' (andere of onbekende grootte), 'variant' (andere smaak of onzeker).
// Een zoekvraag zonder grootte heeft geen "zelfde" (behalve een product zonder inhoud dat precies zo heet, nosize): alles wat geen
// variant is, wordt per grootte gegroepeerd.
function findCandidates(chains, q0, { min = 0.6, perChain = 12, high = 0.85 } = {}) {
  if (!q0.tokens.size) return [];
  const ib = inferBrand(chains, q0), q = ib ? { ...q0, brand: new Set([ib]) } : q0;
  const qt = noVariant(q.tokens), qv = variantsOf(q.tokens), out = [];
  // Het product zelf (niet alleen het merk) moet in de naam staan: "Jumbo Mango" is geen Jumbo pindakaas.
  const soort = q.fromText && !q.brand.size && ![...q.tokens].some((t) => STORE_WORDS.has(t));
  const core = [...q.tokens].filter((t) => !q0.brand.has(t) && !STORE_WORDS.has(t) && !NOISE.has(t) && !isVar(t)); // afgeleid merk telt hier niet: "Nutella 825 g" mag
  for (const c of chains) {
    const list = [];
    // Toelaten op score zonder grootte, ordenen mét grootte: anders drukken veel goedkopere andere groottes het juiste product weg.
    for (const it0 of c.items) {
      // Zoek je op de soort ("halfvolle melk 1 l"), dan telt elk merk: het merk van de winkel doet dan niet mee bij het vergelijken.
      const it = soort && it0.bt && it0.bt.size && ![...it0.bt].some((t) => q.tokens.has(t) && !isVar(t)) ? noBrand(it0) : it0;
      const b = baseScore(q, it, qt, it.nv || (it.nv = noVariant(it.tokens))); // nv: per product één keer berekend
      if (b < min) continue;
      if (core.length && !core.some((t) => it.tokens.has(t))) continue;
      if (q.size && it.size && it.size.unit !== q.size.unit && q.size.unit !== 'st' && it.size.unit !== 'st') continue; // liters naast grammen: ander soort product (stuks mag: multipack)
      const sc = sizeCompare(q.size, it.size);
      list.push([sc === 'same' ? Math.min(1, b + 0.15) : sc === 'diff' ? b * 0.4 : b, it, b, named(q, it0, chains, c.key)]);
    }
    list.sort((a, b) => b[0] - a[0] || a[1].p - b[1].p);
    const many = q.size && new Set(list.filter((x) => x[3]).map((x) => x[1].p)).size > 1; // heten er twee zo (1 en 1,5 liter), dan weten we niet welke
    for (const [full, it, b, isName] of list.slice(0, perChain)) {
      const iv = variantsOf(it.tokens), extra = iv.filter((t) => !qv.includes(t)), missing = qv.filter((t) => !iv.includes(t));
      const row = toRow(c.key, it, full, high);
      // Algemene naam zonder merk ("Stroopwafels") tegenover een merkproduct ("G'woon Stroopwafels"): niet hetzelfde.
      const generic = q.fromText && !q.brand.size && !it.bt && (() => { const f = mainWord(it.tokens); return f && !q.tokens.has(f) && isBrand(chains, f); })();
      const nosize = isName && !many;
      const cls = nosize ? 'same' : extra.length || missing.length || (soort && andersIn(q, it)) ? 'variant' : !q.size || sizeCompare(q.size, it.size) !== 'same' || !packOk(q, it) ? 'size' : generic || !recallOk(qt, it.nv) ? 'variant' : row.confidence === 'hoog' && brandFirst(q, it) && brandAll(q, it) ? 'same' : 'variant';
      let words = extra.length ? nameWords(it, new Set(extra)) : [];
      if (cls === 'variant' && !words.length) { // geen bekend variantwoord: het woord dat dit product onderscheidt ("Puur")
        const own = new Set([...noVariant(it.tokens)].filter((t) => !q.tokens.has(t) && !STORE_WORDS.has(t) && !q.brand.has(t) && !/^\d/.test(t)));
        words = nameWords(it, own).slice(0, 2);
      }
      out.push({ ...row, base: Math.round(b * 1000) / 1000, cls, variant: words, sizeLabel: sizeLabel(it), ...(nosize ? { nosize: true } : {}) });
    }
  }
  return out;
}
function findSame(chains, q, opts) {
  return pickSame(findCandidates(chains, q, opts));
}
// per keten het beste 'zelfde product' uit al berekende kandidaten, goedkoopste eerst
function pickSame(cands) {
  const best = new Map();
  for (const c of cands || []) {
    if (c.cls !== 'same') continue;
    const b = best.get(c.chain);
    // gelijke score: de naam die het dichtst bij ligt, daarna de goedkoopste
    if (!b || c.score > b.score || (c.score === b.score && (c.base > b.base || (c.base === b.base && c.price < b.price)))) best.set(c.chain, c);
  }
  return [...best.values()].sort((a, b) => a.price - b.price);
}
function findSameRaw(raw, q, opts) {
  const toks = [...q.tokens];
  const chains = (raw || []).filter((c) => c && Array.isArray(c.d)).map((c) => ({
    key: String(c.n), items: c.d.filter((it) => it && it.n && toks.some((t) => norm(it.n).includes(t))).map(prepareItem).filter(Boolean),
  }));
  return findSame(chains, q, opts);
}
const cap = (w) => (w === '100' ? '100%' : w.charAt(0).toUpperCase() + w.slice(1));
// q (optioneel): groepen met dezelfde eenheid als het gezochte product eerst (per liter bij drinken), dan andere eenheden, dan onbekend.
function groupOthers(cands, q) {
  const g = { size: new Map(), variant: new Map() };
  // Hoe ver de grootte van het product af ligt: 0 = zelfde grootte, 9 = onbekend of andere eenheid.
  const dist = (c) => {
    const z = parseSize(c.size) || parseSize(c.name);
    if (!q || !q.size || !z || z.unit !== q.size.unit) return 9;
    return sizeCompare(q.size, z) === 'same' ? 0 : Math.abs(Math.log(z.amount / q.size.amount));
  };
  // Zelfde product, maar de winkel zegt niet hoeveel erin zit: apart, en alleen als we voor die winkel nog niets goedkopers hebben.
  const had = new Map(pickSame(cands).map((c) => [c.chain, c.price])), loose = new Map();
  const noSize = (c) => q && q.size && c.cls === 'size' && !c.unit && !parseSize(c.size) && c.base >= 0.85;
  for (const c of cands || []) if (noSize(c) && !(had.get(c.chain) <= c.price) && !(loose.get(c.chain) && loose.get(c.chain).price <= c.price)) loose.set(c.chain, c);
  for (const c of cands || []) {
    if ((c.cls !== 'size' && c.cls !== 'variant') || noSize(c)) continue;
    const key = c.cls === 'size' ? '' : c.variant.length ? c.variant.map(cap).join(' ') : 'Andere variant';
    const label = c.cls === 'size' ? c.sizeLabel : `${key} · ${c.sizeLabel}`;
    let grp = g[c.cls].get(label);
    if (!grp) g[c.cls].set(label, (grp = { label, key, dist: 9, byChain: new Map(), smaak: c.cls === 'variant' && (c.variant || []).some(isSmaak) }));
    grp.dist = Math.min(grp.dist, dist(c));
    const o = grp.byChain.get(c.chain);
    if (!o || c.price < o.price) grp.byChain.set(c.chain, c);
  }
  // Varianten (Zero, Cherry …): één regel per variant, in dezelfde grootte als het product of anders de dichtstbijzijnde.
  // De andere groottes van die variant hoeven er niet bij.
  const one = new Map();
  for (const grp of g.variant.values()) {
    const p = Math.min(...[...grp.byChain.values()].map((c) => c.price)), b = one.get(grp.key);
    if (!b || grp.dist < b.dist || (grp.dist === b.dist && p < b.p)) one.set(grp.key, { grp, dist: grp.dist, p });
  }
  g.variant = new Map([...one.values()].map((x) => [x.grp.label, x.grp]));
  const fin = (m) => [...m.values()].map((grp) => {
    const offers = [...grp.byChain.values()].sort((a, b) => a.price - b.price).map((o) => ({ chain: o.chain, price: o.price, unit: o.unit, name: o.name, size: o.size, ...(o.at ? { at: o.at } : {}), ...(o.pp ? { pp: true } : {}) }));
    const b = offers[0];
    const u = offers.find((o) => o.unit);
    return { label: grp.label, smaak: grp.smaak, name: b.name, q: parseSize(b.name) ? b.name : [b.name, b.size].filter(Boolean).join(' '), offers, unitLabel: u ? u.unit.label : null, minUnit: Math.min(...offers.map((o) => (o.unit ? o.unit.v : Infinity))) };
  });
  // Altijd van laag naar hoog op de laagste prijs van elke groep (bij gelijke prijs de laagste prijs per eenheid).
  const sortG = (arr) => arr.sort((a, b) => a.offers[0].price - b.offers[0].price || a.minUnit - b.minUnit);
  const unknown = [...loose.values()].sort((a, b) => a.price - b.price).map((c) => ({ chain: c.chain, name: c.name, price: c.price, ...(c.at ? { at: c.at } : {}), ...(c.pp ? { pp: true } : {}) }));
  return { size: sortG(fin(g.size)), variant: sortG(fin(g.variant)), ...(unknown.length ? { unknown } : {}) };
}

// "Gevonden als …" is alleen nuttig als de gevonden naam echt iets anders zegt: een woord uit de productnaam ontbreekt
// (merk, inhoud, hoofdletters en accenten tellen niet mee). Is alleen de barcode bekend, dan altijd tonen.
function differs(name, matched) {
  if (!norm(matched) || !norm(name)) return false;
  if (/^\d{8,14}$/.test(String(name).trim())) return true;
  const want = tokens(stripSize(name)).filter((t) => !/^\d/.test(t)), have = tokens(matched);
  return want.some((t) => !have.some((u) => u === t || u.includes(t) || (u.length >= 4 && t.includes(u))));
}

const API = { norm, canon, typed, tokens, differs, parseSize, stripSize, buildQuery, prepareItem, score, findMatches, unitPrice, sizeCompare, compareBasket, minByShop, withOwn, freshOk, applyFresh, refreshable, isStale, ageText, alarmHit, newAlarm, findMatchesRaw, findCandidates, findSame, pickSame, findSameRaw, groupOthers, sizeLabel, STORE_WORDS, NOISE, KENMERK, isSmaak, isVariant: (t) => VARIANT.has(vt(t)), variantOf: (t) => (VARIANT.has(vt(t)) ? vt(t) : '') };
if (typeof module !== 'undefined' && module.exports) module.exports = API; else globalThis.Match = API;
