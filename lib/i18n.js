// Vertaallaag: zet de Nederlandse teksten op het scherm om naar een andere taal, zonder de app zelf te veranderen.
// Woordenlijst: [[nederlands, vertaling], …]. In het Nederlands staat ⟨x⟩ voor iets dat wisselt (naam, prijs, zinsdeel) en
// ⟨n⟩ voor een getal; in de vertaling ⟨1⟩, ⟨2⟩ … voor die stukken, en ⟨s1⟩ voor een meervouds-s (leeg als stuk 1 "1" is).
// Begint de Nederlandse tekst met §, dan geldt hij alleen binnen een andere zin (bv. "A en B" in "Alles bij A en B"),
// zodat productnamen als "Mix Puur en Vanille" niet worden vertaald.
// Veiligheid: een stuk dat de vertaling niet gebruikt, mag hooguit 20 tekens zijn (aan begin of eind 3); anders telt het patroon niet
// (zo slokt een kort patroon als "⟨x⟩ winkel⟨x⟩" geen hele zin op). Wat met " · " is samengesteld, wordt per deel vertaald.
// Elementen met translate="no" blijven zoals ze zijn.
(function (root) {
  const norm = (s) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
  const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const DROP_MAX = 20;

  function compile(pairs) {
    const exact = new Map(), pats = [], inner = [];
    for (const [nl0, tr] of pairs || []) {
      let k = norm(nl0);
      const only = k.startsWith('§');
      if (only) k = k.slice(1);
      if (!k) continue;
      if (!/⟨[xn]⟩/.test(k)) { if (!only) exact.set(k, tr); continue; }
      const parts = k.split(/(⟨[xn]⟩)/);
      const re = new RegExp('^' + parts.map((p) => (p === '⟨x⟩' ? '(.*?)' : p === '⟨n⟩' ? '(\\d+(?:[.,]\\d+)?)' : escRe(p))).join('') + '$');
      const n = parts.filter((p) => p === '⟨x⟩' || p === '⟨n⟩').length, used = new Set([...String(tr).matchAll(/⟨s?(\d)⟩/g)].map((m) => +m[1]));
      // Ongebruikt stuk aan het begin of eind (meervoud: "en", "s") hooguit 3 tekens, in het midden hooguit 20.
      const caps = parts.map((p, j) => (p === '⟨x⟩' || p === '⟨n⟩' ? j : -1)).filter((j) => j >= 0);
      const edge = (j) => parts.slice(0, j).every((p) => !p) || parts.slice(j + 1).every((p) => !p);
      const unused = Array.from({ length: n }, (_, i) => i + 1).filter((i) => !used.has(i)).map((i) => [i, edge(caps[i - 1]) ? 3 : DROP_MAX]);
      const pat = { re, tr, lit: k.replace(/⟨[xn]⟩/g, '').length, dot: k.includes(' · '), unused };
      (only ? inner : pats).push(pat);
    }
    const bySpec = (a, b) => b.lit - a.lit; // meest specifiek (meeste vaste tekst) eerst
    pats.sort(bySpec);
    inner.sort(bySpec);
    return { exact, pats, inner };
  }

  function fill(tr, caps, D) {
    return tr.replace(/⟨(s?)(\d)⟩/g, (m, s, i) => {
      const c = caps[+i - 1] == null ? '' : caps[+i - 1];
      if (s) return norm(c) === '1' ? '' : 's';
      const w = /^(\s*)((?:[·,;:]\s+)?)([\s\S]*?)(\s*)$/.exec(c), t = translate(norm(w[3]), D, false, true); // ook stukken met " · " erin
      return t == null ? c : w[1] + w[2] + t + w[4];
    });
  }
  // multi: tekst met meerdere zinnen; dan mag een stuk (⟨x⟩) niet over een zinsgrens heen lopen (anders slokt een patroon
  // van één zin de volgende zin op, die dan onvertaald blijft).
  function tryPats(list, s, D, multi) {
    for (const p of list) {
      const m = p.re.exec(s);
      if (!m) continue;
      if (p.unused.some(([i, max]) => norm(m[i]).length > max)) continue;
      if (multi && m.slice(1).some((c) => /[.!?]\s+\S/.test(c || ''))) continue;
      return fill(p.tr, m.slice(1), D);
    }
    return null;
  }

  // Vertaling van een (genormaliseerde) tekst, of null als er niets te vertalen is.
  // part: deel van een " · "-tekst (niet verder splitsen); piece: stuk binnen een zin (dan gelden ook §-patronen).
  function translate(s, D, part, piece) {
    if (!s || !/[A-Za-zÀ-ÿ]/.test(s)) return null;
    const ex = D.exact.get(s);
    if (ex != null) return ex;
    if (!part && s.includes(' · ')) {
      const whole = tryPats(D.pats.filter((p) => p.dot), s, D);
      if (whole != null) return whole;
      let changed = false;
      const out = s.split(' · ').map((x) => { const t = translate(x, D, true, true); if (t != null) { changed = true; return t; } return x; }); // delen: ook §-patronen
      return changed ? out.join(' · ') : null;
    }
    if (/[.!?]$/.test(s)) { const ex2 = D.exact.get(s.slice(0, -1)); if (ex2 != null) return ex2 + s.slice(-1); } // zonder punt in de woordenlijst
    const sents = s.split(/(?<=[.!?])\s+(?=\S)/), weak = (p) => p.lit <= 3; // "⟨x⟩: ⟨x⟩" e.d.
    const t = tryPats(sents.length > 1 ? D.pats.filter((p) => !weak(p)) : D.pats, s, D, sents.length > 1) ?? (piece ? tryPats(D.inner, s, D) : null);
    if (t != null) return t;
    // Alinea met meerdere zinnen zonder eigen vertaling: per zin (algemene patronen pas daarna).
    if (sents.length > 1) {
      let changed = false;
      const out = sents.map((x) => { const r = translate(x, D, part, piece); if (r != null) { changed = true; return r; } return x; });
      if (changed) return out.join(' ');
      return tryPats(D.pats.filter(weak), s, D);
    }
    return null;
  }

  // Tekst zoals hij op de pagina staat (witruimte eromheen blijft).
  function text(s, D) {
    const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(String(s == null ? '' : s));
    const t = translate(norm(m[2]), D);
    return t == null ? null : m[1] + t + m[3];
  }

  // Op de pagina: nu alles, daarna alles wat de app tekent (MutationObserver).
  const ATTRS = ['placeholder', 'aria-label', 'title', 'alt'];
  const skip = (el) => !!(el && el.closest && el.closest('script,style,[translate="no"]'));
  function walk(n, D, done) {
    if (n.nodeType === 3) {
      if (skip(n.parentElement) || done.get(n) === n.data) return;
      const t = text(n.data, D);
      if (t != null && t !== n.data) n.data = t;
      done.set(n, n.data);
    } else if (n.nodeType === 1 && !skip(n)) {
      for (const a of ATTRS) { const v = n.getAttribute(a); if (v) { const t = text(v, D); if (t != null && t !== v) n.setAttribute(a, t); } }
      for (const c of Array.from(n.childNodes)) walk(c, D, done);
    }
  }
  function start(rootNode, pairs) {
    const D = compile(pairs), done = new WeakMap();
    walk(rootNode, D, done);
    const mo = new MutationObserver((ms) => {
      for (const m of ms) {
        if (m.type === 'characterData') walk(m.target, D, done);
        else if (m.type === 'attributes') { const v = m.target.getAttribute(m.attributeName); if (v && !skip(m.target)) { const t = text(v, D); if (t != null && t !== v) m.target.setAttribute(m.attributeName, t); } }
        else for (const a of m.addedNodes) walk(a, D, done);
      }
    });
    mo.observe(rootNode, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
    return { D, stop: () => mo.disconnect(), t: (s) => { const r = text(s, D); return r == null ? s : r; } };
  }

  const API = { norm, compile, translate, text, start };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.I18n = API;
})(typeof globalThis !== 'undefined' ? globalThis : this);
