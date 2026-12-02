// Extra barcodebronnen voor producten die Open Food Facts (en familie) niet kent: boeken, muziek en de rest.
const test = require('node:test');
const assert = require('node:assert');
const B = require('../lib/barcodes');

test('ISBN herkennen: 13 cijfers die met 978 of 979 beginnen', () => {
  assert.strictEqual(B.isIsbn('9780140328721'), true);
  assert.strictEqual(B.isIsbn('9791032000000'), true);
  assert.strictEqual(B.isIsbn('8710447000001'), false);
  assert.strictEqual(B.isIsbn('978014032872'), false, '12 cijfers is geen ISBN-13');
  assert.strictEqual(B.isIsbn(''), false);
});

test('volgorde van de bronnen; UPCitemdb alleen via de eigen server (rechtstreeks weigert hij browsers)', () => {
  const names = (c, o) => B.sourcesFor(c, o).map((s) => s.name);
  assert.deepStrictEqual(names('9780140328721'), ['Open Library']);
  assert.deepStrictEqual(names('0602537479870'), ['MusicBrainz']);
  const S = { server: 'https://srv.test/' };
  assert.deepStrictEqual(names('9780140328721', S), ['Open Library', 'UPCitemdb']);
  assert.deepStrictEqual(names('0602537479870', S), ['MusicBrainz', 'UPCitemdb']);
  assert.deepStrictEqual(B.sourcesFor('abc', S), [], 'geen barcode, geen vragen');
  const [ol] = B.sourcesFor('9780140328721');
  const o = new URL(ol.tries[0].url);
  assert.strictEqual(o.origin + o.pathname, 'https://openlibrary.org/api/books');
  assert.strictEqual(o.searchParams.get('bibkeys'), 'ISBN:9780140328721');
  assert.strictEqual(o.searchParams.get('format'), 'json');
  assert.strictEqual(o.searchParams.get('jscmd'), 'data');
  const [mb] = B.sourcesFor('0602537479870');
  const m = new URL(mb.tries[0].url);
  assert.strictEqual(m.origin + m.pathname, 'https://musicbrainz.org/ws/2/release/');
  assert.strictEqual(m.searchParams.get('query'), 'barcode:0602537479870');
  assert.strictEqual(m.searchParams.get('fmt'), 'json');
  assert.deepStrictEqual(mb.tries.map((t) => [t.url === mb.tries[0].url, t.wait || 0]), [[true, 0], [true, 1200]], 'zonder server: na "te druk" één keer opnieuw, na ruim een seconde');
  const [mbS, upc] = B.sourcesFor('0602537479870', S);
  assert.deepStrictEqual(mbS.tries.map((t) => t.url), [mb.tries[0].url, 'https://srv.test/mb/0602537479870'], 'met server: daarna via de eigen server');
  assert.deepStrictEqual(upc.tries.map((t) => t.url), ['https://srv.test/upc/0602537479870']);
});

test('Open Library: titel, schrijver, pagina\'s en omslag', () => {
  const [ol] = B.sourcesFor('9780140328721');
  const j = { 'ISBN:9780140328721': { title: 'Fantastic Mr. Fox', authors: [{ name: 'Roald Dahl' }, { name: 'Quentin Blake' }], number_of_pages: 96, publishers: [{ name: 'Puffin' }],
    cover: { small: 'https://covers.openlibrary.org/b/id/8739161-S.jpg', medium: 'https://covers.openlibrary.org/b/id/8739161-M.jpg' } } };
  assert.deepStrictEqual(ol.parse(j, '9780140328721'), { name: 'Fantastic Mr. Fox', brand: 'Roald Dahl', qty: "96 pagina's", img: 'https://covers.openlibrary.org/b/id/8739161-M.jpg', desc: 'Boek van Roald Dahl en Quentin Blake. Uitgegeven door Puffin.' });
  assert.strictEqual(ol.parse({}, '9780140328721'), null, 'niet gevonden');
  const noCover = ol.parse({ 'ISBN:9780140328721': { title: 'Boek', publishers: [{ name: 'Uitgeverij' }], cover: { medium: 'http://elders.example/x.jpg' } } }, '9780140328721');
  assert.deepStrictEqual(noCover, { name: 'Boek', brand: 'Uitgeverij', qty: '', img: '', desc: 'Uitgegeven door Uitgeverij.' }, 'zonder schrijver de uitgever; alleen omslagen van covers.openlibrary.org via https');
});

