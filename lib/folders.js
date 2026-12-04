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
  // Tabblad Zoeken: alle zoekwoorden moeten in de aanbieding staan.
  // Een zoekwoord past aan het begin of eind van een woord ("kaas" in "roomkaas", niet "cola" in "chocolade");
  // vanaf 5 letters mag het ook midden in een samenstelling staan.
  const hit = (tw, w) => tw.some((t) => t.startsWith(w) || t.endsWith(w) || (w.length >= 5 && t.includes(w)));
  function search(list, q, max = 12) {
    const ws = words(q);
    if (!ws.length) return [];
    return (list || []).filter((o) => { const tw = norm(o.product + ' ' + o.note).split(' '); return ws.every((w) => hit(tw, w)); })
      .sort((a, b) => (a.price ?? 1e9) - (b.price ?? 1e9)).slice(0, max);
  }
  // Bij een gescand product. Twee woorden gemeen (merk + soort), en óf de bron koppelt dit exacte product,
  // óf vrijwel de hele aanbiedingstekst staat in de productnaam.
  function forProduct(list, { name = '', brand = '', links = [] } = {}) {
    const pw = new Set(words(brand + ' ' + name));
    if (pw.size < 1) return [];
    const mine = new Set(links.map((l) => l.key + '|' + l.link));
    const out = [];
    for (const o of list || []) {
      const common = o.w.filter((w) => pw.has(w)).length;
      if (common < 2 && !(common === 1 && o.w.length === 1 && pw.size <= 2)) continue;
      const linked = o.links.some((l) => mine.has(o.key + '|' + l));
      if (linked || common / o.w.length >= 0.6) out.push({ ...o, exact: linked });
    }
    return out.sort((a, b) => b.exact - a.exact || (a.price ?? 1e9) - (b.price ?? 1e9)).slice(0, 6);
  }
  function label(o) {
    return [o.deal, o.price ? '€ ' + o.price.toFixed(2).replace('.', ',') : '', o.normal ? 'normaal € ' + o.normal.toFixed(2).replace('.', ',') : ''].filter(Boolean).join(' · ');
  }
  // Aanbiedingen voor jouw vaste boodschappen en lijstje: per item (uniek op key) de aanbiedingen, goedkoopste eerst;
  // met shops (Mijn winkels) alleen die winkels.
  function forItems(list, items, shops) {
    if (!list || !list.length) return [];
    const only = shops && shops.length ? new Set(shops.map((x) => String(x).toLowerCase())) : null, seen = new Set(), out = [];
    for (const it of items || []) {
      if (!it || !it.key || seen.has(it.key)) continue;
      seen.add(it.key);
      const offers = forProduct(list, { name: it.name || '', brand: it.brand || '' }).filter((o) => !only || only.has(String(o.shop).toLowerCase()) || only.has(String(o.key).toLowerCase()));
      if (offers.length) out.push({ ...it, offers: offers.slice(0, 3) });
    }
    return out;
  }
  const API = { flatten, search, forProduct, forItems, label, words };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.Folders = API;
})(typeof globalThis !== 'undefined' ? globalThis : this);