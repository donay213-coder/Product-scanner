'use strict';
// Bestellen: per winkel de beste manier om je lijstje in de webshop te krijgen.
// Albert Heijn: één link die alles in je AH-winkelmandje zet. Jumbo: per product een link naar de productpagina.
// Andere ketens: zoeklinks. Eigen winkels en tankstations: niet online. De app logt nergens in en rekent niets af.
const S = typeof module !== 'undefined' && module.exports ? require('./shops') : globalThis.Shops;

function ahProductId(link) { const m = /^wi(\d+)(\/|$)/.exec(String(link || '')); return m ? m[1] : null; }
function ahCartUrl(items) {
  const qty = new Map();
  for (const it of items || []) if (it && it.id) qty.set(it.id, (qty.get(it.id) || 0) + (it.qty || 1));
  if (!qty.size) return null;
  return 'https://www.ah.nl/mijnlijst/add-multiple?' + [...qty].map(([id, n]) => `p=${id}:${n}`).join('&');
}
const jumboProductUrl = (link) => (/^[A-Za-z0-9][A-Za-z0-9,%-]*$/.test(String(link || '')) ? `https://www.jumbo.com/producten/${link}` : null);
function chainKeyByName(name) { for (const [k, c] of Object.entries(S.CHAINS)) if (c.name === name) return k; return null; }

const ORDER = { cart: 0, links: 1, search: 2, app: 3, offline: 4 };
// lists: {winkel: [items]}; findLink(ketenKey, item) geeft de productlink uit de supermarktdata (alleen bij een zekere koppeling) of null.
function orderPlan(lists, findLink) {
  const out = [];
  for (const [shop, arr] of Object.entries(lists || {})) {
    const todo = (arr || []).filter((x) => x && !x.done);
    if (!todo.length) continue;
    const key = chainKeyByName(shop), c = key ? S.CHAINS[key] : null;
    const mode = key === 'ah' ? 'cart' : key === 'jumbo' ? 'links' : key === 'picnic' ? 'app' : c && c.search ? 'search' : 'offline';
    const items = todo.map((x) => {
      const link = mode === 'cart' || mode === 'links' ? findLink(key, x) : null;
      const id = mode === 'cart' ? ahProductId(link) : null, prod = mode === 'links' ? jumboProductUrl(link) : null;
      const found = !!(id || prod);
      return { name: x.name, qty: x.qty || 1, id, found, url: prod || (c && c.search ? c.search(x.name) : null) };
    });
    out.push({ shop, key, mode, items, cartUrl: mode === 'cart' ? ahCartUrl(items.filter((i) => i.id)) : null });
  }
  return out.map((s, i) => [s, i]).sort(([a, i], [b, j]) => ORDER[a.mode] - ORDER[b.mode] || i - j).map(([s]) => s);
}

const API = { ahProductId, ahCartUrl, jumboProductUrl, chainKeyByName, orderPlan };
if (typeof module !== 'undefined' && module.exports) module.exports = API; else globalThis.Order = API;
