'use strict';
// Klantenkaarten: van een nummer weer streepjes (of een QR-code) maken die de kassa kan scannen.
// Alles gebeurt op de telefoon; het nummer gaat nergens heen.
const isNum = (s) => /^\d+$/.test(s);

// ---------- Streepjescodes ----------
// Elke functie geeft de streepjes als tekst van 1 (zwart) en 0 (wit), of null als het nummer niet kan.
const EAN_L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'];
const inv = (s) => s.replace(/./g, (c) => (c === '1' ? '0' : '1')), rev = (s) => [...s].reverse().join('');
const EAN_R = EAN_L.map(inv), EAN_G = EAN_R.map(rev);
const EAN_P = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'];
const checksum = (s) => { let t = 0; for (let i = s.length - 1, w = 3; i >= 0; i--, w = 4 - w) t += Number(s[i]) * w; return (10 - (t % 10)) % 10; };
const eanOk = (s) => isNum(s) && [8, 12, 13].includes(s.length) && checksum(s.slice(0, -1)) === Number(s.slice(-1));
function ean13(s) {
  if (s.length === 12) s = '0' + s; // UPC-A
  if (s.length !== 13 || !eanOk(s)) return null;
  const p = EAN_P[Number(s[0])];
  return '101' + [...s.slice(1, 7)].map((d, i) => (p[i] === 'L' ? EAN_L : EAN_G)[Number(d)]).join('') + '01010' + [...s.slice(7)].map((d) => EAN_R[Number(d)]).join('') + '101';
}
function ean8(s) {
  if (s.length !== 8 || !eanOk(s)) return null;
  return '101' + [...s.slice(0, 4)].map((d) => EAN_L[Number(d)]).join('') + '01010' + [...s.slice(4)].map((d) => EAN_R[Number(d)]).join('') + '101';
}
const C128 = ('212222 222122 222221 121223 121322 131222 122213 122312 132212 221213 221312 231212 112232 122132 122231 113222 123122 123221 223211 221132 221231 213212 223112 312131 311222 321122 321221 312212 322112 322211 212123 212321 232121 111323 131123 131321 112313 132113 132311 211313 231113 231311 112133 112331 132131 113123 113321 133121 313121 211331 231131 213113 213311 213131 311123 311321 331121 312113 312311 332111 314111 221411 431111 111224 111422 121124 121421 141122 141221 112214 112412 122114 122411 142112 142211 241211 221114 413111 241112 134111 111242 121142 121241 114212 124112 124211 411212 421112 421211 212141 214121 412121 111143 111341 131141 114113 114311 411113 411311 113141 114131 311141 411131 211412 211214 211232 2331112').split(' ');
const wide = (w) => [...w].map((n, i) => (i % 2 ? '0' : '1').repeat(Number(n))).join('');
function code128(s) {
  if (!s || s.length > 60 || !/^[\x20-\x7e]+$/.test(s)) return null;
  const v = []; let set = '', i = 0;
  const run = (k) => { let n = 0; while (k + n < s.length && /\d/.test(s[k + n])) n++; return n; };
  while (i < s.length) {
    const n = run(i), even = n % 2 === 0;
    if (set !== 'C' && (n >= 4 || (n === s.length && n >= 2)) && even) { v.push(set ? 99 : 105); set = 'C'; } // cijfers: twee per teken
    else if (set !== 'B' && !(set === 'C' && n >= 2)) { v.push(set ? 100 : 104); set = 'B'; }
    if (set === 'C') { v.push(Number(s.slice(i, i + 2))); i += 2; } else { v.push(s.charCodeAt(i) - 32); i += 1; }
  }
  const c = v.reduce((t, x, k) => t + x * (k || 1), 0) % 103;
  return [...v, c, 106].map((x) => wide(C128[x])).join('');
}
const C39 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ-. $/+%*';
const C39W = [0x034, 0x121, 0x061, 0x160, 0x031, 0x130, 0x070, 0x025, 0x124, 0x064, 0x109, 0x049, 0x148, 0x019, 0x118, 0x058, 0x00d, 0x10c, 0x04c, 0x01c, 0x103, 0x043, 0x142, 0x013, 0x112, 0x052, 0x007, 0x106, 0x046, 0x016, 0x181, 0x0c1, 0x1c0, 0x091, 0x190, 0x0d0, 0x085, 0x184, 0x0c4, 0x0a8, 0x0a2, 0x08a, 0x02a, 0x094];
function code39(s) {
  s = s.toUpperCase();
  if (!s || s.length > 40 || ![...s].every((c) => c !== '*' && C39.includes(c))) return null;
  return [...`*${s}*`].map((c) => { const w = C39W[C39.indexOf(c)]; let o = ''; for (let i = 0; i < 9; i++) o += (i % 2 ? '0' : '1').repeat((w >> (8 - i)) & 1 ? 3 : 1); return o; }).join('0');
}
const ITF = ['00110', '10001', '01001', '11000', '00101', '10100', '01100', '00011', '10010', '01010'];
function itf(s) {
  if (!isNum(s) || s.length % 2 || s.length > 40) return null;
  let o = '1010';
  for (let i = 0; i < s.length; i += 2) { const a = ITF[Number(s[i])], b = ITF[Number(s[i + 1])]; for (let k = 0; k < 5; k++) o += '1'.repeat(a[k] === '1' ? 3 : 1) + '0'.repeat(b[k] === '1' ? 3 : 1); }
  return o + '11101';
}
const CBAR = { 0: '0000011', 1: '0000110', 2: '0001001', 3: '1100000', 4: '0010010', 5: '1000010', 6: '0100001', 7: '0100100', 8: '0110000', 9: '1001000', '-': '0001100', $: '0011000', ':': '1000101', '/': '1010001', '.': '1010100', '+': '0010101', A: '0011010', B: '0101001', C: '0001011', D: '0001110' };
function codabar(s) {
  s = s.toUpperCase(); if (!/^[ABCD]/.test(s)) s = 'A' + s + 'A';
  if (s.length > 40 || !/^[ABCD][0-9\-$:/.+]+[ABCD]$/.test(s)) return null;
  return [...s].map((c) => [...CBAR[c]].map((w, i) => (i % 2 ? '0' : '1').repeat(w === '1' ? 3 : 1)).join('')).join('0');
}

