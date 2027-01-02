'use strict';
// Besparen: beste koop per liter, goedkoper huismerk, slimste verdeling over twee winkels, lijstje delen via een link.
const M = typeof module !== 'undefined' && module.exports ? require('./match') : globalThis.Match;
const r2 = (x) => Math.round(x * 100) / 100;
const cheapestUnit = (rows) => (rows || []).filter((r) => r && r.unit && r.unit.v > 0).sort((a, b) => a.unit.v - b.unit.v)[0] || null;

// Andere grootte of verpakking die per liter/kilo flink goedkoper is dan het goedkoopste zelfde product.
// Meer dan 85% goedkoper is vrijwel altijd een fout in de data (verkeerde grootte), dus dat laten we weg.
function bestDeal(same, others, { min = 0.1, max = 0.85 } = {}) {
  const ref = cheapestUnit(same);
  if (!ref || !others || !others.size) return null;
  let best = null;
  for (const g of others.size) {
    for (const o of g.offers || []) {
      if (!o.unit || o.unit.label !== ref.unit.label || !(o.unit.v > 0)) continue;
      const pct = 1 - o.unit.v / ref.unit.v;
      if (pct < min || pct > max) continue;
      if (!best || o.unit.v < best.unit.v) best = { label: g.label, q: g.q, chain: o.chain, price: o.price, unit: o.unit, pct: Math.round(pct * 100), ...(o.at ? { at: o.at } : {}) };
    }
  }
  return best;
}

// ---- Huismerken ----
// prefixes: per keten de woorden waarmee eigen producten beginnen ("ah", "1 de beste", "g woon").
// generic: ketens waar eigen producten geen merknaam hebben (Lidl: "Hagelslag melk"). Daar telt een product als
// eigen merk als al zijn woorden ook in huismerkproducten van andere ketens voorkomen ("Calvé" of "Amstel" nooit).
const idxCache = new WeakMap();
function houseIndex(chains, prefixes, generic) {
  const hit = idxCache.get(chains);
  const size = chains.reduce((a, c) => a + c.items.length, 0); // er komen producten bij zolang je zoekt
  if (hit && hit.prefixes === prefixes && hit.size === size) return hit;
  const words = new Set(), out = [];
  for (const c of chains) {
    const P = (prefixes[c.key] || []).map((p) => [p, new Set(M.tokens(p))]).sort((a, b) => b[0].length - a[0].length);
    const items = [];
    if (P.length) for (const it of c.items) {
      const n = M.norm(it.n), h = P.find(([p]) => n === p || n.startsWith(p + ' '));
      if (!h) continue;
      const tk = new Set([...it.tokens].filter((t) => !h[1].has(t) || M.isVariant(t))); // "Biologisch PLUS": biologisch blijft
      if (!tk.size) continue;
      tk.forEach((t) => words.add(t));
      items.push({ ...it, tokens: tk, nv: undefined, gen: undefined }); // merknaam eraf, zodat "AH Cola" gewoon "cola" is
    }
    out.push({ key: c.key, items });
  }
  for (const c of chains) {
    if (!(generic || []).includes(c.key)) continue;
    const o = out.find((x) => x.key === c.key), had = new Set(o.items.map((x) => x.n));
    for (const it of c.items) {
      const ts = [...it.tokens].filter((t) => !/^\d/.test(t));
      if (!had.has(it.n) && ts.length && ts.every((t) => words.has(t))) o.items.push(it);
    }
  }
  const res = { prefixes, size, chains: out, words };
  idxCache.set(chains, res);
  return res;
}

