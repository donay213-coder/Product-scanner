// Klantenkaarten: de streepjes en QR-codes moeten precies kloppen, anders weigert de kassa ze.
// De verwachte uitkomsten hieronder zijn nagelezen met een echte lezer (ZXing, dezelfde als in de app op een iPhone).
const test = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const C = require('../lib/cards');
const VAST = ['80b93ae060c0', '585c8e44edf3', 'b64aa8998372', 'd4b8afd1db1e', '0e247fd2d06b', '1bf25a00ae10', '0fd11775cab6', '5f3979f1a1d1', 'f08f257e1055'];
const kort = (x) => crypto.createHash('sha1').update(Array.isArray(x) ? x.map((r) => r.join('')).join('/') : x).digest('hex').slice(0, 12);

test('EAN-13 en EAN-8: bekende voorbeelden', () => {
  assert.equal(C.ean13('4006381333931'), '10100011010100111010111101111010001001011001101010100001010000101000010111010010000101100110101');
  assert.equal(C.ean8('96385074'), '1010001011010111101111010110111010101001110111001010001001011100101');
  assert.equal(C.ean13('036000291452'), C.ean13('0036000291452'), 'UPC-A is EAN-13 met een 0 ervoor');
  for (const fout of ['4006381333932', '123', '', 'abc', '400638133393a']) assert.equal(C.ean13(fout), null, fout);
  assert.equal(C.ean8('96385075'), null);
});

test('Code 128: cijfers twee aan twee, letters los, controleteken klopt', () => {
  assert.equal(C.code128('1234567890123456').length, 11 * 10 + 13, '16 cijfers: start, 8 paren, controle, stop');
  assert.equal(C.code128('PJJ123C'), '1101001000011101110110101101110001011011100010011100110110011100101100101110010001000110' + C.code128('PJJ123C').slice(88));
  assert.match(C.code128('Klant 00123 ~'), /^11010010000[01]+1100011101011$/);
  assert.equal(C.code128('é'), null);
  assert.equal(C.code128(''), null);
});

test('Code 39, ITF en Codabar', () => {
  assert.match(C.code39('0042'), /^1000101110111010101000111011101/);
  assert.equal(C.code39('a*b'), null);
  assert.equal(C.itf('123'), null, 'alleen een even aantal cijfers');
  assert.match(C.itf('0042'), /^1010[01]+11101$/);
  assert.equal(C.codabar('1234567'), C.codabar('A1234567A'), 'begin en eind erbij als ze ontbreken');
  assert.equal(C.codabar('12x'), null);
});

test('QR: maat, zoekblokken en vaste uitkomsten', () => {
  const q = C.qr('https://voorbeeld.nl/kaart?id=12345');
  assert.equal(q.length, 29);
  for (const [r, c] of [[0, 0], [0, 22], [22, 0]]) assert.deepEqual([0, 1, 2, 3, 4, 5, 6].map((i) => q[r + 1].slice(c, c + 7)[i]), [1, 0, 0, 0, 0, 0, 1]);
  assert.equal(C.qr('1').length, 21);
  assert.equal(C.qr('x'.repeat(213)).length, 57);
  assert.equal(C.qr('x'.repeat(214)), null, 'te lang');
  assert.equal(C.qr(''), null);
  assert.deepEqual([C.qr('1'), q, C.qr('k'.repeat(100)), C.qr('K'.repeat(200)), C.ean13('4006381333931'), C.code128('6299990012345678901'), C.code39('ABC-123 $'), C.itf('12345678901234'), C.codabar('A1234567B')].map(kort), VAST);
});
test('zelf getypt: gewone streepjescode als het controlecijfer klopt, anders Code 128', () => {
  assert.equal(C.guess('4006381333931'), 'ean_13');
  assert.equal(C.guess('96385074'), 'ean_8');
  assert.equal(C.guess('036000291452'), 'ean_13');
  assert.equal(C.guess('4006381333932'), 'code_128');
  assert.equal(C.guess('6299990012345678901'), 'code_128');
});

