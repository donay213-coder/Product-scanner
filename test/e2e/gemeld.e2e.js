// Prijzen delen: meerdere telefoons tegen de echte code van de server (worker/index.mjs, met een nagemaakt opslagvak).
// Drie mensen zien bij Jumbo een andere prijs: daarna ziet iedereen die. Ook bij een winkel zonder bron, zonder bereik, en met delen uit.
const setup = require('./harness'), vak = require('../vak'), path = require('path'), { pathToFileURL } = require('url');
const P = (n, p, s) => ({ n, l: 'x', p, s }), APP = 'https://donay213-coder.github.io', BOL = 'https://eigen.test/', EAN = '9002490100070', NAAM = 'Red Bull Energy Drink';
const dag = (n = 0) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
let w, ns, nr = 0;
const telefoon = async ({ jumbo = 6.95, dirk = 7.05, items = [], ls = {}, shops = null, name = NAAM, qty = '4 x 250 ml', uit = {}, kijk = true } = {}) => {
  const ip = '10.1.0.' + ++nr, st = { net: true, posts: [], gets: 0, ...uit };
  const routes = async (u, r, o = {}) => {
    if (u === BOL + 'status') return r({ ok: false, lists: true, prices: true });
    if (u === BOL + 'prijzen') {
      if (!st.net) throw new Error('geen bereik');
      if (o.method === 'POST') st.posts.push(JSON.parse(o.body).items); else st.gets++;
      const a = await w.fetch(new Request(u, { ...o, headers: { ...o.headers, Origin: APP, 'cf-connecting-ip': ip } }), { PRIJZEN: ns }, { waitUntil() {} }); return r(await a.json(), a.status);
    }
    if (u.startsWith(BOL + 'acties')) return r({ items, source: 'PrijsProfeet' });
    if (u.startsWith(BOL)) return r({ items: [], found: false }, u.includes('/ean/') ? 404 : 200);
    if (setup.isKw(u)) return r(setup.kw(shops || [{ n: 'dirk', d: [P(NAAM, dirk, '4 x 250 ml')] }, { n: 'jumbo', d: [P(NAAM, jumbo, '4 x 250 ml')] }, { n: 'vomar', d: [P(NAAM, 7.49, '4 x 250 ml')] }], u));
    if (u.includes('/api/v2/product/')) return r({ status: 1, product: { product_name: name, brands: 'Red Bull', quantity: qty } });
    return r({ hits: [], products: [], items: [], docs: [], count: 0, shops: {} });
  };
  const t = setup({ routes, ls: { introDone: 'true', liveSrv: JSON.stringify({ ok: true, prices: true, at: Date.now() }), ...ls }, extra: { BOL_BASE: BOL, CATALOG_BASE: 'https://cat.test/', AbortSignal: { timeout: () => undefined }, crypto: globalThis.crypto, TextEncoder } });
  t.st = st; t.txt = (id) => t.strip(t.mk(id).innerHTML); await t.wait(40);
  t.zoek = async (q) => { t.mk('eanInput').value = q; t.submit('eanForm'); await t.wait(700); };
  if (kijk) { await t.scan(EAN); await t.wait(900); }
  return t;
};
const fout = async (t, shop, prijs, unit) => { t.click('wrongBtn'); t.click('wrongShops', { wshop: shop }); if (unit) t.click('wrongUnit', { unit }); t.mk('wrongPrice').value = prijs; t.submit('wrongForm'); await t.wait(60); };
const eigen = async (t, shop, prijs, unit) => { t.mk('shop').value = shop; if (unit) t.click('addUnit', { unit }); t.mk('price').value = prijs; t.submit('addForm'); await t.wait(60); };