function findHouse(chains, q, same, prefixes, generic) {
  if (!q || !q.brand || !q.brand.size || [...q.brand].some((t) => M.STORE_WORDS.has(t))) return [];
  const ref = cheapestUnit(same);
  if (!ref) return [];
  const idx = houseIndex(chains, prefixes, generic);
  // Het gescande product is zelf een huismerk ("1 de Beste", "G'woon", "Melkan"): dan is er niets goedkopers van te zeggen.
  // Een huismerk van één woord ("Care", "Plus") telt alleen vooraan in het merk: "Dove Men+Care" is geen huismerk.
  const b0 = [...q.brand][0];
  if (Object.values(prefixes).flat().some((p) => { const t = [...M.tokens(p)]; return t.length && t.every((x) => q.brand.has(x)) && (t.length > 1 || t[0] === b0); })) return [];
  // Het soort product: de naam zonder merk ("Pindakaas"). Staat het soort in de merknaam (Coca-Cola), neem dan
  // de merkwoorden die ook in huismerken voorkomen ("cola").
  let core = [...q.tokens].filter((t) => !q.brand.has(t) && !M.NOISE.has(t) && !M.STORE_WORDS.has(t) && !/^\d/.test(t));
  if (!core.some((t) => !M.isVariant(t))) core = core.concat([...q.brand].filter((t) => idx.words.has(t)));
  if (!core.some((t) => !M.isVariant(t))) return [];
  const q2 = { ...q, brand: new Set(), tokens: new Set(core) };
  const cands = M.findCandidates(idx.chains, q2, { perChain: 12 })
    .filter((c) => c.cls !== 'variant' && c.base >= 0.85 && c.unit && c.unit.label === ref.unit.label);
  const want = q.size ? q.size.amount / 1000 : null; // in liter of kilo, net als de prijs per eenheid
  const amount = (c) => c.price / c.unit.v;
  const dist = (c) => (want && c.unit.label !== 'stuk' ? Math.abs(Math.log(amount(c) / want)) : 0);
  const byChain = new Map();
  for (const c of cands) {
    const b = byChain.get(c.chain);
    const better = !b || (c.cls === 'same') !== (b.cls === 'same') ? !b || c.cls === 'same'
      : dist(c) < dist(b) - 1e-9 || (Math.abs(dist(c) - dist(b)) < 1e-9 && c.unit.v < b.unit.v);
    if (better) byChain.set(c.chain, c);
  }
  return [...byChain.values()]
    .map((c) => ({ chain: c.chain, name: c.name, price: c.price, size: c.size, unit: c.unit, sizeLabel: c.sizeLabel, same: c.cls === 'same', ...(c.at ? { at: c.at } : {}),
      q: M.parseSize(c.name) ? c.name : [c.name, c.size].filter(Boolean).join(' '), pct: Math.round((1 - c.unit.v / ref.unit.v) * 100) }))
    .filter((r) => r.pct >= 5)
    .sort((a, b) => a.unit.v - b.unit.v);
}

// Goedkoper van dezelfde soort, op categorie ("Hazelnootpasta's") in plaats van op naam: zo vind je ook bij
// Nutella een goedkopere hazelnootpasta. Ander merk dan het gescande product, dezelfde kenmerken (zero, light, bio …) en smaak,
// dezelfde eenheid (kilo of liter), per winkel de goedkoopste per kilo/liter. Meer dan 85% goedkoper is een datafout.
const KENMERK = M.KENMERK; // moeten gelijk zijn; smaken (choco, cherry …) liever gelijk
function cheaperInCategory(chains, catName, q, same, { max = 5, min = 0.05, maxPct = 0.85 } = {}) {
  const ref = cheapestUnit(same);
  const cat = M.tokens(String(catName || ''));
  if (!ref || !cat.length || !q) return [];
  const brand = [...(q.brand || [])].filter((t) => !cat.includes(t)); // "Coca-Cola" bij cola's: alleen "coca" is het merk
  const split = (toks) => { const v = [...toks].map(M.variantOf).filter(Boolean); return [v.filter((k) => KENMERK.has(k)).sort().join(' '), v.filter((k) => !KENMERK.has(k)).sort().join(' ')]; };
  const [kq, fq] = split(q.tokens || []);
  const best = new Map();
  for (const c of chains || []) {
    for (const it of c.items || []) {
      if (!it || !it.tokens || !cat.every((t) => it.tokens.has(t))) continue;
      if (brand.some((t) => it.tokens.has(t))) continue; // het merk zelf is geen alternatief
      const [k, f] = split(it.tokens);
      if (k !== kq || f !== fq) continue; // zelfde kenmerken (zero, light, bio …) en zelfde smaak: een andere smaak is geen alternatief
      const unit = M.unitPrice(it.p, it.size);
      if (!unit || unit.label !== ref.unit.label || !(unit.v > 0)) continue;
      const pct = 1 - unit.v / ref.unit.v;
      if (pct < min || pct > maxPct) continue;
      const b = best.get(c.key);
      if (!b || unit.v < b.unit.v) best.set(c.key, { chain: c.key, name: it.n, price: it.p, size: it.size, unit, sizeLabel: M.sizeLabel(it), same: false, ...(it.at ? { at: it.at } : {}),
        q: M.parseSize(it.n) ? it.n : [it.n, it.s].filter(Boolean).join(' '), pct: Math.round(pct * 100), kind: 'categorie' });
    }
  }
  return [...best.values()].sort((a, b) => a.unit.v - b.unit.v).slice(0, max);
}

