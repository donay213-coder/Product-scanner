'use strict';
// Samen-lijstje: wat je ermee kunt doen (toevoegen, afvinken, "ik haal dit", vaste winkel) en hoe het over de winkels verdeeld wordt.
// Het document zelf en het samenvoegen staan in lib/sync.js. Alles hier past het document aan en geeft elke wijziging een eigen tijd.
const Y = typeof require === 'function' && typeof module !== 'undefined' ? require('./sync.js') : globalThis.Sync;
const RECENT = 12 * 3600e3;

let seq = 0;
const newId = (now) => now.toString(36).padStart(8, '0') + (seq = (seq + 1) % 1296).toString(36).padStart(2, '0') + Math.random().toString(36).slice(2, 5).padEnd(3, '0');
const clean = (s) => String(s || '').replace(/\s+/g, ' ').trim();
const low = (s) => clean(s).toLowerCase();
const find = (doc, id) => doc.items.find((x) => x.id === id);
// Een product vervangen door een aangepaste versie, met een nieuwe tijd voor het deel dat verandert.
function put(doc, id, part, now, change) {
  const i = doc.items.findIndex((x) => x.id === id);
  if (i < 0) return false;
  const x = doc.items[i];
  doc.items[i] = Y.fields({ ...x, ...change, [part]: Y.later(now, x[part]) });
  return true;
}

function create(name, items, now) {
  const doc = { name: clean(name).slice(0, 40), n: 0, mu: now, items: [], tomb: {} };
  for (const x of items || []) if (x && x.name && !x.done) add(doc, { ...x, pm: x.pm && Object.keys(x.pm).length ? x.pm : x.price > 0 && x.shop ? { [x.shop]: x.price } : null }, now, x.qty);
  return Y.norm(doc);
}
// Geeft de id terug, of null als het lijstje vol is (300) en er niets gekochts weg kan. Staat het er al op, dan een stuk meer;
// was het al gekocht, dan komt het terug als nieuw (één stuk, nog niemand haalt het).
function add(doc, { name, ean = '', q = '', img = '', pm = null }, now, qty = 1) {
  name = clean(name);
  if (!name) return null;
  const same = (x) => (ean && x.ean === ean) || (low(x.name) === low(name) && !(ean && x.ean));
  const x = doc.items.find((y) => same(y) && !y.done) || doc.items.find(same);
  if (x) {
    put(doc, x.id, 'su', now, { qty: x.done ? 1 : x.qty + 1, ...(q && !x.q ? { q } : {}), ...(img && !x.img ? { img } : {}) });
    if (x.done) { put(doc, x.id, 'du', now, { done: false }); if (x.ck) put(doc, x.id, 'cu', now, { ck: '' }); }
    if (pm && Object.keys(pm).length) put(doc, x.id, 'pu', now, { pm: { ...x.pm, ...pm } });
    return x.id;
  }
  if (doc.items.length >= Y.MAX_ITEMS) {
    const old = doc.items.filter((y) => y.done).sort((a, b) => a.du - b.du)[0];
    if (!old) return null;
    remove(doc, old.id, now);
  }
  const id = newId(now), has = pm && Object.keys(pm).length;
  doc.items.push(Y.fields({ id, name, ean, q, img, qty, done: false, su: now, du: now, ...(has ? { pm, pu: now } : {}) }));
  return id;
}
const tick = (doc, id, on, me, now, { bon = false } = {}) => put(doc, id, 'du', now, { done: on, dk: me.k, dw: me.name, bon });
const qty = (doc, id, d, now) => { const x = find(doc, id); return !!x && put(doc, id, 'su', now, { qty: Math.max(1, x.qty + d) }); };
function remove(doc, id, now) {
  const x = find(doc, id);
  if (!x) return false;
  doc.items = doc.items.filter((y) => y !== x);
  doc.tomb[id] = Y.later(now, x.su, x.du);
  return true;
}
// shop '' of leeg: weer altijd het goedkoopst. Haalt iemand het al, dan verhuist dat mee.
function pin(doc, id, shop, now) {
  const x = find(doc, id);
  if (!x) return false;
  if (x.ck) put(doc, id, 'cu', now, { cs: shop || cheapest(x.pm) });
  return put(doc, id, 'su', now, { pin: shop || '' });
}
// shop null: toch niet halen. shop '': nog niet bekend bij welke winkel.
const claim = (doc, ids, shop, me, now) => { for (const id of ids) put(doc, id, 'cu', now, shop == null ? { ck: '' } : { ck: me.k, cw: me.name, cs: shop }); };
const prices = (doc, id, pm, now) => put(doc, id, 'pu', now, { pm });
// Er stond alleen een naam ("bananen"); nu is het een echt product met prijzen.
const product = (doc, id, { name, q = '', pm }, now) => put(doc, id, 'su', now, { name: clean(name) || find(doc, id).name, q }) && prices(doc, id, pm, now);
// Andere naam ingevuld: ook bij wat je al haalt of gekocht hebt.
function rename(doc, me, now) {
  for (const x of doc.items) {
    if (x.ck === me.k && (x.cw || '') !== me.name) put(doc, x.id, 'cu', now, { cw: me.name });
    if (x.done && x.dk === me.k && (x.dw || '') !== me.name) put(doc, x.id, 'du', now, { dw: me.name });
  }
}
function meta(doc, change, now) {
  if (change.name != null && clean(change.name)) doc.name = clean(change.name).slice(0, 40);
  if (change.n != null) doc.n = change.n;
  doc.mu = Y.later(now, doc.mu);
}
function clearDone(doc, now) { const ids = doc.items.filter((x) => x.done).map((x) => x.id); for (const id of ids) remove(doc, id, now); return ids.length; }

