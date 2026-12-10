// Zoeken, rustiger: geen lege fotovakjes (alleen het winkellabel), "Winkel · N winkels", links en uitleg ingeklapt
// (de zin over partnerlinks blijft zichtbaar).
const setup = require('./harness');
const P = (n, p, s) => ({ n, l: 'x', p, s });
const cjb = [
  { n: 'ah', d: [P('Elstar appels', 2.99, '1,5 kg'), P('Appelsap', 1.99, '1 l')] },
  { n: 'jumbo', d: [P('Kanzi appels', 3.49, '1 kg')] },
  { n: 'dirk', d: [P('Elstar appels', 3.05, '1,5 kg')] },
];
const routes = (u, r) => {
  if (u.includes('checkjebon')) return r(JSON.parse(JSON.stringify(cjb)));
  if (u.startsWith('https://search.openfoodfacts.org/')) return r({ hits: [] });
  if (u.includes('/cgi/search.pl')) return r({ count: 0, products: [] });
  if (u.includes('prices.openfoodfacts')) return r({ items: [] });
};
(async () => {
  const t = setup({ routes, ls: { introDone: 'true' } });
  const { mk, ok, strip, click, submit, wait } = t;
  await wait(30);
  click('tabZoek'); mk('zoekInput').value = 'appel'; submit('zoekForm'); await wait(700);
  const h = mk('zoekOut').innerHTML, o = strip(h);
  ok(!/class="noimg"/.test(h), 'geen lege fotovakjes');
  ok(/class="th no"><span class="shb/.test(h), 'zonder foto: alleen het label van de winkel');
  ok(/Albert Heijn · 2 winkels/.test(o) && !/supermarkten, goedkoopst/.test(o), '"Winkel · N winkels": ' + o.slice(0, 160));
  ok(/Kanzi appels 1 kg Jumbo · online prijs/.test(o), 'één winkel: "Jumbo · online prijs"');
  ok(/<details class="zmore"><summary>Meer winkels en links<\/summary>[\s\S]*Zoek ook op[\s\S]*<\/details>$/.test(h), 'links naar andere winkels ingeklapt onderaan');
  ok(/partnerlinks/.test(mk('zoekPartner').textContent) && !/partnerlinks/.test(mk('zoekNote').textContent), 'partnerlinks: kort en zichtbaar');
  ok(/Gezocht in: supermarkten/.test(mk('zoekNote').textContent) && mk('zoekNoteBox').hidden === false, 'uitleg waar gezocht is: in "Waar zochten we?"');
  const html = require('fs').readFileSync(process.env.HTML || require('path').join(__dirname, '../../dist/index.html'), 'utf8');
  ok(/<details class="srcinfo" id="zoekNoteBox" hidden><summary>Waar zochten we\?<\/summary><p class="mut" id="zoekNote"><\/p><\/details>/.test(html), 'uitleg ingeklapt');
})().catch((e) => { console.error(e); process.exitCode = 1; });
