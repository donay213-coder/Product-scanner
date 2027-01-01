'use strict';
// Wekelijkse controle met echte prijzen: haalt de supermarktdata op zoals de app dat doet en kijkt of zoeken,
// "zelfde product" en foto's nog werken, en of de prijsgeschiedenis bijgehouden wordt.
// Draait op GitHub (workflow "Controle met echte producten"). Geen sleutels nodig; er wordt niets opgeslagen.
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '../..');
const M = require(path.join(root, 'lib/match')), S = require(path.join(root, 'lib/search')), Shops = require(path.join(root, 'lib/shops')), K = require(path.join(root, 'lib/koopwizer'));
const html = fs.readFileSync(path.join(root, 'public/index.html'), 'utf8');
const CJB_URLS = JSON.parse(/const CJB_URLS=(\[[^\]]+\])/.exec(html)[1]); // precies dezelfde adressen als de app
const REPO = process.env.GITHUB_REPOSITORY || 'donay213-coder/Product-scanner';
const UA = { 'User-Agent': 'Prijsscanner-controle/1.0 (github.com/donay213-coder/Product-scanner)' };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const lines = [], problems = [], log = (s = '') => { console.log(s); lines.push(s); };
const bad = (s) => { problems.push(s); log('**PROBLEEM:** ' + s); };
const eur = (p) => '€ ' + Number(p).toFixed(2).replace('.', ',');
const days = (iso) => (Date.now() - new Date(iso).getTime()) / 864e5;
async function get(url, headers = {}) {
  for (let i = 0; ; i++) {
    const r = await fetch(url, { headers: { ...UA, ...headers } });
    if (r.status === 429 && i < 4) { await sleep(20000 * (i + 1)); continue; }
    if (!r.ok) throw new Error(String(r.status));
    return r.json();
  }
}