// ---- Verdeling over twee winkels ----
// items: [{name, qty, pm:{winkel: prijs}}]. Geeft null als één winkel al (bijna) net zo goed is.
function bestPair(items, { minSaving = 0.5 } = {}) {
  const priced = (items || []).filter((it) => it && it.pm && Object.keys(it.pm).length);
  if (priced.length < 2) return null;
  const shops = [...new Set(priced.flatMap((it) => Object.keys(it.pm)))];
  const run = (set) => {
    let total = 0, have = 0;
    const picks = [];
    for (const it of priced) {
      let best = null;
      for (const s of set) { const p = it.pm[s]; if (p != null && (!best || p < best[1])) best = [s, p]; }
      if (!best) continue;
      have++; total += best[1] * (it.qty || 1);
      picks.push({ name: it.name, qty: it.qty || 1, shop: best[0], price: best[1], ...(it.key ? { key: it.key } : {}) });
    }
    return { set, total: r2(total), have, picks };
  };
  const better = (a, b) => !b || a.have > b.have || (a.have === b.have && a.total < b.total);
  let single = null, pair = null;
  for (const s of shops) { const r = run([s]); if (better(r, single)) single = r; }
  for (let i = 0; i < shops.length; i++) for (let j = i + 1; j < shops.length; j++) {
    const r = run([shops[i], shops[j]]);
    if (new Set(r.picks.map((p) => p.shop)).size < 2) continue; // de tweede winkel moet ook echt iets opleveren
    if (better(r, pair)) pair = r;
  }
  if (!pair || !(pair.have > single.have || single.total - pair.total >= minSaving)) return null;
  const spend = (s) => pair.picks.filter((p) => p.shop === s).reduce((t, p) => t + p.price * p.qty, 0);
  return {
    shops: [...pair.set].sort((a, b) => spend(b) - spend(a)), total: pair.total, have: pair.have, picks: pair.picks,
    single: { shop: single.set[0], total: single.total, have: single.have },
    saving: pair.have === single.have ? r2(single.total - pair.total) : null, complete: pair.have === priced.length,
  };
}

// ---- Lijstje delen via een link ----
// Alles zit in de link zelf (na het #-teken, dat gaat niet naar een server). Bij openen wordt alles opgeschoond:
// een link kan van iedereen komen.
function encodeList(shop, items) {
  const i = (items || []).map((x) => {
    const a = [String(x.name || ''), x.qty || 1, x.ean || '', x.price != null ? x.price : null];
    if (x.mq) { const mq = {}; for (const k of ['name', 'brand', 'qty', 'q']) if (x.mq[k]) mq[k] = String(x.mq[k]); a.push(mq); }
    if (x.amt) { if (!a[4]) a.push(0); a.push(String(x.amt)); } // hoeveel je nodig hebt (weekmenu)
    return a;
  });
  return encodeURIComponent(JSON.stringify({ v: 1, s: String(shop || ''), i }));
}
function decodeList(s) {
  let o;
  try { o = JSON.parse(decodeURIComponent(String(s || ''))); } catch (e) { return null; }
  if (!o || typeof o !== 'object' || !Array.isArray(o.i)) return null;
  const str = (v, n) => (typeof v === 'string' ? v.trim().slice(0, n) : '');
  const shop = str(o.s, 40);
  // winkel mag leeg zijn: één lijstje waar nog geen winkel voor gekozen is
  const items = [];
  for (const a of o.i) {
    if (!Array.isArray(a)) continue;
    const name = str(a[0], 120);
    if (!name) continue;
    const pr = Number(a[3]);
    const it = { name, qty: Math.min(99, Math.max(1, Math.round(Number(a[1]) || 1))), ean: String(a[2] == null ? '' : a[2]).replace(/\D/g, '').slice(0, 14),
      price: a[3] != null && isFinite(pr) && pr > 0 && pr < 1000 ? r2(pr) : null };
    if (a[4] && typeof a[4] === 'object') {
      const mq = {};
      for (const k of ['name', 'brand', 'qty', 'q']) { const v = str(a[4][k], 200); if (v) mq[k] = v; }
      if (Object.keys(mq).length) it.mq = mq;
    }
    const amt = str(a[5], 40); if (amt) it.amt = amt;
    items.push(it);
    if (items.length >= 200) break;
  }
  return items.length ? { shop, items } : null;
}

