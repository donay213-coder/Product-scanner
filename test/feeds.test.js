const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs'), path = require('path');
const F = require('../tools/feeds/feeds');
const fx = (n) => fs.readFileSync(path.join(__dirname, 'fixtures/feeds', n), 'utf8');

test('prijzen in elke schrijfwijze', () => {
  for (const [s, v] of [['649.00', 649], ['39,99', 39.99], ['1.199,95', 1199.95], ['1,199.95', 1199.95], ['24.99 EUR', 24.99], ['EUR 7,50', 7.5], ['€ 3', 3], ['', null], ['gratis', null], ['0', null]]) assert.strictEqual(F.parsePrice(s), v, s);
});

test('Awin (CSV met komma): Coolblue, goedkoopste dubbele, geen uitverkocht of zonder prijs', () => {
  const r = F.parseFeed(fx('awin.csv'));
  assert.strictEqual(r.length, 5);
  assert.deepStrictEqual([r[0].shop, r[0].name, r[0].price, r[0].ean, r[0].inStock], ['Coolblue', 'Samsung RB34C600ESA koelkast', 649, '8806094955121', true]);
  assert.strictEqual(r[0].url, 'https://www.awin1.com/pclick.php?p=111&a=999&m=85161');
  assert.strictEqual(r[3].inStock, false);
});

test('TradeTracker (XML): winkel uit de doellink, EAN uit de eigenschappen, CDATA en &amp;', () => {
  const r = F.parseFeed(fx('tradetracker.xml'));
  assert.deepStrictEqual(r.map((x) => [x.shop, x.name, x.price, x.ean]), [['Praxis', 'Bosch accuboormachine GSR 18V-21', 129, '3165140123456'], ['Praxis', 'Cement 25 kg & mortel', 6.49, '8712345678906']]);
  assert.ok(r[0].url.startsWith('https://tc.tradetracker.net/?c=1&m=2&a=3&u='), r[0].url);
});

test('Daisycon (CSV met puntkomma, komma als decimaalteken): Blokker', () => {
  const r = F.parseFeed(fx('daisycon.csv'));
  assert.deepStrictEqual(r.map((x) => [x.shop, x.price, x.ean, x.inStock]), [['Blokker', 199.95, '8710103859562', true], ['Blokker', 1199.95, '', false]]);
});

test('Google Shopping (XML met g:): actieprijs telt, Hema', () => {
  const r = F.parseFeed(fx('google.xml'));
  assert.deepStrictEqual(r.map((x) => [x.shop, x.name, x.price, x.ean, x.inStock]), [['Hema', 'HEMA personenweegschaal glas', 19.99, '8713745000017', true], ['Hema', 'HEMA handdoek', 7.5, '', false]]);
});

test('naam bij de geheime link gaat voor ("Gamma|https://…")', () => {
  assert.deepStrictEqual(F.parseSecret('Gamma|https://x/feed?key=1'), { name: 'Gamma', url: 'https://x/feed?key=1' });
  assert.deepStrictEqual(F.parseSecret('  https://x/feed?key=1 '), { name: '', url: 'https://x/feed?key=1' });
  assert.strictEqual(F.parseSecret('geen link'), null);
  const r = F.parseFeed(fx('daisycon.csv'), { name: 'Blokker NL' });
  assert.strictEqual(r[0].shop, 'Blokker', 'zelfde naam als in de app');
});

