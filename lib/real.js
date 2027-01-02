'use strict';
// Is dit wat iemand zoekt, of zit het er alleen in? "Spek" is niet spekkoek, Spekkenpret of haricots verts met spek; "ham" geen
// smeerkaas ham. Zoeken laat eerst het product zelf zien; de rest staat er ingeklapt onder, zodat er niets kwijtraakt.
// Ook hier: "spek koek" is spekkoek, en "eiersalade" heet in de winkel vaak "Ei salade".
// Laden na match.js, search.js en aisles.js.
const M = typeof module !== 'undefined' && module.exports ? require('./match') : globalThis.Match;
const S = typeof module !== 'undefined' && module.exports ? require('./search') : globalThis.Search;
const A = typeof module !== 'undefined' && module.exports ? require('./aisles') : globalThis.Aisles;

const list = (s) => new Set(s.trim().split(/\s+/));
// Na deze woorden komt wat erin zit, of waar het voor is.
const AFTER = new Set(['met', 'in', 'voor', 'tegen', 'zonder', 'geen', 'naar', 'uit', 'obv']);
// Woorden die iemand erbij typt zonder dat ze in de naam staan.
const LINK = new Set(['van', 'de', 'het', 'een', 'bij']);
// Een deel, vorm of verpakking van hetzelfde: spekblokjes zijn spek, koffiepads zijn koffie, bloemkoolroosjes zijn bloemkool.
const CUT = /^(s|n|en|e|blokjes|blokje|reepjes|reepje|reep|plakjes|plakken|plak|schijfjes|schijven|roosjes|partjes|parten|stukjes|stukken|snippers|filets?|haasjes|krieltjes|kriel|pads?|bonen|capsules|cups|poeder|zakjes|vlokken|tabletten|blokken|rollen|doekjes|puntjes|sticks?|jes|tjes|pjes|etjes|kjes|je|tje)$/;
const CUTS = { eend: /^(en)?(borst|borstfilet|bouten|bout|poten|filet)$/, spek: /^(lappen|lap|lapjes|rib|ribben)$/, kip: /^(pen)?(filets?|dijen|dij|dijfilets?|poten|bouten|drumsticks|vleugels|haasjes|gehakt|burgers?|schnitzels?|reepjes|blokjes|shoarma|sate)$/,
  zalm: /^(moten|moot|forel)$/, varken: /^s(haas|lappen|vlees|reepjes|gehakt)$/, rund: /^(er)?(gehakt|lappen|riblappen|vlees|poulet|burgers?|rookvlees)$/, chocolade: /^(letters?|tablet|tabletten|repen|eitjes|munten|druppels)$/, toilet: /^(papier)$/, drop: /^(mix|toppers|toefjes|toffees|fruit|veters|staafjes|sleutels)$/, suiker: /^(klontjes|klonten|sticks)$/ };
// Eindigt een woord hierop, dan is het meestal echt dat product: rookworst is worst, scharreleieren zijn eieren. Behalve deze:
const NOT_HEAD = { appel: /(aard|sinaas|granaat)appel/, ei: /bei/, melk: /(karne|poeder|moeder|choco|koffie|kokos|amandel|haver|soja|rijst|noten|reinigings|body|zonne)/, ijs: /(rad|an|parad|bew|pr|gr|w|onderw)ijs$/, wijn: /zwijn/, ham: /(graham|champ)/,
  boter: /(pinda|cacao|body|noten|amandel|shea)/, kaas: /(pinda|smeer|lemon)/, vis: /(vis|inktvis)$/, sap: /(^wies)/, bier: /(gember)/, ui: /./, prei: /(s)prei/, rijst: /./, olie: /./, thee: /./, peer: /./, peren: /./, kip: /./, kool: /(houts)kool/, brood: /(kokos|krenten|suiker|ham)brood/, noten: /(borrel)/, bloem: /./, water: /./, zout: /./, room: /./, kruiden: /./, zalm: /./ };
