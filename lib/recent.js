'use strict';
// "Laatst bekeken" en "Vaste boodschappen": kleine lijstjes op het apparaat, per product (barcode) of zoekvraag.
// Elk item: { code?, q?, name, img?, price?, shop?, t } en bij vaste boodschappen ook p0 (prijs bij toevoegen).
const keyOf = (e) => (e && e.code ? 'c:' + e.code : e && String(e.q || '').trim() ? 'q:' + String(e.q).trim().toLowerCase() : '');
const keep = (fields) => Object.fromEntries(Object.entries(fields || {}).filter(([, v]) => v != null && v !== ''));

function add(list, e, max = 12) {
  const k = keyOf(e);
  if (!k) return list || [];
  const old = (list || []).find((x) => keyOf(x) === k) || {};
  const item = { ...old, ...keep(e), t: e.t || Date.now() };
  return [item, ...(list || []).filter((x) => keyOf(x) !== k)].slice(0, max);
}
function patch(list, key, fields) {
  if (!(list || []).some((x) => keyOf(x) === key)) return list || [];
  return list.map((x) => (keyOf(x) === key ? { ...x, ...keep(fields) } : x));
}
const has = (list, e) => (list || []).some((x) => keyOf(x) === keyOf(e));
function toggleFav(favs, e, max = 50) {
  if (has(favs, e)) return { favs: favs.filter((x) => keyOf(x) !== keyOf(e)), on: false };
  const f = { ...keep(e), p0: e.price != null ? e.price : null, t: Date.now() };
  return { favs: [f, ...(favs || [])].slice(0, max), on: true };
}
// Verschil tussen de laatst bekende prijs en de prijs bij toevoegen (negatief = goedkoper geworden)
const change = (f) => (f && f.price != null && f.p0 != null ? Math.round((f.price - f.p0) * 100) / 100 : null);

const API = { keyOf, add, patch, has, toggleFav, change };
if (typeof module !== 'undefined' && module.exports) module.exports = API; else globalThis.Recent = API;
