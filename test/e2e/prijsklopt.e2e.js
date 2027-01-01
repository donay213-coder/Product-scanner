// Klopt de prijs? Bij Albert Heijn en Jumbo loopt de bron achter: dat staat erbij, PrijsProfeet verbetert wat hij weet,
// en met "Prijs klopt niet?" vul je zelf de echte prijs in. Zoeken en het lijstje rekenen daarna mee.
const setup = require('./harness');
const P = (n, p, s) => ({ n, l: 'x', p, s });
const BOL = 'https://eigen.test/', EAN = '9002490100070', NAAM = 'Red Bull Energy Drink';
const extra = { BOL_BASE: BOL, CATALOG_BASE: 'https://cat.test/', AbortSignal: { timeout: () => undefined } };
const routes = ({ jumbo = 6.95, dirk = 6.69, g = null, items = [] } = {}) => { const st = { jumbo }; const f = async (u, r) => {
  if (u.startsWith(BOL + 'acties')) return r({ items, ...(g ? { g } : {}), source: 'PrijsProfeet' });
  if (u.startsWith(BOL)) return r({ items: [], found: false }, u.includes('/ean/') ? 404 : 200);
  if (setup.isKw(u)) return r(setup.kw([{ n: 'dirk', d: [P(NAAM, dirk, '4 x 250 ml')] }, { n: 'jumbo', d: [P(NAAM, st.jumbo, '4 x 250 ml')] }, { n: 'vomar', d: [P(NAAM, 7.49, '4 x 250 ml')] }], u));
  if (u.includes('/api/v2/product/')) return r({ status: 1, product: { product_name: NAAM, brands: 'Red Bull', quantity: '4 x 250 ml' } });
  if (u.includes('prices.openfoodfacts')) return r({ items: [] });
  return r({ hits: [], products: [], items: [], docs: [], count: 0, shops: {} });
}; f.st = st; return f; };
const open = async (o, ls = {}) => { const R = routes(o), t = setup({ routes: R, ls: { introDone: 'true', ...ls }, extra }); t.R = R; await t.wait(30); await t.scan(EAN); await t.wait(1100); t.txt = (id) => t.strip(t.mk(id).innerHTML); return t; };
const vul = (t, shop, prijs) => { t.click('wrongBtn'); if (shop) t.click('wrongShops', { wshop: shop }); t.mk('wrongPrice').value = prijs; t.submit('wrongForm'); };