const HEAD_OK = { bloem: /^(tarwe|patent|spelt|rijst|mais|bak)bloem$/, rijst: /^(basmati|pandan|zilvervlies|sushi|risotto|dessert|jasmijn|snelkook|paella|tover|dessert)rijst$/, olie: /^(olijf|zonnebloem|bak|arachide|frituur|koolzaad)olie$/, thee: /^(groene|kruiden|munt|rooibos|citroen|gember|kamille|vruchten|bosvruchten|zwarte|ijs)thee$/,
  peer: /^(stoof|hand)pe(er|ren)$/, kip: /^(scharrel|braad|grill?|soep)kip$/, room: /^(slag|kook)room$/, water: /^(mineraal|bron)water$/, zout: /^(zee|keuken|tafel)zout$/, zalm: /^(rook)zalm$/ };
// Staat zo'n woord er ook in en vroeg je er niet om, dan is het een ander product: tomatensaus, hamkroket, zalmsalade, kattenvoer met kip.
const OTHER = /(snijder|schiller|rings|ringen|saus|sausje|sauzen|ketchup|mayonaise|dressing|dip|dips|spread|tapenade|soep|bouillon|bouillonblokjes|drinkbouillon|salade|salades|slaatje|croissants?|broodjes?|ruitbroodje|bagels?|toast|toastjes|crackers?|wafels?|rijstwafels?|chips|nootjes|popcorn|zoutjes|borrelzoutjes|snacks?|snackstrips?|snackmix|reep|repen|letter|hagelslag|hagel|muisjes|dessert|toetje|mousse|pudding|trifle|vla|yoghurt|kwark|drinkyoghurt|ijsjes?|schnitt|koek|koeken|koekjes|biscuits?|cakes?|cakejes|taart|taartje|gebak|pizza|pizzas|quiche|rosti|lasagne|macaroni|tortellini|ravioli|spaghetti|noedels|maaltijd|maaltijden|maaltijdmix|maaltijdhapje|groentehapje|fruithapje|hapje|menu|knijpfruit|schotel|ovenschotel|stamppot|bakplaat|mix|kruidenmix|bakmix|broodmix|boemboe|azijn|siroop|limonade|sap|drink|ontbijtdrink|smoothie|shot|stout|radler|likeur|creamer|zeep|handzeep|shampoo|conditioner|douche|douchegel|creme|lotion|tandpasta|tandenborstel|mondwater|reiniger|toiletreiniger|allesreiniger|schoonmaak|afwasmiddel|wasmiddel|wasverzachter|toiletpapier|toiletblok|papier|servetten|badbruis|kaarsen?|bijenwaskaars|cadeauzak|tap|schaar|maker|houder|clips|zakjes|kattenvoer|hondenvoer|kattensnacks|hondensnacks|hondenpate|natvoer|brokjes|jerkies|pate|rillette|kroketten|kroket|loempias?|burgers?|hamburgers?|visburgers|rookworst|knakworst|adventkalender|pakket|verspakket|soeppakket|spekken|marshmallows|kauwgom|mints?|pastilles|keelpastilles?|geur|kaas|salami|worst|boterhamworst|grillworst|knaks|pepsels|flips|knabbels|kruier|cruesli|muesli|granola|ontbijtgranen|rijst|tonijn|tonijnstukken|sardines?|ansjovis|horsmakreel|confiture|^wc|roomijs|slagroomijs|mochi|bavaroise|fruitbeleg|broodbeleg|focaccia|crostini|ragout|kransjes|kransen|kerstkransen|spritsen|amandelstaaf|staaf|donuts?|chutney|pizzatopping|piccolinis|gyoza|dumplings|koekhanger|kerstboomkoekhanger|doekjes|jodenkoek|sandwich|sandwiches|worstjes|knakworsten|rookworsten|wereldgerecht|wereldgerechten|roerbak|tagliatelle|penne|pasta|wraps?|bladerdeeg|noodles)$/;
const PET = list('kat katten hond honden kattenvoer hondenvoer adult senior kitten puppy whiskas felix sheba catisfactions almo pedigree cesar bonzo frolic vitakraft rodi smuldier purina');
const CRISPS = list('pringles lays doritos croky cheetos'); // een merk dat zelf al zegt wat het is
const TOYS = list('lego duplo playmobil carrera jamara hasbro mattel');
const NONFOOD = new Set(['huishouden', 'drogist']);
// Ligt het in de winkel heel ergens anders, dan is het een ander product ("Roomboter appelflap", "Melk hele hazelnoot").
const ELSEWHERE = { zuivel: 'snoep brood ontbijt diepvries groente vlees', kaas: 'brood ontbijt', vlees: 'snoep brood ontbijt zuivel', dranken: 'snoep diepvries brood',
  alcohol: 'snoep diepvries brood conserven groente zuivel ontbijt pasta kaas vlees', pasta: 'brood kaas zuivel' };
