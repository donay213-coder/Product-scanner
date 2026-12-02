'use strict';
// Beoordeelt de antwoorden van de testknop "Werkt alles?". Puur rekenwerk, zonder netwerk.
const FIELDS = ['product_name', 'nutriscore_grade', 'categories_tags', 'allergens_tags', 'ingredients_analysis_tags', 'states_tags', 'labels_tags', 'ingredients_tags'];

function checkProduct(j) {
  const p = j && j.status === 1 && j.product;
  if (!p) return { level: 'fail', detail: 'testproduct niet gevonden of antwoord onleesbaar' };
  const name = p.product_name || 'product', missing = FIELDS.filter((f) => p[f] == null);
  return missing.length
    ? { level: 'warn', detail: `${name} gevonden, maar velden ontbreken: ${missing.join(', ')}` }
    : { level: 'ok', detail: `${name} gevonden, alle velden aanwezig` };
}

function checkSearch(j, allowed) {
  const arr = j && (Array.isArray(j.products) ? j.products : Array.isArray(j.hits) ? j.hits : null); // oude zoekfunctie: products, nieuwe: hits
  if (!arr) return { level: 'fail', detail: 'antwoord onleesbaar' };
  const n = j.count != null ? j.count : arr.length;
  if (!arr.length) return { level: 'warn', detail: 'geen resultaten in de testcategorie' };
  const outside = arr.some((p) => !allowed.includes(String(p.nutriscore_grade || '').toLowerCase()));
  return outside
    ? { level: 'warn', detail: `${n} producten, maar het scorefilter werd genegeerd (de app filtert dan zelf)` }
    : { level: 'ok', detail: `${n} producten, scorefilter werkt` };
}

function httpProblem(status, msg) {
  if (status === 429) return { level: 'warn', detail: 'limiet bereikt, probeer het over een minuut opnieuw' };
  if (status) return { level: 'fail', detail: `server antwoordt met fout ${status}` };
  if (msg === 'timeout') return { level: 'fail', detail: 'geen antwoord binnen 20 seconden' };
  return { level: 'fail', detail: `niet bereikbaar (${msg || 'onbekende fout'})` };
}

function fmtBytes(n) {
  if (n < 1024) return `${Math.round(n)} B`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} kB`;
  return `${(n / 1024 / 1024).toFixed(1).replace('.', ',')} MB`;
}

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
function summary(results) {
  const f = results.filter((r) => r.level === 'fail').length, w = results.filter((r) => r.level === 'warn').length;
  if (!f && !w) return 'Alles werkt';
  return [f ? plural(f, 'probleem', 'problemen') : '', w ? plural(w, 'waarschuwing', 'waarschuwingen') : ''].filter(Boolean).join(', ');
}

const MARK = { ok: '✓', warn: '!', fail: '✗' };
function report(results, { version = '', ua = '', at = '' } = {}) {
  return [`Prijsscanner test ${at} (versie ${version || 'onbekend'})`, summary(results), ...results.map((r) => `${MARK[r.level] || '?'} ${r.name}: ${r.detail}`), `Apparaat: ${ua}`].join('\n') + '\n';
}

const API = { FIELDS, checkProduct, checkSearch, httpProblem, fmtBytes, summary, report };
if (typeof module !== 'undefined' && module.exports) module.exports = API; else globalThis.Diag = API;
