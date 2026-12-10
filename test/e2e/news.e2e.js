// "Nieuw in de app": na een update één keer een kaartje met wat er nieuw is; weg met "Begrepen". Nieuwe gebruikers krijgen de uitleg, niet dit kaartje.
const setup = require('./harness');
(async () => {
  // bestaande gebruiker (uitleg al gezien): kaartje staat er
  const a = setup({ ls: { introDone: 'true' } });
  await a.wait(30);
  a.click('newsMore'); // kort kaartje: eerst alles uitklappen
  const card = a.mk('newsCard'), txt = a.strip(a.mk('newsList').innerHTML);
  a.ok(card.hidden === false, 'bestaande gebruiker: kaartje "Nieuw in de app" zichtbaar');
  a.ok(/Lijstje is klaar/.test(txt) && /Eén lijstje/.test(txt) && /Duitsland/.test(txt) && /Openingstijden/.test(txt) && /Alleen Nederland/.test(txt) && /English/.test(txt) && /Bestellen/.test(txt), 'noemt wat nieuw is: ' + txt.slice(0, 80) + '…');
  a.click('newsOk');
  a.ok(card.hidden === true && /^"\d{4}-\d\d-\d\d\w*"$/.test(a.ls.newsSeen || ''), 'Begrepen: weg, en bewaard welke versie gezien is');
  const seen = a.ls.newsSeen;
  // daarna niet meer
  const b = setup({ ls: { introDone: 'true', newsSeen: seen } });
  await b.wait(30);
  b.ok(b.mk('newsCard').hidden === true, 'al gezien: geen kaartje');
  // oudere versie gezien (ook eerder vandaag): nieuwe update → weer tonen
  const c = setup({ ls: { introDone: 'true', newsSeen: '"2026-12-04"' } });
  await c.wait(30);
  c.ok(c.mk('newsCard').hidden === false, 'oudere versie gezien: kaartje van deze update wel');
  // ook wie de uitleg nooit afmaakte maar al lijstjes heeft, is een bestaande gebruiker
  const d = setup({ ls: { lists: JSON.stringify({ Jumbo: [{ id: '1', ean: '', name: 'Brood', qty: 1, done: false }] }) } });
  await d.wait(30);
  d.ok(d.mk('newsCard').hidden === false, 'met lijstjes (zonder uitleg gezien): kaartje');
  // nieuwe gebruiker: uitleg, geen kaartje; ook later niet (deze versie telt als gezien)
  const e = setup({});
  await e.wait(30);
  e.ok(e.mk('newsCard').hidden === true && e.mk('intro').hidden === false, 'nieuwe gebruiker: uitleg, geen kaartje');
  e.ok(e.ls.newsSeen === seen, 'nieuwe gebruiker: deze versie geldt als gezien');
})().catch((err) => { console.error(err); process.exitCode = 1; });
