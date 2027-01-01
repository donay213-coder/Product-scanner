'use strict';
// Weergavenamen, zoek- en aanbiedingenlinks. Zoeklinks zijn gewone zoekpagina's van de winkels;
// de slugs voor aanbiedingen staan op supermarktscanner.nl.

const e = encodeURIComponent;

const CHAINS = {
  ah: { name: 'Albert Heijn', search: (q) => `https://www.ah.nl/zoeken?query=${e(q)}`, product: (l) => `https://www.ah.nl/producten/product/${l}`, promo: 'https://supermarktscanner.nl/albert-heijn-aanbiedingen' },
  jumbo: { name: 'Jumbo', search: (q) => `https://www.jumbo.com/producten/?searchTerms=${e(q)}`, promo: 'https://supermarktscanner.nl/jumbo-aanbiedingen' },
  plus: { name: 'Plus', search: (q) => `https://www.plus.nl/zoekresultaten?SearchTerm=${e(q)}`, promo: 'https://supermarktscanner.nl/plus-aanbiedingen' },
  dirk: { name: 'Dirk', search: (q) => `https://www.dirk.nl/zoeken/producten/${e(q)}`, promo: 'https://supermarktscanner.nl/dirk-aanbiedingen' },
  hoogvliet: { name: 'Hoogvliet', search: (q) => `https://www.hoogvliet.com/zoeken?q=${e(q)}`, promo: 'https://supermarktscanner.nl/hoogvliet-aanbiedingen' },
  dekamarkt: { name: 'DekaMarkt', search: (q) => `https://www.dekamarkt.nl/zoeken?q=${e(q)}`, promo: 'https://supermarktscanner.nl/dekamarkt-aanbiedingen' },
  poiesz: { name: 'Poiesz', search: (q) => `https://webwinkel.poiesz-supermarkten.nl/zoeken?q=${e(q)}`, promo: 'https://supermarktscanner.nl/poiesz-aanbiedingen' },
  vomar: { name: 'Vomar', search: (q) => `https://www.vomar.nl/zoeken?search=${e(q)}` },
  coop: { name: 'Coop', search: (q) => `https://www.coop.nl/zoeken?SearchTerm=${e(q)}` },
  spar: { name: 'SPAR', search: (q) => `https://www.spar.nl/zoeken/?q=${e(q)}` },
  aldi: { name: 'Aldi', search: (q) => `https://www.aldi.nl/zoeken.html?query=${e(q)}` },
  lidl: { name: 'Lidl', search: (q) => `https://www.lidl.nl/q/search?q=${e(q)}` },
  janlinders: { name: 'Jan Linders', search: (q) => `https://www.janlinders.nl/zoeken?q=${e(q)}` },
  picnic: { name: 'Picnic' },
  ekoplaza: { name: 'Ekoplaza' },
};

const WEBSHOPS = [
  ['Google Shopping', (q) => `https://www.google.nl/search?tbm=shop&q=${e(q)}`],
  ['Tweakers Pricewatch', (q) => `https://tweakers.net/pricewatch/zoeken/?keyword=${e(q)}`],
  ['Beslist.nl', (q) => `https://www.beslist.nl/products/r/${e(q)}/`],
  ['Kieskeurig', (q) => `https://www.kieskeurig.nl/zoeken?q=${e(q)}`],
  ['bol', (q) => `https://www.bol.com/nl/nl/s/?searchtext=${e(q)}`],
  ['Amazon.nl', (q) => `https://www.amazon.nl/s?k=${e(q)}`],
  ['Coolblue', (q) => `https://www.coolblue.nl/zoeken?query=${e(q)}`],
];

