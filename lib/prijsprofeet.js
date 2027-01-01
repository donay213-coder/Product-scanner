// PrijsProfeet: aanbiedingen van deze week bij negentien Nederlandse supermarkten, via onze eigen server (/acties).
// Voorwaarden: per product opvragen, hooguit 24 uur bewaren, en op elk scherm "Aanbiedingen via PrijsProfeet" met link.
// Hier wordt elk antwoord een aanbieding in dezelfde vorm als een folderaanbieding (lib/folders.js).
(function (root) {
  const F = () => (typeof module !== 'undefined' && module.exports ? require('./folders') : root.Folders); // pas bij gebruik
  const HOUR = 36e5;
  const FRESH = 12 * HOUR; // binnen deze tijd niet opnieuw vragen
  const KEEP = 18 * HOUR;  // bij een storing nog te gebruiken; met de 6 uur op de server samen 24 uur, het maximum van PrijsProfeet
  const MAX = 150;         // zoveel antwoorden bewaren
  // winkel bij PrijsProfeet → winkel in de app
  const SHOP = { albert_heijn: ['ah', 'Albert Heijn'], jumbo: ['jumbo', 'Jumbo'], plus: ['plus', 'Plus'], dirk: ['dirk', 'Dirk'], hoogvliet: ['hoogvliet', 'Hoogvliet'],
    dekamarkt: ['dekamarkt', 'DekaMarkt'], poiesz: ['poiesz', 'Poiesz'], vomar: ['vomar', 'Vomar'], coop: ['coop', 'Coop'], spar: ['spar', 'SPAR'], aldi: ['aldi', 'Aldi'],
    lidl: ['lidl', 'Lidl'], ekoplaza: ['ekoplaza', 'Ekoplaza'], nettorama: ['nettorama', 'Nettorama'], gewoon_coop: ['gewoon_coop', 'Gewoon Coop'], mcd: ['mcd', 'MCD'],
    boons_markt: ['boons_markt', "Boon's Markt"], dagwinkel: ['dagwinkel', 'Dagwinkel'], amazing_oriental: ['amazing_oriental', 'Amazing Oriental'] };
  const DEAL = new Set(['multi_buy', 'one_plus_one', 'volume', 'starting']); // geldt niet voor één los stuk
  const BUNDLE = /\d\s*\+\s*\d|\bhalve\b|\bgratis\b|\bvanaf\b|\b\d+\s*(?:voor|stuks?|halen|pakken|flessen)\b|\b(?:2|3|4)e\b/i;
  const day = (s) => (/^\d{4}-\d\d-\d\d/.test(String(s || '')) ? String(s).slice(0, 10) : '');
  const pos = (n) => (Number(n) > 0 ? Math.round(Number(n) * 100) / 100 : null);
  const eur = (n) => '€ ' + n.toFixed(2).replace('.', ',');
  const text = (s, n) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, n);

  const tidy = (s) => {
    let t = text(s, 60).replace(/\s*\+\s*/g, '+');
    if (!/[a-z]/.test(t) && !/^op=op$/i.test(t)) t = t.toLowerCase();
    return t.replace(/(?:€\s*)?\b(\d+)[.,](\d\d)\b(?!\s*(?:l|liter|kg|g|gram|ml|cl)\b)/gi, '€ $1,$2').replace(/halve prijs|gratis|korting/gi, (m) => m.toLowerCase());
  };
  const EMPTY = /^(?:actie|aanbieding|van-voor actie|amazing deals|(?:per stuk|voor|12-pack|\d+ gram|\d+ gram voor)\s*€ \d+,\d\d|.*-pack € \d+,\d\d)$/i; // zegt niets extra's als de prijs er al staat
  // "1+1 gratis" of "2 voor € 5,00". Plus, Hoogvliet en Coop geven geen tekst, alleen aantal en totaal: dan rekenen we het uit.
  function bundleText(n, total, normal, type, labels) {
    const own = labels.filter((l) => !EMPTY.test(l) || /€/.test(l)).join(' · ');
    if (n && total && type !== 'one_plus_one' && !/gratis|halve|%/i.test(own)) return `${n} voor ${eur(total)}`;
    if (own) return own;
    if (n && total && normal) {
      const pay = total / normal, whole = Math.round(pay);
      if (n === 2 && Math.abs(pay - 1.5) < 0.02) return '2e halve prijs';
      if (Math.abs(pay - whole) < 0.02 && whole >= 1 && whole < n) return `${whole}+${n - whole} gratis`;
    }
    return n && total ? `${n} voor ${eur(total)}` : 'korting bij meer stuks';
  }

  function offer(x) {
    const shop = x && SHOP[x.r], name = text(x && x.n, 160);
    if (!shop || !name) return null;
    const brand = text(x.b, 60), product = brand && !F().norm(name).includes(F().norm(brand)) ? brand + ' ' + name : name, size = text(x.q, 40);
    // Actieteksten van de winkels, netjes en zonder dubbele ("1 + 1 gratis" en "1 + 1 GRATIS")
    const labels = [...new Set((Array.isArray(x.d) ? x.d : []).map(tidy).filter(Boolean))].slice(0, 2);
    const n = Number(x.mq) > 1 ? Math.round(Number(x.mq)) : 0, total = pos(x.mp), paid = pos(x.p), normal = pos(x.o), all = labels.join(' · ');
    // Noemt de tekst een ander bedrag dan de prijs ("12-pack € 7,99" bij één blikje van € 0,67), dan is het geen prijs voor één stuk.
    const sums = [...all.matchAll(/€ (\d+),(\d\d)/g)].map((m) => Number(m[1] + '.' + m[2])), clash = sums.length > 0 && !sums.some((v) => Math.abs(v - paid) < 0.005);
    const bundle = !!n || DEAL.has(x.t) || BUNDLE.test(all) || clash, price = bundle ? null : paid;
    const deal = bundle ? bundleText(n, total, normal, x.t, labels) : labels.filter((l) => !EMPTY.test(l)).join(' · ');
    if (!price && !deal) return null;
    const member = pos(x.lp), note = [x.c ? `met ${text(x.c, 30)}` : '', member && (!price || member < price) ? `met ${text(x.l, 30) || 'klantenkaart'} ${eur(member)}` : '', x.s ? 'alleen in de winkel' : x.on ? 'alleen online' : ''].filter(Boolean).join(' · ');
    return { key: shop[0], shop: shop[1], product, ...(brand ? { b: brand } : {}), size, deal, price, normal: normal && (!price || normal > price) ? normal : null, note, from: day(x.f), until: day(x.u), guessed: !!x.ue,
      links: [], url: /^https:\/\//i.test(x.url || '') ? String(x.url) : '', w: F().words(product + ' ' + size), ean: String(x.e || '').replace(/\D/g, '').replace(/^0+/, ''), pp: true };
  }
  // Antwoord van /acties → aanbiedingen. null: geen bruikbaar antwoord (bijvoorbeeld een oudere server).
  function parse(j) {
    if (!j || !Array.isArray(j.items)) return null;
    const out = [], seen = new Set();
    for (const x of j.items) {
      const o = offer(x);
      if (!o) continue;
      const id = [o.key, F().norm(o.product), F().norm(o.size), o.price, o.deal].join('|');
      if (!seen.has(id)) { seen.add(id); out.push(o); }
    }
    return out;
  }
  // Gewone prijzen (zonder korting) bij de winkels waar KoopWizer achterloopt: {"jumbo|539078PAK": 7.15}. Oudere server: leeg.
  function regular(j) {
    const out = {};
    for (const [k, v] of Object.entries((j && j.g && typeof j.g === 'object' && j.g) || {}).slice(0, 200)) if (/^[a-z]+\|\w{3,20}$/.test(k) && typeof v === 'number' && v > 0) out[k] = v;
    return out;
  }
  const live = (o, today) => !(o.until && o.until < today) && !(o.from && o.from > today);

  // Bewaarde antwoorden: {q: {zoekwoorden: {t, o}}}
  const empty = () => ({ v: 1, q: {} });
  const valid = (j) => (j && j.v === 1 && j.q && typeof j.q === 'object' ? j : empty());
  function prune(db, now) {
    const all = Object.entries(db.q).filter(([, x]) => x && Array.isArray(x.o) && x.t <= now && now - x.t < KEEP).sort((a, b) => b[1].t - a[1].t);
    db.q = Object.fromEntries(all.slice(0, MAX));
    return db;
  }
  function put(db, key, offers, now, g) { db.q[key] = { t: now, o: offers, ...(g && Object.keys(g).length ? { g } : {}) }; return prune(db, now); }
  // Alle gewone prijzen die de telefoon nu weet: {artikel: {p, t}}, van het nieuwste antwoord.
  function normals(db, now) {
    const KW = typeof module !== 'undefined' && module.exports ? require('./koopwizer') : root.KoopWizer, out = {};
    const add = (k, p, t) => { if (k && !(out[k] && out[k].t >= t)) out[k] = { p, t }; };
    for (const x of Object.values((db && db.q) || {})) {
      if (!x || !(x.t <= now) || now - x.t >= KEEP) continue;
      for (const [k, p] of Object.entries(x.g || {})) add(k, p, x.t);
      for (const o of x.o || []) if (o.normal && KW.BEHIND.has(o.key)) add(KW.artOf(o.key, o.url), o.normal, x.t);
    }
    return out;
  }
  // late: ook een antwoord dat eigenlijk ververst moet worden (bij een storing)
  function get(db, key, now, late) { const x = db && Object.hasOwn(db.q, key) ? db.q[key] : null; return x && x.t <= now && now - x.t < (late ? KEEP : FRESH) ? x.o : null; }
  // Alles wat de telefoon nu weet, zonder dubbele
  function all(db, now) {
    const out = [], seen = new Set();
    for (const x of Object.values((db && db.q) || {})) {
      if (!x || !(x.t <= now) || now - x.t >= KEEP) continue;
      for (const o of x.o) { const id = [o.key, o.product, o.size, o.price, o.deal].join('|'); if (!seen.has(id)) { seen.add(id); out.push(o); } }
    }
    return out;
  }
  // Zet de aanbiedingen van nu als producten in de winkels (chains, net als KoopWizer.apply): met de actieprijs, of bij "1+1 gratis"
  // met de gewone prijs en de actie erbij. Zo doen ook Plus, SPAR en Lidl mee, die KoopWizer niet heeft. Een aanbieding voor
  // meer producten tegelijk ("regular of met stukjes") is geen prijs van één product.
  const MORE = /\bof\b|\balle\b|\bdiverse\b|\bsoorten\b|\d\s*[-–]\s*\d|\//i;
  function apply(chains, offers, { now, today }) {
    const KW = typeof module !== 'undefined' && module.exports ? require('./koopwizer') : root.KoopWizer;
    const by = new Map(chains.map((c) => [c.key, c])), added = [], had = new Set(chains.flatMap((c) => c.items.filter((x) => x.pp).map((x) => x.id)));
    for (const o of offers) {
      const id = [o.key, o.product, o.size, o.price, o.deal].join('|');
      if (had.has(id)) continue; // dezelfde aanbieding uit een ander antwoord
      had.add(id);
      const price = o.price || o.normal;
      if (!price || !o.size || !live(o, today) || MORE.test(o.product) || MORE.test(o.size)) continue;
      const it = KW.item({ name: o.product, brand: o.b, price, size: o.size });
      if (!it || !it.size) continue;
      it.id = id; it.at = now; it.pp = true; it.url = o.url; it.was = o.price && o.normal > o.price ? o.normal : 0; it.deal = o.price ? '' : o.deal; it.promo = !!o.price;
      let c = by.get(o.key);
      if (!c) { c = { key: o.key, items: [] }; chains.push(c); by.set(o.key, c); }
      c.items.push(it); added.push({ key: o.key, item: it });
    }
    return added;
  }
  // Zo heet het bij de winkels: op "wc papier" geeft PrijsProfeet alleen schoonmaakmiddel.
  const ask = (q) => String(q || '').replace(/\b(wc|closet)[\s-]?papier\b/gi, 'toiletpapier');
  const API = { ask, apply, parse, regular, normals, live, empty, valid, prune, put, get, all, SHOP, FRESH, KEEP };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.PrijsProfeet = API;
})(typeof globalThis !== 'undefined' ? globalThis : this);