(async () => {
  log('## Controle prijzen met echte gegevens'); log('');
  // 1. Supermarktdata (Checkjebon) via beide adressen van de app
  let raw = null;
  for (const u of CJB_URLS) {
    try { const j = await get(u); log(`- ${new URL(u).host}: bereikbaar, ${Array.isArray(j) ? j.length : 0} ketens`); if (!raw && Array.isArray(j)) raw = j; }
    catch (e) { log(`- ${new URL(u).host}: niet bereikbaar (${e.message})`); }
  }
  if (!raw) { bad('supermarktdata via geen van beide adressen bereikbaar'); return finish(); }
  const chains = raw.filter((c) => c && Array.isArray(c.d)).map((c) => ({ key: String(c.n), items: c.d.map(M.prepareItem).filter(Boolean) }));
  const name = (k) => Shops.chainInfo(k).name;
  log(`- Producten per winkel: ${chains.map((c) => `${name(c.key)} ${c.items.length}`).join(', ')}`);
  const filled = chains.filter((c) => c.items.length >= 1000);
  if (filled.length < 8) bad(`maar ${filled.length} winkels met prijzen (verwacht 8 of meer)`);
  try {
    const h = process.env.GITHUB_TOKEN ? { Authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {};
    const [c] = await get('https://api.github.com/repos/supermarkt/checkjebon/commits?path=data/supermarkets.json&per_page=1', h);
    const d = c.commit.committer.date, age = days(d);
    log(`- Laatst bijgewerkt door Checkjebon: ${d.slice(0, 10)} (${Math.floor(age)} dagen geleden)`);
    if (age > 14) bad(`supermarktprijzen zijn ${Math.floor(age)} dagen oud`);
  } catch (e) { log(`- Datum van de supermarktdata niet opgehaald (${e.message})`); }
  log('');

  // 1b. KoopWizer: bereikbaar vanuit een webpagina, en prijzen van de laatste dagen
  try {
    const r = await fetch(K.searchUrl('calvé pindakaas'), { headers: { ...UA, Origin: 'https://example.org' } });
    if (!r.ok) throw new Error(String(r.status));
    const got = K.parse(await r.json()), offers = got ? got.items.flatMap((x) => x.o) : [];
    if (!offers.length) throw new Error('antwoord zonder prijzen');
    if (r.headers.get('access-control-allow-origin') !== '*') bad('KoopWizer staat opvragen vanuit de app niet meer toe');
    const newest = Math.max(...offers.map((o) => o.at)), age = (Date.now() - newest) / 864e5;
    log(`- KoopWizer: ${got.items.length} producten, ${new Set(offers.map((o) => o.c)).size} winkels, nieuwste prijs van ${new Date(newest).toISOString().slice(0, 10)}`);
    if (age > 4) bad(`prijzen van KoopWizer zijn ${Math.floor(age)} dagen oud`);
    log(`- Toegevoegd aan de supermarktdata: ${K.apply(chains, got.items, { now: Date.now() }).length} producten`);
  } catch (e) { bad(`KoopWizer niet bruikbaar (${e.message})`); }
  log('');

  // 2. Zoeken op naam zoals in de app: vaste boodschappen moeten bij meerdere winkels te vinden zijn
  const index = S.buildIndex(chains, name);
  const staples = ['halfvolle melk 1 l', 'calvé pindakaas', 'coca cola zero 1,5 l', 'hagelslag puur', 'bananen', 'eieren 10 stuks'];
  const tops = [];
  for (const q of staples) {
    const res = S.searchLocal(index, q, { max: 3 }), top = res[0];
    if (!top) { bad(`zoeken op "${q}" geeft niets`); continue; }
    log(`- Zoeken "${q}": ${top.name}${top.size ? ' ' + top.size : ''} bij ${top.shops} winkel(s), goedkoopst ${eur(top.minPrice)} bij ${top.cheapest}`);
    tops.push(top);
  }
  // Algemene namen ("bananen") schrijft elke winkel anders; maar de helft moet bij meerdere winkels te vinden zijn.
  if (tops.filter((t) => t.shops >= 2).length < staples.length / 2) bad(`maar ${tops.filter((t) => t.shops >= 2).length} van de ${staples.length} boodschappen bij meerdere winkels gevonden`);
  log('');

  // 3. Hetzelfde product bij andere winkels (zoals na een scan)
  for (const p of [{ name: 'Pindakaas', brand: 'Calvé', qty: '350 g' }, { name: 'Halfvolle melk', brand: 'Campina', qty: '1 l' }, { name: 'Coca-Cola Zero Sugar', brand: 'Coca-Cola', qty: '1,5 l' }]) {
    const same = M.findSame(chains, M.buildQuery(p));
    log(`- Zelfde product als ${p.name.startsWith(p.brand) ? "" : p.brand + " "}${p.name} ${p.qty}: ${same.length ? same.map((x) => `${name(x.chain || x.key || '')} ${eur(x.price != null ? x.price : (x.item || x).p)}`).join(', ') : 'nergens'}`);
  }
  log('');

  // 4. Foto's bij zoeken op naam: alleen als het precies hetzelfde product is (liever geen foto dan een verkeerde)
  let photos = 0;
  for (const t of tops) {
    let items = null, src = '', why = [];
    for (const u of S.offUrls(t.name)) { try { items = S.parseOff(await get(u.url)); src = u.src; if (items && items.length) break; } catch (e) { why.push(`${u.src}: ${e.message}`); } await sleep(1500); }
    const h = items && S.pickHit(items, { name: t.name, size: t.size });
    if (h) photos++;
    const lab = (x) => [x.brand, x.name, x.qty].filter(Boolean).join(' ');
    const o = items && oldPickHit(items, { name: t.name, size: t.size });
    log(`- Foto bij "${t.name}${t.size ? ' ' + t.size : ''}": ${h ? `ja (${lab(h)})` : 'geen precies passend product'}`);
    log(`  zoekdienst: ${items ? `${items.length} resultaten via ${src}` : 'geen antwoord'}${why.length ? ' (' + why.join('; ') + ')' : ''}; eerste: ${(items || []).slice(0, 4).map(lab).join(' | ') || '-'}; oude regel: ${o ? lab(o) : 'niets'}`);
    await sleep(6500); // zoekdienst van Open Food Facts: rustig aan
  }
  log('');

  finish(photos);
})().catch((e) => { bad('onverwachte fout: ' + e.message); finish(); });

// Ter vergelijking: de oude, lossere fotoregel (vóór december 2026)
function oldPickHit(hits, item) {
  const name = String((item && item.name) || '');
  if (!name) return null;
  const size = M.parseSize(name) || (item.size ? M.parseSize(item.size) : null);
  const toks = [...M.tokens(M.stripSize(name))].filter((t) => !M.NOISE.has(t) && !/^\d+$/.test(t));
  if (!toks.length) return null;
  const vars = (ts) => ts.map(M.variantOf).filter(Boolean).sort().join(',');
  const iv = vars(toks);
  let best = null, bs = 0;
  for (const h of hits || []) {
    if (!h || !(h.img || h.code)) continue;
    const ht = [...M.tokens(M.stripSize(`${h.brand || ''} ${h.name || ''}`))];
    if (vars(ht) !== iv) continue;
    const hs = new Set(ht), cov = toks.filter((t) => hs.has(t)).length / toks.length;
    if (cov < 0.8) continue;
    if (size) { const hz = M.parseSize(h.qty || ''); if (!hz || M.sizeCompare(size, hz) !== 'same') continue; }
    if (cov > bs || (cov === bs && best && !best.img && h.img)) { bs = cov; best = h; }
  }
  return best;
}

function finish(photos) {
  log('');
  log(problems.length ? `Samen: ${problems.length} probleem/problemen: ${problems.join('; ')}` : `Samen: prijzen in orde${photos != null ? `, ${photos} foto's gevonden` : ''}.`);
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, lines.join('\n') + '\n');
  if (problems.length) process.exitCode = 1;
}
