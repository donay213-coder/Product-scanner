'use strict';
// "Maak mijn lijstje goedkoper": voor een product op het lijstje hetzelfde soort product van een ander (vaak eigen) merk, dat
// bij de kassa echt minder kost. Streng: liever niets dan iets anders. "Spaghetti" is geen macaroni, volle melk geen halfvolle,
// cola zero geen cola, en een kleiner pak is niet goedkoper.
(function (root) {
  const isNode = typeof module !== 'undefined' && module.exports;
  const M = isNode ? require('./match') : root.Match;
  const S = isNode ? require('./search') : root.Search;
  const R = isNode ? require('./real') : root.Real;
  const A = isNode ? require('./aisles') : root.Aisles;

  // Merken waarbij de naam niet zegt wat het is ("Nutella 400 g"): zo heet dat bij andere merken.
  const CALLED = [[/^coca cola\b|^pepsi\b/, 'cola'], [/^nutella\b/, 'hazelnootpasta'], [/^red ?bull\b/, 'energy drink'], [/^fanta orange\b/, 'sinas'], [/^(7 ?up|sprite)\b/, 'lemon lime'],
    [/^dreft (original )?(afwas|platinum)/, 'afwasmiddel'], [/^chocomel\b/, 'chocolademelk'], [/^philadelphia\b/, 'roomkaas'], [/^becel (olie|original)/, 'margarine']];
  // Woorden die niets veranderen aan wat het is: verpakking, maat, reclame.
  const EMPTY = new Set(`
    per stuk stuks st ca los pak pakje zak zakje pot potje fles flesje blik blikje blikjes bus doos doosje tray rol rollen kuipje beker net krat voordeel voordeelpak
    voordeelverpakking grootverpakking familiepak xl extra groot grote klein kleine maxi original originele origineel klassiek klassieke classic traditioneel traditionele
    echte echt lekkere heerlijke hollands hollandse nederlands nederlandse italiaanse italiaans de het een en met van voor in uit naar s m l no nr n vers verse pet multipack
    nieuw nieuwe beste kwaliteit standaard regular pack xxl wikkel knijpfles smeuige langlekker authentiek`.trim().split(/\s+/));
  const wordsOf = (s) => M.canon(M.stripSize(String(s || ''))).split(' ').filter((w) => w && !/^\d/.test(w) && !EMPTY.has(w));
  const same = (a, b) => a === b || S.stem(a) === S.stem(b) || S.sameWord(a, b);

  // Wat is dit voor product, zonder het merk? row: een resultaat van Search.searchLocal. '' = dat weten we niet.
  function kindOf(row) {
    const nn = M.canon(M.stripSize(row.name)), c = CALLED.find(([re]) => re.test(nn));
    if (c) return [c[1], ...nn.replace(c[0], ' ').split(' ').filter((w) => M.isVariant(w))].join(' ');
    return row.own || '';
  }
  // Kenmerken die gelijk moeten zijn: zero, halfvol, smaken, biologisch (ook als dat alleen in het merk staat), 0%, 48+.
  const isBio = (row) => /(^| )(bio|biologische?|ekoplaza|eko|organic|zonnatura|demeter)( |$)|(^| )bio[a-z+]/.test(M.norm(row.name));
  function feats(row, ws) {
    const f = new Set(ws.flatMap((w) => [...M.tokens(w)]).map((t) => M.variantOf(t) || (/^(decafe|cafeinevrije?)$/.test(t) ? 'cafeinevrij' : '')).filter(Boolean));
    for (const t of M.tokens(row.name)) { const v = M.variantOf(t); if (M.KENMERK.has(v)) f.add(v); } // "AH Glutenvrij" is het merk, maar het telt wel
    if (isBio(row)) f.add('bio');
    for (const m of String(row.name).matchAll(/(\d+(?:[.,]\d+)?)[\s-]*(%|\+|laags)/gi)) if (m[1] !== '100') f.add(m[1].replace(',', '.') + m[2].toLowerCase());
    return [...f].sort().join(' ');
  }
  // Een woord dat zegt wat het is ("pindakaas", "halfvolle", "rood"); de rest is reclame of iets wat we niet kennen ("smeuïge", "sriracha").
  const COLOR = /^(rode?|witte?|groene?|zwarte?|gele?|bruine?|volkoren|meergranen|naturel|jonge?|oude?|belegen|geraspte?|gerookte?|plakken|blokjes|vloeibare?|poeder|diepvries|houdbare?|dames|heren|kinder|baby|gevoelige|sensitive|hond|kat|stukjes?|crunchy|smooth|nootjes|nacho|ribbel|lentil|linzen|vezelrijk|proteine|porteine|vegan|plantaardige?|donkere?|mild|milde|kaneel|decafe|recycled|.{3,}smaak)$/;
  const known = (w) => M.isVariant(w) || COLOR.test(w) || !!A.byName(w);
  const heads = (row) => wordsOf(kindOf(row)).filter(known);
  // Waar de app de prijzen van opvraagt: "smeuïge pindakaas regular" → "pindakaas". '' = dat weten we niet.
  const askText = (row) => { const h = heads(row); return h.some((w) => A.byName(w) && !M.isVariant(w)) ? h.join(' ') : ''; };

  // null: iets anders. Anders de woorden van a die bij b niet genoemd worden ([] = precies hetzelfde soort).
  function compare(a, b) {
    const x = wordsOf(kindOf(a)), y = wordsOf(kindOf(b));
    if (!x.length || !y.length || feats(a, x) !== feats(b, y) || !y.every((w) => x.some((v) => same(w, v)))) return null;
    const left = x.filter((w) => !y.some((v) => same(w, v)));
    const most = A.byName(askText(a)) === 'drogist' ? 0 : 2; // bij shampoo en douchegel gaat het juist om de geur
    return left.some(known) || left.length > most ? null : left;
  }
  const sizeOf = (r) => M.parseSize(r.size) || M.parseSize(r.name);
  const packs = (t) => { const m = /(?:^|\s)(\d+)\s*(?:[×x](?![a-z])|-?\s*(?:pack|pk)(?![a-z]))/i.exec(String(t || '')); return m ? Number(m[1]) : 1; };
  const pieces = (r) => packs(r.size);
  // "12x" of "3-pack" in de naam en 350 g als maat, of "3 × 1 stuk": hoeveel krijg je dan?
  const unclear = (r) => (packs(r.size) === 1 && packs(r.name) > 1) || /[×x]\s*1\s*stuk/.test(r.size || '');
  const r2 = (x) => Math.round(x * 100) / 100;

  // old: het product op het lijstje (resultaat van searchLocal), rows: wat er nog meer is, price(row) → {price, shop, at} of null.
  // Geeft het goedkoopste zelfde soort product dat minstens min scheelt, of null. left: wat er bij het oude product nog bij staat.
  function find(old, rows, { price, min = 0.1, less = 0.9, more = 1.6 } = {}) {
    const z = sizeOf(old), now = price(old);
    if (!askText(old) || !z || unclear(old) || !now || !(now.price > 0)) return null;
    const one = z.amount / pieces(old), c = [], all = []; let other = 0;
    for (const r of rows || []) {
      if (r.q === old.q || !kindOf(r) || unclear(r)) continue;
      const y = sizeOf(r), left = y && compare(old, r);if (!left || (R && !R.isIt(askText(old), r.name, r))) continue;
      if (y.unit === z.unit) for (const o of r.offers || []) if (o.price > 0) all.push(o.price / y.amount); // bij welke winkel dan ook
      const p = price(r);if (!p) continue;
      if (y.unit !== z.unit) { other++; continue; }
      c.push({ row: r, price: p.price, shop: p.shop, at: p.at || 0, save: r2(now.price - p.price), amount: y.amount, each: y.amount / pieces(r), per: p.price / y.amount, left });
    }
    if (z.unit === 'st' && other > c.length) return null; // "6 stuks" melk: dan weten we niet hoeveel erin zit
    c.sort((a, b) => a.per - b.per);
    // Veel goedkoper dan alle andere (of dan wat je nu hebt) is vaak een fout in de gegevens, behalve als een tweede winkel ook zo goedkoop is.
    const bevestigd = (x) => all.filter((per) => per <= x.per * 1.6).length > 1;
    while (c.length && !bevestigd(c[0]) && c[0].per < 0.5 * (c[1] ? c[1].per : (now.price / z.amount) * 0.5)) c.shift();
    return c.filter((x) => x.save >= min && x.per < now.price / z.amount && x.amount >= z.amount * less && x.amount <= z.amount * more && x.each >= one * 0.6 && x.each <= one * 1.7)
      .sort((a, b) => a.left.length - b.left.length || a.price - b.price || b.amount - a.amount)[0] || null;
  }

  // Het product op het lijstje terugvinden tussen de winkelproducten. Een gescand product heeft een merk en een naam (it.mq);
  // kennen de winkels het niet onder die naam, dan maken we er zelf iets van.
  const full = (r) => M.norm(r.name + (r.size && !M.norm(r.name).includes(M.norm(r.size)) ? ' ' + r.size : ''));
  function rowOf(it, rows) {
    const n = M.norm(it.name), hit = (rows || []).find((r) => r.own && (full(r) === n || (it.q && r.q === it.q)));
    if (hit) return hit;
    const mq = it.mq || {}, name = mq.name || it.name, b = new Set(M.canon(String(mq.brand || '').split(',')[0]).split(' ').filter(Boolean));
    if (!mq.name && !it.q) return null;
    let own = M.canon(M.stripSize(name)).split(' ').filter((w) => !b.has(w));
    if (!b.size) while (own.length > 1 && !known(own[0])) own = own.slice(1); // merk onbekend: meestal staat het vooraan
    return { name: [mq.brand && !M.norm(name).includes(M.norm(String(mq.brand).split(',')[0])) ? String(mq.brand).split(',')[0] : '', name].filter(Boolean).join(' '), size: mq.qty || (M.parseSize(it.name) ? it.name : ''), own: own.join(' '), q: it.q || it.ean || it.name, offers: [] };
  }

  const API = { kindOf, askText, compare, find, rowOf };
  if (isNode) module.exports = API; else root.Cheaper = API;
})(typeof globalThis !== 'undefined' ? globalThis : this);