// ---------- QR ----------
// Byte-modus, foutcorrectie M, versie 1 tot en met 10 (ruim 200 tekens).
const QR = [null, [10, 1, 16, 0, 0], [16, 1, 28, 0, 0], [26, 1, 44, 0, 0], [18, 2, 32, 0, 0], [24, 2, 43, 0, 0], [16, 4, 27, 0, 0], [18, 4, 31, 0, 0], [22, 2, 38, 2, 39], [22, 3, 36, 2, 37], [26, 4, 43, 1, 44]]; // [ec, blokken, data, blokken, data]
const ALIGN = [null, [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]];
const EXP = [], LOG = []; for (let i = 0, x = 1; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x & 256) x ^= 0x11d; }
const mul = (a, b) => (a && b ? EXP[(LOG[a] + LOG[b]) % 255] : 0);
function ecOf(data, n) {
  let g = [1]; for (let i = 0; i < n; i++) { const h = [...g, 0]; g.forEach((c, k) => { h[k + 1] ^= mul(c, EXP[i]); }); g = h; }
  const r = [...data, ...Array(n).fill(0)];
  for (let i = 0; i < data.length; i++) { const f = r[i]; if (f) g.forEach((c, k) => { r[i + k] ^= mul(c, f); }); }
  return r.slice(data.length);
}
const bch = (v, poly, n) => { let r = v << n; const top = 31 - Math.clz32(poly); for (let i = 31 - Math.clz32(r || 1); i >= top; i = 31 - Math.clz32(r || 1)) r ^= poly << (i - top); return (v << n) | r; };
const MASK = [(r, c) => (r + c) % 2 === 0, (r) => r % 2 === 0, (r, c) => c % 3 === 0, (r, c) => (r + c) % 3 === 0, (r, c) => ((r >> 1) + Math.floor(c / 3)) % 2 === 0, (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0, (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0, (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0];
function qr(text) {
  const bytes = [...new TextEncoder().encode(text)]; let v = 1;
  const cap = (k) => QR[k][1] * QR[k][2] + QR[k][3] * QR[k][4];
  while (v <= 10 && bytes.length + (v > 9 ? 3 : 2) > cap(v)) v++;
  if (v > 10 || !bytes.length) return null;
  let bits = '0100' + bytes.length.toString(2).padStart(v > 9 ? 16 : 8, '0') + bytes.map((b) => b.toString(2).padStart(8, '0')).join('');
  const total = cap(v) * 8; bits += '0'.repeat(Math.min(4, total - bits.length)); bits += '0'.repeat((8 - (bits.length % 8)) % 8);
  const data = bits.match(/.{8}/g).map((b) => parseInt(b, 2)); for (let i = 0; data.length < cap(v); i++) data.push(i % 2 ? 17 : 236);
  const [n, a, al, b, bl] = QR[v], blocks = []; let at = 0;
  for (let i = 0; i < a + b; i++) { const len = i < a ? al : bl, d = data.slice(at, at + len); at += len; blocks.push([d, ecOf(d, n)]); }
  const out = []; for (let i = 0; i < Math.max(al, bl); i++) for (const [d] of blocks) if (i < d.length) out.push(d[i]);
  for (let i = 0; i < n; i++) for (const [, e] of blocks) out.push(e[i]);
  const S = 17 + 4 * v, M = Array.from({ length: S }, () => Array(S).fill(null)), set = (r, c, x) => { if (r >= 0 && c >= 0 && r < S && c < S) M[r][c] = x ? 1 : 0; };
  for (const [r0, c0] of [[0, 0], [0, S - 7], [S - 7, 0]]) for (let r = -1; r < 8; r++) for (let c = -1; c < 8; c++) set(r0 + r, c0 + c, r >= 0 && r < 7 && c >= 0 && c < 7 && (r % 6 === 0 || c % 6 === 0 || (r > 1 && r < 5 && c > 1 && c < 5)));
  for (let i = 8; i < S - 8; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
  const al2 = ALIGN[v]; for (const r0 of al2) for (const c0 of al2) if (!((r0 === 6 && c0 === 6) || (r0 === 6 && c0 === S - 7) || (r0 === S - 7 && c0 === 6))) for (let r = -2; r < 3; r++) for (let c = -2; c < 3; c++) set(r0 + r, c0 + c, Math.max(Math.abs(r), Math.abs(c)) !== 1);
  if (v > 6) { const w = bch(v, 0x1f25, 12); for (let i = 0; i < 18; i++) { const x = (w >> i) & 1, r = Math.floor(i / 3), c = S - 11 + (i % 3); set(r, c, x); set(c, r, x); } }
  const form = (G, m) => { // soort foutcorrectie (M = 0) en patroon
    const f = bch(m, 0x537, 10) ^ 0x5412, put = (r, c, i) => { G[r][c] = (f >> i) & 1; };
    for (let i = 0; i < 15; i++) {
      if (i < 6) put(i, 8, i); else if (i < 8) put(i + 1, 8, i); else put(S - 15 + i, 8, i);
      if (i < 8) put(8, S - 1 - i, i); else if (i < 9) put(8, 7, i); else put(8, 14 - i, i);
    }
    G[S - 8][8] = 1;
  };
  form(M, 0);
  const free = M.map((r) => r.map((x) => x === null)), stream = out.map((b) => b.toString(2).padStart(8, '0')).join(''); let k = 0;
  for (let c = S - 1, up = true; c > 0; c -= 2, up = !up) { if (c === 6) c--; for (let i = 0; i < S; i++) for (const cc of [c, c - 1]) { const r = up ? S - 1 - i : i; if (free[r][cc]) M[r][cc] = Number(stream[k++] || 0); } }
  let best = null, low = Infinity;
  MASK.forEach((fn, m) => {
    const G = M.map((row, r) => row.map((x, c) => (free[r][c] && fn(r, c) ? x ^ 1 : x))); form(G, m);
    let p = 0, dark = 0; const T = G[0].map((_, c) => G.map((r) => r[c]));
    for (const X of [G, T]) for (const row of X) {
      let run = 1; for (let i = 1; i <= S; i++) { if (i < S && row[i] === row[i - 1]) run++; else { if (run > 4) p += run - 2; run = 1; } }
      const t = row.join(''); for (const pat of ['10111010000', '00001011101']) for (let i = t.indexOf(pat); i >= 0; i = t.indexOf(pat, i + 1)) p += 40;
    }
    for (let r = 0; r < S; r++) for (let c = 0; c < S; c++) { dark += G[r][c]; if (r && c && G[r][c] === G[r - 1][c] && G[r][c] === G[r][c - 1] && G[r][c] === G[r - 1][c - 1]) p += 3; }
    p += Math.floor(Math.abs((dark * 20) / (S * S) - 10)) * 10;
    if (p < low) { low = p; best = G; }
  });
  return best;
}

// ---------- Kaarten ----------
const DRAW = { ean_13: ean13, upc_a: ean13, ean_8: ean8, code_128: code128, code_39: code39, itf, codabar };
const FORMATS = [...Object.keys(DRAW), 'qr_code'];
// Wat de camera teruggeeft (BarcodeDetector of ZXing) naar een soort die we kunnen tekenen; '' = kan niet.
const formatOf = (f) => { const k = String(f || '').toLowerCase(); return FORMATS.includes(k) ? k : ''; };
// Zelf getypt: aan het nummer zien welke soort het is. Klopt het controlecijfer, dan is het een gewone streepjescode.
function guess(code) { return eanOk(code) ? (code.length === 8 ? 'ean_8' : 'ean_13') : 'code_128'; }
const tidy = (s) => String(s == null ? '' : s).trim().replace(/[\s\u00a0]+/g, ' ');
// Geeft { bars } of { grid }, of null.
function draw(card) {
  const code = String((card && card.code) || '');
  if (card && card.fmt === 'qr_code') { const grid = qr(code); return grid ? { grid } : null; }
  const f = card && DRAW[card.fmt], bars = f ? f(code) : null;
  return bars ? { bars } : null;
}
// Als svg, met de witte rand die een scanner nodig heeft. width: hoeveel css-punten er zijn, dpr: hoe scherp het scherm is.
// Elk streepje wordt een heel aantal schermpunten breed, anders ziet de scanner ongelijke streepjes.
function svg(card, width = 300, dpr = 2) {
  const d = draw(card); if (!d) return '';
  const pad = d.grid ? 4 : 10, n = (d.grid ? d.grid.length : d.bars.length) + pad * 2, px = Math.max(1, Math.floor((width * dpr) / n)) / dpr, W = Math.round(n * px * 1000) / 1000;
  const runs = (s, y, h) => { let o = ''; for (const m of s.matchAll(/1+/g)) o += `M${m.index + pad} ${y}h${m[0].length}v${h}h-${m[0].length}z`; return o; };
  const H = d.grid ? n : Math.round((110 / px) * 10) / 10, path = d.grid ? d.grid.map((r, i) => runs(r.join(''), i + pad, 1)).join('') : runs(d.bars, 0, H);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${d.grid ? W : 110}" viewBox="0 0 ${n} ${H}" preserveAspectRatio="none" shape-rendering="crispEdges" aria-hidden="true"><path fill="#fff" d="M0 0h${n}v${H}H0z"/><path fill="#000" d="${path}"/></svg>`;
}
const valid = (c) => !!c && typeof c === 'object' && typeof c.id === 'string' && typeof c.name === 'string' && typeof c.code === 'string' && c.code.length > 0 && c.code.length <= 220 && FORMATS.includes(c.fmt);
// Nummer in groepjes, zodat je het kunt voorlezen.
const spoken = (s) => (isNum(s) ? (s.length === 13 ? s.replace(/^(.)(.{6})(.{6})$/, '$1 $2 $3') : s.replace(/(.{4})(?=.)/g, '$1 ')) : s);

// Welke kaart hoort bij deze winkel? "AH" en "Bonuskaart" zijn ook Albert Heijn.
const key = (s) => { const k = String(s || '').toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, ''); return /^(ah|bonus|bonuskaart|ahbonuskaart|albertheijn(togo|xl)?)$/.test(k) ? 'albertheijn' : /^jumbo(extras?|city|foodmarkt)?$/.test(k) ? 'jumbo' : k; };
const forShop = (cards, shop) => { const k = key(shop); return (k && (cards || []).find((c) => key(c.name) === k)) || null; };

// ZXing 0.21.3 (de lezer op de iPhone) heeft een fout: staat er links van de streepjes iets donkers, dan ziet hij bij Code 128 het
// begin van een nummer met alleen cijfers aan voor een ander begin en leest hij de kaart nooit. Dit is dezelfde zoekactie, maar goed.
const STARTS = [[103, [2, 1, 1, 4, 1, 2]], [104, [2, 1, 1, 2, 1, 4]], [105, [2, 1, 1, 2, 3, 2]]];
function findStart(row) { // geeft [begin, eind, startteken] of null
  const size = row.getSize(), runs = [];
  let at = row.getNextSet(0), from = at, dark = true;
  for (let i = at; i <= size; i++) {
    if (i < size && row.get(i) === dark) continue;
    runs.push([from, i - from]); from = i; dark = !dark;
    if (i === size) break;
    if (runs.length < 6 || dark === false) continue; // alleen net na een witte streep: zwart-wit-zwart-wit-zwart-wit
    const six = runs.slice(-6), start = six[0][0], unit = (i - start) / 11;
    if (unit < 1) continue;
    let best = null, low = 0.25;
    for (const [code, pat] of STARTS) {
      let t = 0;
      for (let k = 0; k < 6; k++) { const d = Math.abs(six[k][1] - pat[k] * unit); if (d > 0.7 * unit) { t = Infinity; break; } t += d; }
      if (t / (i - start) < low) { low = t / (i - start); best = code; }
    }
    if (best && row.isRange(Math.max(0, start - Math.floor((i - start) / 2)), start, false)) return [start, i, best];
  }
  return null;
}
function fixZXing(Z) {
  const R = Z && Z.Code128Reader;
  if (!R || R.fixed || typeof R.findStartPattern !== 'function') return;
  R.fixed = true;
  R.findStartPattern = (row) => { const r = findStart(row); if (!r) throw new Z.NotFoundException(); return Int32Array.from(r); };
}

// Vier manieren om naar hetzelfde beeld te kijken; om de beurt, want elke kaart en elk licht is anders. Gemeten met nagemaakte
// camerabeelden: gewoon, streepjes in de hoogte samengevat (tegen ruis en scheef houden), zachter (voor QR), en gekanteld.
// gray: grijswaarden (w x h). Geeft { d, w, h, hybrid, hard }.
const LOOKS = 4;
const toGray = (rgba) => { const o = new Uint8ClampedArray(rgba.length / 4); for (let i = 0, k = 0; k < o.length; i += 4, k++) o[k] = (rgba[i] * 77 + rgba[i + 1] * 150 + rgba[i + 2] * 29) >> 8; return o; };
function flat(d, w, h) { // per vier regels het gemiddelde
  const H = Math.floor(h / 4), o = new Uint8ClampedArray(w * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < w; x++) { const i = 4 * y * w + x; o[y * w + x] = (d[i] + d[i + w] + d[i + 2 * w] + d[i + 3 * w]) >> 2; }
  return { d: o, w, h: H, hybrid: false, hard: true };
}
function soft(d, w, h) { // per blokje van drie bij drie het gemiddelde
  const t = new Uint16Array(w * h), o = new Uint8ClampedArray(d);
  for (let y = 0; y < h; y++) for (let x = 1, i = y * w + 1; x < w - 1; x++, i++) t[i] = d[i - 1] + d[i] + d[i + 1];
  for (let y = 1; y < h - 1; y++) for (let x = 1, i = y * w + 1; x < w - 1; x++, i++) o[i] = (t[i - w] + t[i] + t[i + w]) / 9;
  return { d: o, w, h, hybrid: true, hard: false };
}
function turned(d, w, h) { const o = new Uint8ClampedArray(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) o[x * h + (h - 1 - y)] = d[y * w + x]; return o; }
function look(gray, w, h, n) {
  n %= LOOKS;
  return n === 0 ? { d: gray, w, h, hybrid: true, hard: false } : n === 1 ? flat(gray, w, h) : n === 2 ? soft(gray, w, h) : flat(turned(gray, w, h), h, w);
}

const API = { ean13, ean8, code128, code39, itf, codabar, qr, draw, svg, guess, formatOf, valid, tidy, spoken, forShop, eanOk, findStart, fixZXing, toGray, look, LOOKS, FORMATS };
if (typeof module !== 'undefined' && module.exports) module.exports = API; else globalThis.Cards = API;
