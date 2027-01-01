// Los of aan elkaar getypt is hetzelfde: "Redbull" is Red Bull. Eerst stond er "Niet gevonden bij de supermarkten".
const setup = require('./harness');
const P = (n, p, s) => ({ n, l: 'x', p, s });
const cjb = [
  { n: 'ah', d: [P('Red Bull Energy drink', 1.79, '250 ml'), P('Coca-Cola Zero sugar', 2.49, '1,5 l'), P('Kitkat Melkchocoladereep', 1.19, '41 g'), P('Red Band Winegums', 1.99, '180 g')] },
  { n: 'dirk', d: [P('Red Bull Energy drink', 1.59, '250 ml'), P('Kattenvoer kitten met kip', 2.99, '800 g'), P("Ben & Jerry's IJs Cookie Dough", 5.99, '465 ml')] },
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
  await wait(30);
  const typ = async (v) => { mk('eanInput').value = v; fire('eanInput', 'input', {}); await wait(900); return strip(mk('searchOut').innerHTML); };
  const want = [['Redbull', /Red Bull Energy drink/, /Winegums/], ['cocacola', /Coca-Cola Zero/, /Red Bull/], ['kit kat', /Kitkat Melkchocoladereep/, /Kattenvoer/], ['benjerrys', /Ben & Jerry|Ben &amp; Jerry/, /Kitkat/]];
  for (const [q, yes, no] of want) {
    const o = await typ(q); console.log(q, '→', o.slice(0, 200));
    ok(yes.test(o) && !no.test(o) && !/Niet gevonden/.test(o), `typen: ${q}`);
  }
  for (const [q, yes, no] of want) {
    t.click('zoekMore'); mk('zoekInput').value = q; t.submit('zoekForm'); await wait(900);
    const o = strip(mk('zoekOut').innerHTML);
    ok(yes.test(o) && !no.test(o) && !/Gezocht op/.test(o), `tabblad Zoeken: ${q}, zonder melding`);
  }
})().catch((e) => { console.error(e); process.exitCode = 1; });
