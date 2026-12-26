'use strict';
// Kassabon lezen: de tekst die de telefoon uit de foto haalt (OCR) wordt hier omgezet in producten met aantal en prijs.
// Werkt voor de gewone opzet van Nederlandse bonnen (Albert Heijn, Jumbo, Lidl, Plus …): naam links, bedrag rechts,
// "2 X" ervoor of "2 x 1,29" op de regel eronder, bonus/korting als minbedrag onder het product, statiegeld apart.
// Alles na (sub)totaal is betalen en btw en wordt overgeslagen. Je controleert de uitkomst altijd zelf voor het opslaan.
const SHOPS = [[/albert\s*heijn/, 'Albert Heijn'], [/\bjumbo\b/, 'Jumbo'], [/\brewe\b/, 'REWE'], [/\bedeka\b/, 'EDEKA'], [/\blidl\b/, 'Lidl'],
  [/\baldi\s*sud\b/, 'Aldi Süd'], [/\baldi\s*nord\b/, 'Aldi Nord'], [/\baldi\b/, 'Aldi'], [/kaufland/, 'Kaufland'], [/\bpenny\b/, 'Penny'], [/rossmann/, 'Rossmann'], [/\bplus\b/, 'Plus'],
  [/\bdirk\b/, 'Dirk'], [/hoogvliet/, 'Hoogvliet'], [/\bvomar\b/, 'Vomar'], [/dekamarkt|deka\s*markt/, 'DekaMarkt'], [/\bcoop\b/, 'Coop'],
  [/\bspar\b/, 'Spar'], [/kruidvat/, 'Kruidvat'], [/\betos\b/, 'Etos'], [/\baction\b/, 'Action'], [/\bnetto\b/, 'Netto'], [/\bdm\b/, 'dm']];
const GERMAN = /\b(summe|zu zahlen|mwst|steuer|pfand|leergut|stk)\b/; // een Duitse bon
const STORE = new Set(['ah', 'jumbo', 'lidl', 'aldi', 'plus', 'dirk', 'spar', 'coop', 'vomar', 'hoogvliet', 'dekamarkt', 'poiesz']);
const PRICE = /(-\s*)?(\d{1,4})[,.]\s?([0-9Oo]{2})\s*(-)?\s*(?:[A-Za-z]{1,2}|\*)?\s*$/;
const QTYLINE = /^\s*(\d{1,3})\s*(?:stk\.?|st\.?)?\s*[xX×]\s*(\d{1,4}[,.]\d{2})(?:\s+(\d{1,4}[,.]\d{2}))?\s*[A-Za-z]?\s*$/i;
const INFO = /omschrijving|bedrag|bonuskaart|klantenkaart|kassa|filiaal|btw|pin(nen)?$|mwst|steuer|ec-cash|girocard|kartenzahlung/i; // geen product
const r2 = (x) => Math.round(x * 100) / 100;
const num = (s) => Number(String(s).replace(',', '.'));
const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

