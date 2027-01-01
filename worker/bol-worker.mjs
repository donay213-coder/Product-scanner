// Prijsscanner – eigen server (Cloudflare Worker)
// Staat tussen de app en diensten die de app niet rechtstreeks mag of kan vragen:
//  - bol (Marketing Catalog API): de geheime bol-sleutel staat hier, niet in de app;
//  - MusicBrainz (muziek): wil een eigen User-Agent met contactadres, dat kan een browser niet;
//  - UPCitemdb (overige barcodes): staat alleen verzoeken van zijn eigen website toe;
//  - eBay (Browse API): zoeken op eBay Nederland, Duitsland en België; de eBay-sleutel staat hier, niet in de app;
//  - PrijsProfeet (aanbiedingen van supermarkten): staat geen verzoeken vanuit een andere website toe.
// Werkt ook zonder bol- of eBay-sleutels: dan doet hij wat wel kan.
//
// Instellen in Cloudflare (Worker → Settings → Variables and Secrets), alles optioneel:
//   BOL_CLIENT_ID      Client ID uit je bol-partneraccount (Account → Open API)          (Secret)
//   BOL_CLIENT_SECRET  Client secret daarbij                                              (Secret)
//   BOL_SITE_ID        je site-ID uit het bol-partnerprogramma (voor de vergoeding)        (Text, optioneel)
//   BOL_LINK           óf: één partnerlink die je in je bol-account hebt gemaakt; die wordt het patroon (optioneel)
//   EBAY_CLIENT_ID     App ID (Client ID) van je Production-keyset op developer.ebay.com   (Secret)
//   EBAY_CLIENT_SECRET Cert ID (Client Secret) daarbij                                    (Secret)
//   EBAY_CAMPAIGN_ID   campagne-ID uit eBay Partner Network (voor de vergoeding)          (Text, optioneel)
//   EBAY_MARKETS       welke eBay-landen (standaard EBAY_NL,EBAY_DE,EBAY_BE; alleen euro-landen)  (Text, optioneel)
//   PRIJSPROFEET_KEY   gratis sleutel van prijsprofeet.nl/api; werkt ook zonder, met een lagere limiet (Secret, optioneel)
//   ALLOWED_ORIGINS    websites die deze server mogen gebruiken (standaard https://donay213-coder.github.io)
//   LIJSTEN            opslagvakken (Durable Object, class Lijst) voor samen-lijstjes; staat in wrangler.jsonc, Cloudflare maakt ze zelf
//   LISTS of OPSLAG    KV-opslag (Storage & Databases → KV): gedeelde kassabonprijzen, en samen-lijstjes als LIJSTEN er niet is (optioneel)
//
// Adressen:
//   /ean/<barcode>   product + prijs bij bol
//   /zoek?q=<tekst>  maximaal 6 producten met prijs
//   /status          werkt het inloggen bij bol?
//   /mb/<barcode>    MusicBrainz-uitgaven met deze barcode (antwoord van MusicBrainz ongewijzigd)
//   /upc/<barcode>   UPCitemdb (antwoord ongewijzigd; gratis 100 per dag, daarom lang bewaard)
//   /ebay?q=<tekst>  eBay-aanbiedingen (Kopen-direct) in euro: prijs, verzendkosten, nieuw of gebruikt
//   /acties?q=<tekst> aanbiedingen van deze week bij supermarkten (PrijsProfeet), 6 uur bewaard
//   /lijst           POST: nieuw samen-lijstje; /lijst/<id> GET ophalen, PUT bijwerken (met versie), DELETE stoppen voor iedereen

const API = 'https://api.bol.com/marketing/catalog/v1';
const TOKEN_URL = 'https://login.bol.com/token?grant_type=client_credentials';
const DEFAULT_ORIGINS = 'https://donay213-coder.github.io';
const DEFAULT_TTL = 600; // bol zegt niets over bewaren: 10 minuten
const UA = 'Prijsscanner/1.0 ( https://donay213-coder.github.io/Product-scanner/ )'; // MusicBrainz wil weten wie er vraagt
const DAY = 86400;
const hasBol = (env) => !!(env.BOL_CLIENT_ID && env.BOL_CLIENT_SECRET);

let token = null, tokenUntil = 0;

const origins = (env) => String(env.ALLOWED_ORIGINS || DEFAULT_ORIGINS).split(',').map((s) => s.trim().replace(/\/$/, '')).filter(Boolean);
const cors = (origin) => ({ 'access-control-allow-origin': origin, 'access-control-allow-methods': 'GET, POST, PUT, DELETE, OPTIONS', 'access-control-allow-headers': 'content-type', 'access-control-max-age': '86400', vary: 'Origin' });
function json(body, status, origin, extra = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': status === 200 ? 'max-age=300' : 'no-store', ...(origin ? cors(origin) : {}), ...extra },
  });
}

async function getToken(env) {
  if (!env.BOL_CLIENT_ID || !env.BOL_CLIENT_SECRET) throw new Fail('BOL_CLIENT_ID en BOL_CLIENT_SECRET zijn nog niet ingesteld', 500);
  if (token && Date.now() < tokenUntil) return token;
  let r;
  try {
    r = await fetch(TOKEN_URL, {
      method: 'POST',
      headers: { authorization: 'Basic ' + btoa(env.BOL_CLIENT_ID + ':' + env.BOL_CLIENT_SECRET), accept: 'application/json', 'content-length': '0' },
    });
  } catch (e) { throw new Fail('inloggen bij bol lukt niet (geen verbinding)'); }
  const j = r.ok ? await r.json().catch(() => null) : null;
  if (!j || !j.access_token) throw new Fail('inloggen bij bol mislukt: controleer BOL_CLIENT_ID en BOL_CLIENT_SECRET');
  token = j.access_token;
  tokenUntil = Date.now() + Math.max(30, (Number(j.expires_in) || 299) - 30) * 1000;
  return token;
}

