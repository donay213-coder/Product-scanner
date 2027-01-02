// Weekfolders: aanbiedingen uit de folders van AH, Jumbo, Hoogvliet, Aldi en Nettorama (open bestand, MIT-licentie).
// De koppeling aanbieding → product in de bron is grof ("alle pasta's" raakt ook snoep), dus de app eist dat de tekst past.
(function (root) {
  const STOP = new Set(['alle', 'van', 'het', 'een', 'met', 'per', 'voor', 'mix', 'naar', 'keuze', 'diverse', 'soorten', 'smaken', 'variant', 'varianten',
    'gram', 'kilo', 'liter', 'stuks', 'stuk', 'pak', 'pakken', 'fles', 'flessen', 'blik', 'blikken', 'zak', 'zakken', 'doos', 'pot', 'potten', 'bak', 'bakje', 'net', 'los',
    'jumbo', 'aldi', 'hoogvliet', 'nettorama', 'muv', 'gratis', 'korting', 'normaal', 'nieuw', 'bijvoorbeeld']);
  const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  const words = (s) => [...new Set(norm(s).split(' ').filter((w) => w.length >= 3 && !STOP.has(w) && !/^\d/.test(w)))];
  const PAGES = { ah: 'https://www.ah.nl/bonus', jumbo: 'https://www.jumbo.com/aanbiedingen', hoogvliet: 'https://www.hoogvliet.com/aanbiedingen',
    aldi: 'https://www.aldi.nl/aanbiedingen.html', nettorama: 'https://www.nettorama.nl/actiefolder' };
  const NAMES = { ah: 'Albert Heijn' };
  // Eén platte lijst met alleen geldige folders (niet verlopen op `today`, JJJJ-MM-DD).
  function flatten(j, today) {
    const out = [], seen = new Set();
    for (const [key, x] of Object.entries((j && j.shops) || {})) {
      if (!x || !x.ok || !Array.isArray(x.offers)) continue;
      if (x.validUntil && today && x.validUntil < today) continue;
      if (x.validFrom && today && x.validFrom > today) continue;
      for (const o of x.offers) {
        if (!o || !o.product) continue;
        const price = +o.price > 0 ? +o.price : null, normal = +o.normalPrice > 0 ? +o.normalPrice : null;
        if (!price && !o.deal) continue;
        const id = key + '|' + norm(o.product) + '|' + price;
        if (seen.has(id)) continue;
        seen.add(id);
        out.push({ key, shop: NAMES[key] || x.name || key, product: String(o.product).slice(0, 160), size: o.size || '', deal: o.deal || '',
          price, normal: normal && price && normal > price ? normal : null, note: o.note || '', from: x.validFrom || '', until: x.validUntil || '',
          guessed: !!x.validUntilGuessed, links: Array.isArray(o.products) ? o.products : [], url: PAGES[key] || '', w: words(o.product + ' ' + (o.size || '')) });
      }
    }
    return out;
  }
  // PrijsProfeet (pp) heeft dezelfde aanbiedingen als de folder, maar preciezer: heeft een winkel daar een treffer, dan vervalt de folder.
  function prefer(hits) {
    const has = new Set(hits.filter((o) => o.pp).map((o) => o.key));
    return has.size ? hits.filter((o) => o.pp || !has.has(o.key)) : hits;
  }
  // Tabblad Zoeken: alle zoekwoorden moeten in de aanbieding staan.
  // Een zoekwoord past aan het begin of eind van een woord ("kaas" in "roomkaas", niet "cola" in "chocolade");
  // vanaf 5 letters mag het ook midden in een samenstelling staan.
  const hit = (tw, w) => tw.some((t) => t.startsWith(w) || t.endsWith(w) || (w.length >= 5 && t.includes(w)));
  function search(list, q, max = 12) {
    const ws = words(q);
    if (!ws.length) return [];
    return prefer((list || []).filter((o) => { const tw = norm(o.product + ' ' + o.note).split(' '); return ws.every((w) => hit(tw, w)); }))
      .sort((a, b) => (a.price ?? 1e9) - (b.price ?? 1e9)).slice(0, max);
  }
  // Bij een gescand product. Twee woorden gemeen (merk + soort), en óf de bron koppelt dit exacte product,
  // óf vrijwel de hele aanbiedingstekst staat in de productnaam.
  // Van PrijsProfeet weten we meer: daar is het dit product als de barcode klopt, of merk, variant en grootte (q).
  // Grootte: 2 = ongeveer gelijk, 1 = onbekend, 0 = duidelijk anders (een blikje bij een grote fles, of 6 flessen in plaats van één).
  function near(o, q) {
    const MM = mm(), it = MM && q && q.size ? MM.prepareItem({ n: o.product, p: 1, s: o.size || '' }) : null;
    if (!it || !it.size || it.size.unit !== q.size.unit) return 1;
    const r = it.size.amount / q.size.amount;
    return r > 0.8 && r < 1.25 && (it.pack > 1 ? it.pack : 1) === (q.pack > 1 ? q.pack : 1) ? 2 : 0;
  }
  const PP_ALL = /\balle\b|\bdiverse\b|\bsoorten\b|\bvarianten\b/i;
  const se = () => (typeof module !== 'undefined' && module.exports ? require('./search') : root.Search), ai = () => (typeof module !== 'undefined' && module.exports ? require('./aisles') : root.Aisles);
  const kind = (name, o) => { const S = se(), A = ai(); return S && S.kindOf && A ? S.kindOf(name, o.product, A.byName, o.b) : null; };
  // "Rundergehakt" zonder maat: dan gaat het om de prijs per kilo, niet om het kleinste pakje. Geeft per aanbieding die prijs, of 1e9.
  function perUnit(l) {
    const MM = mm(), z = new Map(l.map((o) => [o, MM && o.price ? MM.parseSize(o.size) || MM.parseSize(o.product) : null])), n = {};
    for (const x of z.values()) if (x) n[x.unit] = (n[x.unit] || 0) + 1;
    const unit = Object.keys(n).sort((a, b) => n[b] - n[a])[0];
    return (o) => { const x = z.get(o); return x && x.unit === unit && x.amount > 0 ? o.price / x.amount : 1e9; };
  }
  // sized: voor het lijstje. Aanbiedingen met een duidelijk andere grootte, of van iets anders, blijven weg.
  function forProduct(list, { name = '', brand = '', links = [], ean = '', q = null, sized = false, max = 6 } = {}) {
    const pw = new Set(words(brand + ' ' + name));
    if (pw.size < 1) return [];
    const mine = new Set(links.map((l) => l.key + '|' + l.link));
    const out = [], same = sameOffers(list, q, ean);
    for (const o of list || []) {
      if (same.has(o)) { out.push({ ...o, exact: true }); continue; }
      // Voor het lijstje: past het bij wat iemand intikte ("melk", "Lay's paprika")? Bij "alle soorten" geldt de gewone regel hieronder.
      if (o.pp && sized && !PP_ALL.test(o.product + ' ' + (o.size || ''))) {
        const z = near(o, q), x = z ? kind(name, o) : null;
        if (x != null) out.push({ ...o, exact: false, z, x });
        continue;
      }
      const common = o.w.filter((w) => pw.has(w)).length;
      if (common < 2 && !(common === 1 && o.w.length === 1 && pw.size <= 2)) continue;
      const linked = o.links.some((l) => mine.has(o.key + '|' + l));
      if (!linked && common / o.w.length < 0.6) continue;
      const z = linked ? 2 : near(o, q);
      if (z || !sized) out.push({ ...o, exact: linked, z });
    }
    const l = prefer(out), per = sized && !ean && mm() && !mm().parseSize(name) ? perUnit(l) : () => 0;
    return l.sort((a, b) => b.exact - a.exact || (b.z || 0) - (a.z || 0) || (a.x ?? 9) - (b.x ?? 9) || per(a) - per(b) || (a.price ?? 1e9) - (b.price ?? 1e9)).slice(0, max);
  }
  function label(o) {
    return [o.deal, o.price ? '€ ' + o.price.toFixed(2).replace('.', ',') : '', o.normal ? 'normaal € ' + o.normal.toFixed(2).replace('.', ',') : ''].filter(Boolean).join(' · ');
  }
  // Aanbiedingen voor jouw vaste boodschappen en lijstje: per item (uniek op key) de aanbiedingen, goedkoopste eerst;
  // met shops (Mijn winkels) alleen die winkels.
  // ok(item, aanbieding): extra controle, voor ingrediënten van een recept.
  function forItems(list, items, shops, ok) {
    if (!list || !list.length) return [];
    const MM = mm(), hasPp = list.some((o) => o && o.pp);
    const only = shops && shops.length ? new Set(shops.map((x) => String(x).toLowerCase())) : null, seen = new Set(), out = [];
    for (const it of items || []) {
      if (!it || !it.key || seen.has(it.key)) continue;
      seen.add(it.key);
      const offers = forProduct(list, { name: it.name || '', brand: it.brand || '', ean: it.code || '', q: hasPp && MM && it.name ? MM.buildQuery({ q: it.name }) : null, sized: true, max: 60 })
        .filter((o) => !only || only.has(String(o.shop).toLowerCase()) || only.has(String(o.key).toLowerCase()))
        .filter((o) => !ok || ok(it, o))
        .filter((o, i, all) => all.findIndex((x) => x.key === o.key) === i); // per winkel de beste
      if (offers.length) out.push({ ...it, offers: offers.slice(0, 3) });
    }
    return out;
  }
  // Folderprijs als echte prijs bij een product: de aanbiedingen als winkels met producten, gekoppeld met dezelfde regels als de
  // supermarktprijzen (merk, variant én grootte). Niet bij een keuze ("paprika of naturel", opsommingen), een bereik ("300-400 gram")
  // of "2 voor": dan is er geen prijs voor precies dit ene product.
  const mm = () => (typeof module !== 'undefined' && module.exports ? require('./match') : root.Match); // pas bij gebruik: volgorde van laden maakt niet uit
  const CHOICE = /\bof\b|,|\d\s*[-–]\s*\d|\balle\b/i, MULTIBUY = /\b\d+\s*voor\b/i, PP_CHOICE = /\bof\b|\d\s*[-–]\s*\d|\balle\b|\//i;
  function asChains(list, deals) { // deals: ook aanbiedingen zonder losse prijs ("1+1 gratis")
    const by = new Map();
    (list || []).forEach((o, i) => {
      if (!o || !(o.price || deals) || (o.pp ? PP_CHOICE : CHOICE).test(o.product + ' ' + (o.size || '')) || (!deals && MULTIBUY.test(o.deal || ''))) return;
      const MM = mm(), it = MM && MM.prepareItem({ n: o.product, p: o.price || o.normal || 1, s: o.size || '', l: String(i) });
      if (!it || !it.size) return;
      if (o.b) it.bt = new Set(MM.tokens(o.b)); // merk bekend: zie lib/match.js
      if (!by.has(o.key)) by.set(o.key, []);
      by.get(o.key).push(it);
    });
    return [...by].map(([key, items]) => ({ key, items }));
  }
  const sameEan = (o, ean) => !!o.ean && o.ean === String(ean || '').replace(/\D/g, '').replace(/^0+/, '');
  function priceRows(list, q, ean) {
    const MM = mm(), out = [];
    const add = (rows) => { const had = new Set(out.map((r) => r.offer.key)); for (const r of rows) if (r.offer && !had.has(r.offer.key)) out.push(r); };
    const match = (l) => (!MM || !q || !q.tokens || !q.tokens.size || !q.size ? [] : MM.findSame(asChains(l), q).map((x) => ({ offer: l[+x.link], unit: x.unit })));
    const pp = (list || []).filter((o) => o && o.pp), rest = (list || []).filter((o) => o && !o.pp);
    const own = pp.filter((o) => o.price && sameEan(o, ean)).sort((a, b) => a.price - b.price).map((o) => { const it = MM && MM.prepareItem({ n: o.product, p: o.price, s: o.size || '' }); return { offer: o, unit: it ? MM.unitPrice(o.price, it.size) : null }; });
    add(own.filter((r, i) => own.findIndex((x) => x.offer.key === r.offer.key) === i));
    add(match(pp)); add(match(rest));
    return out;
  }
  // De aanbiedingen van PrijsProfeet die over precies dit product gaan, ook als er geen losse prijs is.
  function sameOffers(list, q, ean) {
    const MM = mm(), pp = (list || []).filter((o) => o && o.pp), out = new Set(pp.filter((o) => sameEan(o, ean)));
    if (MM && q && q.tokens && q.tokens.size && q.size) for (const x of MM.findSame(asChains(pp, true), q)) out.add(pp[+x.link]);
    return out;
  }
  const API = { flatten, search, forProduct, forItems, label, words, norm, priceRows };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.Folders = API;
})(typeof globalThis !== 'undefined' ? globalThis : this);