// Gedeelde prijzen: wat andere gebruikers in de winkel zagen (worker/prijzen.mjs telt de meldingen).
// Bij een prijs van een bron hoort een uitkomst alleen zolang die bron dezelfde prijs geeft: {a: artikel, w: die prijs, p: wat de meesten zagen}.
// Bij een winkel zonder bron hoort hij bij de barcode of de naam. ok: genoeg mensen zijn het eens. tie: twee prijzen even vaak.
(function (root) {
  const MM = () => (typeof module !== 'undefined' && module.exports ? require('./match') : root.Match);
  const cents = (n) => Math.round(Number(n) * 100), price = (n) => typeof n === 'number' && n > 0 && n < 1000;
  const good = (o) => !!o && price(o.p) && o.c > 0;
  const empty = () => ({ t: 0, fix: {}, items: [] });
  // Antwoord van de server → {fix: {"artikel~695": uitkomst}, items: [uitkomst]}. null: geen bruikbaar antwoord.
  function parse(j, now) {
    if (!j || !Array.isArray(j.items)) return null;
    const out = { t: now, fix: {}, items: j.items.filter((o) => good(o) && o.s && o.n).slice(0, 6000) };
    for (const o of Array.isArray(j.fix) ? j.fix : []) if (good(o) && o.a && price(o.w)) out.fix[o.a + '~' + cents(o.w)] = o;
    return out;
  }
  const valid = (db) => (db && db.fix && Array.isArray(db.items) ? db : empty());
  const live = (o, today) => !!o && !(o.x && o.x < today);
  // Wat zien anderen bij dit artikel, als de bron deze prijs geeft?
  function seen(db, art, src, today) { const o = art && db ? db.fix[art + '~' + cents(src)] : null; return live(o, today) ? o : null; }
  // Zet een uitkomst op een product of een prijsregel (p: naam van het veld met de prijs). Genoeg mensen: die prijs geldt. Anders staat hij er alleen bij.
  function put(x, o, p = 'p') {
    delete x.seen; delete x.src; delete x.hint; delete x.per;
    if (!o) return x;
    if (!o.ok) { x.hint = { p: o.p, c: o.c, ...(o.tie ? { tie: 1 } : {}), ...(o.u ? { u: o.u } : {}) }; return x; }
    x.src = x[p]; x[p] = o.p; x.seen = o.c; if (o.u) x.per = o.u;
    return x;
  }
  // Prijzen bij winkels zonder bron, voor één product. q: lib/match.js buildQuery. Per winkel de uitkomst met de meeste mensen.
  function rows(db, q, code, keyOf, today) {
    const M = MM(), out = [], list = (db ? db.items : []).filter((o) => live(o, today)), name = (s) => M.canon(M.stripSize(s));
    const add = (o, unit) => { if (o && !out.some((r) => r.o === o)) out.push({ o, unit, chain: keyOf(o.s) }); };
    const unit = (o) => { if (o.u) return { v: o.p, label: o.u === 'kg' ? 'kg' : 'stuk' }; const it = M.prepareItem({ n: o.n, p: o.p, s: '' }), u = it && M.unitPrice(o.p, it.size); return u ? { v: Math.round(u.v * 100) / 100, label: u.label } : null; };
    for (const o of list) if (code && o.e === code) add(o, unit(o));
    if (q && q.tokens.size && q.size) {
      const by = new Map();
      list.forEach((o, i) => { const it = M.prepareItem({ n: o.n, p: o.p, s: '', l: String(i) }); if (!it || !it.size) return; const k = keyOf(o.s); if (!by.has(k)) by.set(k, []); by.get(k).push(it); });
      for (const m of M.findSame([...by].map(([key, items]) => ({ key, items })), q)) add(list[+m.link], m.unit);
    } else if (q && q.text) { const n = name(q.text); for (const o of list) if (n && !M.parseSize(o.n) && name(o.n) === n) add(o, unit(o)); } // los fruit of groente, zonder inhoud: precies dezelfde naam
    out.sort((a, b) => !!b.o.ok - !!a.o.ok || b.o.c - a.o.c || (b.o.d > a.o.d ? 1 : -1));
    return out.filter((r, i) => out.findIndex((x) => x.chain === r.chain) === i);
  }
  const people = (n) => (n === 1 ? '1 persoon' : n + ' mensen');
  // Waar een melding bij hoort. De code maakt de telefoon uit een eigen geheim en dit: voor elk product een andere.
  const keyOf = (x) => x.a || `${x.s}|${x.e || MM().norm(x.n)}`.toLowerCase();
  async function code(secret, key, C = root.crypto) {
    const d = await C.subtle.digest('SHA-256', new TextEncoder().encode(secret + '|' + key));
    return [...new Uint8Array(d)].slice(0, 8).map((b) => b.toString(16).padStart(2, '0')).join('');
  }
  const API = { parse, valid, empty, seen, put, rows, people, keyOf, code, live };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.Gemeld = API;
})(typeof globalThis !== 'undefined' ? globalThis : this);
