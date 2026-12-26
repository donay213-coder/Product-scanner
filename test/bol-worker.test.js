// De kleine bol-server (Cloudflare Worker) die tussen de app en de bol Marketing Catalog API staat.
const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const { pathToFileURL } = require('url');

const APP = 'https://donay213-coder.github.io';
const ENV = { BOL_CLIENT_ID: 'id-123', BOL_CLIENT_SECRET: 'geheim-456', BOL_SITE_ID: '1234567' };
const PRODUCT = {
  ean: '8806094955121', bolProductId: '9300000123', title: 'Samsung RB34C600ESA koelkast',
  url: 'https://www.bol.com/nl/nl/p/samsung-koelkast/9300000123/',
  image: { url: 'https://media.s-bol.com/koelkast.jpg' }, offer: { price: 629.0, deliveryDescription: 'Morgen in huis' },
};

let n = 0;
// Verse worker (eigen token-geheugen) met nagemaakte bol, cache en ctx.
async function setup({ env = ENV, bol, cache = true } = {}) {
  const w = (await import(pathToFileURL(path.join(__dirname, '../worker/bol-worker.mjs')).href + '?v=' + ++n)).default;
  const calls = [], stored = new Map(), puts = [];
  globalThis.caches = cache ? {
    default: {
      match: async (k) => { const r = stored.get(k.url || String(k)); return r ? r.clone() : undefined; },
      put: async (k, r) => { puts.push({ key: k.url || String(k), cc: r.headers.get('cache-control') }); stored.set(k.url || String(k), r.clone()); },
    },
  } : undefined;
  globalThis.fetch = async (url, init = {}) => {
    calls.push({ url: String(url), init });
    return bol(new URL(String(url)), init);
  };
  const pending = [];
  const call = async (p, { origin = APP, method = 'GET' } = {}) => {
    const headers = origin ? { Origin: origin } : {};
    const res = await w.fetch(new Request('https://bol.prijsscanner.workers.dev' + p, { method, headers }), env, { waitUntil: (x) => pending.push(x) });
    await Promise.all(pending.splice(0));
    const text = await res.text();
    return { status: res.status, headers: res.headers, text, json: text ? JSON.parse(text) : null };
  };
  return { call, calls, puts };
}
const J = (o, status = 200, headers = {}) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json', ...headers } });
function bolOk({ product = PRODUCT, search = [PRODUCT], productHeaders = {} } = {}) {
  return (u, init) => {
    if (u.host === 'login.bol.com') return J({ access_token: 'tok-' + init.method, token_type: 'Bearer', expires_in: 299 });
    if (u.pathname.endsWith('/products/search')) return J({ page: 1, totalResults: search.length, results: search });
    if (/\/products\/\d{13}$/.test(u.pathname)) return u.pathname.endsWith(product.ean) ? J(product, 200, productHeaders) : J({ title: 'Not Found', status: 404 }, 404);
    return J({}, 500);
  };
}

test('barcode: inloggen met client id/secret, product met prijs, partnerlink, alleen voor de app', async () => {
  const s = await setup({ bol: bolOk() });
  const r = await s.call('/ean/8806094955121');
  assert.strictEqual(r.status, 200);
  assert.strictEqual(r.headers.get('access-control-allow-origin'), APP);
  const tok = s.calls[0];
  assert.strictEqual(tok.url, 'https://login.bol.com/token?grant_type=client_credentials');
  assert.strictEqual(tok.init.method, 'POST');
  assert.strictEqual(new Headers(tok.init.headers).get('authorization'), 'Basic ' + Buffer.from('id-123:geheim-456').toString('base64'));
  const api = new URL(s.calls[1].url), h = new Headers(s.calls[1].init.headers);
  assert.strictEqual(api.origin + api.pathname, 'https://api.bol.com/marketing/catalog/v1/products/8806094955121');
  assert.strictEqual(api.searchParams.get('country-code'), 'NL');
  assert.strictEqual(api.searchParams.get('include-offer'), 'true');
  assert.strictEqual(h.get('authorization'), 'Bearer tok-POST');
  assert.strictEqual(h.get('accept-language'), 'nl');
  const { found, ean, name, price, img, url } = r.json;
  assert.deepStrictEqual({ found, ean, name, price, img }, { found: true, ean: '8806094955121', name: 'Samsung RB34C600ESA koelkast', price: 629, img: 'https://media.s-bol.com/koelkast.jpg' });
  const link = new URL(url);
  assert.strictEqual(link.host, 'partner.bol.com');
  assert.strictEqual(link.searchParams.get('s'), '1234567');
  assert.strictEqual(link.searchParams.get('url'), PRODUCT.url);
  assert.ok(!r.text.includes('geheim-456') && !r.text.includes('tok-POST'), 'geen geheimen in het antwoord');
});

