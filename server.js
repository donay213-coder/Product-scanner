'use strict';
// Prijsscanner-server: zonder dependencies, Node 18+.
// Haalt productinfo en prijzen op bij Open Food Facts, Open Prices en KoopWizer (supermarktprijzen) en serveert de app uit ./public.

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { buildQuery, findCandidates, pickSame, groupOthers } = require('./lib/match');
const { chainInfo, links } = require('./lib/shops');
const KoopWizer = require('./lib/koopwizer');

const PORT = Number(process.env.PORT) || 3000;
const PUBLIC = path.join(__dirname, 'public');
const UA = 'boodschappen-app/1.0';

/* ---------- Supermarktprijzen: per product opgevraagd bij KoopWizer, een paar uur onthouden ---------- */
let kwDb = KoopWizer.empty();
const kwLimit = KoopWizer.limiter();
// Geeft de winkels met hun producten, of null als KoopWizer niet antwoordt.
async function superPrices(text) {
  const now = Date.now(), key = text.toLowerCase();
  if (text && !KoopWizer.asked(kwDb, key, now)) {
    if (kwLimit.take(now) > 0) return null;
    const een = KoopWizer.first(text), got = KoopWizer.parse(await getJSON(KoopWizer.searchUrl(een.q, een)));
    if (!got) return null;
    // De goedkoopste en de huismerken erbij, tegelijk; lukt dat niet, dan zonder en over vijf minuten nog eens.
    const more = await Promise.all(KoopWizer.more(text, got).map((o) => (kwLimit.take(now) > 0 ? null : getJSON(KoopWizer.searchUrl(o.q, o)).then(KoopWizer.parse).catch(() => null))));
    for (const m of more) if (m) got.items.push(...m.items.filter((x) => !got.items.some((y) => y.id === x.id))); else got.half = true;
    kwDb = KoopWizer.merge(kwDb, key, got, now);
  }
  const chains = [];
  KoopWizer.apply(chains, Object.values(kwDb.p), { now });
  return chains;
}

/* ---------- Externe bronnen ---------- */
async function getJSON(url, ms = 9000) {
  const r = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' }, signal: AbortSignal.timeout(ms) });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return r.json();
}

async function getOFF(ean) {
  const j = await getJSON(`https://world.openfoodfacts.org/api/v2/product/${ean}.json?fields=product_name,product_name_nl,brands,quantity,image_front_small_url,image_front_url,nutriscore_grade,nova_group,ecoscore_grade`);
  if (j.status !== 1 || !j.product) return null;
  const p = j.product;
  return { name: p.product_name_nl || p.product_name || '', brand: (p.brands || '').split(',')[0].trim(), qty: p.quantity || '', img: p.image_front_small_url || p.image_front_url || '', nutri: p.nutriscore_grade || '', nova: p.nova_group || '', eco: p.ecoscore_grade || '' };
}

// Voor niet-voedingsproducten; best effort, fouten zijn niet erg.
async function getUPC(ean) {
  const j = await getJSON(`https://api.upcitemdb.com/prod/trial/lookup?upc=${ean}`);
  const it = j.items && j.items[0];
  if (!it) return null;
  return { name: it.title || '', brand: it.brand || '', qty: '', img: (it.images && it.images[0]) || '', offers: it.offers || [] };
}

async function getOpenPrices(ean) {
  const j = await getJSON(`https://prices.openfoodfacts.org/api/v1/prices?product_code=${ean}&size=100&order_by=-date`);
  const seen = new Set(), out = [];
  for (const it of j.items || []) {
    if (it.price == null) continue;
    const L = it.location || {};
    let host = '';
    try { host = L.website_url ? new URL(L.website_url).hostname : ''; } catch (e) { /* ongeldige url */ }
    const shop = L.osm_name || host || 'Onbekende winkel';
    const place = [L.osm_address_city, L.osm_address_country].filter(Boolean).join(', ');
    const key = shop + '|' + place;
    if (seen.has(key)) continue; // nieuwste per locatie
    seen.add(key);
    out.push({ source: 'Open Prices', shop, place, price: Number(it.price), cur: it.currency || 'EUR', date: it.date || '', promo: !!it.price_is_discounted });
  }
  return out;
}

/* ---------- Lookup ---------- */
const cache = new Map();
function cacheGet(k) { const v = cache.get(k); if (v && Date.now() - v.t < 3600e3) return v.v; cache.delete(k); return null; }
function cacheSet(k, v) { if (cache.size > 500) cache.delete(cache.keys().next().value); cache.set(k, { t: Date.now(), v }); }

