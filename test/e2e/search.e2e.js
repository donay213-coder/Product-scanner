// Zoekbalk: live supermarktresultaten tijdens het typen, Open Food Facts bij "Zoek", tikken opent het product.
const setup = require('./harness');
const fs = require('fs'), path = require('path');
const cjb = JSON.parse(fs.readFileSync(path.join(__dirname, '../fixtures/fake.json'), 'utf8'));
cjb[1].d.push({ n: 'Jumbo Pindakaas met stukjes', l: 'x', p: 2.29, s: '600 g' });
const hit = (code, name, brand, grade, extra = {}) => ({ code, product_name: name, brands: brand, quantity: '350 g', nutriscore_grade: grade, states_tags: ['en:ingredients-completed'], ...extra });
const SAL = { hits: [
  hit('5000000000001', 'Peanut butter', ['Brand UK'], 'c', { countries_tags: ['en:united-kingdom'], ingredients_analysis_tags: ['en:non-vegan'] }),
  hit('5000000000002', 'Pindakaas naturel', ['Pindaland'], 'b', { countries_tags: ['en:netherlands'], ingredients_analysis_tags: ['en:vegan'], allergens_tags: ['en:peanuts'] }),
] };
const OLD = { count: 1, products: [hit('5000000000003', 'Pindakaas oude zoekfunctie', 'Oud', 'd', { countries_tags: ['en:netherlands'] })] };
const f = { sal: 'ok', old: 'ok' };
const t = setup({
  routes: (u, r) => {
    if (u.startsWith('https://search.openfoodfacts.org/')) return f.sal === 'ok' ? r(SAL) : f.sal === '429' ? r({}, 429) : r({}, 500);
    if (u.includes('/cgi/search.pl')) return f.old === 'ok' ? r(OLD) : r({}, 429);
    if (u.includes('/api/v2/product/')) return r({ status: 1, product: { product_name: 'Pindakaas', brands: 'Calvé', quantity: '650 g' } });
    if (u.includes('prices.openfoodfacts')) return r({ items: [] });
    if (setup.isKw(u)) return r(setup.kw(cjb, u));
  },
});
const { els, ok, strip, mk, fire, click, wait, calls, submit } = t;
const html = fs.readFileSync(process.env.HTML || path.join(__dirname, '../../dist/index.html'), 'utf8');
const out = () => strip(els.searchOut.innerHTML);
const type = async (v) => { mk('eanInput').value = v; fire('eanInput', 'input', {}); await wait(900); }; // even stoppen met typen: dan vraagt de app KoopWizer
const n = (s) => calls.filter((u) => u.includes(s)).length;
(async () => {
  const inp = (html.match(/<input id="eanInput"[^>]*>/) || [''])[0];
  ok(/placeholder="Zoek een product"/.test(inp) && /aria-label="[^"]*naam of barcode"/.test(inp) && !/pattern=/.test(inp) && !/inputmode="numeric"/.test(inp), 'één zoekbalk voor naam of barcode, gewoon toetsenbord: ' + inp);
  ok(html.indexOf('id="eanForm"') < html.indexOf('id="view"'), 'zoekbalk staat boven de camera');
  // tijdens het typen: alleen lokaal
  await type('pinda');
  let o = out(); console.log('LIVE:', o);
  ok(/In de supermarkt/.test(o) && /Calvé Pindakaas/.test(o) && /vanaf € 3,09/.test(o) && /2 winkels/.test(o), 'supermarktresultaten met laagste prijs en aantal winkels');
  ok(/Jumbo Pindakaas met stukjes/.test(o) && /· Jumbo € 2,29/.test(o), 'product bij één winkel met die winkel erbij');
  ok(n('openfoodfacts.org') === 0, 'tijdens het typen geen verzoeken naar Open Food Facts');
  ok(/Druk op Zoek/.test(o), 'hint: druk op Zoek voor alle voedingsmiddelen');
  await type('p');
  ok(out() === '', 'te kort: geen resultaten');
  const asked = () => calls.filter(setup.isKw).map((u) => new URL(u).searchParams.get('q'));
  ok(asked().length > 0 && asked().length <= 4 && asked().every((q) => q === 'pinda'), 'KoopWizer pas gevraagd na het typen, niet bij één letter: ' + asked());
  mk('eanInput').value = 'chocoladevla'; fire('eanInput', 'input', {}); await wait(300);
  ok(/^Zoeken bij alle supermarkten…$/.test(out()), 'tijdens het vragen: ' + out());
  await wait(600);
  ok(/Niet gevonden bij de supermarkten\. Druk op Zoek voor alle voedingsmiddelen/.test(out()), 'niets gevonden: duidelijke melding: ' + out());
  // Zoek: Open Food Facts erbij
  mk('eanInput').value = 'pindakaas'; submit('eanForm'); await wait(450);
  o = out(); console.log('ZOEK:', o);
  ok(n('search.openfoodfacts.org') === 1 && n('/cgi/search.pl') === 0, 'één zoekopdracht bij de nieuwe zoekdienst');
  ok(/Alle voedingsmiddelen/.test(o) && /Pindakaas naturel/.test(o) && /Peanut butter/.test(o), 'Open Food Facts-resultaten');
  ok(o.indexOf('Pindakaas naturel') < o.indexOf('Peanut butter'), 'in Nederland verkochte producten eerst');
  ok(/data-code="5000000000002"/.test(els.searchOut.innerHTML) && /class="gb g-b"/.test(els.searchOut.innerHTML), 'met Nutri-Score en tikbaar');
  ok(/Prijzen vergelijken voor ‘pindakaas’/.test(o), 'regel om prijzen te vergelijken voor de zoekterm');
  ok(/Calvé Pindakaas/.test(o), 'supermarktresultaten blijven erbij');
  mk('eanInput').value = 'pindakaas'; submit('eanForm'); await wait(300);
  ok(n('search.openfoodfacts.org') === 1, 'dezelfde zoekterm opnieuw: uit het geheugen');
  // voorkeuren: vegan
  mk('prefVegan').checked = true; fire('prefVegan', 'change');
  mk('eanInput').value = 'pindakaas'; submit('eanForm'); await wait(300);
  o = out();
  ok(o.indexOf('Pindakaas naturel') < o.indexOf('Peanut butter') && /✓/.test(o) && /⚠/.test(o), 'met voorkeuren: ✓ en ⚠ bij de resultaten');
  mk('prefVegan').checked = false; fire('prefVegan', 'change');
  // tikken op een supermarktresultaat
  await type('calve pindakaas');
  const sq = (els.searchOut.innerHTML.match(/data-sq="([^"]+)"/) || [])[1];
  ok(sq === 'Calvé Pindakaas 650 g', 'resultaat bevat naam en inhoud: ' + sq);
  click('searchOut', { sq }); await wait(400);
  ok(/Jumbo/.test(strip(els.prices.innerHTML)) && /€ 3,09/.test(strip(els.best.innerHTML)), 'tikken toont de prijsvergelijking');
  ok(out() === '', 'resultaten weg na kiezen');
  // tikken op een Open Food Facts-resultaat
  mk('eanInput').value = 'pindakaas'; submit('eanForm'); await wait(300);
  click('searchOut', { code: '5000000000002' }); await wait(400);
  const opened = t.calls.filter((u) => String(u).includes('/api/v2/product/5000000000002') && !String(u).includes('fields=image_front_small_url,image_front_url')).length;
  ok(opened === 1, 'tikken opent het product via de barcode (los van het ophalen van de foto)');
  // prijzen vergelijken voor de zoekterm
  mk('eanInput').value = 'pindakaas'; submit('eanForm'); await wait(300);
  click('searchOut', { q: 'pindakaas' }); await wait(400);
  ok(/Pindakaas/.test(strip(els.prod.innerHTML)) || /pindakaas/.test(strip(els.prod.innerHTML)), 'zoekterm vergelijken werkt');
  // nieuwe zoekdienst faalt: terugvallen op de oude
  f.sal = 'fout';
  mk('eanInput').value = 'pinda pasta'; submit('eanForm'); await wait(450);
  ok(n('/cgi/search.pl') === 1 && /Pindakaas oude zoekfunctie/.test(out()), 'terugval op de oude zoekfunctie');
  const salBefore = n('search.openfoodfacts.org');
  f.sal = 'ok';
  mk('eanInput').value = 'appelstroop'; submit('eanForm'); await wait(450);
  ok(n('search.openfoodfacts.org') === salBefore && n('/cgi/search.pl') === 2, 'daarna meteen de oude zoekfunctie: geen verloren verzoek naar de nieuwe dienst');
  // limiet
  f.sal = '429'; f.old = '429';
  mk('eanInput').value = 'hagelslag'; submit('eanForm'); await wait(450);
  ok(/even druk.*over een minuut/.test(out()), 'limietmelding: ' + out().slice(-120));
  f.sal = 'ok'; f.old = 'ok';
  mk('eanInput').value = 'hagelslag'; submit('eanForm'); await wait(450);
  ok(/Pindakaas oude zoekfunctie/.test(out()), 'na de limiet opnieuw proberen werkt (mislukking niet bewaard)');
  // barcode werkt nog
  const before = n('/api/v2/product/8712100000000');
  mk('eanInput').value = '8712100000000'; submit('eanForm'); await wait(400);
  ok(n('/api/v2/product/8712100000000') === before + 1 && out() === '', 'cijfers zoeken een barcode zoals vroeger');
  await type('');
  ok(out() === '', 'leeg vak: geen resultaten');
})();
