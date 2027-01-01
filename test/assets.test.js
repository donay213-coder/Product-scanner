const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const pub = (...p) => path.join(root, 'public', ...p);

function pngSize(file) {
  const b = fs.readFileSync(file);
  assert.strictEqual(b.slice(1, 4).toString(), 'PNG', `${file} is geen PNG`);
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20), colorType: b[25] };
}

test('iPhone-icoon: PNG van 180x180 zonder doorzichtigheid, gekoppeld in de pagina', () => {
  const s = pngSize(pub('icons', 'apple-touch-icon.png'));
  assert.deepStrictEqual([s.w, s.h], [180, 180]);
  assert.ok(s.colorType === 2, 'RGB zonder alfakanaal (iOS maakt doorzichtig zwart)');
  const html = fs.readFileSync(pub('index.html'), 'utf8');
  assert.ok(html.includes('<link rel="apple-touch-icon" href="icons/apple-touch-icon.png">'));
  assert.ok(!html.includes('rel="apple-touch-icon" href="icon.svg"'));
  assert.ok(html.includes('<meta name="apple-mobile-web-app-title" content="Prijsscanner">'));
});

test('manifest: PNG 192 en 512 (any) en een aparte maskable 512, en alle bestanden bestaan', () => {
  const m = JSON.parse(fs.readFileSync(pub('manifest.webmanifest'), 'utf8'));
  const by = (purpose, size) => m.icons.find((i) => i.purpose === purpose && i.sizes === size && i.type === 'image/png');
  assert.ok(by('any', '192x192') && by('any', '512x512') && by('maskable', '512x512'));
  assert.ok(!m.icons.some((i) => /maskable/.test(i.purpose) && i.type === 'image/svg+xml'), 'het SVG-icoon is niet geschikt als maskable');
  for (const i of m.icons) {
    assert.ok(fs.existsSync(pub(i.src)), i.src + ' bestaat');
    if (i.type === 'image/png') { const s = pngSize(pub(i.src)); assert.strictEqual(`${s.w}x${s.h}`, i.sizes, i.src); }
  }
});

test('maskable icoon: de rand (buiten de veilige cirkel) is effen achtergrond', () => {
  const svg = fs.readFileSync(pub('icons', 'icon-maskable.svg'), 'utf8');
  assert.ok(/transform="translate\(51\.2 51\.2\) scale\(0\.8\)"/.test(svg), 'inhoud op 80% en gecentreerd');
});

test('de statische build neemt de iconen mee', () => {
  const b = fs.readFileSync(path.join(root, 'build-static.py'), 'utf8');
  assert.ok(/icons/.test(b));
});

test('privacy: geen Google Fonts of andere lettertypediensten', () => {
  const html = fs.readFileSync(pub('index.html'), 'utf8');
  assert.ok(!/fonts\.(googleapis|gstatic)\.com/.test(html));
});