async function lookup(ean, qText) {
  const ck = ean + '|' + (qText || '');
  const hit = cacheGet(ck);
  if (hit) return hit;
  const sources = {};
  const [off, op] = await Promise.allSettled([ean ? getOFF(ean) : null, ean ? getOpenPrices(ean) : []]);
  let product = off.status === 'fulfilled' ? off.value : null;
  sources.openfoodfacts = off.status === 'fulfilled' ? (product ? 'ok' : 'onbekend product') : 'niet bereikbaar';
  let upcOffers = [];
  if (!product && ean && !qText) {
    try { const u = await getUPC(ean); if (u) { product = u; upcOffers = u.offers; sources.upcitemdb = 'ok'; } else sources.upcitemdb = 'onbekend product'; }
    catch (e) { sources.upcitemdb = 'niet bereikbaar'; }
  }
  const prices = [];
  sources.openprices = !ean ? 'niet gevraagd' : op.status === 'fulfilled' ? 'ok' : 'niet bereikbaar';
  if (op.status === 'fulfilled') prices.push(...op.value);

  for (const o of upcOffers) {
    const price = Number(o.price);
    if (o.merchant && price > 0) prices.push({ source: 'Webshop', shop: String(o.merchant), place: '', price, cur: o.currency || 'USD', date: o.updated_t ? new Date(o.updated_t * 1000).toISOString().slice(0, 10) : '', promo: false, url: o.link || '' });
  }

  const q = buildQuery({ name: product && product.name, brand: product && product.brand, qty: product && product.qty, q: qText });
  let matches = [], others = null, chains = null;
  if (q.tokens.size) { try { chains = await superPrices(KoopWizer.queryText({ name: product && product.name, brand: product && product.brand, q: qText })); } catch (e) { /* niet bereikbaar */ } }
  if (chains) {
    // Alleen hetzelfde product (zelfde grootte en smaak) bij de prijzen; de rest apart, net als in de browserversie.
    const cands = findCandidates(chains, q);
    matches = pickSame(cands);
    others = groupOthers(cands, q);
    for (const m of matches) {
      const c = chainInfo(m.chain);
      prices.push({
        source: 'Supermarkt', shop: c.name, place: 'online prijs', matchedName: m.name, size: m.size, price: m.price, cur: 'EUR',
        unit: m.unit, confidence: m.confidence, score: m.score, at: m.at,
        url: m.url || (c.search ? c.search(q.text) : ''),
      });
    }
  }
  sources.supermarkten = { status: chains || !q.tokens.size ? 'ok' : 'niet bereikbaar', gevonden: matches.length };

  const text = q.text || ean;
  const result = { ean, product: product ? { name: product.name, brand: product.brand, qty: product.qty, img: product.img, nutri: product.nutri || '', nova: product.nova || '', eco: product.eco || '' } : null, query: text, prices, others, links: links(text), sources, qa: { name: product && product.name, brand: product && product.brand, qty: product && product.qty, q: qText } };
  if (sources.supermarkten.status === 'ok') cacheSet(ck, result); // geen onvolledige resultaten bewaren
  return result;
}

/* ---------- HTTP ---------- */
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.woff': 'font/woff', '.txt': 'text/plain; charset=utf-8' };
const hits = new Map();
function limited(ip) {
  const now = Date.now(), w = (hits.get(ip) || []).filter((t) => now - t < 60000);
  w.push(now); hits.set(ip, w);
  if (hits.size > 5000) hits.clear();
  return w.length > 60;
}
const send = (res, code, body, type = 'application/json; charset=utf-8', extra = {}) => {
  res.writeHead(code, { 'Content-Type': type, 'X-Content-Type-Options': 'nosniff', ...extra });
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
};

async function handle(req, res) {
  const url = new URL(req.url, 'http://x');
  if (url.pathname.startsWith('/api/')) {
    const ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
    if (limited(ip)) return send(res, 429, { error: 'Te veel verzoeken, probeer het zo opnieuw.' });
    if (url.pathname === '/api/health') return send(res, 200, { ok: true });
    if (url.pathname === '/api/lookup') {
      const ean = (url.searchParams.get('ean') || '').replace(/\D/g, '');
      const q = (url.searchParams.get('q') || '').trim().slice(0, 120);
      if (!/^\d{6,14}$/.test(ean) && !q) return send(res, 400, { error: 'Geef een geldige barcode (6 tot 14 cijfers) of zoekterm.' });
      try { return send(res, 200, await lookup(/^\d{6,14}$/.test(ean) ? ean : '', q), undefined, { 'Cache-Control': 'no-store' }); }
      catch (e) { console.error(e); return send(res, 500, { error: 'Opzoeken mislukt.' }); }
    }
    return send(res, 404, { error: 'Onbekend adres' });
  }
  // statisch
  let rel = decodeURIComponent(url.pathname);
  if (rel === '/') rel = '/index.html';
  const file = path.normalize(path.join(PUBLIC, rel));
  if (!file.startsWith(PUBLIC + path.sep)) return send(res, 403, 'Verboden', 'text/plain');
  fs.readFile(file, (err, buf) => {
    if (err) return send(res, 404, 'Niet gevonden', 'text/plain');
    const ext = path.extname(file);
    send(res, 200, buf, MIME[ext] || 'application/octet-stream', { 'Cache-Control': ext === '.html' || file.endsWith('sw.js') ? 'no-cache' : 'public, max-age=86400' });
  });
}

if (require.main === module) {
  http.createServer((req, res) => { handle(req, res).catch((e) => { console.error(e); send(res, 500, { error: 'Serverfout' }); }); })
    .listen(PORT, () => console.log(`Prijsscanner draait op http://localhost:${PORT}`));
}

module.exports = { lookup, handle };
