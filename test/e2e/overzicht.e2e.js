// Overzichtelijker scherm: logo alleen op Scannen, kort nieuwskaartje (niet bij een product), terug en zoeken op één rij,
// EAN onder "Wat zit erin?", beschrijving ingekort, "Achter elkaar" en "Foto kiezen" naast elkaar.
const setup = require('./harness');
const fs = require('fs'), path = require('path');
const cjb = JSON.parse(fs.readFileSync(path.join(__dirname, '../fixtures/fake.json'), 'utf8'));
const routes = (u, r) => {
  if (u.startsWith('https://search.openfoodfacts.org/')) return r({ hits: [{ code: '5000000000002', product_name: 'Pindakaas naturel', brands: ['Pindaland'], quantity: '350 g', countries_tags: ['en:netherlands'] }] });
  if (u.includes('/api/v2/product/')) return r({ status: 1, product: { product_name: 'Pindakaas', brands: 'Calvé', quantity: '650 g', nutriscore_grade: 'c' } });
  if (u.includes('prices.openfoodfacts')) return r({ items: [] });
  if (setup.isKw(u)) return r(setup.kw(cjb, u));
};
const html = fs.readFileSync(process.env.HTML || path.join(__dirname, '../../dist/index.html'), 'utf8');
(async () => {
  const t = setup({ routes, ls: { introDone: 'true', newsSeen: '"2000-01-01"' } });
  const { mk, ok, strip, click, fire, wait } = t;
  await wait(30);

  // Logo: alleen op het beginscherm van Scannen
  ok(mk('topHead').hidden === false, 'Scannen: logo zichtbaar');
  click('tabList'); await wait(10);
  ok(mk('topHead').hidden === true, 'Lijstje: geen logo');
  click('zoekMore'); await wait(10);
  ok(mk('topHead').hidden === true, 'Zoeken: geen logo');
  click('tabScan'); await wait(10);
  ok(mk('topHead').hidden === false, 'terug op Scannen: logo');

  // Nieuwskaartje: eerst 2 punten, de rest achter "Nog N nieuwe dingen"
  const li = () => (mk('newsList').innerHTML.match(/<li>/g) || []).length;
  ok(mk('newsCard').hidden === false && li() === 2, 'nieuws: 2 punten zichtbaar: ' + li());
  const more = strip(mk('newsMore').innerHTML);
  ok(mk('newsMore').hidden === false && /^Nog \d+ nieuwe dingen ›$/.test(more), 'knop "' + more + '"');
  const rest = +more.match(/\d+/)[0];
  click('newsMore'); await wait(10);
  ok(li() === 2 + rest && mk('newsMore').hidden === true, 'na tikken: alle ' + (2 + rest) + ' punten, knop weg');

  // Productscherm: geen logo, geen nieuws, terug-knop alleen een pijl, EAN in "Wat zit erin?"
  await t.scan('8712100000000');
  ok(mk('result').hidden === false, 'product geopend');
  ok(mk('topHead').hidden === true, 'product: geen logo');
  ok(mk('newsCard').hidden === true, 'product: geen nieuwskaartje');
  const prod = mk('prod').innerHTML;
  ok(!/EAN/.test(strip(prod)), 'geen EAN-regel meer onder de naam: ' + strip(prod).slice(0, 80));
  ok(strip(mk('eanLine').textContent) === 'EAN 8712100000000', 'EAN staat in "Wat zit erin?": ' + mk('eanLine').textContent);
  ok(/\.pdesc\{[^}]*-webkit-line-clamp:2/.test(html) && /\.pdesc\[data-open\][^{]*\{[^}]*-webkit-line-clamp:unset/.test(html), 'beschrijving: 2 regels, open na tik');
  const pd = { dataset: {} };
  fire('prod', 'click', { target: { dataset: {}, closest: (s) => (s === '.pdesc' ? pd : null) } });
  ok(pd.dataset.open === '1', 'tik op de beschrijving: helemaal zichtbaar');
  fire('prod', 'click', { target: { dataset: {}, closest: (s) => (s === '.pdesc' ? pd : null) } });
  ok(!pd.dataset.open, 'nog een tik: weer ingekort');
  ok(/\.prod\{[^}]*align-items:start/.test(html), 'foto bovenaan naast de naam');
  ok(/<div class="topbar">\s*<div class="backbar" id="backBar" hidden>[\s\S]*?<\/div>\s*<form class="ean" id="eanForm"/.test(html), 'terug en zoeken op één rij');
  ok(/<button class="ghost" id="newScan" type="button"><svg[\s\S]*?<\/svg><span class="vh">Terug<\/span><\/button>/.test(html), 'terug naar Scannen: alleen een pijl (tekst voor schermlezers)');
  ok(/\.vh\{[^}]*clip-path:inset\(50%\)/.test(html), 'onzichtbare tekst blijft voor schermlezers');

  // Terug naar Scannen: logo en (niet weggetikt) nieuws terug
  click('newScan'); await wait(10);
  ok(mk('topHead').hidden === false && mk('newsCard').hidden === false, 'terug op Scannen: logo en nieuws terug');
  click('newsOk'); await wait(10);
  await t.scan('8712100000000');
  click('newScan'); await wait(10);
  ok(mk('newsCard').hidden === true, 'weggetikt nieuws komt niet terug');

  // Vanuit zoekresultaten: alleen een pijl; voor schermlezers "1 resultaat"
  mk('eanInput').value = 'pinda'; fire('eanInput', 'input', {}); await wait(450);
  const sq = (mk('searchOut').innerHTML.match(/data-sq="([^"]+)"/) || [])[1];
  click('searchOut', { sq }); await wait(400);
  const br = mk('backRes').innerHTML, n = (mk('searchOut').innerHTML.match(/class="sr wt/g) || []).length;
  ok(/<\/svg>\s*<span class="vh">\d+ resulta(at|ten)<\/span>$/.test(br), 'terug naar resultaten: pijl, met het aantal voor schermlezers: ' + br.replace(/<svg[\s\S]*?<\/svg>/, '‹'));

  // Camerablok: kleiner zolang de camera uit is; "Achter elkaar" en "Foto kiezen" naast elkaar
  ok(/\.view:has\(> ?#video\[hidden\]\)\{[^}]*aspect-ratio:auto/.test(html), 'camera uit: lager blok');
  ok(/<div class="scanmore">\s*<button type="button" id="batchBtn"[^>]*>Achter elkaar<\/button>\s*<label class="photolink" for="photo">Foto kiezen<\/label>/.test(html), 'Achter elkaar en Foto kiezen naast elkaar');
  ok(/Elk product gaat meteen op je lijstje\./.test(html) && !/lijstje van de winkel waar het het goedkoopst is/.test(html), 'achter elkaar: uitleg past bij één lijstje');
})().catch((err) => { console.error(err); process.exitCode = 1; });