const APART = { groente: ['groente', 'diepvries', 'conserven'], vlees: ['vlees', 'diepvries', 'conserven', 'kaas'], brood: ['brood', 'diepvries'] };
// Alleen een smaak als je koek of iets anders droogs zoekt.
const TASTE = /^(yoghurt|mousse|limonade)$/;
// Bij deze vraag horen die woorden juist wel.
const FINE = { kaas: /^(snacks?|worst)$/, bier: /radler$/, hagelslag: /(mix|smoothie)$/, waterijs: /mix$/, kers: /^$/, chocolade: /(reep|repen|letter|hagelslag|hagel|eitjes|mousse|kransjes|kransen|staaf|kaas)$/, pizza: /./, tortellini: /./, tortelloni: /./, ravioli: /./, salade: /./, saus: /./, chips: /./, wrap: /./, quiche: /./, stamppot: /./, pannenkoek: /./, sandwich: /./, broodje: /./, croissant: /./, tosti: /./, drop: /(mix|pastilles?)$/, soep: /./, wijn: /(tap)$/, nasi: /(mix|kruidenmix|boemboe|kruiden)$/, bami: /(mix|kruidenmix|boemboe|kruiden)$/, snoep: /(rijst|spekken|marshmallows|mix|drop|zakjes)$/, noten: /(mix|nootjes)$/, kip: /(burgers?)$/, shampoo: /(anti|mint)$/, ijs: /(ijs|ijsjes?|cakes?|cake|taart|sandwich|repen|reep|mix|dessert|yoghurt)$/, vis: /(burgers|visburgers|tonijn|tonijnstukken|sardines?|ansjovis|horsmakreel)$/,
  eend: /^$/, thee: /(mints?|kruiden|zakjes)$/, koffie: /(capsules|cups|pads|zakjes)$/, tandpasta: /(mints?|smaak|creme)$/, kauwgom: /(mints?|smaak)$/, koek: /(reep|mix|kransjes|kransen|spritsen|staaf|biscuits?|jodenkoek)$/, brood: /(broodjes?|toast|bagels?)$/, yoghurt: /(drink)$/, vla: /(smaak|dessert)$/, water: /(smaak)$/, limonade: /(siroop|smaak)$/, worst: /(worst|worstjes|worsten|snacks?|knaks|salami)$/, knakworst: /(knaks|worstjes)$/, kroket: /kaas$/, kroketten: /kaas$/, mayonaise: /saus$/, tonijn: /tonijnstukken$/ };
// Hier staat bijna altijd iets anders bij ("Roomboter kransjes", "Geen suiker toegevoegd", "luxe kransjes melk puur wit"): alleen goed met deze woorden erbij.
const ONLY = { zout: /^(zout|zee|zeezout|keuken|keukenzout|tafel|tafelzout|jodium|gejodeerde?|jozo|extra|fijne?|grove?|himalaya|himalayazout|roze|mediterraan|middellandse?|keltisch|natuurlijke?|biologische?|bio|vlokken|molen|navul(ling)?|strooi|strooibus|bus|pak|zak|maldon|zonder|natrium|voordeelpak)$/, boter: /^(boter|(on)?gezouten|wikkel|smeerbare?|smeuige|zachte?|echte|gras|boeren|blok|kuip|kuipje|pak|pakje|voordeelpak|stuk|creme|licht|lactosevrije?|maar|dan|volle|verse|goud|botergoud|biologische?|bio|plantaardige?)$/,
  suiker: /^(fijne?|extra|kristal|riet|ruwe|bruine?|witte?|donkere?|lichte?|basterd|poeder|gelei|vanilline?|klontjes|klonten|klont|sticks?|natuurlijke?|biologische?|bio|kokosbloesem|kokos|oer|greinsuiker|zak|pak|bus|grove?|parel|mini)$/ };
