'use strict';
// Bespaarteller: wat je afvinkt op je lijstjes telt als gekocht, met de prijs bij die winkel.
// Bespaard = verschil met het gemiddelde van de andere winkels waarvan de app een prijs kende toen je het op je lijstje zette
// (nooit negatief); zonder andere prijzen: onbekend. Een vinkje binnen 12 uur terugzetten = vergissing, dan telt het niet.
const round = (n) => Math.round(n * 100) / 100;
function savedFor(item, shop) {
  if (!item || item.price == null) return null;
  const others = Object.entries(item.pm || {}).filter(([s, p]) => String(s).toLowerCase() !== String(shop).toLowerCase() && p > 0).map(([, p]) => p);
  if (!others.length) return null;
  const avg = others.reduce((a, b) => a + b, 0) / others.length;
  return Math.max(0, round((avg - item.price) * (item.qty || 1)));
}
function record(log, item, shop, t) {
  const e = { id: item.id, t, name: item.name, shop, price: item.price != null ? item.price : null, qty: item.qty || 1, saved: savedFor(item, shop) };
  return [...(log || []), e].slice(-600);
}
function unrecord(log, id, now) {
  const l = [...(log || [])];
  for (let i = l.length - 1; i >= 0; i--) if (l[i].id === id) { if (now - l[i].t < 12 * 3600e3) l.splice(i, 1); break; }
  return l;
}
// Kassabon: prijs van de bon voor een product dat al afgevinkt was (zelfde tijdstip, niet dubbel), anders nieuw.
function replace(log, item, shop, t) {
  const l = [...(log || [])];
  for (let i = l.length - 1; i >= 0; i--) if (l[i].id === item.id) { const e = record([], item, shop, l[i].t)[0]; l[i] = e; return l; }
  return record(l, item, shop, t);
}
function totals(log, now) {
  const d = new Date(now), month = new Date(d.getFullYear(), d.getMonth(), 1).getTime();
  const week = new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7)).getTime(); // maandag 00:00
  const sum = (from) => {
    const es = (log || []).filter((e) => e.t >= from && e.t <= now);
    const priced = es.filter((e) => e.price != null);
    return { spent: round(priced.reduce((a, e) => a + e.price * (e.qty || 1), 0)), saved: round(es.reduce((a, e) => a + (e.saved || 0), 0)), n: es.length, unknown: es.length - priced.length };
  };
  return { week: sum(week), month: sum(month) };
}
const API = { savedFor, record, unrecord, replace, totals };
if (typeof module !== 'undefined' && module.exports) module.exports = API; else globalThis.Spend = API;
