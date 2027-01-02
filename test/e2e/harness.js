// Gedeelde testopzet: draait de scripts van dist/index.html in een Node-vm met een nagemaakte pagina,
// nagemaakte netwerkantwoorden (routes) en nagemaakte opslag. Geen echte browser en geen echt netwerk.
const fs = require('fs'), vm = require('vm'), path = require('path');

// scripts: wat er gebeurt met <script src> die de app laadt (bv. de barcodelezer): 'hang' (nooit), 'load' of 'fail'.
function setup({ routes = () => null, ls = {}, clock = null, extra = {}, navigator = {}, location = {}, scripts: scriptMode = 'hang', file = null } = {}) {
  const src = fs.readFileSync(file || process.env.HTML || path.join(__dirname, '../../dist/index.html'), 'utf8');
  const scripts = [...src.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  const handlers = {}, els = {}, calls = [];
  const mk = (id) => els[id] || (els[id] = new Proxy({
    id, innerHTML: '', textContent: '', value: '', hidden: false, checked: false, disabled: false, open: false, files: [], dataset: {}, style: {},
    addEventListener(t, f) { const h = (handlers[id] = handlers[id] || {}), al = h[t]; h[t] = al ? (e) => { const r = al(e); return f(e) ?? r; } : f; }, // net als een echte browser: elke luisteraar krijgt de tik
    setAttribute() {}, scrollIntoView() { this.scrolled = (this.scrolled || 0) + 1; }, focus() {}, appendChild() {}, remove() {}, click() { this.clicked = (this.clicked || 0) + 1; },
    closest() { return null; },
  }, { get: (t, k) => (k in t ? t[k] : undefined), set: (t, k, v) => { t[k] = v; return true; } }));
  const D = clock ? class extends Date { constructor(...a) { a.length ? super(...a) : super(clock.t); } static now() { return clock.t; } } : Date;
  const resp = (o, status = 200) => ({ ok: status < 400, status, json: async () => o, text: async () => JSON.stringify(o), clone() { return this; } });
  const state = { reloaded: 0, copied: null, shared: null, downloads: [] };
  const ctx = {
    console, setTimeout, clearTimeout, Intl, Date: D, URL, URLSearchParams, JSON, Math, Promise, Map, Set, Number, String, Array, Object, RegExp, Error, parseFloat, Blob,
    document: { getElementById: mk, createElement: (t) => { const e = mk('_' + t + Math.random()); e.tag = t; if (t === 'a') state.downloads.push(e); return e; }, head: { appendChild(el) { if (scriptMode === 'load') setTimeout(() => el.onload && el.onload(), 5); if (scriptMode === 'fail') setTimeout(() => el.onerror && el.onerror(), 5); } }, body: { appendChild() {} }, querySelector: () => null, visibilityState: 'visible', addEventListener(t, f) { (handlers._document = handlers._document || {})[t] = f; } },
    navigator: { clipboard: { writeText: async (t) => { state.copied = t; } }, userAgent: 'TestBrowser/1.0', ...navigator },
    location: { protocol: 'https:', reload() { state.reloaded++; }, ...location },
    localStorage: { getItem: (k) => ls[k] ?? null, setItem: (k, v) => { ls[k] = String(v); }, removeItem: (k) => { delete ls[k]; }, key: (i) => Object.keys(ls)[i] ?? null, get length() { return Object.keys(ls).length; } },
    fetch: async (u, opts) => { calls.push(u); const r = await routes(String(u), resp, opts); return r || resp({}, 404); },
    ...extra,
  };
  ctx.window = ctx; ctx.globalThis = ctx;
  vm.createContext(ctx);
  for (const s of scripts) vm.runInContext(s, ctx);
  const strip = (s) => String(s || '').replace(/<[^>]+>/g, ' ').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim(); // tekst zoals de browser hem toont
  const wait = (ms = 300) => new Promise((r) => setTimeout(r, ms));
  const fire = (id, ev, arg) => (handlers[id] && handlers[id][ev] ? handlers[id][ev](arg) : (() => { throw new Error(`geen ${ev}-handler op #${id}`); })());
  const tik = (id, dataset = {}) => fire(id, 'click', { target: { dataset, closest: () => null } });
  // Een winkel op het productscherm: tik op de regel, en kies in het venster (radd: op het lijstje, rown: eigen prijs weg, rwrong: prijs klopt niet).
  const row = (i, keuze) => { tik('prices', { row: String(i) }); if (keuze) tik('sSheet', { s: keuze }); return els.sShBody ? els.sShBody.innerHTML : ''; };
  const click = (id, dataset = {}) => (id === 'prices' && dataset.add != null ? row(dataset.add, 'radd') : tik(id, dataset));
  const submit = (id) => fire(id, 'submit', { preventDefault() {} });
  const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
  const scan = async (code) => { mk('eanInput').value = code; submit('eanForm'); await wait(); };
  const addIdx = (shop) => { const m = els.prices.innerHTML.match(new RegExp('data-row="(\\d+)" data-shop="' + shop + '"')); return m ? m[1] : null; };
  return { els, handlers, ls, calls, ctx, state, mk, strip, wait, fire, click, row, submit, ok, scan, addIdx, resp };
}
// Nagemaakt antwoord van KoopWizer op een zoekvraag (u), uit gewone winkelgegevens: [{n: 'ah', d: [{n: naam, p: prijs, s: inhoud}]}].
// Net als het echte: hooguit 20 producten, de best passende eerst of (sort=cheapest) de goedkoopste, de inhoud alleen in de link,
// en een tikfout geeft toch wat erop lijkt. Extra velden per product: b (merk), at (dagen geleden gezien), id, url.
const M = require('../../lib/match');
const RETAILER = { ah: 'albertheijn' };
function near(a, b) { // hooguit twee letters verschil
  if (Math.abs(a.length - b.length) > 2) return false;
  let row = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) { const cur = [i]; for (let j = 1; j <= b.length; j++) cur[j] = Math.min(row[j] + 1, cur[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); row = cur; }
  return row[b.length] <= (a.length > 5 ? 2 : 1);
}
function kw(shops, u, now = Date.now()) {
  const p = new URL(u).searchParams, q = p.get('q') || '', want = M.tokens(q), cheap = p.get('sort') === 'cheapest', all = [];
  const slug = (s) => M.norm(s).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const link = (c, it, i) => { // zoals de echte winkels: AH met het artikelnummer vooraan, Jumbo achteraan
    const name = [slug(it.n), slug(String(it.s || '').replace(/^per /i, ''))].filter(Boolean).join('-');
    return c === 'ah' ? `https://www.ah.nl/producten/product/wi${(/^wi(\d+)/.exec(it.l || '') || [0, 1000 + i])[1]}/${name}` : c === 'jumbo' ? `https://www.jumbo.com/producten/${name}-${100000 + i}STK` : `https://www.${c}.nl/producten/${name}/${i}`;
  };
  const only = (p.get('retailers') || '').split(',').filter(Boolean), from = 20 * ((Number(p.get('page')) || 1) - 1);
  (shops || []).filter((c) => !only.length || only.includes(RETAILER[c.n] || c.n)).forEach((c) => (c.d || []).forEach((it, i) => {
    const have = M.tokens(it.n), words = M.canon(it.n).split(' '), hit = (f) => want.filter((w) => have.some((h) => f(w, h)) || words.some((h) => f(w, h))).length;
    const exact = hit((w, h) => h === w || h.startsWith(w) || (w.length > 3 && h.includes(w))), loose = exact || hit((w, h) => w.length > 3 && near(w, h));
    if (!(Number(it.p) > 0) || (want.length && !loose)) return;
    all.push({ score: exact * 10 + loose - have.length / 10, full: exact === want.length, p: { id: it.id || `${c.n}-${i}-${slug(it.n)}`, name: it.n, brand: it.b === undefined ? null : it.b, offers: [{ retailer: RETAILER[c.n] || c.n, retailerName: c.n,
      priceCents: Math.round(it.p * 100), regularPriceCents: null, url: it.url || link(c.n, it, i), observedAt: new Date(now - (it.at || 0.2) * 864e5).toISOString(), promo: null }] } });
  }));
  const list = cheap && all.some((x) => x.full) ? all.filter((x) => x.full).sort((a, b) => a.p.offers[0].priceCents - b.p.offers[0].priceCents) : all.sort((a, b) => b.score - a.score);
  return { data: list.slice(from, from + 20).map((x) => x.p), meta: { canonical: 'https://www.koopwizer.com/search?q=' + encodeURIComponent(q) } };
}
setup.kw = kw;
setup.isKw = (u) => String(u).includes('koopwizer.com/api');
module.exports = setup;
