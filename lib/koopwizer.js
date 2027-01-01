// Verse supermarktprijzen van KoopWizer (openbare API, geen sleutel). De app vraagt ze per product of zoekwoord op en legt ze
// bovenop de Checkjebon-gegevens: die blijven staan voor winkels en producten die KoopWizer niet heeft.
// Koppelen: eerst op het artikelnummer van de winkel (staat in de link), anders op precies dezelfde woorden en grootte, en anders
// als nieuw product in die winkel. De gewone regels voor "zelfde product" (lib/match.js) beslissen daarna zoals altijd.
(function (root) {
  const M = () => (typeof module !== 'undefined' && module.exports ? require('./match') : root.Match);
  const DAY = 864e5;
  const KEEP = 7 * DAY, AGAIN = 6 * 3600e3, MAXP = 1500, MAXQ = 300; // bewaren: 7 dagen, hooguit 1500 producten; na 6 uur opnieuw vragen
  const OLD = 7 * DAY;      // ouder: de app zegt erbij dat de prijs oud kan zijn
  const GONE = 30 * DAY;    // zo lang niet gezien: waarschijnlijk niet meer te koop, niet als nieuw product toevoegen
  const SHOP = { albertheijn: 'ah', jumbo: 'jumbo', aldi: 'aldi', lidl: 'lidl', hoogvliet: 'hoogvliet', dirk: 'dirk', vomar: 'vomar',
    dekamarkt: 'dekamarkt', poiesz: 'poiesz', ekoplaza: 'ekoplaza', plus: 'plus', spar: 'spar', coop: 'coop' };
  // Winkels waarvan KoopWizer nu echt prijzen heeft (januari 2027); geen Plus, SPAR of Lidl.
  const LIVE = ['ah', 'jumbo', 'dirk', 'hoogvliet', 'dekamarkt', 'vomar', 'poiesz', 'aldi', 'ekoplaza'];
  // Artikelnummer in de link, alleen bij winkels waar Checkjebon hetzelfde nummer gebruikt (Hoogvliet en DekaMarkt hebben andere).
  const NUM = { ah: /wi(\d+)/, jumbo: /-(\d+[A-Z]{2,4})\/?$/, dirk: /(?:^|\/)(\d+)\/?$/, vomar: /(?:^|\/)(\d+)\/?$/, poiesz: /(?:^|\/)(\d+)\/?$/ };
  const LINKED = ['ah', 'jumbo', 'dirk', 'vomar', 'poiesz'];
  const numOf = (shop, link) => { const m = NUM[shop] && NUM[shop].exec(String(link || '').split(/[?#]/)[0]); return m ? m[1] : ''; };
  const safeDecode = (s) => { try { return decodeURIComponent(s); } catch (e) { return s; } };
  const https = (u) => (/^https:\/\//i.test(String(u || '')) ? String(u) : '');
  const time = (s) => { const t = Date.parse(s || ''); return Number.isFinite(t) ? t : 0; };

  const searchUrl = (q) => 'https://www.koopwizer.com/api/v1/products/search?limit=20&q=' + encodeURIComponent(q);
  // Waar we op zoeken: merk en naam zonder inhoud (zo telt één antwoord voor alle groottes), het merk niet dubbel.
  function queryText({ name, brand, q } = {}) {
    const MM = M(), n = String(q || name || ''), b = q ? '' : String(brand || '').split(',')[0].trim();
    const t = b && !(' ' + MM.norm(n) + ' ').includes(' ' + MM.norm(b) + ' ') ? b + ' ' + n : n;
    return MM.stripSize(t).replace(/\s+/g, ' ').trim().slice(0, 100);
  }

  // "coca-cola-zero-4-x-1-5-liter" → "4 × 1,5 l". Leeg als er geen grootte in staat.
  function sizeIn(text) {
    const s = ' ' + safeDecode(String(text || '')).replace(/[-_/]+/g, ' ') + ' ';
    const it = M().prepareItem({ n: s.replace(/(^|\D)([0-3]) (\d{1,2}) ?(l|liter|kg|kilo)\b/gi, (m, a, x, y, u) => (y === '0' || y === '1' ? m : `${a}${x}.${y} ${u}`)), p: 1, s: '' });
    return it && it.size ? M().sizeLabel(it) : '';
  }
  const slug = (url) => String(url || '').split(/[?#]/)[0].split('/').filter(Boolean).slice(-2).join('/');
  // De grootte van een product: uit de naam en uit de links van de winkels. Spreken die elkaar tegen, dan liever geen grootte.
  function sizeOf(name, urls) {
    const MM = M(), all = [sizeIn(name), ...urls.map((u) => sizeIn(slug(u)))].filter(Boolean).map((s) => ({ s, z: MM.parseSize(s), many: /×/.test(s) }));
    if (!all.length) return '';
    if (all.some((x) => MM.sizeCompare(x.z, all[0].z) !== 'same')) return '';
    return (all.find((x) => x.many) || all[0]).s;
  }

  // Antwoord van de API → alleen wat we nodig hebben. null als het geen bruikbaar antwoord is.
  function parse(json) {
    if (!json || !Array.isArray(json.data)) return null;
    const items = [];
    for (const p of json.data) {
      if (!p || !p.id || !p.name || !Array.isArray(p.offers)) continue;
      const offers = [];
      for (const o of p.offers) {
        const c = o && SHOP[o.retailer], cents = o && o.priceCents, at = o && time(o.observedAt);
        if (!c || !Number.isInteger(cents) || cents <= 0 || !at) continue; // zonder datum tonen we geen prijs
        const was = Number.isInteger(o.regularPriceCents) && o.regularPriceCents > cents ? o.regularPriceCents / 100 : 0;
        const many = o.promo && o.promo.minQuantity > 1 && o.promo.label ? String(o.promo.label).replace(/(\d)\.(\d\d)\b/g, '$1,$2').slice(0, 40) : '';
        offers.push({ c, p: cents / 100, at, u: https(o.url), ...(was ? { was } : {}), ...(many ? { deal: many } : {}), ...((was || many) && o.promo && time(o.promo.validUntil) ? { until: time(o.promo.validUntil) } : {}) });
      }
      if (offers.length) items.push({ id: String(p.id), n: String(p.name).slice(0, 160), b: String(p.brand || '').slice(0, 60), s: sizeOf(p.name, offers.map((o) => o.u)), o: offers });
    }
    const url = https(json.meta && json.meta.canonical);
    return { items, url: /^https:\/\/www\.koopwizer\.com\//.test(url) ? url : 'https://www.koopwizer.com' };
  }

  // Wat de telefoon bewaart: q = gestelde vragen, p = producten.
  const empty = () => ({ q: {}, p: {} });
  const valid = (db) => (db && db.q && db.p && typeof db.q === 'object' && typeof db.p === 'object' ? db : empty());
  function merge(db, key, got, now) {
    for (const it of got.items) db.p[it.id] = { ...it, t: now };
    db.q[key] = { t: now, u: got.url };
    return prune(db, now);
  }
  function prune(db, now) {
    const cut = (o, max) => { const ks = Object.keys(o).filter((k) => { if (!o[k] || now - o[k].t > KEEP) { delete o[k]; return false; } return true; }); if (ks.length > max) ks.sort((a, b) => o[a].t - o[b].t).slice(0, ks.length - max).forEach((k) => delete o[k]); };
    cut(db.q, MAXQ); cut(db.p, MAXP);
    return db;
  }
  const asked = (db, key, now) => { const x = db.q[key]; return x && now - x.t < AGAIN && now >= x.t ? x : null; };

  // Hooguit 45 vragen per minuut vanaf deze telefoon (KoopWizer staat er 60 toe). Geeft 0 (mag) of hoeveel ms wachten.
  function limiter(max = 45, per = 60e3) {
    const log = []; let until = 0;
    return {
      take(now) { while (log.length && now - log[0] >= per) log.shift(); const w = Math.max(until - now, log.length >= max ? per - (now - log[0]) : 0); if (w > 0) return w; log.push(now); return 0; },
      pause(ms, now) { until = Math.max(until, now + ms); },
    };
  }

  const indexes = new WeakMap(); // per geladen Checkjebon-bestand: nummer → product, en woorden + grootte → product
  const wordsKey = (it) => { const t = [...it.tokens].filter((x) => !M().NOISE.has(x)); return (t.length ? t : [...it.tokens]).sort().join(' ') + '|' + (it.size ? it.size.unit + Math.round(it.size.amount) : '') + '|' + it.packs; };
  function indexOf(chain) {
    let x = indexes.get(chain);
    if (!x) {
      x = { num: new Map(), words: new Map(), kw: new Map() };
      for (const it of chain.items) { const n = numOf(chain.key, it.l); if (n) x.num.set(n, it); if (it.size) { const k = wordsKey(it); x.words.set(k, x.words.has(k) ? null : it); } } // null: meer dan één, dus niet zeker
      indexes.set(chain, x);
    }
    return x;
  }

  // Legt de prijzen over de geladen winkels (past die aan). dates: {winkel: tijd} = wanneer de Checkjebon-prijzen van die winkel
  // voor het laatst veranderd zijn; een nieuwere Checkjebon-prijs blijft staan. Geeft de toegevoegde producten terug, per winkel.
  function apply(chains, items, { now, dates = {} }) {
    const MM = M(), by = new Map(chains.map((c) => [c.key, c])), added = [];
    const put = (it, o) => {
      if (it.at && it.at > o.at) return; // we hadden al een nieuwere
      const over = (o.was || o.deal) && o.until && o.until < now; // actie is voorbij: weer de gewone prijs
      it.p = over && o.was ? o.was : o.p; it.at = o.at; it.kw = true; it.url = o.u;
      it.was = !over && o.was ? o.was : 0; it.deal = !over && o.deal ? o.deal : '';
    };
    for (const p of items) {
      const links = new Map();
      for (const o of p.o) { const c = by.get(o.c), n = c && numOf(o.c, o.u), it = n && indexOf(c).num.get(n); if (it) links.set(o, it); }
      // De winkel noemt de grootte apart: die is zekerder dan wat wij uit de link lezen. Verschillen de winkels onderling, dan hoort
      // er bij KoopWizer iets bij elkaar dat niet hetzelfde is: alleen de zekere prijzen bijwerken.
      const known = [...links.values()].filter((it) => it.size), ref = known[0];
      const mixed = known.some((it) => MM.sizeCompare(it.size, ref.size) !== 'same' || (it.packs > 0 && ref.packs > 0 && it.packs !== ref.packs));
      const first = LINKED.map((c) => [...links].find(([o]) => o.c === c)).find(Boolean);
      const own = MM.norm(p.n), name = first ? first[1].n : p.b && !(' ' + own + ' ').includes(' ' + MM.norm(p.b) + ' ') ? p.b + ' ' + p.n : p.n;
      const many = known.find((it) => it.pack > 1), size = ref ? MM.sizeLabel(many || ref).replace(/ \(set\)$/, '') : p.s;
      for (const o of p.o) {
        const it = links.get(o);
        if (it) { if (!(dates[o.c] > o.at)) put(it, o); continue; }
        if (mixed) continue;
        let c = by.get(o.c);
        if (!c) { c = { key: o.c, items: [] }; chains.push(c); by.set(o.c, c); }
        const ix = indexOf(c), had = ix.kw.get(p.id + '|' + o.u);
        if (had) { put(had, o); continue; }
        const nu = MM.prepareItem({ n: name, p: o.p, s: size, l: o.c === 'ah' || o.c === 'jumbo' ? slug(o.u) : '' });
        if (!nu) continue;
        const same = nu.size && ix.words.get(wordsKey(nu));
        if (same && !same.kw) { if (!(dates[o.c] > o.at)) put(same, o); ix.kw.set(p.id + '|' + o.u, same); continue; }
        if (now - o.at > GONE) continue;
        put(nu, o); c.items.push(nu); ix.kw.set(p.id + '|' + o.u, nu); added.push({ key: o.c, item: nu });
      }
    }
    return added;
  }

  // Datum van een prijs: KoopWizer zegt wanneer de prijs gezien is, anders de datum van die winkel bij Checkjebon (0 = onbekend).
  const dateOf = (x, dates) => (x && x.at) || (dates && dates[x && (x.chain || x.key)]) || 0;
  const isOld = (t, now) => !!t && now - t > OLD;
  // {"ah":"2026-05-03", …} → {ah: tijd}
  const readDates = (j) => { const out = {}; for (const [k, v] of Object.entries((j && j.winkels) || {})) { const t = time(v && v.d ? v.d : v); if (t) out[k] = t; } return out; };

  const API = { searchUrl, queryText, sizeIn, sizeOf, parse, empty, valid, merge, prune, asked, limiter, apply, numOf, dateOf, isOld, readDates, SHOP, LIVE, KEEP };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.KoopWizer = API;
})(typeof globalThis !== 'undefined' ? globalThis : this);
