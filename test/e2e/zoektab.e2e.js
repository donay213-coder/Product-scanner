// Tabblad Zoeken, eenvoudig (standaard): geen Alles/Nieuw/Tweedehands/Buitenland en geen tweedehandslinks in beeld;
// supermarkt vanzelf per soort. De volledige versie zit nog in de app (bewaarde instelling zoekAlles) en werkt nog.
const setup = require('./harness');
const P = (n, p, s) => ({ n, l: 'x', p, s });
const cjb = [
  { n: 'ah', d: [P('Elstar appels', 2.99, '1,5 kg'), P('Rode kool met appel', 0.59, '340 g'), P('Appelsap', 1.99, '1 l'), P('Liga Evergreen appel', 2.6, '250 g')] },
  { n: 'jumbo', d: [P('Kanzi appels', 3.49, '1 kg'), P('Red Band Zoete appels', 1.69, '180 g'), P('Liga Evergreen appel', 2.65, '250 g')] },
  { n: 'dirk', d: [P('Red Band Zoete appels', 1.75, '180 g'), P('Elstar appels', 3.05, '1,5 kg')] },
];
const routes = (u, r) => {
  if (u.includes('checkjebon')) return r(JSON.parse(JSON.stringify(cjb)));
  if (u.startsWith('https://search.openfoodfacts.org/')) return r({ hits: [] });
  if (u.includes('/cgi/search.pl')) return r({ count: 0, products: [] });
  if (u.includes('prices.openfoodfacts')) return r({ items: [] });
};
const zoek = async (t, q) => { t.click('tabZoek'); t.mk('zoekInput').value = q; t.submit('zoekForm'); await t.wait(700); return t.strip(t.mk('zoekOut').innerHTML); };
(async () => {
  const t = setup({ routes, ls: { introDone: 'true' } });
  await t.wait(30);
  const o = await zoek(t, 'appel'); console.log('EENVOUDIG:', o);
  t.ok(t.mk('zoekFilter').hidden === true, 'knoppen Alles/Nieuw/Tweedehands/Buitenland uit beeld');
  t.ok(!/Nieuw in Nederland|Tweedehands|Buitenland/.test(o), 'geen stukken Nieuw, Tweedehands of Buitenland');
  const iS = o.indexOf('In de supermarkt'), iF = o.indexOf('Groente en fruit'), iK = o.indexOf('Koek, snoep en chips');
  t.ok(iS > -1 && iF > iS && iK > iF, 'supermarkt vanzelf per soort: eerst fruit, snoep apart');
  t.ok(o.indexOf('Elstar appels') > iF && o.indexOf('Elstar appels') < iK && o.indexOf('Red Band Zoete appels') > iK, 'appels bij fruit, Red Band bij snoep');
  t.ok(/Albert Heijn · 2 winkels/.test(o), 'per product waar het goedkoopst is en in hoeveel winkels ("Albert Heijn · 2 winkels")');
  const ook = o.slice(o.indexOf('Zoek ook op'));
  t.ok(/Amazon\.nl/.test(ook) && /Google Shopping/.test(ook) && /bol/.test(ook) && /Coolblue/.test(ook), 'links naar Amazon, Google Shopping, bol en Coolblue blijven');
  t.ok(!/Marktplaats|2dehands|eBay/.test(ook), 'links naar tweedehandssites tijdelijk uit beeld: ' + ook.slice(0, 120));
  const sq = (t.mk('zoekOut').innerHTML.match(/data-sq="(Elstar[^"]*)"/) || [])[1];
  t.click('zoekOut', { sq }); await t.wait(400);
  t.ok(t.mk('scanView').hidden === false && t.mk('backRes').hidden === false, 'tik op een product: prijzen, met terug naar de resultaten');

  // de volledige versie bestaat nog (bewaarde instelling), voor als hij terug moet
  const v = setup({ routes, ls: { introDone: 'true', zoekAlles: 'true' } });
  await v.wait(30);
  const f = await zoek(v, 'appel');
  v.ok(v.mk('zoekFilter').hidden !== true && /Nieuw in Nederland/.test(f) && /Marktplaats/.test(f), 'volledige versie werkt nog als hij aan staat');
})().catch((e) => { console.error(e); process.exitCode = 1; });
