// Prijsscanner – eigen server (Cloudflare Worker)
// Staat tussen de app en diensten die de app niet rechtstreeks mag of kan vragen:
//  - bol (Marketing Catalog API): de geheime bol-sleutel staat hier, niet in de app;
//  - MusicBrainz (muziek): wil een eigen User-Agent met contactadres, dat kan een browser niet;
//  - UPCitemdb (overige barcodes): staat alleen verzoeken van zijn eigen website toe.
// Werkt ook zonder bol-sleutels: dan doet hij alleen muziek en UPCitemdb.
//
// Instellen in Cloudflare (Worker → Settings → Variables and Secrets), alles optioneel:
//   BOL_CLIENT_ID      Client ID uit je bol-partneraccount (Account → Open API)          (Secret)
//   BOL_CLIENT_SECRET  Client secret daarbij                                              (Secret)
//   BOL_SITE_ID        je site-ID uit het bol-partnerprogramma (voor de vergoeding)        (Text, optioneel)
//   BOL_LINK           óf: één partnerlink die je in je bol-account hebt gemaakt; die wordt het patroon (optioneel)
//   ALLOWED_ORIGINS    websites die deze server mogen gebruiken (standaard https://donay213-coder.github.io)
//
// Adressen:
//   /ean/<barcode>   product + prijs bij bol
//   /zoek?q=<tekst>  maximaal 6 producten met prijs
//   /status          werkt het inloggen bij bol?
//   /mb/<barcode>    MusicBrainz-uitgaven met deze barcode (antwoord van MusicBrainz ongewijzigd)
//   /upc/<barcode>   UPCitemdb (antwoord ongewijzigd; gratis 100 per dag, daarom lang bewaard)

const API = 'https://api.bol.com/marketing/catalog/v1';
const TOKEN_URL = 'https://login.bol.com/token?grant_type=client_credentials';
const DEFAULT_ORIGINS = 'https://donay213-coder.github.io';
const DEFAULT_TTL = 600; // bol zegt niets over bewaren: 10 minuten
const UA = 'Prijsscanner/1.0 ( https://donay213-coder.github.io/Product-scanner/ )'; // MusicBrainz wil weten wie er vraagt
const DAY = 86400;
const hasBol = (env) => !!(env.BOL_CLIENT_ID && env.BOL_CLIENT_SECRET);

let token = null, tokenUntil = 0;

const origins = (env) => String(env.ALLOWED_ORIGINS || DEFAULT_ORIGINS).split(',').map((s) => s.trim().replace(/\/$/, '')).filter(Boolean);
const cors = (origin) => ({ 'access-control-allow-origin': origin, 'access-control-allow-methods': 'GET, OPTIONS', 'access-control-max-age': '86400', vary: 'Origin' });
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
  return { ean: String(p.ean || ''), name: String(p.title || ''), price, url: partnerLink(env, p.url, p.title), img: (p.image && p.image.url) || '' };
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
  if (s.length === 14 && s[0] === '0') return s.slice(1);
  return '';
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

export default {
  async fetch(request, env = {}, ctx = { waitUntil() {} }) {
    const origin = (request.headers.get('origin') || '').replace(/\/$/, '');
    if (!origin || !origins(env).includes(origin)) return json({ error: 'niet toegestaan' }, 403, null);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(origin) });
    if (request.method !== 'GET') return json({ error: 'alleen GET' }, 405, origin);
    const u = new URL(request.url);
    try {
      let m;
      if (u.pathname === '/status') {
        try { await getToken(env); return json({ ok: true, bol: true, partnerlink: !!(env.BOL_SITE_ID || env.BOL_LINK) }, 200, origin, { 'cache-control': 'no-store' }); }
        catch (e) { return json({ ok: false, bol: hasBol(env), error: e.message }, 200, origin, { 'cache-control': 'no-store' }); }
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
