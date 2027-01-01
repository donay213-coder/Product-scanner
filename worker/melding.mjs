// Meldingen bij aanbiedingen. Elke telefoon die ze aanzet, krijgt een eigen opslagvak (Durable Object, class Melding) met een wekker:
// elke ochtend rond 9 uur zoekt het vak de producten op bij PrijsProfeet en stuurt één bericht als er iets nieuws in de aanbieding is.
// Bewaard: het adres voor de meldingen, de namen (en barcodes) van de producten, de gekozen winkels, de taal en wat al gemeld is.
// Zet je het uit, of open je de app 60 dagen niet, dan wordt alles gewist. De sleutel van de server maakt het vak "sleutels" zelf één keer.
//   GET    /melding             de openbare sleutel, nodig om een telefoon aan te melden
//   POST   /melding             aanmelden of bijwerken: {sub, items: [{name, code}], shops, lang}
//   POST   /melding/<id>/proef  nu kijken en altijd een bericht sturen
//   DELETE /melding/<id>        uitzetten en alles wissen
import app from './bol-worker.mjs';
import Folders from '../lib/folders.js';
import PrijsProfeet from '../lib/prijsprofeet.js';
import KoopWizer from '../lib/koopwizer.js';
import * as Regels from './bericht.mjs';
import { b64, cleanSub, newKeys, send } from './push.mjs';

const { json, cors, origins, ppSearch } = app.tools;
const MIN = 6e4, KEEP = 60 * 864e5, SPREAD = 45 * MIN, TRIES = 3, TESTS = 5, NEW = 100, MAX_BODY = 32 * 1024; // NEW: zoveel nieuwe telefoons per dag, tegen misbruik
const reply = (o) => new Response(JSON.stringify(o), { headers: { 'content-type': 'application/json' } });
const ask = async (env, name, body) => (await env.MELDINGEN.get(env.MELDINGEN.idFromName(name)).fetch('https://melding/', { method: 'POST', body: JSON.stringify(body) })).json();
let keys = null; // blijft altijd hetzelfde: anders moeten alle telefoons zich opnieuw aanmelden
const serverKeys = async (env) => (keys = keys || await ask(env, 'sleutels', { op: 'sleutels' }));

export class Melding {
  constructor(state, env) { this.state = state; this.env = env; this.doc = null; this.ready = null; this.busy = null; }
  open() {
    this.ready = this.ready || this.state.storage.get('doc').then((d) => { this.doc = d || null; }, (e) => { this.ready = null; throw e; });
    return this.ready;
  }
  save() { return this.state.storage.put('doc', this.doc); }
  async clear() { this.doc = null; await this.state.storage.deleteAlarm(); await this.state.storage.deleteAll(); }
  async fetch(request) {
    const b = await request.json(), now = Date.now();
    if (b.op === 'sleutels') {
      await this.state.blockConcurrencyWhile(async () => { // maar één keer maken, ook als er twee tegelijk vragen
        this.keys = this.keys || await this.state.storage.get('keys');
        if (!this.keys) { const made = await newKeys(); await this.state.storage.put('keys', made); this.keys = made; }
      });
      return reply(this.keys);
    }
    if (b.op === 'tel') { // in het vak "sleutels": hoeveel nieuwe telefoons vandaag
      const day = Regels.today(now), was = await this.state.storage.get('nieuw'), n = was && was.day === day ? was.n : 0;
      if (n < NEW) await this.state.storage.put('nieuw', { day, n: n + 1 });
      return reply({ ok: n < NEW });
    }
    await this.open();
    if (b.op === 'weg') { await this.clear(); return reply({ ok: true }); }
    if (b.op === 'zet') {
      const first = !this.doc;
      if (first && !(await ask(this.env, 'sleutels', { op: 'tel' })).ok) return reply({ full: true });
      this.doc = { seen: {}, ...this.doc, ...b.doc, t: now };
      await this.save();
      if (first) await this.test(now);
      return reply({ ok: true, first });
    }
    if (!this.doc) return reply({ none: true });
    return reply(await this.test(now)); // proef
  }
  // Een proef gaat via de wekker: dan hoeft de telefoon niet te wachten tot alles opgezocht is.
  async test(now) {
    const day = Regels.today(now), was = this.doc.tests && this.doc.tests.day === day ? this.doc.tests : { day, n: 0, t: 0 };
    if (was.n >= TESTS || now - was.t < MIN) return { wait: true };
    this.doc.tests = { day, n: was.n + 1, t: now }; this.doc.test = true;
    await this.save(); await this.state.storage.setAlarm(now + 500);
    return { ok: true };
  }
  async alarm() {
    await this.open();
    const now = Date.now(), d = this.doc;
    if (!d || now - d.t > KEEP) return this.clear();
    let out = 'later';
    try { out = await this.run(d, now); } catch (e) { /* storing: straks opnieuw */ }
    if (!this.doc) return; // intussen uitgezet
    if (out === 'weg') return this.clear();
    const tries = out === 'later' ? (this.doc.tries || 0) + 1 : 0, again = tries > 0 && tries < TRIES;
    this.doc.tries = again ? tries : 0; if (!again) this.doc.test = false;
    await this.save();
    await this.state.storage.setAlarm(again ? now + 20 * MIN : Regels.nextMorning(now, Math.floor(Math.random() * SPREAD)));
  }
  async run(d, now) {
    const today = Regels.today(now), deals = Folders.forItems(await this.offers(d.items, today), d.items.map((x) => ({ ...x, key: x.code || x.name.toLowerCase() })), d.shops);
    const { news, seen } = Regels.news(deals, d.test ? {} : d.seen, today), message = Regels.message(news, { lang: d.lang, test: d.test });
    if (message && this.doc) {
      const out = await send(d.sub, message, { keys: await serverKeys(this.env), subject: origins(this.env)[0], now });
      if (out !== 'ok') return out;
    }
    if (this.doc) this.doc.seen = seen;
    return 'ok';
  }
  // Rustig achter elkaar; lukt er niets, dan straks opnieuw. Eén gemiste vraag is niet erg: morgen weer.
  async offers(items, today) {
    const all = []; let got = 0;
    const asks = [...new Set(items.map((x) => PrijsProfeet.ask(KoopWizer.queryText({ q: x.name }))).filter((q) => q.length >= 2))].map((q) => q.slice(0, 100));
    for (const q of asks) {
      let r; try { r = await ppSearch(this.env, q); } catch (e) { continue; }
      if (r.status === 429) throw new Error('te druk');
      got++; all.push(...PrijsProfeet.parse(r.body).filter((o) => PrijsProfeet.live(o, today)));
    }
    if (asks.length && !got) throw new Error('PrijsProfeet geeft geen antwoord');
    return all;
  }
}

