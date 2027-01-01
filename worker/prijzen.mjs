// Gedeelde prijzen: wat mensen in de winkel zien ("Prijs klopt niet?", een eigen prijs of een kassabon), zonder account.
// Alles staat in één opslagvak (Durable Object, class Prijzen): zo kunnen twee meldingen tegelijk elkaar niet overschrijven.
// Een melding is: winkel, artikel (of barcode en naam), de prijs die de app liet zien, de prijs in de winkel, de dag, en een code.
// De code maakt de telefoon zelf, voor elk product een andere: zo telt iedereen één keer, en is niet te zien wat iemand allemaal meldt.
// Het IP-adres wordt niet bewaard: wel een onherkenbare teller per verbinding tegen misbruik, die elke nacht gewist wordt.
//   GET  /prijzen   de uitkomsten: {fix: [bij een prijs van een bron], items: [bij een winkel zonder bron]}
//   POST /prijzen   {items: [{s, n, e, a, w, p, u, x, d, v}]}; p = 0 haalt je melding weg
import app from './bol-worker.mjs';

const { json, cors, origins } = app.tools;
export const NEED = 3;            // zoveel mensen moeten dezelfde prijs noemen
export const ODD = 6;             // en zoveel als die prijs minder dan de helft of meer dan het dubbele is
const LOW = 0.75, WEEK = 7;       // een kwart lager zonder bekende aanbieding: waarschijnlijk toch een aanbieding, telt een week
const NEWER = 7;                  // meldingen die zoveel dagen na de laatste voor de oude prijs komen, gaan voor (zelfde aantal nodig)
const KEEP = 365, VOTES = 60, MAX = 6000, ITEMS = 80, PER_DAY = 400, SAME = 2, MAX_BODY = 64 * 1024, BON = 30;
const DMS = 864e5, dayNo = (t) => Math.floor(t / DMS), cents = (n) => Math.round(Number(n) * 100);

const NAMES = ['Albert Heijn', 'AH', 'Jumbo', 'Lidl', 'Aldi', 'Plus', 'Dirk', 'SPAR', 'Coop', 'Vomar', 'Hoogvliet', 'DekaMarkt', 'Poiesz', 'Nettorama', 'Jan Linders', 'Boni', 'Ekoplaza', 'Picnic',
  'Gewoon Coop', 'MCD', "Boon's Markt", 'Dagwinkel', 'Amazing Oriental', 'Kruidvat', 'Etos', 'Trekpleister', 'Action', 'Hema', 'REWE', 'EDEKA', 'Kaufland', 'Penny', 'Netto', 'Aldi Süd', 'Aldi Nord', 'dm', 'Rossmann'];
const SHOP_OF = new Map(NAMES.map((x) => [x.toLowerCase(), x === 'AH' ? 'Albert Heijn' : x]));
const pkey = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

// Welke meldingen tellen nog: niet ouder dan een jaar, en een aanbieding tot de einddatum.
const alive = (votes, today) => votes.filter((v) => !(v[4] && v[4] < today) && today - v[2] < KEEP);

// Uitkomst van de meldingen over één prijs. votes: [[code, prijs in centen, dag, per, t/m dag]], w: de prijs van de bron in centen (0: geen bron).
// De prijs die de meesten noemen wint. null: geen melding die nog telt.
export function tally(votes, w, today) {
  const live = alive(votes, today);
  if (!live.length) return null;
  const groups = new Map();
  for (const v of live) { const k = v[1] + (v[3] || ''), g = groups.get(k) || { p: v[1], u: v[3] || '', r: [] }; g.r.push(v); groups.set(k, g); }
  const last = (g) => Math.max(...g.r.map((v) => v[2])), need = (g) => (w && (g.p < w / 2 || g.p > w * 2) ? ODD : NEED);
  const all = [...groups.values()].sort((a, b) => b.r.length - a.r.length || last(b) - last(a));
  let win = all[0], tie = all.length > 1 && all[1].r.length === win.r.length;
  const newer = all.slice(1).find((g) => g.r.filter((v) => v[2] >= last(win) + NEWER).length >= need(g)); // de prijs is intussen veranderd
  if (newer) { win = newer; tie = false; }
  const until = win.r.map((v) => v[4] || 0), x = until.every(Boolean) ? Math.max(...until) : 0;
  return { p: win.p / 100, c: win.r.length, t: live.length, ...(!tie && win.r.length >= need(win) ? { ok: 1 } : tie ? { tie: 1 } : {}), ...(win.u ? { u: win.u } : {}), d: iso(last(win)), ...(x ? { x: iso(x) } : {}) };
}
const iso = (day) => new Date(day * DMS).toISOString().slice(0, 10);
const dayOf = (s) => { const t = /^\d{4}-\d\d-\d\d$/.test(String(s || '')) ? Date.parse(s + 'T12:00:00Z') : NaN; return Number.isFinite(t) ? dayNo(t) : null; };

