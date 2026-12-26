'use strict';
// Samen-lijstje: een document dat zich laat samenvoegen. Elke telefoon heeft een eigen kopie; de server bewaart de laatste stand.
// Per product hebben vier delen elk een eigen tijd, zodat mensen elkaar niet in de weg zitten:
//   su: naam, aantal, vaste winkel    du: gekocht of niet, en door wie    cu: wie haalt het, bij welke winkel    pu: prijzen per winkel
// Bij samenvoegen wint per deel de nieuwste wijziging. Wat weggehaald is, wordt 90 dagen onthouden (tomb), zo lang als een lijstje bestaat.
// De uitkomst is op elke telefoon gelijk, in welke volgorde de wijzigingen ook binnenkomen.
const KEEP = 90 * 86400e3, MAX_ITEMS = 300, MAX_TOMB = 1000, MAX_SHOPS = 20;
const PARTS = { su: ['name', 'qty', 'ean', 'q', 'img', 'pin'], du: ['done', 'dw', 'dk', 'bon'], cu: ['cs', 'cw', 'ck'], pu: ['pm'] };

const str = (s, n) => String(s == null ? '' : s).slice(0, n);
const time = (t) => { const n = Math.floor(Number(t)); return n > 0 && Number.isFinite(n) ? n : 0; };
const byText = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

function prices(pm) {
  const ok = Object.entries(pm && typeof pm === 'object' ? pm : {}).filter(([s, p]) => s && typeof p === 'number' && p >= 0.005 && p < 10000).map(([s, p]) => [str(s, 40), Math.round(p * 100) / 100]);
  return Object.fromEntries(ok.sort((a, b) => a[1] - b[1] || byText(a[0], b[0])).slice(0, MAX_SHOPS).sort((a, b) => byText(a[0], b[0])));
}
// Eén product, klein en altijd in dezelfde vorm. De server doet precies hetzelfde (zie cleanItem in worker/bol-worker.mjs; een test bewaakt dat).
function fields(x) {
  const su = time(x.su), o = { id: str(x.id, 40), name: str(x.name, 120), qty: Math.max(1, Math.min(999, Math.round(Number(x.qty) || 1))) };
  if (x.ean) o.ean = str(x.ean, 14);
  if (x.q) o.q = str(x.q, 160);
  if (typeof x.img === 'string' && /^https:\/\//.test(x.img) && x.img.length <= 300) o.img = x.img;
  if (x.pin) o.pin = str(x.pin, 40);
  o.su = su;
  o.done = !!x.done;
  if (o.done) { if (x.dw) o.dw = str(x.dw, 20); if (x.dk) o.dk = str(x.dk, 12); if (x.bon) o.bon = true; }
  o.du = time(x.du) || su;
  if (x.ck) { o.ck = str(x.ck, 12); if (x.cw) o.cw = str(x.cw, 20); if (x.cs) o.cs = str(x.cs, 40); } // ck: code van de telefoon die het haalt
  if (time(x.cu)) o.cu = time(x.cu);
  const pm = prices(x.pm);
  if (Object.keys(pm).length) o.pm = pm;
  if (time(x.pu)) o.pu = time(x.pu);
  return o;
}

function tombs(t) {
  const ok = Object.entries(t && typeof t === 'object' ? t : {}).filter(([k, v]) => k && time(v)).map(([k, v]) => [str(k, 40), time(v)]);
  return Object.fromEntries(ok.sort((a, b) => b[1] - a[1] || byText(a[0], b[0])).slice(0, MAX_TOMB).sort((a, b) => byText(a[0], b[0])));
}
// Vol (300)? Dan gaat eerst weg wat het langst geleden gekocht is, daarna wat het laatst is toegevoegd.
function cap(items) {
  if (items.length <= MAX_ITEMS) return items;
  const order = items.map((x, i) => ({ x, i })).sort((a, b) => b.x.done - a.x.done || (a.x.done ? a.x.du - b.x.du || a.i - b.i : b.i - a.i));
  const drop = new Set(order.slice(0, items.length - MAX_ITEMS).map((o) => o.x));
  return items.filter((x) => !drop.has(x));
}
function tidy(d) {
  const seen = new Set(), items = [];
  for (const x of d.items) if (!seen.has(x.id)) { seen.add(x.id); items.push(x); }
  items.sort((a, b) => byText(a.id, b.id)); // een id begint met het moment van toevoegen
  return { name: str(d.name, 40), n: [1, 2, 3].includes(Number(d.n)) ? Number(d.n) : 0, mu: time(d.mu), items: cap(items), tomb: tombs(d.tomb) };
}
// Een document van de server (of uit een oudere versie van de app) in de vaste vorm.
// Vroeger zat een gedeeld lijstje vast aan één winkel: die winkel wordt de naam, en de prijs hoort bij die winkel.
function norm(d) {
  d = d && typeof d === 'object' ? d : {};
  const shop = !time(d.mu) && d.shop ? str(d.shop, 40) : '';
  const items = (Array.isArray(d.items) ? d.items : []).filter((x) => x && typeof x === 'object' && x.id && x.name)
    .map((x) => fields(shop && x.price > 0 && !x.pm ? { ...x, pm: { [shop]: Number(x.price) }, pu: time(x.pu) || time(x.su) } : x));
  return tidy({ name: d.name || d.shop, n: d.n, mu: d.mu, items, tomb: d.tomb });
}

const text = (o, keys) => JSON.stringify(keys.map((k) => o[k] ?? null));
// Welke van de twee telt: de nieuwste, en bij precies dezelfde tijd overal dezelfde keuze.
const newest = (a, b, t, keys) => ((a[t] || 0) !== (b[t] || 0) ? ((a[t] || 0) > (b[t] || 0) ? a : b) : text(a, keys) >= text(b, keys) ? a : b);

function merge(a, b, now) {
  const other = new Map(b.items.map((x) => [x.id, x])), items = [];
  for (const x of a.items) {
    const y = other.get(x.id);
    if (!y) { items.push(x); continue; }
    other.delete(x.id);
    const o = { id: x.id };
    for (const [t, keys] of Object.entries(PARTS)) { const w = newest(x, y, t, keys); for (const k of [...keys, t]) if (w[k] !== undefined) o[k] = w[k]; }
    items.push(fields(o));
  }
  items.push(...other.values());
  const tomb = { ...a.tomb };
  for (const [id, t] of Object.entries(b.tomb)) if (!(tomb[id] >= t)) tomb[id] = t;
  const left = items.filter((x) => { const t = tomb[x.id]; if (t == null) return true; if (t >= Math.max(x.su, x.du)) return false; delete tomb[x.id]; return true; });
  for (const [id, t] of Object.entries(tomb)) if (now - t > KEEP) delete tomb[id];
  const m = newest(a, b, 'mu', ['name', 'n']);
  return tidy({ name: m.name, n: m.n, mu: m.mu, items: left, tomb });
}

const flat = (d) => JSON.stringify([d.name, d.n, d.mu, d.items, d.tomb]);
const same = (a, b) => flat(a) === flat(b);
// Korte handtekening van de inhoud: zo weet de app of de server precies heeft wat hier staat.
function sig(d) {
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (const c of flat(d)) { const k = c.codePointAt(0); h1 = Math.imul(h1 ^ k, 2654435761); h2 = Math.imul(h2 ^ k, 1597334677); }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h2 >>> 0).toString(36) + (h1 >>> 0).toString(36);
}
// Tijd voor een nieuwe wijziging: altijd na de vorige, ook als de klok van deze telefoon achterloopt.
const later = (now, ...prev) => Math.max(now, ...prev.map((t) => time(t) + 1));