test('token wordt hergebruikt (bol: niet bij elke vraag opnieuw inloggen)', async () => {
  const s = await setup({ bol: bolOk() });
  await s.call('/ean/8806094955121');
  await s.call('/zoek?q=koelkast');
  assert.strictEqual(s.calls.filter((c) => c.url.includes('login.bol.com')).length, 1);
});

test('andere websites krijgen niets, en bol wordt dan ook niet gevraagd', async () => {
  const s = await setup({ bol: bolOk() });
  for (const origin of ['https://evil.example', null]) {
    const r = await s.call('/ean/8806094955121', { origin });
    assert.strictEqual(r.status, 403);
  }
  assert.strictEqual(s.calls.length, 0);
});

test('preflight (OPTIONS) voor de app', async () => {
  const s = await setup({ bol: bolOk() });
  const r = await s.call('/ean/8806094955121', { method: 'OPTIONS' });
  assert.strictEqual(r.status, 204);
  assert.strictEqual(r.headers.get('access-control-allow-origin'), APP);
  assert.match(r.headers.get('access-control-allow-methods') || '', /GET/);
});

test('barcodes: 12 cijfers (UPC) wordt 13, onzin wordt geweigerd zonder bol te vragen', async () => {
  const s = await setup({ bol: bolOk({ product: { ...PRODUCT, ean: '0012345678905' } }) });
  const r = await s.call('/ean/012345678905');
  assert.strictEqual(r.status, 200);
  assert.ok(s.calls.some((c) => c.url.includes('/products/0012345678905')));
  const before = s.calls.length;
  for (const bad of ['/ean/1234', '/ean/abc', '/ean/1234567']) assert.strictEqual((await s.call(bad)).status, 400, bad);
  assert.strictEqual(s.calls.length, before);
});

test('barcodes: 8 cijfers (EAN-8) gaat als 13 cijfers naar bol (bol kent alleen 13 cijfers)', async () => {
  const s = await setup({ bol: bolOk({ product: { ...PRODUCT, ean: '0000096385074' } }) });
  const r = await s.call('/ean/96385074');
  assert.strictEqual(r.status, 200);
  assert.ok(s.calls.some((c) => c.url.includes('/products/0000096385074?')));
});

test('doorgestreepte prijs van bol komt mee als "was", alleen als die hoger is dan de prijs', async () => {
  const s = await setup({ bol: bolOk({ product: { ...PRODUCT, offer: { price: 499, strikethroughPrice: 629 } } }) });
  const r = await s.call('/ean/8806094955121');
  assert.strictEqual(r.json.price, 499);
  assert.strictEqual(r.json.was, 629);
  const t = await setup({ bol: bolOk({ product: { ...PRODUCT, offer: { price: 629, strikethroughPrice: 629 } } }) });
  assert.ok(!('was' in (await t.call('/ean/8806094955121')).json), 'gelijke prijs: geen "was"');
  const z = await setup({ bol: bolOk({ search: [{ ...PRODUCT, offer: { price: 499, strikethroughPrice: 629 } }] }) });
  assert.strictEqual((await z.call('/zoek?q=koelkast')).json.items[0].was, 629, 'ook bij zoeken');
});

test('product niet bij bol: 404 met found:false; geen aanbod: wel naam, geen prijs', async () => {
  const s = await setup({ bol: bolOk() });
  const r = await s.call('/ean/8711111111116');
  assert.strictEqual(r.status, 404);
  assert.deepStrictEqual(r.json, { found: false });
  const t = await setup({ bol: bolOk({ product: { ...PRODUCT, offer: undefined } }) });
  const r2 = await t.call('/ean/8806094955121');
  assert.strictEqual(r2.json.found, true);
  assert.strictEqual(r2.json.price, null);
});

test('zoeken: zoekterm naar bol, alleen producten met prijs, maximaal 6', async () => {
  const many = Array.from({ length: 8 }, (_, i) => ({ ...PRODUCT, ean: '880609495512' + i, title: 'Koelkast ' + i, offer: i === 2 ? undefined : { price: 500 + i } }));
  const s = await setup({ bol: bolOk({ search: many }) });
  const r = await s.call('/zoek?q=' + encodeURIComponent(' koelkast  samsung '));
  assert.strictEqual(r.status, 200);
  const api = new URL(s.calls.find((c) => c.url.includes('/search')).url);
  assert.strictEqual(api.searchParams.get('search-term'), 'koelkast samsung');
  assert.strictEqual(api.searchParams.get('country-code'), 'NL');
  assert.strictEqual(api.searchParams.get('include-offer'), 'true');
  assert.ok(r.json.items.length <= 6);
  assert.ok(r.json.items.every((x) => x.price > 0 && x.ean && x.name && x.url.startsWith('https://partner.bol.com/')));
  assert.ok(!r.json.items.some((x) => x.name === 'Koelkast 2'));
  for (const q of ['', 'a', 'x'.repeat(81)]) assert.strictEqual((await s.call('/zoek?q=' + q)).status, 400);
});

