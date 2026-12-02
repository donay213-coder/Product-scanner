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
const API = { commitsUrl, pickCommit, snapshotUrls, snapshotFresh, compareThenNow };
if (typeof module !== 'undefined' && module.exports) module.exports = API; else globalThis.History = API;
