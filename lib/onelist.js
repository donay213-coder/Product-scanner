// Eén boodschappenlijstje: de opslag blijft per winkel (lists = {winkel: [producten]}), met één vak "" voor producten
// waar nog geen winkel voor gekozen is. Hier staat hoe het lijstje ervoor staat en waar een nieuw product heen gaat.
const LOOSE = '';

// mode: 'none' (nog geen winkel), 'one' (alles bij één winkel), 'split' (verdeeld, of deels nog zonder winkel).
// Alleen wat nog gekocht moet worden telt; is alles al gekocht, dan telt waar het lag.
function state(lists) {
  const L = lists || {}, all = Object.values(L).flat().filter(Boolean), n = all.length;
  const anyTodo = all.some((x) => !x.done), cnt = (k) => (L[k] || []).filter((x) => x && (!anyTodo || !x.done)).length;
  const shops = Object.keys(L).filter((k) => k !== LOOSE && cnt(k)).sort((a, b) => cnt(b) - cnt(a) || a.localeCompare(b));
  const loose = cnt(LOOSE);
  return { mode: !shops.length ? 'none' : shops.length === 1 && !loose ? 'one' : 'split', shops, loose, n };
}

// Nieuw product: naar de gekozen winkel als er één is, anders naar het vak zonder winkel.
function target(lists) {
  const s = state(lists);
  return s.mode === 'one' ? s.shops[0] : LOOSE;
}

const ok = (v) => typeof v === 'number' && v > 0;

// De laagste bekende prijs (bij welke winkel dan ook); zonder prijzen per winkel de eigen prijs.
function fromPrice(item) {
  const ps = Object.values((item && item.pm) || {}).filter(ok);
  if (ps.length) return Math.min(...ps);
  return item && ok(item.price) ? item.price : null;
}

// De goedkoopste andere winkel voor dit product, of null.
function elsewhere(item, shop) {
  let best = null;
  for (const [s, p] of Object.entries((item && item.pm) || {})) if (s !== shop && ok(p) && (!best || p < best.price)) best = { shop: s, price: p };
  return best;
}

const API = { LOOSE, state, target, fromPrice, elsewhere };
if (typeof module !== 'undefined' && module.exports) module.exports = API; else globalThis.OneList = API;
