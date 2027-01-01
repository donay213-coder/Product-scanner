// Recepten zoeken in het tabblad Zoeken: op gerecht en op ingrediënt, aantal personen, alles op het lijstje of zelf producten kiezen.
const setup = require('./harness');
const BOOK = require('../../public/recepten.json');
const cjb = [
  { n: 'lidl', d: [{ n: 'Lasagnebladen', l: 'l1', p: 0.99, s: '250 g' }, { n: 'Rundergehakt', l: 'l2', p: 4.99, s: '500 g' }, { n: 'Kipfilet', l: 'l3', p: 5.49, s: '500 g' }] },
  { n: 'ah', d: [{ n: 'AH Lasagne bolognese', l: 'a1', p: 3.49, s: '400 g' }, { n: 'Kaarsen wit', l: 'a2', p: 2.49, s: '10 stuks' }] },
];
const routes = (u, r) => (u === 'recepten.json' ? r(BOOK) : setup.isKw(u) ? r(setup.kw(cjb, u)) : null);
(async () => {
  const ls = { hist: JSON.stringify([{ code: '1', name: 'Oud' }]), listShop: '"Lidl"', lists: JSON.stringify({ Lidl: [] }) };
  const t = setup({ routes, ls }), ok = t.ok;
  await t.wait(50);
  const out = () => t.strip(t.mk('bookOut').innerHTML), raw = () => t.mk('bookOut').innerHTML, zoek = () => t.strip(t.mk('zoekOut').innerHTML);
  const names = () => [...raw().matchAll(/data-bk="([^"]*)"/g)].map((m) => m[1]);
  ok(t.mk('zmRec').hidden === false && !t.calls.includes('recepten.json'), 'regel Recepten op het eerste scherm; het boek wordt pas geladen als het nodig is');
  t.click('zmRec'); await t.wait(30);
  ok(t.mk('bookOut').hidden === false && t.mk('zoekOut').hidden === true && names().length === 20 && /Toon alle \d+ recepten/.test(out()), 'niets getypt: alle recepten, eerst twintig');
  t.click('bookOut', { bkmore: '1' }); ok(names().length === BOOK.length, 'en daarna allemaal');
  t.mk('zoekInput').value = 'lasagne'; t.fire('zoekInput', 'input'); await t.wait(200);
  ok(names()[0] === 'Lasagne' && names().includes('Vegetarische lasagne'), 'op gerecht, tijdens het typen: ' + names());
  const n0 = t.calls.length;
  t.click('bookOut', { bk: 'Lasagne' }); await t.wait(20);
  ok(/Lasagne 70 min · 12 ingrediënten/.test(out()) && /4 personen/.test(out()) && /500 g rundergehakt/.test(out()) && /Zo maak je het/.test(out()), 'het recept: personen, ingrediënten en stappen: ' + out().slice(0, 200));
  ok(/data-bki="8" aria-pressed="false"/.test(raw()) && /Zet 11 op lijstje/.test(out()), 'bloem heb je meestal in huis: staat uit');
  t.click('bookOut', { bkp: '-1' }); t.click('bookOut', { bkp: '-1' });
  ok(/2 personen/.test(out()) && /250 g rundergehakt/.test(out()) && /½ ui/.test(out()) && /1 teen knoflook/.test(out()) && JSON.parse(ls.bkPers) === 2, 'voor 2 personen: de helft, en dat onthoudt de app');
  t.click('bookOut', { bki: '2' }); ok(/Zet 10 op lijstje/.test(out()), 'ui uitgetikt');
  ok(t.calls.length === n0, 'zoeken en omrekenen: er gaat niets naar internet');
  t.click('bookOut', { bkadd: '1' }); await t.wait(20);
  let L = JSON.parse(ls.lists).Lidl.map((x) => x.name);
  ok(L.length === 10 && L.includes('Rundergehakt') && L.includes('Lasagnebladen') && !L.includes('Ui') && !L.includes('Bloem'), 'op het lijstje: ' + L.join(', '));
  ok(/Op je lijstje gezet/.test(out()) && !/Zet 10 op/.test(out()), 'nog een keer tikken zet niet alles dubbel');
  t.click('bookOut', { bkback: '1' }); ok(names()[0] === 'Lasagne', 'terug naar de lijst');
  t.mk('zoekInput').value = 'cake'; t.fire('zoekInput', 'input'); await t.wait(200); t.click('bookOut', { bk: 'Cake' });
  ok(/12 plakken/.test(out()) && !/personen/.test(out()), 'cake: 12 plakken in plaats van personen'); t.click('bookOut', { bkp: '1' }); ok(/18 plakken/.test(out()) && /375 g roomboter/.test(out()), 'anderhalf keer');
  // Zelf producten kiezen
  t.mk('zoekInput').value = 'Lasagna'; t.submit('zoekForm'); await t.wait(20); t.click('bookOut', { bk: 'Lasagne' }); t.click('bookOut', { bkpick: '1' }); await t.wait(600);
  ok(t.mk('listView').hidden === false && t.mk('recPanel').hidden === false && /250 g rundergehakt/.test(t.mk('recText').value), 'Kies producten: naar Recept naar lijstje, ingevuld voor 2 personen');
  ok(/Rundergehakt 500 g/.test(t.strip(t.mk('recOut').innerHTML)) && /€ 4,99/.test(t.strip(t.mk('recOut').innerHTML)), 'met producten en prijzen: ' + t.strip(t.mk('recOut').innerHTML).slice(0, 200));
  // Niet gevonden
  t.click('tabScan'); t.click('zmRec'); t.mk('zoekInput').value = 'haggis'; t.fire('zoekInput', 'input'); await t.wait(200);
  ok(/Geen recept gevonden voor ‘haggis’/.test(out()) && /q=recept%20haggis/.test(raw()), 'onbekend: eerlijk gezegd, met een zoeklink');
  t.click('bookOut', { bkpaste: '1' }); ok(t.mk('recPanel').hidden === false && t.mk('listView').hidden === false, 'of zelf een recept plakken');

  // Bij producten
  const w = setup({ routes, ls: { hist: '[]', introDone: 'true' } }); await w.wait(50);
  const zo = async (q) => { w.mk('zoekInput').value = q; w.submit('zoekForm'); await w.wait(400); return w.strip(w.mk('zoekOut').innerHTML); };
  let z = await zo('lasagne');
  ok(/^Recept: Lasagne 70 min/.test(z) && z.indexOf('AH Lasagne bolognese') > 0 && /\d+ recepten met ‘lasagne’/.test(z), 'zoeken naar producten: het recept in één regel bovenaan: ' + z.slice(0, 160));
  w.click('zoekOut', { bk: 'Lasagne' }); await w.wait(20);
  ok(/Terug naar producten/.test(w.strip(w.mk('bookOut').innerHTML)) && w.mk('zoekOut').hidden === true, 'openen');
  w.click('bookOut', { bkback: '1' }); ok(w.mk('zoekOut').hidden === false && w.mk('bookOut').hidden === true, 'en terug naar de producten');
  z = await zo('kipfilet'); ok(!/Recept:/.test(z) && /recepten met ‘kipfilet’/.test(z) && z.indexOf('recepten met') > z.indexOf('Kipfilet'), 'een ingrediënt: eerst de producten, onderaan de recepten');
  z = await zo('kaarsen'); ok(!/recept/i.test(z), 'kaarsen: geen recepten');
  z = await zo('recept pompoensoep'); ok(w.mk('bookOut').hidden === false && /Pompoensoep/.test(w.strip(w.mk('bookOut').innerHTML)) && w.mk('zoekInput').value === 'pompoensoep', '“recept pompoensoep” gaat meteen naar Recepten');

  // Laden lukt niet
  const f = setup({ routes: (u, r) => (setup.isKw(u) ? r(setup.kw(cjb, u)) : null), ls: { introDone: 'true' } }); await f.wait(50);
  f.click('zmRec'); await f.wait(50); ok(/laden nu niet/.test(f.strip(f.mk('bookOut').innerHTML)), 'boek onbereikbaar: gezegd');
  f.click('tabScan'); f.click('zoekMore'); f.mk('zoekInput').value = 'kipfilet'; f.submit('zoekForm'); await f.wait(400); ok(/Kipfilet/.test(f.strip(f.mk('zoekOut').innerHTML)), 'en zoeken naar producten werkt gewoon');
})().catch((e) => { console.error(e); process.exitCode = 1; });