test('catalogus: alleen op voorraad met prijs, per winkel+EAN de goedkoopste, links apart in stukken', () => {
  const recs = [...F.parseFeed(fx('awin.csv')), ...F.parseFeed(fx('tradetracker.xml')), ...F.parseFeed(fx('daisycon.csv')), ...F.parseFeed(fx('google.xml'))];
  const { catalog, links } = F.buildCatalog(recs, { now: '2026-11-21T04:17:00Z', shard: 2 });
  assert.deepStrictEqual(catalog.shops, ['Blokker', 'Coolblue', 'Hema', 'Praxis']);
  assert.strictEqual(catalog.updated, '2026-11-21T04:17:00Z');
  const rows = catalog.items.map(([n, c, s, e]) => [catalog.shops[s], n, c, e]);
  assert.deepStrictEqual(rows, [
    ['Blokker', 'Philips Airfryer XXL HD9650/90', 19995, '8710103859562'],
    ['Coolblue', 'Samsung RB34C600ESA koelkast', 64900, '8806094955121'],
    ['Coolblue', 'Soehnle Style Sense Comfort 400 personenweegschaal (actie)', 3499, '4006501634006'],
    ['Hema', 'HEMA personenweegschaal glas', 1999, '8713745000017'],
    ['Praxis', 'Bosch accuboormachine GSR 18V-21', 12900, '3165140123456'],
    ['Praxis', 'Cement 25 kg & mortel', 649, '8712345678906'],
  ]);
  assert.deepStrictEqual(links.map((l) => l.length), [2, 2, 2], 'linkbestanden van 2');
  assert.strictEqual(links[0][1], 'https://www.awin1.com/pclick.php?p=111&a=999&m=85161');
  assert.strictEqual(links[1][0], 'https://www.awin1.com/pclick.php?p=113&a=999&m=85161', 'link van de goedkoopste');
});

test('merk voor de naam als het er nog niet in staat; rare tekens eruit', () => {
  const [r] = F.parseFeed('title;price;link;brand\n"Accuschroevendraaier  12V\u0000";"49,00";"https://www.gamma.nl/x";"Bosch"\n');
  assert.strictEqual(r.name, 'Bosch Accuschroevendraaier 12V');
  assert.strictEqual(r.shop, 'Gamma');
});

test('importeren: geheimen FEED_1..; gzip; fouten per bestand; nooit een link in het logboek', async () => {
  const zlib = require('zlib'), os = require('os');
  const { runImport } = require('../tools/feeds/import');
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'cat-'));
  const files = { 'https://feeds.example/awin?apikey=GEHEIM1': zlib.gzipSync(fx('awin.csv')), 'https://feeds.example/tt?key=GEHEIM2': Buffer.from(fx('tradetracker.xml')) };
  const logs = [];
  const res = await runImport({
    env: { FEED_1: 'https://feeds.example/awin?apikey=GEHEIM1', FEED_2: 'Praxis NL|https://feeds.example/tt?key=GEHEIM2', FEED_3: 'https://feeds.example/kapot?key=GEHEIM3', FEED_9: 'onzin' },
    fetchBuf: async (u) => { if (!files[u]) throw new Error('HTTP 500 bij ' + u); return files[u]; },
    outDir: out, now: '2026-11-21T04:17:00Z', log: (s) => logs.push(s),
  });
  const cat = JSON.parse(fs.readFileSync(path.join(out, 'catalog.json'), 'utf8'));
  assert.deepStrictEqual(cat.shops, ['Coolblue', 'Praxis']);
  assert.strictEqual(cat.items.length, 4);
  assert.ok(fs.existsSync(path.join(out, 'links', '0.json')));
  assert.deepStrictEqual(res, { feeds: 3, ok: 2, products: 4 });
  const all = logs.join('\n');
  assert.ok(!/GEHEIM|feeds\.example|https?:/.test(all), 'geen links of sleutels in het logboek:\n' + all);
  assert.ok(/FEED_1: Coolblue/.test(all) && /FEED_3: mislukt/.test(all) && /FEED_9: geen geldige link/.test(all), all);
});

test('importeren zonder geheimen: lege catalogus (de app laat dan niets extra zien)', async () => {
  const os = require('os');
  const { runImport } = require('../tools/feeds/import');
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'cat-'));
  await runImport({ env: {}, fetchBuf: async () => { throw new Error('mag niet'); }, outDir: out, now: '2026-11-21T04:17:00Z', log: () => {} });
  assert.deepStrictEqual(JSON.parse(fs.readFileSync(path.join(out, 'catalog.json'), 'utf8')).items, []);
});