// Zoveel eten heet naar wat erin zit, dat losse smaken bij groente en fruit strenger gaan (Appel & perzik, gedroogde tomaten).
const FRESH_NOT = list('olie gevulde gedroogd gedroogde gepofte gemarineerd gemarineerde gekonfijte ingelegde puree poeder geroosterde krokante fris frisse strooier schuim');

const ADJ = /^(rode|rood|witte|wit|groene|groen|zwarte|zwart|gele|geel|volle|halfvolle|magere|zure|zoete|zoute|verse|vers|jonge|jong|oude|oud|belegen|geraspte|gerookte|gerookt|grote|kleine|mini|biologische|biologisch|bio|glutenvrij|glutenvrije|bruin|bruine|naturel|light|zero|gevulde|gesneden|houdbare|lactosevrije|roze|blauwe|griekse|franse|chinese)$/;
// Zo'n samenstelling staat in de winkel vaak los, en soms omgekeerd: eiersalade = Ei salade, paprikachips = Chips paprika.
const LOOSE = ['salade', 'soep', 'saus', 'thee', 'sap', 'jam', 'chips', 'brood', 'broodje', 'broodjes', 'vla', 'yoghurt', 'drink', 'pizza', 'croissant', 'croissants', 'kroepoek', 'ijs'];
function parts(t) {
  const b = LOOSE.filter((h) => t.endsWith(h) && t.length >= h.length + 2).sort((x, y) => y.length - x.length)[0];
  return b ? [t.slice(0, -b.length).replace(/^eier$/, 'ei'), b] : null;
}
const more = (a) => [a + 'en', a + 's', a + 'n', a + a.slice(-1) + 'en'];
// Rode paprika = Paprika rood, groene pesto = Pesto groen, kruimige aardappelen = Aardappelen kruimig.
const SHORT = { rode: 'rood', gele: 'geel', witte: 'wit', volle: 'vol', halfvolle: 'halfvol', magere: 'mager', verse: 'vers', grote: 'groot', jonge: 'jong', oude: 'oud', blauwe: 'blauw', bruine: 'bruin', groene: 'groen', zwarte: 'zwart', grove: 'grof', paarse: 'paars', milde: 'mild' };
const flat = (w) => SHORT[w] || (/(ige|ische|ende|erde|erkte|ookte|aspte|eefde|oogde|elde)$/.test(w) ? w.slice(0, -1) : w);
const same = (a, b) => a === b || flat(a) === flat(b) || S.stem(a) === S.stem(b) || S.sameWord(a, b) || more(a).includes(b) || more(b).includes(a); // ui en uien

// Welke woorden van de naam gaan over dit zoekwoord? [] = geen.
function hits(t, ws) {
  const st = S.stem(t), key = Object.keys(NOT_HEAD).find((k) => S.stem(k) === st), cut = CUTS[Object.keys(CUTS).find((k) => S.stem(k) === st)], out = [];
  ws.forEach((x, i) => {
    if ((x === 'bloemen') !== (t === 'bloemen') && st === 'bloem' && x.startsWith('bloem') && x.length < 8) return; // een bos bloemen of bloem om mee te bakken
    if (t === 'spek' && x === 'spekken') return; // snoep
    if (same(x, t)) { out.push(i); return; }
    const begin = [t, st].find((b) => b.length >= 3 && x.startsWith(b)), rest = begin ? x.slice(begin.length) : '';
    if (rest && (CUT.test(rest) || (cut && cut.test(rest)))) { out.push(i); return; }
    const sx = S.stem(x);
    if (st.length >= 2 && ((sx.length >= st.length + 3 && sx.endsWith(st)) || (x.length >= t.length + 3 && x.endsWith(t))) && (key && HEAD_OK[key] ? HEAD_OK[key].test(x) : key ? !NOT_HEAD[key].test(x) : st.length >= 4 || t === 'jam')) out.push(i);
  });
  if (!out.length) { const p = parts(t); if (p) { const a = ws.findIndex((x) => same(x, p[0])), b = ws.findIndex((x) => same(x, p[1])); if (a >= 0 && b >= 0) return [a, b]; } }
  return out.length ? out : S.run(t, ws) || out; // redbull = Red Bull
}
const wordsOf = (s) => M.canon(M.stripSize(s)).split(' ').map((w) => w.replace(/^[.,]+|[.,]+$/g, '')).filter((w) => w && !/^\d/.test(w));

