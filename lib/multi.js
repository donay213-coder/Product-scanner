'use strict';
// Meerdere producten in één keer: "melk, 2 broden, eieren en kaas" wordt vier producten. Getypt of ingesproken
// (met de microfoon op het toetsenbord); bij inspreken ontbreken de komma's vaak. Alles gebeurt op de telefoon.

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const AND = '(?:en|and|und|&|n)';
// Namen waar "en" bij hoort.
const PARTS = [['mac', 'cheese'], ['macaroni', 'cheese'], ['fish', 'chips'], ['ben', 'jerry'], ['head', 'shoulders'], ['m', 'm'], ['johnson', 'johnson'], ['black', 'decker'], ['marks', 'spencer'], ['cookies', 'cream'], ['sour cream', 'onion'],
  ['salt', 'vinegar'], ['zoet', 'zuur'], ['zoet', 'zout'], ['bad', 'douche'], ['douche', 'bad'], ['pit', 'pit'], ['kant', 'klaar']];
const FIXED = new RegExp('\\b(?:' + PARTS.map(([a, b]) => a + ' ' + AND + ' ' + b).join('|') + ')', 'gi');
const HOLD = '\u0002', free = (x) => x.replace(/\u0002/g, ' '); // zo'n naam blijft bij het knippen één woord
// Woorden die met het woord ervoor één product vormen: appel sap, paprika chips, tomaten soep.
const HEADS = /^(?:sap|soep|saus|ketchup|puree|blokjes|chips|yoghurt|vla|kwark|ijs|jam|stroop|moes|siroop|limonade|thee|olie|azijn|taart|koek|koekjes|salade|filet|worst|croissants?|broodjes?|pizza|smoothie|pasta|spread|drop|repen|reep|melk)$/;
const NUM = { een: 1, 'één': 1, twee: 2, drie: 3, vier: 4, vijf: 5, zes: 6, zeven: 7, acht: 8, negen: 9, tien: 10 };
const UNIT = '(?:g|gr|gram|kg|kilo|ml|cl|dl|l|lt|ltr|liter|ons|pond|procent|%)';
const BOX = /^(?:pak|pakken|pakjes?|fles|flessen|flesjes?|blik|blikken|blikjes?|zak|zakken|zakjes?|pot|potten|potjes?|doos|dozen|doosjes?|stuks?|netten|netjes?|bakjes?|bakken|tros|trossen|krop|kroppen)\s+(?:met |van )?/i;
const ONLYSIZE = new RegExp(`^(?:\\d+\\s*(?:x|×)\\s*)?\\d+(?:[.,]\\d+)?\\s*(?:${UNIT}|stuks?|st|rollen|pack)\\.?$`, 'i');
const LEAD = /^(?:(?:en|ook|nog|verder|dan|daarna|plus|graag|wat|oh?|ja|eh+|uh+|um+|and|und)\s+)+/i;

// "2 pakken melk": 2 × melk. "500 gram gehakt", "6 eieren" en "7 up" blijven zoals ze zijn.
function amount(part) {
  let s = part.replace(/^[-*–—\s]+/, '').replace(LEAD, '').replace(/^(?:de|het)\s+/i, '').replace(/[.!?\s]+$/, '').trim(), qty = 1;
  const m = /^(\d{1,2}|[a-zé]+)\s*(x|×|keer|maal)?\s+(.+)$/i.exec(s);
  if (m) {
    const n = /^\d/.test(m[1]) ? Number(m[1]) : NUM[m[1].toLowerCase()];
    if (n >= 1 && n <= 24 && !new RegExp(`^${UNIT}\\b`, 'i').test(m[3]) && !/^(?:up\b|in 1|in één|voor\b|de beste)/i.test(m[3])
      && !(!m[2] && /^(?:ei|eieren|scharreleieren|kazen|granen|seizoenen)\b/i.test(m[3]) && n > 1)) { qty = n; s = m[3]; }
  }
  if (qty > 1 || (m && qty === 1 && s === m[3])) s = s.replace(BOX, '') || s; // "een pak melk": melk
  s = s.replace(/\s+/g, ' ').trim();
  return /[a-zà-ÿ]{2}/i.test(s) ? { name: cap(s).slice(0, 120), qty } : null;
}

