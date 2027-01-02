// Actuele webshopprijzen uit de dagelijkse catalogus (partnerprogramma's): op barcode, op naam en in het zoeken.
const setup = require('./harness');
const CAT = { v: 1, updated: '2026-11-21T04:17:00Z', shard: 2, shops: ['Coolblue', 'Praxis', 'bol'], items: [
  ['Samsung RB34C600ESA koelkast', 64900, 0, '8806094955121'],
  ['Soehnle Style Sense Comfort 400 personenweegschaal', 3499, 0, '4006501634006'],
  ['Bosch accuboormachine GSR 18V-21', 12900, 1, '3165140123456'],
  ['Cement 25 kg', 649, 1, '8712345678906'],
  ['Samsung RB34C600ESA koelkast zilver', 62900, 2, '8806094955121'],
] };
const LINKS = [['https://aff.test/cb-koelkast', 'https://aff.test/cb-weeg'], ['https://aff.test/px-bosch', 'https://aff.test/px-cement'], ['https://aff.test/bol-koelkast']];
const cjb = [{ n: 'plus', d: [{ n: 'Coca-Cola Original taste', l: 'p1', p: 0.89, s: 'Per 330 ml' }, ...Array.from({ length: 8 }, (_, i) => ({ n: 'Keukenweegschaal ' + i, l: 'w' + i, p: 2 + i, s: 'per stuk' }))] }];
const mk = (base) => setup({
  extra: base ? { CATALOG_BASE: base } : {},
  routes: (u, r) => {
    if (u === 'https://cat.test/catalog.json') return r(JSON.parse(JSON.stringify(CAT)));
    const m = u.match(/^https:\/\/cat\.test\/links\/(\d+)\.json$/); if (m) return r(LINKS[+m[1]]);
    if (u.includes('/api/v2/product/')) return r({ status: 0 });
    if (u.includes('prices.openfoodfacts')) return r({ items: [] });
    if (setup.isKw(u)) return r(setup.kw(cjb, u));
  },
});
(async () => {
  const t = mk('https://cat.test/');
  await t.scan('8806094955121'); await t.wait(400);
  const p = t.strip(t.mk('prices').innerHTML);
  t.ok(/Samsung RB34C600ESA koelkast/.test(t.strip(t.mk('prod').innerHTML)), 'productnaam uit de catalogus (onbekend bij Open Food Facts)');
  t.ok(/bol .*€ 629,00/.test(p) && /Coolblue .*€ 649,00/.test(p) && p.indexOf('bol') < p.indexOf('Coolblue'), 'webshopprijzen op barcode, goedkoopste eerst: ' + p.slice(0, 160));
  t.ok(/bol is het goedkoopst/.test(t.strip(t.mk('best').innerHTML)), 'geel antwoord: bol');
  t.ok(/href="https:\/\/aff\.test\/bol-koelkast"[^>]*rel="sponsored noopener"/.test(t.row(t.addIdx('bol'))), 'partnerlink met rel="sponsored"');
  t.ok(/Webshops/.test(t.mk('pricesNote').textContent) && /partnerlinks/.test(t.mk('pricesNote').textContent), 'bronvermelding noemt webshops en partnerlinks: ' + t.mk('pricesNote').textContent);
  // zoeken op naam
  t.mk('eanInput').value = 'koelkast'; t.fire('eanInput', 'input'); await t.wait(500);
  const s = t.strip(t.mk('searchOut').innerHTML);
  t.ok(/In webshops/.test(s) && /Samsung RB34C600ESA koelkast/.test(s) && /vanaf € 629,00/.test(s) && /2 winkels/.test(s), 'zoeken op naam toont webshopproducten: ' + s.slice(0, 200));
  t.ok(/data-code="8806094955121"/.test(t.mk('searchOut').innerHTML), 'tik opent het product op barcode');
  // veel supermarktresultaten: webshops moeten toch in beeld blijven
  t.mk('eanInput').value = 'weegschaal'; t.fire('eanInput', 'input'); await t.wait(900);
  const h = t.mk('searchOut').innerHTML, cut = h.indexOf('In webshops');
  const nSuper = (h.slice(0, cut).replace(/<details[\s\S]*?<\/details>/g, '').match(/class="sr( wt)?"/g) || []).length;
  t.ok(cut > 0 && nSuper > 0 && nSuper <= 5, `met webshopresultaten hooguit 5 uit de supermarkt (nu ${nSuper})`);
  // gereedschap op naam (zonder barcode in de catalogus bij een winkel) via de zoekbalk
  await t.scan('3165140123456'); await t.wait(400);
  t.ok(/Praxis .*€ 129,00/.test(t.strip(t.mk('prices').innerHTML)), 'boormachine bij Praxis');
  // zonder catalogus: niets extra en geen verzoek
  const z = mk('');
  await z.scan('8806094955121'); await z.wait(300);
  z.ok(!z.calls.some((u) => u.includes('cat.test')) && !/Webshop/.test(z.strip(z.mk('prices').innerHTML)), 'zonder catalogus geen webshopverzoek');
})();