const delen = [async () => {
  // 1. Jumbo 6,95 in de app, 7,15 in de winkel
  const a = await telefoon(), { ok } = a;
  ok(a.mk('wrongShareRow').hidden === false && a.mk('wrongShare').checked === true, 'vinkje om te delen staat aan');
  await fout(a, 'Jumbo', '7,15');
  ok(a.st.posts.length === 1 && a.st.posts[0].length === 1, 'één melding verstuurd');
  const m = a.st.posts[0][0]; ok(Object.keys(m).sort().join() === 'a,d,p,s,v,w' && m.s === 'Jumbo' && m.w === 6.95 && m.p === 7.15 && /^[0-9a-f]{16}$/.test(m.v), 'alleen winkel, artikel, prijzen, dag en code: ' + JSON.stringify(m));
  ok(/jouw prijs van/.test(a.txt('prices')), 'bij mij: mijn prijs');
  const b = await telefoon();
  ok(/Jumbo € 6,95 per l iemand zag € 7,15/.test(b.txt('prices')) && /Waarschijnlijk het goedkoopst/.test(b.txt('best')) && /6,95/.test(b.txt('best')), 'na één melding: de prijs blijft, het staat erbij: ' + b.txt('prices').slice(0, 200));
  await fout(b, 'Jumbo', '7,15'); const c = await telefoon(); ok(/2 mensen zagen € 7,15/.test(c.txt('prices')), 'na twee');
  await fout(c, 'Jumbo', '7,15'); const d = await telefoon();
  ok(/Jumbo € 7,15 per l gezien door 3 mensen/.test(d.txt('prices')) && !/6,95|kan iets hoger/.test(d.txt('prices')), 'na drie: iedereen ziet die prijs: ' + d.txt('prices').slice(0, 220));
  ok(/Hier het goedkoopst Dirk/.test(d.txt('best')), 'en Dirk is nu het goedkoopst');
  ok(/Prijzen met "gezien door" komen van andere gebruikers/.test(d.mk('pricesNote').textContent), 'uitleg bij Over deze prijzen');
  await d.zoek('red bull energy'); ok(/Red Bull/.test(d.txt('searchOut')) && !/6,95/.test(d.txt('searchOut')), 'ook bij zoeken');
  // Iemand ziet nog iets anders: eigen prijs gaat voor, en weghalen geeft weer die van de anderen
  const e = await telefoon(); await fout(e, 'Jumbo', '7,25'); ok(e.st.posts[0][0].w === 6.95, 'hoort bij de prijs van de bron, niet bij die van de anderen');
  ok(/Jumbo € 7,25 per l jouw prijs/.test(e.txt('prices')), 'eigen prijs gaat voor');
  e.click('prices', { unfix: Object.keys(JSON.parse(e.ls.prijsFix))[0] }); await e.wait(60);
  ok(/Jumbo € 7,15 per l gezien door 3 mensen/.test(e.txt('prices')) && e.st.posts[1][0].p === 0, 'weghalen: weer die van de anderen, en niet meer gedeeld');
  const f = await telefoon({ jumbo: 7.35 }); ok(/Jumbo € 7,35 per l kan iets hoger zijn/.test(f.txt('prices')) && !/gezien door/.test(f.txt('prices')), 'de bron is bijgewerkt: die telt weer');
  ok(JSON.parse([...ns.m].find(([k]) => k.startsWith('m:jumbo'))[1] ? JSON.stringify([...ns.m].find(([k]) => k.startsWith('m:jumbo'))[1].r.length) : '0') === 3, 'op de server staan nu drie meldingen');
}, async () => {
  // 2. Winkel zonder bron (Lidl): zelf een prijs invoeren
  const a = await telefoon(), { ok } = a; a.click('wrongBtn'); ok(/Andere winkel/.test(a.txt('wrongShops')), 'knop voor een winkel die er niet bij staat');
  a.click('wrongShops', { welse: '1' }); ok(a.mk('addForm').scrolled === 1 && a.mk('addShareRow').hidden === false && a.mk('addUnit').hidden === true, 'brengt je naar zelf een prijs invoeren');
  await eigen(a, 'Lidl', '5,99'); const m = a.st.posts[0][0];
  ok(m.s === 'Lidl' && m.e === EAN && /Red Bull Energy Drink 4 x 250 ml/.test(m.n) && !m.a && !m.w, 'op barcode en naam: ' + JSON.stringify(m));
  const b = await telefoon(); ok(/Lidl gebruikersprijs gezien door 1 persoon · € 5,99 per l/.test(b.txt('prices')), 'meteen te zien: ' + b.txt('prices').slice(0, 160));
  ok(!/Lidl/.test(b.txt('best')) && /Jumbo/.test(b.txt('best')), 'maar nog niet het goedkoopst');
  b.click('prices', { add: b.addIdx('Jumbo') }); await b.wait(60); ok(!('Lidl' in Object.values(JSON.parse(b.ls.lists)).flat()[0].pm), 'en telt nog niet mee op het lijstje');
  await eigen(b, 'Lidl', '5,99'); await eigen(await telefoon(), 'Lidl', '5,99');
  const d = await telefoon(); ok(/Hier het goedkoopst Lidl gezien door 3 mensen/.test(d.txt('best')), 'na drie wel: ' + d.txt('best').slice(0, 120));
  // De winkel heeft intussen een andere prijs
  await fout(d, 'Lidl', '6,29'); ok(d.st.posts[0][0].e === EAN && d.st.posts[0][0].p === 6.29 && /Lidl Jij.*6,29/.test(d.txt('prices')) && !/5,99/.test(d.txt('prices')), 'ook die kun je verbeteren');
  const id = /data-del="([^"]+)"/.exec(d.mk('prices').innerHTML)[1]; d.click('prices', { del: id }); await d.wait(60); ok(d.st.posts[1][0].p === 0 && /gezien door 3 mensen/.test(d.txt('prices')), 'verwijderen: ook niet meer gedeeld');
}, async () => {
  // 3. Geen bereik in de winkel, en delen uit
  const a = await telefoon(), { ok } = a; a.st.net = false; await fout(a, 'Jumbo', '7,15');
  ok(a.st.posts.length === 0 && JSON.parse(a.ls.gmQ).length === 1, 'zonder bereik: wacht op de telefoon');
  const a2 = await telefoon({ ls: { gmQ: a.ls.gmQ, gmId: a.ls.gmId }, kijk: false }); await a2.wait(60); ok(a2.st.posts.length === 1 && a2.ls.gmQ === '[]', 'later alsnog verstuurd');
  const b = await telefoon(); b.mk('wrongShare').checked = false; b.fire('wrongShare', 'change', { target: b.mk('wrongShare') }); await fout(b, 'Jumbo', '7,15');
  ok(b.st.posts.length === 0 && b.ls.rcShare === 'false' && !b.ls.gmId && /jouw prijs/.test(b.txt('prices')), 'delen uit: alleen op deze telefoon');
  await eigen(b, 'Lidl', '5,99'); ok(b.st.posts.length === 0 && b.mk('addShare').checked === false, 'ook bij zelf invoeren, en het vinkje daar staat ook uit');
  // Oneens: even vaak
  await fout(await telefoon(), 'Jumbo', '7,25'); const c = await telefoon(); ok(/Jumbo € 6,95 per l prijs onzeker: mensen zien verschillende prijzen/.test(c.txt('prices')), 'twee prijzen even vaak: ' + c.txt('prices').slice(0, 160));
  ok(c.st.gets === 1, 'de lijst één keer opgehaald'); await c.scan(EAN); await c.wait(500); ok(c.st.gets === 1, 'en daarna een uur bewaard');
  // Andere server of geen server: alles werkt zoals eerst
  const o = await telefoon({ ls: { liveSrv: JSON.stringify({ ok: true, prices: false, at: Date.now() }) } }); await fout(o, 'Jumbo', '7,15');
  ok(o.st.posts.length === 0 && o.st.gets === 0 && o.mk('wrongShareRow').hidden === true && /jouw prijs/.test(o.txt('prices')), 'server kan het niet: geen vinkje, geen verzoek');
}, async () => {
  // 4. Los fruit: per stuk of per kilo. En een aanbieding die niet klopt.
  const shops = [{ n: 'dirk', d: [P('Elstar appels', 2.9, '')] }, { n: 'vomar', d: [P('Elstar appels', 3.1, '')] }], o = { shops, kijk: false };
  const open = async () => { const t = await telefoon(o); t.mk('nameInput').value = 'elstar appels'; t.submit('nameForm'); await t.wait(900); const m = /data-sq="([^"]+)"/.exec(t.mk('prices').innerHTML); if (m) { t.click('prices', { sq: m[1] }); await t.wait(900); } return t; };
  const a = await open(), { ok } = a;
  ok(/Dirk/.test(a.txt('prices')) && /2,90/.test(a.txt('prices')), 'appels bij Dirk: ' + a.txt('prices').slice(0, 120));
  a.click('wrongBtn'); a.click('wrongShops', { wshop: 'Dirk' }); ok(a.mk('wrongUnitRow').hidden === false && /Per stuk Per kilo/.test(a.txt('wrongUnit')), 'vraagt per stuk of per kilo');
  a.mk('wrongPrice').value = '2,69'; a.submit('wrongForm'); ok(/Kies eerst per stuk of per kilo/.test(a.mk('wrongMsg').textContent) && !a.ls.prijsFix, 'eerst kiezen');
  a.click('wrongUnit', { unit: 'kg' }); a.mk('wrongPrice').value = '2,69'; a.submit('wrongForm'); await a.wait(60);
  ok(a.st.posts[0][0].u === 'kg' && /Dirk € 2,69 per kg/.test(a.txt('prices')), 'per kilo gedeeld en te zien: ' + a.txt('prices').slice(0, 120));
  for (let i = 0; i < 2; i++) await fout(await open(), 'Dirk', '2,69', 'kg');
  const d = await open();
  ok(/Dirk € 2,69 per kg gezien door 3 mensen/.test(d.txt('prices')), 'na drie: voor iedereen: ' + d.txt('prices').slice(0, 120));
  await eigen(d, 'Lidl', '2,49'); ok(/Kies eerst per stuk of per kilo/.test(d.mk('addMsg').textContent) && d.st.posts.length === 0, 'ook bij zelf invoeren');
  await eigen(d, 'Lidl', '2,49', 'kg'); ok(d.st.posts[0][0].u === 'kg' && d.st.posts[0][0].n.toLowerCase() === 'elstar appels' && /Lidl Jij.*€ 2,49 per kg/.test(d.txt('prices')), 'Lidl per kilo');
  const e = await open(); ok(/Lidl gebruikersprijs gezien door 1 persoon · € 2,49 per kg/.test(e.txt('prices')), 'en bij een ander: ' + e.txt('prices').slice(0, 160));
}, async () => {
  // 5. Aanbieding bij Plus: 5,50 in de app, in de winkel de gewone 7,00. En een lagere prijs tijdens een lopende actie.
  const plus = { r: 'plus', n: NAAM, b: 'Red Bull', q: '4 x 250 ml', p: 5.5, o: 7, t: 'percentage', d: ['20% korting'], f: dag(-2), u: dag(3), url: 'https://www.plus.nl/product/1' };
  const o = { items: [plus] }, a = await telefoon(o), { ok } = a; await fout(a, 'Plus', '7,00');
  ok(/^plus\|/.test(a.st.posts[0][0].a) && a.st.posts[0][0].w === 5.5 && /Plus Jij.*7,00/.test(a.txt('prices')) && !/5,50/.test(a.txt('prices')), 'aanbieding klopt niet: ' + JSON.stringify(a.st.posts[0][0]));
  for (let i = 0; i < 2; i++) await fout(await telefoon(o), 'Plus', '7,00');
  const d = await telefoon(o); ok(/Plus .*€ 7,00 per l gezien door 3 mensen/.test(d.txt('prices')) && !/5,50/.test(d.txt('prices')) && !/aanbieding|korting/.test(d.txt('prices')) && /goedkoopst Jumbo/.test(d.txt('best')), 'na drie ziet niemand hem meer als goedkoopste: ' + d.txt('prices').slice(0, 260));
  const een = { ...plus, r: 'jumbo', p: null, t: 'one_plus_one', d: ['1+1 gratis'], mq: 2, mp: 6.95, o: 6.95, url: 'https://www.jumbo.com/producten/red-bull-energy-drink-4-x-250-ml-100000STK' };
  const f = await telefoon({ items: [een] }); await fout(f, 'Jumbo', '3,48'); ok(f.st.posts[0] && f.st.posts[0][0].x === dag(3), 'tijdens een lopende actie: telt tot de einddatum: ' + JSON.stringify(f.st.posts[0]));
  const g = await telefoon({ items: [een] }); await fout(g, 'Jumbo', '7,15'); ok(!g.st.posts[0][0].x, 'hoger dan gewoon heeft niets met de actie te maken');
}];
const kies = process.argv[2];
(async () => {
  const mod = await import(pathToFileURL(path.join(__dirname, '../../worker/index.mjs')).href); w = mod.default;
  for (let i = 0; i < delen.length; i++) if (kies == null || +kies === i) { ns = vak(mod.Prijzen); await delen[i](); }
})().catch((e) => { console.error(e); process.exitCode = 1; });
