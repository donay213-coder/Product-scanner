'use strict';
// Webshopcatalogus (dagelijks gemaakt uit de productbestanden van partnerprogramma's).
// cat = {updated, shard, shops:[naam], items:[[naam, prijs in centen, winkel, EAN]]}; links staan apart.
const M = typeof module !== 'undefined' && module.exports ? require('./match') : globalThis.Match;

const prepCache = new WeakMap();
function prep(cat) {
  let P = prepCache.get(cat);
  if (P) return P;
  const chains = cat.shops.map((s, si) => ({ key: 'w' + si, items: [] })), ean = new Map(), idx = [];
  cat.items.forEach(([n, c, si, e], i) => {
    const it = M.prepareItem({ n, l: String(i), p: c / 100, s: '' });
    if (it && chains[si]) { chains[si].items.push(it); idx.push({ i, nn: M.norm(n), key: [...it.tokens].sort().join(' ') }); }
    if (e) { if (!ean.has(e)) ean.set(e, []); ean.get(e).push(i); }
  });
  P = { chains, ean, idx };
  prepCache.set(cat, P);
  return P;
}
const shopOfKey = (cat, key) => cat.shops[+String(key).slice(1)];

// Prijzen voor dit product: eerst op barcode (zeker), daarna hetzelfde product op naam (zelfde strenge koppeling
// als bij de supermarkten). Zonder grootte in naam én zoekvraag (gereedschap, apparaten) telt een zekere naamkoppeling.
function offers(cat, code, q) {
  if (!cat || !cat.items) return [];
  const P = prep(cat), out = new Map();
  const add = (row) => { const o = out.get(row.shop); if (!o || (o.via === 'naam' && row.via === 'barcode') || (o.via === row.via && row.price < o.price)) out.set(row.shop, row); };
  for (const i of (code && P.ean.get(code)) || []) {
    const [n, c, si] = cat.items[i];
    add({ shop: cat.shops[si], price: c / 100, name: n, idx: i, via: 'barcode' });
  }
  if (q && q.tokens && q.tokens.size) {
    for (const c of M.findCandidates(P.chains, q, { perChain: 6 })) {
      const ok = c.cls === 'same' || (c.cls === 'size' && !q.size && c.sizeLabel === 'grootte onbekend' && c.confidence === 'hoog');
      if (ok) add({ shop: shopOfKey(cat, c.chain), price: c.price, name: c.name, idx: +c.link, via: 'naam' });
    }
  }
  return [...out.values()].sort((a, b) => a.price - b.price);
}

function nameFor(cat, code) {
  const l = cat && code && prep(cat).ean.get(code);
  return l && l.length ? cat.items[l[0]][0] : '';
}

// Zoeken op naam ("koelkast"): alle woorden moeten erin staan; per product (zelfde EAN of zelfde naam) de winkels.
function search(cat, query, max = 8) {
  if (!cat || !cat.items) return [];
  const terms = M.tokens(M.stripSize(query)).filter((t) => t.length >= 2);
  if (!terms.length) return [];
  const P = prep(cat), hits = [];
  for (const e of P.idx) {
    let sc = 0;
    for (const t of terms) {
      if (e.nn.startsWith(t) || e.nn.includes(' ' + t)) sc += 3;
      else if (e.nn.includes(t)) sc += 1;
      else { sc = -1; break; }
    }
    if (sc >= 0) hits.push([e, sc]);
    if (hits.length > 5000) break;
  }
  const groups = [], byEan = new Map(), byName = new Map();
  const join = (g, e, sc) => {
    const [n, c, si, ean] = cat.items[e.i], shop = cat.shops[si];
    g.score = Math.max(g.score, sc);
    const o = g.byShop.get(shop);
    if (!o || c < o.c) g.byShop.set(shop, { c, i: e.i });
    if (!g.ean && ean) g.ean = ean;
    byName.set(e.key, g);
  };
  for (const [e, sc] of hits) { // eerst alles met barcode
    const ean = cat.items[e.i][3];
    if (!ean) continue;
    let g = byEan.get(ean);
    if (!g) { g = { name: cat.items[e.i][0], ean, score: sc, byShop: new Map() }; byEan.set(ean, g); groups.push(g); }
    join(g, e, sc);
  }
  for (const [e, sc] of hits) { // dan zonder barcode: bij een product met dezelfde naam
    if (cat.items[e.i][3]) continue;
    let g = byName.get(e.key);
    if (!g) { g = { name: cat.items[e.i][0], ean: '', score: sc, byShop: new Map() }; groups.push(g); }
    join(g, e, sc);
  }
  return groups.map((g) => {
    const offers = [...g.byShop].map(([shop, o]) => ({ shop, price: o.c / 100, idx: o.i })).sort((a, b) => a.price - b.price);
    return { name: g.name, ean: g.ean, score: g.score, offers, shops: offers.length, minPrice: offers[0].price, cheapest: offers[0].shop };
  }).sort((a, b) => b.score - a.score || b.shops - a.shops || a.name.length - b.name.length || a.minPrice - b.minPrice).slice(0, max);
}

const linkSpot = (cat, i) => { const s = cat.shard || 2000; return [Math.floor(i / s), i % s]; };

const API = { offers, nameFor, search, linkSpot };
if (typeof module !== 'undefined' && module.exports) module.exports = API; else globalThis.Catalog = API;
