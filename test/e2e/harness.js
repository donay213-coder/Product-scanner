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
    addEventListener(t, f) { (handlers[id] = handlers[id] || {})[t] = f; },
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
  const click = (id, dataset = {}) => fire(id, 'click', { target: { dataset, closest: () => null } });
  const submit = (id) => fire(id, 'submit', { preventDefault() {} });
  const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
  const scan = async (code) => { mk('eanInput').value = code; submit('eanForm'); await wait(); };
  const addIdx = (shop) => { const m = els.prices.innerHTML.match(new RegExp('data-add="(\\d+)" aria-label="Op lijstje ' + shop + '"')); return m ? m[1] : null; };
  return { els, handlers, ls, calls, ctx, state, mk, strip, wait, fire, click, submit, ok, scan, addIdx, resp };
}
module.exports = setup;
