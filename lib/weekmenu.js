'use strict';
// Weekmenu: van een paar recepten één boodschappenlijst. Wat je vaker nodig hebt, telt bij elkaar op ("400 g gehakt" twee keer is
// 800 g, "1 ui" en "4 uien" zijn 5 uien), en we schatten wat het kost. Alles gebeurt op de telefoon.
(function (root) {
  const node = typeof module !== 'undefined' && module.exports, get = (f, n) => (node ? require('./' + f) : root[n]);
  const M = get('match', 'Match'), R = get('recipe', 'Recipe'), D = get('dinner', 'Dinner');
  const eu = (x) => Math.round(x * 100) / 100;

  const BASE = { g: ['g', 1], kg: ['g', 1000], ml: ['ml', 1], l: ['ml', 1000], dl: ['ml', 100], cl: ['ml', 10], el: ['tl', 3], tl: ['tl', 1] };
  // Gewicht van één stuk (gram), en van een theelepel: om "1 kg tomaten" en "4 tomaten" op te tellen, en voor de prijs.
  const PIECE = { ui: 100, 'rode ui': 100, tomaat: 100, winterpeen: 150, augurk: 40, prei: 200, 'rode paprika': 170, 'groene paprika': 170, courgette: 300, aubergine: 300, komkommer: 400, appel: 150, citroen: 120, limoen: 80, banaan: 150,
    zalmfilet: 125, kipfilet: 150, biefstuk: 150, hamburger: 100, kippendrumstick: 100, 'zoete aardappel': 250, bloemkool: 700, broccoli: 450, 'rode kool': 900, pompoen: 1000, knolselderij: 800, avocado: 180, mango: 350, 'rode peper': 20, sjalot: 30, goudreinet: 200,
    'rijpe banaan': 150, rookworst: 275, witlof: 130, hotdogworst: 50, amandel: 1 };
  const ROUGH = { plak: 20, tl: 4, snee: 35 }; // gram
  const HERBS = /^(peterselie|basilicum|bieslook|dille|koriander)$/;

  // Alles van de gekozen recepten bij elkaar. list: [{r, f}] met f = hoeveel keer het recept (2 personen: 0,5).
  // Geeft [{key, name, text, need: {unit, amount}|null, pantry, from}] in de volgorde van de recepten.
  function merge(list) {
    const by = new Map();
    for (const { r, f = 1 } of list || []) for (const line of r.i) {
      const x = R.parseLine(line);
      if (!x) continue;
      const key = R.single(x.name), it = by.get(key) || by.set(key, { key, names: new Set(), pantry: true, sum: {}, rest: {}, from: [] }).get(key);
      it.names.add(x.name); it.pantry = it.pantry && x.pantry;
      if (!it.from.includes(r.n)) it.from.push(r.n);
      if (!(x.qty > 0)) continue;
      const [unit, k] = BASE[x.unit] || [x.unit || 'st', 1];
      it.sum[unit] = (it.sum[unit] || 0) + x.qty * k * f;
      it.rest[unit] = it.rest[unit] || String(line).replace(/^\d+(?:,\d+)?\s+/, '');
    }
    return [...by.values()].map((it) => {
      const s = it.sum, move = (a, b, n) => { if (s[a] && s[b] && n) { s[b] += s[a] * n; delete s[a]; } };
      if (HERBS.test(it.key) && s.bos) delete s.tl; // een bosje is ruim genoeg
      for (const a of ['plak', 'tl', 'snee']) move(a, 'g', ROUGH[a]);
      move('tl', 'ml', 5); move('st', 'g', PIECE[it.key]);
      const units = Object.keys(s), name = [...it.names].find((n) => n !== it.key) || [...it.names][0];
      const how = units.map((u) => amount(u, s[u], it.rest[u])), u = units[0], lots = u === 'g' || s.st >= 1.75;
      const nm = u === 'st' || u === 'g' ? (lots ? R.many(name) === R.many(it.key) && it.names.size ? (it.names.has(R.many(it.key)) || u === 'st' ? R.many(it.key) : name) : name : it.key) : name;
      return { key: it.key, name: nm, how: how.join(' + '), text: how.length ? how.join(' + ') + ' ' + nm : nm, need: units.length ? { unit: u, amount: eu(s[u]) } : null, pantry: it.pantry, from: it.from };
    });
  }
  // "800 g", "1,5 kg", "5", "2 tenen", "3 el"
  function amount(unit, q, rest) {
    if (unit === 'g' || unit === 'ml') return R.scale('1 ' + unit + ' x', q).replace(/ x$/, '');
    if (unit === 'tl') return q >= 3 ? R.scale('1 el x', q / 3).replace(/ x$/, '') : R.scale('1 tl x', q).replace(/ x$/, '');
    if (unit === 'st') return String(Math.max(1, Math.ceil(q - 0.25)));
    const word = String(rest || unit).split(' ')[0];
    return R.scale('1 ' + R.single(word) + ' x', Math.max(1, Math.ceil(q - 0.25))).replace(/ x$/, '');
  }

  const WHOLE = /^(blik|zak|pak|pot|fles|bos|krop|stronk|stuk|st)$/; // daar koop je er zoveel van; van een theelepel koop je één potje
  // Gewone verpakking (gram of ml). Veel winkels geven de maat niet door; dan rekenen we met wat er meestal in zit.
  const PACK = [[/gehakt|gehaktballen/, 400], [/^(kipfilet|kippendijfilet|spekblokjes|varkensreepjes|biefreepjes|hamlap|shoarmavlees)$/, 300], [/riblap|spareribs/, 500], [/zalmfilet|kabeljauw/, 250], [/garnalen|gerookte zalm/, 150],
    [/bonen|kikkererwten|linzen|kapucijners|tomatenblokjes|doperwten|mais/, 400], [/gezeefde tomaten|passata/, 500], [/^(spaghetti|penne|macaroni|fusilli|tagliatelle|lasagnebladen|mie|rijstnoedels)$/, 500], [/rijst$/, 500], [/aardappel/, 1000], [/krieltjes/, 600],
    [/^(ui|winterpeen|bloem|suiker|tarwebloem)$/, 1000], [/^tomaat$/, 500], [/^(appel|goudreinet|(rijpe )?banaan)$/, 1000], [/cherrytomaat/, 250], [/geraspte kaas/, 150], [/parmezaan/, 75], [/mozzarella/, 125], [/feta/, 150], [/champignons/, 250], [/spinazie|boerenkool|andijvie|sperziebonen/, 300], [/rucola/, 75],
    [/^(boter|roomboter)$/, 250], [/melk$/, 1000], [/kookroom|slagroom|zure room|creme fraiche/, 200], [/kokosmelk/, 400], [/yoghurt|kwark/, 500]];
  // Zoveel stuks zitten er gewoonlijk in een pak: voor 12 eieren koop je geen 12 dozen.
  const IN = { ei: 10, laurierblaadje: 20, kruidnagel: 30, bouillonblokje: 8, 'lente-uitje': 6, rotivel: 4, naanbrood: 2, tacoschelp: 12, 'tortilla wrap': 8, hamburger: 4, hamburgerbroodje: 4, hotdogbroodje: 6, hotdogworst: 8, pitabroodje: 6, pasteibakje: 6, amandel: 50,
    augurk: 15, biefstuk: 2, kippendrumstick: 8, sjalot: 8, 'rode peper': 2, limoen: 1, witlof: 4 };
  const packOf = (key, unit) => { const h = PACK.find(([re]) => re.test(key)); return h && (unit === 'g' || unit === 'ml') ? { unit, amount: h[1] } : null; };
  const middle = (l) => { const s = [...l].sort((a, b) => a - b); return s.length ? s[Math.floor((s.length - 1) / 2)] : 0; };

  // Hoeveel pakken met deze maat heb je nodig? Een klein beetje te weinig (350 g voor 375 g) mag.
  function packs(it, z) {
    const n = it.need;
    if (!n || n.unit === 'tl' || /bouillon$/.test(it.key)) return 1; // bouillon maak je van blokjes
    let a = n.amount, u = n.unit;
    if (u === 'st' && z && z.unit === 'g' && PIECE[it.key]) { a *= PIECE[it.key]; u = 'g'; }
    if (z && /^(g|ml)$/.test(z.unit) && /^(g|ml)$/.test(u)) u = z.unit; // 200 ml kookroom staat in de winkel soms in gram
    if (z && z.unit === u && z.amount > 0) return Math.max(1, Math.ceil((a * 0.9) / z.amount));
    if (u === 'st' && IN[it.key]) return Math.max(1, Math.ceil(a / IN[it.key] - 0.1));
    return WHOLE.test(u) && !(z && z.unit === 'g' && u === 'st') ? Math.max(1, Math.ceil(a - 0.25)) : 1;
  }
  // Wat kost dit ongeveer? opts: van Recipe.options; offers: aanbiedingen; shops: namen van winkels die meetellen (leeg: alle).
  // Per winkel het goedkoopste, en daarvan het midden: niemand gaat langs acht winkels. Een aanbieding telt als die lager is.
  // {price, shop, name, packs, deal} of null als we geen prijs weten.
  function cost(it, opts, offers, shops) {
    const only = shops && shops.length ? new Set(shops.map((x) => String(x).toLowerCase())) : null, mag = (s) => !only || only.has(String(s).toLowerCase());
    const x = { name: it.name, qty: it.need && it.need.amount, unit: it.need && it.need.unit !== 'st' ? it.need.unit : '' }, sizeOf = (o) => M.parseSize(o.size) || M.parseSize(o.name);
    let l = opts || [];
    if (D.main(it.name)) { const real = l.filter((o) => D.fits({ product: o.name, b: '', size: o.size, deal: '' }, { ...x, unit: sizeOf(o) ? x.unit : '' })); if (real.length) l = real; } // kipfilet voor op brood is geen kipfilet
    const u = it.need ? (it.need.unit === 'st' && PIECE[it.key] ? 'g' : it.need.unit) : '', known = l.map(sizeOf).filter((z) => z && z.unit === u).map((z) => z.amount);
    const usual = packOf(it.key, u) || (known.length ? { unit: u, amount: middle(known) } : null), by = new Map();
    for (const o of l) {
      const z = sizeOf(o) || (it.need && it.need.unit === 'st' ? packOf(it.key, 'g') : usual), n = packs(it, z);
      for (const y of o.offers || []) if (mag(y.shop) && y.price > 0) { const p = eu(y.price * n), h = by.get(y.shop); if (!h || p < h.price) by.set(y.shop, { price: p, shop: y.shop, name: o.name, packs: n, deal: false }); }
    }
    const shop = [...by.values()].sort((a, b) => a.price - b.price), mid = shop[D.main(it.name) ? Math.floor(shop.length / 2) : Math.floor((shop.length - 1) / 2)] || null; // vlees en vis: liever iets te hoog dan te laag
    let best = null;
    for (const o of offers || []) {
      if (!mag(o.shop) || !D.fits(o, x)) continue;
      const one = o.price || (D.off(o) > 0 && o.normal ? o.normal * (1 - D.off(o)) : 0), n = Math.max(D.count(o), packs(it, D.sizeOf(o) || usual));
      if (one > 0 && (!best || one * n < best.price)) best = { price: eu(one * n), shop: o.shop, name: o.product, packs: n, deal: true };
    }
    return best && (!mid || best.price < mid.price) ? best : mid;
  }

  // Hoeveel van dit product koop je voor "1,4 kg" rundergehakt?
  const packsFor = (amt, name, o) => { const it = merge([{ r: { n: '', i: [amt + ' ' + name] } }])[0]; return it ? Math.min(20, packs(it, M.parseSize(o.size) || M.parseSize(o.name) || packOf(it.key, it.need && it.need.unit))) : 1; };

  // Soort gerecht, om af te wisselen: niet drie keer pasta, niet elke avond gehakt.
  const KIND = [[/spaghetti|penne|macaroni|fusilli|tagliatelle|lasagne|gnocchi|tortellini/, 'pasta'], [/ (mie|rijstnoedels)$/, 'mie'], [/rijst$/, 'rijst'], [/wrap|tacoschelp|tortilla|broodje|stokbrood|pitabrood|naanbrood|rotivel/, 'brood'], [/aardappel|friet/, 'aardappel']];
  const MEAT = [[/gehakt|hamburger/, 'gehakt'], [/kip/, 'kip'], [/zalm|kabeljauw|tonijn|garnalen|mosselen/, 'vis'], [/ham$|spek|worst|varken|schouderkarbonade|hamlap|sparerib/, 'varken'], [/rund|bief|riblap/, 'rund']];
  const has = (r, l) => (l.find(([re]) => r.i.some((x) => re.test(x))) || [0, ''])[1];
  // Kies n gerechten erbij, met afwisseling. first: gerechten die vandaag goedkoop zijn, die gaan voor.
  function choose(book, have, n, { first = [], ok = () => true, rnd = Math.random } = {}) {
    const out = [], all = book.filter((r) => D.dinner(r) && ok(r) && !have.includes(r)).map((r) => ({ r, k: has(r, KIND), m: has(r, MEAT), soup: /soep/i.test(r.n), x: rnd() }));
    const on = have.map((r) => ({ r, k: has(r, KIND), m: has(r, MEAT), soup: /soep/i.test(r.n) }));
    const score = (c) => c.x - (first.includes(c.r) ? 1.5 : 0) + on.reduce((a, o) => a + (c.k && o.k === c.k ? 1 : 0) + (o.m === c.m ? 1 : 0) + (c.soup && o.soup ? 2 : 0), 0);
    while (out.length < n && all.length) {
      const c = all.reduce((a, b) => (score(b) < score(a) ? b : a));
      all.splice(all.indexOf(c), 1); on.push(c); out.push(c.r);
    }
    return out;
  }

  const API = { merge, cost, packs, packsFor, choose, PIECE };
  if (node) module.exports = API; else root.Weekmenu = API;
})(typeof globalThis !== 'undefined' ? globalThis : this);
