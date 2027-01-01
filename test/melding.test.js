// Melding op de telefoon bij een aanbieding: wat is nieuw, de tekst, de versleuteling (voorbeeld uit RFC 8291) en de server eromheen.
const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const { pathToFileURL } = require('url');
const crypto = require('node:crypto').webcrypto;
const mjs = (p, q = '') => import(pathToFileURL(path.join(__dirname, '../worker', p)).href + q);

let R; test.before(async () => { R = await mjs('bericht.mjs'); });
const APP = 'https://donay213-coder.github.io';
const offer = (o) => ({ key: 'lidl', shop: 'Lidl', product: 'Calvé Pindakaas', size: '650 g', price: 3.29, normal: 4.19, deal: '', until: '2027-01-03', exact: true, pp: true, ...o });

test('wat de telefoon stuurt: alleen naam, barcode, winkels en taal; dubbele en lege weg, hooguit 30', () => {
  const c = R.clean({ items: [{ name: ' Calvé  Pindakaas ', code: '8712100000000', price: 3, done: false }, { name: 'calvé pindakaas', code: '8712100000000' }, { name: 'Melk', code: 'x' }, { name: 'melk' }, { name: '' }, null], shops: ['Lidl', '', 'Plus'], lang: 'fr', meer: 1 });
  assert.deepEqual(c, { items: [{ name: 'Calvé Pindakaas', code: '8712100000000' }, { name: 'Melk' }], shops: ['Lidl', 'Plus'], lang: 'nl' });
  assert.equal(R.clean({ items: Array.from({ length: 50 }, (_, i) => ({ name: 'Product ' + i })) }).items.length, 30);
  assert.deepEqual(R.clean(null), { items: [], shops: [], lang: 'nl' });
});

test('dezelfde aanbieding hooguit één keer; na de laatste dag telt hij weer', () => {
  const deals = [{ key: 'a', name: 'Pindakaas', offers: [offer(), offer({ key: 'plus', shop: 'Plus', price: 3.49, until: '' })] }];
  const a = R.news(deals, {}, '2027-01-01');
  assert.equal(a.news.length, 1);
  assert.deepEqual(Object.values(a.seen), ['2027-01-03', '2027-01-08'], 'zonder einddatum: een week onthouden');
  assert.equal(R.news(deals, a.seen, '2027-01-02').news.length, 0);
  const more = R.news([{ ...deals[0], offers: [...deals[0].offers, offer({ key: 'dirk', shop: 'Dirk', price: 3.59 })] }], a.seen, '2027-01-02');
  assert.deepEqual(more.news[0].offers.map((o) => o.shop), ['Dirk'], 'alleen wat nieuw is');
  assert.equal(R.news([{ ...deals[0], offers: [offer({ until: '2027-02-07' })] }], a.seen, '2027-02-01').news.length, 1, 'een maand later opnieuw');
});

test('de tekst: één product, meer producten, niets, proef en Engels', () => {
  const one = [{ name: 'Pindakaas', offers: [offer()] }];
  assert.deepEqual(R.message(one), { title: 'In de aanbieding: Pindakaas', body: 'Lidl: Calvé Pindakaas 650 g, € 3,29 (normaal € 4,19), t/m zo 3 jan\nVia PrijsProfeet' });
  assert.deepEqual(R.message(one, { lang: 'en' }), { title: 'On offer: Pindakaas', body: 'Lidl: Calvé Pindakaas 650 g, €3.29 (usually €4.19), until Sun 3 Jan\nVia PrijsProfeet' });
  const six = R.message(Array.from({ length: 6 }, (_, i) => ({ name: 'P' + i, offers: [offer({ product: 'P' + i, size: '', price: null, normal: null, deal: '1+1 gratis', until: '' })] })));
  assert.equal(six.title, '6 van je boodschappen in de aanbieding');
  assert.equal(six.body, 'Lidl: P0, 1+1 gratis\nLidl: P1, 1+1 gratis\nLidl: P2, 1+1 gratis\nLidl: P3, 1+1 gratis\nen nog 2\nVia PrijsProfeet');
  assert.equal(R.message([]), null, 'niets nieuws: geen bericht');
  assert.equal(R.message([], { test: true }).title, 'Meldingen staan aan');
  assert.match(R.message(one, { test: true }).body, /^In de aanbieding: Pindakaas\nLidl: /);
});

