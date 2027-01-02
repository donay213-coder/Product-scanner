// Huismerken van Lidl en Aldi: KoopWizer geeft twintig producten per vraag en zet voorop wat bij veel winkels ligt, dus de app vraagt ze
// er apart bij. En scannen: hun barcodes kent bijna niemand, in de winkel staat geen inhoud, en de naam is soms in een andere taal.
const setup = require('./harness');
const veel = (n, naam) => Array.from({ length: n }, (_, i) => ({ n: `Merk${i} ${naam}`, b: 'Merk' + i, p: 2 + i / 10, s: '400 g' }));
const SHOPS = [
  { n: 'jumbo', d: veel(25, 'Stroopwafels') }, { n: 'dirk', d: veel(25, 'Stroopwafels') },
  { n: 'lidl', d: [{ n: 'SONDEY Roomboter stroopwafels', b: 'SONDEY', p: 9.29 }, { n: 'SONDEY Stroopwafels karamel-zeezout', b: 'SONDEY', p: 9.49 }, { n: 'SONDEY Digestives', b: 'SONDEY', p: 0.75 }] },
  { n: 'aldi', d: [{ n: 'BISCOTTO Mini stroopwafels', b: 'BISCOTTO', p: 9.15 }] },
];
const OFF = { '4056489000020': { product_name: 'Roomboter stroopwafels', brands: 'Lidl, Sondey', quantity: '400 g' }, '4056489000037': { product_name: 'Sirupwaffeln', brands: 'Sondey' } };
const routes = (u, r) => {
  const m = /\/api\/v2\/product\/(\d+)/.exec(u); if (m) return r(OFF[m[1]] && u.includes('openfoodfacts') ? { status: 1, product: OFF[m[1]] } : { status: 0 });
  if (setup.isKw(u)) return r(setup.kw(SHOPS, u));
  if (u.includes('prices.openfoodfacts')) return r({ items: [] });
};
(async () => {
  const t = setup({ routes, ls: { introDone: 'true' } }), vragen = () => t.calls.filter(setup.isKw).map((u) => decodeURIComponent(String(u).split('q=')[1]));
  await t.wait(30);
  const zoek = async (q) => { t.calls.length = 0; t.mk('eanInput').value = q; t.submit('eanForm'); await t.wait(900); return t.strip(t.mk('searchOut').innerHTML); };
  let o = await zoek('stroopwafels');
  t.ok(/SONDEY Roomboter stroopwafels/.test(o) && /BISCOTTO Mini stroopwafels/.test(o), 'Lidl en Aldi staan erbij, ook al geeft KoopWizer eerst 50 andere');
  const boven = t.strip(t.mk('searchOut').innerHTML.split('<details')[0]);
  t.ok(/SONDEY/.test(boven) && /BISCOTTO/.test(boven), 'en meteen in beeld, niet onder "Nog … producten"');
  t.ok(/Nog \d+ producten/.test(o), 'wat niet vooraan staat zit onder "Nog … producten": ' + (o.match(/Nog \d+ product\w*/) || [''])[0]);
  t.ok(vragen().some((q) => /retailers=lidl,aldi/.test(q)), 'apart gevraagd: ' + vragen().join(' | '));
  o = await zoek('stroopwafels van sondey');
  t.ok(/SONDEY Roomboter stroopwafels/.test(o) && !/Niet precies gevonden/.test(o), '"stroopwafels van sondey" is gewoon gevonden');
  o = await zoek('stroopwafels lidl');
  t.ok(/Bij Lidl/.test(o) && /SONDEY/.test(o) && !/Merk\d|BISCOTTO/.test(o), '"stroopwafels lidl": alleen Lidl');
  t.ok(vragen().every((q) => /retailers=lidl/.test(q)), 'en alleen bij Lidl gevraagd: ' + vragen().join(' | '));

  const prod = () => t.strip(t.mk('prod').innerHTML), pr = () => t.strip(t.mk('prices').innerHTML);
  await t.scan('4056489000020'); await t.wait(500);
  t.ok(/Lidl/.test(pr()) && /9,29/.test(pr()) && !/geen enkele winkel/.test(pr()), 'gescand, Lidl zegt niet hoeveel erin zit: toch de prijs: ' + pr().slice(0, 120));
  t.ok(/Sondey/.test(prod()), 'het merk is Sondey, niet Lidl');
  await t.scan('4056489000037'); await t.wait(600);
  t.ok(/Is het een van deze/.test(pr()) && /SONDEY/.test(pr()), 'naam in het Duits: dan wat Sondey heeft: ' + pr().slice(0, 140));

  await t.scan('4056489000013'); await t.wait(500);
  t.ok(/Dit lijkt een product van Lidl/.test(prod()), 'barcode die niemand kent: je ziet wel dat het van Lidl is');
  t.mk('nameInput').value = 'stroopwafels'; t.submit('nameForm'); await t.wait(600);
  t.ok(/Is het een van deze/.test(pr()) && /SONDEY Roomboter/.test(pr()) && !/Merk\d/.test(pr()), 'naam getypt: kies welke van Lidl het is');
  t.ok(t.mk('result').className === 'kies', 'en die keuze staat boven de winkelknoppen');
  const sq = 'SONDEY Roomboter stroopwafels', btn = { dataset: { sq } }; btn.closest = (s) => (/button|sq/.test(s) ? btn : null);
  t.fire('prices', 'click', { target: btn }); await t.wait(600);
  t.ok(/9,29/.test(pr()) && /SONDEY Roomboter/.test(prod()), 'aangetikt: naam en prijs');
  t.ok(t.mk('result').className === '', 'met een prijs: gewone volgorde');
  await t.scan('4056489000013'); await t.wait(600);
  t.ok(/9,29/.test(pr()) && /SONDEY Roomboter/.test(prod()), 'en de volgende keer weet de app het nog');
})().catch((e) => { console.error(e); process.exitCode = 1; });
