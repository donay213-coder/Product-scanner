// Scan je bon in een samen-lijstje: afvinken wat zeker is, vragen bij twijfel, alles terugzetten. Tekstherkenning is nagemaakt;
// de server is de echte servercode met nagemaakte opslag. Van de bon gaat alleen het vinkje (en een ontbrekende prijs) naar de groep.
const setup = require('./harness'), Samen = require('../../lib/samen.js');
const path = require('path'), { pathToFileURL } = require('url');
const BOL = 'https://bol.test/', ID = 'B'.repeat(22);
const BON = 'JUMBO\nJUMBO KIPFILET 4,99\nELSTAR APPELS 1,89\nBANANEN 1,49\nPINDAKAAS NATUREL 2,79\nKNAKWORST 1,29\nTOTAAL 12,45\nPINNEN 12,45\n26-12-2026';
(async () => {
  const W = await import(pathToFileURL(path.join(__dirname, '../../worker/bol-worker.mjs')).href);
  const maak = async (tekst, items, o = {}) => {
    const now = Date.now(), doc = Samen.create('Huis', items, now - 1000); if (o.klaar) for (const x of doc.items) if (o.klaar.includes(x.name)) Samen.tick(doc, x.id, true, { k: 'telB', name: 'Noor' }, now - 500);
    const m = new Map([['l:' + ID, JSON.stringify({ v: 1, t: now, shop: 'Huis', ...doc })]]), env = { OPSLAG: { get: async (k) => (m.has(k) ? JSON.parse(m.get(k)) : null), put: async (k, v) => { m.set(k, v); }, delete: async (k) => { m.delete(k); } } }, log = [];
    const Tesseract = { createWorker: async (l, n, opt) => ({ recognize: async () => { opt.logger({ status: 'recognizing text', progress: 0.5 }); await new Promise((r) => setTimeout(r, 20)); if (tekst === null) throw new Error('kapot'); return { data: { text: tekst } }; }, terminate: async () => {} }) };
    const ls = { introDone: 'true', samenMe: JSON.stringify({ k: 'telA', name: 'Sam' }), listTab: '"samen"', groups: JSON.stringify([{ id: ID, v: 1, doc, at: now, err: '' }]), lists: JSON.stringify({ Lidl: [{ id: 'eigen', name: 'Bananen', qty: 1, done: false, price: 1 }] }) };
    const routes = async (u, r, q = {}) => { if (!u.startsWith(BOL)) return null; log.push(u.slice(BOL.length) + ' ' + ((q && q.body) || '')); return W.default.fetch(new Request(u, { ...q, headers: { ...((q && q.headers) || {}), origin: 'https://donay213-coder.github.io' } }), env, { waitUntil() {} }); };
    const t = setup({ routes, ls, extra: { BOL_BASE: BOL, Tesseract } }); await t.wait(60); t.click('tabList'); await t.wait(40);
    t.L = ls; t.log = log; t.items = () => JSON.parse(ls.groups)[0].doc.items; t.item = (n) => t.items().find((x) => x.name === n); t.on = () => t.items().filter((x) => x.done).map((x) => x.name).sort().join(',');
    t.sheet = () => t.strip(t.mk('sShBody').innerHTML); t.sh = async (s, d = {}, ms = 30) => { t.click('sSheet', { s, ...d }); await t.wait(ms); };
    t.foto = async (ms = 120) => { t.click('samenView', { s: 'scan' }); const p = t.fire('sSheet', 'change', { target: { dataset: { s: 'foto' }, files: [{ name: 'bon.jpg' }] } }); t.bezig = t.sheet(); await p; await t.wait(ms); };
    return t;
  };
  const LIJST = [{ name: 'Kipfilet 500 g', pm: { Jumbo: 5.29, Lidl: 5.39 } }, { name: 'Elstar appels 1 kg', pm: { Jumbo: 1.99 } }, { name: 'Bananen' }, { name: 'Calvé pindakaas 650 g', pm: { Dirk: 3.99 } }, { name: 'Halfvolle melk 1 l', pm: { Lidl: 1.05 } }];

  const A = await maak(BON, LIJST);
  A.ok(A.mk('sScan').hidden === false, 'knop Scan je bon staat onder het lijstje');
  await A.foto();
  A.ok(/Bon lezen/.test(A.bezig), 'tijdens het lezen: Bon lezen');
  A.ok(A.on() === 'Bananen,Elstar appels 1 kg,Kipfilet 500 g', 'zeker: vanzelf afgevinkt: ' + A.on());
  A.ok(/3 producten afgevinkt/.test(A.sheet()) && /Bon van Jumbo, 26 december/.test(A.sheet()) && /klopt met de bon/.test(A.sheet()), 'overzicht: ' + A.sheet().slice(0, 120));
  A.ok(/PINDAKAAS NATUREL, € 2,79 Is dat Calvé pindakaas 650 g/i.test(A.sheet()) && !A.item('Calvé pindakaas 650 g').done, 'twijfel: eerst vragen');
  A.ok(/Niet op het lijstje: .*Knakworst/i.test(A.sheet()), 'wat er niet op stond, staat erbij');
  A.ok(A.item('Bananen').pm.Jumbo === 1.49 && A.item('Kipfilet 500 g').pm.Jumbo === 5.29, 'prijs van de bon alleen waar we er nog geen hadden');
  A.ok(A.item('Bananen').bon === true && A.item('Bananen').dw === 'Sam', 'met bonnetje en naam erbij');
  await A.sh('byes'); A.ok(A.item('Calvé pindakaas 650 g').done && /4 producten afgevinkt/.test(A.sheet()) && !/Is dat/.test(A.sheet()), 'Ja: ook afgevinkt');
  await A.sh('btick', { id: A.item('Bananen').id }); A.ok(!A.item('Bananen').done && /3 producten afgevinkt/.test(A.sheet()), 'vinkje eraf in het overzicht kan ook');
  await A.sh('btick', { id: A.item('Bananen').id });
  await A.wait(1400); const sent = A.log.filter((l) => l.startsWith('lijst/')).join('\n');
  A.ok(/"bon":true/.test(sent) && !/knakworst|TOTAAL|12[.,]45|NATUREL/i.test(sent) && !A.log.some((l) => l.startsWith('prijzen {')), 'naar de groep gaat alleen het vinkje, niet de bon zelf');
  A.ok(!JSON.parse(A.L.lists).Lidl[0].done && !A.L.spent, 'het eigen lijstje en de eigen uitgaven veranderen niet');
  await A.sh('bundo'); A.ok(A.on() === '' && !A.item('Bananen').pm, 'alles ongedaan maken: precies zoals het was');

  const B = await maak(BON, LIJST, { klaar: ['Kipfilet 500 g', 'Calvé pindakaas 650 g'] }); await B.foto();
  B.ok(/2 producten afgevinkt/.test(B.sheet()) && /Was al afgevinkt/.test(B.sheet()) && B.item('Kipfilet 500 g').dw === 'Noor', 'wat Noor al had afgevinkt blijft van Noor');
  B.ok(!/Is dat/.test(B.sheet()), 'geen vraag over iets wat al gekocht is');
  await B.sh('bundo'); B.ok(B.on() === 'Calvé pindakaas 650 g,Kipfilet 500 g', 'ongedaan maken raakt dat ook niet');

  const C = await maak(BON.replace('JUMBO\nJUMBO ', 'KASSABON\n'), LIJST); await C.foto(); await C.sh('bno');
  C.ok(C.item('Bananen').done && !C.item('Bananen').pm, 'winkel niet herkend: wel afvinken, geen prijs bewaren');
  C.ok(/Niet op het lijstje:.*pindakaas naturel/i.test(C.sheet()) && !C.item('Calvé pindakaas 650 g').done, 'Nee: blijft op het lijstje staan');

  const H = await maak(BON.replace('KIPFILET 4,99', 'KIPFILET A,G9 B').replace('NATUREL 2,79', 'NATUREL IS').replace('KNAKWORST 1,29', 'KNAKWORST VZS'), LIJST); await H.foto();
  H.ok(H.on() === 'Bananen,Elstar appels 1 kg,Kipfilet 500 g' && /Kipfilet 500 g prijs\?/.test(H.sheet()) && /NATUREL Is dat Calvé/i.test(H.sheet()) && !/Knakworst/i.test(H.sheet()), 'prijs niet te lezen: de naam is genoeg om af te vinken');
  H.ok(H.item('Kipfilet 500 g').pm.Jumbo === 5.29, 'en er komt geen verkeerde prijs bij');

  const D = await maak('wazig', LIJST); await D.foto(); D.ok(/konden geen producten lezen/.test(D.sheet()) && /Maak foto/.test(D.sheet()) && D.on() === '', 'niets te lezen: uitleg en opnieuw');
  const E = await maak(null, LIJST); await E.foto(); E.ok(/Lezen lukte niet/.test(E.sheet()) && /Maak foto/.test(E.sheet()), 'lezen mislukt: melding en opnieuw');
  const F = await maak(BON, LIJST); F.click('samenView', { s: 'scan' }); const p = F.fire('sSheet', 'change', { target: { dataset: { s: 'foto' }, files: [{}] } }); await F.sh('close'); await p; await F.wait(60);
  F.ok(F.on() === '' && F.mk('sSheet').hidden === true, 'gesloten tijdens het lezen: er gebeurt niets');
  const G = await maak(BON.replace('TOTAAL 12,45', 'TOTAAL 15,45'), LIJST); await G.foto(); G.ok(/staat € 15,45, wij lazen € 12,45/.test(G.sheet()), 'totaal klopt niet: dat zeggen we');
  process.exit(process.exitCode || 0);
})().catch((e) => { console.error(e); process.exit(1); });
