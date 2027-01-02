// "Maak mijn lijstje goedkoper": dezelfde soort van een goedkoper merk, zelf aan of uit te tikken, en precies terug te zetten.
const setup = require('./harness');
const P = (n, p, s, b) => ({ n, p, s, b });
const shops = [{ n: 'jumbo', d: [P('Honig Spaghetti', 2.05, '500 g', 'Honig'), P('Jumbo Spaghetti', 0.79, '500 g', 'Jumbo'), P('Jumbo Spaghetti volkoren', 0.59, '500 g', 'Jumbo'), P('Campina Halfvolle melk', 1.49, '1 l', 'Campina'), P('Jumbo Halfvolle melk', 1.05, '1 l', 'Jumbo'), P('Jumbo Volle melk', 0.95, '1 l', 'Jumbo'), P('Unox Knakworst Knaks', 2.49, '400 g', 'Unox'), P('Jumbo Knakworst', 1.69, '400 g', 'Jumbo')] },
  { n: 'dirk', d: [P('Honig Spaghetti', 1.99, '500 g', 'Honig'), P('1 de Beste Spaghetti', 0.69, '500 g', '1 de Beste'), P('1 de Beste Halfvolle melk', 0.99, '1 l', '1 de Beste')] }];
const routes = (u, r) => (setup.isKw(u) ? r(setup.kw(shops, u)) : null);
const it = (id, name, pm, x = {}) => ({ id, ean: '', name, q: name, price: null, pm, qty: 1, done: false, alt: null, ...x });
const lijst = () => [it('sp', 'Honig Spaghetti 500 g', { Jumbo: 2.05, Dirk: 1.99 }), it('me', 'Campina Halfvolle melk 1 l', { Jumbo: 1.49 }, { qty: 2 }), it('kn', 'Unox Knakworst Knaks 400 g', { Jumbo: 2.49 }), { id: 'ka', ean: '', name: 'Kaas', price: null, pm: {}, qty: 1, done: false, alt: null }];
(async () => {
  let t;
  const begin = async (lists, ls = {}, r = routes) => { t = setup({ routes: r, ls: { introDone: 'true', lists: JSON.stringify(lists), ...ls } }); await t.wait(60); };
  const L = () => JSON.parse(t.ls.lists || '{}'), all = () => Object.values(L()).flat(), vind = (id) => all().find((x) => x.id === id);
  const blad = () => t.strip(t.mk('sShBody').innerHTML).replace(/\u00a0/g, ' '), open = async () => { t.click('cheapBtn'); for (let i = 0; i < 60 && (i === 0 || /Even kijken/.test(blad())); i++) await t.wait(50); };
  const sh = async (s, d = {}) => { t.click('sSheet', { s, ...d }); await t.wait(30); }, rij = (re) => blad().split(/(?=(?:\d+× )?(?:1 de Beste|Jumbo) )/).find((x) => re.test(x)) || '';
  const ok = (c, n) => t.ok(c, n);

  // 1. Nog geen winkel: de goedkoopste winkel telt
  await begin({ '': lijst() });
  ok(t.mk('cheapBtn').hidden === false, 'de knop staat er');
  const voor = t.ls.lists;
  t.click('cheapBtn'); ok(/Goedkoper lijstje.*Even kijken wat goedkoper kan/.test(blad()), 'je ziet dat hij bezig is'); await open();
  ok(/1 de Beste Spaghetti 500 g in plaats van Honig Spaghetti 500 g bij Dirk/.test(blad()) && /0,69.*1,30 minder/.test(rij(/Spaghetti/)), 'spaghetti: ' + rij(/Spaghetti/));
  ok(/2× 1 de Beste Halfvolle melk 1 l/.test(blad()) && /1,98.*1,00 minder/.test(rij(/melk/)), 'melk telt twee keer: ' + rij(/melk/));
  ok(!/volkoren|Volle melk 1/.test(blad()), 'geen volkoren en geen volle melk');
  ok(/Lijkt erop, maar is net anders.*Jumbo Knakworst 400 g in plaats van Unox Knakworst Knaks/.test(blad()), 'knakworst staat apart');
  ok((t.mk('sShBody').innerHTML.match(/aria-checked="true"/g) || []).length === 2 && /Wissel 2 producten: € ?2,30 minder/.test(blad()), 'zeker staat aan, lijkt erop staat uit: ' + blad().slice(-130));
  ok(/1 product heeft nog geen prijs/.test(blad()), 'Kaas is nog geen product');
  ok(t.ls.lists === voor, 'er is nog niets veranderd');
  // 2. Aan en uit tikken
  await sh('goed', { v: '0' }); ok(/Wissel 1 product: € ?1,00 minder/.test(blad()), 'eentje uit: ' + blad().slice(-130));
  await sh('goed', { v: '1' }); ok(/Tik aan wat je wilt wisselen/.test(blad()) && /data-s="goeddo" disabled/.test(t.mk('sShBody').innerHTML), 'alles uit: de knop doet niets');
  for (const v of '012') await sh('goed', { v });
  ok(/Wissel 3 producten: € ?3,10 minder/.test(blad()), 'alle drie aan');
  // 3. Wisselen
  await sh('goeddo');
  ok(vind('sp').name === '1 de Beste Spaghetti 500 g' && vind('sp').pm.Dirk === 0.69 && !vind('sp').pm.Jumbo, 'spaghetti gewisseld, met de prijs van het nieuwe product: ' + JSON.stringify(vind('sp')));
  ok(vind('me').name === '1 de Beste Halfvolle melk 1 l' && vind('me').qty === 2 && vind('kn').name === 'Jumbo Knakworst 400 g' && vind('ka').name === 'Kaas', 'melk houdt 2 stuks, kaas blijft');
  ok(all().map((x) => x.id).join() === 'sp,me,kn,ka', 'iedereen staat op zijn plek');
  ok(/^3 gewisseld: € ?3,10 minder$/.test(t.mk('toast').textContent.replace(/\u00a0/g, ' ')) && t.mk('toastBtn').textContent === 'Terugzetten', 'melding: ' + t.mk('toast').textContent);
  // 4. Terugzetten: precies zoals het was
  await begin({ '': lijst() }); await open(); await sh('goeddo'); t.click('toastBtn'); await t.wait(30);
  const kaal = (a) => a.map((x) => [x.id, x.name, x.q, x.qty, x.price, x.pm]);
  ok(JSON.stringify(kaal(all())) === JSON.stringify(kaal(lijst())), 'teruggezet: ' + all().map((x) => x.name).join(', '));

  // 5. Alles bij één winkel: alleen van die winkel
  await begin({ Jumbo: lijst().map((x) => ({ ...x, price: x.pm.Jumbo || null })) }); await open();
  ok(/ander merk, bij Jumbo/.test(blad()) && /Jumbo Spaghetti 500 g/.test(blad()) && !/1 de Beste/.test(blad()), 'bij Jumbo blijft het Jumbo: ' + blad().slice(0, 200));
  await sh('goeddo'); ok(L().Jumbo.length === 4 && vind('sp').name === 'Jumbo Spaghetti 500 g' && vind('sp').price === 0.79, 'op het lijstje van Jumbo, met die prijs');
  // 6. Het nieuwe product staat er al: aantal erbij, en terugzetten haalt dat er weer af
  await begin({ '': [...lijst(), it('al', '1 de Beste Spaghetti 500 g', { Dirk: 0.69 })] }); await open(); await sh('goeddo');
  ok(!vind('sp') && vind('al').qty === 2 && all().length === 4, 'samengevoegd met wat er al stond');
  t.click('toastBtn'); await t.wait(30); ok(vind('al').qty === 1 && all()[0].id === 'sp' && all().length === 5, 'en weer terug op zijn oude plek');
  // 7. Gescand product: terug te vinden aan merk en naam
  await begin({ '': [it('sc', 'Honig Spaghetti 500 g', { Dirk: 1.99 }, { ean: '8710000000001', q: '', img: 'x', mq: { name: 'Spaghetti', brand: 'Honig', qty: '500 g' } })] }); await open();
  ok(/1 de Beste Spaghetti/.test(blad()), 'gescand product: ' + blad()); await sh('goeddo'); ok(vind('sc').ean === '' && !vind('sc').mq && !vind('sc').img, 'streepjescode en foto van het oude product zijn weg');
  // 8. Allergie ingevuld
  await begin({ '': lijst() }, { prefs: JSON.stringify({ allergens: ['gluten'] }) }); await open(); ok(/Je hebt een allergie ingevuld\. Controleer bij een ander merk altijd de verpakking/.test(blad()), 'allergie: controleer de verpakking');
  // 9. Al het goedkoopste
  await begin({ '': [it('x', '1 de Beste Spaghetti 500 g', { Dirk: 0.69 })] }); await open(); ok(/Je lijstje is al goedkoop.*We vonden niets goedkopers/.test(blad()) && !/Wissel/.test(blad()), 'niets te winnen: ' + blad());
  // 10. Geen internet
  await begin({ '': lijst() }, {}, () => { throw new Error('offline'); }); const was = t.ls.lists; await open(); ok(/Het lukte nu niet.*Probeer het zo nog eens/.test(blad()) && t.ls.lists === was, 'zonder internet: ' + blad());
  // 11. Geen knop als er niets te vergelijken is, of in de winkel
  await begin({ '': [{ id: 'ka', ean: '', name: 'Kaas', price: null, pm: {}, qty: 1, done: false }] }); ok(t.mk('cheapBtn').hidden === true, 'zonder prijzen geen knop');
  // 12. Dichtgedaan tijdens het zoeken: er springt niets meer open
  await begin({ '': lijst() }); t.click('cheapBtn'); await sh('close'); await t.wait(700); ok(t.mk('sSheet').hidden === true, 'dicht blijft dicht');
})().catch((e) => { console.error(e); process.exitCode = 1; });