test('elke ochtend 9 uur in Nederland, zomer en winter', () => {
  const at = (s, spread) => new Date(R.nextMorning(Date.parse(s), spread)).toISOString();
  assert.equal(at('2027-01-01T07:00:00Z'), '2027-01-01T08:00:00.000Z', 'winter');
  assert.equal(at('2027-01-01T08:30:00Z'), '2027-01-02T08:00:00.000Z');
  assert.equal(at('2027-07-01T08:00:00Z'), '2027-07-02T07:00:00.000Z', 'zomer');
  assert.equal(at('2027-01-01T08:10:00Z', 20 * 6e4), '2027-01-01T08:20:00.000Z', 'een paar minuten verspreid');
  assert.equal(R.today(Date.parse('2026-12-31T23:30:00Z')), '2027-01-01', 'de dag in Nederland');
});

const B64 = (s) => new Uint8Array(Buffer.from(s, 'base64url'));
test('versleuteling: precies het voorbeeld uit RFC 8291', async () => {
  const P = await mjs('push.mjs');
  const pub = 'BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8', raw = B64(pub), c = (a, b) => Buffer.from(raw.slice(a, b)).toString('base64url');
  const own = { publicKey: await crypto.subtle.importKey('raw', raw, { name: 'ECDH', namedCurve: 'P-256' }, true, []),
    privateKey: await crypto.subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', x: c(1, 33), y: c(33, 65), d: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw' }, { name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits']) };
  const sub = { keys: { p256dh: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4', auth: 'BTBZMqHH6r4Tts7J_aSIgg' } };
  const out = await P.encrypt(sub, 'When I grow up, I want to be a watermelon', { own, salt: B64('DGv6ra1nlYgDCS1FRnbzlw') });
  assert.equal(P.b64(out), 'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN');
});

// Een nagemaakte telefoon: eigen sleutels, kan het bericht ontcijferen.
async function phone(endpoint) {
  const k = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']), auth = crypto.getRandomValues(new Uint8Array(16));
  const pub = new Uint8Array(await crypto.subtle.exportKey('raw', k.publicKey)), b = (x) => Buffer.from(x).toString('base64url');
  const hk = async (ikm, salt, info, n) => new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']), n * 8));
  return { sub: { endpoint, keys: { p256dh: b(pub), auth: b(auth) } }, async read(body) {
    const buf = new Uint8Array(body), salt = buf.slice(0, 16), as = buf.slice(21, 86), t = (s) => Buffer.from(s);
    const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: await crypto.subtle.importKey('raw', as, { name: 'ECDH', namedCurve: 'P-256' }, false, []) }, k.privateKey, 256));
    const ikm = await hk(shared, auth, Buffer.concat([t('WebPush: info\0'), pub, as]), 32);
    const key = await crypto.subtle.importKey('raw', await hk(ikm, salt, t('Content-Encoding: aes128gcm\0'), 16), 'AES-GCM', false, ['decrypt']);
    const plain = Buffer.from(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: await hk(ikm, salt, t('Content-Encoding: nonce\0'), 12) }, key, buf.slice(86)));
    return JSON.parse(plain.subarray(0, plain.lastIndexOf(2)).toString());
  } };
}
function boxes(env, Melding) {
  const objs = new Map();
  return { objs, idFromName: (n) => n, get(id) {
    if (!objs.has(id)) {
      const data = new Map(), o = { data, alarm: null };
      const storage = { get: async (k) => structuredClone(data.get(k)), put: async (k, v) => { data.set(k, structuredClone(v)); }, setAlarm: async (t) => { o.alarm = t; }, deleteAlarm: async () => { o.alarm = null; }, deleteAll: async () => data.clear() };
      let chain = Promise.resolve();
      o.obj = new Melding({ storage, blockConcurrencyWhile: (f) => (chain = chain.then(f)) }, env); objs.set(id, o);
    }
    return { fetch: (u, init) => objs.get(id).obj.fetch(new Request(u, init)) };
  } };
}
let n = 0;
const PP = { results: [{ name: 'Calvé Pindakaas', brand: 'Calvé', retailer: 'lidl', quantity: '650 g', price: 3.29, original_price: 4.19, valid_from: '2026-12-28', valid_until: '2099-01-03', promotion_type: 'percentage' }] };
async function setup({ pp = () => Response.json(PP), push = () => new Response(null, { status: 201 }) } = {}) {
  const w = (await mjs('index.mjs')).default, { Melding } = await mjs('melding.mjs', '?m=' + ++n), { meldingRoute } = await mjs('melding.mjs', '?m=' + n);
  const env = { ALLOWED_ORIGINS: APP }, sent = [], asked = []; env.MELDINGEN = boxes(env, Melding);
  globalThis.fetch = async (u, init) => {
    if (String(u).startsWith('https://www.prijsprofeet.nl/')) { asked.push(new URL(u).searchParams.get('q')); return pp(u); }
    sent.push({ u: String(u), ...init }); return push(u);
  };
  const call = async (method, p, body, origin = APP) => {
    const r = await meldingRoute(new Request('https://x.workers.dev' + p, { method, headers: origin ? { origin } : {}, ...(body ? { body: typeof body === 'string' ? body : JSON.stringify(body) } : {}) }), env, p);
    const t = await r.text(); return { status: r.status, json: t ? JSON.parse(t) : null, headers: r.headers };
  };
  const ring = async (id) => { const o = env.MELDINGEN.objs.get(id); o.alarm = null; await o.obj.alarm(); return o; };
  return { w, env, call, ring, sent, asked };
}
const ITEMS = [{ name: 'Calvé Pindakaas 650 g' }, { name: 'Bananen' }];

