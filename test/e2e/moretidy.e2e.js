// Opgeruimd Meer: instellingen als regels met de huidige waarde rechts; uitleg en keuzes pas na een tik.
const setup = require('./harness');
(async () => {
  const t = setup({ ls: { introDone: 'true', favAuto: JSON.stringify({ every: 0, day: 6 }) } });
  await t.wait(30);
  const val = (id) => t.mk(id).textContent;
  t.ok(val('langVal') === 'Nederlands', 'Taal: ' + val('langVal'));
  t.ok(val('countryVal') === 'Nederland', 'Land: ' + val('countryVal'));
  t.ok(val('budgetVal') === 'Geen', 'Weekbudget zonder bedrag: ' + val('budgetVal'));
  t.fire('budgetIn', 'change', { target: { value: '80' } }); await t.wait(10);
  t.ok(t.strip(val('budgetVal')) === '€ 80,00', 'Weekbudget na 80: ' + val('budgetVal'));
  t.ok(val('favAutoVal') === 'Nooit', 'Vaste boodschappen: ' + val('favAutoVal'));
  t.mk('favDay').value = '6';
  t.fire('favEvery', 'change', { target: { value: '7' } }); await t.wait(10);
  t.ok(val('favAutoVal') === 'Elke week, zaterdag', 'na Elke week op zaterdag: ' + val('favAutoVal'));
  t.click('countryPick', { country: 'de' }); await t.wait(10);
  t.ok(val('countryVal') === 'Duitsland', 'Land na kiezen: ' + val('countryVal'));
  // schakelaars werken nog
  t.mk('scanSound').checked = false; t.fire('scanSound', 'change', {}); await t.wait(10);
  t.ok(t.ls.scanSound === 'false', 'geluid uit bewaard: ' + t.ls.scanSound);
})().catch((e) => { console.error(e); process.exitCode = 1; });