// eBay: inloggen met client credentials (token ongeveer 2 uur geldig), zoeken per land.
const EBAY_TOKEN_URL = 'https://api.ebay.com/identity/v1/oauth2/token';
const EBAY_SEARCH = 'https://api.ebay.com/buy/browse/v1/item_summary/search';
const EBAY_LAND = { EBAY_NL: 'NL', EBAY_DE: 'DE', EBAY_BE: 'BE', EBAY_FR: 'FR', EBAY_AT: 'AT', EBAY_IT: 'IT', EBAY_ES: 'ES', EBAY_IE: 'IE' }; // euro-landen
const EBAY_TAAL = { NL: 'nl-NL', DE: 'de-DE', BE: 'nl-BE', FR: 'fr-FR', AT: 'de-AT', IT: 'it-IT', ES: 'es-ES', IE: 'en-IE' };
const hasEbay = (env) => !!(env.EBAY_CLIENT_ID && env.EBAY_CLIENT_SECRET);
const ebayMarkets = (env) => [...new Set(String(env.EBAY_MARKETS || 'EBAY_NL,EBAY_DE,EBAY_BE').split(',').map((x) => x.trim().toUpperCase()).filter((x) => EBAY_LAND[x]))].slice(0, 4);
let ebayToken = null, ebayUntil = 0;
async function getEbayToken(env) {
  if (ebayToken && Date.now() < ebayUntil) return ebayToken;
  let r;
  try {
    r = await fetch(EBAY_TOKEN_URL, {
      method: 'POST',
      headers: { authorization: 'Basic ' + btoa(env.EBAY_CLIENT_ID + ':' + env.EBAY_CLIENT_SECRET), 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json' },
      body: 'grant_type=client_credentials&scope=' + encodeURIComponent('https://api.ebay.com/oauth/api_scope'),
    });
  } catch (e) { throw new Fail('inloggen bij eBay lukt niet (geen verbinding)'); }
  const j = r.ok ? await r.json().catch(() => null) : null;
  if (!j || !j.access_token) throw new Fail('inloggen bij eBay mislukt: controleer EBAY_CLIENT_ID en EBAY_CLIENT_SECRET');
  ebayToken = j.access_token;
  ebayUntil = Date.now() + Math.max(60, (Number(j.expires_in) || 7200) - 120) * 1000;
  return ebayToken;
}
function ebayCond(id) {
  const n = Number(id);
  if (!n) return 'onbekend';
  if (n < 2000) return 'nieuw';
  if (n < 3000) return 'gereviseerd';
  if (n === 7000) return 'voor onderdelen';
  return 'gebruikt';
}
function ebayItem(x, land) {
  const price = x && x.price && x.price.currency === 'EUR' ? Number(x.price.value) : NaN;
  if (!(price > 0) || !x.title) return null;
  const so = (x.shippingOptions || []).find((o) => o && o.shippingCost && o.shippingCost.currency === 'EUR');
  const cond = ebayCond(x.conditionId);
  return {
    id: String(x.itemId || ''), title: String(x.title), price, ship: so ? Number(so.shippingCost.value) : null, cond, used: cond !== 'nieuw',
    img: (x.image && x.image.imageUrl) || (x.thumbnailImages && x.thumbnailImages[0] && x.thumbnailImages[0].imageUrl) || '',
    url: String(x.itemAffiliateWebUrl || x.itemWebUrl || ''), country: String((x.itemLocation && x.itemLocation.country) || ''), market: land,
  };
}
async function ebaySearch(env, market, q) {
  const t = await getEbayToken(env), land = EBAY_LAND[market];
  const headers = { authorization: 'Bearer ' + t, 'X-EBAY-C-MARKETPLACE-ID': market, 'accept-language': EBAY_TAAL[land], accept: 'application/json' };
  if (env.EBAY_CAMPAIGN_ID) headers['X-EBAY-C-ENDUSERCTX'] = 'affiliateCampaignId=' + env.EBAY_CAMPAIGN_ID;
  const r = await fetch(EBAY_SEARCH + '?' + new URLSearchParams({ q, limit: '20' }).toString(), { headers });
  if (r.status === 401) ebayToken = null;
  if (!r.ok) throw new Error(String(r.status));
  const j = await r.json();
  return (Array.isArray(j.itemSummaries) ? j.itemSummaries : []).map((x) => ebayItem(x, land)).filter(Boolean);
}

class Fail extends Error { constructor(msg, status = 502) { super(msg); this.status = status; } }

async function bol(env, pathAndQuery) {
  const t = await getToken(env);
  let r;
  try {
    r = await fetch(API + pathAndQuery, { headers: { authorization: 'Bearer ' + t, accept: 'application/json', 'accept-language': 'nl' } });
  } catch (e) { throw new Fail('bol geeft geen antwoord'); }
  if (r.status === 401) { token = null; throw new Fail('bol weigert de toegang'); }
  if (r.status === 404 || r.status === 406) return { status: 404 };
  if (!r.ok) throw new Fail('bol geeft geen antwoord (' + r.status + ')');
  return { status: 200, body: await r.json(), cc: r.headers.get('cache-control') };
}

// Partnerlink: voorbeeldlink als patroon (de bol-link en naam erin vervangen), anders het bekende formaat met site-ID.
function partnerLink(env, url, name) {
  if (!url) return '';
  if (env.BOL_LINK) {
    try {
      const l = new URL(env.BOL_LINK);
      let done = false;
      for (const [k, v] of l.searchParams) {
        if (/^https?:\/\/(www\.)?bol\.com\//i.test(v)) { l.searchParams.set(k, url); done = true; }
      }
      if (done) {
        if (l.searchParams.has('name')) l.searchParams.set('name', String(name || '').slice(0, 100));
        return l.toString();
      }
    } catch (e) { /* geen geldige voorbeeldlink: val terug */ }
  }
  if (env.BOL_SITE_ID) {
    const q = new URLSearchParams({ p: '2', t: 'url', s: String(env.BOL_SITE_ID), f: 'TXL', url, name: String(name || '').slice(0, 100) });
    return 'https://partner.bol.com/click/click?' + q.toString();
  }
  return url;
}

function item(env, p) {
  const price = p && p.offer && Number(p.offer.price) > 0 ? Number(p.offer.price) : null;
  const was = price && Number(p.offer.strikethroughPrice) > price ? Number(p.offer.strikethroughPrice) : null; // doorgestreepte prijs op bol
  const o = { ean: String(p.ean || ''), name: String(p.title || ''), price, url: partnerLink(env, p.url, p.title), img: (p.image && p.image.url) || '' };
  if (was) o.was = was;
  return o;
}

function ttlOf(cc) {
  if (cc == null) return DEFAULT_TTL;
  if (/no-cache|no-store|private/i.test(cc)) return 0;
  const m = /max-age=(\d+)/i.exec(cc);
  return m ? Math.min(Number(m[1]), 86400) : DEFAULT_TTL;
}

function cleanEan(s) {
  if (!/^\d+$/.test(s)) return '';
  if (s.length === 13) return s;
  if (s.length === 12) return '0' + s;
  if (s.length === 8) return '00000' + s; // EAN-8: bol kent alleen 13 cijfers, aangevuld met nullen vooraan
  if (s.length === 14 && s[0] === '0') return s.slice(1);
  return '';
}

// Tankprijzen in Duitsland: officiële gegevens van de Markttransparenzstelle für Kraftstoffe via Tankerkönig (CC BY 4.0).
// Sleutel (TANKERKOENIG_KEY) alleen hier op de server. Voorwaarden: hooguit 1 opvraging per minuut, alleen op verzoek van de gebruiker.
const hasTank = (env) => !!env.TANKERKOENIG_KEY;
const TANK_TYPES = ['e5', 'e10', 'diesel'];
const TANK_SOURCE = 'Markttransparenzstelle für Kraftstoffe (MTS-K) via Tankerkönig';
async function tankList(env, ctx, lat, lng, type) {
  const cache = typeof caches !== 'undefined' && caches && caches.default;
  const lastReq = new Request('https://cache.prijsscanner/tank-last');
  if (cache && (await cache.match(lastReq))) return { body: { error: 'Even wachten: de tankprijzen mogen hooguit één keer per minuut opgevraagd worden. Probeer het over een minuut opnieuw.' }, status: 429, ttl: 0 };
  if (cache) ctx.waitUntil(cache.put(lastReq, new Response('1', { headers: { 'cache-control': 'max-age=60' } })));
  const q = new URLSearchParams({ lat: String(lat), lng: String(lng), rad: '5', sort: 'price', type, apikey: env.TANKERKOENIG_KEY });
  const r = await fetch('https://creativecommons.tankerkoenig.de/json/list.php?' + q, { headers: { accept: 'application/json' } });
  let j = null;
  try { j = await r.json(); } catch (e) { /* onleesbaar */ }
  const scrub = (m) => String(m || '').split(env.TANKERKOENIG_KEY).join('…').replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, '…');
  if (!r.ok || !j || !j.ok) throw new Fail('Tankerkönig: ' + (scrub(j && j.message) || 'geen antwoord (' + r.status + ')'), 502);
  const stations = (j.stations || []).map((x) => ({
    name: String(x.name || ''), brand: String(x.brand || ''), address: [[x.street, x.houseNumber].filter(Boolean).join(' '), [x.postCode, x.place].filter(Boolean).join(' ')].filter(Boolean).join(', '),
    dist: typeof x.dist === 'number' ? x.dist : null, price: typeof x.price === 'number' && x.price > 0 ? x.price : null, open: x.isOpen !== false, lat: x.lat, lng: x.lng,
  }));
  return { body: { stations, type, source: TANK_SOURCE, license: 'CC BY 4.0', link: 'https://www.tankerkoenig.de' }, status: 200, ttl: 300 };
}

// Aanbiedingen van PrijsProfeet. Werkt zonder sleutel. Voorwaarden: alleen opvragen waar iemand naar kijkt, hooguit 24 uur bewaren,
// niet als eigen gegevensbron aanbieden (daarom alleen voor onze eigen app, zie ALLOWED_ORIGINS), en in de app de bron met link tonen.
const PP_SEARCH = 'https://www.prijsprofeet.nl/api/v1/search';
const PP_TTL = 6 * 3600;
// g: de gewone prijs (zonder korting) bij Albert Heijn en Jumbo, ook van aanbiedingen die nog komen: daar loopt KoopWizer achter.
// Het artikel uit de link, net als artOf in lib/koopwizer.js (een test bewaakt dat).
const ppArt = (r, url) => {
  const u = String(url || '').split(/[?#]/)[0], m = r === 'jumbo' ? /\/producten\/.*-(\d+[a-z]+)\/?$/i.exec(u) : r === 'albert_heijn' ? /\/(wi\d+)(?:\/|$)/i.exec(u) : null;
  return m ? (r === 'jumbo' ? 'jumbo|' + m[1].toUpperCase() : 'ah|' + m[1].toLowerCase()) : '';
};
async function ppSearch(env, q) {
  const qs = new URLSearchParams({ q, page_size: '100' }); // eerst wat nu loopt, daarna wat nog komt
  let r;
  try {
    r = await fetch(PP_SEARCH + '?' + qs, { headers: { accept: 'application/json', 'user-agent': 'boodschappen-app/1.0', ...(env.PRIJSPROFEET_KEY ? { 'x-api-key': env.PRIJSPROFEET_KEY } : {}) }, signal: AbortSignal.timeout(6000) });
  } catch (e) { throw new Fail('PrijsProfeet geeft geen antwoord'); }
  if (r.status === 429) return { body: { error: 'PrijsProfeet: even te veel vragen' }, status: 429, ttl: 0 };
  if (!r.ok) throw new Fail('PrijsProfeet geeft een fout (' + r.status + ')');
  const j = await r.json().catch(() => null);
  if (!j || !Array.isArray(j.results)) throw new Fail('PrijsProfeet: antwoord onleesbaar');
  const s = (v, n) => (v == null || v === '' ? undefined : String(v).slice(0, n)), num = (v) => (typeof v === 'number' && v > 0 ? v : undefined);
  const items = j.results.filter((x) => x && x.name && x.retailer && (!x.promotion_status || x.promotion_status === 'active') && (!x.currency || x.currency === 'EUR')).slice(0, 50).map((x) => ({
    r: s(x.retailer, 30), n: s(x.name, 160), b: s(x.brand, 60), q: s(x.quantity, 40), e: s(x.ean, 14), p: num(x.price), o: num(x.original_price),
    d: Array.isArray(x.promotional_keywords) && x.promotional_keywords.length ? x.promotional_keywords.slice(0, 3).map((k) => s(k, 60)) : undefined,
    t: s(x.promotion_type, 20), mq: num(x.multi_buy_quantity), mp: num(x.multi_buy_price), lp: num(x.loyalty_price), l: s(x.loyalty_program, 30), c: s(x.card_required, 30),
    f: s(x.valid_from, 10), u: s(x.valid_until, 10), ue: x.valid_until_estimated === true || undefined, s: x.in_store_only === true || undefined, on: x.online_only === true || undefined, url: s(x.product_url, 300),
  }));
  const g = {};
  for (const x of j.results) { const k = x && (!x.currency || x.currency === 'EUR') && ppArt(x.retailer, x.product_url), p = num(x && x.original_price); if (k && p && !(x.price > p)) g[k] = p; }
  return { body: { items, ...(Object.keys(g).length ? { g } : {}), source: 'PrijsProfeet', link: 'https://www.prijsprofeet.nl' }, status: 200, ttl: PP_TTL };
}

async function withCache(ctx, key, origin, build) {
  const cache = typeof caches !== 'undefined' && caches && caches.default;
  const req = new Request('https://cache.prijsscanner/' + key);
  if (cache) {
    const hit = await cache.match(req);
    if (hit) {
      const res = new Response(hit.body, hit);
      for (const [k, v] of Object.entries(cors(origin))) res.headers.set(k, v);
      return res;
    }
  }
  const { body, status, ttl } = await build();
  const res = json(body, status, origin);
  if (cache && status === 200 && ttl > 0) {
    const copy = new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'max-age=' + ttl } });
    ctx.waitUntil(cache.put(req, copy));
  }
  return res;
}