/* ---------- Over de winkels verdelen ---------- */
const byName = (a, b) => a.localeCompare(b, 'nl');
const cheapest = (pm) => { let b = ''; for (const [s, p] of Object.entries(pm || {})) if (!b || p < pm[b]) b = s; return b; };
// De goedkoopste winkel voor één product, binnen jouw winkels.
const best = (x, mine) => cheapest(Object.fromEntries(shopsOf(x, new Set((mine || []).map((s) => s.toLowerCase()))).map((s) => [s, x.pm[s]])));
const cents = (x, shop) => { const p = (x.pm || {})[shop]; return p == null ? null : Math.round(p * 100) * x.qty; };
// Alleen jouw winkels, als je die gekozen hebt en er een prijs is; anders alle winkels waarvan we een prijs kennen.
function shopsOf(x, mine) {
  const all = Object.keys(x.pm || {}), own = mine.size ? all.filter((s) => mine.has(s.toLowerCase())) : all;
  return own.length ? own : all;
}
// De beste 1, 2 en 3 winkels: eerst zo weinig mogelijk producten missen, dan de laagste prijs, dan zo weinig mogelijk winkels.
function bestSets(items, mine) {
  const may = items.map((x) => new Set(shopsOf(x, mine))), shops = [...new Set(may.flatMap((s) => [...s]))].sort(byName);
  const rows = shops.map((s) => items.map((x, i) => (may[i].has(s) ? cents(x, s) : Infinity)));
  const out = [null, [], [], []];
  let top = null;
  const look = (row, set, k) => {
    let sum = 0, miss = 0;
    for (const c of row) if (c === Infinity) miss++; else sum += c;
    if (!top || miss < top.miss || (miss === top.miss && sum < top.sum)) top = { miss, sum, set };
    if (k === 1) out[1] = top.set;
  };
  const lower = (a, b) => a.map((c, i) => (c < b[i] ? c : b[i]));
  shops.forEach((s, i) => look(rows[i], [s], 1));
  const pairs = [];
  for (let i = 0; i < shops.length; i++) for (let j = i + 1; j < shops.length; j++) { const row = lower(rows[i], rows[j]); pairs.push([i, j, row]); look(row, [shops[i], shops[j]], 2); }
  out[2] = top ? top.set : [];
  for (const [i, j, row] of pairs) for (let l = j + 1; l < shops.length; l++) look(lower(row, rows[l]), [shops[i], shops[j], shops[l]], 3);
  out[3] = top ? top.set : [];
  return out;
}