test('MusicBrainz: alleen een uitgave met precies deze barcode; artiest – titel en formaat', () => {
  const [mb] = B.sourcesFor('0602537479870');
  const rel = (o) => ({ id: 'x', score: 100, title: '25', 'artist-credit': [{ name: 'Adele' }], barcode: '602537479870', media: [{ format: 'CD' }], ...o });
  assert.deepStrictEqual(mb.parse({ releases: [rel()] }, '0602537479870'), { name: 'Adele – 25', brand: 'Adele', qty: 'CD', img: '', desc: 'Uitgave van Adele.' }, 'voorloopnul maakt niet uit');
  assert.strictEqual(mb.parse({ releases: [rel({ media: [{ format: '12" Vinyl' }, { format: '12" Vinyl' }] })] }, '602537479870').qty, '2× 12" Vinyl');
  assert.strictEqual(mb.parse({ releases: [rel({ barcode: '123' })] }, '0602537479870'), null, 'andere barcode: niet dit product');
  assert.strictEqual(mb.parse({ releases: [] }, '0602537479870'), null);
  assert.strictEqual(mb.parse({ releases: [rel({ 'artist-credit': [{ name: 'A', joinphrase: ' & ' }, { name: 'B' }] })] }, '602537479870').name, 'A & B – 25');
});

test('UPCitemdb: titel en merk, geen plaatjes van willekeurige websites', () => {
  const [, upc] = B.sourcesFor('4002293401102', { server: 'https://srv.test/' });
  const j = { code: 'OK', total: 1, items: [{ ean: '4002293401102', title: 'Steinel heteluchtpistool HL 1620 S', brand: 'Steinel', images: ['https://shop.example/a.jpg'] }] };
  assert.deepStrictEqual(upc.parse(j, '4002293401102'), { name: 'Steinel heteluchtpistool HL 1620 S', brand: 'Steinel', qty: '', img: '', desc: '' });
  assert.strictEqual(upc.parse({ code: 'OK', total: 0, items: [] }, '4002293401102'), null);
  assert.strictEqual(upc.parse({ code: 'TOO_FAST' }, '4002293401102'), null);
  assert.strictEqual(upc.parse({ code: 'OK', items: [{ title: '' }] }, '4002293401102'), null);
});

test('beschrijving bij boeken, muziek en overige barcodes: alleen wat de bron meldt', () => {
  const [ol] = B.sourcesFor('9780140328721');
  const b = ol.parse({ 'ISBN:9780140328721': { title: 'T', authors: [{ name: 'A' }, { name: 'B' }, { name: 'C' }, { name: 'D' }], publishers: [{ name: 'P' }], publish_date: '2007',
    subjects: [{ name: 'Foxes' }, { name: 'Fiction' }, { name: 'Farmers' }, { name: 'Juvenile' }] } }, '9780140328721');
  assert.strictEqual(b.desc, 'Boek van A, B, C en anderen. Uitgegeven door P, 2007. Onderwerpen: Foxes, Fiction, Farmers.');
  const [mb] = B.sourcesFor('0602537479870');
  const m = mb.parse({ releases: [{ title: '25', 'artist-credit': [{ name: 'Adele' }], barcode: '602537479870', date: '2015-11-20', 'label-info': [{ label: { name: 'XL Recordings' } }] }] }, '0602537479870');
  assert.strictEqual(m.desc, 'Uitgave van Adele. Verschenen 2015-11-20. Label: XL Recordings.');
  const [, upc] = B.sourcesFor('4002293401102', { server: 'https://srv.test/' });
  const long = 'Krachtig heteluchtpistool met twee standen. '.repeat(10);
  const u = upc.parse({ code: 'OK', items: [{ title: 'Pistool', description: long }] }, '4002293401102');
  assert.ok(u.desc.length <= 241 && u.desc.endsWith('…') && u.desc.startsWith('Krachtig heteluchtpistool'), 'lange tekst ingekort op een woordgrens: ' + u.desc);
  assert.strictEqual(upc.parse({ code: 'OK', items: [{ title: 'X', description: 'Kort <b>en</b> goed' }] }, '1').desc, 'Kort en goed', 'geen html');
});
