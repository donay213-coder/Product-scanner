// Prijsverloop in de lijstjes: sparklijn en "een maand geleden ... nu ...".
const setup = require('./harness');
const fs = require('fs'), path = require('path');
const data = JSON.parse(fs.readFileSync(path.join(__dirname, '../fixtures/fake.json'), 'utf8'));
const DAY = 24 * 3600e3, clock = { t: Date.UTC(2026, 10, 20, 8, 0, 0) };
const t = setup({
  clock,
  routes: (u, r) => {
    if (u.includes('world.openfoodfacts')) return r({ status: 1, product: { product_name: 'Pindakaas', brands: 'Calvé', quantity: '650 g' } });
    if (u.includes('prices.openfoodfacts')) return r({ items: [] });
    if (u.includes('cdn.jsdelivr.net')) return r(JSON.parse(JSON.stringify(data)));
  },
});
const { els, ok, strip, scan, click, wait, addIdx } = t;
const L = () => strip(els.listItems.innerHTML);
const at = async (days, jumbo) => { clock.t = Date.UTC(2026, 10, 20, 8) + days * DAY; data[1].d[0].p = jumbo; click('refreshBtn'); await wait(600); };
(async () => {
  await scan('8712100000000'); click('prices', { add: addIdx('Jumbo') });
  click('tabList');
  const id = JSON.parse(t.ls.lists).Jumbo[0].id;
  click('listItems', { act: 'hist', id });
  ok(!/class="spark"/.test(els.listItems.innerHTML) && !/sinds 20 nov/.test(L()) && /Nog geen prijswijziging/.test(L()), 'zonder prijswijziging geen verloop');
  click('listItems', { act: 'hist', id });
  await at(10, 2.79);
  ok(!/class="spark"/.test(els.listItems.innerHTML) && !/sinds 20 nov/.test(L()), 'paneel dicht: verloop niet zichtbaar');
  click('listItems', { act: 'hist', id });
  let l = L(); console.log('NA 10 DAGEN:', l.slice(0, 160));
  ok(/sinds 20 nov\.? € 3,09, nu € 2,79 \( ?▼ € 0,30 ?\)/.test(l), 'jonger dan een maand: sinds de eerste meting');
  const svg = (els.listItems.innerHTML.match(/<svg class="spark"[^>]*>/) || [''])[0];
  ok(/role="img"/.test(svg) && /aria-label="Prijsverloop: € 3,09 op 20 nov\.?, € 2,79 op 30 nov\.?"/.test(svg.replace(/ /g, ' ')), 'sparklijn met voorleesbare prijzen: ' + svg.slice(0, 160));
  ok(/<path d="M[\d. HV]+" fill="none" stroke="var\(--mut\)" stroke-width="2"/.test(els.listItems.innerHTML) && /<circle [^>]*r="4" fill="var\(--ink\)"/.test(els.listItems.innerHTML), 'lijn 2px in rustige kleur, laatste punt in nadrukkleur');
  ok(/class="okx">▼ € 0,30/.test(els.listItems.innerHTML.replace(/ /g, ' ')), 'daling groen met ▼');
  await at(45, 2.59);
  ok(/een maand geleden € 2,79, nu € 2,59 \( ?▼ € 0,20 ?\)/.test(L()), 'ouder dan een maand: vergeleken met een maand geleden: ' + L().slice(0, 140));
  await at(80, 2.99);
  ok(/een maand geleden € 2,59, nu € 2,99 \( ?▲ € 0,40 ?\)/.test(L()) && /class="warnx">▲ € 0,40/.test(els.listItems.innerHTML.replace(/ /g, ' ')), 'stijging rood met ▲');
  ok(/laagste € 2,59 · hoogste € 3,09/.test(L()), 'laagste en hoogste blijven erbij');
})();
