// Extra barcodebronnen, alleen voor producten die Open Food Facts (en familie), de webshopcatalogus en bol niet kennen.
// Volgorde: boek (ISBN) → Open Library; anders → MusicBrainz (cd, dvd, vinyl). Daarna altijd als laatste UPCitemdb.
// Ze geven alleen naam, merk/maker en soms een omslag; geen prijzen.

const isIsbn = (code) => /^97[89]\d{10}$/.test(String(code || ''));
const noZeros = (s) => String(s || '').replace(/^0+/, '');
const clean = (s) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();

function fromOpenLibrary(j, code) {
  const b = j && j['ISBN:' + code];
  if (!b || !clean(b.title)) return null;
  const who = (b.authors && b.authors[0] && b.authors[0].name) || (b.publishers && b.publishers[0] && b.publishers[0].name) || '';
  const img = b.cover && (b.cover.medium || b.cover.small);
  return {
    name: clean(b.title), brand: clean(who), qty: b.number_of_pages > 0 ? `${b.number_of_pages} pagina's` : '',
    img: /^https:\/\/covers\.openlibrary\.org\//.test(img || '') ? img : '', // alleen omslagen van Open Library zelf
  };
}

function fromMusicBrainz(j, code) {
  const r = j && Array.isArray(j.releases) ? j.releases.find((x) => x && noZeros(x.barcode) === noZeros(code) && clean(x.title)) : null;
  if (!r) return null;
  const artist = (r['artist-credit'] || []).map((a, i, all) => clean(a.name) + (i < all.length - 1 ? (a.joinphrase || ', ') : '')).join('').trim();
  const fm = (r.media || []).map((m) => clean(m.format)).filter(Boolean);
  const qty = fm.length ? (fm.length > 1 && fm.every((f) => f === fm[0]) ? `${fm.length}× ${fm[0]}` : [...new Set(fm)].join(' + ')) : '';
  return { name: artist ? `${artist} – ${clean(r.title)}` : clean(r.title), brand: artist, qty, img: '' };
}

function fromUpc(j) {
  const it = j && j.code === 'OK' && Array.isArray(j.items) ? j.items.find((x) => x && clean(x.title)) : null;
  if (!it) return null;
  return { name: clean(it.title), brand: clean(it.brand), qty: '', img: '' }; // geen plaatjes: die staan op willekeurige websites
}

// tries: routes in volgorde. MusicBrainz eerst rechtstreeks; bij "te druk" via de eigen server, of zonder server
// één keer opnieuw na ruim een seconde. UPCitemdb staat alleen zijn eigen website toe, dus alleen via de eigen server.
function sourcesFor(code, { server = '' } = {}) {
  const c = String(code || '');
  if (!/^\d{8,14}$/.test(c)) return [];
  const e = encodeURIComponent(c);
  const mbUrl = `https://musicbrainz.org/ws/2/release/?query=barcode:${e}&fmt=json&limit=5`;
  const ol = { name: 'Open Library', tries: [{ url: `https://openlibrary.org/api/books?bibkeys=ISBN:${e}&format=json&jscmd=data` }], parse: fromOpenLibrary };
  const mb = { name: 'MusicBrainz', tries: [{ url: mbUrl }, server ? { url: server + 'mb/' + e } : { url: mbUrl, wait: 1200 }], parse: fromMusicBrainz };
  const upc = server ? { name: 'UPCitemdb', tries: [{ url: server + 'upc/' + e }], parse: fromUpc } : null;
  return (isIsbn(c) ? [ol, upc] : [mb, upc]).filter(Boolean);
}

// Voor het testrapport: één bekend product per bron.
const DIAG = [
  { name: 'Open Library', code: '9780140328721' },
  { name: 'MusicBrainz', code: '0602537479870' },
  { name: 'UPCitemdb', code: '4002293401102' },
];

const API = { isIsbn, sourcesFor, fromOpenLibrary, fromMusicBrainz, fromUpc, DIAG };
if (typeof module !== 'undefined' && module.exports) module.exports = API; else globalThis.Barcodes = API;
