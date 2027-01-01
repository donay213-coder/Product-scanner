// Testknop "Werkt alles?": controleert vanaf de telefoon of de bronnen en functies werken.
const setup = require('./harness');
const path = require('path'), fs = require('fs');
const cjb = fs.readFileSync(path.join(__dirname, '../fixtures/fake.json'), 'utf8');
const full = { product_name: 'Nutella', nutriscore_grade: 'e', categories_tags: ['en:spreads'], allergens_tags: ['en:milk'], ingredients_analysis_tags: ['en:vegetarian'], states_tags: ['en:ingredients-completed'], labels_tags: ['en:green-dot'], ingredients_tags: ['en:sugar'] };
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const lines = (t) => t.els.diagOut.innerHTML.split('</li>').map(t.strip).filter(Boolean);
const line = (t, name) => lines(t).find((l) => l.includes(name)) || '';
(async () => {
  // A. alles werkt
  const a = setup({
    scripts: 'load', navigator: { mediaDevices: { getUserMedia() {} } },
    routes: (u, r) => {
      if (u.includes('/api/v2/product/3017620422003')) return r({ status: 1, product: full });
      if (u.includes('/api/v2/search')) return r({ count: 40, products: [{ nutriscore_grade: 'a' }, { nutriscore_grade: 'b' }] });
      if (u.startsWith('https://search.openfoodfacts.org/') && /_tags:/.test(decodeURIComponent(u.split('&')[0]))) return r({ errors: [{ title: 'UnknownFieldError' }] }, 400);
      if (u.startsWith('https://search.openfoodfacts.org/') && decodeURIComponent(u).includes('categories:')) return r({ count: 40, hits: [{ nutriscore_grade: 'a' }, { nutriscore_grade: 'b' }] });
      if (u.startsWith('https://search.openfoodfacts.org/')) return r({ hits: [{ code: '1', product_name: 'Pindakaas' }, { code: '2', product_name: 'Pindakaas naturel' }] });
      if (u.startsWith('https://openlibrary.org/api/books')) return r({ 'ISBN:9780140328721': { title: 'Fantastic Mr. Fox' } });
      if (u.startsWith('https://musicbrainz.org/ws/2/release/')) return r({ releases: [{ title: '25', barcode: '602537479870', 'artist-credit': [{ name: 'Adele' }] }] });
      if (u.startsWith('https://api.upcitemdb.com/')) return r({ code: 'OK', total: 1, items: [{ title: 'Heteluchtpistool' }] });
      if (u.includes('prices.openfoodfacts')) return r({ items: [{ price: 3 }], total: 12 });
      if (u.includes('cdn.jsdelivr.net')) return r(JSON.parse(cjb));
      if (u.includes('koopwizer.com/api')) return r({ data: [{ id: '1', name: 'Pindakaas 350 g', brand: 'Calvé', offers: [{ retailer: 'jumbo', priceCents: 349, url: '', observedAt: '2027-01-01T01:00:00Z' }] }], meta: {} });
    },
  });
  ok(a.els.diagCard && a.els.diagCard.hidden === false, 'testkaart zichtbaar');
  ok(a.els.diagCopy.hidden === true, 'kopieerknop pas na een test');
  ok(/^\d{4}-\d\d-\d\d-[0-9a-f]{7}$/.test(a.els.appVersion.textContent), 'versienummer op de Over-pagina: ' + a.els.appVersion.textContent);
  a.click('diagBtn'); a.click('diagBtn'); await a.wait(700);
  const L = lines(a); console.log(L.join('\n'));
  ok(L.length === 11, '11 controles (' + L.length + ')');
  ok(/^✓ KoopWizer.*bereikbaar, 1 product voor pindakaas/.test(line(a, 'KoopWizer')), 'KoopWizer bereikbaar: ' + line(a, 'KoopWizer'));
  ok(/^✓ Boeken, muziek en meer/.test(line(a, 'Boeken, muziek')), 'extra barcodebronnen bereikbaar');
  ok(/^✓ Beveiligde verbinding/.test(line(a, 'Beveiligde verbinding')), 'https in orde');
  ok(/^✓ Opslag op dit apparaat/.test(line(a, 'Opslag')), 'opslag in orde');
  ok(/^✓ Camera/.test(line(a, 'Camera')), 'camera beschikbaar');
  ok(/^✓ Barcodelezer.*ZXing/.test(line(a, 'Barcodelezer')), 'barcodelezer geladen');
  ok(/^✓ Open Food Facts product.*Nutella gevonden, alle velden aanwezig/.test(line(a, 'Open Food Facts product')), 'productvelden in orde');
  ok(/^✓ Open Food Facts zoeken.*search\.openfoodfacts\.org.*40 producten, scorefilter werkt/.test(line(a, 'Open Food Facts zoeken')), 'zoeken en scorefilter in orde: ' + line(a, 'Open Food Facts zoeken'));
  const salQ = (u) => (u.startsWith('https://search.openfoodfacts.org/') ? new URL(u).searchParams.get('q') || '' : '');
  ok(a.calls.some((u) => salQ(u).includes('categories:"en:breakfast-cereals"') && salQ(u).includes('nutriscore_grade:(a OR b)')), 'zoekt in ontbijtgranen met score A of B (nieuwe zoekdienst)');
  ok(/^✓ Open Food Facts zoeken op naam.*search\.openfoodfacts\.org.*2 resultaten/.test(line(a, 'zoeken op naam')), 'zoeken op naam werkt: ' + line(a, 'zoeken op naam'));
  ok(/^✓ Open Prices.*12 prijzen/.test(line(a, 'Open Prices')), 'Open Prices in orde');
  const sm = line(a, 'Supermarktprijzen');
  ok(/^✓ Supermarktprijzen.*3 winkels/.test(sm) && /melk bij 3 winkels/.test(sm) && /download uitgepakt .*(B|kB|MB) \(over het netwerk gecomprimeerd, ongeveer een kwart\) in [\d,]+ s/.test(sm), 'supermarktdata met testkoppeling en downloadmeting: ' + sm);
  ok(/Alles werkt/.test(a.strip(a.els.diagSum.innerHTML)), 'samenvatting: alles werkt');
  ok(a.calls.filter((u) => salQ(u).includes('categories:')).length === 1 && !a.calls.some((u) => u.includes('/api/v2/search')) && a.calls.filter((u) => u.includes('/api/v2/product/')).length === 1, 'dubbel klikken: één zoekopdracht en één productopvraging; oude zoekfunctie niet nodig');
  ok(a.els.diagCopy.hidden === false, 'kopieerknop zichtbaar na de test');
  a.click('diagCopy'); await a.wait(50);
  const c = a.state.copied || '';
  ok(/^Prijsscanner test .* \(versie \d{4}-\d\d-\d\d/.test(c) && /✓ Open Food Facts product/.test(c) && /Apparaat: TestBrowser/.test(c), 'resultaat gekopieerd met versie en apparaat');
  // C. nieuwe zoekdienst weigert (zoals 'Load failed' op de iPhone), de oude werkt
  const c2 = setup({
    scripts: 'load', navigator: { mediaDevices: { getUserMedia() {} } },
    routes: (u, r) => {
      if (u.includes('/api/v2/product/3017620422003')) return r({ status: 1, product: full });
      if (u.startsWith('https://search.openfoodfacts.org/') && decodeURIComponent(u).includes('categories:')) throw new TypeError('Load failed');
      if (u.includes('/api/v2/search')) return r({ count: 40, products: [{ nutriscore_grade: 'a' }, { nutriscore_grade: 'b' }] });
      if (u.startsWith('https://search.openfoodfacts.org/')) return r({ hits: [{ code: '1', product_name: 'Pindakaas' }] });
      if (u.includes('prices.openfoodfacts')) return r({ items: [], total: 0 });
      if (u.includes('cdn.jsdelivr.net')) return r(JSON.parse(cjb));
    },
  });
  c2.click('diagBtn'); await c2.wait(700);
  const zl = line(c2, 'Open Food Facts zoeken');
  ok(/^✓ Open Food Facts zoeken.*werkt via de oude zoekfunctie.*40 producten/.test(zl) && /search\.openfoodfacts\.org: niet bereikbaar/.test(zl), 'terugval op de oude zoekfunctie, met reden: ' + zl);
  // B. veel gaat mis
  const b = setup({
    scripts: 'fail', location: { protocol: 'http:' },
    routes: (u, r) => {
      if (u.includes('/api/v2/product/')) { const p = { ...full }; delete p.allergens_tags; return r({ status: 1, product: p }); }
      if (u.includes('/api/v2/search')) return r({}, 429);
      if (u.includes('prices.openfoodfacts')) return r({}, 500);
      if (u.includes('cdn.jsdelivr.net')) return r({}, 503);
    },
  });
  b.click('diagBtn'); await b.wait(700);
  console.log(lines(b).join('\n'));
  ok(/^✗ Beveiligde verbinding.*https/.test(line(b, 'Beveiligde verbinding')), 'geen https: probleem met uitleg');
  ok(/^✗ Camera/.test(line(b, 'Camera')), 'geen camera: probleem');
  ok(/^✗ Barcodelezer.*kon niet laden/.test(line(b, 'Barcodelezer')), 'barcodelezer laadt niet');
  ok(/^! Open Food Facts product.*velden ontbreken: allergens_tags/.test(line(b, 'Open Food Facts product')), 'ontbrekend veld genoemd');
  ok(/^! Open Food Facts zoeken.*limiet/.test(line(b, 'Open Food Facts zoeken')), 'limiet bij zoeken');
  ok(/^✗ Open Prices.*fout 500/.test(line(b, 'Open Prices')), 'Open Prices fout 500');
  ok(/^✗ Supermarktprijzen/.test(line(b, 'Supermarktprijzen')), 'supermarktdata niet bereikbaar');
  ok(/^✗ Open Food Facts zoeken op naam/.test(line(b, 'zoeken op naam')), 'zoeken op naam: probleem');
  ok(/^✗ Boeken, muziek en meer.*Open Library: fout 404.*MusicBrainz: fout 404/.test(line(b, 'Boeken, muziek')), 'extra barcodebronnen allemaal stuk: ' + line(b, 'Boeken, muziek'));
  ok(/8 problemen, 2 waarschuwingen/.test(b.strip(b.els.diagSum.innerHTML)), 'samenvatting: ' + b.strip(b.els.diagSum.innerHTML));
  // C. nieuwe zoekdienst faalt, oude werkt: reden in het resultaat
  const sc = setup({
    scripts: 'load', navigator: { mediaDevices: { getUserMedia() {} } },
    routes: (u, r) => {
      if (u.startsWith('https://search.openfoodfacts.org/')) return r({}, 503);
      if (u.includes('/cgi/search.pl')) return r({ count: 1, products: [{ code: '7', product_name: 'Pindakaas' }] });
      if (u.includes('/api/v2/product/')) return r({ status: 1, product: full });
      if (u.includes('/api/v2/search')) return r({ count: 2, products: [{ nutriscore_grade: 'a' }] });
      if (u.includes('prices.openfoodfacts')) return r({ items: [], total: 0 });
      if (u.includes('cdn.jsdelivr.net')) return r(JSON.parse(cjb));
    },
  });
  sc.click('diagBtn'); await sc.wait(700);
  const zn = line(sc, 'zoeken op naam');
  ok(/^✓ Open Food Facts zoeken op naam.*werkt via de oude zoekfunctie, 1 resultaat voor pindakaas \(search\.openfoodfacts\.org: fout 503\)/.test(zn), 'reden waarom de nieuwe zoekdienst niet werkt: ' + zn);
})();