// ---------- Samen-lijstje ----------
// Wie de link heeft (een willekeurige id van 128 bits), kan het lijstje zien en wijzigen. Geen accounts; een naam invullen hoeft niet.
// Alleen de velden die de app nodig heeft worden bewaard; 90 dagen na de laatste wijziging verdwijnt het lijstje vanzelf.
// Elk lijstje heeft een eigen opslagvak (Durable Object, class Lijst hieronder) dat verzoeken één voor één afhandelt: slaan tien
// telefoons op hetzelfde moment iets op, dan krijgt er één gelijk en de rest de nieuwste stand om mee samen te voegen.
// Zonder de koppeling LIJSTEN (code met de hand geplakt) wordt de oude KV-opslag gebruikt; daar kan tegelijk opslaan elkaar overschrijven,
// de app merkt dat en stuurt opnieuw. Lijstjes die nog in KV staan, worden bij het eerste gebruik overgenomen.
const LIST_TTL = 90 * DAY, MAX_ITEMS = 300, MAX_BODY = 96 * 1024, LIST_BODY = 512 * 1024;
const listId = () => { const b = new Uint8Array(16); crypto.getRandomValues(b); return btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const cut = (s, n) => String(s == null ? '' : s).slice(0, n);
const time = (t) => { const n = Math.floor(Number(t)); return n > 0 && Number.isFinite(n) ? n : 0; };
const byText = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
function cleanPrices(pm) {
  const ok = Object.entries(pm && typeof pm === 'object' ? pm : {}).filter(([s, p]) => s && typeof p === 'number' && p >= 0.005 && p < 10000).map(([s, p]) => [cut(s, 40), Math.round(p * 100) / 100]);
  return Object.fromEntries(ok.sort((a, b) => a[1] - b[1] || byText(a[0], b[0])).slice(0, 20));
}
// Precies zo klein als de app het maakt (zie fields in lib/sync.js; een test bewaakt dat). "price" is van oudere versies van de app.
function cleanItem(x) {
  const o = { id: cut(x.id, 40), name: cut(x.name, 120), qty: Math.max(1, Math.min(999, Math.round(Number(x.qty) || 1))), done: !!x.done, su: time(x.su) };
  if (x.ean) o.ean = cut(x.ean, 14);
  if (x.q) o.q = cut(x.q, 160);
  if (typeof x.price === 'number' && x.price > 0 && x.price < 10000) o.price = Math.round(x.price * 100) / 100;
  if (typeof x.img === 'string' && /^https:\/\//.test(x.img) && x.img.length <= 300) o.img = x.img;
  if (x.pin) o.pin = cut(x.pin, 40);
  if (o.done) { if (x.dw) o.dw = cut(x.dw, 20); if (x.dk) o.dk = cut(x.dk, 12); if (x.bon) o.bon = true; }
  if (x.ck) { o.ck = cut(x.ck, 12); if (x.cw) o.cw = cut(x.cw, 20); if (x.cs) o.cs = cut(x.cs, 40); }
  for (const t of ['du', 'cu', 'pu']) if (time(x[t])) o[t] = time(x[t]);
  const pm = cleanPrices(x.pm);
  if (Object.keys(pm).length) o.pm = pm;
  return o;
}
function cleanList(b) {
  const items = (Array.isArray(b.items) ? b.items : []).filter((x) => x && typeof x === 'object' && x.id && x.name).slice(0, MAX_ITEMS).map(cleanItem);
  const tomb = Object.entries(b.tomb && typeof b.tomb === 'object' ? b.tomb : {}).filter(([k, v]) => k && time(v)).map(([k, v]) => [cut(k, 40), time(v)])
    .sort((x, y) => y[1] - x[1] || byText(x[0], y[0])).slice(0, 1000);
  // shop: oudere versies van de app hielden een lijstje per winkel bij en lezen dit als titel
  return { ...(b.name ? { name: cut(b.name, 40) } : {}), shop: cut(b.shop || b.name, 60), n: [1, 2, 3].includes(b.n) ? b.n : 0, mu: time(b.mu), items, tomb: Object.fromEntries(tomb) };
}

// Eén lijstje. Alles tussen lezen en onthouden gebeurt in één stap (handle), dus twee verzoeken kunnen elkaar niet overschrijven.
export class Lijst {
  constructor(state) { this.state = state; this.doc = null; this.ready = null; }
  open() {
    this.ready = this.ready || this.state.storage.get('doc').then((d) => { this.doc = d || null; }, (e) => { this.ready = null; throw e; });
    return this.ready;
  }
  handle({ op, base, doc }) {
    const cur = this.doc;
    if (op === 'neem' && !cur) { this.doc = doc; return { save: true, doc }; } // nieuw, of overgenomen uit de oude opslag
    if (op === 'weg') { this.doc = { weg: true, t: Date.now() }; return { save: true }; } // onthouden: een oude kopie mag niet terugkomen
    if (!cur) return { none: true };
    if (cur.weg) return { gone: true };
    if (op !== 'zet') return { doc: cur };
    if (base !== cur.v) return { late: cur };
    this.doc = { ...doc, v: cur.v + 1, t: Date.now() };
    return { save: true, v: this.doc.v };
  }
  async fetch(request) {
    const b = await request.json();
    await this.open();
    const { save, ...out } = this.handle(b);
    if (save) {
      try { await Promise.all([this.state.storage.put('doc', this.doc), this.state.storage.setAlarm(Date.now() + LIST_TTL * 1000)]); }
      catch (e) { this.ready = null; throw e; } // niet bewaard: de volgende keer opnieuw lezen
    }
    return new Response(JSON.stringify(out), { headers: { 'content-type': 'application/json' } });
  }
  async alarm() { this.doc = null; await this.state.storage.deleteAll(); }
}

// Dezelfde vier handelingen op beide soorten opslag.
function listStore(env) {
  const kv = env.LISTS, key = (id) => 'l:' + id;
  if (!env.LIJSTEN) {
    if (!kv) return null;
    const save = (id, doc) => kv.put(key(id), JSON.stringify(doc), { expirationTtl: LIST_TTL });
    const get = (id) => kv.get(key(id), 'json');
    return {
      get, make: save, remove: (id) => kv.delete(key(id)),
      async set(id, base, clean) {
        const cur = await get(id);
        if (!cur) return {};
        if (base !== cur.v) return { late: cur };
        const doc = { ...clean, v: cur.v + 1, t: Date.now() };
        await save(id, doc);
        return { v: doc.v };
      },
    };
  }
  const ask = async (id, body) => {
    const r = await env.LIJSTEN.get(env.LIJSTEN.idFromName(id)).fetch('https://lijst/', { method: 'POST', body: JSON.stringify(body) });
    if (!r.ok) throw new Fail('de opslag geeft een fout (' + r.status + ')');
    return r.json();
  };
  const withOld = async (id, body) => {
    const r = await ask(id, body);
    const old = r.none && kv ? await kv.get(key(id), 'json') : null;
    if (!old) return r;
    await ask(id, { op: 'neem', doc: old });
    return ask(id, body);
  };
  return {
    get: async (id) => (await withOld(id, { op: 'haal' })).doc || null,
    make: (id, doc) => ask(id, { op: 'neem', doc }),
    set: (id, base, doc) => withOld(id, { op: 'zet', base, doc }),
    remove: async (id) => { await ask(id, { op: 'weg' }); if (kv) await kv.delete(key(id)); },
  };
}

async function listRoute(request, env, u, origin) {
  const nostore = { 'cache-control': 'no-store' }, box = listStore(env);
  if (!box) return json({ error: 'samen bijhouden staat niet aan op deze server', disabled: true }, 503, origin, nostore);
  const m = /^\/lijst(?:\/([^/]+))?$/.exec(u.pathname), id = m && m[1];
  if (!m || (id != null && !/^[A-Za-z0-9_-]{22}$/.test(id))) return json({ error: 'ongeldig adres' }, 400, origin, nostore);
  const method = request.method, gone = () => json({ error: 'lijstje niet gevonden (of verlopen)' }, 404, origin, nostore);
  if (!(id == null ? method === 'POST' : ['GET', 'PUT', 'DELETE'].includes(method))) return json({ error: 'niet toegestaan' }, 405, origin, nostore);
  if (method === 'GET') { const cur = await box.get(id); return cur ? json(cur, 200, origin, nostore) : gone(); }
  if (method === 'DELETE') { await box.remove(id); return json({ ok: true }, 200, origin, nostore); } // nieuwe link gemaakt: de oude stopt voor iedereen
  const text = await request.text();
  if (text.length > LIST_BODY) return json({ error: 'te groot' }, 413, origin, nostore);
  let b; try { b = JSON.parse(text); } catch (e) { b = null; }
  if (!b || typeof b !== 'object' || Array.isArray(b)) return json({ error: 'ongeldige inhoud' }, 400, origin, nostore);
  const clean = cleanList(b);
  if (method === 'POST') {
    const nid = listId();
    await box.make(nid, { ...clean, v: 1, t: Date.now() });
    return json({ id: nid, v: 1 }, 200, origin, nostore);
  }
  const r = await box.set(id, Number(b.base), clean);
  if (r.v) return json({ v: r.v }, 200, origin, nostore);
  return r.late ? json(r.late, 409, origin, nostore) : gone(); // iemand anders was eerder: app voegt samen en probeert opnieuw
}

// ---- Kassabonprijzen delen (zonder account) ----
// Wie een kassabon opslaat, kan de prijzen anoniem delen: winkel, productnaam, barcode (als bekend) en prijs per stuk.
// Geen foto, geen naam, geen IP-adres: alleen een teller per verbinding per dag (gehasht, vervalt binnen een dag) tegen misbruik.
// Per winkel en product de laatste 3 prijzen van de afgelopen 30 dagen; de app toont de middelste. Alles in één sleutel ("p:all").
const PRICE_SHOPS = ['Albert Heijn', 'AH', 'Jumbo', 'Lidl', 'Aldi', 'Plus', 'Dirk', 'Spar', 'Coop', 'Vomar', 'Hoogvliet', 'DekaMarkt', 'Poiesz', 'Nettorama',
  'Jan Linders', 'Boni', 'Ekoplaza', 'Picnic', 'Kruidvat', 'Etos', 'Action', 'Hema', 'REWE', 'EDEKA', 'Kaufland', 'Penny', 'Netto', 'Aldi Süd', 'Aldi Nord', 'dm', 'Rossmann'];
const SHOP_OF = new Map(PRICE_SHOPS.map((x) => [x.toLowerCase(), x === 'AH' ? 'Albert Heijn' : x]));
const PRICE_DAYS = 30, PRICE_MAX = 6000, BON_MAX = 80, BONS_PER_DAY = 5;
const DMS = 864e5, dayNo = (t) => Math.floor(t / DMS); // dagnummer (DAY is in seconden)
const pkey = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const median = (a) => { const b = [...a].sort((x, y) => x - y); return b[Math.floor((b.length - 1) / 2)]; };
async function hashKey(s) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(d)].slice(0, 12).map((b) => b.toString(16).padStart(2, '0')).join('');
}
async function priceRoute(request, env, origin) {
  const nostore = { 'cache-control': 'no-store' }, kv = env.PRICES || env.LISTS;
  if (!kv) return json({ error: 'prijzen delen staat niet aan op deze server', disabled: true }, 503, origin, nostore);
  const now = Date.now(), today = dayNo(now);
  if (request.method === 'GET') {
    const doc = (await kv.get('p:all', 'json')) || { items: {} };
    const items = [];
    for (const e of Object.values(doc.items || {})) {
      const r = (e.r || []).filter(([, d]) => today - d < PRICE_DAYS);
      if (!r.length) continue;
      const last = Math.max(...r.map(([, d]) => d));
      items.push({ s: e.s, n: e.n, ...(e.e ? { e: e.e } : {}), p: median(r.map(([p]) => p)), c: r.length, d: new Date(last * DMS).toISOString().slice(0, 10) });
    }
    return json({ items }, 200, origin, { 'cache-control': 'public, max-age=600' });
  }
  if (request.method !== 'POST') return json({ error: 'niet toegestaan' }, 405, origin, nostore);
  const text = await request.text();
  if (text.length > MAX_BODY) return json({ error: 'te groot' }, 413, origin, nostore);
  let b; try { b = JSON.parse(text); } catch (e) { return json({ error: 'ongeldige gegevens' }, 400, origin, nostore); }
  const shop = SHOP_OF.get(String((b && b.shop) || '').trim().toLowerCase());
  if (!shop) return json({ error: 'onbekende winkel' }, 400, origin, nostore);
  const dt = Date.parse(String(b.date || '') + 'T12:00:00Z');
  if (!Number.isFinite(dt) || dayNo(dt) > today || today - dayNo(dt) >= PRICE_DAYS) return json({ error: 'datum van de bon: niet ouder dan 30 dagen' }, 400, origin, nostore);
  const rows = (Array.isArray(b.items) ? b.items : []).slice(0, BON_MAX).map((x) => ({
    n: String((x && x.n) || '').replace(/\s+/g, ' ').trim(), e: /^\d{8,14}$/.test(String((x && x.e) || '')) ? String(x.e) : '', p: Math.round(Number(x && x.p) * 100) / 100,
  })).filter((x) => x.n.length >= 3 && x.n.length <= 80 && x.p >= 0.05 && x.p <= 500);
  if (!rows.length) return json({ error: 'geen geldige prijzen' }, 400, origin, nostore);
  // tegen misbruik: maximaal 5 bonnen per dag per verbinding; alleen een gehashte teller, die binnen een dag vervalt
  const ip = request.headers.get('cf-connecting-ip') || '';
  if (ip) {
    const rk = 'rl:' + (await hashKey(today + '|' + ip + '|' + (env.ALLOWED_ORIGINS || 'prijsscanner')));
    const cnt = Number(await kv.get(rk)) || 0;
    if (cnt >= BONS_PER_DAY) return json({ error: 'vandaag al genoeg bonnen gedeeld, dank je wel' }, 429, origin, nostore);
    await kv.put(rk, String(cnt + 1), { expirationTtl: DAY });
  }
  const doc = (await kv.get('p:all', 'json')) || { items: {} };
  doc.items = doc.items || {};
  const d = dayNo(dt);
  for (const x of rows) {
    const k = shop + '|' + (x.e || pkey(x.n)), e = doc.items[k] || { s: shop, n: x.n, ...(x.e ? { e: x.e } : {}), r: [] };
    e.n = x.n; e.r = [...(e.r || []).filter(([, dd]) => today - dd < PRICE_DAYS), [x.p, d]].slice(-3);
    doc.items[k] = e;
  }
  // niet onbeperkt groeien: oude prijzen weg, en bij te veel de minst recente producten
  let all = Object.entries(doc.items).filter(([, e]) => e.r.some(([, dd]) => today - dd < PRICE_DAYS));
  if (all.length > PRICE_MAX) all = all.sort((a, b) => Math.max(...b[1].r.map((r) => r[1])) - Math.max(...a[1].r.map((r) => r[1]))).slice(0, PRICE_MAX);
  doc.items = Object.fromEntries(all);
  await kv.put('p:all', JSON.stringify(doc));
  return json({ ok: true, n: rows.length }, 200, origin, nostore);
}

