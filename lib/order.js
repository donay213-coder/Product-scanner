'use strict';
// Bestellen: per winkel de beste manier om je lijstje in de webshop te krijgen.
// Albert Heijn: één link die alles in je AH-winkelmandje zet. Jumbo: per product een link naar de productpagina.
// Andere ketens met een webshop: zoeklinks. Lidl, Aldi, Dirk, eigen winkels en tankstations: niet online (geen bezorging).
// De app logt nergens in en rekent niets af: andere winkels bieden geen officiële manier om een mandje te vullen.
const S = typeof module !== 'undefined' && module.exports ? require('./shops') : globalThis.Shops;
const deals = () => (typeof module !== 'undefined' && module.exports ? require('./deals') : globalThis.Deals); // pas bij gebruik: in de app laadt deals.js later
// Ketens zonder webshop voor boodschappen (wel winkels, geen bezorging of afhalen).
const OFFLINE = new Set(['lidl', 'aldi', 'dirk']);

function ahProductId(link) { const m = /^wi(\d+)(\/|$)/.exec(String(link || '')); return m ? m[1] : null; }
function ahCartUrl(items) {
  const qty = new Map();
  for (const it of items || []) if (it && it.id) qty.set(it.id, (qty.get(it.id) || 0) + (it.qty || 1));
  if (!qty.size) return null;
  return 'https://www.ah.nl/mijnlijst/add-multiple?' + [...qty].map(([id, n]) => `p=${id}:${n}`).join('&');
}
const jumboProductUrl = (link) => (/^[A-Za-z0-9][A-Za-z0-9,%-]*$/.test(String(link || '')) ? `https://www.jumbo.com/producten/${link}` : null);
function chainKeyByName(name) { const n = String(name || '').toLowerCase(); for (const [k, c] of Object.entries(S.CHAINS)) if (c.name.toLowerCase() === n) return k; return null; }
// Online te bestellen: een supermarktketen met een webshop (of app). Eigen winkels, tankstations en Duitse winkels niet.
const canOrder = (name) => { const k = chainKeyByName(name); return !!k && !OFFLINE.has(k); };

const ORDER = { cart: 0, links: 1, search: 2, app: 3, offline: 4 };
// lists: {winkel: [items]}; findLink(ketenKey, item) geeft de productlink uit de supermarktdata (alleen bij een zekere koppeling) of null.
function orderPlan(lists, findLink) {
  const out = [];
  for (const [shop, arr] of Object.entries(lists || {})) {
    const todo = (arr || []).filter((x) => x && !x.done);
    if (!todo.length) continue;
    const key = chainKeyByName(shop), c = key ? S.CHAINS[key] : null;
    const mode = !canOrder(shop) ? 'offline' : key === 'ah' ? 'cart' : key === 'jumbo' ? 'links' : key === 'picnic' ? 'app' : c && c.search ? 'search' : 'offline';
    const items = todo.map((x) => {
      const link = mode === 'cart' || mode === 'links' ? findLink(key, x) : null;
      const id = mode === 'cart' ? ahProductId(link) : null, prod = mode === 'links' ? jumboProductUrl(link) : null;
      const found = !!(id || prod);
      return { name: x.name, qty: x.qty || 1, id, found, url: prod || (mode !== 'offline' && c && c.search ? c.search(x.name) : null) };
    });
    out.push({ shop, key, mode, items, cartUrl: mode === 'cart' ? ahCartUrl(items.filter((i) => i.id)) : null });
  }
  return out.map((s, i) => [s, i]).sort(([a, i], [b, j]) => ORDER[a.mode] - ORDER[b.mode] || i - j).map(([s]) => s);
}

// Keuzes vóór het bestellen: alles bij één winkel die bezorgt, of verdeeld als dat goedkoper is (tot 3 winkels), en zoals de
// lijstjes nu staan. Producten zonder prijs bij een winkel die bezorgt blijven bij hun eigen winkel. Per keuze de lijstjes
// zoals ze besteld worden ({winkel: [producten]}); de lijstjes zelf veranderen niet.
const r2 = (n) => Math.round(n * 100) / 100;
function choices(lists, { max = 3 } = {}) {
  const todo = [];
  for (const [shop, arr] of Object.entries(lists || {})) for (const x of arr || []) if (x && !x.done) todo.push({ shop, x });
  const priced = todo.filter(({ x }) => x.pm && Object.entries(x.pm).some(([s, p]) => p > 0 && canOrder(s)));
  const D = deals();
  if (!priced.length || !D) return [];
  const items = priced.map(({ x }, i) => ({ name: x.name, qty: x.qty || 1, key: String(i), pm: Object.fromEntries(Object.entries(x.pm).filter(([s, p]) => p > 0 && canOrder(s))) }));
  const plan = D.shopPlan(items, { threshold: 0, max });
  const fixed = todo.filter((t) => !priced.includes(t));
  // Vak "" (nog zonder winkel) is geen winkel om te bestellen: zo'n product gaat alleen mee als de verdeling het een winkel geeft.
  const add = (g, shop, x) => { if (shop) (g[shop] = g[shop] || []).push(x); };
  const out = [];
  for (const o of (plan && plan.options) || []) {
    const g = {}, picked = new Set();
    for (const p of o.picks) { picked.add(+p.key); add(g, p.shop, priced[+p.key].x); }
    priced.forEach((t, i) => { if (!picked.has(i)) add(g, t.shop, t.x); });
    for (const t of fixed) add(g, t.shop, t.x);
    out.push({ kind: o.n === 1 ? 'one' : 'split', shops: o.shops, total: o.total, priced: o.have, saving: o.n > 1 && o.saving > 0 ? o.saving : null,
      allCart: o.shops.every((s) => chainKeyByName(s) === 'ah'), lists: g });
  }
  // Alles bij Albert Heijn: met één tik in het mandje. Ook als een andere winkel iets goedkoper is (dan met hoeveel duurder).
  const ahN = S.CHAINS.ah && S.CHAINS.ah.name, one = out.find((o) => o.kind === 'one');
  if (ahN && one && one.shops[0] !== ahN && items.every((i) => i.pm[ahN] > 0)) {
    const g = {};
    priced.forEach((t) => add(g, ahN, t.x));
    fixed.forEach((t) => add(g, t.shop, t.x));
    const sum = r2(items.reduce((a, i) => a + i.pm[ahN] * i.qty, 0));
    out.push({ kind: 'ah', shops: [ahN], total: sum, priced: items.length, saving: null, extra: r2(sum - one.total), allCart: true, lists: g });
  }
  const now = {};
  let total = 0, have = 0;
  for (const t of todo) { add(now, t.shop, t.x); const p = t.x.pm && t.x.pm[t.shop]; if (p > 0) { total += p * (t.x.qty || 1); have++; } }
  if (Object.keys(now).length) out.push({ kind: 'now', shops: Object.keys(now), total: r2(total), priced: have, saving: null, allCart: Object.keys(now).every((s) => chainKeyByName(s) === 'ah'), lists: now });
  // Dezelfde verdeling twee keer (bv. je lijstjes staan al zo): één keer.
  const sig = (g) => JSON.stringify(Object.keys(g).sort().map((s) => [s, g[s].map((x) => x.id || x.name).sort()]));
  const seen = new Set();
  return out.filter((o) => { const k = sig(o.lists); if (seen.has(k)) return false; seen.add(k); return true; });
}

const API = { ahProductId, ahCartUrl, jumboProductUrl, chainKeyByName, canOrder, orderPlan, choices };
if (typeof module !== 'undefined' && module.exports) module.exports = API; else globalThis.Order = API;
