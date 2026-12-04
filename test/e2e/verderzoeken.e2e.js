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
  ok(/>\s*Scannen<\/button>/.test((html.match(/<button[^>]*id="newScan"[\s\S]*?<\/button>/) || [''])[0]), 'de knop heet "Scannen"');
  // kruisje: alleen met tekst, maakt leeg
  ok(mk('eanClear').hidden === true, 'leeg veld: geen kruisje');
  await type('pinda');
  ok(mk('eanClear').hidden === false, 'met tekst: kruisje');
  click('eanClear'); await wait(10);
  ok(mk('eanInput').value === '' && mk('searchOut').innerHTML === '' && mk('eanClear').hidden === true, 'kruisje: veld en resultaten leeg');
  // terug naar scannen
  click('newScan'); await wait(10);
  ok(mk('scanBox').hidden === false && mk('result').hidden === true && mk('eanInput').placeholder === 'Zoek product of barcode', 'Scannen: camera terug, gewone tekst in het veld');
})().catch((e) => { console.error(e); process.exitCode = 1; });