// Andere winkels (bouwmarkten, warenhuizen, drogisten). Hun prijzen zitten niet in een open bron; de knop opent de
// winkel zelf. Waar het zoekadres van de winkel niet gecontroleerd is, zoekt DuckDuckGo alleen binnen die winkelsite.
const siteSearch = (domain) => (q) => `https://duckduckgo.com/?q=${e('site:' + domain + ' ' + q)}`;
// Derde kolom: soort winkel. Winkels die bij het product passen komen vooraan.
const OTHER = [
  ['Gamma', siteSearch('gamma.nl'), 'bouw'],
  ['Karwei', siteSearch('karwei.nl'), 'bouw'],
  ['Praxis', siteSearch('praxis.nl'), 'bouw'],
  ['Hornbach', (q) => `https://www.hornbach.nl/s/${e(q)}`, 'bouw'],
  ['Hubo', siteSearch('hubo.nl'), 'bouw'],
  ['Bauhaus', siteSearch('bauhaus.nl'), 'bouw'],
  ['Toolstation', siteSearch('toolstation.nl'), 'bouw'],
  ['Intratuin', siteSearch('intratuin.nl'), 'bouw'],
  ['Hema', siteSearch('hema.nl'), 'warenhuis'],
  ['Blokker', siteSearch('blokker.nl'), 'warenhuis'],
  ['Xenos', siteSearch('xenos.nl'), 'warenhuis'],
  ['Action', (q) => `https://www.action.com/nl-nl/search/?q=${e(q)}`, 'warenhuis'],
  ['Big Bazar', siteSearch('bigbazar.nl'), 'warenhuis'],
  ['Zeeman', siteSearch('zeeman.com'), 'mode'],
  ['Wibra', siteSearch('wibra.nl'), 'warenhuis'],
  ['Kruidvat', (q) => `https://www.kruidvat.nl/search?q=${e(q)}`, 'drogist'],
  ['Etos', (q) => `https://www.etos.nl/search/?q=${e(q)}`, 'drogist'],
  ['Trekpleister', siteSearch('trekpleister.nl'), 'drogist'],
  ['DA', siteSearch('da.nl'), 'drogist'],
  ['Holland & Barrett', siteSearch('hollandandbarrett.nl'), 'drogist'],
  ['Drogisterij.net', siteSearch('drogisterij.net'), 'drogist'],
  ['MediaMarkt', siteSearch('mediamarkt.nl'), 'elektronica'],
  ['Expert', siteSearch('expert.nl'), 'elektronica'],
  ['Alternate', siteSearch('alternate.nl'), 'elektronica'],
  ['Megekko', siteSearch('megekko.nl'), 'elektronica'],
  ['Azerty', siteSearch('azerty.nl'), 'elektronica'],
  ['IKEA', siteSearch('ikea.com/nl'), 'wonen'],
  ['Leen Bakker', siteSearch('leenbakker.nl'), 'wonen'],
  ['Kwantum', siteSearch('kwantum.nl'), 'wonen'],
  ['Jysk', siteSearch('jysk.nl'), 'wonen'],
  ['Fonq', siteSearch('fonq.nl'), 'wonen'],
  ['Wehkamp', siteSearch('wehkamp.nl'), 'wonen'],
  ['Decathlon', siteSearch('decathlon.nl'), 'sport'],
  ['Intersport', siteSearch('intersport.nl'), 'sport'],
  ['Intertoys', siteSearch('intertoys.nl'), 'speelgoed'],
  ['Zalando', siteSearch('zalando.nl'), 'mode'],
  ['Zooplus', siteSearch('zooplus.nl'), 'dier'],
  ['Pets Place', siteSearch('petsplace.nl'), 'dier'],
  ['Bruna', siteSearch('bruna.nl'), 'boeken'],
];
const OTHER_SHOPS = OTHER.map(([n]) => n);
// Woorden in de productnaam → soort winkel (grof; alleen voor de volgorde van de knoppen).
// Korte woorden moeten los staan ("pan" niet in "pannenkoek"); langere stukken tellen ook in samenstellingen ("accuboormachine").
const kw = (list) => new RegExp(list.split(' ').map((w) => (w.length <= 4 ? `\\b${w}\\b` : w)).join('|'), 'i');
const KINDS = [
  ['elektronica', kw('tv televisie laptop telefoon iphone samsung smartphone koptelefoon oordop tablet ipad monitor printer camera speaker ssd usb kabel oplader lader playstation ps5 xbox nintendo console wasmachine wasdroger koelkast vriezer vaatwasser stofzuiger magnetron airfryer koffiezet koffiemachine waterkoker föhn scheerapparaat batterij')],
  ['bouw', kw('boormachine boor zaag schroef schroeven spijker verf cement beton tegel hout plank gereedschap lijm kit ladder kraan stopcontact schakelaar tuinslang tuinset potgrond zand grind schuur hek grasmaaier accu')],
  ['wonen', kw('bank bankstel stoel tafel kast bed matras kussen dekbed gordijn vloerkleed lamp servies pan koekenpan bestek glazen handdoek opberg spiegel kaars')],
  ['sport', kw('fiets voetbal hardloop sport fitness yoga tent slaapzak ski zwem tennis racket halter')],
  ['speelgoed', kw('lego duplo speelgoed pop puzzel bordspel spel playmobil barbie knuffel')],
  ['mode', kw('schoen sneaker jas broek shirt jurk trui sokken tas horloge pyjama ondergoed')],
  ['dier', kw('hond honden kat katten kitten puppy vogel konijn aquarium kattenbak dierenvoer brokken')],
  ['drogist', kw('shampoo conditioner tandpasta tandenborstel deodorant deo crème creme vitamine luier scheermes make-up makeup mascara parfum zonnebrand douchegel zeep')],
  ['boeken', kw('boek roman tijdschrift strip')],
];
function kindsOf(text) { const t = String(text || ''); return new Set(KINDS.filter(([, re]) => re.test(t)).map(([k]) => k)); }

