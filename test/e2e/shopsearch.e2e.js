// Lijstjes: winkel zoeken; een winkel zonder supermarktprijzen haalt meteen producten op uit open bronnen.
const setup = require('./harness');
const OP = 'https://prices.openfoodfacts.org/api/v1/';
const LOCS = { total: 3, items: [
  { id: 11, osm_name: 'Buurtwinkel Kok', osm_brand: null, osm_address_country_code: 'NL', osm_address_city: 'Utrecht', price_count: 2 },
  { id: 12, osm_name: 'Buurtwinkel Koken', osm_brand: null, osm_address_country_code: 'NL', osm_address_city: 'Zeist', price_count: 40 },
  { id: 13, osm_name: 'Buurtwinkel Kok', osm_brand: null, osm_address_country_code: 'FR', osm_address_city: 'Parijs', price_count: 9 },
] };
const PRICES = { total: 2, items: [
  { type: 'PRODUCT', currency: 'EUR', price: 1.09, date: '2026-11-20', product_code: '8710400011111', product: { product_name: '<b>Melk</b> halfvol', quantity: '1 l' }, location: { osm_address_city: 'Utrecht', osm_address_country_code: 'NL' } },
  { type: 'PRODUCT', currency: 'EUR', price: 2.49, date: '2026-11-21', price_is_discounted: true, product_code: '', product_name: 'Brood bruin', product: null, location: { osm_address_city: 'Utrecht', osm_address_country_code: 'NL' } },
] };
const routes = (mode) => (u, r) => {
  if (u.startsWith(OP + 'locations')) {
    if (mode === 'down') return r({ detail: 'error' }, 503);
    return r(/osm_name__like=Buurtwinkel%20Kok/.test(u) ? LOCS : { total: 0, items: [] });
  }
  if (u.startsWith(OP + 'prices?location_id=11')) return r(PRICES);
  if (u.startsWith(OP + 'prices')) return r({ items: [] });
};
const lists = { Jumbo: [{ id: 'a', ean: '', name: 'Kaas', price: 4.5, qty: 1, done: false }] };
const opCalls = (t) => t.calls.filter((c) => c.startsWith(OP));
const openPick = (t) => { if (t.mk('basketCard').hidden) t.click('listPickHead'); }; // winkel zoeken zit in "Waar haal je het?"
(async () => {
  const ls = { lists: JSON.stringify(lists), listShop: '"Jumbo"' };
  const t = setup({ ls, routes: routes('ok') });
  await t.wait(50);
  t.click('tabList');
  t.ok(t.mk('basketCard').hidden === true, 'keuzescherm eerst dicht');
  openPick(t); await t.wait(10);
  t.ok(t.mk('basketCard').hidden === false && t.mk('shopPanel').hidden === false, 'tik op de kop: winkel zoeken open');
  // 1. tijdens typen: passende winkels
  t.mk('shopName').value = 'LID'; t.fire('shopName', 'input'); await t.wait(10);
  const hits = t.mk('shopHits').innerHTML;
  t.ok(/data-pick="Lidl"/.test(hits) && /data-pick="Lidl Duitsland"/.test(hits) && hits.indexOf('"Lidl"') < hits.indexOf('"Lidl Duitsland"'), 'Lidl en Lidl Duitsland, kortste eerst: ' + t.strip(hits));
  t.ok(!/data-new=/.test(hits), 'bestaande winkel: geen knop toevoegen');
  t.mk('shopName').value = 'Buurtwinkel Kok'; t.fire('shopName', 'input'); await t.wait(10);
  t.ok(/data-new="Buurtwinkel Kok"/.test(t.mk('shopHits').innerHTML) && /Buurtwinkel Kok.*toevoegen/.test(t.strip(t.mk('shopHits').innerHTML)), 'onbekende winkel: knop toevoegen: ' + t.strip(t.mk('shopHits').innerHTML));
  // 2. winkel met supermarktprijzen kiezen: geen zoekactie bij Open Prices
  t.mk('shopName').value = 'lid'; t.fire('shopName', 'input');
  t.click('shopHits', { pick: 'Lidl' }); await t.wait(50);
  t.ok(ls.listShop === '"Lidl"' && t.mk('basketCard').hidden === true && (JSON.parse(ls.lists).Lidl || []).length === 1, 'Lidl gekozen (kaas mee), keuzescherm dicht');
  t.ok(opCalls(t).length === 0 && !t.mk('shopFound').innerHTML, 'supermarkt met prijzen: niets extra opgehaald');
  // 3. nieuwe winkel: toevoegen en meteen zoeken in open bronnen
  openPick(t);
  t.mk('shopName').value = 'Buurtwinkel Kok'; t.fire('shopName', 'input'); t.submit('shopAdd');
  t.ok(/Zoeken naar producten van Buurtwinkel Kok/.test(t.strip(t.mk('shopFound').innerHTML)), 'eerst: bezig met zoeken');
  await t.wait(150);
  t.ok(JSON.parse(ls.customShops).includes('Buurtwinkel Kok') && ls.listShop === '"Buurtwinkel Kok"', 'winkel toegevoegd en gekozen');
  t.ok(opCalls(t).some((c) => /locations\?osm_name__like=Buurtwinkel%20Kok/.test(c)), 'vestigingen gezocht op de winkelnaam');
  t.ok(opCalls(t).some((c) => /prices\?location_id=11&/.test(c)) && !opCalls(t).some((c) => /location_id=1[23]\b/.test(c)), 'alleen prijzen van deze winkel in Nederland (niet Koken, niet Frankrijk)');
  const f = t.mk('shopFound').innerHTML, fs = t.strip(f);
  t.ok(/Gevonden bij Buurtwinkel Kok/.test(fs) && /2 producten/.test(fs), 'kop met aantal: ' + fs.slice(0, 120));
  t.ok(/&lt;b&gt;Melk&lt;\/b&gt; halfvol/.test(f) && !/<b>Melk/.test(f), 'naam uit Open Prices veilig getoond');
  t.ok(/Brood bruin/.test(fs) && /€ 2,49/.test(fs) && /aanbieding/.test(fs) && /€ 1,09/.test(fs) && !/Open Prices/.test(fs) && /Utrecht/.test(fs), 'prijs, plaats en aanbieding: ' + fs);
  t.ok(JSON.parse(ls.shopFinds)['Buurtwinkel Kok'].items.length === 2, 'bewaard op de telefoon');
  // 4. plusje: op het lijstje
  const idx = (f.match(/data-sfadd="(\d+)"[^>]*aria-label="[^"]*Brood bruin/) || [])[1];
  t.click('shopFound', { sfadd: idx }); await t.wait(10);
  const mine = (JSON.parse(ls.lists)['Buurtwinkel Kok'] || []).find((x) => x.name === 'Brood bruin');
  t.ok(mine && mine.price === 2.49, 'Brood bruin op het lijstje met prijs');
  // 5. bekende winkel zonder supermarktprijzen, in andere hoofdletters: geen dubbele winkel, wel zoeken; niets gevonden = eerlijk
  openPick(t);
  t.mk('shopName').value = 'hema'; t.fire('shopName', 'input'); t.submit('shopAdd'); await t.wait(150);
  t.ok(ls.listShop === '"Hema"' && !JSON.parse(ls.customShops).some((x) => x.toLowerCase() === 'hema'), 'hema wordt Hema, geen nieuwe winkel');
  t.ok(opCalls(t).some((c) => /osm_name__like=Hema/.test(c)), 'Hema heeft geen supermarktprijzen: wel gezocht');
  t.ok(/Niets gevonden/.test(t.strip(t.mk('shopFound').innerHTML)), 'niets gevonden: dat staat er: ' + t.strip(t.mk('shopFound').innerHTML));
  t.click('shopFound', { sfhide: '1' }); await t.wait(10);
  t.ok(!t.mk('shopFound').innerHTML && JSON.parse(ls.shopFinds).Hema.hidden === true, 'verbergen: weg, en dat wordt onthouden');
  const before = opCalls(t).length;
  t.fire('listShop', 'change', { target: { value: 'Jumbo' } }); t.fire('listShop', 'change', { target: { value: 'Hema' } }); await t.wait(100);
  t.ok(opCalls(t).length === before && !t.mk('shopFound').innerHTML, 'Hema later weer kiezen: niet opnieuw zoeken, blijft verborgen');
  // 6. bewaard: later opnieuw open zonder nieuwe verzoeken
  const ls2 = { ...ls, lists: JSON.stringify({ 'Buurtwinkel Kok': [{ id: 'z', ean: '', name: 'Brood bruin', price: 2.49, qty: 1, done: false }] }), listShop: '"Buurtwinkel Kok"' };
  const u = setup({ ls: ls2, routes: routes('ok') });
  await u.wait(50);
  u.ok(/Gevonden bij Buurtwinkel Kok/.test(u.strip(u.mk('shopFound').innerHTML)) && opCalls(u).length === 0, 'na opnieuw openen: resultaten er nog, zonder verzoeken');
  // 7. Open Prices onbereikbaar: winkel toch toegevoegd, melding, geen hangende laadtekst
  const d = setup({ ls: { lists: JSON.stringify(lists), listShop: '"Jumbo"' }, routes: routes('down') });
  await d.wait(50);
  d.click('tabList'); openPick(d);
  d.mk('shopName').value = 'Testwinkel'; d.fire('shopName', 'input'); d.click('shopHits', { new: 'Testwinkel' }); await d.wait(150);
  const ds = d.strip(d.mk('shopFound').innerHTML);
  d.ok(JSON.parse(d.ls.customShops).includes('Testwinkel') && /gebruikersprijzen zijn nu niet bereikbaar/.test(ds) && !/Zoeken naar/.test(ds), 'zonder Open Prices: ' + ds);
  d.ok(/data-sfre="1"/.test(d.mk('shopFound').innerHTML), 'knop opnieuw zoeken');
})().catch((e) => { console.error(e); process.exitCode = 1; });