const TRAIL = /^(?:zero|light|naturel|xl|max|plakken|geraspt)$/; // hoort bij het woord ervoor: cola zero
// Zonder komma's ertussen (ingesproken) knippen we alleen als elk woord gewoon is: een boodschap uit deze lijst, of een woord
// dat zegt welke (halfvolle, bruin). Staat er een merk of iets onbekends tussen, dan is het vast de naam van één product.
const BASIC = new Set(`melk karnemelk brood stokbrood bolletjes broodjes croissants beschuit crackers ei eieren kaas geitenkaas smeerkaas ham salami boter roomboter margarine
  yoghurt kwark vla slagroom kookroom room pindakaas hagelslag jam honing stroop muesli cornflakes havermout pasta spaghetti macaroni rijst couscous noedels wraps
  aardappels aardappelen krieltjes ui uien knoflook tomaat tomaten komkommer komkommers paprika paprikas sla ijsbergsla wortel wortels wortelen winterpeen broccoli bloemkool spinazie prei courgette
  aubergine champignons boontjes sperziebonen witlof andijvie boerenkool spruitjes avocado avocados gember appel appels peer peren banaan bananen sinaasappel sinaasappels mandarijnen citroen
  citroenen limoen druiven aardbeien blauwe bessen frambozen kiwi kiwis mango ananas meloen kip kipfilet gehakt rundergehakt spek spekjes worst rookworst hamburgers schnitzels biefstuk zalm tonijn vis
  vissticks garnalen soep bouillon tomatenpuree passata ketchup mayonaise mosterd azijn olie olijfolie zout peper suiker bloem gist bonen linzen kikkererwten mais appelmoes sojasaus ketjap
  sambal koffie thee water cola sinas limonade sap appelsap ranja bier wijn chips nootjes noten koekjes koek chocolade drop snoep ijs ijsjes pizza patat friet frikandellen kroketten bitterballen
  wcpapier toiletpapier keukenpapier keukenrol tandpasta shampoo douchegel zeep deodorant deo maandverband tampons luiers billendoekjes afwasmiddel vaatwastabletten wasmiddel wasverzachter
  bleek vuilniszakken aluminiumfolie batterijen kattenvoer kattenbrokken hondenvoer hondenbrokken kattenbakvulling servetten lucifers`.split(/\s+/));
const SOORT = /^(?:halfvolle?|volle|magere?|verse|vers|bruine?|witte?|wit|volkoren|meergranen|rode|rood|gele|groene|zwarte|zoete|grote|kleine|jonge?|belegen|oude?|extra|biologische?|ongezouten|gezouten|geraspte|plakjes|lang|houdbare|scharrel|vrije|uitloop|griekse|turkse|kruimige|vastkokende|cherry|trostomaten|wc|papier|zero|light|naturel|olijf|pompoen|saus|puree|moes|taart|filet|croissant|pak|pakken|zak|zakken|blik|blikken|fles|flessen|potje?|potten|doos|dozen|krat|kratten|kilo|liter|gram|stuks)$/;
const PAIRS = { sap: 'appel sinaasappel tomaten mango ananas citroen', soep: 'tomaten ui kip champignons pompoen', saus: 'tomaten pasta knoflook kaas champignons', chips: 'paprika kaas ui', croissants: 'ham kaas roomboter',
  croissant: 'ham kaas roomboter', broodjes: 'kaas ham', vla: 'chocolade', melk: 'chocolade', ijs: 'chocolade', puree: 'tomaten', ketchup: 'tomaten', thee: 'gember citroen', moes: 'appel', stroop: 'appel', taart: 'appel', olie: 'olijf', filet: 'kip' };