// Eén winkel of meer? Per aantal winkels (1 tot max) de goedkoopste combinatie, alleen uit Mijn winkels als je die gekozen hebt.
// Advies: een extra winkel pas als die per extra winkel minstens `threshold` euro scheelt (of als je anders producten mist).
// Alle opties komen terug, zodat de app ook laat zien wat je zou besparen als je toch meer winkels doet.
function shopPlan(items, { mine = [], threshold = 3, max = 3, cost = null } = {}) {
  const priced = (items || []).filter((it) => it && it.pm && Object.keys(it.pm).length);
  if (!priced.length) return null;
  const all = [...new Set(priced.flatMap((it) => Object.keys(it.pm)))];
  const my = new Set((mine || []).map((x) => String(x).toLowerCase()));
  const mineShops = all.filter((s) => my.has(s.toLowerCase()));
  const shops = mineShops.length ? mineShops : all;
  const run = (set) => {
    let total = 0, have = 0;
    const picks = [];
    for (const it of priced) {
      let best = null;
      for (const s of set) { const p = it.pm[s]; if (p != null && (!best || p < best[1])) best = [s, p]; }
      if (!best) continue;
      have++; total += best[1] * (it.qty || 1);
      picks.push({ name: it.name, qty: it.qty || 1, shop: best[0], price: best[1], ...(it.key ? { key: it.key } : {}) });
    }
    return { set, total: r2(total), have, picks };
  };
  const better = (a, b) => !b || a.have > b.have || (a.have === b.have && a.total < b.total - 1e-9);
  const combos = (k, from = 0, cur = [], out = []) => { if (cur.length === k) { out.push([...cur]); return out; } for (let i = from; i < shops.length; i++) { cur.push(shops[i]); combos(k, i + 1, cur, out); cur.pop(); } return out; };
  const options = [];
  for (let k = 1; k <= Math.min(max, shops.length); k++) {
    let best = null;
    for (const set of combos(k)) {
      const r = run(set);
      if (k > 1 && new Set(r.picks.map((p) => p.shop)).size < k) continue; // elke winkel moet ook echt iets opleveren
      if (better(r, best)) best = r;
    }
    if (!best) break;
    const spend = (s) => best.picks.filter((p) => p.shop === s).reduce((t, p) => t + p.price * p.qty, 0);
    options.push({ n: k, shops: [...best.set].sort((a, b) => spend(b) - spend(a)), total: best.total, have: best.have, picks: best.picks });
  }
  const one = options[0];
  // Moeite van een rondje langs de winkels in euro's (standaard de drempel per extra winkel; met afstanden: zie lib/nearby.js).
  const effort = typeof cost === 'function' ? cost : (set) => threshold * (set.length - 1);
  for (const o of options) { o.saving = o.have === one.have ? r2(one.total - o.total) : null; o.need = r2(effort(o.shops)); }
  // Meer winkels die niets opleveren (zelfde producten, niet goedkoper) laten we weg.
  const useful = options.filter((o, i) => i === 0 || o.have > options[i - 1].have || o.total < options[i - 1].total - 0.005);
  let rec = useful[0], reason = 'single';
  for (const o of useful.slice(1)) {
    if (o.have > rec.have) { rec = o; reason = 'complete'; } else if (rec.total - o.total >= o.need - rec.need - 1e-9) { rec = o; reason = 'cheaper'; }
  }
  return { options: useful, advice: rec.n, reason, threshold, priced: priced.length, mine: !my.size ? 'all' : mineShops.length ? 'used' : 'none' };
}

const API = { bestDeal, houseIndex, findHouse, cheaperInCategory, cheapestUnit, bestPair, shopPlan, encodeList, decodeList };
if (typeof module !== 'undefined' && module.exports) module.exports = API; else globalThis.Deals = API;