function niceName(s) {
  s = s.replace(/\s{2,}/g, ' ').replace(/[*#]+/g, '').trim();
  if (/[a-z]/.test(s)) return s; // al gewone letters (Lidl): zo laten
  const w = s.toLowerCase().split(' ').map((x) => (x === 'ah' ? 'AH' : x));
  if (w[0] && w[0] !== 'AH') w[0] = w[0][0].toUpperCase() + w[0].slice(1);
  return w.join(' ');
}
// Een regel waarvan de prijs verkeerd gelezen is ("KNAKWORST VZS"): alleen de naam. Het laatste stukje gaat eraf als het geen woord lijkt.
function nameOnly(line) {
  const w = line.replace(/[*#|]+/g, ' ').trim().split(/\s+/);
  while (w.length > 1 && (w[w.length - 1].length <= 3 || /[^\p{L}'-]/u.test(w[w.length - 1]))) w.pop();
  const name = w.join(' ');
  return /\p{L}{4}/u.test(name) ? niceName(name) : '';
}
function dateOf(text) {
  const m = /\b(\d{1,2})[-/.](\d{1,2})[-/.](\d{2}|\d{4})\b/.exec(text);
  if (!m) return null;
  const d = Number(m[1]), mo = Number(m[2]), y = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || y < 2000 || y > 2100) return null;
  return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}
function shopOf(lines, text) {
  const head = norm(lines.slice(0, 5).join(' ')), all = norm(text);
  for (const [rx, name] of SHOPS) if (rx.test(head)) return name === 'Lidl' && GERMAN.test(all) ? 'Lidl Duitsland' : name;
  if (/albert\s*heijn/.test(all)) return 'Albert Heijn';
  return '';
}

function parse(text) {
  text = String(text || '');
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const items = [], loose = []; // loose: namen op regels zonder leesbare prijs (ook uit de kop van de bon; die horen nergens bij)
  let deposit = 0, total = null, pending = null;
  const TOTAL = /^totaal\b|^te betalen\b|^summe\b|^zu zahlen\b|^gesamt(betrag)?\b/, STOP = /^(sub\s*)?totaal\b|^te betalen\b|^(zwischen\s*)?summe\b|^zu zahlen\b|^gesamt(betrag)?\b/;
  for (const l of lines) { const n = norm(l); if (TOTAL.test(n)) { const m = PRICE.exec(l); if (m) total = r2(Number(m[2] + '.' + m[3].replace(/[Oo]/g, '0'))); break; } }
  for (const line of lines) {
    const n = norm(line);
    if (STOP.test(n)) break; // daarna: betalen en btw
    if (/\bkg\b.*[x×]|eur\s*\/\s*kg|€\s*\/\s*kg|\/\s*kg\b/i.test(line)) continue; // gewogen: info, het bedrag staat op de productregel
    const q = QTYLINE.exec(line);
    if (q) {
      const qty = Number(q[1]), unit = num(q[2]), prev = items[items.length - 1];
      if (prev && prev.qty === 1 && Math.abs(prev.total - qty * unit) < 0.011) { prev.qty = qty; prev.unit = unit; } else pending = { qty, unit };
      continue;
    }
    const m = PRICE.exec(line);
    if (!m) { if (!INFO.test(line) && !/korting|bonus|actie|statiegeld|emballage|leeggoed|pfand|leergut/i.test(line)) { const l = nameOnly(line); if (l) loose.push(l); } continue; }
    let amount = Number(m[2] + '.' + m[3].replace(/[Oo]/g, '0'));
    if (m[1] || m[4]) amount = -amount;
    let name = line.slice(0, m.index).trim();
    if (!/[A-Za-z]{2}/.test(name)) continue;
    if (INFO.test(name)) continue;
    if (/statiegeld|emballage|leeggoed|pfand|leergut/i.test(name)) { deposit = r2(deposit + amount); continue; }
    if (amount < 0) { const prev = items[items.length - 1]; if (prev) prev.disc = r2(prev.disc + -amount); continue; } // bonus/korting
    let qty = 1, unit = null;
    const pre = /^(\d{1,2})\s*[xX×]\s+/.exec(name);
    if (pre) { qty = Number(pre[1]); name = name.slice(pre[0].length); }
    const inner = /\s(\d{1,4}[,.]\d{2})\s*$/.exec(name);
    if (inner) { unit = num(inner[1]); name = name.slice(0, inner.index).trim(); }
    if (qty === 1 && pending && Math.abs(pending.qty * pending.unit - amount) < 0.011) { qty = pending.qty; unit = pending.unit; }
    pending = null;
    items.push({ name: niceName(name), qty, unit, total: amount, disc: 0 });
  }
  const out = items.map((x) => ({ name: x.name, qty: x.qty, price: r2(x.unit != null && Math.abs(x.unit * x.qty - x.total) < 0.011 ? x.unit : x.total / x.qty), paid: r2(x.total - x.disc) }));
  const sum = r2(out.reduce((a, x) => a + x.paid, 0) + deposit);
  return { shop: shopOf(lines, text), date: dateOf(text), items: out, loose, deposit, total, sum, ok: total == null ? null : Math.abs(sum - total) < 0.02 };
}

// Bonregels koppelen aan producten op je lijstje: elk bonwoord moet het begin zijn van een woord in de naam ("halfv" → halfvolle).
const toks = (s) => norm(s).split(' ').filter((w) => w.length >= 2 && !STORE.has(w) && !/^\d/.test(w) && !/^(l|g|kg|ml|cl|st|stuks|stuk|los)$/.test(w));
function match(receiptItems, listItems) {
  const pairs = [];
  (receiptItems || []).forEach((r, i) => {
    const rt = toks(r.name);
    if (!rt.length) return;
    (listItems || []).forEach((l, j) => {
      const lt = toks(l.name);
      const hit = rt.filter((w) => lt.some((x) => x === w || (w.length >= 3 && x.startsWith(w))));
      const score = hit.length / rt.length;
      if (score < 0.66 || !hit.some((w) => w.length >= 4)) return;
      pairs.push({ i, j, score, extra: lt.length - hit.length, done: l.done ? 1 : 0 });
    });
  });
  pairs.sort((a, b) => b.score - a.score || a.done - b.done || a.extra - b.extra || a.j - b.j);
  const out = (receiptItems || []).map(() => null), used = new Set();
  for (const p of pairs) if (out[p.i] == null && !used.has(p.j)) { out[p.i] = listItems[p.j].id; used.add(p.j); }
  return out;
}

// Voor het samen-lijstje: per bonregel { id, sure } of null. Zeker (dan vinkt de app vanzelf af) is alleen: elk woord op de bon hoort bij een
// woord in de naam én andersom, met minstens één heel woord. Lijkt het er alleen op ("Pindakaas naturel" en "Calvé pindakaas"), dan vraagt
// de app het. Over iets wat al gekocht is, komt geen vraag.
const whole = (a, b) => a === b || (Math.min(a.length, b.length) >= 4 && Math.abs(a.length - b.length) <= 2 && (a.startsWith(b) || b.startsWith(a))); // appel, appels
function link(receiptItems, listItems) {
  const pairs = [];
  (receiptItems || []).forEach((r, i) => {
    const rt = [...new Set(toks(r.name))];
    (listItems || []).forEach((l, j) => {
      const lt = [...new Set(toks(l.name))], part = (w, x) => w.length >= 3 && x.startsWith(w);
      const hits = rt.filter((w) => lt.some((x) => whole(w, x) || part(w, x))), full = rt.some((w) => lt.some((x) => whole(w, x)));
      const covered = lt.filter((x) => rt.some((w) => whole(w, x) || part(w, x))).length;
      if (!hits.some((w) => w.length >= 4) || hits.length / Math.min(rt.length, lt.length) < 0.5) return;
      const sure = full && hits.length === rt.length && covered === lt.length;
      if (sure || !l.done) pairs.push({ i, j, sure, done: !!l.done, score: (hits.length + covered) / (rt.length + lt.length) });
    });
  });
  pairs.sort((a, b) => b.sure - a.sure || a.done - b.done || b.score - a.score || a.i - b.i || a.j - b.j);
  const out = (receiptItems || []).map(() => null), used = new Set();
  for (const p of pairs) if (!out[p.i] && !used.has(p.j)) { out[p.i] = { id: listItems[p.j].id, sure: p.sure }; used.add(p.j); }
  return out;
}

const API = { parse, match, link };
if (typeof module !== 'undefined' && module.exports) module.exports = API; else globalThis.Receipt = API;
