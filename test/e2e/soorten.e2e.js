// Zoekresultaten vanzelf per soort (geen knoppen): snoep en fruit gescheiden, het product zelf vóór een smaak.
const setup = require('./harness');
const P = (n, p, s) => ({ n, l: 'x', p, s });
const cjb = [
  { n: 'ah', d: [P('Calvé Pindakaas', 4.99, '650 g'), P("G'woon Pindas gezouten", 0.85, '250 g'), P('Calvé Pindasaus mild', 2.49, '350 g'), P('Elstar appels', 2.99, '1,5 kg'), P('Rode kool met appel', 0.59, '340 g'), P('Appelsap', 1.99, '1 l')] },
  { n: 'jumbo', d: [P('Calvé Pindakaas', 4.79, '650 g'), P("Duyvis Pinda's", 2.34, '225 g'), P('Red Band Zoete appels', 1.69, '180 g'), P('Kanzi appels', 3.49, '1 kg')] },
  { n: 'dirk', d: [P('Calvé Pindakaas', 4.59, '650 g'), P("G'woon Pindas gezouten", 0.89, '250 g'), P('Red Band Zoete appels', 1.75, '180 g')] },
];
const routes = (u, r) => {
  if (u.includes('cdn.jsdelivr.net')) return r(JSON.parse(JSON.stringify(cjb)));
  if (u.startsWith('https://search.openfoodfacts.org/')) return r({ hits: [] });
  if (u.includes('/cgi/search.pl')) return r({ count: 0, products: [] });
  if (u.includes('prices.openfoodfacts')) return r({ items: [] });
};
(async () => {
  const t = setup({ routes, ls: { introDone: 'true' } });
  const { mk, ok, strip, fire, wait } = t;
  const type = async (v) => { mk('eanInput').value = v; fire('eanInput', 'input', {}); await wait(450); };
  const out = () => strip(mk('searchOut').innerHTML);
  await wait(30);

  await type('pinda');
  let o = out(); console.log('PINDA:', o);
  const iSnoep = o.indexOf('Koek, snoep en chips'), iBeleg = o.indexOf('Ontbijt en beleg'), iSaus = o.indexOf('Soep, saus en conserven');
  ok(iSnoep > -1 && iBeleg > iSnoep && iSaus > iBeleg, 'pinda: eerst pinda\'s (snoep en noten), dan pindakaas (beleg), dan saus');
  ok(o.indexOf("G'woon Pindas gezouten") > iSnoep && o.indexOf("G'woon Pindas gezouten") < iBeleg && o.indexOf('Calvé Pindakaas') > iBeleg, 'elk product onder zijn eigen kopje');
  ok(!/data-kind|aria-pressed/.test(mk('searchOut').innerHTML), 'geen knoppen om een soort te kiezen: het gaat vanzelf');

  await type('appel');
  o = out(); console.log('APPEL:', o);
  const iFruit = o.indexOf('Groente en fruit'), iZoet = o.indexOf('Koek, snoep en chips');
  ok(iFruit > -1 && iZoet > -1, 'appel: fruit en snoep elk een eigen kopje');
  ok(o.indexOf('Elstar appels') > iFruit && o.indexOf('Kanzi appels') > iFruit && (iZoet < iFruit || o.indexOf('Elstar appels') < iZoet), 'appels onder fruit');
  ok(o.indexOf('Red Band Zoete appels') > iZoet && (iFruit < iZoet || o.indexOf('Red Band Zoete appels') < iFruit), 'Red Band (snoep) niet bij het fruit');
  ok(iFruit < o.indexOf('Appelsap') || o.indexOf('Frisdrank, sap, koffie en thee') > -1, 'appelsap bij drinken');
  ok(o.indexOf('Elstar appels') < o.indexOf('Rode kool met appel'), 'het product zelf (appels) vóór een smaak (rode kool met appel)');

  await type('pindakaas');
  o = out();
  ok(/Calvé Pindakaas/.test(o) && !/Ontbijt en beleg/.test(o), 'maar één soort: geen kopje nodig');

  // Zoek (hele zoekopdracht): ook in groepjes
  mk('eanInput').value = 'pinda'; t.submit('eanForm'); await wait(500);
  o = out();
  ok(o.indexOf('Koek, snoep en chips') > -1 && o.indexOf('Ontbijt en beleg') > o.indexOf('Koek, snoep en chips'), 'na Zoek: ook in groepjes');
})().catch((e) => { console.error(e); process.exitCode = 1; });
