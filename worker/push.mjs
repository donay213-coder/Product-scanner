// Meldingen naar een telefoon sturen (Web Push), zonder extra pakketten: het bericht versleuteld voor die ene telefoon (RFC 8291,
// aes128gcm) en ondertekend met de sleutel van onze server (VAPID, RFC 8292). Apple, Google en Mozilla bezorgen het, maar kunnen
// de tekst niet lezen.
const enc = new TextEncoder();
export const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export const unb64 = (s) => Uint8Array.from(atob(String(s).replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const join = (...parts) => { const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let i = 0; for (const p of parts) { out.set(p, i); i += p.length; } return out; };
const EC = { name: 'ECDH', namedCurve: 'P-256' };

// Alleen bij de bezorgdiensten van de browsers zelf: een ander adres opgeven kan niet.
const HOSTS = /^(?:fcm\.googleapis\.com|(?:[a-z0-9-]+\.)*push\.apple\.com|(?:[a-z0-9-]+\.)*push\.services\.mozilla\.com|(?:[a-z0-9-]+\.)+notify\.windows\.com)$/;
// Het adres van een telefoon, gecontroleerd. null: niet bruikbaar.
export function cleanSub(s) {
  try {
    const u = new URL(s.endpoint), k = s.keys || {};
    if (u.protocol !== 'https:' || u.port || u.username || !HOSTS.test(u.hostname) || s.endpoint.length > 1000) return null;
    if (unb64(k.p256dh).length !== 65 || unb64(k.p256dh)[0] !== 4 || unb64(k.auth).length !== 16) return null;
    return { endpoint: u.href, keys: { p256dh: String(k.p256dh), auth: String(k.auth) } };
  } catch (e) { return null; }
}

export async function newKeys() {
  const k = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  return { pub: b64(await crypto.subtle.exportKey('raw', k.publicKey)), jwk: await crypto.subtle.exportKey('jwk', k.privateKey) };
}
export async function vapid(endpoint, keys, subject, now) {
  const part = (o) => b64(enc.encode(JSON.stringify(o)));
  const text = part({ typ: 'JWT', alg: 'ES256' }) + '.' + part({ aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 12 * 3600, sub: subject });
  const { kty, crv, x, y, d } = keys.jwk;
  const key = await crypto.subtle.importKey('jwk', { kty, crv, x, y, d }, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  return `vapid t=${text}.${b64(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, enc.encode(text)))}, k=${keys.pub}`;
}

async function derive(secret, salt, info, bytes) {
  const key = await crypto.subtle.importKey('raw', secret, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, key, bytes * 8));
}
// own en salt alleen voor de test (voorbeeld uit RFC 8291); anders elke keer nieuw.
export async function encrypt(sub, text, { own, salt } = {}) {
  const ua = unb64(sub.keys.p256dh), auth = unb64(sub.keys.auth);
  own = own || await crypto.subtle.generateKey(EC, true, ['deriveBits']);
  salt = salt || crypto.getRandomValues(new Uint8Array(16));
  const as = new Uint8Array(await crypto.subtle.exportKey('raw', own.publicKey));
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: await crypto.subtle.importKey('raw', ua, EC, false, []) }, own.privateKey, 256));
  const ikm = await derive(shared, auth, join(enc.encode('WebPush: info\0'), ua, as), 32);
  const cek = await derive(ikm, salt, enc.encode('Content-Encoding: aes128gcm\0'), 16), nonce = await derive(ikm, salt, enc.encode('Content-Encoding: nonce\0'), 12);
  const key = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const body = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, key, join(enc.encode(text), new Uint8Array([2]))));
  return join(salt, new Uint8Array([0, 0, 16, 0, as.length]), as, body); // kop: zout, blokgrootte 4096, onze sleutel
}

// 'ok', 'weg' (deze telefoon wil of kan geen meldingen meer) of 'later' (storing of te druk).
export async function send(sub, message, { keys, subject, now = Date.now() }) {
  const headers = { authorization: await vapid(sub.endpoint, keys, subject, now), 'content-encoding': 'aes128gcm', 'content-type': 'application/octet-stream', ttl: '43200', urgency: 'normal', topic: 'aanbiedingen' };
  let r;
  try { r = await fetch(sub.endpoint, { method: 'POST', headers, body: await encrypt(sub, JSON.stringify(message)), signal: AbortSignal.timeout(10000) }); }
  catch (e) { return 'later'; }
  if (r.ok) return 'ok';
  return r.status === 404 || r.status === 410 ? 'weg' : 'later';
}
