// Slimmer zoeken in de app: tikfout verbeterd met melding en "toch op eigen woord", synoniemen, en ook in het tabblad Zoeken.
const setup = require('./harness');
const P = (n, p, s) => ({ n, l: n, p, s });
const cjb = [
  { n: 'ah', d: [P('Calvé Pindakaas', 3.19, '650 g'), P('AH Pindakaas naturel', 2.19, '600 g'), P('Page Toiletpapier', 4.99, '8 rollen')] },
  { n: 'jumbo', d: [P('Calvé Pindakaas', 3.09, '650 g'), P('Jumbo Pindakaas', 1.99, '600 g'), P('Pindakaas met stukjes', 2.29, '600 g'), P('Edet wc-papier', 5.49, '9 rollen')] },
];
const mkT = () => setup({
  extra: { BOL_BASE: 'https://srv.test/' },
  routes: (u, r) => {
    if (u.includes('cdn.jsdelivr.net')) return r(JSON.parse(JSON.stringify(cjb)));
    if (u.startsWith('https://srv.test/ebay?')) return r({ items: [], markets: ['NL'], errors: [] });
    if (u.startsWith('https://srv.test/zoek?')) return r({ items: [] });
    if (u.startsWith('https://search.openfoodfacts.org/')) return r({ hits: [] });
  },
});
(async () => {
  const t = mkT();
  const { ok, strip, mk, click, fire, submit, wait, calls } = t;
  mk('eanInput').value = 'pindkaas'; fire('eanInput', 'input'); await wait(600);
  let h = mk('searchOut').innerHTML, s = strip(h);
  ok(/Calvé Pindakaas/.test(s) && /Jumbo Pindakaas/.test(s), 'tikfout "pindkaas": toch pindakaas gevonden');
  ok(/Gezocht op ‘pindakaas’/.test(s), 'melding: gezocht op pindakaas');
  ok(/data-exact="pindkaas"/.test(h), 'knop: toch zoeken op "pindkaas"');
  click('searchOut', { exact: 'pindkaas' }); await wait(400);
  s = strip(mk('searchOut').innerHTML);
  ok(!/Gezocht op/.test(s) && !/Calvé/.test(s), 'op eigen woord: geen verbetering');
  mk('eanInput').value = 'wc papier'; fire('eanInput', 'input'); await wait(600);
  s = strip(mk('searchOut').innerHTML);
  ok(/Page Toiletpapier/.test(s) && /Edet wc-papier/.test(s) && !/Gezocht op/.test(s), 'synoniem: wc papier vindt toiletpapier, zonder melding');

  click('tabZoek'); mk('zoekInput').value = 'pindkaas'; submit('zoekForm'); await wait(700);
  h = mk('zoekOut').innerHTML; s = strip(h);
  ok(/Gezocht op ‘pindakaas’/.test(s) && /Jumbo Pindakaas/.test(s), 'tabblad Zoeken: ook verbeterd, met melding');
  ok(calls.some((u) => String(u).startsWith('https://srv.test/ebay?q=pindakaas')), 'eBay met het verbeterde woord');
  ok(/data-zexact="pindkaas"/.test(h), 'en de knop om toch op het eigen woord te zoeken');
  click('zoekOut', { zexact: 'pindkaas' }); await wait(700);
  ok(calls.some((u) => String(u).startsWith('https://srv.test/ebay?q=pindkaas&') || String(u) === 'https://srv.test/ebay?q=pindkaas'), 'toch op eigen woord: eBay met "pindkaas"');
})();
