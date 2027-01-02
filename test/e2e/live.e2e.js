// Samen-lijstje via de eigen server: maken, link openen, tien telefoons tegelijk, "Ik haal dit", vaste winkel, nieuwe link,
// verhuizen van een gedeeld lijstje uit de vorige versie. De server is de echte servercode (worker/bol-worker.mjs) met nagemaakte opslag.
const setup = require('./harness');
const Sync = require('../../lib/sync.js');
const path = require('path'), { pathToFileURL } = require('url');
const BOL = 'https://bol.test/', PATHN = '/Product-scanner/';
const OLD = { hist: JSON.stringify([{ code: '1', name: 'Oud' }]), introDone: 'true' };
const kv = () => { const m = new Map(); return { m, get: async (k) => (m.has(k) ? JSON.parse(m.get(k)) : null), put: async (k, v) => { m.set(k, v); }, delete: async (k) => { m.delete(k); } }; };
function vakken(Lijst) {
  const objs = new Map(), slow = () => new Promise((r) => setTimeout(r, Math.random() * 3));
  return { idFromName: (n) => n, get: (id) => {
    if (!objs.has(id)) { const d = new Map(); objs.set(id, new Lijst({ storage: { get: async (k) => { await slow(); return structuredClone(d.get(k)); }, put: async (k, v) => { const c = structuredClone(v); await slow(); d.set(k, c); }, setAlarm: async () => {}, deleteAll: async () => d.clear() } })); }
    return { fetch: async (u, i) => { await slow(); return objs.get(id).fetch(new Request(u, i)); } };
  } };
}
(async () => {
  const W = await import(pathToFileURL(path.join(__dirname, '../../worker/bol-worker.mjs')).href);
  const server = (metVak = true) => { const s = { OPSLAG: kv(), log: [], uit: false, ...(metVak ? { LIJSTEN: vakken(W.Lijst) } : {}) };
    s.routes = async (u, r, o = {}) => {
      if (!u.startsWith(BOL)) return null;
      if (s.uit) throw new Error('geen verbinding');
      s.log.push({ m: (o && o.method) || 'GET', p: u.slice(BOL.length), body: (o && o.body) || '' });
      return W.default.fetch(new Request(u, { ...o, headers: { ...((o && o.headers) || {}), origin: 'https://donay213-coder.github.io' } }), s, { waitUntil() {} });
    }; return s; };
  const phones = [];
  const phone = async (s, { ls = {}, hash = '' } = {}) => {
    const L = { ...OLD, ...ls }, t = setup({ routes: s.routes, ls: L, extra: { BOL_BASE: BOL }, location: { hash, pathname: PATHN, origin: 'https://app.test' } });
    phones.push(t); await t.wait(60);
    t.L = L; t.box = () => t.strip(t.mk('sBox').innerHTML); t.sheet = () => t.strip(t.mk('sShBody').innerHTML);
    t.g = (i = 0) => JSON.parse(L.groups || '[]')[i]; t.items = () => (t.g() ? t.g().doc.items : []); t.names = () => t.items().map((x) => x.name + (x.done ? '✓' : '')).sort().join(',');
    t.act = async (s_, d = {}, ms = 30) => { t.click('samenView', { s: s_, ...d }); await t.wait(ms); };
    t.sh = async (s_, d = {}, ms = 30) => { t.click('sSheet', { s: s_, ...d }); await t.wait(ms); };
    t.add = async (name) => { t.mk('sName').value = name; t.submit('sAdd'); };
    t.sync = async (ms = 80) => { t.fire('_document', 'visibilitychange'); await t.wait(ms); };
    return t;
  };
  const make = async (t, name, mine) => { await t.act('new'); t.mk('sNewName').value = name; t.mk('sFromMine').checked = !!mine; await t.sh('create', {}, 120); return t.g().id; };
  const join = async (s, id, o = {}) => { const t = await phone(s, { ...o, hash: '#samen=' + id }); t.click('importBar', { act: 'join' }); await t.wait(60); return t; };

  // Zonder eigen server: alles zoals het was
  { const t = setup({ ls: { ...OLD } }); await t.wait(50); t.ok(t.mk('listChev').hidden === true && t.mk('samenView').hidden === true && t.mk('mineView').hidden === false, 'zonder eigen server: alleen Mijn lijstje, niets te kiezen');
    const u = setup({ routes: (x, r) => (x === BOL + 'status' ? r({ ok: true, lists: false }) : null), ls: { ...OLD }, extra: { BOL_BASE: BOL } }); await u.wait(80);
    u.click('listPick'); u.ok(u.mk('listChev').hidden === true && !u.mk('sShBody').innerHTML, 'server zonder opslag: niets te kiezen'); }

  // Maken met wat op mijn lijstje staat; het gewone lijstje blijft
  const s = server(), mijn = { Lidl: [{ id: 'm1', ean: '', name: 'Melk', q: 'Melk 1 l', price: 1.05, qty: 2, done: false, upd: Date.now(), pm: { Lidl: 1.05, Jumbo: 1.19 } }, { id: 'b1', ean: '', name: 'Brood', price: null, qty: 1, done: true }], '': [{ id: 'k1', ean: '', name: 'Kaas', price: null, qty: 1, done: false, pm: null }] };
  const A = await phone(s, { ls: { lists: JSON.stringify(mijn), listShop: '"Lidl"', samenMe: JSON.stringify({ k: 'telA', name: 'Sam' }) } });
  A.ok(A.mk('listChev').hidden === false && A.mk('samenView').hidden === true && A.mk('listTitle').textContent === 'Mijn lijstje', 'met eigen server: je begint bij Mijn lijstje');
  A.click('listPick'); await A.wait(10);
  A.ok(/Welk lijstje\?.*Mijn lijstje.*Nieuw samen-lijstje/.test(A.sheet()), 'tik op de titel: kiezen welk lijstje: ' + A.sheet());
  await A.sh('new'); A.ok(/Iedereen met de link kan iets toevoegen en afvinken/.test(A.sheet()), 'eerste keer: uitleg wat samen is');
  await A.act('new'); await A.sh('create');
  A.ok(!A.g() && s.log.every((l) => l.m !== 'POST'), 'zonder naam gebeurt er niets');
  const id = await make(A, 'Huis', true);
  A.ok(A.names() === 'Kaas,Melk' && A.items().find((x) => x.name === 'Melk').qty === 2, 'begonnen met wat nog gekocht moet worden: ' + A.names());
  A.ok(JSON.stringify(JSON.parse(A.L.lists)) === JSON.stringify(mijn), 'het gewone lijstje is niet veranderd');
  A.ok(String(A.state.copied || '').includes('#samen=' + id) && /Link delen/.test(A.sheet()), 'link gekopieerd, en de knop Link delen staat klaar');
  await A.sh('close');
  A.ok(/Lidl € 2,10/.test(A.box()) && /Nog geen prijs/.test(A.box()) && /Nog te kopen/.test(A.box()), 'per winkel met bedrag: ' + A.box().slice(0, 200));

  // Tien telefoons doen mee
  const rest = []; for (let i = 1; i < 10; i++) rest.push(await join(s, id, { ls: { samenMe: JSON.stringify({ k: 'tel' + i, name: i === 1 ? 'Noor' : '' }) } }));
  const B = rest[0], all = [A, ...rest];
  B.ok(B.names() === 'Kaas,Melk' && B.mk('samenView').hidden === false, 'tweede telefoon ziet het lijstje: ' + B.names());
  B.ok(B.items().find((x) => x.name === 'Melk').pm.Jumbo === 1.19, 'met de prijzen per winkel');
  B.ok(!JSON.parse(B.L.lists || '{}').Lidl, 'en houdt zijn eigen lijstje leeg');

  // Eén telefoon zet er in één keer drie dingen op: de ander ziet ze, en na Terugzetten zijn ze bij allebei weg
  const voor = B.names(); await A.add('komkommer, 2 pakken rijst en wc papier'); for (let i = 0; i < 40 && !/Wc papier/.test(B.names()); i++) { await A.wait(150); await B.sync(50); }
  B.ok(B.names() === [...voor.split(','), 'Komkommer', 'Rijst', 'Wc papier'].sort().join(',') && B.items().find((x) => x.name === 'Rijst').qty === 2, 'drie tegelijk: ook op de andere telefoon: ' + B.names());
  A.click('toastBtn'); for (let i = 0; i < 40 && B.names() !== voor; i++) { await A.wait(150); await B.sync(50); }
  B.ok(A.names() === voor && B.names() === voor, 'teruggezet: bij allebei weer weg: ' + B.names());

  // Allemaal op precies hetzelfde moment iets toevoegen
  await Promise.all(all.map((t, i) => t.add('Ding ' + i)));
  // wachten tot alles verstuurd is (hooguit 6 seconden) en dan kijken alle telefoons nog een keer
  const klaar = (t) => t.g().seen && t.g().at && Sync.sig(t.g().doc) === t.g().seen;
  for (let i = 0; i < 60 && !(i > 12 && all.every(klaar)); i++) await A.wait(100);
  for (const t of all) t.fire('_document', 'visibilitychange'); await A.wait(500);
  const n = all.map((t) => t.items().filter((x) => /^Ding/.test(x.name)).length);
  A.ok(n.every((x) => x === 10), 'tien telefoons voegen tegelijk iets toe: iedereen ziet alles (' + n.join(' ') + ')');
  const puts = s.log.filter((l) => l.m === 'PUT').length;
  for (const t of all) t.fire('_document', 'visibilitychange'); await A.wait(300);
  A.ok(s.log.filter((l) => l.m === 'PUT').length === puts, 'daarna is het rustig: niemand blijft sturen');
  A.ok(new Set(all.map((t) => JSON.stringify(t.g().doc))).size === 1, 'op alle telefoons precies hetzelfde');

  // Tegelijk afvinken (Noor), aantal wijzigen (Sam) en weghalen (derde)
  const byName = (t, name) => t.items().find((x) => x.name === name).id;
  await B.act('tick', { id: byName(B, 'Melk') });
  await A.act('item', { id: byName(A, 'Melk') }); await A.sh('more'); await A.sh('close');
  await rest[1].act('item', { id: byName(rest[1], 'Ding 3') }); await rest[1].sh('rm');
  await A.wait(1500); for (const t of all) t.fire('_document', 'visibilitychange'); await A.wait(200);
  const melk = A.items().find((x) => x.name === 'Melk');
  A.ok(melk.done && melk.qty === 3 && melk.dw === 'Noor' && all.every((t) => !/Ding 3/.test(t.names())), 'niets zit elkaar in de weg: afgevinkt door Noor, 3 stuks, Ding 3 weg');
  A.ok(/Gekocht.*Melk Noor/.test(A.box()) && /Gekocht.*Melk Jij/.test(B.box()), 'bij Gekocht staat wie het haalde');
  await B.act('tick', { id: melk.id }); A.ok(B.items().find((x) => x.name === 'Melk').done === false, 'nog een tik: terug op het lijstje');

  // Ik haal dit
  await B.act('claim', { v: 'Lidl' }, 1500); await A.sync();
  A.ok(/Noor haalt dit/.test(A.box()) && /Jij haalt dit/.test(B.box()), 'Ik haal dit: de rest ziet Noor');
  A.ok(/Hoeveel winkels voor de rest/.test(A.box()), 'de keuze gaat dan over de rest');
  await B.act('drop', { v: 'Lidl' }, 1500); await rest[2].sync(); B.ok(/Ik haal dit/.test(B.box()), 'toch niet');
  const C = rest[2]; await C.act('claim', { v: 'Lidl' });
  C.ok(/Hoe heet je/.test(C.sheet()), 'eerste keer zonder naam: vraag om een naam (mag overgeslagen worden)');
  C.mk('sNaam').value = '<b>Daan</b>'; await C.sh('naam', {}, 1500); await A.sync();
  A.ok(/<b>Daan<\/b> haalt dit/.test(A.box()) && !/<b>Daan/.test(A.mk('sBox').innerHTML), 'naam met HTML erin blijft gewone tekst');
  // Vaste winkel, voor iedereen
  await A.act('item', { id: melk.id }); A.ok(/Altijd het goedkoopst/.test(A.sheet()) && /haalt dit/.test(A.sheet()), 'tik op een product: ' + A.sheet().slice(0, 160));
  await A.sh('pin', { v: 'Jumbo' }, 1500); await B.sync();
  B.ok(/Jumbo € 3,57/.test(B.box()) && /Vaste winkel/.test(B.box()), 'altijd bij Jumbo geldt ook voor Noor');
  await A.sh('close'); await A.act('n', { v: '1' }, 1500); await B.sync(); B.ok(B.g().doc.n === 1, 'aantal winkels geldt voor de hele groep');

  // Meteen na een wijziging het scherm op slot: niet wachten, direct versturen
  await A.add('Snel nog'); A.ctx.document.visibilityState = 'hidden'; await A.sync(60); A.ctx.document.visibilityState = 'visible';
  await B.sync(); A.ok(/Snel nog/.test(B.names()), 'telefoon meteen op slot: de wijziging is toch al verstuurd');

  // Geen verbinding: gewoon doorgaan, later komt het goed
  s.uit = true; await B.add('Zonder bereik'); await B.wait(1500);
  B.ok(/Zonder bereik/.test(B.names()) && /Geen verbinding/.test(B.box()), 'zonder verbinding: staat erop, met een melding');
  s.uit = false; await B.sync(); await A.sync(); A.ok(/Zonder bereik/.test(A.names()), 'daarna komt het alsnog aan');

  // Tweede groep, link plakken
  await A.act('new'); A.mk('sNewName').value = 'Vereniging'; A.mk('sFromMine').checked = false; await A.sh('create', {}, 120); await A.sh('close');
  A.ok(JSON.parse(A.L.groups).length === 2 && A.mk('listTitle').textContent === 'Vereniging', 'tweede lijstje ernaast, en dat staat open');
  const id2 = A.g(1).id; await B.act('new'); B.mk('sLinkIn').value = 'Doe mee: https://app.test/Product-scanner/#samen=' + id2; await B.sh('join', {}, 100);
  B.ok(B.g(1) && B.g(1).id === id2 && B.g(1).doc.name === 'Vereniging', 'link plakken: meedoen zonder de link te openen');
  B.mk('sLinkIn').value = 'geen link'; await B.act('new'); B.mk('sLinkIn').value = 'geen link'; await B.sh('join', {}, 50); B.ok(JSON.parse(B.L.groups).length === 2, 'geen geldige link: niets erbij'); await B.sh('close');

  // Nieuwe link: de oude stopt voor iedereen
  await A.act('group', { v: id }); await A.act('set'); await A.sh('newlink'); A.ok(A.g().id === id, 'nieuwe link: eerst nog een keer tikken');
  await A.sh('newlink', {}, 150); const nid = A.g().id;
  A.ok(nid !== id && /oude link werkt niet meer/i.test(A.sheet()), 'nieuwe link gemaakt'); await A.sh('close');
  await B.act('group', { v: id }); await B.sync();
  B.ok(B.g().err === 'gone' && /Deze link werkt niet meer/.test(B.box()) && /Melk/.test(B.box()), 'oude link: melding, het lijstje blijft leesbaar');
  await A.add('Alleen nieuw'); await A.wait(1500);
  const D = await join(s, nid); D.ok(/Alleen nieuw/.test(D.names()) && /Zonder bereik/.test(D.names()), 'met de nieuwe link staat alles er: ' + D.names());

  await B.add('Van Noor'); B.click('sSheet', { s: 'close' }); await B.act('new'); B.mk('sLinkIn').value = 'https://app.test/#samen=' + nid; await B.sh('join', {}, 1600); await A.sync();
  B.ok(!JSON.parse(B.L.groups).some((g) => g.id === id) && /Van Noor/.test(A.names()), 'Noor plakt de nieuwe link: het oude lijstje gaat erin op, en wat Noor intussen toevoegde komt mee');
  // 90 dagen niet gebruikt: zelf een nieuwe link maken kan
  { const s4 = server(), Q = await phone(s4); await make(Q, 'Oud', false); await Q.sh('close'); await Q.add('Thee'); await Q.wait(1400); const was = Q.g().id;
    await W.default.fetch(new Request(BOL + 'lijst/' + was, { method: 'DELETE', headers: { origin: 'https://donay213-coder.github.io' } }), s4, { waitUntil() {} }); await Q.sync();
    await Q.act('set'); Q.ok(!/Link delen/.test(Q.sheet()), 'link werkt niet meer: niet meer te delen'); await Q.sh('newlink'); await Q.sh('newlink', {}, 150);
    Q.ok(Q.g().id !== was && Q.g().err === '' && Q.names() === 'Thee' && /Link delen/.test(Q.sheet()), 'verlopen lijstje: met een nieuwe link gewoon verder'); }

  // Stoppen op deze telefoon
  await D.act('set'); await D.sh('stop'); D.ok(D.g(), 'stoppen: eerst nog een keer tikken'); await D.sh('stop');
  const c0 = s.log.length; await D.sync(); D.ok(!D.g() && s.log.length === c0, 'gestopt: deze telefoon vraagt en stuurt niets meer');
  A.ok(!/telA|Sam/.test(s.log.filter((l) => /prijzen/.test(l.p)).map((l) => l.body).join('')), 'geen naam in gedeelde prijzen');

  // Lopend gedeeld lijstje uit de vorige versie, met iets wat nog niet verstuurd was
  { const s2 = server(), oud = 'O'.repeat(22), base = { items: [{ id: 'a1', name: 'Melk', qty: 1, done: false, price: 1.05, su: 10 }, { id: 'a2', name: 'Brood', qty: 1, done: false, su: 10 }], tomb: {} };
    s2.OPSLAG.m.set('l:' + oud, JSON.stringify({ v: 4, t: 1, shop: 'Lidl', ...base }));
    const X = await phone(s2, { ls: { lists: JSON.stringify({ Lidl: [{ id: 'a1', name: 'Melk', qty: 1, done: true, price: 1.05, pm: { Lidl: 1.05 } }, { id: 'a2', name: 'Brood', qty: 1, done: false, price: null, pm: {} }, { id: 'a3', name: 'Kaas', qty: 1, done: false, price: null }], Jumbo: [{ id: 'j', name: 'Thee', qty: 1, done: false }] }), live: JSON.stringify({ Lidl: { id: oud, v: 4, base, at: 5, err: '' } }) } });
    await X.sync(200);
    X.ok(X.g().id === oud && X.names() === 'Brood,Kaas,Melk✓' && X.g().doc.name === 'Lidl', 'oud gedeeld lijstje staat onder Samen, met wat nog niet verstuurd was: ' + X.names());
    X.ok(!JSON.parse(X.L.lists).Lidl && JSON.parse(X.L.lists).Jumbo.length === 1 && X.mk('samenView').hidden === false, 'van het gewone lijstje af; de rest van het gewone lijstje blijft');
    const Y = await join(s2, oud); Y.ok(Y.names() === 'Brood,Kaas,Melk✓', 'zelfde link werkt nog voor de ander: ' + Y.names());
    const Z = await phone(s2, { ls: { lists: JSON.stringify({ Lidl: [{ id: 'z', name: 'Rijst', qty: 1, done: false }] }), live: JSON.stringify({ Lidl: { id: 'Z'.repeat(22), v: 1, base: { items: [], tomb: {} }, err: 'gone' } }) } });
    Z.ok(!Z.g() && JSON.parse(Z.L.lists).Lidl.length === 1, 'was het delen al gestopt, dan blijft het gewoon op het eigen lijstje'); }

  // Server zonder het nieuwe opslagvak (code met de hand geplakt): tegelijk opslaan overschrijft elkaar daar, de app herstelt het
  { const s3 = server(false), a = await phone(s3); const gid = await make(a, 'Oud', false); const ps = [a]; for (let i = 0; i < 4; i++) ps.push(await join(s3, gid));
    await Promise.all(ps.map((t, i) => t.add('K' + i))); await a.wait(1500);
    for (let r = 0; r < 4; r++) { for (const t of ps) await t.sync(25); }
    a.ok(ps.every((t) => t.items().length === 5), 'ook met de oude opslag komt alles weer bij elkaar: ' + ps.map((t) => t.items().length).join(' ')); }
  process.exit(process.exitCode || 0); // de telefoons blijven anders elke paar seconden kijken
})().catch((e) => { console.error(e); process.exit(1); });
