'use strict';
// Maakt supermarkten.json: per supermarkt de dag waarop de prijzen in het Checkjebon-bestand voor het laatst veranderd zijn.
// Checkjebon zet zelf geen datum per winkel in het bestand. Staan alle prijzen van een winkel dagen stil, dan zijn ze niet
// ververst; de app zegt dan "prijs van 3 mei 2026, kan oud zijn". Draait elke dag in de workflow Webshopcatalogus.
// Een nieuwe winkel zoeken we één keer terug in de oude versies van het bestand: eerst 1, 2, 4, 8 … versies terug (die
// downloads delen alle winkels), daarna halveren.
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const SRC = 'supermarkt/checkjebon', FILE = 'data/supermarkets.json';
const MAXLOADS = 90, PAGES = 20; // versies per pagina: 100
const V = 2; // hoger: alle datums opnieuw uitzoeken (versie 1 keek hooguit 400 versies terug en sloeg winkels over)

// {winkel: kenmerk van alle producten en prijzen}; een winkel zonder producten doet niet mee
function hashes(raw) {
  const out = {};
  for (const c of raw || []) {
    if (!c || !Array.isArray(c.d) || !c.d.length) continue;
    const h = crypto.createHash('sha1');
    for (const line of c.d.map((p) => `${p.l}|${p.n}|${p.s}|${p.p}`).sort()) h.update(line + '\n');
    out[String(c.n)] = h.digest('hex').slice(0, 12);
  }
  return out;
}

// commits: [{sha, date}], nieuwste eerst. load(sha) geeft het bestand van toen. prev: de vorige supermarkten.json (of null).
async function resolve(commits, load, prev) {
  const cache = new Map();
  let loads = 0;
  const at = async (i) => { const s = commits[i].sha; if (!cache.has(s)) { if (++loads > MAXLOADS) throw new Error('te veel downloads'); cache.set(s, hashes(await load(s))); } return cache.get(s); };
  const now = await at(0), old = (prev && prev.v === V && prev.winkels) || {}, winkels = {};
  for (const [k, h] of Object.entries(now)) {
    const was = old[k];
    if (was && was.h) { winkels[k] = was.h === h ? was : { h, d: commits[0].date }; continue; }
    // Nog niet bekend: de oudste versie met precies dezelfde prijzen zoeken.
    let lo = 0, hi = commits.length; // lo: gelijk, hi: anders (of ouder dan we kijken)
    try {
      for (let i = 1; i < hi; i *= 2) { if ((await at(i))[k] === h) lo = i; else hi = i; }
      while (hi - lo > 1) { const mid = (lo + hi) >> 1; if ((await at(mid))[k] === h) lo = mid; else hi = mid; }
    } catch (e) { console.log(`::warning::${k}: terugzoeken afgebroken (${e.message})`); continue; } // morgen opnieuw
    winkels[k] = { h, d: commits[lo].date };
  }
  return { v: V, bestand: commits[0].date, winkels };
}

async function main(out) {
  const H = { 'User-Agent': 'prijsscanner-datums/1.0' }, A = process.env.GH_TOKEN ? { ...H, Authorization: `Bearer ${process.env.GH_TOKEN}` } : H;
  const get = async (u, headers, ms) => { const r = await fetch(u, { headers, signal: AbortSignal.timeout(ms) }); if (!r.ok) throw new Error(`${r.status} ${new URL(u).pathname}`); return r.json(); };
  const file = path.join(out, 'supermarkten.json');
  let prev = null;
  try { prev = await get(`https://raw.githubusercontent.com/${process.env.GITHUB_REPOSITORY}/catalogus/supermarkten.json`, H, 20000); } catch (e) { console.log('Nog geen eerdere datums:', e.message); }
  fs.mkdirSync(out, { recursive: true });
  // Kent het vorige bestand alle winkels al, dan is de nieuwste versie genoeg.
  const known = prev && prev.v === V && Object.keys(prev.winkels || {}).length >= 10;
  try {
    const commits = [];
    for (let page = 1; page <= PAGES; page++) {
      const a = await get(`https://api.github.com/repos/${SRC}/commits?path=${FILE}&per_page=100&page=${page}`, A, 30000);
      commits.push(...a.map((c) => ({ sha: c.sha, date: c.commit.committer.date.slice(0, 10) })));
      if (a.length < 100 || known) break;
    }
    if (!commits.length) throw new Error('geen versies gevonden');
    const res = await resolve(commits, (sha) => get(`https://raw.githubusercontent.com/${SRC}/${sha}/${FILE}`, H, 120000), prev);
    fs.writeFileSync(file, JSON.stringify(res));
    console.log(`Checkjebon bijgewerkt op ${res.bestand}.`);
    for (const [k, x] of Object.entries(res.winkels)) console.log(`${k}: prijzen voor het laatst veranderd op ${x.d}`);
  } catch (e) { // de catalogus gaat gewoon door; de app houdt de vorige datums
    console.log(`::warning::Datums van de supermarktprijzen niet bijgewerkt: ${e.message}`);
    if (prev) fs.writeFileSync(file, JSON.stringify(prev));
  }
}
if (require.main === module) main(process.argv[2] || 'out');
module.exports = { hashes, resolve };
