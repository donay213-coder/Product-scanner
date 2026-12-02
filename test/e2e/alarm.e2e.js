// Prijsgeschiedenis en prijsalarm in de lijstjes, samen met verversen.
const setup = require('./harness');
const fs = require('fs'), path = require('path');
const data = JSON.parse(fs.readFileSync(path.join(__dirname, '../fixtures/fake.json'), 'utf8'));
const H = 3600e3, clock = { t: Date.UTC(2026, 10, 20, 8, 0, 0) };
const t = setup({
  clock,
  routes: (u, r) => {
    if (u.includes('world.openfoodfacts')) return r({ status: 1, product: { product_name: 'Pindakaas', brands: 'Calvé', quantity: '650 g' } });
    if (u.includes('prices.openfoodfacts')) return r({ items: [] });
    if (u.includes('cdn.jsdelivr.net')) return r(JSON.parse(JSON.stringify(data)));
  },
});
const { els, ls, ok, strip, scan, click, mk, wait, addIdx, submit } = t;
const item = () => JSON.parse(ls.lists).Jumbo[0];
const L = () => strip(els.listItems.innerHTML);
const refresh = async () => { clock.t += 13 * H; click('refreshBtn'); await wait(600); };
(async () => {
  await scan('8712100000000'); click('prices', { add: addIdx('Jumbo') });
  mk('liName').value = 'brood'; mk('liPrice').value = '2,10'; submit('listAdd');
  click('tabList');
  ok(JSON.stringify(item().ph) === JSON.stringify([[clock.t, 3.09]]), 'eerste prijs in de geschiedenis bij toevoegen');
  ok(/data-act="alarm" data-id="[^"]+"[^>]*>🔔/.test(els.listItems.innerHTML), 'knop voor prijsalarm bij een product met barcode');
  const manualId = JSON.parse(ls.lists).Jumbo[1].id;
  ok(!new RegExp(`data-act="alarm" data-id="${manualId}"`).test(els.listItems.innerHTML), 'geen alarm bij een eigen product zonder bron');
  // alarm instellen
  const id = item().id;
  click('listItems', { act: 'alarm', id });
  ok(/id="alarmVal"/.test(els.listItems.innerHTML), 'invoerveld voor de richtprijs verschijnt');
  mk('alarmVal').value = 'abc'; click('listItems', { act: 'alarmSave', id });
  ok(item().tgt === undefined && /geldige prijs/.test(els.toast.textContent), 'ongeldige richtprijs geweigerd: ' + els.toast.textContent);
  mk('alarmVal').value = '2,90'; click('listItems', { act: 'alarmSave', id });
  ok(item().tgt === 2.9, 'richtprijs € 2,90 bewaard');
  ok(/🔔 richtprijs € 2,90/.test(L()) && !/id="alarmVal"/.test(els.listItems.innerHTML), 'richtprijs zichtbaar, invoerveld weer dicht');
  // prijs zakt onder de richtprijs bij verversen
  data[1].d[0].p = 2.79;
  await refresh();
  console.log('LIJST:', L().slice(0, 200));
  ok(/Richtprijs gehaald: Calvé Pindakaas € 2,79 bij Jumbo/.test(strip(els.toast.textContent)), 'melding: ' + els.toast.textContent);
  ok(/🔔 € 2,79 bij Jumbo, onder je richtprijs € 2,90/.test(L()), 'treffer zichtbaar in de lijst');
  ok(!/laagste/.test(L()), 'prijsverloop niet automatisch zichtbaar');
  click('listItems', { act: 'hist', id });
  ok(/laagste € 2,79 · hoogste € 3,09/.test(L()), 'prijsverloop: laagste en hoogste');
  ok(item().ph.length === 2, 'geschiedenis: 2 metingen');
  // zelfde prijs: geen nieuwe melding, geen nieuw punt
  els.toast.textContent = '';
  await refresh();
  ok(!/Richtprijs/.test(els.toast.textContent), 'geen herhaalde melding bij dezelfde prijs (' + els.toast.textContent + ')');
  ok(item().ph.length === 2, 'geen nieuw punt bij dezelfde prijs');
  // nog lager bij een andere winkel: nieuwe melding
  data[0].d[0].p = 2.49;
  await refresh();
  ok(/Richtprijs gehaald: Calvé Pindakaas € 2,49 bij Albert Heijn/.test(strip(els.toast.textContent)), 'lager bij een andere winkel: nieuwe melding: ' + els.toast.textContent);
  // prijs weer boven de richtprijs: treffer verdwijnt
  data[0].d[0].p = 3.19; data[1].d[0].p = 3.05;
  await refresh();
  ok(/🔔 richtprijs € 2,90/.test(L()) && !/onder je richtprijs/.test(L()), 'boven de richtprijs: alleen de richtprijs staat er nog');
  ok(/laagste € 2,79 · hoogste € 3,09/.test(L()), 'geschiedenis blijft bewaard');
  // direct raak bij instellen
  click('listItems', { act: 'alarm', id }); mk('alarmVal').value = '3,10'; click('listItems', { act: 'alarmSave', id });
  ok(/Richtprijs gehaald/.test(els.toast.textContent), 'richtprijs die nu al gehaald is: meteen een melding');
  // uitzetten
  click('listItems', { act: 'alarm', id }); click('listItems', { act: 'alarmOff', id });
  ok(item().tgt === undefined && !/richtprijs/.test(L()), 'alarm uitgezet');
})();
