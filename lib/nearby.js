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
  return `[out:json][timeout:300];(nwr["shop"~"^(supermarket|convenience|chemist|variety_store|discount|department_store)$"]["brand"~"^(${rx})",i](${b});nwr["shop"~"^(supermarket|convenience|chemist|variety_store|discount)$"][!"brand"]["name"~"^(${rx})",i](${b}););out center tags;`;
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
function collect(json, into = {}) {
  for (const e of (json && json.elements) || []) {
    const t = e.tags || {}, lat = e.lat ?? (e.center && e.center.lat), lon = e.lon ?? (e.center && e.center.lon);
    if (lat == null || lon == null) continue;
    const k = canonical(t.brand, t.name);
    if (k) (into[k] = into[k] || []).push([Math.round(lat * 1e5) / 1e5, Math.round(lon * 1e5) / 1e5]);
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
function storesFor(cellDocs, shopNames) {
  const out = {};
  for (const name of shopNames || []) {
    const k = keyOfShop(name), pts = [];
    for (const d of cellDocs || []) if (d && d[k]) pts.push(...d[k]);
    if (pts.length) out[name] = pts;
  }
  return out;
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
function apartM(stores, s1, s2) {
  const a = stores && stores[s1], b = stores && stores[s2];
  if (!a || !b || !a.length || !b.length) return null;
  let best = Infinity;
  for (const p of a) for (const q of b) best = Math.min(best, meters(p, q));
  return Math.round(best);
}
// Moeite van een rondje langs deze winkels, in euro's: de dichtstbijzijnde is de hoofdwinkel (0); elke extra winkel kost de drempel,
// een derde daarvan als hij binnen 400 m van een andere winkel uit het rondje ligt, het dubbele als hij meer dan 5 km van je af ligt.
const NEXT_TO = 400, FAR_KM = 5;
function costFor(stores, me, threshold) {
  return (set) => {
    const order = [...set].sort((a, b) => (nearestKm(stores, a, me) ?? 99) - (nearestKm(stores, b, me) ?? 99));
    let cost = 0;
    order.forEach((s, i) => {
      if (!i) return;
      const near = order.slice(0, i).some((o) => { const m = apartM(stores, s, o); return m != null && m <= NEXT_TO; });
      const km = nearestKm(stores, s, me);
      cost += near ? threshold / 3 : km != null && km > FAR_KM ? threshold * 2 : threshold;
    });
    return Math.round(cost * 100) / 100;
  };
}
const API = { canonical, keyOfShop, overpassQuery, tiles, collect, toCells, cellOf, cellsAround, storesFor, nearestKm, apartM, costFor, NEXT_TO, FAR_KM, STEP };
if (typeof module !== 'undefined' && module.exports) module.exports = API; else globalThis.Nearby = API;