test('aanzetten, meteen een bericht, daarna alleen bij iets nieuws, en uitzetten wist alles', async () => {
  const t = await setup(), p = await phone('https://web.push.apple.com/abc');
  const key = (await t.call('GET', '/melding')).json.key;
  assert.equal(B64(key).length, 65);
  assert.equal((await t.call('GET', '/melding')).json.key, key, 'de sleutel van de server blijft gelijk');
  const a = await t.call('POST', '/melding', { sub: p.sub, items: ITEMS, shops: [], lang: 'nl' });
  assert.equal(a.status, 200); assert.match(a.json.id, /^[A-Za-z0-9_-]{22}$/); assert.equal(a.json.first, true);
  let o = await t.ring(a.json.id);
  assert.deepEqual(t.asked, ['Calvé Pindakaas', 'Bananen'], 'per product één vraag');
  assert.equal(t.sent.length, 1); assert.equal(t.sent[0].u, 'https://web.push.apple.com/abc');
  const msg = await p.read(t.sent[0].body);
  assert.equal(msg.title, 'Meldingen staan aan'); assert.match(msg.body, /^In de aanbieding: Calvé Pindakaas 650 g\nLidl: Calvé Pindakaas 650 g, € 3,29 \(normaal € 4,19\)/);
  // Handtekening van onze server
  const [, jwt, k] = /^vapid t=([^,]+), k=(.+)$/.exec(t.sent[0].headers.authorization), [h, c, s] = jwt.split('.'), claims = JSON.parse(Buffer.from(c, 'base64url'));
  assert.equal(k, key); assert.equal(claims.aud, 'https://web.push.apple.com'); assert.equal(claims.sub, APP); assert.ok(claims.exp * 1000 - Date.now() < 864e5);
  assert.ok(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, await crypto.subtle.importKey('raw', B64(k), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']), B64(s), Buffer.from(h + '.' + c)));
  // De volgende ochtend: niets nieuws, geen bericht
  assert.ok(o.alarm > Date.now() && o.alarm < Date.now() + 25 * 36e5);
  await t.ring(a.json.id); assert.equal(t.sent.length, 1, 'al gemeld: geen tweede bericht');
  // Opnieuw aanzetten of bijwerken: hetzelfde vak, geen dubbele melding
  const again = await t.call('POST', '/melding', { sub: p.sub, items: [{ name: 'Melk' }], shops: ['Plus'], lang: 'en' });
  assert.deepEqual([again.json.id, again.json.first], [a.json.id, false]);
  assert.deepEqual(o.data.get('doc').items, [{ name: 'Melk' }]);
  await t.call('DELETE', '/melding/' + a.json.id);
  assert.equal(o.data.size, 0); assert.equal(o.alarm, null);
  await o.obj.alarm(); assert.equal(t.sent.length, 1, 'uit is uit');
});

test('alleen de gekozen winkels', async () => {
  const t = await setup(), p = await phone('https://fcm.googleapis.com/fcm/send/x');
  const { json } = await t.call('POST', '/melding', { sub: p.sub, items: ITEMS, shops: ['Plus'], lang: 'en' });
  await t.ring(json.id);
  assert.deepEqual(await p.read(t.sent[0].body), { title: 'Notifications are on', body: 'Nothing on your list is on offer right now. We will let you know when that changes.' });
});

test('storing: later opnieuw, hooguit drie keer; telefoon bestaat niet meer: alles weg', async () => {
  const t = await setup({ pp: () => new Response('', { status: 500 }) }), p = await phone('https://updates.push.services.mozilla.com/wpush/v2/x');
  const { json } = await t.call('POST', '/melding', { sub: p.sub, items: ITEMS });
  for (let i = 0; i < 2; i++) { const o = await t.ring(json.id); assert.ok(o.alarm - Date.now() < 21 * 6e4, 'over 20 minuten'); }
  const o = await t.ring(json.id); assert.ok(!o.data.get('doc').test && !o.data.get('doc').tries, 'daarna pas de volgende ochtend'); assert.equal(t.sent.length, 0);
  const x = await setup({ push: () => new Response('', { status: 410 }) }), y = await x.call('POST', '/melding', { sub: p.sub, items: ITEMS });
  assert.equal((await x.ring(y.json.id)).data.size, 0);
  assert.equal((await x.call('POST', `/melding/${y.json.id}/proef`)).status, 404);
});

test('60 dagen de app niet geopend: gewist zonder bericht', async () => {
  const t = await setup(), p = await phone('https://web.push.apple.com/oud'), { json } = await t.call('POST', '/melding', { sub: p.sub, items: ITEMS });
  const o = t.env.MELDINGEN.objs.get(json.id); o.obj.doc.t -= 61 * 864e5;
  await t.ring(json.id); assert.equal(o.data.size, 0); assert.equal(t.sent.length, 0);
});

test('proef: hooguit één per minuut', async () => {
  const t = await setup(), p = await phone('https://web.push.apple.com/p'), { json } = await t.call('POST', '/melding', { sub: p.sub, items: ITEMS });
  assert.equal((await t.call('POST', `/melding/${json.id}/proef`)).status, 429);
  const o = t.env.MELDINGEN.objs.get(json.id); await t.ring(json.id); o.obj.doc.tests.t -= 61e3;
  assert.equal((await t.call('POST', `/melding/${json.id}/proef`)).status, 200);
  await t.ring(json.id); assert.equal(t.sent.length, 2, 'een proef stuurt altijd een bericht');
});

test('verkeerde verzoeken: andere website, vreemd adres, onleesbaar; zonder opslag uit', async () => {
  const t = await setup(), p = await phone('https://web.push.apple.com/z');
  assert.equal((await t.call('GET', '/melding', null, 'https://kwaad.example')).status, 403);
  assert.equal((await t.call('GET', '/melding', null, '')).status, 403);
  for (const endpoint of ['https://kwaad.example/x', 'http://web.push.apple.com/x', 'https://web.push.apple.com:8443/x', 'https://push.apple.com.kwaad.example/x', 'https://a@web.push.apple.com/', 'x'])
    assert.equal((await t.call('POST', '/melding', { sub: { ...p.sub, endpoint }, items: ITEMS })).status, 400, endpoint);
  assert.equal((await t.call('POST', '/melding', { sub: { ...p.sub, keys: { p256dh: 'AAAA', auth: 'AAAA' } } })).status, 400);
  assert.equal((await t.call('POST', '/melding', '{kapot')).status, 400);
  assert.equal((await t.call('POST', '/melding', JSON.stringify({ x: 'a'.repeat(40000) }))).status, 413);
  assert.equal((await t.call('DELETE', '/melding/sleutels')).status, 400, 'het vak met de sleutel is niet te bereiken');
  assert.equal((await t.call('PUT', '/melding', {})).status, 405);
  assert.equal(t.env.MELDINGEN.objs.size, 0);
  const env = { ALLOWED_ORIGINS: APP }, ask = (p2, method = 'GET') => t.w.fetch(new Request('https://x.workers.dev' + p2, { method, headers: { origin: APP } }), env, { waitUntil() {} });
  assert.equal((await ask('/melding')).status, 503, 'server zonder opslag: uit');
  assert.equal((await (await ask('/status')).json()).melding, undefined, 'de rest van de server blijft werken');
  assert.equal((await ask('/melding', 'OPTIONS')).status, 204);
});

test('tegen misbruik: hooguit 100 nieuwe telefoons per dag; wie al aangemeld is, merkt er niets van', async () => {
  const t = await setup(), p = await phone('https://web.push.apple.com/n'), add = (i) => t.call('POST', '/melding', { sub: { ...p.sub, endpoint: 'https://web.push.apple.com/n' + i }, items: [] });
  for (let i = 0; i < 100; i++) assert.equal((await add(i)).status, 200);
  assert.equal((await add(100)).status, 429);
  assert.equal((await add(0)).status, 200);
});
