'use strict';
// Supermarktprijzen van een maand geleden: Checkjebon bewaart elke dagelijkse versie van het bestand op GitHub.
// Alleen op verzoek van de gebruiker: één vraag aan GitHub (welke versie hoort bij die datum) en één download (~2 MB).
const REPO = 'supermarkt/checkjebon', FILE = 'data/supermarkets.json', DAY = 24 * 3600e3;
const commitsUrl = (untilMs) => `https://api.github.com/repos/${REPO}/commits?` + new URLSearchParams({ path: FILE, until: new Date(untilMs).toISOString(), per_page: '1' });
function pickCommit(json) {
  const c = Array.isArray(json) ? json[0] : null;
  const date = c && c.commit && ((c.commit.committer && c.commit.committer.date) || (c.commit.author && c.commit.author.date));
  return c && c.sha && date ? { sha: String(c.sha), date: Date.parse(date) } : null;
}
const snapshotUrls = (sha) => [`https://cdn.jsdelivr.net/gh/${REPO}@${sha}/${FILE}`, `https://raw.githubusercontent.com/${REPO}/${sha}/${FILE}`];
// Een eerder opgehaalde versie blijft bruikbaar zolang hij ongeveer een maand oud is.
const snapshotFresh = (meta, now) => !!(meta && meta.sha && meta.date && now - meta.date >= 25 * DAY && now - meta.date <= 37 * DAY);
const r2 = (n) => Math.round(n * 100) / 100;
// Per winkel de prijs toen en nu. Werd toen een ander product gevonden dan nu, dan geen verschil (geen appels met peren).
const same = (a, b) => String(a || '').toLowerCase().replace(/\s+/g, ' ').trim() === String(b || '').toLowerCase().replace(/\s+/g, ' ').trim();
function compareThenNow(thenMatches, nowMatches) {
  const t = new Map((thenMatches || []).map((m) => [m.chain, m])), n = new Map((nowMatches || []).map((m) => [m.chain, m]));
  const rows = [...new Set([...n.keys(), ...t.keys()])].map((chain) => {
    const a = t.get(chain), b = n.get(chain), shown = b || a, other = !!(a && b && !same(a.name, b.name));
    return {
      chain, then: a ? a.price : null, now: b ? b.price : null, diff: a && b && !other ? r2(b.price - a.price) : null,
      name: shown.name, size: shown.size, sure: (!a || a.confidence === 'hoog') && (!b || b.confidence === 'hoog'), other,
    };
  });
  // Altijd van laag naar hoog: de prijs van nu, en anders de prijs van toen.
  return rows.sort((x, y) => (x.now ?? x.then) - (y.now ?? y.then));
}
// Prijsverloop over een jaar: per product (winkel + productcode) een prijsreeks, verdeeld over 256 kleine bestanden.
// GitHub maakt die bestanden elke week (tools/prijsverloop/build.js); de app haalt alleen het bestand van het product op.
const histKey = (chain, link, name) => String(chain || '').toLowerCase() + '|' + String(link || name || '');
function shardOf(key, n = 256) {
  let h = 0x811c9dc5; // FNV-1a
  for (let i = 0; i < key.length; i++) { h ^= key.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return (h % n).toString(16).padStart(2, '0');
}
function seriesFor(meta, shard, key) {
  const a = shard && shard[key];
  if (!a || !meta || !Array.isArray(meta.dates)) return [];
  return meta.dates.map((date, i) => (a[i] == null ? null : { date, price: a[i] / 100 })).filter(Boolean);
}
// De laagste prijs per meetmoment over meerdere winkels.
function lowestSeries(list) {
  const m = new Map();
  for (const s of list || []) for (const p of s) { const o = m.get(p.date); if (o == null || p.price < o) m.set(p.date, p.price); }
  return [...m].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([date, price]) => ({ date, price }));
}
function yearSummary(series) {
  if (!series || !series.length) return null;
  const first = series[0], last = series[series.length - 1], prices = series.map((p) => p.price);
  return { first, last, min: Math.min(...prices), max: Math.max(...prices), pct: Math.round(((last.price - first.price) / first.price) * 100) };
}
// Is de prijs van nu goed? Vergeleken met de metingen van het afgelopen jaar (elke 14 dagen):
// 'low'    lager dan de afgelopen 12, 6 of 3 maanden (of gelijk aan het laagste, als je meestal meer betaalde);
// 'high'   minstens 10% boven wat je meestal betaalt (de middelste prijs van het jaar);
// 'normal' daartussen; 'flat' al het hele jaar dezelfde prijs. Te weinig metingen: null.
function priceVerdict(series, now) {
  if (!series || series.length < 6 || !(now > 0)) return null;
  const ps = series.map((p) => p.price), sorted = [...ps].sort((a, b) => a - b);
  const min = sorted[0], max = sorted[sorted.length - 1], typical = sorted[Math.floor((sorted.length - 1) / 2)];
  const r2 = (x) => Math.round(x * 100) / 100;
  const out = (kind, months) => ({ kind, ...(months ? { months } : {}), min: r2(min), max: r2(max), typical: r2(typical) });
  if (max - min < 0.005 && Math.abs(now - min) < 0.005) return out('flat');
  for (const [months, n] of [[12, ps.length], [6, 13], [3, 7]]) {
    const w = ps.slice(-n), lo = Math.min(...w), hi = Math.max(...w), mid = [...w].sort((x, y) => x - y)[Math.floor((w.length - 1) / 2)];
    // Gelijk aan het laagste telt alleen als dat niet al de gewone prijs is (een prijs die al maanden zo laag staat is geen koopje).
    if (now < lo - 0.005 || (now <= lo + 0.005 && hi - lo >= 0.005 && now < mid - 0.005)) return out('low', months);
  }
  if (now >= typical * 1.1) return out('high');
  return out('normal');
}
const API = { commitsUrl, pickCommit, snapshotUrls, snapshotFresh, compareThenNow, histKey, shardOf, seriesFor, lowestSeries, yearSummary, priceVerdict };
if (typeof module !== 'undefined' && module.exports) module.exports = API; else globalThis.History = API;
