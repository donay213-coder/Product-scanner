'use strict';
// Welke recepten zijn nu goedkoop, door de aanbiedingen van deze week? En wat kost een recept ongeveer?
// Alles gebeurt op de telefoon. Een aanbieding telt alleen als het écht dat ingrediënt is: "kipfilet" is geen gerookte
// kipfilet voor op brood, "paprika" geen chips, "champignons" geen soep.
(function (root) {
  const node = typeof module !== 'undefined' && module.exports, get = (f, n) => (node ? require('./' + f) : root[n]);
  const M = get('match', 'Match'), R = get('recipe', 'Recipe'), S = get('search', 'Search');
  const eu = (x) => Math.round(x * 100) / 100;

  // Hier vraagt de app de aanbiedingen van op: wat een avondmaaltijd duur of goedkoop maakt.
  const ASK = ['rundergehakt', 'half om half gehakt', 'kipfilet', 'runderriblappen', 'spekblokjes', 'rookworst', 'ham', 'shoarmavlees', 'zalmfilet', 'garnalen', 'mozzarella', 'geraspte kaas',
    'champignons', 'paprika', 'courgette', 'broccoli', 'prei', 'spinazie', 'aardappelen', 'sperziebonen'];
  const ALIAS = { rundergehakt: 'gehakt', 'half om half gehakt': 'gehakt', "rode paprika's": 'rode paprika', preien: 'prei', courgettes: 'courgette', aubergines: 'aubergine', kipfilets: 'kipfilet', zalmfilets: 'zalmfilet', biefstukken: 'biefstuk',
    winterpenen: 'winterpeen', uien: 'ui', ei: 'eieren', tomaat: 'tomaten', appels: 'appel' };
  const nameOf = (x) => ALIAS[x.name] || x.name; // gehakt is gehakt, en meer paprika's zijn ook paprika's

  const SKIP = new Set(['rode', 'rood', 'half', 'om', 'en']); // rode of gele paprika: even goed voor het recept

  // Wat scheelt deze aanbieding, als deel van de gewone prijs? 0 = dat weten we niet.
  function off(o) {
    if (o.price && o.normal > o.price) return 1 - o.price / o.normal;
    const t = String(o.deal || '').toLowerCase().replace(/\s*\+\s*/g, '+');
    let m = /(\d)\+(\d) gratis/.exec(t); if (m) return +m[2] / (+m[1] + +m[2]);
    if (/2e halve prijs/.test(t)) return 0.25;
    if (/2e gratis/.test(t)) return 0.5;
    m = /(\d+) voor € ?(\d+)[.,](\d\d)/.exec(t); if (m && o.normal) { const all = +(m[2] + '.' + m[3]); return all - o.normal < 0.05 ? 0 : Math.max(0, 1 - all / (+m[1] * o.normal)); } // "2 voor € 7,49", gewoon € 7,49: dan is dat ook voor twee
    m = /(\d+)\s*%/.exec(t); if (m) return Math.min(0.9, +m[1] / 100);
    return 0;
  }
  // Hoeveel je moet kopen: één, of meer als de actie dat vraagt ("2 voor € 5,00", "1+1 gratis").
  const count = (o) => { const t = String(o.deal || ''), m = /(\d)\s*\+\s*(\d) gratis/i.exec(t); if (m) return +m[1] + +m[2]; const n = /(\d+) voor/i.exec(t); return n ? +n[1] : /2e /.test(t) ? 2 : 1; };

  const CHOICE = /\bof\b|\/|,|\d\s*[-–]\s*\d|\balle\b|\bdiverse\b/i;
  // Woorden die er gewoon bij mogen staan; staat er iets anders bij, dan is het een ander product (spinazie pesto, appel witlof).
  const MAY = new Set(`actie scharrel mager magere extra vers verse gesneden fijngesneden grofgesneden gewassen witte wit kastanje roosjes panklaar panklare fijn grof ongekruid huid staart gekookt
    grote groot runder rund varkens varken naturel voordeel voordeelzak voordeelpak gelderse elleboog jong belegen cheddar emmentaler goudse gouda kruimig kruimige vastkokend
    vastkokende iets hollandse hollands nederlandse nederlands met van de het voor per stuk stuks pak zak schaal kilo pakje puntpaprika zoete punt tros los losse achterham zalm atlantische noorse maatje
    buffelmozzarella boerentrots op kwaliteit klasse plakken plakjes`.trim().split(/\s+/));
  const ONLY = { garnalen: /^(gepeld|gepelde|cocktail)$/, kaas: /^(pizza|speciaal)$/ }; // mag er alleen hier bij staan (gepelde tomaten zitten in blik)
  const SHOPS = /^(albert heijn|ah|jumbo|plus|hoogvliet|poiesz|dirk|aldi|lidl|vomar|spar|coop|dekamarkt|dekavers|deka|ekoplaza|nettorama|boni|1 de beste|daily chef|vleeschmeester) /;
  const JAR = /^(hak|bonduelle|jonker fris|rosewood|pets unlimited|sheba|whiskas|felix|croky|lay|chio|redefine|vivera|garden gourmet)\b|biologisch|^bio\b|bio\+/i; // uit een pot, voor de kat, chips, zonder vlees of (veel duurder) biologisch
  const UNIT = { g: ['g', 1], kg: ['g', 1000], ml: ['ml', 1], l: ['ml', 1000], dl: ['ml', 100], cl: ['ml', 10] };
  const ENDS = new Set(['gehakt', 'hamburgers', 'garnalen', 'champignons']); // runderhamburgers zijn hamburgers
  // Zelfde woord (ui, uien). Onthouden, want elk ingrediënt wordt met elke aanbieding vergeleken.
  const same = new Map();
  function hit(w, v) {
    if (v === w || (ENDS.has(w) && v.endsWith(w))) return true;
    if (v[0] !== w[0] || v[1] !== w[1]) return false;
    const k = w + ' ' + v;
    if (!same.has(k)) same.set(k, S.stem(v) === S.stem(w) || S.sameWord(v, w));
    return same.get(k);
  }
  // De woorden van de aanbieding, zonder merk en winkel. null: daar hebben we niets aan (meer soorten door elkaar, kattenvoer).
  const seen = new WeakMap();
  function wordsOf(o) {
    if (seen.has(o)) return seen.get(o);
    let out = null;
    if (o.product && !CHOICE.test(o.product) && !JAR.test(o.product) && !JAR.test(o.b || '') && !/alleen online/.test(o.note || '')) {
      let t = M.norm(M.stripSize(o.product)); const b = M.norm(o.b || '');
      for (let i = 0; i < 2; i++) { if (b && t.startsWith(b + ' ')) t = t.slice(b.length + 1); t = t.replace(SHOPS, ''); }
      out = t.split(' ').filter((w) => w && !/^\d/.test(w));
    }
    seen.set(o, out);
    return out;
  }
  const asked = new Map(), wants = (name) => asked.get(name) || asked.set(name, M.norm(R.askText(name)).split(' ').filter((w) => w && !SKIP.has(w))).get(name);
  const sized = new WeakMap(), sizeOf = (o) => { if (!sized.has(o)) sized.set(o, /^per (kilo|kg)$/i.test((o.size || '').trim()) ? { unit: 'g', amount: 1000 } : M.parseSize(o.size) || M.parseSize(o.product)); return sized.get(o); };
  const PIECE = { zalmfilet: 125, kipfilet: 150, biefstuk: 150, hamlappen: 150, hamburgers: 100, champignons: 20, kabeljauwfilet: 125 }; // gram per stuk
  const needOf = (x) => { const u = UNIT[x.unit], p = PIECE[nameOf(x)]; if (!x.unit && p && x.qty) return { unit: 'g', amount: x.qty * p }; return u && x.qty ? { unit: u[0], amount: x.qty * u[1] } : null; };
  // Is deze aanbieding dit ingrediënt, in een verpakking waar je voor het recept iets aan hebt? x: {name, qty, unit} uit Recipe.parseLine.
  function fits(o, x) {
    const have = wordsOf(o), want = wants(nameOf(x));
    if (!have || !have.length || !want.length) return false;
    if (!want.every((w) => have.some((v) => hit(w, v)))) return false;
    if (!have.every((v) => MAY.has(v) || SKIP.has(v) || want.some((w) => hit(w, v) || (ONLY[w] && ONLY[w].test(v))))) return false;
    const z = sizeOf(o), need = needOf(x);
    return !(z && need && z.unit === need.unit && (z.amount * count(o) < need.amount * 0.4 || z.amount > need.amount * 4));
  }
  // Hoeveel euro scheelt het ongeveer per pak? Staat de gewone prijs er niet bij, dan tellen we maar een klein beetje.
  function saves(o) {
    const d = off(o);
    if (d > 0 && o.normal) return eu(o.normal * d);
    if (d > 0 && o.price) return eu((o.price * d) / (1 - d));
    return o.price ? eu(Math.min(0.5, o.price * 0.08)) : 0; // "korting bij meer stuks": zonder prijs zegt dat niets
  }

  // Heb je zelf geen winkels gekozen, dan tellen de winkels die je overal vindt het zwaarst.
  const WEIGHT = { ah: 1, jumbo: 1, lidl: 1, aldi: 1, plus: 0.9, dirk: 0.8, hoogvliet: 0.7, dekamarkt: 0.7, vomar: 0.7, coop: 0.7, spar: 0.7, nettorama: 0.6, poiesz: 0.5 };
  // Waar het om draait in een recept: vlees of vis, en anders de groente. Alleen goedkope kaas maakt nog geen goedkoop recept.
  const set = (t) => new Set(t.split('|'));
  const FISH = set('zalmfilet|garnalen|kabeljauwfilet|mosselen|gerookte zalm|tonijn');
  const MEAT = set('gehakt|kipfilet|kippendijfilet|gerookte kipfilet|kippendrumsticks|runderriblappen|spekblokjes|rookworst|ham|shoarmavlees|spareribs|hamburgers|hamlappen|schouderkarbonade|varkensreepjes|biefreepjes|biefstuk|varkenshaas|soepballetjes|hotdogworsten|chorizo|rookvlees');
  const GREEN = set('mozzarella|feta|champignons|rode paprika|groene paprika|paprika|courgette|broccoli|bloemkool|prei|spinazie|sperziebonen|aubergine|witlof|pompoen|zuurkool|gesneden boerenkool|gesneden andijvie');
  const main = (name) => rank(nameOf({ name })) > 1;
  const rank = (name) => (MEAT.has(name) || FISH.has(name) ? 2 : GREEN.has(name) ? 1 : 0);

  const lines = new WeakMap(), linesOf = (r) => lines.get(r) || lines.set(r, r.i.map((l) => R.parseLine(l))).get(r);
  // Wat je van deze aanbieding nodig hebt, in euro's. null: niet te zeggen (4 biefstukken uit een pak van 250 gram).
  function costs(o, x) {
    const n = count(o), d = off(o), one = o.price || (o.normal ? o.normal * (1 - d) : 0), z = sizeOf(o), need = needOf(x);
    if (!one) return null;
    if (z && need && z.unit === need.unit) return eu((one * need.amount) / z.amount);
    return n > 2 || (x.qty || 1) > 3 ? null : eu(one * (x.qty || 1));
  }
  const MOST = 6; // voor 4 personen: anders is het ook met korting geen goedkoop recept

  // Voor elk ingrediënt van een recept de aanbiedingen, beste eerst: [{i, x, offers}]
  function deals(r, offers) {
    const out = [];
    linesOf(r).forEach((x, i) => {
      if (!x || x.pantry) return;
      const l = offers.filter((o) => fits(o, x) && saves(o) > 0).sort((a, b) => saves(b) - saves(a));
      if (l.length) out.push({ i, x, name: nameOf(x), offers: l });
    });
    return out;
  }
  // De beste winkel voor dit recept nu: {shop, key, save, items: [{i, name, offer, save}], main} of null als er niets bijzonders is.
  function best(r, offers, own) {
    const by = new Map();
    for (const d of deals(r, offers)) for (const k of new Set(d.offers.map((o) => o.key))) {
      const o = d.offers.find((y) => y.key === k), a = by.get(k) || by.set(k, { key: k, shop: o.shop, items: [] }).get(k);
      a.items.push({ i: d.i, name: d.name, offer: o, save: saves(o), cost: costs(o, d.x) });
    }
    const need = Math.max(0, ...linesOf(r).map((x) => (x && !x.pantry && rank(nameOf(x)) > 1 && !/^(ham|spekblokjes)$/.test(nameOf(x)) ? 2 : 0))); // zalm met broccoli is niet goedkoop door de broccoli
    const l = [...by.values()].map((a) => {
      a.items.sort((x, y) => rank(y.name) - rank(x.name) || y.save - x.save);
      a.save = eu(a.items.reduce((s, x) => s + Math.min(4, x.save), 0)); a.main = a.items[0].name; a.score = a.save * (own ? 1 : WEIGHT[a.key] || 0.4);
      return a;
    }).filter((a) => rank(a.main) > 0 && rank(a.main) >= need && a.items[0].save >= 0.3 && a.items[0].cost != null && a.items[0].cost <= MOST).sort((a, b) => b.score - a.score);
    return l[0] || null;
  }

  // Geen avondeten: wel een recept, maar niet voor "vandaag goedkoop" of het weekmenu.
  const SIDE = /^(tzatziki|hummus|guacamole|coleslaw|eiersalade|tonijnsalade|huzarensalade|caprese salade|tosti|uitsmijter|bitterballen|smoothie|overnight oats|rijstepap|pannenkoeken$|poffertjes|wentelteefjes|amerikaanse|tiramisu|appel(taart|crumble|flappen)|panna cotta|chocolademousse|ovenfriet|rode kool|garnalen in)/i;
  const PAN = /^pannenkoeken$/i;
  const dinner = (r) => PAN.test(r.n) || (!r.s && !SIDE.test(r.n));
  const day = (d) => Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5);

  // De recepten van vandaag, met verschillende hoofdingrediënten (gehakt, zalm, prei). We verdelen de recepten over een week en
  // nemen steeds de soort waar nog het meest van over is: zo zie je morgen iets anders. n: dagnummer, zie day().
  const WEEK = 7;
  function today(book, offers, { n = 0, max = 3, own = false, ok = () => true } = {}) {
    const groups = new Map();
    for (const r of book || []) {
      if (!dinner(r) || !ok(r)) continue;
      const b = best(r, offers, own);
      if (b) (groups.get(b.main) || groups.set(b.main, []).get(b.main)).push({ r, ...b });
    }
    let g = [...groups.values()].map((l) => l.sort((a, b) => b.score - a.score || (a.r.n < b.r.n ? -1 : 1))).sort((a, b) => b[0].score - a[0].score);
    g = g.filter((l) => l[0].score >= g[0][0].score * 0.25).map((l) => l.filter((x) => x.score >= l[0].score * 0.6).slice(0, 6));
    if (!g.length) return [];
    const m = Math.min(max, g.length), left = g.map((l) => [...l]), days = [];
    while (days.length < WEEK) {
      const pick = left.map((l, i) => i).sort((a, b) => left[b].length - left[a].length || g[b][0].score - g[a][0].score).slice(0, m);
      days.push(pick.map((i) => { if (!left[i].length) left[i] = [...g[i].slice(1), g[i][0]]; return left[i].shift(); }));
    }
    return days[n % WEEK].sort((a, b) => b.score - a.score);
  }

  // "500 g" of "1 kg" bij de prijs: € 8,99 voor 750 gram is iets anders dan voor 400. Leeg als het er niet duidelijk bij staat.
  function sizeText(o) {
    const z = sizeOf(o);
    if (!z || !/^(g|ml)$/.test(z.unit) || !(z.amount > 0)) return '';
    return z.amount >= 1000 ? String(eu(z.amount / 1000)).replace('.', ',') + (z.unit === 'g' ? ' kg' : ' l') : Math.round(z.amount) + ' ' + z.unit;
  }

  // Past een recept bij de voorkeuren? Recepten kijken we niet na op allergieën; veganistisch weten we niet, dus dan liever niets.
  const okFor = (p) => (r) => {
    const x = linesOf(r).filter(Boolean);
    if (p && p.vegan) return false;
    if (p && p.vegetarian) return !!r.v;
    return !(p && p.halal) || ((r.v || x.some((y) => FISH.has(nameOf(y)))) && !x.some((y) => MEAT.has(nameOf(y)) || /\b(wijn|bier|amaretto|spek)\b/.test(y.name)));
  };

  const API = { ASK, off, count, saves, costs, fits, nameOf, deals, best, dinner, today, day, okFor, sizeText, sizeOf, main };
  if (node) module.exports = API; else root.Dinner = API;
})(typeof globalThis !== 'undefined' ? globalThis : this);
