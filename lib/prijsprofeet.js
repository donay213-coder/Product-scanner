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

  function offer(x) {
    const shop = x && SHOP[x.r], name = text(x && x.n, 160);
    if (!shop || !name) return null;
    const brand = text(x.b, 60), product = brand && !F().norm(name).includes(F().norm(brand)) ? brand + ' ' + name : name, size = text(x.q, 40);
    const label = text([...new Set((Array.isArray(x.d) ? x.d : []).map((s) => text(s, 60)).filter(Boolean))].slice(0, 2).join(' · '), 90);
    const n = Number(x.mq) > 1 ? Math.round(Number(x.mq)) : 0, total = pos(x.mp), bundle = !!n || DEAL.has(x.t) || BUNDLE.test(label);
    const price = bundle ? null : pos(x.p), normal = pos(x.o);
    // "2 voor € 5,00" zelf opschrijven als het bedrag bekend is en nog niet in de tekst staat
    const sum = n && total && (x.t === 'multi_buy' || !label) ? `${n} voor ${eur(total)}` : '';
    const deal = sum && !/gratis|halve|%/i.test(label) ? sum : label || sum;
    if (!price && !deal) return null;
    const member = pos(x.lp), note = [x.c ? `met ${text(x.c, 30)}` : '', member && (!price || member < price) ? `met ${text(x.l, 30) || 'klantenkaart'} ${eur(member)}` : '', x.s ? 'alleen in de winkel' : x.on ? 'alleen online' : ''].filter(Boolean).join(' · ');
    return { key: shop[0], shop: shop[1], product, size, deal, price, normal: normal && (!price || normal > price) ? normal : null, note, from: day(x.f), until: day(x.u), guessed: !!x.ue,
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
  const live = (o, today) => !(o.until && o.until < today) && !(o.from && o.from > today);

  // Bewaarde antwoorden: {q: {zoekwoorden: {t, o}}}
  const empty = () => ({ v: 1, q: {} });
  const valid = (j) => (j && j.v === 1 && j.q && typeof j.q === 'object' ? j : empty());
  function prune(db, now) {
    const all = Object.entries(db.q).filter(([, x]) => x && Array.isArray(x.o) && x.t <= now && now - x.t < KEEP).sort((a, b) => b[1].t - a[1].t);
    db.q = Object.fromEntries(all.slice(0, MAX));
    return db;
  }
  function put(db, key, offers, now) { db.q[key] = { t: now, o: offers }; return prune(db, now); }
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
  const API = { parse, live, empty, valid, prune, put, get, all, SHOP, FRESH, KEEP };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.PrijsProfeet = API;
})(typeof globalThis !== 'undefined' ? globalThis : this);
