// Zoeken in alle bronnen (tabblad Zoeken): resultaten van supermarkten, webshops, bol en eBay samenvoegen.
// Alleen resultaten waarvan de titel echt bij de zoekwoorden past; accessoires ("hoes voor …") eruit.
// Nieuw in Nederland, tweedehands en buitenland apart, elk van laag naar hoog. Geen geschatte prijzen.
(function (root) {
  const M = typeof module !== 'undefined' && module.exports ? require('./match') : root.Match;

  const ACC = new Set(['voor', 'for', 'fur', 'compatible', 'compatibel', 'geschikt', 'passend', 'hoes', 'hoesje', 'case', 'cover', 'onderdeel', 'onderdelen',
    'ersatzteil', 'zubehor', 'accessoire', 'accessoires', 'vervangend', 'vervangende', 'replacement', 'pour', 'sticker', 'stickers']);
  const words = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').split(/[^a-z0-9]+/).filter(Boolean);
  const toks = (s) => new Set([...M.tokens(String(s || ''))].filter((t) => !M.NOISE.has(t)));

  function relevant(title, q) {
    if (!title) return false;
    const qs = String(q || '').trim();
    if (/^\d{8,14}$/.test(qs)) return !words(title).some((w) => ACC.has(w)); // de bron zocht al op barcode; accessoires er wel uit
    const qt = [...toks(qs)];
    if (!qt.length) return true;
    const tt = toks(title);
    const need = qt.length <= 3 ? qt.length : Math.ceil(qt.length * 0.75);
    if (qt.filter((t) => tt.has(t)).length < need) return false;
    const qw = words(qs);
    if (qw.some((w) => ACC.has(w))) return true; // zoekt zelf naar een accessoire
    return !words(title).some((w) => ACC.has(w));
  }

  function rows({ local = [], web = [], ebay = [] } = {}) {
    const out = [];
    for (const g of local || []) out.push({ src: 'super', shop: g.cheapest, shops: g.shops || 1, title: g.q || [g.name, g.size].filter(Boolean).join(' '), price: g.minPrice, ship: null, cond: 'nieuw', used: false, abroad: false, country: 'NL', url: '', img: '', q: g.q || g.name, ean: '', offers: g.offers });
    for (const g of web || []) out.push({ src: 'web', shop: g.cheapest, shops: g.shops || 1, title: g.name, price: g.minPrice, ship: null, cond: 'nieuw', used: false, abroad: false, country: 'NL', url: g.url || '', img: g.img || '', q: g.name, ean: g.ean || '' });
    for (const x of ebay || []) {
      const country = x.country || x.market || '';
      out.push({ src: 'ebay', shop: 'eBay', shops: 1, title: x.title, price: x.price, ship: x.ship == null ? null : x.ship, cond: x.cond, used: !!x.used, abroad: country !== 'NL', country, market: x.market, url: x.url, img: x.img || '', q: x.title, ean: '' });
    }
    return out.filter((r) => r.title && Number(r.price) > 0);
  }

  function group(list, q) {
    const g = { nieuw: [], tweedehands: [], buitenland: [] }, seen = new Set();
    for (const r of list || []) {
      if (q && r.src !== 'super' && !relevant(r.title, q)) continue;
      const key = r.url || [r.src, r.shop, r.title, r.price].join('|');
      if (seen.has(key)) continue;
      seen.add(key);
      (r.used ? g.tweedehands : r.abroad ? g.buitenland : g.nieuw).push(r);
    }
    for (const k of Object.keys(g)) g[k] = g[k].sort((a, b) => a.price - b.price).slice(0, 12);
    return g;
  }

  // Zoeken op sites zonder open koppeling: alleen een link naar hun eigen zoekresultaten (geen gegevens ophalen).
  function links(q) {
    const s = String(q || '').trim().replace(/\s+/g, ' ');
    if (!s) return [];
    const e = encodeURIComponent(s), plus = s.split(' ').map(encodeURIComponent).join('+');
    return [
      { name: 'Marktplaats', url: `https://www.marktplaats.nl/q/${plus}/` },
      { name: 'Amazon.nl', url: `https://www.amazon.nl/s?k=${e}` },
      { name: '2dehands', url: `https://www.2dehands.be/q/${plus}/` },
      { name: 'eBay', url: `https://www.ebay.nl/sch/i.html?_nkw=${e}` },
      { name: 'Google Shopping', url: `https://www.google.com/search?tbm=shop&q=${e}` },
      { name: 'bol', url: `https://www.bol.com/nl/nl/s/?searchtext=${e}` },
      { name: 'Coolblue', url: `https://www.coolblue.nl/zoeken?query=${e}` },
      { name: 'Tweakers Pricewatch', url: `https://tweakers.net/pricewatch/zoeken/?keyword=${e}` },
      { name: 'Beslist.nl', url: `https://www.beslist.nl/products/r/${e}/` },
      { name: 'Kieskeurig', url: `https://www.kieskeurig.nl/zoeken?q=${e}` },
      { name: 'Vinted', url: `https://www.vinted.nl/catalog?search_text=${e}` },
    ];
  }

  // Producten uit open databases (zonder winkelprijs): alleen passende, geen dubbele, hooguit 8 per bron en 16 samen.
  function products(sources, q) {
    const out = [], seen = new Set();
    for (const src of sources || []) {
      let n = 0;
      for (const p of (src && src.items) || []) {
        if (n >= 8 || out.length >= 16) break;
        if (!p || !p.code || !p.name || seen.has(p.code)) continue;
        if (q && !relevant([p.brand, p.name].filter(Boolean).join(' '), q)) continue;
        seen.add(p.code); n++;
        out.push({ code: String(p.code), name: p.name, brand: p.brand || '', qty: p.qty || '', img: p.img || '', db: src.db });
      }
    }
    return out;
  }
  // Open Prices (door gebruikers ingestuurd): de nieuwste prijs in euro.
  function openPrice(j) {
    const it = ((j && j.items) || []).find((x) => x && x.price != null && Number(x.price) > 0 && (x.currency || 'EUR') === 'EUR');
    if (!it) return null;
    const L = it.location || {};
    return { price: Number(it.price), shop: L.osm_name || '', place: L.osm_address_city || '', date: it.date || '' };
  }
  // Open Library-zoekresultaten: alleen boeken met ISBN (dan kan de app ze openen zoals een gescande barcode).
  function fromOpenLibrary(j) {
    const out = [];
    for (const d of (j && j.docs) || []) {
      const isbns = (d.isbn || []).map(String).filter((x) => /^(97[89]\d{10}|\d{9}[\dX])$/.test(x));
      const code = isbns.find((x) => x.length === 13) || isbns[0];
      if (!code || !d.title) continue;
      out.push({ code, name: String(d.title), brand: (d.author_name && d.author_name[0]) || '', qty: 'boek', img: d.cover_i ? `https://covers.openlibrary.org/b/id/${d.cover_i}-M.jpg` : '' });
    }
    return out;
  }

  const API = { relevant, rows, group, links, products, openPrice, fromOpenLibrary };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.World = API;
})(typeof globalThis !== 'undefined' ? globalThis : this);
