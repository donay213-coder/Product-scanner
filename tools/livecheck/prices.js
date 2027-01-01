'use strict';
// Wekelijkse controle met echte prijzen: vraagt de prijzen op bij KoopWizer zoals de app dat doet en kijkt of zoeken,
// "zelfde product" en foto's nog werken. Draait op GitHub (workflow "Controle met echte producten").
// Geen sleutels nodig; er wordt niets opgeslagen.
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '../..');
const M = require(path.join(root, 'lib/match')), S = require(path.join(root, 'lib/search')), Shops = require(path.join(root, 'lib/shops')), K = require(path.join(root, 'lib/koopwizer'));
const UA = { 'User-Agent': 'boodschappen-app/1.0' };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const lines = [], problems = [], log = (s = '') => { console.log(s); lines.push(s); };
const bad = (s) => { problems.push(s); log('**PROBLEEM:** ' + s); };
const eur = (p) => '€ ' + Number(p).toFixed(2).replace('.', ',');
async function get(url, headers = {}) {
  for (let i = 0; ; i++) {
    const r = await fetch(url, { headers: { ...UA, ...headers } });
    if (r.status === 429 && i < 4) { await sleep(20000 * (i + 1)); continue; }
    if (!r.ok) throw new Error(String(r.status));
    return r.json();
  }
}

const staples = ['halfvolle melk 1 l', 'calvé pindakaas', 'coca cola zero 1,5 l', 'hagelslag puur', 'bananen', 'eieren 10 stuks'];

(async () => {
  log('## Controle prijzen met echte gegevens'); log('');
  // 1. KoopWizer: bereikbaar vanuit een webpagina, en prijzen van de laatste dagen
  const chains = [], name = (k) => Shops.chainInfo(k).name, offers = [];
  // Zoals in de app: bij een soort product ook de goedkoopste, of het verse product.
  async function ask(text) {
    const q = K.queryText({ q: text }), one = async (x, cheap) => { const g = K.parse(await get(K.searchUrl(x, cheap))); if (!g) throw new Error('antwoord onleesbaar'); await sleep(1500); return g.items; };
    const items = await one(q, false), more = K.second(q, items);
    if (more) items.push(...await one(more.q, more.cheap));
    K.apply(chains, items, { now: Date.now() }); offers.push(...items.flatMap((x) => x.o));
  }
  try {
    const r = await fetch(K.searchUrl('calvé pindakaas'), { headers: { ...UA, Origin: 'https://example.org' } });
    if (!r.ok) throw new Error(String(r.status));
    if (r.headers.get('access-control-allow-origin') !== '*') bad('KoopWizer staat opvragen vanuit de app niet meer toe');
    for (const q of [...staples, 'halfvolle melk', 'coca cola zero sugar', 'tomaten']) await ask(q);
  } catch (e) { bad(`KoopWizer niet bruikbaar (${e.message})`); return finish(); }
  const newest = Math.max(0, ...offers.map((o) => o.at)), shops = new Set(offers.map((o) => o.c));
  log(`- KoopWizer: ${offers.length} prijzen van ${shops.size} winkels, nieuwste van ${new Date(newest).toISOString().slice(0, 10)}`);
  log(`- Producten per winkel in deze test: ${chains.map((c) => `${name(c.key)} ${c.items.length}`).join(', ')}`);
  if (shops.size < 7) bad(`maar ${shops.size} winkels met prijzen (verwacht 7 of meer)`);
  if (Date.now() - newest > 4 * 864e5) bad(`prijzen van KoopWizer zijn ${Math.floor((Date.now() - newest) / 864e5)} dagen oud`);
  log('');

  // 2. Zoeken op naam zoals in de app: vaste boodschappen moeten bij meerdere winkels te vinden zijn
  const index = S.buildIndex(chains, name);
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
