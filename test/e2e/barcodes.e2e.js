// Meer producten op barcode: dierenvoer, boeken, muziek en (als laatste) UPCitemdb.
const setup = require('./harness');
const BOOK = { 'ISBN:9780140328721': { title: 'Fantastic Mr. Fox', authors: [{ name: 'Roald Dahl' }], number_of_pages: 96, cover: { medium: 'https://covers.openlibrary.org/b/id/8739161-M.jpg' } } };
const CD = { releases: [{ id: 'r1', score: 100, title: '25', 'artist-credit': [{ name: 'Adele' }], barcode: '602537479870', media: [{ format: 'CD' }] }] };
const UPC = { code: 'OK', total: 1, items: [{ ean: '4002293401102', title: 'Steinel heteluchtpistool HL 1620 S', brand: 'Steinel', images: ['https://shop.example/a.jpg'] }] };
const PET = { status: 1, product: { product_name: 'Hondenbrokken kip', brands: 'Yarrah', quantity: '2 kg' } };
const CAT = { v: 1, updated: '2026-12-01T21:05:00Z', shard: 2000, shops: ['Coolblue'], items: [['Samsung RB34C600ESA koelkast', 64900, 0, '8806094955121']] };
const SRV = 'https://srv.test/';
let mbHits = 0;
const mk = (o = {}) => setup({
  scripts: 'load', navigator: { mediaDevices: { getUserMedia() {} } },
  extra: { CATALOG_BASE: 'https://cat.test/', ...(o.server ? { BOL_BASE: SRV } : {}) },
  routes: (u, r) => {
    if (u.startsWith(SRV)) {
      if (u === SRV + 'status') return r({ ok: false, bol: false, error: 'BOL_CLIENT_ID en BOL_CLIENT_SECRET zijn nog niet ingesteld' });
      if (u.startsWith(SRV + 'ean/')) return r({ found: false, disabled: true }, 404);
      if (u.startsWith(SRV + 'zoek')) return r({ items: [], disabled: true });
      if (u.startsWith(SRV + 'mb/')) return r(u.endsWith('0602537479870') ? CD : { releases: [] });
      if (u.startsWith(SRV + 'upc/')) return o.upcLimit ? r({ error: 'limiet' }, 429) : r(u.endsWith('4002293401102') ? UPC : { code: 'OK', total: 0, items: [] });
    }
    if (u === 'https://cat.test/catalog.json') return r(JSON.parse(JSON.stringify(CAT)));
    if (u === 'https://cat.test/links/0.json') return r(['https://aff.test/cb']);
    if (u.includes('openpetfoodfacts.org/api/v2/product/8714265000263')) return r(PET);
    if (u.includes('/api/v2/product/3017620422003')) return r({ status: 1, product: { product_name: 'Nutella', nutriscore_grade: 'e', categories_tags: ['en:spreads'], allergens_tags: [], ingredients_analysis_tags: [], states_tags: [], labels_tags: [], ingredients_tags: [] } });
    if (u.includes('/api/v2/product/')) return r({ status: 0 });
    if (u.startsWith('https://openlibrary.org/api/books')) return o.olDown ? r({}, 503) : r(u.includes('ISBN:9780140328721') ? BOOK : {});
    if (u.startsWith('https://musicbrainz.org/ws/2/release/')) { mbHits++; if (o.mbThrow) throw new TypeError('Load failed'); if (o.mb503 && (o.mb503 === 'altijd' || mbHits === 1)) return r({ error: 'busy' }, 503); return r(u.includes('602537479870') ? CD : { releases: [] }); }
    if (u.startsWith('https://api.upcitemdb.com/')) throw new TypeError('Load failed'); // UPCitemdb weigert browsers (CORS)
    if (u.includes('prices.openfoodfacts')) return r({ items: [], total: 0 });
    if (setup.isKw(u)) return r(setup.kw([{ n: 'plus', d: [{ n: 'Yarrah hondenbrokken kip 2 kg', l: 'y1', p: 12.49, s: '2 kg' }] }], u));
    if (u.startsWith('https://search.openfoodfacts.org/')) return r({ count: 2, hits: [{ nutriscore_grade: 'a' }, { nutriscore_grade: 'b' }] });
  },
});
const ext = (t, from) => t.calls.slice(from).filter((u) => /openlibrary\.org|musicbrainz\.org|upcitemdb\.com|srv\.test\/(mb|upc)/.test(u)).map((u) => (u.startsWith(SRV) ? 'server/' + u.slice(SRV.length).split('/')[0] : new URL(u).host));
const prod = (t) => t.strip(t.mk('prod').innerHTML);
(async () => {
  const t = mk();
  // 1. boek: Open Library, geen muziek of UPCitemdb
  let n = t.calls.length;
  await t.scan('9780140328721'); await t.wait(400);
  t.ok(/Fantastic Mr\. Fox/.test(prod(t)) && /Roald Dahl/.test(prod(t)), 'boek gevonden via Open Library: ' + prod(t).slice(0, 90));
  t.ok(JSON.stringify(ext(t, n)) === '["openlibrary.org"]', 'alleen Open Library gevraagd: ' + ext(t, n));
  t.ok(!t.calls.some((u) => String(u).includes('koopwizer')), 'een boek: niets naar KoopWizer');
  t.ok(!/Open Library/.test(t.mk('pricesNote').textContent), 'bronnen staan alleen onderaan en bij Meer: ' + t.mk('pricesNote').textContent.slice(-120));
  // 2. muziek: MusicBrainz, UPCitemdb niet nodig
  n = t.calls.length;
  await t.scan('0602537479870'); await t.wait(400);
  t.ok(/Adele – 25/.test(prod(t)), 'cd gevonden via MusicBrainz: ' + prod(t).slice(0, 80));
  t.ok(JSON.stringify(ext(t, n)) === '["musicbrainz.org"]', 'alleen MusicBrainz gevraagd: ' + ext(t, n));
  // 3. iets anders, zonder eigen server: alleen MusicBrainz; UPCitemdb niet (weigert browsers)
  n = t.calls.length;
  await t.scan('4002293401102'); await t.wait(400);
  t.ok(JSON.stringify(ext(t, n)) === '["musicbrainz.org"]', 'zonder eigen server geen UPCitemdb: ' + ext(t, n));
  // 3b. met eigen server: MusicBrainz (niets), dan UPCitemdb via de server
  const sv = mk({ server: true });
  n = sv.calls.length;
  await sv.scan('4002293401102'); await sv.wait(400);
  sv.ok(/Steinel heteluchtpistool/.test(prod(sv)), 'gereedschap gevonden via UPCitemdb (eigen server): ' + prod(sv).slice(0, 80));
  sv.ok(JSON.stringify(ext(sv, n)) === '["musicbrainz.org","server/upc"]', 'volgorde MusicBrainz, dan UPCitemdb via de server: ' + ext(sv, n));
  sv.ok(!/shop\.example/.test(sv.mk('prod').innerHTML), 'geen plaatjes van willekeurige websites');
  sv.ok(!/bol/.test(sv.mk('pricesNote').textContent), 'bol nog niet ingesteld: geen bol-melding');
  // 3c. MusicBrainz te druk (503): met server via de server
  const busy = mk({ server: true, mb503: 'altijd' }); mbHits = 0;
  n = busy.calls.length;
  await busy.scan('0602537479870'); await busy.wait(400);
  busy.ok(/Adele – 25/.test(prod(busy)) && ext(busy, n).includes('server/mb'), 'MusicBrainz te druk: via de eigen server gevonden: ' + ext(busy, n));
  // 3d. zonder server: één keer opnieuw na ruim een seconde
  const again = mk({ mb503: 'eerste' }); mbHits = 0;
  await again.scan('0602537479870'); await again.wait(1800);
  again.ok(/Adele – 25/.test(prod(again)) && mbHits === 2, 'MusicBrainz te druk: na een seconde opnieuw gelukt (' + mbHits + ' vragen)');
  // 4. dierenvoer: Open Pet Food Facts, met supermarktprijs, extra bronnen niet nodig
  n = t.calls.length;
  await t.scan('8714265000263'); await t.wait(400);
  t.ok(/Hondenbrokken kip/.test(prod(t)), 'dierenvoer via Open Pet Food Facts: ' + prod(t).slice(0, 80));
  t.ok(/€ 12,49/.test(t.strip(t.mk('prices').innerHTML)), 'met de naam ook de supermarktprijs gevonden');
  t.ok(ext(t, n).length === 0, 'geen extra bronnen nodig');
  // 5. bekend in de webshopcatalogus: barcode niet naar buiten sturen
  n = t.calls.length;
  await t.scan('8806094955121'); await t.wait(400);
  t.ok(ext(t, n).length === 0, 'catalogus kent hem: geen extra bronnen gevraagd');
  // 6. bekend bij Open Food Facts: extra bronnen niet nodig
  n = t.calls.length;
  await t.scan('3017620422003'); await t.wait(400);
  t.ok(ext(t, n).length === 0, 'Open Food Facts kent hem: geen extra bronnen gevraagd');
  // 7. alles stuk of op: gewoon "onbekend product", geen vastloper
  const d = mk({ server: true, mbThrow: true, upcLimit: true });
  await d.scan('4002293401102'); await d.wait(400);
  d.ok(/Onbekend product/.test(d.strip(d.mk('prod').innerHTML)), 'zonder bronnen: onbekend product zoals voorheen');
  // 8. testrapport
  const L = (x) => x.els.diagOut.innerHTML.split('</li>').map(x.strip).find((l) => /Boeken, muziek/.test(l)) || '';
  const g = mk();
  g.click('diagBtn'); await g.wait(900);
  g.ok(/^✓ Boeken, muziek en meer.*Open Library: werkt.*MusicBrainz: werkt.*UPCitemdb: doet mee zodra je eigen server is ingesteld/.test(L(g)), 'testrapport zonder eigen server: ' + L(g));
  const gs = mk({ server: true });
  gs.click('diagBtn'); await gs.wait(900);
  gs.ok(/^✓ Boeken, muziek en meer.*UPCitemdb: werkt via je eigen server/.test(L(gs)), 'testrapport met eigen server: ' + L(gs));
  const bl = gs.els.diagOut.innerHTML.split('</li>').map(gs.strip).find((l) => /^. bol/.test(l)) || '';
  gs.ok(/^! bol.*nog niet ingesteld/.test(bl), 'bol zonder sleutels: waarschuwing, geen fout: ' + bl);
  const h = mk({ olDown: true, server: true, upcLimit: true });
  h.click('diagBtn'); await h.wait(900);
  h.ok(/^! Boeken, muziek en meer/.test(L(h)) && /Open Library: fout 503/.test(L(h)) && /UPCitemdb: limiet/.test(L(h)), 'testrapport met wat niet werkt: ' + L(h));
})();
