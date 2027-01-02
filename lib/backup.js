'use strict';
// Back-up van alles wat de gebruiker zelf heeft ingevoerd (lijstjes, eigen prijzen, winkels, namen, voorkeuren).
// Geen caches. Bij terugzetten wordt elk onderdeel op vorm gecontroleerd; wat niet klopt wordt overgeslagen.
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isStr = (v) => typeof v === 'string';
const CHECK = {
  lists: (v) => isObj(v) && Object.values(v).every((a) => Array.isArray(a) && a.every((x) => isObj(x) && isStr(x.name))),
  listShop: isStr, lastShop: isStr,
  customShops: (v) => Array.isArray(v) && v.every(isStr),
  names: (v) => isObj(v) && Object.values(v).every(isStr),
  prefs: isObj,
  basketAll: (v) => typeof v === 'boolean', autoRefresh: (v) => typeof v === 'boolean',
  hist: (v) => Array.isArray(v) && v.every((x) => isObj(x) && isStr(x.code)),
  favs: (v) => Array.isArray(v) && v.every((x) => isObj(x) && isStr(x.name)),
  myShops: (v) => Array.isArray(v) && v.every(isStr),
  country: (v) => v === 'nl' || v === 'de',
  lang: (v) => v === 'nl' || v === 'en',
  spent: (v) => Array.isArray(v) && v.every((x) => isObj(x) && typeof x.t === 'number'),
  listGroup: (v) => typeof v === 'boolean', scanSound: (v) => typeof v === 'boolean', letters: (v) => v === 0 || v === 1 || v === 2, tankType: isStr,
  prijsFix: (v) => isObj(v) && Object.values(v).every((x) => isObj(x) && x.p > 0 && x.w > 0 && typeof x.t === 'number'),
  rcShare: (v) => typeof v === 'boolean', // prijzen delen uitgezet: dat blijft zo
  aisleFix: (v) => isObj(v) && Object.values(v).every(isStr),
  groups: (v) => Array.isArray(v) && v.every((x) => isObj(x) && isStr(x.id) && isObj(x.doc) && Array.isArray(x.doc.items)),
  samenMe: (v) => isObj(v) && isStr(v.k),
  live: (v) => isObj(v) && Object.values(v).every((x) => isObj(x) && isStr(x.id)),
  cards: (v) => Array.isArray(v) && v.every((x) => isObj(x) && isStr(x.id) && isStr(x.name) && isStr(x.code) && isStr(x.fmt)), // klantenkaarten
  week: (v) => isObj(v) && Array.isArray(v.r) && v.r.every(isStr), bkPers: (v) => typeof v === 'number' && v > 0, // weekmenu
  budget: (v) => typeof v === 'number' && v >= 0, splitMin: (v) => typeof v === 'number' && v > 0,
  favAuto: (v) => isObj(v) && typeof v.every === 'number', favAutoLast: (v) => typeof v === 'number',
};
const MINE = (v) => Array.isArray(v) && v.every((x) => isObj(x) && isStr(x.shop) && typeof x.price === 'number' && x.price > 0);
const checker = (k) => (k.startsWith('mine:') ? MINE : CHECK[k]);
const allowed = (k) => !!checker(k);

function keysOf(st) { const out = []; for (let i = 0; i < st.length; i++) { const k = st.key(i); if (k != null) out.push(k); } return out; }

function exportData(st, now) {
  const data = {};
  for (const k of keysOf(st)) {
    if (!allowed(k)) continue;
    try { data[k] = JSON.parse(st.getItem(k)); } catch (e) { /* kapotte waarde overslaan */ }
  }
  return { app: 'prijsscanner', version: 1, at: new Date(now).toISOString(), data };
}

function parseBackup(text) {
  let j;
  try { j = JSON.parse(text); } catch (e) { return { ok: false, error: 'Dit bestand is geen geldige back-up (geen JSON).' }; }
  if (!isObj(j) || j.app !== 'prijsscanner' || !isObj(j.data)) return { ok: false, error: 'Dit bestand is geen back-up van Prijsscanner.' };
  if (j.version !== 1) return { ok: false, error: 'Deze back-up komt van een nieuwere versie van de app. Werk de app eerst bij.' };
  const data = {}, skipped = [];
  for (const [k, v] of Object.entries(j.data)) {
    const c = checker(k);
    if (c && c(v)) data[k] = v; else skipped.push(k);
  }
  if (!Object.keys(data).length) return { ok: false, error: 'Deze back-up is leeg of onleesbaar.' };
  const L = data.lists || {};
  const summary = {
    lists: Object.keys(L).length, items: Object.values(L).reduce((n, a) => n + a.length, 0),
    prices: Object.keys(data).filter((k) => k.startsWith('mine:')).length, shops: (data.customShops || []).length,
    prefs: !!data.prefs, at: isStr(j.at) ? j.at : '',
  };
  return { ok: true, data, skipped, summary };
}

function applyBackup(st, data) {
  for (const k of keysOf(st)) if (allowed(k)) st.removeItem(k);
  for (const [k, v] of Object.entries(data)) if (allowed(k)) st.setItem(k, JSON.stringify(v));
}

const fileName = (now) => `prijsscanner-backup-${new Date(now).toISOString().slice(0, 10)}.json`;

const API = { exportData, parseBackup, applyBackup, fileName };
if (typeof module !== 'undefined' && module.exports) module.exports = API; else globalThis.Backup = API;