// Een lopend gedeeld lijstje uit de vorige versie overnemen: st = wat de app bijhield (base = laatste stand van de server),
// items = het lijstje op deze telefoon. Wat verschilt met base was nog niet verstuurd en krijgt de tijd van nu.
function fromOld(st, items, shop, now) {
  const base = new Map(((st && st.base && st.base.items) || []).map((x) => [x.id, fields(x)])), tomb = { ...((st && st.base && st.base.tomb) || {}) };
  const out = (items || []).filter((x) => x && x.id && x.name).map((x) => {
    const f = fields({ ...x, pm: x.pm && Object.keys(x.pm).length ? x.pm : x.price > 0 && shop ? { [shop]: x.price } : null }), b = base.get(f.id);
    f.su = b && text(f, ['name', 'qty', 'ean', 'q']) === text(b, ['name', 'qty', 'ean', 'q']) ? b.su : now;
    f.du = b && f.done === b.done ? b.du : now;
    if (f.pm) f.pu = time(x.upd) || f.su;
    return fields(f);
  });
  const have = new Set(out.map((x) => x.id));
  for (const id of base.keys()) if (!have.has(id)) tomb[id] = Math.max(now, time(tomb[id]));
  return tidy({ name: shop, n: 0, mu: 0, items: out, tomb });
}
const validId = (id) => /^[A-Za-z0-9_-]{22}$/.test(String(id || ''));

const API = { fields, norm, merge, same, sig, later, fromOld, validId, MAX_ITEMS };
if (typeof module !== 'undefined' && module.exports) module.exports = API; else globalThis.Sync = API;
