// Zoekresultaten vanzelf per soort (geen knoppen): snoep en fruit gescheiden, het product zelf vóór een smaak.
const setup = require('./harness');
const P = (n, p, s) => ({ n, l: 'x', p, s });
const cjb = [
  { n: 'ah', d: [P('Calvé Pindakaas', 4.99, '650 g'), P("G'woon Pindas gezouten", 0.85, '250 g'), P('Calvé Pindasaus mild', 2.49, '350 g'), P('Elstar appels', 2.99, '1,5 kg'), P('Rode kool met appel', 0.59, '340 g'), P('Appelsap', 1.99, '1 l')] },
  { n: 'jumbo', d: [P('Calvé Pindakaas', 4.79, '650 g'), P("Duyvis Pinda's", 2.34, '225 g'), P('Red Band Zoete appels', 1.69, '180 g'), P('Kanzi appels', 3.49, '1 kg')] },
  { n: 'dirk', d: [P('Calvé Pindakaas', 4.59, '650 g'), P("G'woon Pindas gezouten", 0.89, '250 g'), P('Red Band Zoete appels', 1.75, '180 g')] },
];
const routes = (u, r) => {
  if (setup.isKw(u)) return r(setup.kw(cjb, u));
  if (u.startsWith('https://search.openfoodfacts.org/')) return r({ hits: [] });
  if (u.includes('/cgi/search.pl')) return r({ count: 0, products: [] });
  if (u.includes('prices.openfoodfacts')) return r({ items: [] });
};
(async () => {
  const t = setup({ routes, ls: { introDone: 'true' } });
  const { mk, ok, strip, fire, wait } = t;
  const type = async (v) => { mk('eanInput').value = v; fire('eanInput', 'input', {}); await wait(900); };
  const out = () => strip(mk('searchOut').innerHTML);
  await wait(30);

  await type('pinda');
  let o = out(); console.log('PINDA:', o);
  const iSnoep = o.indexOf('Koek, snoep en chips'), iBeleg = o.indexOf('Ontbijt en beleg'), iSaus = o.indexOf('Soep, saus en conserven');
  const iRest = o.indexOf('Andere producten met ‘pinda’');
  ok(o.indexOf("Duyvis Pinda's") > -1 && o.indexOf("G'woon Pindas gezouten") > -1 && iRest > o.indexOf("G'woon Pindas gezouten") && iRest > o.indexOf("Duyvis Pinda's") && iSnoep === -1, 'pinda: eerst de pinda\'s zelf, zonder kopje');
  ok(iBeleg > iRest && iSaus > iBeleg && o.indexOf('Calvé Pindakaas') > iBeleg, 'pindakaas en pindasaus ingeklapt eronder, elk onder zijn eigen kopje');
  ok(/<details class="zmore zrest"><summary>/.test(mk('searchOut').innerHTML), 'ingeklapt: open je zelf');
  ok(!/data-kind|aria-pressed/.test(mk('searchOut').innerHTML), 'geen knoppen om een soort te kiezen: het gaat vanzelf');

  await type('appel');
  o = out(); console.log('APPEL:', o);
  const iFruit = o.indexOf('Groente en fruit'), iZoet = o.indexOf('Koek, snoep en chips');
  const iR = o.indexOf('Andere producten met ‘appel’');
  ok(o.indexOf('Elstar appels') > -1 && o.indexOf('Elstar appels') < iR && o.indexOf('Kanzi appels') < iR, 'appel: eerst de appels zelf');
  ok(iFruit > iR && iZoet > iR && o.indexOf('Red Band Zoete appels') > iZoet, 'Red Band (snoep) en rode kool met appel ingeklapt eronder, elk onder een eigen kopje');
  ok(iFruit < o.indexOf('Appelsap') || o.indexOf('Frisdrank, sap, koffie en thee') > -1, 'appelsap bij drinken');
  ok(o.indexOf('Elstar appels') < o.indexOf('Rode kool met appel'), 'het product zelf (appels) vóór een smaak (rode kool met appel)');

  await type('pindakaas');
  o = out();
  ok(/Calvé Pindakaas/.test(o) && !/Ontbijt en beleg/.test(o), 'maar één soort: geen kopje nodig');

  // Zoek (hele zoekopdracht): ook in groepjes
  mk('eanInput').value = 'pinda'; t.submit('eanForm'); await wait(500);
  o = out();
  ok(o.indexOf("Duyvis Pinda's") > -1 && o.indexOf('Ontbijt en beleg') > o.indexOf('Andere producten met ‘pinda’'), 'na Zoek: net zo');
})().catch((e) => { console.error(e); process.exitCode = 1; });
