// "melk, brood en kaas" in één keer: meerdere regels op Mijn lijstje en op een samen-lijstje, met een prijs als het zeker is en anders zelf kiezen.
const setup = require('./harness');
const shops = [{ n: 'ah', d: [{ n: 'AH Spaghetti', p: 0.79, s: '500 g', b: 'AH' }, { n: 'AH Halfvolle melk', p: 1.15, s: '1 l', b: 'AH' }, { n: 'AH Volle melk', p: 1.25, s: '1 l', b: 'AH' }, { n: 'AH Bananen', p: 1.69, s: '1 kg', b: 'AH' }, { n: 'AH Pitabroodjes', p: 0.6, s: '4 stuks', b: 'AH' }] },
  { n: 'jumbo', d: [{ n: 'Jumbo Spaghetti', p: 0.69, s: '500 g', b: 'Jumbo' }, { n: 'Jumbo Halfvolle melk', p: 1.05, s: '1 l', b: 'Jumbo' }, { n: 'Jumbo Volle melk', p: 1.19, s: '1 l', b: 'Jumbo' }] }];
const routes = (u, r) => (setup.isKw(u) ? r(setup.kw(shops, u)) : null);
const BOL = 'https://bol.test/';
(async () => {
  let t = setup({ routes, ls: { introDone: 'true' } });
  const { ok, mk, strip } = t, L = () => JSON.parse(t.ls.lists || '{}'), all = () => Object.values(L()).flat(), namen = () => all().map((x) => (x.qty > 1 ? x.qty + '× ' : '') + x.name).join(', ');
  const typ = async (q, ms = 400) => { mk('liName').value = q; t.fire('liName', 'input'); await t.wait(ms); }, enter = async (q, ms = 600) => { mk('liName').value = q; t.submit('listAdd'); await t.wait(ms); };
  const rij = (naam) => mk('listItems').innerHTML.split(/<div class="li(?=[ "])/).find((x) => new RegExp('<strong[^>]*>' + naam).test(x)) || '';
  const id = (re) => (all().find((x) => re.test(x.name)) || {}).id, doe = (act, i) => t.click('listItems', { act, id: i });

  // 1. Typen: je ziet eerst wat de app ervan maakt
  await typ('melk, brood, 2 pakken spaghetti en kaas');
  ok(/4 producten toevoegen Melk · Brood · 2× Spaghetti · Kaas .*Nee, het is één product/.test(strip(mk('liSugg').innerHTML)), 'voorbeeld: ' + strip(mk('liSugg').innerHTML));
  ok(all().length === 0, 'er staat nog niets op het lijstje');
  // 2. Enter: vier regels, de prijs erbij waar het zeker is
  await enter('melk, brood, 2 pakken spaghetti en kaas');
  ok(all().length === 4 && mk('liName').value === '' && mk('liSugg').hidden === true, 'Enter: vier regels: ' + namen());
  ok(/4 toegevoegd/.test(mk('toast').textContent) && mk('toastBtn').textContent === 'Terugzetten', 'melding met Terugzetten');
  const sp = all().find((x) => /Spaghetti/.test(x.name));
  ok(sp && sp.qty === 2 && sp.pm && sp.pm.Jumbo === 0.69 && sp.w === 'Spaghetti', 'spaghetti is zeker: met prijs, aantal 2: ' + JSON.stringify(sp && [sp.name, sp.qty, sp.pm]));
  const melk = all().find((x) => x.name === 'Melk');
  ok(melk && !melk.q && melk.price == null, '"Melk" blijft Melk: de app gokt niet');
  ok(/Kies product/.test(rij('Melk')) && /<div class="sub" hidden>prijs onbekend/.test(rij("Melk")) && !/Kies product/.test(rij('.*Spaghetti')), 'bij Melk staat Kies product, bij spaghetti niet');
  ok(!/Pitabrood/.test(namen()), 'brood wordt geen pitabroodje');
  // 3. Zelf kiezen
  doe('pick', melk.id); await t.wait(500);
  const keus = strip(mk('listItems').innerHTML);
  ok(/Halfvolle melk.*Volle melk/.test(keus) && /Sluiten/.test(keus), 'de keuzes staan eronder, goedkoopste eerst: ' + strip(rij('Melk')).slice(0, 160));
  t.click('listItems', { s: 'lpick', si: '0' }); await t.wait(50);
  ok(/Halfvolle melk/.test(namen()) && all().find((x) => x.id === melk.id).pm.Jumbo === 1.05, 'gekozen: ' + namen());
  doe('edit', melk.id); ok(/Ander product/.test(rij('.*alfvolle')), 'nog te wijzigen met Ander product');
  doe('pick', melk.id); await t.wait(500);
  ok(/Alleen ‘ ?Melk ?’, zonder prijs/.test(strip(mk('listItems').innerHTML)), 'of weer alleen het woord');
  t.click('listItems', { s: 'lpick', si: '-1' }); await t.wait(50);
  ok(all().find((x) => x.id === melk.id).name === 'Melk' && !all().find((x) => x.id === melk.id).q, 'weer gewoon Melk, zonder prijs');
  // 4. Terugzetten haalt alleen weg wat er net bij kwam, en zet het oude aantal terug
  await enter('spaghetti, shampoo en melk', 50);
  ok(all().length === 5 && all().find((x) => x.id === melk.id).qty === 2, 'wat er al op staat telt op: ' + namen());
  doe('tick', id(/Brood/)); t.click('toastBtn'); await t.wait(600);
  ok(all().length === 4 && all().find((x) => x.id === melk.id).qty === 1 && !/Shampoo/.test(namen()), 'teruggezet: ' + namen());
  // 5. Toch één product
  await typ('appel, peer'); t.click('liSugg', { m: 'one' }); await t.wait(400);
  ok(!/producten toevoegen/.test(strip(mk('liSugg').innerHTML)), '"Nee, het is één product": geen voorstel meer');
  await enter('appel, peer'); ok(all().length === 5 && /appel, peer/i.test(namen()), 'en dan is het één regel: ' + namen());
  await enter('ham en kaas croissant'); ok(all().length === 6 && /ham en kaas croissant/i.test(namen()), 'ham en kaas croissant blijft één product');
  // 6. In de winkel staat er geen Kies product
  t = setup({ routes, ls: { introDone: 'true', lists: JSON.stringify({ '': [{ id: 'a', ean: '', name: 'Melk', price: null, qty: 1, done: false }] }) } }); await t.wait(50);
  // 7. Geen verbinding: de woorden staan er gewoon op
  t = setup({ routes: () => { throw new Error('offline'); }, ls: { introDone: 'true' } });
  t.mk('liName').value = 'melk, brood en kaas'; t.submit('listAdd'); await t.wait(600);
  ok(Object.values(JSON.parse(t.ls.lists)).flat().length === 3 && !/prijs zoeken/.test(t.mk('listItems').innerHTML), 'zonder internet: drie regels, en het zoeken stopt');

  // 8. Samen-lijstje
  const groep = { id: 'g'.repeat(22), v: 0, at: 0, err: '', doc: require('../../lib/samen').create('Huis', [], 1) };
  {
    t = setup({ routes: (u, r) => (u.startsWith(BOL) ? r({ ok: true, lists: true, v: 1 }) : routes(u, r)), ls: { introDone: 'true', hist: '[{"code":"1","name":"Oud"}]', groups: JSON.stringify([groep]), listTab: JSON.stringify(groep.id), samenMe: JSON.stringify({ k: 'telA', name: 'Sam' }) }, extra: { BOL_BASE: BOL } });
    await t.wait(80); const items = () => JSON.parse(t.ls.groups)[0].doc.items, sn = () => items().map((x) => (x.qty > 1 ? x.qty + '× ' : '') + x.name).join(', ');
    t.mk('sName').value = 'melk, 3 pakken spaghetti en kaas'; t.fire('sName', 'input'); await t.wait(400);
    ok(/3 producten toevoegen Melk · 3× Spaghetti · Kaas/.test(strip(t.mk('sSuggs').innerHTML)), 'Samen: voorbeeld: ' + strip(t.mk('sSuggs').innerHTML));
    t.click('sSuggs', { m: 'all' }); await t.wait(700);
    ok(items().length === 3 && /3× .*Spaghetti/.test(sn()) && items().some((x) => x.name === 'Melk'), 'Samen: drie regels: ' + sn());
    ok(items().find((x) => /Spaghetti/.test(x.name)).pm.Jumbo === 0.69, 'Samen: met de prijs per winkel');
    t.click('toastBtn'); await t.wait(50); ok(items().filter((x) => !x.del).length === 0, 'Samen: Terugzetten haalt ze weer weg');
  }
})().catch((e) => { console.error(e); process.exitCode = 1; });