export default {
  tools: { json, cors, origins, ppSearch }, // voor melding.mjs
  async fetch(request, env = {}, ctx = { waitUntil() {} }) {
    if (env.OPSLAG && !env.LISTS) env = { ...env, LISTS: env.OPSLAG }; // opslag uit wrangler.jsonc
    const origin = (request.headers.get('origin') || '').replace(/\/$/, '');
    if (!origin || !origins(env).includes(origin)) return json({ error: 'niet toegestaan' }, 403, null);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(origin) });
    const u = new URL(request.url);
    if (u.pathname === '/lijst' || u.pathname.startsWith('/lijst/')) {
      try { return await listRoute(request, env, u, origin); }
      catch (e) { return json({ error: 'de opslag is nu niet bereikbaar' }, 502, origin); } // de app houdt de wijziging vast en probeert het later opnieuw
    }
    if (u.pathname === '/prijzen') return await priceRoute(request, env, origin);
    if (request.method !== 'GET') return json({ error: 'alleen GET' }, 405, origin);
    try {
      let m;
      if (u.pathname === '/status') {
        let out;
        try { await getToken(env); out = { ok: true, bol: true, partnerlink: !!(env.BOL_SITE_ID || env.BOL_LINK) }; }
        catch (e) { out = { ok: false, bol: hasBol(env), error: e.message }; }
        out.ebay = false;
        if (hasEbay(env)) { try { await getEbayToken(env); out.ebay = true; } catch (e) { out.ebayError = e.message; } }
        out.tank = hasTank(env); // zonder opvraging: de bron staat maar 1 verzoek per minuut toe
        out.lists = !!(env.LIJSTEN || env.LISTS);
        out.live = !!env.LIJSTEN; // elk samen-lijstje een eigen opslagvak
        out.prices = !!(env.PRICES || env.LISTS); // kassabonprijzen delen
        if (env.MELDINGEN) out.melding = true; // meldingen bij aanbiedingen (worker/melding.mjs)
        return json(out, 200, origin, { 'cache-control': 'no-store' });
      }
      if (u.pathname === '/tank') {
        const lat = Number(u.searchParams.get('lat')), lng = Number(u.searchParams.get('lng')), type = String(u.searchParams.get('type') || '');
        if (!TANK_TYPES.includes(type)) return json({ error: 'soort brandstof: e5, e10 of diesel' }, 400, origin);
        if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < 47.2 || lat > 55.1 || lng < 5.8 || lng > 15.1) return json({ error: 'alleen tankstations in Duitsland' }, 400, origin);
        if (!hasTank(env)) return json({ stations: [], disabled: true }, 200, origin);
        const la = Number(lat.toFixed(2)), ln = Number(lng.toFixed(2)); // ~1 km: genoeg voor "bij mij in de buurt", en beter voor je privacy
        return await withCache(ctx, `tank/${type}/${la}/${ln}`, origin, () => tankList(env, ctx, la, ln, type));
      }
      if (u.pathname === '/acties') {
        const q = String(u.searchParams.get('q') || '').replace(/[*?]/g, ' ').trim().replace(/\s+/g, ' ');
        if (q.length < 2 || q.length > 100) return json({ error: 'zoekterm van 2 tot 100 tekens' }, 400, origin);
        return await withCache(ctx, 'acties/' + encodeURIComponent(q.toLowerCase()), origin, () => ppSearch(env, q));
      }
      if (u.pathname === '/ebay') {
        const q = String(u.searchParams.get('q') || '').trim().replace(/\s+/g, ' ');
        if (q.length < 2 || q.length > 80) return json({ error: 'zoekterm van 2 tot 80 tekens' }, 400, origin);
        if (!hasEbay(env)) return json({ items: [], disabled: true }, 200, origin);
        const markets = ebayMarkets(env);
        return await withCache(ctx, 'ebay/' + markets.join('+') + '/' + encodeURIComponent(q.toLowerCase()), origin, async () => {
          await getEbayToken(env);
          const got = await Promise.allSettled(markets.map((mk) => ebaySearch(env, mk, q)));
          const errors = markets.filter((mk, i) => got[i].status !== 'fulfilled').map((mk) => EBAY_LAND[mk]);
          if (errors.length === markets.length) throw new Fail('eBay geeft geen antwoord');
          const items = got.flatMap((g) => (g.status === 'fulfilled' ? g.value : []));
          return { body: { items, markets: markets.map((mk) => EBAY_LAND[mk]), errors }, status: 200, ttl: errors.length ? 60 : DEFAULT_TTL };
        });
      }
      if ((m = /^\/(mb|upc)\/([^/]+)$/.exec(u.pathname))) {
        const kind = m[1], code = m[2];
        if (!/^\d{8,14}$/.test(code)) return json({ error: 'ongeldige barcode' }, 400, origin);
        return await withCache(ctx, kind + '/' + code, origin, async () => {
          const url = kind === 'mb'
            ? `https://musicbrainz.org/ws/2/release/?query=barcode:${code}&fmt=json&limit=5`
            : `https://api.upcitemdb.com/prod/trial/lookup?upc=${code}`;
          let r;
          try { r = await fetch(url, { headers: { 'user-agent': UA, accept: 'application/json' } }); }
          catch (e) { throw new Fail((kind === 'mb' ? 'MusicBrainz' : 'UPCitemdb') + ' geeft geen antwoord'); }
          if (kind === 'upc' && r.status === 429) return { body: { error: 'UPCitemdb-limiet bereikt (100 per dag)' }, status: 429, ttl: 0 };
          if (!r.ok) throw new Fail((kind === 'mb' ? 'MusicBrainz' : 'UPCitemdb') + ' is druk of geeft een fout (' + r.status + ')');
          const body = await r.json();
          const found = kind === 'mb' ? Array.isArray(body.releases) && body.releases.length > 0 : Array.isArray(body.items) && body.items.length > 0;
          return { body, status: 200, ttl: found ? 30 * DAY : (kind === 'mb' ? DAY : 7 * DAY) };
        });
      }
      if ((m = /^\/ean\/([^/]+)$/.exec(u.pathname)) && !hasBol(env)) return json({ found: false, disabled: true }, 404, origin);
      if (u.pathname === '/zoek' && !hasBol(env)) return json({ items: [], disabled: true }, 200, origin);
      if ((m = /^\/ean\/([^/]+)$/.exec(u.pathname))) {
        const ean = cleanEan(m[1]);
        if (!ean) return json({ error: 'ongeldige barcode' }, 400, origin);
        return await withCache(ctx, 'ean/' + ean, origin, async () => {
          const r = await bol(env, `/products/${ean}?country-code=NL&include-offer=true&include-image=true`);
          if (r.status === 404) return { body: { found: false }, status: 404, ttl: 0 };
          return { body: { found: true, ...item(env, r.body) }, status: 200, ttl: ttlOf(r.cc) };
        });
      }
      if (u.pathname === '/zoek') {
        const q = String(u.searchParams.get('q') || '').trim().replace(/\s+/g, ' ');
        if (q.length < 2 || q.length > 80) return json({ error: 'zoekterm van 2 tot 80 tekens' }, 400, origin);
        return await withCache(ctx, 'zoek/' + encodeURIComponent(q.toLowerCase()), origin, async () => {
          const qs = new URLSearchParams({ 'search-term': q, 'country-code': 'NL', 'page-size': '12', 'include-offer': 'true', 'include-image': 'true' });
          const r = await bol(env, '/products/search?' + qs.toString());
          const list = r.status === 200 && Array.isArray(r.body.results) ? r.body.results : [];
          const items = list.map((p) => item(env, p)).filter((x) => x.price && x.ean && x.name).slice(0, 6);
          return { body: { items }, status: 200, ttl: r.status === 200 ? ttlOf(r.cc) : 0 };
        });
      }
      return json({ error: 'onbekend adres' }, 404, origin);
    } catch (e) {
      return json({ error: e instanceof Fail ? e.message : 'er ging iets mis' }, e.status || 502, origin);
    }
  },
};
