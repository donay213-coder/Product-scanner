// Verder zoeken: de zoekbalk staat ook op het productscherm, "‹ N resultaten" brengt je terug naar dezelfde lijst
// (met "net bekeken"), en typen op het productscherm toont meteen resultaten over het product heen.
const setup = require('./harness');
const fs = require('fs'), path = require('path');
const cjb = JSON.parse(fs.readFileSync(path.join(__dirname, '../fixtures/fake.json'), 'utf8'));
const routes = (u, r) => {
  if (u.startsWith('https://search.openfoodfacts.org/')) return r({ hits: [{ code: '5000000000002', product_name: 'Pindakaas naturel', brands: ['Pindaland'], quantity: '350 g', countries_tags: ['en:netherlands'] }] });
  if (u.includes('/api/v2/product/')) return r({ status: 1, product: { product_name: 'Pindakaas', brands: 'Calvé', quantity: '650 g' } });
  if (u.includes('prices.openfoodfacts')) return r({ items: [] });
  if (u.includes('cdn.jsdelivr.net')) return r(JSON.parse(JSON.stringify(cjb)));
};
const html = fs.readFileSync(process.env.HTML || path.join(__dirname, '../../dist/index.html'), 'utf8');
(async () => {
  const t = setup({ routes, ls: { introDone: 'true' } });
  const { mk, ok, strip, click, fire, wait } = t;
  const type = async (v) => { mk('eanInput').value = v; fire('eanInput', 'input', {}); await wait(450); };
  await wait(30);

  // 1. Scherm 4: na een scan staat de zoekbalk er leeg, de knop heet "Scannen"
  ok(html.indexOf('id="eanForm"') < html.indexOf('<section id="scanBox">'), 'zoekbalk staat boven het camerablok (blijft zichtbaar als de camera inklapt)');
  ok(!/id="searchAgain"/.test(html), 'geen los vergrootglas meer: het veld is er zelf');
  await t.scan('8712100000000');
  ok(mk('result').hidden === false && mk('scanBox').hidden === true, 'na een scan: product, camera ingeklapt');
  ok(mk('eanInput').value === '' && mk('eanInput').placeholder === 'Zoek een ander product', 'veld leeg met "Zoek een ander product": ' + JSON.stringify([mk('eanInput').value, mk('eanInput').placeholder]));
  ok(mk('backBar').hidden === false && mk('newScan').hidden === false && mk('backRes').hidden === true, 'knop "Scannen", geen terug naar resultaten');
  ok(/<span class="vh">Scannen<\/span><\/button>/.test((html.match(/<button[^>]*id="newScan"[\s\S]*?<\/button>/) || [''])[0]), 'de knop heet "Scannen" (voor schermlezers; te zien is een pijl)');
  // kruisje: alleen met tekst, maakt leeg
  ok(mk('eanClear').hidden === true, 'leeg veld: geen kruisje');
  await type('pinda');
  ok(mk('eanClear').hidden === false, 'met tekst: kruisje');
  click('eanClear'); await wait(10);
  ok(mk('eanInput').value === '' && mk('searchOut').innerHTML === '' && mk('eanClear').hidden === true, 'kruisje: veld en resultaten leeg');
  // terug naar scannen
  click('newScan'); await wait(10);
  ok(mk('scanBox').hidden === false && mk('result').hidden === true && mk('eanInput').placeholder === 'Zoek product of barcode', 'Scannen: camera terug, gewone tekst in het veld');

  // 2. Scherm 1 → 2: na een tik op een zoekresultaat "‹ N resultaten"; terug = dezelfde lijst, net bekeken gemarkeerd
  await type('pinda');
  const lijst = mk('searchOut').innerHTML, n = (lijst.match(/class="sr wt/g) || []).length;
  const sq = (lijst.match(/data-sq="([^"]+)"/) || [])[1];
  ok(n > 0 && !!sq, 'zoekresultaten voor "pinda": ' + n);
  click('searchOut', { sq }); await wait(400);
  ok(mk('result').hidden === false && mk('backRes').hidden === false && mk('newScan').hidden === true, 'product open, knop terug naar de resultaten');
  const lab = (k) => (k === 1 ? '1 resultaat' : k + ' resultaten');
  ok(strip(mk('backRes').innerHTML) === lab(n), 'knop: "' + lab(n) + '": ' + strip(mk('backRes').innerHTML));
  ok(mk('eanInput').value === 'pinda', 'zoekwoord staat nog in het veld');
  ok(mk('nameForm').hidden === true && !/Typ hieronder de naam/.test(strip(mk('prod').innerHTML)) && mk('fixName').hidden === false, 'op naam geopend met prijzen: geen tweede zoekveld, wel "Verkeerd product?": ' + strip(mk('prod').innerHTML));
  click('backRes'); await wait(10);
  let terug = mk('searchOut').innerHTML;
  ok(mk('result').hidden === true && mk('scanBox').hidden === false && mk('backBar').hidden === true, 'terug: geen product meer, zoekscherm');
  ok(mk('eanInput').value === 'pinda' && (terug.match(/class="sr wt/g) || []).length === n, 'dezelfde lijst met hetzelfde zoekwoord');
  ok((terug.match(/ seen"/g) || []).length === 1 && new RegExp('class="sr wt seen" data-sq="' + sq.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '"').test(terug) && /net bekeken/.test(strip(terug)), 'net bekeken product gemarkeerd');
  // doorklikken op het productscherm (Bekijk) houdt de weg terug; een scan niet
  click('searchOut', { sq }); await wait(400);
  click('others', { oq: 'Calvé Pindakaas 350 g' }); await wait(400);
  ok(mk('backRes').hidden === false && mk('eanInput').value === 'pinda', 'na Bekijk (andere variant): nog steeds terug naar de resultaten');
  await t.scan('8712100000000');
  ok(mk('backRes').hidden === true && mk('newScan').hidden === false && mk('eanInput').value === '', 'na een scan: weer "Scannen", veld leeg');
  // Zoek (Open Food Facts): ook een rij met alleen een barcode wordt gemarkeerd
  mk('eanInput').value = 'pindakaas'; t.submit('eanForm'); await wait(450);
  ok(/data-code="5000000000002"/.test(mk('searchOut').innerHTML), 'Open Food Facts-resultaat in de lijst');
  click('searchOut', { code: '5000000000002' }); await wait(400);
  ok(mk('backRes').hidden === false && mk('eanInput').value === 'pindakaas', 'Open Food Facts-resultaat: terug naar resultaten');
  click('backRes'); await wait(10);
  ok(/class="sr wt seen" data-code="5000000000002"/.test(mk('searchOut').innerHTML), 'en dat resultaat is gemarkeerd');

  // 3. Scherm 3: op het productscherm meteen iets nieuws typen
  await t.scan('8712100000000');
  await type('melk');
  ok(/data-sq=/.test(mk('searchOut').innerHTML) && mk('result').hidden === false, 'typen op het productscherm: resultaten, product blijft eronder staan');
  fire('result', 'click', { target: { dataset: {}, closest: () => null } }); await wait(10);
  ok(mk('searchOut').innerHTML === '' && mk('eanInput').value === 'melk', 'tik op het product: lijst dicht, zoekwoord blijft');
  await type('melk');
  const msq = (mk('searchOut').innerHTML.match(/data-sq="([^"]+)"/) || [])[1];
  click('searchOut', { sq: msq }); await wait(400);
  ok(mk('backRes').hidden === false && mk('eanInput').value === 'melk' && /melk/i.test(strip(mk('prod').innerHTML)), 'gekozen: nieuw product, terug gaat naar de resultaten voor "melk"');
  mk('eanInput').value = '8712100000000'; t.submit('eanForm'); await wait(400);
  ok(mk('backRes').hidden === true && mk('eanInput').value === '', 'barcode getypt op het productscherm: dat product, weer "Scannen"');

  // tabblad Zoeken: terug naar dat tabblad, met de lijst en het net bekeken product
  const z = setup({ routes, ls: { introDone: 'true' } });
  await z.wait(30);
  z.click('tabZoek'); z.mk('zoekInput').value = 'pindakaas'; z.submit('zoekForm'); await z.wait(700);
  const zl = z.mk('zoekOut').innerHTML, zsq = (zl.match(/data-sq="([^"]+)"/) || [])[1], zn = (zl.match(/class="sr wt/g) || []).length;
  z.ok(!!zsq && zn > 0, 'tabblad Zoeken: resultaten: ' + zn);
  z.click('zoekOut', { sq: zsq }); await z.wait(400);
  z.ok(z.mk('scanView').hidden === false && z.mk('backRes').hidden === false && z.strip(z.mk('backRes').innerHTML) === (zn === 1 ? '1 resultaat' : zn + ' resultaten') && z.mk('eanInput').value === 'pindakaas', 'product geopend vanuit Zoeken: knop terug naar de resultaten');
  z.click('backRes'); await z.wait(10);
  z.ok(z.mk('zoekView').hidden === false && z.mk('scanView').hidden === true, 'terug naar het tabblad Zoeken');
  z.ok(/ seen"/.test(z.mk('zoekOut').innerHTML) && /net bekeken/.test(z.strip(z.mk('zoekOut').innerHTML)), 'met het net bekeken product gemarkeerd');
  z.mk('zoekInput').value = 'melk'; z.submit('zoekForm'); await z.wait(700);
  z.ok(!/ seen"/.test(z.mk('zoekOut').innerHTML), 'nieuwe zoekopdracht: geen oude markering');
})().catch((e) => { console.error(e); process.exitCode = 1; });