// Alles wat het scherm nodig heeft. me = { k, name } van deze telefoon; mine = Mijn winkels (leeg: alle winkels).
function view(doc, me, mine, now = Date.now()) {
  const own = new Set((mine || []).map((s) => s.toLowerCase())), todo = doc.items.filter((x) => !x.done), fixed = (x) => x.pin || (x.ck ? x.cs || '' : '');
  // Wat net gekocht is telt mee bij het kiezen van de winkels: anders springt de rest naar een andere winkel terwijl je in de winkel staat.
  const base = doc.items.filter((x) => !x.done || now - x.du < RECENT), rest = bestSets(base.filter((x) => !fixed(x)), own);
  const place = (n) => {
    let sum = 0, miss = 0;
    const rows = todo.map((x) => {
      const may = shopsOf(x, own), set = n ? may.filter((s) => rest[n].includes(s)) : may;
      const shop = fixed(x) || cheapest(Object.fromEntries(set.map((s) => [s, x.pm[s]]))), c = shop ? cents(x, shop) : null;
      if (c != null) sum += c; else if (!shop && may.length) miss++;
      return { x, shop, c };
    });
    return { rows, sum, miss };
  };
  const now_ = place(doc.n), groups = new Map();
  for (const { x, shop, c } of now_.rows) {
    const at = shop ? '' : cheapest(Object.fromEntries(shopsOf(x, own).map((s) => [s, x.pm[s]]))), kind = shop ? 'winkel' : at ? 'elders' : 'prijsloos', key = kind + ':' + shop;
    if (!groups.has(key)) groups.set(key, { kind, shop, items: [], cents: 0 });
    const g = groups.get(key), price = at ? cents(x, at) : c;
    if (c != null) g.cents += c;
    g.items.push({ id: x.id, name: x.name, qty: x.qty, price: price == null ? null : price / 100, pinned: !!x.pin, claimed: !!x.ck, mine: !!x.ck && x.ck === me.k, who: x.cw || '', k: x.ck || '', at });
  }
  const sections = [...groups.values()].map(({ cents: c, ...g }) => {
    const free = g.items.filter((i) => !i.claimed).map((i) => i.id), one = !free.length && new Set(g.items.map((i) => i.k)).size === 1;
    return { ...g, sum: c / 100, free, who: one ? g.items[0].who : null, mine: one && g.items[0].mine };
  });
  const rank = (s) => (s.kind === 'winkel' ? (s.mine ? 0 : 1) : s.kind === 'elders' ? 2 : 3);
  sections.sort((a, b) => rank(a) - rank(b) || byName(a.shop, b.shop));
  const shops = sections.filter((s) => s.shop).map((s) => s.shop), all = bestSets(base, own)[1][0];
  const one = all && todo.filter((x) => (x.pm || {})[all] != null), allSum = one ? one.reduce((t, x) => t + cents(x, all), 0) : 0;
  const extra = all && shops.length > 1 && one.length === todo.filter((x) => Object.keys(x.pm || {}).length).length && allSum > now_.sum ? { shop: all, more: (allSum - now_.sum) / 100 } : null;
  return {
    sections, shops, extra, total: now_.sum / 100, rest: todo.some(fixed), todo: todo.length,
    opts: [1, 2, 3, 0].map((n) => { const p = place(n); return { n, on: doc.n === n, sum: p.sum / 100, miss: p.miss }; }),
    done: doc.items.filter((x) => x.done).sort((a, b) => b.du - a.du).map((x) => ({ id: x.id, name: x.name, qty: x.qty, who: x.dw || '', mine: x.dk === me.k, bon: !!x.bon, at: x.du })),
  };
}

const API = { create, add, tick, qty, remove, pin, claim, prices, product, rename, meta, clearDone, view, cheapest, best };
if (typeof module !== 'undefined' && module.exports) module.exports = API; else globalThis.Samen = API;