test('buildCatalog: grens op het aantal producten, eerlijk verdeeld per winkel, barcode eerst', () => {
  const recs = [];
  for (let i = 0; i < 10; i++) recs.push({ shop: 'Groot', name: 'Ding ' + i, price: 1 + i, ean: i < 3 ? '871000000000' + i : '', url: 'u', inStock: true });
  recs.push({ shop: 'Klein', name: 'Boor', price: 50, ean: '', url: 'u', inStock: true });
  const { catalog, links } = F.buildCatalog(recs, { now: 'x', max: 5 });
  assert.equal(catalog.items.length, 5);
  assert.deepEqual(catalog.shops, ['Groot', 'Klein']);
  const groot = catalog.items.filter((x) => x[2] === 0);
  assert.equal(groot.length, 4, 'Klein houdt zijn ene product, Groot krijgt de rest');
  assert.equal(groot.filter((x) => x[3]).length, 3, 'alle producten met barcode blijven');
  assert.equal(links.flat().length, 5, 'links lopen gelijk met de producten');
  assert.equal(F.buildCatalog(recs, { now: 'x' }).catalog.items.length, 11, 'standaardgrens is ruim');
});

test('parseFeed: winkelnamen uit de netwerken worden de namen die de app gebruikt', () => {
  const csv = 'merchant_name,product_name,search_price,ean,aw_deep_link,in_stock,currency\n' +
    'HEMA NL,Theelepel,1.50,8711111111116,https://www.awin1.com/pclick.php?p=1&ued=https%3A%2F%2Fwww.hema.nl%2Fx,1,EUR\n' +
    'XENOS,Kaars,2.00,8711111111123,https://www.awin1.com/pclick.php?p=2,1,EUR\n' +
    'Praxis NL,Boormachine,49.99,8711111111130,https://www.awin1.com/pclick.php?p=3,1,EUR\n' +
    'Gamma,Cement 25 kg,6.99,8711111111147,https://www.awin1.com/pclick.php?p=4,1,EUR\n';
  assert.deepEqual(F.parseFeed(csv).map((r) => r.shop), ['Hema', 'Xenos', 'Praxis', 'Gamma']);
  assert.deepEqual(F.parseFeed(csv, { name: 'hema' }).map((r) => r.shop)[0], 'Hema', 'ook de naam in het geheim');
  assert.equal(F.parseFeed(csv, { name: 'Mijn Winkel' })[0].shop, 'Mijn Winkel', 'onbekende namen blijven zoals ze zijn');
});

test('parseFeed: Belgische winkels en andere valuta komen niet tussen de Nederlandse prijzen', () => {
  const csv = 'merchant_name,product_name,search_price,ean,aw_deep_link,in_stock,currency\n' +
    'Coolblue NL,Koelkast,649,8806094955121,https://www.awin1.com/pclick.php?p=1&ued=https%3A%2F%2Fwww.coolblue.nl%2Fk,1,EUR\n' +
    'Coolblue BE,Koelkast,659,8806094955121,https://www.awin1.com/pclick.php?p=2&ued=https%3A%2F%2Fwww.coolblue.be%2Fk,1,EUR\n' +
    'Coolblue,Koelkast,655,8806094955121,https://www.awin1.com/pclick.php?p=3&ued=https%3A%2F%2Fwww.coolblue.be%2Fnl%2Fk,1,EUR\n' +
    'Hema UK,Theelepel,1.20,8711111111116,https://www.awin1.com/pclick.php?p=4,1,GBP\n';
  const r = F.parseFeed(csv);
  assert.deepEqual(r.map((x) => [x.shop, x.price]), [['Coolblue', 649]]);
});
