// Melding op de telefoon als iets van je lijstje of je vaste boodschappen in de aanbieding is. De server (worker/melding.mjs) zoekt
// elke ochtend met dezelfde regels als de app (lib/folders.js); hier staat wat daarvan nieuw is, en de tekst van het bericht.
import Folders from '../lib/folders.js';

export const MAX = 30;    // zoveel producten (net zoveel als het blok "Deze week in de aanbieding" opvraagt)
const LINES = 4;   // zoveel regels in het bericht
const text = (s, n) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim().slice(0, n);

// Wat de telefoon stuurt: alleen naam en barcode van de producten, en je winkels.
export function clean(b) {
  const seen = new Set(), items = [];
  for (const x of Array.isArray(b && b.items) ? b.items : []) {
    const name = text(x && x.name, 120), code = /^\d{8,14}$/.test((x && x.code) || '') ? String(x.code) : '', key = code || name.toLowerCase();
    if (name.length < 2 || seen.has(key)) continue;
    seen.add(key); items.push(code ? { name, code } : { name });
    if (items.length === MAX) break;
  }
  return { items, shops: (Array.isArray(b && b.shops) ? b.shops : []).map((s) => text(s, 40)).filter(Boolean).slice(0, 40), lang: b && b.lang === 'en' ? 'en' : 'nl' };
}

// Dezelfde aanbieding hooguit één keer melden. seen: {aanbieding: laatste dag}; verlopen regels gaan weg, dus volgende maand telt hij weer.
const idOf = (o) => [o.key, Folders.norm(o.product), Folders.norm(o.size), o.price || o.deal].join('|').slice(0, 200);
const plus = (day, n) => new Date(Date.parse(day + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
export function news(deals, seen, today) {
  const was = Object.fromEntries(Object.entries(seen || {}).filter(([, d]) => d >= today)), now = { ...was }, out = [];
  for (const d of deals || []) {
    const offers = d.offers.filter((o) => !(idOf(o) in was));
    for (const o of d.offers) now[idOf(o)] = o.until && o.until >= today ? o.until : plus(today, 7);
    if (offers.length) out.push({ ...d, offers });
  }
  return { news: out, seen: now };
}

const DAYS = { nl: ['zo', 'ma', 'di', 'wo', 'do', 'vr', 'za'], en: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] };
const MONTHS = { nl: 'jan feb mrt apr mei jun jul aug sep okt nov dec'.split(' '), en: 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ') };
const date = (day, lang) => { const d = new Date(day + 'T12:00:00Z'); return `${DAYS[lang][d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[lang][d.getUTCMonth()]}`; };
const eur = (n, lang) => (lang === 'en' ? '€' + n.toFixed(2) : '€ ' + n.toFixed(2).replace('.', ','));
function line(o, lang) {
  const en = lang === 'en', size = o.size && !Folders.norm(o.product).includes(Folders.norm(o.size)) ? ' ' + o.size : '';
  const price = [o.deal, o.price ? eur(o.price, lang) : '', o.normal ? `(${en ? 'usually' : 'normaal'} ${eur(o.normal, lang)})` : ''].filter(Boolean).join(' ');
  return `${o.shop}: ${text(o.product + size, 70)}, ${price}${o.until ? (en ? ', until ' : ', t/m ') + date(o.until, lang) : ''}`;
}
// Het bericht. test: iemand zet de meldingen aan of vraagt een proef: dan altijd een bericht, ook als er niets is. Anders null bij niets.
export function message(deals, { lang = 'nl', test = false } = {}) {
  const en = lang === 'en', n = deals.length, one = n === 1 ? text(deals[0].name, 60) : '';
  if (!n && !test) return null;
  const what = n === 1 ? (en ? `On offer: ${one}` : `In de aanbieding: ${one}`) : en ? `${n} of your groceries are on offer` : `${n} van je boodschappen in de aanbieding`;
  const title = test ? (en ? 'Notifications are on' : 'Meldingen staan aan') : what;
  if (!n) return { title, body: en ? 'Nothing on your list is on offer right now. We will let you know when that changes.' : 'Nu is er niets van je lijstje in de aanbieding. Zodra dat verandert, krijg je een melding.' };
  const lines = deals.slice(0, LINES).map((d) => line(d.offers[0], lang));
  if (n > LINES) lines.push(en ? `and ${n - LINES} more` : `en nog ${n - LINES}`);
  return { title, body: [...(test ? [n === 1 ? what : what + ':'] : []), ...lines, 'Via PrijsProfeet'].join('\n') };
}

// Het volgende moment om te kijken: 's ochtends om 9 uur in Nederland, een paar minuten verspreid. De aanbiedingen zijn dan vers.
export function nextMorning(now, spread = 0) {
  const hour = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Amsterdam', hour: '2-digit', hourCycle: 'h23' });
  for (let t = Math.floor(now / 36e5) * 36e5; ; t += 36e5) if (Number(hour.format(t)) === 9 && t + spread > now + 6e4) return t + spread;
}
export const today = (now) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Amsterdam', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
