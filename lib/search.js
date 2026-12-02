'use strict';
// Zoeken op naam: lokaal in de supermarktdata (tijdens het typen, niets verlaat de telefoon)
// en in Open Food Facts (pas bij "Zoek", vanwege de limiet van 10 zoekopdrachten per minuut).
const M = typeof module !== 'undefined' && module.exports ? require('./match') : globalThis.Match;
const H = typeof module !== 'undefined' && module.exports ? require('./health') : globalThis.Health;

// Eén keer per geladen dataset: platte lijst met genormaliseerde namen en een groepssleutel per product.
function buildIndex(chains, chainName) {
  const out = [];
  for (const c of chains || []) {
    const shop = chainName ? chainName(c.key) : c.key;
    for (const it of c.items || []) {
      const z = it.size, sizeKey = z ? `${z.unit}:${Math.round(z.amount)}` : M.norm(it.s);
      out.push({ shop, it, nn: M.norm(it.n), gkey: [...it.tokens].sort().join(' ') + '|' + sizeKey });
    }
  }
  return out;
}

function searchLocal(index, query, { max = 8 } = {}) {
  const terms = M.tokens(M.stripSize(query)).filter((t) => t.length >= 2);
  if (!terms.length) return [];
  const qs = M.parseSize(query), whole = M.norm(M.stripSize(query));
  const groups = new Map();
  for (const e of index) {
    let sc = 0;
    for (const t of terms) {
      if (e.nn.startsWith(t) || e.nn.includes(' ' + t)) sc += 3;
      else if (e.nn.includes(t)) sc += 1;
      else { sc = -1; break; }
    }
    if (sc < 0) continue;
    if (e.nn === whole) sc += 2;
    if (qs && e.it.size) sc += M.sizeCompare(qs, e.it.size) === 'same' ? 3 : -1;
    let g = groups.get(e.gkey);
    if (!g) groups.set(e.gkey, (g = { name: e.it.n, size: e.it.s, score: sc, byShop: new Map() }));
    g.score = Math.max(g.score, sc);
    const old = g.byShop.get(e.shop);
    if (old == null || e.it.p < old) g.byShop.set(e.shop, e.it.p);
  }
  return [...groups.values()].map((g) => {
    const offers = [...g.byShop].map(([shop, price]) => ({ shop, price })).sort((a, b) => a.price - b.price);
    return { name: g.name, size: g.size, score: g.score, offers, shops: offers.length, minPrice: offers[0].price, cheapest: offers[0].shop, q: [g.name, g.size].filter(Boolean).join(' ') };
  }).sort((a, b) => b.score - a.score || b.shops - a.shops || a.name.length - b.name.length || a.minPrice - b.minPrice).slice(0, max);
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
function normHit(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const o = { ...raw };
  for (const [n, old] of Object.entries(SAL_NAMES)) if (o[old] == null && o[n] != null) o[old] = Array.isArray(o[n]) ? o[n] : [o[n]];
  const p = H.normProduct({
    ...o, product_name: pick(o.product_name) || '', product_name_nl: pick(o.product_name_nl) || '',
    brands: Array.isArray(o.brands) ? o.brands.join(', ') : o.brands, quantity: pick(o.quantity) || '',
  });
  return p && { ...p, nl: (Array.isArray(o.countries_tags) ? o.countries_tags : []).map((t) => String(t).toLowerCase()).includes('en:netherlands') };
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
  const size = M.parseSize(name) || (item.size ? M.parseSize(item.size) : null);
  const toks = [...M.tokens(M.stripSize(name))].filter((t) => !M.NOISE.has(t) && !/^\d+$/.test(t));
  if (!toks.length) return null;
  const vars = (ts) => ts.map(M.variantOf).filter(Boolean).sort().join(',');
  const iv = vars(toks);
  let best = null, bs = 0;
  for (const h of hits || []) {
    if (!h || !(h.img || h.code)) continue;
    const ht = [...M.tokens(M.stripSize(`${h.brand || ''} ${h.name || ''}`))];
    if (vars(ht) !== iv) continue;
    const hs = new Set(ht), cov = toks.filter((t) => hs.has(t)).length / toks.length;
    if (cov < 0.8) continue;
    if (size) { const hz = M.parseSize(h.qty || ''); if (!hz || M.sizeCompare(size, hz) !== 'same') continue; }
    if (cov > bs || (cov === bs && best && !best.img && h.img)) { bs = cov; best = h; }
  }
  return best;
}
// Alleen een foto-adres dat al in de resultaten staat.
function pickImage(hits, item) {
  const h = pickHit((hits || []).filter((x) => x && x.img), item);
  return h ? h.img : '';
}
const API = { buildIndex, searchLocal, offUrls, parseOff, rankForPrefs, pickHit, pickImage };
if (typeof module !== 'undefined' && module.exports) module.exports = API; else globalThis.Search = API;
