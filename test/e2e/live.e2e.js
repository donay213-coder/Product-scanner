// Lijstje samen bijhouden via de eigen server: starten, link openen op een tweede telefoon, afvinken en toevoegen
// komen bij de ander aan, tegelijk wijzigen gaat niet verloren, stoppen. Zonder eigen server: geen knop.
const setup = require('./harness');
const BOL = 'https://bol.test/', ID = 'AbCdEfGhIjKlMnOpQrStUv';
const server = { docs: new Map(), puts: 0 };
const routes = (u, r, o = {}) => {
  if (!u.startsWith(BOL)) return null;
  const p = u.slice(BOL.length), method = (o && o.method) || 'GET', body = o && o.body ? JSON.parse(o.body) : null;
  if (p === 'status') return r({ ok: false, lists: true });
  if (p === 'lijst' && method === 'POST') { server.docs.set(ID, { v: 1, ...body }); return r({ id: ID, v: 1 }); }
  const m = /^lijst\/(.+)$/.exec(p);
  if (m) {
    const d = server.docs.get(m[1]);
    if (!d) return r({ error: 'weg' }, 404);
    if (method === 'GET') return r(JSON.parse(JSON.stringify(d)));
    if (method === 'PUT') { server.puts++; if (body.base !== d.v) return r(JSON.parse(JSON.stringify(d)), 409); const n = { v: d.v + 1, shop: body.shop, items: body.items, tomb: body.tomb }; server.docs.set(m[1], n); return r({ v: n.v }); }
  }
  return r({}, 404);
};
const OLD = { hist: JSON.stringify([{ code: '1', name: 'Oud' }]) };
const L = { Lidl: [{ id: 'm1', ean: '', name: 'Melk', price: 1.05, qty: 1, done: false, pm: { Lidl: 1.05 } }, { id: 'b1', ean: '', name: 'Brood', price: null, qty: 1, done: false }] };
const names = (ls) => JSON.parse(ls.lists).Lidl.map((x) => x.name + (x.done ? '✓' : '')).sort().join(',');
(async () => {
  {
    const t = setup({ routes, ls: { ...OLD, lists: JSON.stringify(L), listShop: '"Lidl"' } });
    await t.wait(50);
    t.ok(t.mk('liveCard').hidden === true, 'zonder eigen server: geen Samen bijhouden');
  }
  const lsA = { ...OLD, lists: JSON.stringify(L), listShop: '"Lidl"' };
  const A = setup({ routes, ls: lsA, extra: { BOL_BASE: BOL } });
  await A.wait(50);
  A.ok(A.mk('liveCard').hidden === false && /Samen bijhouden/.test(A.strip(A.mk('liveCard').innerHTML)), 'met eigen server: knop Samen bijhouden');
  A.click('liveCard', { act: 'liveStart' }); await A.wait(100);
  A.ok(server.docs.get(ID).items.length === 2 && JSON.parse(lsA.live).Lidl.id === ID, 'gedeeld lijstje gemaakt op de server');
  A.ok(String(A.state.copied || '').includes('#samen=' + ID), 'link gekopieerd: ' + A.state.copied);
  A.ok(/Samen bijgehouden/.test(A.strip(A.mk('liveCard').innerHTML)), 'staat erbij dat het samen wordt bijgehouden');

  const lsB = { ...OLD };
  const B = setup({ routes, ls: lsB, extra: { BOL_BASE: BOL }, location: { hash: '#samen=' + ID, pathname: '/Product-scanner/' } });
  await B.wait(100);
  B.ok(/Lidl/.test(B.strip(B.mk('importBar').innerHTML)) && /samen/i.test(B.strip(B.mk('importBar').innerHTML)), 'tweede telefoon: vraag om mee te doen');
  B.click('importBar', { act: 'join' }); await B.wait(100);
  B.ok(names(lsB) === 'Brood,Melk', 'lijstje staat op de tweede telefoon: ' + names(lsB));
  const melkB = JSON.parse(lsB.lists).Lidl.find((x) => x.name === 'Melk');
  B.click('listItems', { act: 'done', id: melkB.id }); await B.wait(1600);
  B.ok(server.docs.get(ID).items.find((x) => x.name === 'Melk').done === true, 'afvinken gaat naar de server');
  A.fire('_document', 'visibilitychange'); await A.wait(150);
  A.ok(names(lsA) === 'Brood,Melk✓', 'en komt aan bij de eerste telefoon: ' + names(lsA));
  A.ok(JSON.parse(lsA.lists).Lidl.find((x) => x.name === 'Melk').pm.Lidl === 1.05, 'eigen prijsgegevens blijven');

  // Tegelijk: A voegt kaas toe, B haalt brood weg
  A.mk('liName').value = 'Kaas'; A.mk('liPrice').value = ''; A.submit('listAdd');
  const broodB = JSON.parse(lsB.lists).Lidl.find((x) => x.name === 'Brood');
  B.click('listItems', { act: 'rm', id: broodB.id });
  await A.wait(1600);
  A.fire('_document', 'visibilitychange'); B.fire('_document', 'visibilitychange'); await A.wait(200);
  A.fire('_document', 'visibilitychange'); B.fire('_document', 'visibilitychange'); await A.wait(200);
  A.ok(names(lsA) === 'Kaas,Melk✓' && names(lsB) === 'Kaas,Melk✓', 'tegelijk gewijzigd: niets kwijt (A: ' + names(lsA) + ', B: ' + names(lsB) + ')');

  A.click('liveCard', { act: 'liveStop' }); await A.wait(20);
  const before = server.puts;
  A.click('listItems', { act: 'inc', id: 'm1' }); await A.wait(1500);
  A.ok(!JSON.parse(lsA.live).Lidl && server.puts === before, 'stoppen: deze telefoon deelt niet meer');
})().catch((e) => { console.error(e); process.exitCode = 1; });
(async () => {
  await new Promise((r) => setTimeout(r, 9000));
  const ls = { ...OLD, lists: JSON.stringify(L), listShop: '"Lidl"' };
  const t = setup({ routes: (u, r, o) => (u === BOL + 'status' ? r({ ok: true, lists: false }) : routes(u, r, o)), ls, extra: { BOL_BASE: BOL } });
  await t.wait(100);
  t.ok(t.mk('liveCard').hidden === true && JSON.parse(ls.liveSrv).ok === false, 'eigen server zonder KV-opslag: geen knop (een keer per dag nagevraagd)');
})().catch((e) => { console.error(e); process.exitCode = 1; });