const delen = [async () => {
  // 1. Het geval van de gebruiker: Jumbo 6,95 in de app, 7,15 in de winkel
  const t = await open(), { ok, mk, txt, ls } = t;
  ok(/Jumbo € 6,95 per l kan iets hoger zijn/.test(txt('prices')) && (txt('prices').match(/kan iets hoger zijn/g) || []).length === 1, 'alleen bij Jumbo: ' + txt('prices').slice(0, 260));
  ok(/Hier het goedkoopst/.test(txt('best')) && /Dirk/.test(txt('best')) && !/Waarschijnlijk/.test(txt('best')), 'Dirk is gewoon het goedkoopst');
  ok(/Bij Albert Heijn en Jumbo loopt de bron soms langer achter/.test(mk('pricesNote').textContent), 'uitleg onder Over deze prijzen');
  t.click('prices', { add: t.addIdx('Dirk') }); await t.wait(50);
  ok(mk('wrongBtn').hidden === false && mk('wrongForm').hidden === true, 'knop staat er, invulblok nog dicht');
  t.click('wrongBtn'); ok(mk('wrongForm').hidden === false && /Dirk € 6,69/.test(txt('wrongShops')) && /Jumbo € 6,95/.test(txt('wrongShops')), 'winkels om te kiezen: ' + txt('wrongShops'));
  mk('wrongPrice').value = '7,15'; t.submit('wrongForm'); ok(/Kies eerst een winkel/.test(mk('wrongMsg').textContent), 'zonder winkel: uitleg');
  t.click('wrongShops', { wshop: 'Jumbo' }); mk('wrongPrice').value = 'abc'; t.submit('wrongForm'); ok(/Vul een prijs in/.test(mk('wrongMsg').textContent), 'geen getal: uitleg');
  mk('wrongPrice').value = '715'; t.submit('wrongForm'); ok(/heel anders/.test(mk('wrongMsg').textContent) && !ls.prijsFix, 'komma vergeten: eerst vragen');
  mk('wrongPrice').value = '€ 7,15'; t.submit('wrongForm'); await t.wait(50);
  ok(/Jumbo € 7,15 per l jouw prijs van .* weghalen .*€ 7,15 \+€ 0,46/.test(txt('prices')) && !/6,95/.test(txt('prices')), 'jouw prijs in plaats van de foute: ' + txt('prices').slice(0, 300));
  ok(mk('wrongForm').hidden === true, 'invulblok weer dicht');
  const it = Object.values(JSON.parse(ls.lists)).flat()[0]; ok(it.pm.Jumbo === 7.15 && it.pm.Dirk === 6.69, 'ook op het lijstje: ' + JSON.stringify(it.pm));
  // Opnieuw openen en zoeken: blijft staan
  const u = await open({}, { prijsFix: ls.prijsFix });
  ok(/jouw prijs van/.test(u.txt('prices')) && /7,15/.test(u.txt('prices')) && !/6,95/.test(u.txt('prices')), 'na opnieuw openen nog steeds');
  u.click('prices', { unfix: Object.keys(JSON.parse(ls.prijsFix))[0] }); await u.wait(50);
  ok(/Jumbo € 6,95 per l kan iets hoger zijn/.test(u.txt('prices')) && u.ls.prijsFix === '{}', 'weghalen: weer de prijs van de bron');
  // De bron is bijgewerkt: dan geldt die
  const v = await open({ jumbo: 7.25 }, { prijsFix: ls.prijsFix });
  ok(/7,25/.test(v.txt('prices')) && !/jouw prijs/.test(v.txt('prices')), 'bron geeft een nieuwe prijs: die telt weer');
}, async () => {
  // 2. Jumbo lijkt net goedkoper
  const t = await open({ jumbo: 6.6 }), { ok, txt } = t;
  ok(/Waarschijnlijk het goedkoopst/.test(txt('best')) && /De prijs bij Jumbo kan iets hoger zijn\. Dirk zit er vlak achter met € 6,69\./.test(txt('best')), 'klein verschil: eerlijk erbij: ' + txt('best').slice(0, 260));
  vul(t, 'Jumbo', '6,80'); await t.wait(50);
  ok(/Hier het goedkoopst/.test(txt('best')) && /Dirk/.test(txt('best')) && /€ 6,69/.test(txt('best')), 'na invullen is Dirk het goedkoopst');
  const g = await open({ jumbo: 5 }); ok(/Hier het goedkoopst/.test(g.txt('best')) && /Jumbo/.test(g.txt('best')), 'groot verschil: gewoon het goedkoopst');
  const e = await open({ jumbo: 6.69 }); ok(/Hier het goedkoopst/.test(e.txt('best')) && /Dirk/.test(e.txt('best')), 'zelfde prijs: de winkel die zeker klopt eerst');
}, async () => {
  // 3. PrijsProfeet kent de gewone prijs (van een aanbieding die nog komt)
  const t = await open({ g: { 'jumbo|100000STK': 7.15 } }), { ok, txt } = t;
  ok(/Jumbo € 7,15 per l/.test(txt('prices')) && !/6,95|kan iets hoger zijn/.test(txt('prices')), 'nieuwere prijs, zonder waarschuwing: ' + txt('prices').slice(0, 240));
  t.mk('eanInput').value = 'red bull energy'; t.submit('eanForm'); await t.wait(700);
  ok(/Red Bull/.test(txt('searchOut')) && !/6,95/.test(txt('searchOut')), 'ook bij zoeken');
}, async () => {
  // 4. Een winkel die alleen PrijsProfeet kent (Plus)
  const day = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
  const items = [{ r: 'plus', n: NAAM, b: 'Red Bull', q: '4 x 250 ml', p: 5.5, o: 7, t: 'percentage', d: ['20% korting'], f: day(-2), u: day(3), url: 'https://www.plus.nl/product/1' }];
  const t = await open({ items }), { ok, txt, ls } = t; ok(/Plus/.test(txt('best')) && /5,50/.test(txt('best')), 'Plus met aanbieding');
  vul(t, 'Plus', '6,80'); await t.wait(50);
  ok(/Plus.*6,80/.test(txt('prices')) && !/5,50/.test(txt('prices')) && /Dirk/.test(txt('best')) && !ls.prijsFix, 'eigen prijs in plaats van de foute: ' + txt('prices').slice(0, 200));
  const id = /data-del="([^"]+)"/.exec(t.mk('prices').innerHTML)[1]; t.click('prices', { del: id }); await t.wait(30); ok(/5,50/.test(txt('prices')) && !/6,80/.test(txt('prices')), 'verwijderen zet de aanbieding terug');
}];
const nr = process.argv[2];
(async () => { for (let i = 0; i < delen.length; i++) if (nr == null || +nr === i) await delen[i](); })().catch((e) => { console.error(e); process.exitCode = 1; });