const DEAL_SITES = [
  ['Beste aanbiedingen (Supermarktscanner)', 'https://supermarktscanner.nl/beste-supermarkt-aanbiedingen'],
  ['Supermarktaanbiedingen.com', 'https://www.supermarktaanbiedingen.com/'],
  ['Folders.nl', 'https://www.folders.nl/'],
];

// Eigen winkellabels (geen officiële logo's): korte naam in ongeveer de kleur van de winkel, met leesbare tekstkleur.
const BADGES = {
  ah: ['AH', '#00a0e2', '#002b55'], jumbo: ['J', '#fdd700', '#111111'], plus: ['PL', '#2e8540', '#ffffff'], dirk: ['D', '#e30613', '#ffffff'],
  hoogvliet: ['HV'], nettorama: ['NR', '#e2001a', '#ffffff'], dekamarkt: ['DK'], poiesz: ['PZ'], vomar: ['V'], coop: ['C', '#f37021', '#1a0d00'], spar: ['SP', '#d71920', '#ffffff'],
  aldi: ['AL', '#001e78', '#ffffff'], lidl: ['L', '#0050aa', '#fff000'], janlinders: ['JL'], picnic: ['PC', '#e1171e', '#ffffff'], bol: ['bol', '#0000a4', '#ffffff'], ebay: ['eB', '#3665f3', '#ffffff'],
};
const NEUTRAL = ['#5f5e5a', '#ffffff'];
const slug = (x) => String(x || '').toLowerCase().replace(/[^a-z]/g, '');
function badge(nameOrKey) {
  const k = slug(nameOrKey), key = BADGES[k] ? k : k === 'bolcom' ? 'bol' : Object.keys(CHAINS).find((c) => slug(CHAINS[c].name) === k);
  const b = key && BADGES[key];
  if (b) return { abbr: b[0], bg: b[1] || NEUTRAL[0], fg: b[2] || NEUTRAL[1], known: true };
  const t = String(nameOrKey || '').replace(/[^A-Za-z0-9]/g, '');
  return { abbr: t ? t.slice(0, 3).toUpperCase() : '?', bg: NEUTRAL[0], fg: NEUTRAL[1], known: false };
}
function chainInfo(key) {
  const k = String(key).toLowerCase().replace(/[^a-z]/g, '');
  return { key: k, ...(CHAINS[k] || { name: String(key).charAt(0).toUpperCase() + String(key).slice(1) }) };
}

function links(text) {
  return {
    shops: Object.values(CHAINS).filter((c) => c.search).map((c) => ({ name: c.name, url: c.search(text) })),
    webshops: WEBSHOPS.map(([name, f]) => ({ name, url: f(text) })),
    others: (() => {
      const k = kindsOf(text), list = OTHER.map(([name, f, cat], i) => ({ name, url: f(text), cat, fit: k.has(cat), i }));
      return list.sort((a, b) => (b.fit - a.fit) || (a.i - b.i)).map(({ name, url, cat, fit }) => ({ name, url, cat, fit }));
    })(),
    promos: [
      ...Object.values(CHAINS).filter((c) => c.promo).map((c) => ({ name: `${c.name} aanbiedingen`, url: c.promo })),
      ...DEAL_SITES.map(([name, url]) => ({ name, url })),
    ],
  };
}