const MIXER = new Set('rum bacardi whisky whiskey bourbon gin vodka wodka jenever likeur malibu captain'.split(' '));
// true: dit is het. name: zoals de winkel het noemt; o.brand, o.aisle: als die bekend zijn.
function isIt(query, name, o = {}) {
  const ws = wordsOf(name), q = S.glueTo(wordsOf(query), ws);
  if (!q.length) return true;
  const own = o.own ? wordsOf(o.own) : ws, self = /salades?$/.test(query.trim().toLowerCase()) ? null : A.byName(M.typed(M.norm(query))), of = o.aisle || A.byName(name);
  const brand = new Set([...wordsOf(o.brand || ''), ...ws.slice(0, Math.max(0, ws.length - own.length))]); // merk: uit de bron, of wat er vóór de eigen naam staat
  if (o.own) for (const w of own) brand.delete(w); // "Boerderij Chips" maakt chips zeezout: dat blijven chips
  const nq = q.join(' '), nn = ws.join(' ');
  if (nn === nq || (own.join(' ') === nq && !ws.some((w) => PET.has(w)))) return true; // Catisfactions kaas is kattensnoep
  const used = new Set(), at = [];
  const phrase = S.synonyms(nq).find((p) => (' ' + nn + ' ').includes(' ' + p + ' ') || ws.some((w) => w === p));
  if (phrase) { const p = phrase.split(' '), i = ws.findIndex((w, k) => p.every((y, j) => ws[k + j] === y)); p.forEach((_, j) => used.add(i + j)); at.push(i); }
  else for (const t of q) {
    const h = hits(t, ws);
    if (!h.length && LINK.has(t) && q.length > 2) continue; // "stroopwafels van sondey"
    if (!h.length) return false;
    h.forEach((i) => used.add(i));
    if (!ADJ.test(t)) at.push(Math.min(...h));
  }
  if (self && !NONFOOD.has(self) && NONFOOD.has(of)) return false; // eten tegenover schoonmaak, verzorging, babyhapjes en dierenvoer
  if (self && ELSEWHERE[self] && ELSEWHERE[self].split(' ').includes(of)) return false;
  const pet = q.some((w) => PET.has(w) || /^(katten|honden)/.test(w));
  if (!pet && ws.some((w, i) => PET.has(w) && !used.has(i))) return false;
  if (!q.some((w) => TOYS.has(w)) && ws.some((w) => TOYS.has(w))) return false;
  const inBrand = at.length > 0 && at.every((i) => brand.has(ws[i])) && !at.some((i) => ws.indexOf(ws[i], i + 1) > 0);
  if (inBrand && (!self || self === of || (self === 'dranken' && of === 'zuivel'))) return true; // "Red Bull": alles van dat merk
  if (ws.some((w) => MIXER.has(w)) && /^(cola|tonic|sap|sinaasappelsap|limonade|ijsthee)$/.test(q[q.length - 1]) && !q.some((w) => MIXER.has(w))) return false; // rum cola is geen cola
  if (ws.includes('ristorante') && !q.some((w) => /^(ristorante|oetker|pizzas?)$/.test(w))) return false; // "Dr. Oetker Ristorante 4 kazen" is een pizza
  const lead = ws.findIndex((w, i) => i > 0 && w.length > 2 && !used.has(i) && q.some((t) => t !== w && t.endsWith(w))); // "Soep in blik stevige tomatensoep"
  const first = Math.min(...(at.length ? at : [0]), ...(lead > 0 ? [lead] : []));
  if (ws.some((w, i) => i > 0 && i < first && AFTER.has(w) && !q.includes(w))) return false;
  if (!q.includes('smaak') && ws[first + 1] === 'smaak') return false;
  const only = q.length === 1 && ONLY[q[0].replace(/^room/, '')];
  const front = brand.size ? 0 : first; // merk onbekend: dan mogen er twee onbekende woorden vóór staan
  if (only) { const odd = ws.map((w, i) => i).filter((i) => !used.has(i) && !brand.has(ws[i]) && !only.test(ws[i]) && !M.STORE_WORDS.has(ws[i])); if (odd.some((i) => i >= front) || odd.length > 2) return false; }
  if (NONFOOD.has(self)) return true; // billendoekjes lotion, kattenvoer mousse
  if (ws[first + 1] === 'kruiden' && !q.includes('kruiden')) return false; // "Kruidenboter kruiden", wel "Roomkaas fijne kruiden"
  const branded = q.length > 1 && [...used].some((i) => brand.has(ws[i]) && !M.STORE_WORDS.has(ws[i]) && !ADJ.test(ws[i])); // "Lay's paprika": dan zijn chips juist goed
  const dry = ['snoep', 'brood', 'ontbijt'].includes(self), fine = q.map((t) => FINE[Object.keys(FINE).find((k) => S.stem(k) === S.stem(t))]).filter(Boolean);
  if (!branded && ws.some((w, i) => !used.has(i) && !brand.has(w) && OTHER.test(w) && !q.some((t) => t.endsWith(OTHER.exec(w)[1])) && !(i > first && ws.slice(first, i).some((x) => AFTER.has(x))) && !fine.some((re) => re.test(w)) && !(dry && TASTE.test(w)))) return false;
  if (inBrand && self && of && self !== of && !(APART[self] || []).includes(of)) return false; // het merk heet zo ("Vis Marine")
  if (self === 'groente') { const z = M.parseSize(o.size) || M.parseSize(name); if (z && z.unit === 'ml') return false; } // "Van de Boom Appel 1 l" is sap
  if (self === 'groente' && ws.some((w) => CRISPS.has(w))) return false;
  if (self === 'groente' && (ws.some((w, i) => !used.has(i) && FRESH_NOT.has(w) && !q.includes(w)) || (of && !['groente', 'diepvries', 'conserven'].includes(of) && of !== self))) return false;
  return true;
}
// Resultaten van Search.searchLocal in tweeën: het product zelf, en wat er alleen op lijkt. real krijgt één duidelijke soort:
// de indeling van winkels is rommelig (theedoeken bij diepvries). Alleen vers, diepvries en blik blijven apart.
function sort(results, query) {
  const real = [], rest = [], self = A.byName(query);
  for (const r of results || []) (isIt(query, r.name, r) ? real : rest).push(r);
  const count = {};
  for (const r of real) if (r.aisle) count[r.aisle] = (count[r.aisle] || 0) + 1;
  const main = self || Object.keys(count).sort((a, b) => count[b] - count[a])[0] || '';
  return { real: real.map((r) => (!main || (APART[main] || []).includes(r.aisle) ? r : { ...r, aisle: main })), rest };
}