// Eén ingestuurde melding nakijken. null: klopt niet, telt niet mee.
export function clean(x, today) {
  if (!x || typeof x !== 'object') return null;
  const s = SHOP_OF.get(String(x.s || '').trim().toLowerCase()), v = String(x.v || ''), a = String(x.a || ''), e = String(x.e || ''), n = String(x.n || '').replace(/\s+/g, ' ').trim(), p = cents(x.p), w = cents(x.w || 0);
  if (!s || !/^[0-9a-f]{16}$/.test(v) || (x.p !== 0 && !(p >= 5 && p <= 50000)) || !(w >= 0 && w <= 50000)) return null;
  if (a && !/^[a-z_]+\|[^\s"<>]{3,200}$/.test(a)) return null;
  if (a ? !w : !(n.length >= 3 && n.length <= 80)) return null; // bij een bron hoort altijd de prijs die er stond
  const d = x.d == null ? today : dayOf(x.d), until = x.x == null ? 0 : dayOf(x.x);
  if (d == null || d > today || today - d >= BON || until == null || (until && (until < today || until > today + 62))) return null;
  const ean = /^\d{8,14}$/.test(e) ? e : '';
  return { key: `${a || s + '|' + (ean || pkey(n))}~${a ? w : 0}`, s, n, e: ean, a, w: a ? w : 0, p, v, d, u: x.u === 'kg' || x.u === 'st' ? x.u : '', x: until };
}

const reply = (o) => new Response(JSON.stringify(o), { headers: { 'content-type': 'application/json' } });
const hash = async (s) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].slice(0, 9).map((b) => b.toString(16).padStart(2, '0')).join('');
// Een telefoon op IPv6 wisselt steeds van adres binnen hetzelfde netwerk: dan telt het netwerk.
const net = (ip) => (String(ip).includes(':') ? String(ip).split(':').slice(0, 4).join(':') : String(ip));

export class Prijzen {
  constructor(state) { this.state = state; this.db = state.storage; this.m = null; this.ready = null; this.out = null; this.salt = null; this.seen = new Map(); this.bell = 0; }
  open() {
    this.ready = this.ready || this.db.list({ prefix: 'm:' }).then((l) => { this.m = new Map([...l].map(([k, e]) => [k.slice(2), e])); }, (e) => { this.ready = null; throw e; });
    return this.ready;
  }
  // Alle uitkomsten, kant-en-klaar bewaard: anders moet elke opvraging alle meldingen lezen.
  make(today) {
    const fix = [], items = [];
    for (const e of this.m.values()) {
      const o = tally(e.r, e.w, today);
      if (o && e.a) fix.push({ a: e.a, w: e.w / 100, ...o }); else if (o) items.push({ s: e.s, n: e.n, ...(e.e ? { e: e.e } : {}), ...o });
    }
    return { day: today, body: { fix, items } };
  }
  async who(ip, today) {
    if (!this.salt || this.salt.day !== today) {
      const old = await this.db.get('zout');
      if (!this.salt || this.salt.day !== today) { // intussen kan een ander verzoek hem al gemaakt hebben
        const nu = old && old.day === today ? old : { day: today, s: crypto.randomUUID() };
        this.salt = nu;
        if (nu !== old) await this.db.put('zout', nu);
      }
    }
    return hash(this.salt.s + '|' + net(ip));
  }
  async fetch(request) {
    const b = await request.json(), today = dayNo(Date.now());
    if (b.op === 'haal') {
      this.out = this.out || await this.db.get('uit') || null;
      if (!this.out || this.out.day !== today) { await this.open(); this.out = this.make(today); await this.db.put('uit', this.out); }
      return reply(this.out.body);
    }
    await this.open();
    const id = 't:' + await this.who(b.ip || '', today);
    if (!this.seen.has(id)) { const t = await this.db.get(id); if (!this.seen.has(id)) this.seen.set(id, t || { n: 0, k: {} }); }
    const t = this.seen.get(id), save = new Map(), gone = [];
    let n = 0;
    // Vanaf hier alles in één stap, zonder wachten: twee verzoeken kunnen elkaar niet overschrijven.
    for (const x of b.items) {
      const e = this.m.get(x.key), had = e ? e.r.findIndex((v) => v[0] === x.v) : -1;
      if (!x.p) { // weghalen
        if (had < 0) continue;
        e.r.splice(had, 1); n++;
        if (e.r.length) save.set(x.key, e); else { this.m.delete(x.key); save.delete(x.key); gone.push(x.key); }
        continue;
      }
      if (t.n >= PER_DAY) break;
      const k = x.key.slice(-90), mine = t.k[k] || [], me = x.v.slice(0, 6);
      if (had < 0 && !mine.includes(me)) { if (mine.length >= SAME) continue; t.k[k] = [...mine, me]; } // hooguit 2 telefoons per verbinding per dag bij één product
      const ent = e || { s: x.s, n: x.n, ...(x.e ? { e: x.e } : {}), ...(x.a ? { a: x.a } : {}), w: x.w, r: [] };
      if (had >= 0) ent.r.splice(had, 1);
      const was = tally(ent.r, ent.w, today), ref = ent.w || (was && was.ok ? cents(was.p) : 0); // ver onder de gewone prijs: waarschijnlijk een aanbieding
      ent.r.push([x.v, x.p, x.d, x.u, x.x || (ref && x.p <= ref * LOW ? x.d + WEEK : 0)]);
      ent.r = ent.r.slice(-VOTES);
      this.m.set(x.key, ent); save.set(x.key, ent); t.n++; n++;
    }
    const full = !n && t.n >= PER_DAY;
    if (n) {
      this.out = this.make(today);
      const rows = [...save].map(([k, e]) => ['m:' + k, e]);
      for (const k of gone) if (!this.m.has(k)) await this.db.delete('m:' + k);
      try { await this.db.put(Object.fromEntries([...rows, [id, t], ['uit', this.out]])); }
      catch (e) { this.ready = null; this.out = null; this.seen.clear(); throw e; } // niet bewaard: de volgende keer opnieuw lezen
      if (this.bell !== today) { this.bell = today; await this.db.setAlarm((today + 1) * DMS + 3e5); }
    }
    return reply(full ? { full: true } : { ok: true, n });
  }
  // Elke nacht: tellers en zout weg, oude meldingen opruimen, uitkomsten opnieuw (aanbiedingen lopen af).
  async alarm() {
    await this.open();
    const today = dayNo(Date.now()), last = (e) => Math.max(0, ...e.r.map((v) => v[2])), drop = [...(await this.db.list({ prefix: 't:' })).keys(), 'zout'];
    this.seen.clear(); this.salt = null;
    const save = new Map();
    for (const [k, e] of this.m) { const r = alive(e.r, today); if (r.length !== e.r.length) { e.r = r; save.set('m:' + k, e); } }
    const keep = [...this.m].filter(([, e]) => e.r.length).sort((a, b) => last(b[1]) - last(a[1])).slice(0, MAX), stay = new Set(keep.map(([k]) => k));
    for (const k of [...this.m.keys()]) if (!stay.has(k)) { this.m.delete(k); save.delete('m:' + k); drop.push('m:' + k); }
    const rows = [...save];
    for (let i = 0; i < rows.length; i += 100) await this.db.put(Object.fromEntries(rows.slice(i, i + 100)));
    for (let i = 0; i < drop.length; i += 100) await this.db.delete(drop.slice(i, i + 100));
    this.out = this.make(today); await this.db.put('uit', this.out);
    this.bell = 0;
    if (this.m.size) { this.bell = today; await this.db.setAlarm((today + 1) * DMS + 3e5); } // morgen weer
  }
}

const ask = async (env, body) => { const r = await env.PRIJZEN.get(env.PRIJZEN.idFromName('alles')).fetch('https://prijzen/', { method: 'POST', body: JSON.stringify(body) }); if (!r.ok) throw new Error('opslag ' + r.status); return r.json(); };
export async function prijzenRoute(request, env) {
  const origin = (request.headers.get('origin') || '').replace(/\/$/, ''), no = { 'cache-control': 'no-store' };
  if (!origin || !origins(env).includes(origin)) return json({ error: 'niet toegestaan' }, 403, null);
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(origin) });
  if (!env.PRIJZEN) return json({ error: 'prijzen delen staat niet aan op deze server', disabled: true }, 503, origin, no);
  try {
    if (request.method === 'GET') return json(await ask(env, { op: 'haal' }), 200, origin, { 'cache-control': 'public, max-age=300' });
    if (request.method !== 'POST') return json({ error: 'niet toegestaan' }, 405, origin, no);
    const text = await request.text(), today = dayNo(Date.now()); let b = null;
    if (text.length > MAX_BODY) return json({ error: 'te groot' }, 413, origin, no);
    try { b = JSON.parse(text); } catch (e) { /* hieronder */ }
    const items = (b && Array.isArray(b.items) ? b.items : []).slice(0, ITEMS).map((x) => clean(x, today)).filter(Boolean);
    if (!items.length) return json({ error: 'geen geldige prijzen' }, 400, origin, no);
    const r = await ask(env, { op: 'meld', items, ip: request.headers.get('cf-connecting-ip') || '' });
    return r.full ? json({ error: 'vandaag al genoeg prijzen gedeeld, dank je wel' }, 429, origin, no) : json(r, 200, origin, no);
  } catch (e) { return json({ error: 'de opslag is nu niet bereikbaar' }, 502, origin, no); }
}