// Huismerken: de woorden waarmee eigen producten in de supermarktdata beginnen, zoals de data ze schrijft na normaliseren
// (kleine letters, zonder accenten of leestekens: "G'woon" → "g woon", "Bonbébé" → "bonbebe").
// Superunie (inkooporganisatie van o.a. PLUS, Dirk, DekaMarkt, Hoogvliet, Vomar, Poiesz, Coop, SPAR) levert haar leden
// dezelfde eigen merken: G'woon, 1 de Beste en merken als Melkan (zuivel), First Choice (cola), Bonbébé (babyvoeding).
const SUPERUNIE = ['melkan', 'first choice', 'bonbebe', 'daily chef', 'vismarine', 'schuttersbier', 'bon appetit', 'bakkers weelde', 'topvit', 'bumblies'];
const HOUSE = {
  // AH: Perla (koffie), Delicata (chocolade), De Zaanse Hoeve (zuivel), Care (verzorging), Etos (drogisterij van hetzelfde concern).
  // Ook merken die alleen bij één winkel liggen en daar als eigen merk gelden: Streeckgenoten (AH), Kraakman en Wapenaer (Jumbo),
  // Vleeschmeesters (Dirk), Koggelandse (Hoogvliet).
  ah: ['ah', 'albert heijn', 'perla', 'delicata', 'de zaanse hoeve', 'care', 'etos', 'streeckgenoten'],
  // Jumbo: Jumbo's, La Place (mede-eigenaar) en HEMA (eigen merk van HEMA, bij Jumbo verkocht)
  jumbo: ['jumbo', 'jumbos', 'la place', 'hema', 'kraakman', 'wapenaer'],
  plus: ['plus', 'biologisch plus', 'gijs', ...SUPERUNIE],
  spar: ['spar', 'g woon', 'bakkershart', 'foodclub', ...SUPERUNIE],
  dirk: ['1 de beste', 'dirk', 'vleeschmeesters', ...SUPERUNIE],
  dekamarkt: ['1 de beste', 'g woon', 'dekavers', 'dekamarkt', ...SUPERUNIE],
  hoogvliet: ['g woon', 'hoogvliet', '1 de beste', 'koggelandse', ...SUPERUNIE],
  vomar: ['g woon', '1 de beste', 'vomar', ...SUPERUNIE],
  poiesz: ['g woon', '1 de beste', 'poiesz', ...SUPERUNIE],
  coop: ['coop', 'g woon', ...SUPERUNIE],
  janlinders: ['jan linders', 'g woon', ...SUPERUNIE],
  // Lidl en Aldi: in de supermarktdata staat het merk meestal niet in de naam (zie HOUSE_GENERIC), maar bij een gescand
  // product wel; dan weet de app dat het zelf al een huismerk is.
  lidl: ['lidl', 'milbona', 'solevita', 'freeway', 'saskia', 'crownfield', 'fin carre', 'deluxe', 'chef select', 'vemondo', 'kania', 'alesto',
    'favorina', 'italiamo', 'vitasia', 'freshona', 'dulano', 'combino', 'golden sun', 'tastino', 'snack day', 'bellarom', 'lord nelson', 'w5',
    'cien', 'formil', 'perlenbacher', 'baresa', 'mister choc', 'sondey', 'kong strong', 'trattoria alfredo', 'lupilu', 'belbake', 'maribel',
    'grafschafter', 'sweet corner'],
  aldi: ['aldi', 'milsani', 'milfina', 'moser roth', 'lacura', 'tandil', 'choceur', 'barissimo', 'kokett', 'river', 'rio d oro', 'golden power',
    'biscotto', 'karlskrone', 'bellasan', 'my vay'],
};
// Ketens waar eigen producten geen merknaam in de naam hebben ("Hagelslag melk" bij Lidl).
const HOUSE_GENERIC = ['lidl', 'aldi'];
// Mijn winkels: prijzen van de winkels waar je komt apart van de rest (volgorde blijft). Geen keuze = alle winkels.
// country (Duitsland-stand, 'DE'): prijzen met dat land (Open Prices) tellen ook als de jouwe.
function splitMine(rows, mine, { country = '' } = {}) {
  const cc = String(country).toUpperCase();
  if ((!mine || !mine.length) && !cc) return { mine: rows, rest: [] };
  const m = new Set((mine || []).map((x) => String(x).toLowerCase()));
  const isMine = (r) => m.has(String(r.shop || '').toLowerCase()) || (!!cc && String(r.country || '').toUpperCase() === cc);
  return { mine: rows.filter(isMine), rest: rows.filter((r) => !isMine(r)) };
}
// Duitse winkels: geen open prijsbron (zoals Checkjebon) in Duitsland, wel kiesbaar voor lijstjes en eigen prijzen.
// Zoekknoppen gaan via Google, alleen binnen de site van de winkel: hun eigen zoekadressen zijn niet controleerbaar.
const DE_SHOPS = [
  { name: 'REWE', site: 'rewe.de' }, { name: 'EDEKA', site: 'edeka.de' }, { name: 'Aldi Süd', site: 'aldi-sued.de' }, { name: 'Aldi Nord', site: 'aldi-nord.de' },
  { name: 'Lidl Duitsland', site: 'lidl.de' }, { name: 'Kaufland', site: 'kaufland.de' }, { name: 'Netto', site: 'netto-online.de' }, { name: 'Penny', site: 'penny.de' },
  { name: 'dm', site: 'dm.de' }, { name: 'Rossmann', site: 'rossmann.de' },
];
const deOf = (n) => DE_SHOPS.find((x) => x.name.toLowerCase() === String(n || '').toLowerCase());
const isDe = (n) => !!deOf(n);
function deLinks(q, names) {
  q = String(q || '').trim();
  if (!q) return [];
  return (names || []).map(deOf).filter(Boolean).map((x) => ({ name: x.name, url: `https://www.google.de/search?q=${encodeURIComponent(q + ' site:' + x.site)}` }));
}
const API = { CHAINS, chainInfo, badge, links, kindsOf, HOUSE, HOUSE_GENERIC, OTHER_SHOPS, splitMine, DE_SHOPS, isDe, deLinks };
if (typeof module !== 'undefined' && module.exports) module.exports = API; else globalThis.Shops = API;