test('inloggen mislukt: nette fout zonder geheimen; status-controle zegt het ook', async () => {
  const bol = (u) => (u.host === 'login.bol.com' ? J({ error: 'invalid_client', id: 'id-123' }, 401) : J({}, 500));
  const s = await setup({ bol });
  const r = await s.call('/ean/8806094955121');
  assert.strictEqual(r.status, 502);
  assert.ok(!r.text.includes('geheim-456') && !r.text.includes('id-123'));
  const st = await s.call('/status');
  assert.strictEqual(st.json.ok, false);
  assert.match(st.json.error, /inloggen/);
  const good = await setup({ bol: bolOk() });
  const ok = await good.call('/status');
  assert.deepStrictEqual(ok.json, { ok: true, bol: true, partnerlink: true, ebay: false, tank: false, lists: false, live: false, prices: false });
});

test('geen client id/secret ingesteld: duidelijke melding, bol niet gevraagd', async () => {
  const s = await setup({ env: { BOL_SITE_ID: '1' }, bol: bolOk() });
  const st = await s.call('/status');
  assert.strictEqual(st.json.ok, false);
  assert.match(st.json.error, /BOL_CLIENT_ID/);
  assert.strictEqual(s.calls.length, 0);
});

test('cache volgt bol: no-cache = niet bewaren, max-age = zo lang, niets gezegd = 10 minuten', async () => {
  let s = await setup({ bol: bolOk({ productHeaders: { 'cache-control': 'no-cache' } }) });
  await s.call('/ean/8806094955121');
  assert.strictEqual(s.puts.length, 0);
  s = await setup({ bol: bolOk({ productHeaders: { 'cache-control': 'public, max-age=120' } }) });
  await s.call('/ean/8806094955121');
  assert.match(s.puts[0].cc, /max-age=120/);
  const before = s.calls.length;
  await s.call('/ean/8806094955121');
  assert.strictEqual(s.calls.length, before, 'tweede keer uit de cache');
  s = await setup({ bol: bolOk() });
  await s.call('/ean/8806094955121');
  assert.match(s.puts[0].cc, /max-age=600/);
});

test('partnerlink naar keuze: één voorbeeldlink uit het bol-account wordt het patroon', async () => {
  const example = 'https://partner.bol.com/click/click?p=2&t=url&s=777&f=TXL&url=https%3A%2F%2Fwww.bol.com%2Fnl%2Fnl%2Fp%2Fiets%2F1%2F&name=iets';
  const s = await setup({ env: { ...ENV, BOL_SITE_ID: '', BOL_LINK: example }, bol: bolOk() });
  const r = await s.call('/ean/8806094955121');
  const link = new URL(r.json.url);
  assert.strictEqual(link.searchParams.get('s'), '777');
  assert.strictEqual(link.searchParams.get('url'), PRODUCT.url);
  assert.strictEqual(link.searchParams.get('name'), PRODUCT.title);
  const t = await setup({ env: { BOL_CLIENT_ID: 'a', BOL_CLIENT_SECRET: 'b' }, bol: bolOk() });
  const r2 = await t.call('/ean/8806094955121');
  assert.strictEqual(r2.json.url, PRODUCT.url, 'zonder partnergegevens gewoon de bol-link');
  assert.deepStrictEqual((await t.call('/status')).json, { ok: true, bol: true, partnerlink: false, ebay: false, tank: false, lists: false, live: false, prices: false });
});

test('bol storing: 502, de app kan gewoon door', async () => {
  const bol = (u) => (u.host === 'login.bol.com' ? J({ access_token: 't', expires_in: 299 }) : J({ title: 'Service unavailable' }, 503));
  const s = await setup({ bol });
  const r = await s.call('/ean/8806094955121');
  assert.strictEqual(r.status, 502);
  assert.ok(r.json.error);
  assert.strictEqual(r.headers.get('access-control-allow-origin'), APP, 'ook een fout mag de app lezen');
});

test('onbekend adres: 404', async () => {
  const s = await setup({ bol: bolOk() });
  assert.strictEqual((await s.call('/iets')).status, 404);
});

