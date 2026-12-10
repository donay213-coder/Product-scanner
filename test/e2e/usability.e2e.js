// Gebruiksgemak: Mijn winkels, Laatst bekeken, Vaste boodschappen, Achter elkaar scannen, beginscherm-tip en uitleg.
const setup = require('./harness');
const CODE = '8711200428953', ODD = '8710000000999';
const cjb = [
  { n: 'lidl', d: [{ n: 'Calvé pindakaas', l: 'l1', p: 1.99, s: '350 g' }] },
  { n: 'ah', d: [{ n: 'Calvé Pindakaas', l: 'a1', p: 3.49, s: '350 g' }] },
  { n: 'jumbo', d: [{ n: 'Calvé pindakaas', l: 'j1', p: 3.39, s: '350 g' }] },
];
const routes = (u, r) => {
  if (u.includes(`/api/v2/product/${CODE}.json`)) return r({ status: 1, product: { product_name: 'Pindakaas', brands: 'Calvé', quantity: '350 g', lang: 'nl' } });
  if (u.includes('cdn.jsdelivr.net/gh/supermarkt')) return r(JSON.parse(JSON.stringify(cjb)));
  if (u.startsWith('https://search.openfoodfacts.org/')) return r({ hits: [] });
  if (u.includes('prices.openfoodfacts')) return r({ items: [] });
};
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';
const OLD = { hist: JSON.stringify([{ code: '1', name: 'Oud' }]) }; // bestaande gebruiker: geen uitleg