export async function meldingRoute(request, env, path) {
  const origin = (request.headers.get('origin') || '').replace(/\/$/, ''), no = { 'cache-control': 'no-store' };
  if (!origin || !origins(env).includes(origin)) return json({ error: 'niet toegestaan' }, 403, null);
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(origin) });
  if (!env.MELDINGEN) return json({ error: 'meldingen staan niet aan op deze server', disabled: true }, 503, origin, no);
  const m = /^\/melding(?:\/([A-Za-z0-9_-]{22})(\/proef)?)?$/.exec(path), method = request.method;
  if (!m) return json({ error: 'ongeldig adres' }, 400, origin, no);
  try {
    if (!m[1] && method === 'GET') return json({ key: (await serverKeys(env)).pub }, 200, origin, no);
    if (!m[1] && method === 'POST') {
      const text = await request.text(); let b = null;
      if (text.length > MAX_BODY) return json({ error: 'te groot' }, 413, origin, no);
      try { b = JSON.parse(text); } catch (e) { /* hieronder */ }
      const sub = b && cleanSub(b.sub);
      if (!sub) return json({ error: 'ongeldige inhoud' }, 400, origin, no);
      // Het vak hoort bij het adres van de telefoon: twee keer aanzetten geeft geen dubbele meldingen. Het adres kent alleen die telefoon.
      const id = b64((await crypto.subtle.digest('SHA-256', new TextEncoder().encode(sub.endpoint))).slice(0, 16));
      const r = await ask(env, id, { op: 'zet', doc: { sub, ...Regels.clean(b) } });
      return r.full ? json({ error: 'te veel nieuwe aanmeldingen vandaag' }, 429, origin, no) : json({ id, first: r.first }, 200, origin, no);
    }
    if (m[1] && !m[2] && method === 'DELETE') { await ask(env, m[1], { op: 'weg' }); return json({ ok: true }, 200, origin, no); }
    if (m[2] && method === 'POST') {
      const r = await ask(env, m[1], { op: 'proef' });
      return r.none ? json({ error: 'niet gevonden' }, 404, origin, no) : r.wait ? json({ error: 'net al een proef gestuurd' }, 429, origin, no) : json({ ok: true }, 200, origin, no);
    }
    return json({ error: 'niet toegestaan' }, 405, origin, no);
  } catch (e) { return json({ error: 'de opslag is nu niet bereikbaar' }, 502, origin, no); }
}