test('letters: Rubik zit in de app zelf, met licentie, wordt gebouwd, offline bewaard en goed geserveerd', () => {
  for (const f of ['rubik.woff', 'rubik-italic.woff']) {
    assert.strictEqual(fs.readFileSync(pub('fonts', f)).slice(0, 4).toString(), 'wOFF', f + ' is een WOFF-bestand');
  }
  assert.ok(/SIL OPEN FONT LICENSE/i.test(fs.readFileSync(pub('fonts', 'OFL.txt'), 'utf8')), 'licentie naast de letters');
  const html = fs.readFileSync(pub('index.html'), 'utf8');
  assert.ok(/@font-face\{font-family:Rubik;src:url\("?fonts\/rubik\.woff"?\)/.test(html), 'rechte letter');
  assert.ok(/@font-face\{font-family:Rubik;src:url\("?fonts\/rubik-italic\.woff"?\)[^}]*font-style:italic/.test(html), 'schuine letter');
  assert.ok(/body\{[^}]*font-family:Rubik/.test(html.split('===== Rustig')[1] || ''), 'de rustige stijl gebruikt Rubik');
  assert.ok(/'fonts'/.test(fs.readFileSync(path.join(root, 'build-static.py'), 'utf8')), 'de build neemt de letters mee');
  const sw = fs.readFileSync(pub('sw.js'), 'utf8');
  assert.ok(sw.includes("'fonts/rubik.woff'") && sw.includes("'fonts/rubik-italic.woff'"), 'offline bewaard');
  assert.ok(/'\.woff': 'font\/woff'/.test(fs.readFileSync(path.join(root, 'server.js'), 'utf8')), 'server stuurt het juiste type');
});

test('rustige stijl: witte statusbalk en de stijllaag staat achteraan', () => {
  const html = fs.readFileSync(pub('index.html'), 'utf8');
  assert.ok(html.includes('<meta name="theme-color" content="#FFFFFF" media="(prefers-color-scheme: light)">') && /<meta name="theme-color" content="#[0-9A-F]{6}" media="\(prefers-color-scheme: dark\)">/.test(html));
  const css = html.slice(0, html.indexOf('</style>'));
  assert.ok(css.lastIndexOf('===== Rustig') > css.lastIndexOf('Opgeruimd'), 'na de vorige lagen, zodat hij voorgaat');
});

test('Over en privacy: licenties, wat de telefoon verlaat en geen medisch advies', () => {
  const html = fs.readFileSync(pub('index.html'), 'utf8');
  const m = html.match(/<details class="[^"]*" id="aboutBox"[^>]*>([\s\S]*?)<\/details>/);
  assert.ok(m, 'blok Over en privacy');
  const t = m[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  for (const w of ['Open Database License', 'Creative Commons', 'MIT', 'Apache', 'Open Prices', 'KoopWizer', 'PrijsProfeet', 'ZXing', 'Rubik', 'Open Font License']) assert.ok(t.includes(w), w);
  for (const w of ['jsDelivr', 'GitHub', 'unpkg.com', 'IP-adres', 'geen account', 'geen advertenties', 'blijft op dit apparaat', 'nooit verstuurd', 'zoekwoorden', 'geen medisch advies', 'controleer altijd de verpakking']) assert.ok(t.toLowerCase().includes(w.toLowerCase()), w);
});

test('privacy: elke dienst die de app zelf aanroept staat in de privacytekst', () => {
  const html = fs.readFileSync(pub('index.html'), 'utf8');
  const about = (html.match(/<details class="[^"]*" id="aboutBox"[^>]*>([\s\S]*?)<\/details>/) || [, ''])[1];
  const lib = ['match.js', 'shops.js', 'health.js', 'diag.js', 'backup.js', 'search.js', 'barcodes.js', 'koopwizer.js'].map((n) => fs.readFileSync(path.join(root, 'lib', n), 'utf8')).join('\n');
  const script = (html.match(/<script>([\s\S]*)<\/script>/) || [, ''])[1] + lib;
  // adressen die de app zelf ophaalt (fetch, script src), niet de links waar je zelf op tikt
  const auto = new Set([...script.matchAll(/(?:fetch\(|getJSON\(|\.src=|searchUrl[^`]*`)[^`"]*?["`]https:\/\/([a-z0-9.-]+)/gi)].map((x) => x[1]));
  for (const u of script.matchAll(/"https:\/\/((?:cdn\.jsdelivr\.net|raw\.githubusercontent\.com|unpkg\.com|[a-z.]*openfoodfacts\.org))/g)) auto.add(u[1]);
  for (const u of script.matchAll(/`https:\/\/([a-z.]*openfoodfacts\.org)/g)) auto.add(u[1]);
  for (const u of fs.readFileSync(path.join(root, 'lib', 'barcodes.js'), 'utf8').matchAll(/https:\/\/([a-z0-9.-]+)/g)) auto.add(u[1]);
  for (const u of ((script.match(/NONFOOD_DBS=\[([^;]*)\];/) || [, ''])[1]).matchAll(/"(world\.[a-z.]+)"/g)) auto.add(u[1]);
  const name = { 'world.openfoodfacts.org': 'Open Food Facts', 'prices.openfoodfacts.org': 'Open Prices', 'cdn.jsdelivr.net': 'jsDelivr', 'raw.githubusercontent.com': 'GitHub', 'unpkg.com': 'unpkg.com', 'search.openfoodfacts.org': 'search.openfoodfacts.org', 'api.github.com': 'api.github.com',
    'world.openbeautyfacts.org': 'Open Beauty Facts', 'world.openproductsfacts.org': 'Open Products Facts', 'world.openpetfoodfacts.org': 'Open Pet Food Facts',
    'www.koopwizer.com': 'www.koopwizer.com', 'openlibrary.org': 'Open Library', 'covers.openlibrary.org': 'covers.openlibrary.org', 'musicbrainz.org': 'MusicBrainz', 'api.upcitemdb.com': 'UPCitemdb' };
  assert.ok(auto.size >= 5, 'gevonden: ' + [...auto]);
  for (const h of auto) assert.ok(name[h] && about.includes(name[h]), `${h} wordt aangeroepen maar staat niet in de privacytekst`);
});

test('toegankelijkheid: rood leesbaar in donker en knoppen met een raakvlak van minstens 44 pixels', () => {
  const html = fs.readFileSync(pub('index.html'), 'utf8');
  assert.ok(/--red:light-dark\(#d7261e,#ff6b5e\)/.test(html), 'rood in donker: #ff6b5e (6:1 op de donkere kaart)');
  const a11y = (html.match(/\/\* Toegankelijkheid[^*]*\*\/([^<]*)/) || [, ''])[1];
  for (const sel of ['.chips a', '.schips button', '#zoekFilter button', '.oth summary', '#refreshBtn', '.addshop', '.hist button', '.linkbtn'])
    assert.ok(new RegExp(sel.replace(/[.#]/g, '\\$&').replace(' ', '\\s') + '[^{]*\\{[^}]*min-height:44px').test(a11y) || new RegExp(sel.replace(/[.#]/g, '\\$&').replace(' ', '\\s') + '[,{]').test(a11y.split('min-height:44px')[0]), sel + ' minstens 44 pixels');
  assert.ok(/\.chk\{[^}]*width:44px[^}]*min-height:44px/.test(a11y), 'afvinken 44 × 44');
  assert.ok(/\.del::after,\.lnk::after\{[^}]*height:44px/.test(a11y), 'kleine tekstknoppen: groter raakvlak');
  assert.ok(/#allergens \.linkbtn,\.srcinfo summary\{min-height:44px\}/.test(a11y), 'allergieknop en "Over deze prijzen" (specifiekere regels)');
  assert.ok(/\.qty button::after\{[^}]*inset:-5px/.test(a11y), 'plus en min op het lijstje: 34 + 2 × 5 = 44 pixels raakvlak');
});

test('publiceren: elk bestand dat de build naast index.html zet, gaat ook mee naar GitHub Pages', () => {
  const fs = require('fs'), path = require('path');
  const build = fs.readFileSync(path.join(__dirname, '../build-static.py'), 'utf8');
  const wf = fs.readFileSync(path.join(__dirname, '../.github/workflows/app.yml'), 'utf8');
  const copied = [...build.match(/for f in \(([^)]*)\):/)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]).concat('index.html', 'icons', ...[...build.matchAll(/for d in \(([^)]*)\):/g)].flatMap((m) => [...m[1].matchAll(/'([^']+)'/g)].map((x) => x[1])));
  const added = (wf.match(/git add ([^\n]+)/) || ['', ''])[1].split(/\s+/);
  for (const f of copied) assert.ok(added.includes(f), `${f} wordt gebouwd maar niet gepubliceerd`);
});