(async () => {
  // ---------- Uitleg de eerste keer, niet voor bestaande gebruikers ----------
  {
    const t = setup({ routes });
    await t.wait(50);
    t.ok(t.mk('intro').hidden === false && /Scan/.test(t.strip(t.mk('introBody').innerHTML)), 'nieuwe gebruiker: korte uitleg, stap 1 over scannen');
    t.click('introNext'); t.ok(/[Vv]ergelijk/.test(t.strip(t.mk('introBody').innerHTML)), 'stap 2: vergelijken');
    t.click('introNext'); t.ok(/[Ll]ijstje/.test(t.strip(t.mk('introBody').innerHTML)) && /Beginnen/.test(t.mk('introNext').textContent), 'stap 3: lijstjes, knop Beginnen');
    t.click('introNext'); t.ok(t.mk('intro').hidden === true && t.ls.introDone === 'true', 'uitleg dicht en onthouden');
    const u = setup({ routes, ls: { ...OLD } }); await u.wait(50);
    u.ok(u.mk('intro').hidden === true, 'bestaande gebruiker: geen uitleg');
    const v = setup({ routes }); await v.wait(50); v.click('introSkip');
    v.ok(v.mk('intro').hidden === true, 'overslaan kan');
  }

  // ---------- Mijn winkels, Laatst bekeken, Vaste boodschappen ----------
  const ls = { ...OLD };
  const t = setup({ routes, ls });
  await t.scan(CODE); await t.wait(400);
  t.ok(/Lidl/.test(t.strip(t.mk('best').innerHTML)) && /1,99/.test(t.mk('best').innerHTML), 'zonder keuze: goedkoopste van alle winkels (Lidl)');
  let h = t.strip(t.mk('hist').innerHTML);
  t.ok(/Calvé Pindakaas 350 g/.test(h) && /1,99/.test(h) && /Lidl/.test(h) && t.mk('histWrap').hidden === false, 'Laatst bekeken: naam, prijs en winkel: ' + h);

  // Mijn winkels kiezen in Meer
  t.ok(/Albert Heijn/.test(t.mk('myShops').innerHTML) && /Jumbo/.test(t.mk('myShops').innerHTML), 'Mijn winkels: keuzeknoppen voor de supermarkten');
  t.click('myShops', { shop: 'Albert Heijn' }); t.click('myShops', { shop: 'Jumbo' }); await t.wait(100);
  t.ok(JSON.parse(ls.myShops).join('|') === 'Albert Heijn|Jumbo', 'keuze bewaard: ' + ls.myShops);
  t.ok(/2 winkels/.test(t.mk('myShopsSum').textContent), 'samenvatting: ' + t.mk('myShopsSum').textContent);
  const best = t.strip(t.mk('best').innerHTML);
  t.ok(/jouw winkels/.test(best) && /Jumbo/.test(best) && /3,39/.test(best), 'antwoord: goedkoopst bij jouw winkels (Jumbo): ' + best);
  t.ok(/Elders goedkoper: Lidl/.test(best) && /1,99/.test(best), 'wel melden dat het elders goedkoper is');
  const pr = t.mk('prices').innerHTML;
  t.ok(/Andere winkels \(1\)/.test(t.strip(pr)) && pr.indexOf('Lidl') > pr.indexOf('Andere winkels'), 'Lidl ingeklapt onder "Andere winkels"');
  t.ok(pr.indexOf('Jumbo') < pr.indexOf('Andere winkels') && pr.indexOf('Albert Heijn') < pr.indexOf('Andere winkels'), 'jouw winkels bovenaan');
  h = t.strip(t.mk('hist').innerHTML);
  t.ok(/3,39/.test(h) && /Jumbo/.test(h), 'Laatst bekeken volgt jouw winkels: ' + h);

  // Vaste boodschappen: ster op de productkaart
  t.ok(/data-fav/.test(t.mk('prod').innerHTML) && /aria-pressed="false"/.test(t.mk('prod').innerHTML), 'ster op de productkaart');
  t.click('prod', { fav: '1' }); await t.wait(50);
  t.ok(/aria-pressed="true"/.test(t.mk('prod').innerHTML), 'ster aan');
  const favs = JSON.parse(ls.favs);
  t.ok(favs.length === 1 && favs[0].code === CODE && favs[0].p0 === 3.39 && favs[0].shop === 'Jumbo', 'bewaard met prijs bij toevoegen: ' + ls.favs);
  let fv = t.strip(t.mk('favs').innerHTML);
  t.ok(t.mk('favWrap').hidden === false && /Calvé Pindakaas 350 g/.test(fv) && /3,39/.test(fv), 'Vaste boodschappen op het scanscherm: ' + fv);
  t.click('favs', { fadd: 'c:' + CODE }); await t.wait(50);
  const lists = JSON.parse(ls.lists);
  const fl = lists[''] || [];
  t.ok(fl.length === 1 && /Calvé/.test(fl[0].name) && fl[0].ean === CODE && fl[0].pm.Jumbo === 3.39, 'één tik: op je lijstje (nog zonder winkel, Jumbo-prijs bewaard): ' + ls.lists);
  t.click('prod', { fav: '1' }); await t.wait(50);
  t.ok(JSON.parse(ls.favs).length === 0 && t.mk('favWrap').hidden === true, 'ster uit: weg uit Vaste boodschappen');

  // Laatst bekeken: ook zoeken op naam, en met één tik terug
  t.mk('nameInput').value = 'calvé pindakaas'; t.submit('nameForm'); await t.wait(400);
  h = t.mk('hist').innerHTML;
  t.ok(/data-hk="q:calvé pindakaas"/.test(h) && h.indexOf('q:calvé') < h.indexOf('c:' + CODE), 'zoekopdracht bovenaan in Laatst bekeken');
  t.click('hist', { hk: 'c:' + CODE }); await t.wait(400);
  t.ok(/EAN 8711200428953/.test(t.strip(t.mk('prod').innerHTML) + ' ' + t.mk('eanLine').textContent), 'tik: product weer open');
  t.click('histClear'); await t.wait(20);
  t.ok(t.mk('histWrap').hidden === true && JSON.parse(ls.hist).length === 0, 'Laatst bekeken wissen');

  // ---------- Vaste boodschap die sinds toevoegen goedkoper is geworden ----------
  {
    const f = setup({ routes, ls: { ...OLD, myShops: JSON.stringify(['Albert Heijn', 'Jumbo']), favs: JSON.stringify([{ code: CODE, name: 'Calvé Pindakaas 350 g', price: 3.79, p0: 3.79, shop: 'Jumbo' }]) } });
    await f.wait(50);
    f.ok(f.mk('favWrap').hidden === false && /3,79/.test(f.strip(f.mk('favs').innerHTML)), 'vaste boodschappen direct zichtbaar bij openen');
    await f.scan(CODE); await f.wait(400);
    const x = f.strip(f.mk('favs').innerHTML);
    f.ok(/3,39/.test(x) && /▼/.test(x) && /0,40/.test(x), 'prijs gezakt sinds toevoegen (▼ € 0,40): ' + x);
  }

  // ---------- Achter elkaar scannen ----------
  const bls = { ...OLD, myShops: JSON.stringify(['Albert Heijn', 'Jumbo']) };
  const bt = setup({ routes, ls: bls });
  bt.click('batchBtn'); await bt.wait(50);
  bt.ok(bt.mk('batchPanel').hidden === false, 'achter elkaar scannen: paneel open (ook als de camera niet werkt, kun je barcodes typen)');
  bt.mk('eanInput').value = CODE; bt.submit('eanForm'); await bt.wait(400);
  bt.mk('eanInput').value = CODE; bt.submit('eanForm'); await bt.wait(400);
  bt.mk('eanInput').value = ODD; bt.submit('eanForm'); await bt.wait(400);
  const L2 = JSON.parse(bls.lists || '{}');
  const b2 = L2[''] || [];
  bt.ok(b2.length === 1 && b2[0].qty === 2 && b2[0].pm.Jumbo > 0, 'op je lijstje (nog zonder winkel, met de prijzen), twee keer = 2 stuks: ' + bls.lists);
  const bo = bt.strip(bt.mk('batchOut').innerHTML);
  bt.ok(/Calvé Pindakaas 350 g Staat op je lijstje/.test(bo) && /niet gevonden/.test(bo), 'overzicht per scan, onbekend product gemeld: ' + bo);
  bt.ok(/2 op je lijstje/.test(bt.mk('batchCount').textContent), 'teller: ' + bt.mk('batchCount').textContent);
  bt.click('batchStop'); await bt.wait(20);
  bt.ok(bt.mk('batchPanel').hidden === true, 'klaar: paneel dicht');

  // ---------- Tip: zet de app op je beginscherm (alleen iPhone-Safari, één keer) ----------
  {
    const a = setup({ routes, ls: { ...OLD }, navigator: { userAgent: IPHONE, standalone: false } });
    a.ok(a.mk('a2hs').hidden === true, 'tip niet meteen bij openen');
    await a.scan(CODE); await a.wait(400);
    a.ok(a.mk('a2hs').hidden === false, 'iPhone in Safari: tip na de eerste scan');
    a.click('a2hsOk'); a.ok(a.mk('a2hs').hidden === true, 'Oké: weg');
    const b = setup({ routes, ls: { ...OLD }, navigator: { userAgent: IPHONE, standalone: true } });
    await b.scan(CODE); await b.wait(400);
    b.ok(b.mk('a2hs').hidden === true, 'al op het beginscherm: geen tip');
    const c = setup({ routes, ls: { ...OLD } });
    await c.scan(CODE); await c.wait(400);
    c.ok(c.mk('a2hs').hidden === true, 'geen iPhone: geen tip');
  }
})().catch((e) => { console.error(e); process.exitCode = 1; });
