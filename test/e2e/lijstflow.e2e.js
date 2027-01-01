// Lijstje: eerst maken (in de volgorde waarin je het toevoegt), dan "Lijstje is klaar" → op volgorde van de winkel en afvinken.
// Geen prijsveld meer: typen geeft suggesties met prijzen; een eigen prijs zet je bij het product zelf. Minder knoppen: ⋯-menu.
const setup = require('./harness');
const fs = require('fs'), path = require('path');
const cjb = JSON.parse(fs.readFileSync(path.join(__dirname, '../fixtures/fake.json'), 'utf8'));
const routes = (u, r) => { if (setup.isKw(u)) return r(setup.kw(cjb, u)); };
const html = fs.readFileSync(process.env.HTML || path.join(__dirname, '../../dist/index.html'), 'utf8');
const all = (ls) => Object.values(JSON.parse(ls.lists || '{}')).flat();
(async () => {
  const t = setup({ routes, ls: { introDone: 'true', newsSeen: '"2099-01-01"' } });
  const { mk, ok, strip, click, fire, submit, wait, ls } = t;
  await wait(30);
  click('tabList'); await wait(10);

  // Leeg: nog geen modus-balk en geen "klaar"-knop
  ok(mk('listModeBar').hidden === true && mk('listDoneWrap').hidden === true, 'leeg lijstje: geen balk en geen "klaar"');
  ok(!/id="liPrice"/.test(html), 'geen prijsveld meer naast "toevoegen"');
  ok(/id="liName" placeholder="Wat heb je nodig\?"/.test(html), 'veld: "Wat heb je nodig?"');

  // + zonder suggestie: alleen de naam, zonder prijs
  mk('liName').value = 'Kaas'; submit('listAdd'); await wait(10);
  let items = all(ls);
  ok(items.length === 1 && items[0].name === 'Kaas' && items[0].price == null, 'Kaas staat erop, zonder prijs');

  // Typen: suggesties met prijzen; tik = erop met de prijzen per winkel
  mk('liName').value = 'pinda'; fire('liName', 'input', {}); await wait(900);
  const sg = mk('liSugg').innerHTML;
  ok(mk('liSugg').hidden === false && /Calvé Pindakaas 650 g/.test(strip(sg)), 'suggestie: ' + strip(sg).slice(0, 90));
  ok(/vanaf € 3,09/.test(strip(sg)) && /Jumbo · 2 winkels/.test(strip(sg)), 'met laagste prijs en winkels');
  click('liSugg', { si: '0' }); await wait(10);
  items = all(ls);
  const pin = items.find((x) => /Pindakaas/.test(x.name));
  ok(!!pin && pin.pm && pin.pm.Jumbo === 3.09 && Object.keys(pin.pm).length === 2 && pin.q === 'Calvé Pindakaas 650 g', 'erop met prijzen per winkel: ' + JSON.stringify(pin && pin.pm));
  ok(mk('liName').value === '' && mk('liSugg').hidden === true, 'veld leeg, suggesties weg');
  mk('liName').value = 'p'; fire('liName', 'input', {}); await wait(400);
  ok(mk('liSugg').hidden === true, 'één letter: nog geen suggesties');
  mk('liName').value = '';

  // Lijstje maken
  ok(mk('listModeBar').hidden === true && mk('listTitle').textContent === 'Mijn lijstje', 'maken: alleen de titel, geen balk');
  ok(mk('listItems').dataset.mode === 'maken' && mk('listDoneWrap').hidden === false && mk('listAdd').hidden === false, 'maken: nog geen afvinkrondjes, grote "klaar"-knop, toevoegen kan');
  ok(/#listItems\[data-mode="maken"\] \.li:not\(\.done\) \.chk\{display:none\}/.test(html), 'maken: afvinkrondjes verborgen (gekocht kun je wel terugzetten)');
  ok(mk('listHead').hidden === false && mk('listCount').textContent === '2' && /^Totaal € 3,09$/.test(strip(mk('listTotal').innerHTML)), 'aantal onderin bij Lijstje, totaal eronder: ' + strip(mk('listTotal').innerHTML));
  ok(mk('listGroupBtn').textContent === 'Op afdeling zetten', '"Op afdeling zetten" staat achter de puntjes');

  // Klaar → in de winkel: op afdeling, afvinken, geen toevoegen
  click('listDone'); await wait(10);
  ok(ls.listMode === '"winkel"' && ls.listGroup === 'true', 'klaar: bewaard, op afdeling');
  const mb = mk('listModeTxt').textContent;
  ok(mk('listModeBar').hidden === false && mb === 'Tik op een rondje als je iets hebt' && /^Nog te kopen/.test(strip(mk('listTotal').innerHTML)), 'in de winkel: ' + mb);
  ok(mk('listItems').dataset.mode === 'winkel' && mk('listModeBar').hidden === false && mk('listAdd').hidden === true && mk('listDoneWrap').hidden === true, 'winkel: afvinken, "Aanpassen", geen toevoegen');
  ok(/<h3 class="aisle">/.test(mk('listItems').innerHTML), 'gesorteerd per afdeling');
  click('listGroupBtn'); await wait(10);
  ok(ls.listGroup === 'false' && !/<h3 class="aisle">/.test(mk('listItems').innerHTML) && mk('listGroupBtn').textContent === 'Op afdeling zetten', '"Op afdeling" uit kan nog steeds');
  click('listGroupBtn'); await wait(10);

  // Aanpassen → weer maken, in de volgorde van toevoegen
  click('listEdit'); await wait(10);
  ok(ls.listMode === '"maken"' && ls.listGroup === 'false' && mk('listAdd').hidden === false && !/<h3 class="aisle">/.test(mk('listItems').innerHTML), 'aanpassen: weer maken, volgorde van toevoegen');

  // Eigen prijs bij een product zonder prijs
  const kaas = all(ls).find((x) => x.name === 'Kaas');
  click('listItems', { act: 'edit', id: kaas.id }); await wait(5);
  ok(new RegExp('data-act="price" data-id="' + kaas.id + '"').test(mk('listItems').innerHTML), 'open: knop "Eigen prijs"');
  ok(!new RegExp('data-act="price" data-id="' + pin.id + '"').test(mk('listItems').innerHTML), 'product met winkelprijzen: geen eigen prijs nodig');
  click('listItems', { act: 'price', id: kaas.id }); await wait(5);
  ok(/id="priceVal"/.test(mk('listItems').innerHTML), 'invulveld voor de prijs');
  mk('priceVal').value = '3,50'; click('listItems', { act: 'priceSave', id: kaas.id }); await wait(5);
  ok(all(ls).find((x) => x.id === kaas.id).price === 3.5 && !/id="priceVal"/.test(mk('listItems').innerHTML), 'eigen prijs € 3,50 bewaard');
  ok(/€ 3,50/.test(strip(mk('listItems').innerHTML)), 'prijs staat bij het product');
  click('listItems', { act: 'price', id: kaas.id }); await wait(5);
  click('listItems', { act: 'priceOff', id: kaas.id }); await wait(5);
  ok(all(ls).find((x) => x.id === kaas.id).price == null, 'prijs weer weg');

  // ⋯-menu: recept, kassabon, gekochte weghalen, leegmaken en de opslag-uitleg
const menu = (html.match(/<div class="sheet" id="listMenu"[\s\S]*?<\/div>\s*<\/div>\s*(?=<div|<form|<button)/) || html.match(/id="listMenu"[\s\S]*?id="listAdd"/) || [''])[0];
  ok(['rcBtn', 'recBtn', 'listGroupBtn', 'refreshBtn', 'orderBtn', 'listShare', 'listClearDone', 'listClearAll'].every((x) => menu.includes(`id="${x}"`)), 'menu bevat alles wat er eerst los stond');
  ok(!/class="recbar"/.test(html) && !/class="row quiet"/.test(html), 'losse knoppenrijen zijn weg');
  click('listMenuBtn'); await wait(5);
  ok(mk('listMenu').hidden === false, '⋯ opent het menu');
  click('listMenu'); await wait(5);
  ok(mk('listMenu').hidden === true, 'tik op een keuze: menu dicht');
  click('listMenuBtn'); click('listClearAll'); mk('listClearAll').textContent = 'Zeker weten?'; click('listMenu');
  ok(mk('listMenu').hidden === false, 'bij "Zeker weten?" blijft het menu open');
  mk('listClearAll').textContent = 'Lijstje leegmaken';


  // Leeg gemaakt → weer maken
  click('listDone'); await wait(5);
  click('listClearAll'); click('listClearAll'); await wait(10);
  ok(all(ls).length === 0 && ls.listMode === '"maken"', 'leeg: terug naar maken');

  // Wie al "Op afdeling" aan had, staat in de winkel-stand
  const u = setup({ routes, ls: { introDone: 'true', newsSeen: '"2099-01-01"', listGroup: 'true', lists: JSON.stringify({ '': [{ id: 'a', ean: '', name: 'Melk', qty: 1, done: false }, { id: 'b', ean: '', name: 'Brood', qty: 1, done: false }] }) } });
  await u.wait(30); u.click('tabList'); await u.wait(10);
  u.ok(u.mk('listItems').dataset.mode === 'winkel', 'al "Op afdeling": in de winkel-stand');
})().catch((err) => { console.error(err); process.exitCode = 1; });
