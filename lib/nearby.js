'use strict';
// Winkels in de buurt (OpenStreetMap, open data) voor "één winkel of meer": afstand tot elke winkel en of winkels naast elkaar liggen.
// De openbare Overpass-dienst is niet bedoeld als achterkant van apps. Daarom haalt een wekelijkse taak op GitHub
// (tools/winkels/build.js) één keer de winkels van Nederland en Duitsland op en zet ze per vak van 0,25° (~25 km) op de tak
// 'winkels'. De app haalt alleen het vak (of de vakken) rond je plek op; je locatie zelf verlaat je telefoon niet.
const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
// Ketens (genormaliseerd); langere eerst zodat "aldi sud" niet als "aldi" telt.
const KEYS = ['albert heijn', 'jumbo', 'lidl', 'aldi sud', 'aldi nord', 'aldi', 'plus', 'dirk', 'hoogvliet', 'dekamarkt', 'poiesz', 'vomar', 'coop',
  'spar', 'jan linders', 'kruidvat', 'etos', 'action', 'hema', 'rewe', 'edeka', 'kaufland', 'netto', 'penny', 'dm', 'rossmann'];
const ALIAS = { ah: 'albert heijn', 'deka markt': 'dekamarkt', 'lidl duitsland': 'lidl' };
function canonical(brand, name) {
  if (/\bto go\b/.test(norm(brand) + ' ' + norm(name))) return null; // AH to go: kleine winkel met andere prijzen
  for (const raw of [brand, name]) {
    let n = norm(raw);
    if (!n) continue;
    for (const [a, k] of Object.entries(ALIAS)) if (n === a || n.startsWith(a + ' ')) n = k + n.slice(a.length);
    const k = KEYS.find((key) => n === key || n.startsWith(key + ' '));
    if (k) return k;
  }
  return null;
}
const keyOfShop = (name) => canonical(name, '') || norm(name);
// Overpass-vraag voor een vak [zuid, west, noord, oost] (alleen voor de wekelijkse taak; een heel land in één keer is te zwaar).
function overpassQuery(bbox) {
  const rx = [...KEYS, ...Object.keys(ALIAS)].map((k) => k.replace(/ /g, '.?')).join('|'), b = bbox.join(',');
  // Alle supermarkten en buurtwinkels (exacte waarden: snel; de naam controleert collect), plus drogisterijen e.d. van de ketens.
  // Geen filter "heeft een naam": dan doorzoekt Overpass alles met een naam (ook straten) en loopt de vraag vast.
  return `[out:json][timeout:180];(nwr["shop"="supermarket"](${b});nwr["shop"="convenience"](${b});nwr["shop"~"^(chemist|variety_store|discount|department_store)$"]["brand"~"^(${rx})",i](${b});nwr["shop"~"^(chemist|variety_store|discount)$"][!"brand"]["name"~"^(${rx})",i](${b}););out center tags;`;
}
// Een gebied in rijen × kolommen vakken.
function tiles([s, w, n, e], rows, cols) {
  const out = [];
  for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) {
    const r = (x) => Math.round(x * 1000) / 1000;
    out.push([r(s + ((n - s) * i) / rows), r(w + ((e - w) * j) / cols), r(s + ((n - s) * (i + 1)) / rows), r(w + ((e - w) * (j + 1)) / cols)]);
  }
  return out;
}
// Per keten de plekken [lat, lng] (met openingstijden: [lat, lng, "Mo-Sa 08:00-21:00"]).
// Supermarkten en buurtwinkels zonder keten, met een naam, onder "_": [lat, lng, naam] of [lat, lng, naam, openingstijden].
function collect(json, into = {}) {
  for (const e of (json && json.elements) || []) {
    const t = e.tags || {}, lat = e.lat ?? (e.center && e.center.lat), lon = e.lon ?? (e.center && e.center.lon);
    if (lat == null || lon == null) continue;
    const pt = [Math.round(lat * 1e5) / 1e5, Math.round(lon * 1e5) / 1e5];
    const hrs = typeof t.opening_hours === 'string' && t.opening_hours.trim().length <= 120 ? t.opening_hours.trim() : '';
    const k = canonical(t.brand, t.name);
    if (k) (into[k] = into[k] || []).push(hrs ? [...pt, hrs] : pt);
    else if (t.name && /^(supermarket|convenience)$/.test(t.shop) && !/\bto go\b/.test(norm(t.name))) {
      const name = String(t.name).trim().slice(0, 60);
      (into._ = into._ || []).push(hrs ? [...pt, name, hrs] : [...pt, name]);
    }
  }
  return into;
}
const STEP = 0.25;
const cellOf = (lat, lng) => `${(Math.floor(lat / STEP) * STEP).toFixed(2)}_${(Math.floor(lng / STEP) * STEP).toFixed(2)}`;
// Indelen per vak: { "52.00_5.00": { "lidl": [[lat, lng], …], … }, … }
function toCells(byKey) {
  const cells = {};
  for (const [k, pts] of Object.entries(byKey)) for (const p of pts) { const c = cellOf(p[0], p[1]); ((cells[c] = cells[c] || {})[k] = cells[c][k] || []).push(p); }
  return cells;
}
function cellsAround(lat, lng, km = 6) {
  const dLat = km / 111, dLng = km / (111 * Math.cos((lat * Math.PI) / 180)), out = new Set();
  for (let a = lat - dLat; a <= lat + dLat + 1e-9; a += Math.min(STEP, dLat)) for (let b = lng - dLng; b <= lng + dLng + 1e-9; b += Math.min(STEP, dLng)) out.add(cellOf(a, b));
  for (const a of [lat - dLat, lat + dLat]) for (const b of [lng - dLng, lng + dLng]) out.add(cellOf(a, b));
  return [...out].sort();
}
// Uit de opgehaalde vakken: per winkelnaam uit de app de vestigingen.
// Een eigen winkel zonder keten ("Buurtsuper Jansen") wordt op naam gezocht tussen de winkels zonder keten.
function storesFor(cellDocs, shopNames) {
  const out = {};
  for (const name of shopNames || []) {
    const k = keyOfShop(name), pts = [];
    if (canonical(name, '')) { for (const d of cellDocs || []) if (d && d[k]) pts.push(...d[k]); }
    else { const n = norm(name); for (const d of cellDocs || []) for (const e of (d && d._) || []) if (norm(e[2]) === n) pts.push(e[3] ? [e[0], e[1], e[3]] : [e[0], e[1]]); }
    if (pts.length) out[name] = pts;
  }
  return out;
}
// Winkels zonder keten binnen km van je plek, dichtstbij eerst: [{name, pt, hours, m}].
function localFor(cellDocs, me, km = 6, max = 400) {
  const seen = new Set(), out = [];
  for (const d of cellDocs || []) for (const e of (d && d._) || []) {
    const id = e.slice(0, 3).join(','), m = meters(me, e);
    if (seen.has(id) || m > km * 1000) continue;
    seen.add(id);
    out.push({ name: e[2], pt: [e[0], e[1]], hours: e[3] || '', m: Math.round(m) });
  }
  return out.sort((a, b) => a.m - b.m).slice(0, max);
}
function meters(a, b) {
  const R = 6371000, toR = Math.PI / 180, dLat = (b[0] - a[0]) * toR, dLon = (b[1] - a[1]) * toR;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * toR) * Math.cos(b[0] * toR) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
