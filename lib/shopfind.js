// Winkel zoeken bij Lijstjes, en wat open bronnen weten over een winkel die de app nog niet kende:
// de webshopcatalogus (partnerfeeds), de weekaanbiedingen (folders) en Open Prices (door gebruikers ingestuurde prijzen).
// Alleen pure functies; de app doet de verzoeken.
(function (root) {
  const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  const byName = (a, b) => a.name.localeCompare(b.name, 'nl', { sensitivity: 'base' });
  const row = (o) => ({ name: '', qty: '', price: null, ean: '', date: '', place: '', country: '', promo: false, img: '', src: '', ...o });

  // Winkelnamen die bij de zoekterm passen: precies gelijk, dan begin van de naam, dan begin van een woord, dan ergens erin.
  function matchShops(q, names, max = 8) {
    const nq = norm(q);
    if (!nq) return { hits: [], exact: null };
    const seen = new Set(), found = [];
    let exact = null;
    for (const name of names || []) {
      const n = norm(name);
      if (!n || seen.has(n)) continue;
      seen.add(n);
      const sc = n === nq ? 0 : n.startsWith(nq) ? 1 : (' ' + n).includes(' ' + nq) ? 2 : n.includes(nq) ? 3 : -1;
      if (sc < 0) continue;
      if (sc === 0 && !exact) exact = name;
      found.push([name, sc]);
    }
    found.sort((a, b) => a[1] - b[1] || a[0].length - b[0].length || a[0].localeCompare(b[0], 'nl'));
    return { hits: found.slice(0, max).map((x) => x[0]), exact };
  }

  // Dezelfde winkel: precies die naam, of die naam met iets erachter ("Kruidvat Amsterdam"), niet "Satisfaction" bij "Action".
  function sameShop(name, q) {
    const a = norm(name), b = norm(q);
    return !!a && !!b && (a === b || a.startsWith(b + ' '));
  }

  // Open Prices-vestigingen van deze winkel met prijzen; eigen landen eerst (anders de rest), meeste prijzen eerst.
  function pickLocations(items, q, { prefer = ['NL', 'BE', 'DE'], max = 5 } = {}) {
    const mine = (items || []).filter((l) => l && Number(l.price_count) > 0 && (sameShop(l.osm_name, q) || sameShop(l.osm_brand, q)));
    const want = new Set(prefer.map((c) => String(c).toUpperCase()));
    const local = mine.filter((l) => want.has(String(l.osm_address_country_code || '').toUpperCase()));
    return (local.length ? local : mine).sort((a, b) => b.price_count - a.price_count).slice(0, max);
  }

  // Prijzen van Open Prices: per product de nieuwste prijs in euro; prijzen per categorie of zonder naam tellen niet.
  function fromPrices(items) {
    const best = new Map();
    for (const it of items || []) {
      if (!it || (it.type && it.type !== 'PRODUCT') || it.currency !== 'EUR' || !(Number(it.price) > 0)) continue;
      const p = it.product || {};
      const name = String(p.product_name || '').trim() || String(it.product_name || '').trim();
      if (!name) continue;
      const code = String(it.product_code || ''), ean = /^\d{8,14}$/.test(code) ? code : '';
      const key = ean || 'n:' + norm(name), date = String(it.date || '');
      const old = best.get(key);
      if (old && old.date >= date) continue;
      const L = it.location || {};
      best.set(key, row({ name: name.slice(0, 160), qty: String(p.quantity || '').slice(0, 40), price: Math.round(Number(it.price) * 100) / 100, ean, date,
        place: String(L.osm_address_city || ''), country: String(L.osm_address_country_code || '').toUpperCase(), promo: !!it.price_is_discounted,
        img: typeof p.image_url === 'string' && /^https:\/\//.test(p.image_url) ? p.image_url : '', src: 'Open Prices' }));
    }
    return [...best.values()].sort(byName);
  }

  // Webshopcatalogus: alle producten van deze winkel.
  function fromCatalog(cat, shop) {
    if (!cat || !Array.isArray(cat.items) || !Array.isArray(cat.shops)) return [];
    const idx = new Set(cat.shops.map((s, i) => (sameShop(s, shop) ? i : -1)).filter((i) => i >= 0));
    if (!idx.size) return [];
    return cat.items.filter((x) => idx.has(x[2])).map(([n, c, , e]) => row({ name: String(n), price: Math.round(Number(c)) / 100, ean: e ? String(e) : '', src: 'Webshop' })).sort(byName);
  }

  // Weekaanbiedingen van deze winkel (Folders.flatten-lijst).
  function fromFolders(list, shop) {
    return (list || []).filter((o) => o && (sameShop(o.shop, shop) || norm(o.key) === norm(shop)) && (o.price > 0 || o.deal))
      .map((o) => ({ ...row({ name: (o.product + ' ' + (o.size || '')).trim(), price: o.price > 0 ? o.price : null, promo: true, src: 'Folder' }), deal: o.deal || '', until: o.until || '' }))
      .sort(byName);
  }

  // Samenvoegen in volgorde van voorkeur (eerste groep gaat voor); zelfde barcode of zelfde naam telt één keer.
  function merge(groups, max = 200) {
    const seen = new Set(), out = [];
    for (const g of groups || []) for (const x of g || []) {
      const kn = 'n:' + norm(x.name), ke = x.ean ? 'e:' + x.ean : '';
      if (seen.has(kn) || (ke && seen.has(ke))) continue;
      seen.add(kn); if (ke) seen.add(ke);
      out.push(x);
    }
    return out.slice(0, max).sort(byName);
  }

  const API = { norm, matchShops, sameShop, pickLocations, fromPrices, fromCatalog, fromFolders, merge };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.ShopFind = API;
})(typeof globalThis !== 'undefined' ? globalThis : this);
