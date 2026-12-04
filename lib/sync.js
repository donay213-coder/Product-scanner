'use strict';
// Lijstje samen bijhouden via de eigen server. Iedere telefoon houdt bij wat hij het laatst van de server kreeg (base).
// Bij opslaan vergelijken we het lijstje met base: wat anders is krijgt de tijd van nu (su), wat weg is een grafsteen.
// Samenvoegen: per product wint de nieuwste wijziging (ook bij weghalen). Zo raakt niemands wijziging kwijt als twee
// mensen tegelijk iets doen. Prijzen, prijsverloop en alarmen blijven op de eigen telefoon.
const KEYS = ['id', 'name', 'qty', 'done', 'ean', 'q', 'price', 'img'];
const MONTH = 30 * 86400e3;

const str = (s, n) => String(s == null ? '' : s).slice(0, n);
function fields(x) {
  const o = { id: str(x.id, 40), name: str(x.name, 120), qty: Math.max(1, Math.min(999, Math.round(Number(x.qty) || 1))), done: !!x.done };
  if (x.ean) o.ean = str(x.ean, 14);
  if (x.q) o.q = str(x.q, 160);
  if (typeof x.price === 'number' && x.price > 0 && x.price < 10000) o.price = Math.round(x.price * 100) / 100;
  if (x.img && /^https:\/\//.test(x.img) && String(x.img).length <= 300) o.img = String(x.img);
  return o;
}
const eq = (a, b) => KEYS.every((k) => (a[k] ?? null) === (b[k] ?? null));

function mark(base, local, now) {
  const old = new Map(((base && base.items) || []).map((x) => [x.id, x]));
  const items = (local || []).map((x) => { const f = fields(x), b = old.get(f.id); return { ...f, su: b && eq(b, f) ? b.su : now }; });
  const tomb = { ...((base && base.tomb) || {}) };
  const have = new Set(items.map((x) => x.id));
  for (const id of old.keys()) if (!have.has(id) && !(tomb[id] >= old.get(id).su)) tomb[id] = now;
  for (const id of have) if (tomb[id] != null && items.find((x) => x.id === id).su > tomb[id]) delete tomb[id];
  return { items, tomb };
}

function merge(a, b, now) {
  const best = new Map(), order = [];
  for (const side of [a, b]) for (const x of (side && side.items) || []) {
    const cur = best.get(x.id);
    if (!cur) order.push(x.id);
    if (!cur || x.su > cur.su) best.set(x.id, x);
  }
  const tomb = {};
  for (const side of [a, b]) for (const [id, t] of Object.entries((side && side.tomb) || {})) if (!(tomb[id] >= t)) tomb[id] = t;
  const items = [];
  for (const id of order) { const x = best.get(id); if (tomb[id] != null && tomb[id] >= x.su) continue; delete tomb[id]; items.push(x); }
  for (const [id, t] of Object.entries(tomb)) if (now - t > MONTH) delete tomb[id];
  return { items, tomb };
}

function apply(local, merged) {
  const mine = new Map((local || []).map((x) => [x.id, x]));
  return merged.items.map((x) => {
    const l = mine.get(x.id), { su, ...f } = x;
    if (!l) return { alt: null, pm: {}, ...f, ean: f.ean || '', price: f.price ?? null, upd: Date.now() };
    return { ...l, name: f.name, qty: f.qty, done: f.done, ean: f.ean || l.ean || '', ...(f.q ? { q: f.q } : {}), price: l.price ?? f.price ?? null };
  });
}

const same = (a, b) => JSON.stringify(a.items.map((x) => [x.id, x.su])) === JSON.stringify(b.items.map((x) => [x.id, x.su])) && JSON.stringify(Object.entries(a.tomb).sort()) === JSON.stringify(Object.entries(b.tomb || {}).sort());
const validId = (id) => /^[A-Za-z0-9_-]{22}$/.test(String(id || ''));

const API = { fields, mark, merge, apply, same, validId };
if (typeof module !== 'undefined' && module.exports) module.exports = API; else globalThis.Sync = API;
