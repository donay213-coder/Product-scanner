// Recept naar lijstje: ingrediënten plakken, per ingrediënt het product bij jouw winkel, zelf aan- en uitvinken, toevoegen.
const setup = require('./harness');
const cjb = [
  { n: 'lidl', d: [{ n: 'Spaghetti', l: 'l1', p: 0.79, s: '600 g' }, { n: 'Spaghettisaus', l: 'l2', p: 1.19, s: '500 g' }, { n: 'Uien rood', l: 'l3', p: 0.99, s: '1 kg' }, { n: 'Zout', l: 'l4', p: 0.39, s: '1 kg' }] },
  { n: 'ah', d: [{ n: 'AH Spaghetti', l: 'a1', p: 1.09, s: '500 g' }, { n: 'AH Kookroom', l: 'a2', p: 1.29, s: '250 ml' }] },
];
const routes = (u, r) => {
  if (u.includes('cdn.jsdelivr.net/gh/supermarkt')) return r(JSON.parse(JSON.stringify(cjb)));
};
(async () => {
  const ls = { hist: JSON.stringify([{ code: '1', name: 'Oud' }]), listShop: '"Lidl"', lists: JSON.stringify({ Lidl: [] }) };
  const t = setup({ routes, ls });
  await t.wait(50);
  t.mk('recPanel').hidden = true;
  t.click('recBtn'); t.ok(t.mk('recPanel').hidden === false, 'knop opent het blok Recept');
  t.mk('recText').value = 'Ingrediënten (4 personen)\n400 g spaghetti\n1 rode ui\nZout en peper\n200 ml kookroom\n1 bosje saffraan';
  t.click('recGo'); await t.wait(300);
  const h = t.strip(t.mk('recOut').innerHTML), raw = t.mk('recOut').innerHTML;
  t.ok(/400 g spaghetti/.test(h) && /Spaghetti 600 g/.test(h) && /€ 0,79/.test(h), 'spaghetti: product bij Lidl met prijs als optie: ' + h);
  t.ok(!/aria-pressed="true"[^>]*data-oi|data-oi="\d+" aria-pressed="true"/.test(raw), 'de app kiest niets vooraf');
  t.ok(/kies er een/.test(h), 'vraagt om te kiezen');
  t.ok(/Uien rood/.test(h), 'rode ui: Uien rood als optie');
  t.ok(/data-ri="2"[^>]*aria-pressed="false"/.test(raw) && /meestal in huis/.test(h), 'zout en peper: standaard uit (heb je meestal in huis)');
  t.ok(/AH Kookroom/.test(h) && /niet bij Lidl/.test(h), 'kookroom: niet bij Lidl, wel elders (zonder Lidl-prijs)');
  t.ok(/saffraan/.test(h) && /als tekst/.test(h), 'niet gevonden: komt als tekst op het lijstje');
  t.ok(/Zet 4 op lijstje Lidl \(4 als tekst\)/.test(t.mk('recAdd').textContent), 'knop telt wat aanstaat en wat als tekst gaat: ' + t.mk('recAdd').textContent);
  t.click('recOut', { ri: '0', oi: '0' });
  t.ok(/data-ri="0" data-oi="0" aria-pressed="true"/.test(t.mk('recOut').innerHTML) && /gekozen: Spaghetti 600 g/.test(t.strip(t.mk('recOut').innerHTML)), 'zelf gekozen: spaghetti');
  t.click('recOut', { ri: '3', oi: '0' });
  t.ok(/Zet 4 op lijstje Lidl \(2 als tekst\)/.test(t.mk('recAdd').textContent), 'twee gekozen, twee als tekst');
  t.click('recAdd'); await t.wait(20);
  const L = JSON.parse(ls.lists).Lidl, names = L.map((x) => x.name);
  t.ok(names.length === 4 && names.includes('Spaghetti 600 g') && names.includes('AH Kookroom 250 ml') && names.includes('Rode ui') && names.includes('Saffraan'), 'op het lijstje: ' + names.join(', '));
  const sp = L.find((x) => x.name === 'Spaghetti 600 g'), kr = L.find((x) => x.name === 'AH Kookroom 250 ml');
  t.ok(sp.price === 0.79 && sp.pm.Lidl === 0.79 && sp.pm['Albert Heijn'] == null && sp.q, 'spaghetti met Lidl-prijs, verversbaar');
  t.ok(kr.price === null && kr.pm['Albert Heijn'] === 1.29, 'kookroom zonder Lidl-prijs, wel de prijs elders voor de vergelijking');
  t.ok(t.mk('recPanel').hidden === true && t.mk('recText').value === '', 'blok dicht en leeg na toevoegen');
})().catch((e) => { console.error(e); process.exitCode = 1; });