function nearestKm(stores, shop, me) {
  const a = stores && stores[shop];
  if (!a || !a.length || !me) return null;
  return Math.round(Math.min(...a.map((p) => meters(me, p))) / 10) / 100;
}
// Dichtstbijzijnde vestiging: afstand en openingstijden daarvan.
function nearest(stores, shop, me) {
  const c = stores && stores[shop] && me ? closest(stores[shop], me) : null;
  return c ? { km: Math.round(c.m / 10) / 100, hours: c.p[2] || '' } : null;
}
function apartM(stores, s1, s2) {
  const a = stores && stores[s1], b = stores && stores[s2];
  if (!a || !b || !a.length || !b.length) return null;
  let best = Infinity;
  for (const p of a) for (const q of b) best = Math.min(best, meters(p, q));
  return Math.round(best);
}
// Een rondje langs deze winkels: eerst de dichtstbijzijnde (vestiging het dichtst bij jou); elke volgende winkel bij een
// vestiging binnen 400 m van een winkel waar je al bent (dan "naast elkaar"), anders de vestiging het dichtst bij jou.
// Naast elkaar telt dus alleen bij de vestigingen waar je echt heen gaat, niet ergens anders in de stad.
const NEXT_TO = 400, FAR_KM = 5;
function closest(points, from) {
  let best = null;
  for (const p of points || []) { const m = meters(from, p); if (!best || m < best.m) best = { p, m }; }
  return best;
}
function route(stores, me, set) {
  const order = [...set].sort((a, b) => (nearestKm(stores, a, me) ?? 99) - (nearestKm(stores, b, me) ?? 99));
  const out = [];
  for (const shop of order) {
    const pts = stores && stores[shop], own = pts && me ? closest(pts, me) : null;
    let next = null, pt = own ? own.p : null;
    for (const o of out) {
      if (!o.pt || !pts) continue;
      const c = closest(pts, o.pt);
      if (c && c.m <= NEXT_TO && (!next || c.m < next.m)) { next = { to: o.shop, m: Math.round(c.m) }; pt = c.p; }
    }
    out.push({ shop, pt, km: own ? Math.round(own.m / 10) / 100 : null, next: out.length ? next : null });
  }
  return out;
}
// Moeite van het rondje in euro's: de eerste winkel 0; elke extra winkel de drempel, een derde daarvan als hij naast een winkel
// uit het rondje ligt, het dubbele als hij meer dan 5 km van je af ligt.
function costFor(stores, me, threshold) {
  return (set) => {
    let cost = 0;
    route(stores, me, set).forEach((r, i) => {
      if (!i) return;
      cost += r.next ? threshold / 3 : r.km != null && r.km > FAR_KM ? threshold * 2 : threshold;
    });
    return Math.round(cost * 100) / 100;
  };
}
const API = { canonical, keyOfShop, overpassQuery, tiles, collect, toCells, cellOf, cellsAround, storesFor, localFor, nearest, nearestKm, apartM, route, costFor, NEXT_TO, FAR_KM, STEP };
if (typeof module !== 'undefined' && module.exports) module.exports = API; else globalThis.Nearby = API;
