// Supermarktprijzen van KoopWizer (openbare API, geen sleutel). De app vraagt ze per product of zoekwoord op, bewaart de antwoorden
// een paar dagen op de telefoon en maakt er per winkel een lijst producten van. De gewone regels voor "zelfde product"
// (lib/match.js) beslissen daarna zoals altijd.
(function (root) {
  const M = () => (typeof module !== 'undefined' && module.exports ? require('./match') : root.Match);
  const A = () => (typeof module !== 'undefined' && module.exports ? require('./aisles') : root.Aisles);
  const G = () => (typeof module !== 'undefined' && module.exports ? require('./gemeld') : root.Gemeld);
  const DAY = 864e5;
  const KEEP = 7 * DAY, AGAIN = 6 * 3600e3, MAXP = 3000, MAXQ = 300; // bewaren: 7 dagen, hooguit 3000 producten; na 6 uur opnieuw vragen
  const OLD = 7 * DAY;      // ouder: de app zegt erbij dat de prijs oud kan zijn
  const GONE = 90 * DAY;    // zo lang niet gezien: waarschijnlijk niet meer te koop (huismerken van AH kijkt KoopWizer maar eens in de paar maanden na)
  const SHOP = { albertheijn: 'ah', jumbo: 'jumbo', aldi: 'aldi', lidl: 'lidl', hoogvliet: 'hoogvliet', dirk: 'dirk', vomar: 'vomar',
    dekamarkt: 'dekamarkt', poiesz: 'poiesz', ekoplaza: 'ekoplaza', plus: 'plus', spar: 'spar', coop: 'coop' };
  // Januari 2027: geen Plus, SPAR en Coop, en van Lidl maar een klein deel. Daarvan komen de aanbiedingen van PrijsProfeet.
  const safeDecode = (s) => { try { return decodeURIComponent(s); } catch (e) { return s; } };
  const https = (u) => (/^https:\/\//i.test(String(u || '')) ? String(u) : '');
  const time = (s) => { const t = Date.parse(s || ''); return Number.isFinite(t) ? t : 0; };

  const LIMIT = 20; // meer geeft KoopWizer niet per vraag
  const searchUrl = (q, cheap) => `https://www.koopwizer.com/api/v1/products/search?limit=${LIMIT}&q=` + encodeURIComponent(q) + (cheap ? '&sort=cheapest' : '');
  // Waar we op zoeken: merk en naam zonder inhoud (zo telt één antwoord voor alle groottes), het merk niet dubbel.
  function queryText({ name, brand, q } = {}) {
    const MM = M(), n = String(q || name || ''), b = q ? '' : String(brand || '').split(',')[0].trim();
    const t = b && !(' ' + MM.norm(n) + ' ').includes(' ' + MM.norm(b) + ' ') ? b + ' ' + n : n;
    return CALLED.reduce((s, [re, w]) => s.replace(re, w), asShop(MM.stripSize(t))).replace(/\balbert\s+heijn\b/gi, 'AH').replace(/\s+/g, ' ').trim().slice(0, 100); // het huismerk heet daar AH
  }

  // "coca-cola-zero-4-x-1-5-liter" → "4 × 1,5 l". Leeg als er geen grootte in staat.
  function sizeIn(text) {
    const s = ' ' + safeDecode(String(text || '')).replace(/[-_/]+/g, ' ') + ' ';
    const it = M().prepareItem({ n: s.replace(/(^|\D)([0-3]) (\d{1,2}) ?(l|liter|kg|kilo)\b/gi, (m, a, x, y, u) => (y === '0' || y === '1' ? m : `${a}${x}.${y} ${u}`)), p: 1, s: '' });
    return it && it.size ? M().sizeLabel(it) : '';
  }
  const slug = (url) => String(url || '').split(/[?#]/)[0].split('/').filter(Boolean).slice(-2).join('/');
  // De grootte van een product: uit de naam en uit de links van de winkels. "8 stuks" telt niet als een ander "8 × 25 cl" zegt.
  // Spreken ze elkaar tegen, dan hoort er bij KoopWizer iets bij elkaar dat niet hetzelfde is: '' (dan telt alleen de eigen link).
  function sizeOf(name, urls) {
    const MM = M(), all = [sizeIn(name), ...urls.map((u) => sizeIn(slug(u)))].filter(Boolean).map((s) => ({ s, z: MM.parseSize(s), many: /×/.test(s) }));
    const real = all.filter((x) => x.z && x.z.unit !== 'st'), use = real.length ? real : all;
    if (!use.length || use.some((x) => MM.sizeCompare(x.z, use[0].z) !== 'same')) return '';
    return (use.find((x) => x.many) || use[0]).s;
  }

  // Het merk: '' als KoopWizer zegt dat het er geen heeft, undefined als het onbekend is (dan raadt lib/match.js het uit de naam).
  const brandOf = (b) => (!b ? undefined : /merkloos|onbekend/i.test(b) ? '' : String(b).slice(0, 60));
  // Zoekt iemand een soort ("halfvolle melk") en geen merk? Dan staat geen enkel merk uit het antwoord in de vraag, en vraagt de app
  // ook de goedkoopste op: anders staan er vooral bekende merken tussen en mist het huismerk.
  function isPlain(text, items) {
    const MM = M(), t = ' ' + MM.norm(text) + ' ';
    return !items.some((it) => { const b = MM.norm(it.b || ''); return b && t.includes(' ' + b + ' '); });
  }

  // Op een gewoon woord voor iets vers geeft KoopWizer vooral pakken en potten (tomaten → ketchup, bloem → snijbloemen).
  // Bij deze woorden vraagt de app in plaats van de goedkoopste het verse product zoals het bij de winkels heet.
  const FRESH = [[/^toma(at|ten)$/, 'trostomaten'], [/^sinaasappel(s|en)?$/, 'handsinaasappels'], [/^wortel(s|en|tjes)?$/, 'winterpeen'],
    [/^sla$/, 'ijsbergsla'], [/^(ei|eieren|eitjes)$/, 'scharreleieren'], [/^bloem$/, 'tarwebloem'], [/^suiker$/, 'kristalsuiker'], [/^gehakt$/, 'half om half gehakt'], [/^appel(s|en)?$/, 'elstar appels'], [/^paprikas?$/, 'paprika rood'],
    [/^kip$/, 'kipfilet'], [/^ui(en)?$/, 'gele uien'], [/^kaas$/, 'kaas 48+'], [/^zalm$/, 'zalmfilet'], [/^vis$/, 'visfilet'], [/^ham$/, 'achterham'], [/^pe(er|ren)$/, 'conference peren'], [/^druif$|^druiven$/, 'witte druiven'], [/^(room)?boter$/, 'roomboter ongezouten'], [/^eend$/, 'eendenborst']];
  // Plantaardige melk mag in de winkel geen melk heten; gemberbier heet er ginger beer.
  const CALLED = [[/\bhaver ?melk\b/gi, 'haverdrink'], [/\bamandel ?melk\b/gi, 'amandeldrink'], [/\bsoja ?melk\b/gi, 'sojadrink'], [/\brijst ?melk\b/gi, 'rijstdrink'], [/\bgemberbier\b/gi, 'ginger beer']];
  // "Redbull" → "red bull"; staat er niets in dat anders heet, dan blijft de tekst zoals hij was.
  const asShop = (s) => { const MM = M(), n = MM.norm(s), t = MM.typed(n); return t === n ? s : t; };
  // De tweede vraag bij een soort: {q, cheap}. null als iemand een merk zocht: dan is één antwoord genoeg.
  function second(text, items) { return items.length && isPlain(text, items) ? ahead(text) : null; }
  // Dezelfde vraag, maar al te stellen voordat het eerste antwoord er is (bij een gewoon woord als "melk"): dat scheelt de helft van het wachten.
  function ahead(text) {
    const t = M().norm(text), f = FRESH.find(([re]) => re.test(t));
    return f ? { q: f[1], cheap: false } : { q: text, cheap: true };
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
      if (!offers.length) continue;
      const s = sizeOf(p.name, offers.map((o) => o.u));
      if (!s) for (const o of offers) { const z = sizeIn(slug(o.u)) || sizeIn(p.name); if (z) o.s = z; } // geen grootte voor allemaal: per winkel wat in de eigen link staat
      const AA = A(), a = AA && AA.byShop ? AA.byShop(p.categories, p.name) : null; // afdeling, zoals de winkels hem indelen
      items.push({ id: String(p.id), n: String(p.name).slice(0, 160), b: brandOf(p.brand), s, ...(a ? { a } : {}), o: offers });
    }
    const url = https(json.meta && json.meta.canonical);
    return { items, all: json.data.length < LIMIT, url: /^https:\/\/www\.koopwizer\.com\//.test(url) ? url : 'https://www.koopwizer.com' }; // all: dit is alles wat er is
  }

  // Wat de telefoon bewaart: q = gestelde vragen, p = producten.
  const empty = () => ({ q: {}, p: {} });
  const valid = (db) => (db && db.q && db.p && typeof db.q === 'object' && typeof db.p === 'object' ? db : empty());
  // Bewaart een antwoord. Zet got.gone als er iets verdwenen is (een winkel heeft het product niet meer): dan moeten de lijsten per
  // winkel opnieuw. Een product dat helemaal wegblijft telt alleen als weg als we het hele antwoord hebben (got.all).
  // got.half: de goedkoopste konden nog niet gevraagd worden; dan mag dezelfde vraag over vijf minuten opnieuw.
  function merge(db, key, got, now) {
    const ids = got.items.map((it) => it.id), stays = (o, list) => list.some((n) => n.c === o.c && n.u === o.u);
    if (got.all) for (const id of (db.q[key] || {}).i || []) if (db.p[id] && !ids.includes(id)) { delete db.p[id]; got.gone = true; }
    for (const it of got.items) {
      if (db.p[it.id] && !db.p[it.id].o.every((o) => stays(o, it.o))) got.gone = true;
      db.p[it.id] = { ...it, t: now };
    }
    db.q[key] = { t: got.half ? now - AGAIN + 5 * 60e3 : now, u: got.url, i: ids };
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
      room(now) { while (log.length && now - log[0] >= per) log.shift(); return until > now ? 0 : max - log.length; }, // hoeveel er nu nog mogen
      pause(ms, now) { until = Math.max(until, now + ms); },
    };
  }

  // Eén product in een winkel. bt: de woorden van het merk (leeg: geen merk, ontbreekt: onbekend), zodat "halfvolle melk" ook "Melkan Halfvolle melk" vindt.
  function item({ name, brand, price, size, link }) {
    const MM = M(), b = String(brand || ''), n = b && !(' ' + MM.norm(name) + ' ').includes(' ' + MM.norm(b) + ' ') ? b + ' ' + name : name;
    const it = MM.prepareItem({ n, p: price, s: size || '', l: link || '' });
    if (it && brand != null) it.bt = new Set(MM.tokens(b));
    if (it && b) { const k = MM.canon(MM.stripSize(name)), bk = MM.canon(b) + ' '; it.own = k.startsWith(bk) ? k.slice(bk.length) : k; } // de naam zonder merk, voor het zoeken op een soort
    return it;
  }
  // Artikel bij de winkel, voor bestellen (lib/order.js): AH "wi220739/calve-pindakaas-pot", Jumbo "calve-pindakaas-650-g-216435STK".
  const linkOf = (o) => (o.c === 'ah' ? slug(o.u) : o.c === 'jumbo' ? slug(o.u).split('/').pop() : '');
  const indexes = new WeakMap(); // per winkel: product bij KoopWizer → product in onze lijst
  // Zet de producten uit de antwoorden in de winkels (past die aan). Geeft de nieuwe producten terug, per winkel.
  function apply(chains, items, { now }) {
    const by = new Map(chains.map((c) => [c.key, c])), added = [];
    const put = (it, o) => {
      if (it.kat && it.kat > o.at) return; // we hadden al een nieuwere
      const over = (o.was || o.deal) && o.until && o.until < now; // actie is voorbij: weer de gewone prijs
      it.p = over && o.was ? o.was : o.p; it.at = o.at; it.kw = true; it.url = o.u;
      it.was = !over && o.was ? o.was : 0; it.deal = !over && o.deal ? o.deal : '';
      it.kp = it.p; it.kwas = it.was; it.kat = o.at; it.ok = false; it.fix = ''; // wat KoopWizer zelf zegt, voor correct()
    };
    for (const p of items) for (const o of p.o) {
      if (now - o.at > GONE) continue;
      let c = by.get(o.c);
      if (!c) { c = { key: o.c, items: [] }; chains.push(c); by.set(o.c, c); }
      let ix = indexes.get(c);
      if (!ix) indexes.set(c, (ix = new Map()));
      const id = p.id + '|' + o.u, had = ix.get(id);
      if (had) { put(had, o); continue; }
      const nu = item({ name: p.n, brand: p.b, price: o.p, size: p.s || o.s, link: linkOf(o) });
      if (!nu) continue;
      if (p.a) nu.aisle = p.a;
      put(nu, o); c.items.push(nu); ix.set(id, nu); added.push({ key: o.c, item: nu });
    }
    return added;
  }

  // ---- Klopt de prijs? ----
  // Januari 2027 vergeleken met de gewone prijzen van PrijsProfeet: bij Albert Heijn en Jumbo was een kwart tot een derde van de prijzen
  // verouderd (bijna altijd te laag, meestal minder dan 10%), terwijl KoopWizer er de datum van vannacht bij zet. Bij Dirk, DekaMarkt,
  // Hoogvliet en Poiesz klopte alles.
  const BEHIND = new Set(['ah', 'jumbo']), GAP = 0.1;
  // Zelfde artikel bij dezelfde winkel, in welke bron dan ook: Jumbo en AH hebben een artikelnummer in de link.
  function artOf(chain, url) {
    const u = safeDecode(String(url || '')).split(/[?#]/)[0].replace(/\/+$/, '');
    if (chain === 'jumbo') { const m = /\/producten\/.*-(\d+[a-z]+)$/i.exec(u); return m ? 'jumbo|' + m[1].toUpperCase() : ''; }
    if (chain === 'ah') { const m = /\/(wi\d+)(?:\/|$)/i.exec(u); return m ? 'ah|' + m[1].toLowerCase() : ''; }
    return /^https:\/\/[^/]+\/./i.test(u) ? chain + '|' + u.toLowerCase().replace(/^https:\/\/(www\.)?/, '') : '';
  }
  // Zet betere prijzen over die van KoopWizer heen (past de winkels aan; nog een keer doen kan geen kwaad).
  // normal: gewone prijzen van PrijsProfeet {artikel: {p, t}}. own: zelf ingevuld {artikel: {p, w, t}}, w = de prijs die niet klopte:
  // geeft de bron een andere prijs, dan is hij bijgewerkt en geldt die weer.
  // shared: wat andere gebruikers in de winkel zagen (lib/gemeld.js); wat je zelf invulde gaat voor.
  function correct(chains, { normal = {}, own = {}, shared = null, today = '' } = {}) {
    for (const c of chains) for (const it of c.items) {
      if (!it.kw && !it.pp) continue;
      if (it.art === undefined) it.art = artOf(c.key, it.url);
      if (!it.kw && it.kp === undefined) { it.kp = it.p; it.kwas = it.was; it.kat = it.at; it.kpromo = it.promo; } // aanbieding van PrijsProfeet
      if (it.kp === undefined) continue;
      it.p = it.kp; it.was = it.kwas; it.at = it.kat; it.ok = false; it.fix = '';
      if (!it.kw) it.promo = it.kpromo;
      if (it.src || it.hint) { delete it.src; delete it.seen; delete it.hint; delete it.per; } // wat er van de vorige keer nog stond
      const n = it.kw && it.art && normal[it.art], e = it.kw && it.art && own[it.art];
      if (n) { if (!it.was) { it.p = n.p; it.at = Math.max(it.at, n.t); it.ok = true; } else if (n.p > it.p) it.was = n.p; }
      if (shared) {
        const o = G().seen(shared, it.art, it.p, today);
        G().put(it, o);
        if (it.seen) { it.ok = false; it.at = Math.max(it.at, time(o.d)); if (it.was <= it.p) { it.was = 0; if (!it.kw) it.promo = false; } }
      }
      const src = it.src || it.p;
      if (e && !it.kwas && Math.round(e.w * 100) === Math.round(src * 100)) { it.p = e.p; it.at = e.t; it.ok = false; it.fix = it.art; it.src = src; it.per = e.u || ''; delete it.seen; delete it.hint; }
    }
    return chains;
  }
  // Kan deze prijs (uit de prijslijst van een product) in de winkel hoger zijn?
  const unsure = (x) => !!x && x.source !== 'Folder' && !!x.kw && !x.ok && !x.fix && !x.seen && !x.folder && BEHIND.has(x.chain);
  // Rijen van laag naar hoog. Staat er een onzekere prijs bovenaan, dan een winkel die er zo dicht op zit dat hij ook de
  // goedkoopste kan zijn: liefst een waarvan de prijs wel zeker is.
  function rival(rows) {
    const [a, ...more] = rows || [], near = unsure(a) ? more.filter((b) => b.price <= a.price * (1 + GAP) + 0.005) : [];
    return near.find((b) => !unsure(b)) || near[0] || null;
  }

  const isOld = (t, now) => !!t && now - t > OLD;

  const API = { artOf, correct, unsure, rival, BEHIND, searchUrl, queryText, sizeIn, sizeOf, parse, empty, valid, merge, prune, asked, limiter, item, apply, second, ahead, isOld, SHOP, KEEP };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.KoopWizer = API;
})(typeof globalThis !== 'undefined' ? globalThis : this);
