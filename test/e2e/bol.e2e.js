// bol live via de eigen bol-server: prijs bij scannen, producten bij zoeken (pas na "Zoek"), testrapport.
const setup = require('./harness');
const BOL = 'https://bol.test/';
const KOEL = { found: true, ean: '8806094955121', name: 'Samsung RB34C600ESA koelkast', price: 629, url: 'https://partner.bol.com/click/click?p=2&t=url&s=1&f=TXL&url=https%3A%2F%2Fwww.bol.com%2Fnl%2Fnl%2Fp%2Fk%2F1%2F&name=k', img: 'https://media.s-bol.com/k.jpg' };
const FIETS = { ean: '8715017004563', name: 'Schwalbe Marathon buitenband 28 inch', price: 34.95, url: 'https://partner.bol.com/click/click?p=2&t=url&s=1&f=TXL&url=https%3A%2F%2Fwww.bol.com%2Fnl%2Fnl%2Fp%2Ff%2F2%2F&name=f', img: '' };
const CAT = { v: 1, updated: '2026-12-01T21:05:00Z', shard: 2000, shops: ['Coolblue'], items: [['Samsung RB34C600ESA koelkast', 64900, 0, '8806094955121']] };
const cjb = [{ n: 'plus', d: [{ n: 'Coca-Cola Original taste', l: 'p1', p: 0.89, s: 'Per 330 ml' }] }];
const mk = ({ bol = BOL, bolDown = false, status = { ok: true, partnerlink: true } } = {}) => setup({
  scripts: 'load',
  extra: { CATALOG_BASE: 'https://cat.test/', ...(bol ? { BOL_BASE: bol } : {}) },
  routes: (u, r) => {
    if (u.startsWith(BOL)) {
      if (bolDown) return r({ error: 'bol geeft geen antwoord' }, 502);
      if (u === BOL + 'status') return r(status);
      if (u === BOL + 'ean/8806094955121') return r(KOEL);
      if (u === BOL + 'ean/8715017004563') return r({ found: true, ...FIETS });
      if (u === BOL + 'ean/8715017009999') return r({ found: true, ...FIETS, ean: '8715017009999', price: 24.95, was: 34.95 });
      if (u.startsWith(BOL + 'ean/')) return r({ found: false }, 404);
      if (u.startsWith(BOL + 'zoek?q=')) return r({ items: /koelkast/.test(u) ? [KOEL] : /buitenband/.test(u) ? [FIETS] : [] });
    }
    if (u === 'https://cat.test/catalog.json') return r(JSON.parse(JSON.stringify(CAT)));
    if (u === 'https://cat.test/links/0.json') return r(['https://aff.test/cb-koelkast']);
    if (u.includes('/api/v2/product/')) return r({ status: 0 });
    if (u.includes('prices.openfoodfacts')) return r({ items: [] });
    if (u.includes('cdn.jsdelivr.net')) return r(JSON.parse(JSON.stringify(cjb)));
    if (u.startsWith('https://search.openfoodfacts.org/')) return r({ hits: [] });
  },
});
(async () => {
  // 1. scannen: bol-prijs naast de catalogus, goedkoopste eerst, partnerlink
  const t = mk();
  await t.scan('8806094955121'); await t.wait(400);
  const p = t.strip(t.mk('prices').innerHTML);
  t.ok(t.calls.includes(BOL + 'ean/8806094955121'), 'vraagt bol op barcode');
  t.ok(/bol .*€ 629,00/.test(p) && /Coolblue .*€ 649,00/.test(p) && p.indexOf('bol') < p.indexOf('Coolblue'), 'bol en Coolblue, goedkoopste eerst: ' + p.slice(0, 160));
  t.ok(/Hier het goedkoopst bol/.test(t.strip(t.mk('best').innerHTML)), 'geel antwoord: bol');
  t.ok(/href="https:\/\/partner\.bol\.com\/click\/click\?[^"]*"[^>]*rel="sponsored noopener"/.test(t.mk('prices').innerHTML), 'partnerlink van bol met rel="sponsored"');
  t.ok(/bol/.test(t.mk('pricesNote').textContent) && /partnerlinks/.test(t.mk('pricesNote').textContent), 'bronvermelding noemt bol: ' + t.mk('pricesNote').textContent);
  // 2. product dat alleen bol kent: naam en prijs uit bol
  const u = mk();
  await u.scan('8715017004563'); await u.wait(400);
  u.ok(/Schwalbe Marathon buitenband 28 inch/.test(u.strip(u.mk('prod').innerHTML)), 'productnaam uit bol: ' + u.strip(u.mk('prod').innerHTML).slice(0, 80));
  u.ok(/bol .*€ 34,95/.test(u.strip(u.mk('prices').innerHTML)), 'prijs van bol');
  // 3. typen zoekt niet bij bol; pas op Zoek
  t.mk('eanInput').value = 'buitenband'; t.fire('eanInput', 'input'); await t.wait(500);
  t.ok(!t.calls.some((c) => c.startsWith(BOL + 'zoek')), 'tijdens typen niets naar bol');
  t.submit('eanForm'); await t.wait(500);
  const s = t.strip(t.mk('searchOut').innerHTML);
  t.ok(t.calls.includes(BOL + 'zoek?q=buitenband'), 'na Zoek één vraag aan bol');
  t.ok(/In webshops/.test(s) && /Schwalbe Marathon buitenband 28 inch/.test(s) && /€ 34,95 · bol/.test(s), 'fietsband van bol in de zoekresultaten: ' + s.slice(0, 220));
  t.ok(/data-code="8715017004563"/.test(t.mk('searchOut').innerHTML), 'tik opent het product op barcode');
  // zelfde product in catalogus en bij bol: één regel, 2 winkels
  t.mk('eanInput').value = 'koelkast'; t.submit('eanForm'); await t.wait(500);
  const s2 = t.strip(t.mk('searchOut').innerHTML);
  t.ok((s2.match(/Samsung RB34C600ESA koelkast/g) || []).length === 1 && /vanaf € 629,00/.test(s2) && /2 winkels/.test(s2), 'samengevoegd: ' + s2.slice(0, 200));
  // 4. bol stuk: rest werkt, melding in de bronnen
  const d = mk({ bolDown: true });
  await d.scan('8806094955121'); await d.wait(400);
  d.ok(/Coolblue .*€ 649,00/.test(d.strip(d.mk('prices').innerHTML)) && !/bol .*€/.test(d.strip(d.mk('prices').innerHTML)), 'zonder bol gewoon de andere prijzen');
  d.ok(/bol niet bereikbaar/.test(d.mk('pricesNote').textContent), 'melding bol niet bereikbaar: ' + d.mk('pricesNote').textContent);
  // 5. zonder bol-adres: geen enkel verzoek
  const z = mk({ bol: '' });
  await z.scan('8806094955121'); await z.wait(300);
  z.mk('eanInput').value = 'koelkast'; z.submit('eanForm'); await z.wait(400);
  z.ok(!z.calls.some((c) => c.startsWith(BOL)), 'zonder bol-adres niets naar bol');
  // 6. testrapport
  const g = mk();
  g.click('diagBtn'); await g.wait(900);
  const line = g.els.diagOut.innerHTML.split('</li>').map(g.strip).find((l) => /bol/.test(l)) || '';
  g.ok(/^✓ bol.*verbonden.*partnerlinks aan/.test(line), 'testrapport: bol verbonden: ' + line);
  const b = mk({ status: { ok: false, error: 'inloggen bij bol mislukt: controleer BOL_CLIENT_ID en BOL_CLIENT_SECRET' } });
  b.click('diagBtn'); await b.wait(900);
  const bl = b.els.diagOut.innerHTML.split('</li>').map(b.strip).find((l) => /bol/.test(l)) || '';
  b.ok(/^✗ bol.*inloggen bij bol mislukt/.test(bl), 'testrapport: bol inloggen mislukt: ' + bl);
  const n = mk({ status: { ok: true, partnerlink: false } });
  n.click('diagBtn'); await n.wait(900);
  const nl = n.els.diagOut.innerHTML.split('</li>').map(n.strip).find((l) => /bol/.test(l)) || '';
  n.ok(/^! bol.*geen partnerlink/.test(nl), 'testrapport: waarschuwing zonder partnerlink: ' + nl);
  // 7. aanbieding bij bol: doorgestreepte prijs als "van", label aanbieding
  const a = mk();
  await a.scan('8715017009999'); await a.wait(400);
  const ap = a.strip(a.mk('prices').innerHTML);
  a.ok(/bol.*aanbieding.*van € 34,95.*€ 24,95/.test(ap), 'bol-aanbieding met van-prijs: ' + ap.slice(0, 200));
  a.ok(!/van €/.test(t.strip(t.mk('prices').innerHTML)), 'zonder doorgestreepte prijs geen van-prijs');
})();