const low = (w) => w.toLowerCase().replace(/['’]/g, '');
const basic = (w) => BASIC.has(low(w)) || w.includes(HOLD);
const COUNT = (w) => /^\d{1,2}$/.test(w) || NUM[low(w)] > 0;
function segments(s) {
  const ws = s.split(' '), out = []; let cur = [];
  if (!ws.every((w) => basic(w) || COUNT(w) || SOORT.test(low(w)))) return [s];
  const noun = () => cur.some(basic) || /\bwc papier$/i.test(cur.join(' '));
  ws.forEach((w, i) => {
    cur.push(w);
    const next = low(ws[i + 1] || '');
    if (!next || !noun() || TRAIL.test(next) || next === 'papier') return;
    if ((PAIRS[next] || '').split(' ').includes(low(w))) return; // appel sap, tomaten soep, paprika chips: één product
    out.push(cur.join(' ')); cur = [];
  });
  if (cur.length) { if (noun() || !out.length) out.push(cur.join(' ')); else out[out.length - 1] += ' ' + cur.join(' '); }
  return out;
}

// "ham en kaas croissant", "zout en peper chips", "rode en gele paprika", "paté met rund en kip": toch één product.
function one(bits) {
  const a = bits[0].split(' '), z = bits[bits.length - 1].split(' ');
  if (/-$/.test(bits[0]) || a.some((w) => /^(?:met|in|van|voor|zonder|op|a|à)$/i.test(w))) return true;
  if (bits.length !== 2 || z.length < 2) return false;
  return a.length === 1 && (HEADS.test(low(z[z.length - 1])) && basic(z[0]) || (/e$/i.test(a[0]) && !basic(a[0]) && /e$/i.test(z[0]) && !basic(z[0])));
}

// Geeft null (gewoon één product) of { items: [{name, qty}], sure }. sure: Enter zet ze los op het lijstje; anders is het alleen een voorstel.
function split(text) {
  let s = String(text || '').replace(/[•·;\n\r]+/g, ',').replace(/\s+(?:komma|comma)(?=\s|$)/gi, ',')
    .replace(/([a-zà-ÿ]{3})\.\s+(?=[A-ZÀ-Ý])/g, '$1,').replace(/\s+/g, ' ').trim();
  if (!s) return null;
  s = s.replace(FIXED, (m) => m.replace(/ /g, HOLD));
  // Komma's tellen, behalve tussen twee cijfers (1,5 l) of in een prijs.
  const raw = s.replace(/,/g, (c, i) => (/\d/.test(s[i - 1] || '') && /\d/.test(s[i + 1] || '') ? c : '\u0001')).split('\u0001').map((x) => x.trim()).filter(Boolean);
  const parts = [];
  for (const p of raw) if (parts.length && ONLYSIZE.test(p)) parts[parts.length - 1] += ' ' + p; else parts.push(p); // "Cola, 1,5 l"
  const comma = parts.length > 1, out = []; let and = false;
  for (const p of parts) {
    const bits = p.replace(LEAD, '').split(/\s+(?:en|and|und)\s+/i).map((x) => x.trim()).filter(Boolean);
    if (bits.length < 2) { out.push(p); continue; }
    if (!comma && one(bits)) return null;
    and = true; out.push(...bits);
  }
  let sure = comma || and, list = out;
  if (!comma) {
    const seg = out.flatMap((p) => segments(p.replace(LEAD, '')));
    if (and) { list = seg; sure = seg.every((p) => p.split(' ').length < 5); }
    else if (seg.length > 2 || (seg.length > 1 && seg.every((x) => COUNT(x.split(' ')[0])))) {
      list = seg; sure = seg.length !== 3 || !HEADS.test(low(s.split(' ').pop())); // "ui kaas chips": vraag het
    }
  }
  const items = [];
  for (const p of list) {
    const x = amount(free(p)); if (!x) continue;
    const same = items.find((y) => y.name.toLowerCase() === x.name.toLowerCase());
    if (same) same.qty += x.qty; else items.push(x);
  }
  return items.length > 1 ? { items: items.slice(0, 40), sure } : null;
}

const API = { split, amount };
if (typeof module !== 'undefined' && module.exports) module.exports = API; else globalThis.Multi = API;
