// Buurlanden: is dit product over de grens goedkoper? Per buurland de laagste bekende prijs naast die van je eigen land.
// Buitenlandse prijzen komen van Open Prices (per barcode, dus precies dit product; door gebruikers ingestuurd, per vestiging).
// Alleen landen met de euro, en alleen prijzen van het afgelopen jaar.
(function (root) {
  const NAMES = { NL: 'Nederland', DE: 'Duitsland', BE: 'België', LU: 'Luxemburg', FR: 'Frankrijk', AT: 'Oostenrijk', IT: 'Italië', ES: 'Spanje', PT: 'Portugal',
    IE: 'Ierland', FI: 'Finland', GR: 'Griekenland', CH: 'Zwitserland', DK: 'Denemarken', PL: 'Polen', CZ: 'Tsjechië', SK: 'Slowakije', SI: 'Slovenië', HR: 'Kroatië',
    EE: 'Estland', LV: 'Letland', LT: 'Litouwen', MT: 'Malta', CY: 'Cyprus', SE: 'Zweden', GB: 'Verenigd Koninkrijk', US: 'Verenigde Staten' };
  const NEIGHBORS = { NL: ['DE', 'BE', 'LU', 'FR'], DE: ['NL', 'BE', 'LU', 'FR', 'AT'] };
  const r2 = (x) => Math.round(x * 100) / 100;

  // Land van een prijsregel: Open Prices weet het; supermarkten (Checkjebon) en webshops zijn Nederlands; een eigen prijs volgt de winkel.
  function countryOf(row, { isDe = () => false } = {}) {
    if (!row) return '';
    if (row.country) return String(row.country).toUpperCase();
    if (row.source === 'Checkjebon' || row.source === 'Webshop') return 'NL';
    if (row.source === 'Jij') return isDe(row.shop) ? 'DE' : 'NL';
    return '';
  }

  // Prijzen uit je eigen land (of waarvan het land onbekend is) en die uit het buitenland, elk in de volgorde waarin ze stonden.
  // keep: prijzen die altijd bij hier horen (winkels die je zelf koos bij Mijn winkels).
  function split(rows, { home = 'NL', isDe, keep = () => false } = {}) {
    home = String(home).toUpperCase();
    const out = { home: [], abroad: [] };
    for (const x of rows || []) { const cc = countryOf(x, { isDe }); (!cc || cc === home || keep(x) ? out.home : out.abroad).push(x); }
    return out;
  }

  // all: alle landen (anders alleen de buurlanden).
  function compare(rows, { home = 'NL', now = Date.now(), maxDays = 365, isDe, all = false } = {}) {
    home = String(home).toUpperCase();
    const want = new Set([home, ...(NEIGHBORS[home] || [])]), best = new Map();
    for (const x of rows || []) {
      if (!x || (x.cur && x.cur !== 'EUR') || !(Number(x.price) > 0)) continue;
      if (x.date && now - new Date(x.date).getTime() > maxDays * 864e5) continue;
      const cc = countryOf(x, { isDe });
      if (!cc || (!all && !want.has(cc))) continue;
      const b = best.get(cc);
      if (!b || x.price < b.price) best.set(cc, { cc, name: NAMES[cc] || cc, price: r2(Number(x.price)), shop: x.shop || '', place: x.place || '', date: x.date || '', source: x.source || '' });
    }
    const h = best.get(home) || null;
    const others = [...best.values()].filter((o) => o.cc !== home).map((o) => ({ ...o, diff: h ? r2(o.price - h.price) : null })).sort((a, b) => a.price - b.price);
    return others.length ? { home: h, homeName: NAMES[home] || home, others } : null;
  }

  const API = { countryOf, split, compare, NAMES, NEIGHBORS };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.Border = API;
})(typeof globalThis !== 'undefined' ? globalThis : this);