test('tekening: elk streepje een heel aantal schermpunten, met witte rand, en het past', () => {
  for (const dpr of [1, 2, 3]) for (const width of [248, 318]) for (const card of [{ code: '4006381333931', fmt: 'ean_13' }, { code: '6299990012345678901', fmt: 'code_128' }, { code: 'kaart', fmt: 'qr_code' }]) {
    const s = C.svg(card, width, dpr), W = Number(/width="([\d.]+)"/.exec(s)[1]), n = Number(/viewBox="0 0 (\d+) /.exec(s)[1]), px = (W / n) * dpr;
    assert.ok(Math.abs(px - Math.round(px)) < 0.01 && px >= 1, `${card.fmt} ${width} ${dpr}: ${px}`);
    assert.ok(W <= width + 0.01, `${card.fmt} past: ${W} van ${width}`);
    assert.match(s, /<path fill="#fff"/);
  }
  assert.equal(C.svg({ code: 'x', fmt: 'aztec' }), '');
  assert.equal(C.svg(null), '');
});

test('soorten, geldige kaarten en het nummer om voor te lezen', () => {
  assert.equal(C.formatOf('EAN_13'), 'ean_13');
  assert.equal(C.formatOf('qr_code'), 'qr_code');
  for (const f of ['aztec', 'PDF_417', 'data_matrix', '', null]) assert.equal(C.formatOf(f), '');
  const k = { id: 'a', name: 'Jumbo', code: '123', fmt: 'code_128' };
  assert.ok(C.valid(k));
  for (const fout of [null, 'x', { ...k, code: '' }, { ...k, fmt: 'aztec' }, { ...k, id: 5 }, { ...k, code: 'x'.repeat(300) }]) assert.ok(!C.valid(fout));
  assert.equal(C.spoken('4006381333931'), '4 006381 333931');
  assert.equal(C.spoken('6299990012345678'), '6299 9900 1234 5678');
  assert.equal(C.spoken('AB-12'), 'AB-12');
});

test('kaart van de winkel waar je bent', () => {
  const cards = [{ name: 'Bonuskaart' }, { name: 'Jumbo Extra\'s' }, { name: 'Etos' }];
  assert.equal(C.forShop(cards, 'Albert Heijn'), cards[0]);
  assert.equal(C.forShop(cards, 'Jumbo'), cards[1]);
  assert.equal(C.forShop(cards, 'Lidl'), null);
  assert.equal(C.forShop(cards, ''), null);
  assert.equal(C.forShop(null, 'Jumbo'), null);
});

// Een rij schermpunten zoals ZXing die aanlevert: 1 = zwart.
const rij = (s) => ({ getSize: () => s.length, get: (i) => s[i] === '1', getNextSet: (i) => { const k = s.indexOf('1', i); return k < 0 ? s.length : k; }, isRange: (a, b, v) => { for (let i = a; i < b; i++) if ((s[i] === '1') !== v) return false; return true; } });
const dik = (s, n) => [...s].map((c) => c.repeat(n)).join('');

test('begin van Code 128 vinden, ook met iets donkers ernaast (fout in ZXing 0.21.3)', () => {
  for (const [code, start] of [['12345678', 105], ['A12', 104], ['6299990012345678', 105]]) for (const n of [1, 2, 5]) for (const naast of ['', '1'.repeat(80), '1'.repeat(40) + '0'.repeat(6) + '1'.repeat(9)]) {
    const r = C.findStart(rij(naast + dik('0'.repeat(10) + C.code128(code), n) + '0'.repeat(20) + naast));
    assert.ok(r, `${code} ${n} ${naast.length}`);
    assert.deepEqual([r[0], r[1], r[2]], [naast.length + 10 * n, naast.length + 21 * n, start]);
  }
  assert.equal(C.findStart(rij('0'.repeat(50))), null);
  assert.equal(C.findStart(rij('1'.repeat(50))), null);
  assert.equal(C.findStart(rij('1'.repeat(30) + C.code128('12345678') + '0'.repeat(20))), null, 'zonder witte rand is het geen begin');
});

test('de correctie zit maar één keer in de lezer en kan tegen een andere versie', () => {
  class NotFoundException extends Error {}
  const Z = { NotFoundException, Code128Reader: { findStartPattern: () => 'oud' } };
  C.fixZXing(Z); const f = Z.Code128Reader.findStartPattern; C.fixZXing(Z);
  assert.equal(Z.Code128Reader.findStartPattern, f);
  assert.throws(() => f(rij('000')), NotFoundException);
  assert.deepEqual([...f(rij('0'.repeat(10) + C.code128('1234') + '0'.repeat(10)))], [10, 21, 105]);
  assert.doesNotThrow(() => { C.fixZXing(undefined); C.fixZXing({}); });
});

test('vier manieren van kijken: maten kloppen en het beeld zelf blijft heel', () => {
  const w = 12, h = 8, rgba = new Uint8ClampedArray(w * h * 4).map((_, i) => (i % 4 === 3 ? 255 : (Math.floor(i / 4) % w) * 20)), g = C.toGray(rgba), was = [...g];
  assert.deepEqual([0, 1, 2, 3, 4].map((n) => { const k = C.look(g, w, h, n); assert.equal(k.d.length, k.w * k.h); return [k.w, k.h, k.hybrid, k.hard]; }), [[12, 8, true, false], [12, 2, false, true], [12, 8, true, false], [8, 3, false, true], [12, 8, true, false]]);
  assert.deepEqual([...g], was);
  assert.deepEqual([...C.look(g, w, h, 1).d].slice(0, 12), was.slice(0, 12), 'streepjes van boven naar beneden blijven staan');
});