// ---- dezelfde server doet ook MusicBrainz en UPCitemdb (die werken niet rechtstreeks vanuit de browser) ----
const MB = { releases: [{ id: 'r1', title: '25', barcode: '602537479870', 'artist-credit': [{ name: 'Adele' }], media: [{ format: 'CD' }] }] };
const UPCJ = { code: 'OK', total: 1, items: [{ ean: '4002293401102', title: 'Steinel heteluchtpistool', brand: 'Steinel' }] };
function extOk({ mbStatus = 200, upcStatus = 200 } = {}) {
  return (u, init) => {
    if (u.host === 'musicbrainz.org') return mbStatus === 200 ? J(u.searchParams.get('query') === 'barcode:0602537479870' ? MB : { releases: [] }) : J({ error: 'busy' }, mbStatus);
    if (u.host === 'api.upcitemdb.com') return upcStatus === 200 ? J(u.searchParams.get('upc') === '4002293401102' ? UPCJ : { code: 'OK', total: 0, items: [] }) : J({ code: 'TOO_FAST' }, upcStatus);
    return bolOk()(u, init);
  };
}

test('MusicBrainz via de server: met een eigen User-Agent met contactadres, antwoord ongewijzigd door', async () => {
  const s = await setup({ bol: extOk() });
  const r = await s.call('/mb/0602537479870');
  assert.strictEqual(r.status, 200);
  assert.deepStrictEqual(r.json, MB);
  const c = s.calls.find((x) => x.url.startsWith('https://musicbrainz.org/'));
  const u = new URL(c.url);
  assert.strictEqual(u.pathname, '/ws/2/release/');
  assert.strictEqual(u.searchParams.get('query'), 'barcode:0602537479870');
  assert.strictEqual(u.searchParams.get('fmt'), 'json');
  assert.match(new Headers(c.init.headers).get('user-agent'), /^Prijsscanner\/\d[\d.]* \( https:\/\/donay213-coder\.github\.io\/Product-scanner\/ \)$/);
  assert.ok(!s.calls.some((x) => x.url.includes('login.bol.com')), 'geen bol-inlog nodig');
  assert.strictEqual(r.headers.get('access-control-allow-origin'), APP);
});

test('UPCitemdb via de server; limiet wordt 429; gevonden namen blijven 30 dagen, niets gevonden 7 dagen', async () => {
  let s = await setup({ bol: extOk() });
  const r = await s.call('/upc/4002293401102');
  assert.strictEqual(r.status, 200);
  assert.deepStrictEqual(r.json, UPCJ);
  assert.match(s.puts[0].cc, /max-age=2592000/, 'gevonden: 30 dagen bewaren (spaart de 100 per dag)');
  await s.call('/upc/8711111111116');
  assert.match(s.puts[1].cc, /max-age=604800/, 'niet gevonden: 7 dagen');
  const before = s.calls.length;
  await s.call('/upc/4002293401102');
  assert.strictEqual(s.calls.length, before, 'tweede keer uit de cache, geen opvraging');
  s = await setup({ bol: extOk({ upcStatus: 429 }) });
  const lim = await s.call('/upc/4002293401102');
  assert.strictEqual(lim.status, 429);
  assert.strictEqual(s.puts.length, 0, 'limiet niet bewaren');
});

test('MusicBrainz druk (503): 502 terug, niets bewaard; ongeldige barcodes niet doorgestuurd', async () => {
  const s = await setup({ bol: extOk({ mbStatus: 503 }) });
  assert.strictEqual((await s.call('/mb/0602537479870')).status, 502);
  assert.strictEqual(s.puts.length, 0);
  const n = s.calls.length;
  for (const bad of ['/mb/12', '/mb/abc', '/upc/1234567', '/upc/x']) assert.strictEqual((await s.call(bad)).status, 400, bad);
  assert.strictEqual(s.calls.length, n);
});

test('zonder bol-sleutels: server werkt voor muziek en UPCitemdb; bol-vragen stil leeg (disabled), status zegt het', async () => {
  const s = await setup({ env: {}, bol: extOk() });
  const e = await s.call('/ean/8806094955121');
  assert.strictEqual(e.status, 404);
  assert.deepStrictEqual(e.json, { found: false, disabled: true });
  const z = await s.call('/zoek?q=koelkast');
  assert.deepStrictEqual(z.json, { items: [], disabled: true });
  assert.strictEqual((await s.call('/mb/0602537479870')).status, 200);
  const st = await s.call('/status');
  assert.strictEqual(st.json.ok, false);
  assert.strictEqual(st.json.bol, false);
  assert.match(st.json.error, /BOL_CLIENT_ID/);
  assert.ok(!s.calls.some((x) => x.url.includes('bol.com')), 'bol niet gevraagd');
});