// Andere schrijfwijzen om te proberen als er niets echts gevonden is: aan elkaar ("spek koek" → "spekkoek") of los ("eiersalade" → "ei salade").
function spellings(query) {
  const q = wordsOf(query).filter((w) => !LINK.has(w)), out = [];
  if (q.length === 2 || q.length === 3) for (let i = 0; i + 1 < q.length; i++) if (!ADJ.test(q[i]) && q[i].length > 1 && q[i + 1].length > 1) out.push([...q.slice(0, i), q[i] + q[i + 1], ...q.slice(i + 2)].join(' '));
  if (q.length === 1) { const p = parts(q[0]); if (p) out.push(p.join(' ')); }
  return out;
}

// Een aanbieding noemt vaak meer dingen: "Gebakken tapas spek, coburger of gerookte slagersham". Eén ervan is genoeg.
function inOffer(query, name, o = {}) {
  const clean = String(name || '').replace(/\b(alle|diverse|soorten|varianten|combineren mogelijk)\b/gi, ' ');
  return [clean, ...clean.split(/,| of | óf |\bm\.?u\.?v\b.*$/i)].some((x) => x && /[a-z]{2}/i.test(x) && !AFTER.has(wordsOf(x)[0]) && isIt(query, x, o));
}

const API = { isIt, sort, inOffer, spellings, parts };
if (typeof module !== 'undefined' && module.exports) module.exports = API; else globalThis.Real = API;
