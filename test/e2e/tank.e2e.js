// Tanken in Duitsland (Meer): alleen met de eigen server, locatie pas na een tik, afgerond op ~1 km; goedkoopste eerst; bronvermelding.
const setup = require('./harness');
const OLD = { hist: JSON.stringify([{ code: '1', name: 'Oud' }]) };
const geo = { getCurrentPosition: (ok) => ok({ coords: { latitude: 52.52345, longitude: 13.40456 } }) };
let reply = () => ({ stations: [
  { brand: 'ARAL', name: 'Aral Tankstelle', address: 'Hauptstr. 1, 10115 Berlin', dist: 1.24, price: 1.729, open: true },
  { brand: 'JET', name: 'JET', address: 'Ringstr. 9, 10117 Berlin', dist: 3.5, price: 1.759, open: false },
], source: 'Markttransparenzstelle für Kraftstoffe (MTS-K) via Tankerkönig', license: 'CC BY 4.0' });
let status = 200;
const routes = (u, r) => { if (u.startsWith('https://srv.test/tank?')) return r(reply(u), status); if (u.startsWith('https://srv.test/')) return r({}); };
(async () => {
  const none = setup({ routes, ls: { ...OLD } }); await none.wait(30);
  none.ok(none.mk('tankBox').hidden === true, 'zonder eigen server: geen tankprijzen');

  const t = setup({ routes, ls: { ...OLD }, extra: { BOL_BASE: 'https://srv.test/' }, navigator: { geolocation: geo } });
  await t.wait(30);
  t.ok(t.mk('tankBox').hidden === false, 'met eigen server: "Tanken in Duitsland" bij Meer');
  t.ok(!t.calls.some((u) => String(u).includes('/tank?')), 'niets opgevraagd zonder tik');
  t.click('tankBtn'); await t.wait(100);
  const q = t.calls.find((u) => String(u).includes('/tank?'));
  t.ok(/lat=52\.52&lng=13\.40&type=e5/.test(q), 'locatie afgerond op ~1 km, Super E5: ' + q);
  const out = t.strip(t.mk('tankOut').innerHTML);
  t.ok(out.indexOf('ARAL') < out.indexOf('JET') && /€ 1,729/.test(out) && /1,2 km · Hauptstr/.test(out) && /dicht/.test(out), 'goedkoopste eerst, prijs met 3 decimalen, afstand, dicht gemeld: ' + out);
  t.ok(t.mk('srcTank').hidden === false, 'bron staat erbij in de regel onderaan');
  t.click('tankType', { tt: 'diesel' }); t.click('tankBtn'); await t.wait(100);
  t.ok(t.calls.filter((u) => String(u).includes('/tank?')).pop().includes('type=diesel') && t.ls.tankType === '"diesel"', 'diesel gekozen en onthouden');
  reply = () => ({ stations: [], disabled: true }); t.click('tankBtn'); await t.wait(100);
  t.ok(/nog niet aan/.test(t.strip(t.mk('tankOut').innerHTML)), 'sleutel ontbreekt: duidelijke melding');
  reply = () => ({ error: 'Even wachten: de tankprijzen mogen hooguit één keer per minuut opgevraagd worden.' }); status = 429; t.click('tankBtn'); await t.wait(100);
  t.ok(/minuut/.test(t.strip(t.mk('tankOut').innerHTML)), 'te snel: even wachten');
  reply = () => ({ error: 'alleen tankstations in Duitsland' }); status = 400; t.click('tankBtn'); await t.wait(100);
  t.ok(/alleen in Duitsland/.test(t.strip(t.mk('tankOut').innerHTML)), 'buiten Duitsland: melding');

  const g = setup({ routes, ls: { ...OLD }, extra: { BOL_BASE: 'https://srv.test/' }, navigator: { geolocation: { getCurrentPosition: (ok, bad) => bad({ code: 1 }) } } });
  await g.wait(30); g.click('tankBtn'); await g.wait(50);
  g.ok(/toestemming/.test(g.strip(g.mk('tankOut').innerHTML)), 'geen toestemming voor locatie: uitleg');
})().catch((e) => { console.error(e); process.exitCode = 1; });
