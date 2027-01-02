// Weekmenu: een paar gerechten kiezen, één lijstje met alles bij elkaar opgeteld, en wat het ongeveer kost.
const setup = require('./harness'), BOOK = require('../../public/recepten.json');
const PRICE = { rundergehakt: ['Rundergehakt', '500 g', 400], spaghetti: ['Spaghetti', '500 g', 80], kidneybonen: ['Kidneybonen', '400 g', 90], uien: ['Uien', '1 kg', 120] };
const kw = (u) => {
  const q = decodeURIComponent((u.match(/[?&]q=([^&]*)/) || ['', ''])[1]).toLowerCase(), k = Object.keys(PRICE).find((x) => q.includes(x));
  return { asOf: new Date().toISOString(), attribution: { url: 'https://www.koopwizer.com/zoeken' }, data: k ? [{ id: k, name: PRICE[k][0], brand: null, unitSize: PRICE[k][1], offers: [{ retailer: 'dirk', priceCents: PRICE[k][2], regularPriceCents: PRICE[k][2], observedAt: new Date(Date.now() - 36e5).toISOString(), url: 'https://www.dirk.nl/' + k + '-' + PRICE[k][1].replace(' ', '-') }] }] : [] };
};
const app = (ls = {}, kwOk = true) => setup({ ls, routes: (u, r) => (u === 'recepten.json' ? r(BOOK) : setup.isKw(u) ? (kwOk ? new Promise((k) => setTimeout(() => k(r(kw(u))), 15)) : (() => { throw new Error('geen internet'); })()) : null) });
(async () => {
  let t = app(); const { ok } = t; await t.wait(50);
  const raw = () => t.mk('bookOut').innerHTML, out = () => t.strip(raw()).replace(/\u00a0/g, ' '), title = () => t.mk('zTitle').textContent, week = () => JSON.parse(t.ls.week), all = () => Object.values(JSON.parse(t.ls.lists || '{}')).flat();
  const row = (n) => all().find((x) => x.name === n), up = () => t.fire('_document', 'click', { target: { closest: () => ({ dataset: { up: '1' }, closest: () => ({ id: 'zoekView' }) }) } });
  t.click('zmRec'); await t.wait(40);
  ok(/^Weekmenu Eén lijstje/.test(out()) && title() === 'Recepten', 'een regel bovenaan Recepten: ' + out().slice(0, 60));
  t.click('bookOut', { wk: '1' }); await t.wait(20);
  ok(title() === 'Weekmenu' && /Kies gerechten/.test(out()) && t.mk('zoekView').dataset.rec === '1' && !/undefined/.test(out()), 'leeg weekmenu met uitleg en één gele knop');

  // gerechten kiezen
  t.click('bookOut', { wkpick: '1' }); await t.wait(20);
  ok(title() === 'Kies gerechten' && !/Tiramisu/.test(out()) && /Klaar/.test(out()), 'lijst om aan te tikken, zonder toetjes');
  t.click('bookOut', { wkt: 'Spaghetti bolognese' }); t.mk('zoekInput').value = 'chili'; t.fire('zoekInput', 'input'); await t.wait(200);
  ok(title() === 'Kies gerechten' && /Chili con carne/.test(out()) && /Klaar: 1 gerecht/.test(out()), 'zoeken werkt ook hier');
  t.click('bookOut', { wkt: 'Chili con carne' }); await t.wait(10);
  ok(/Klaar: 2 gerechten/.test(out()) && week().r.join() === 'Spaghetti bolognese,Chili con carne', 'twee gekozen en bewaard');
  const was = t.calls.length; t.click('bookOut', { wkdone: '1' }); await t.wait(10);
  ok(/Prijzen zoeken… \d+\/\d+/.test(out()) && /Zet \d+ op lijstje/.test(out()), 'de lijst staat er meteen, de prijzen komen erbij');
  await t.wait(400);

  // bij elkaar opgeteld, met een schatting
  ok(title() === 'Weekmenu' && /900 g rundergehakt voor 2 gerechten/.test(out()) && /2 uien voor 2 gerechten € 1,20/.test(out()), 'gehakt en uien bij elkaar opgeteld: ' + out().slice(0, 400));
  ok(/900 g rundergehakt voor 2 gerechten € 8,00/.test(out()) && /400 g spaghetti € 0,80/.test(out()), 'twee pakken gehakt');
  const q = t.calls.slice(was).filter(setup.isKw); ok(q.length === new Set(q).size && q.length <= 25, 'per ingrediënt één vraag: ' + q.length);
  t.click('bookOut', { wkp: '1' }); await t.wait(10); ok(/5 personen/.test(out()) && /1,15 kg rundergehakt/.test(out()), 'voor vijf personen rekent alles mee');
  t.click('bookOut', { wkp: '-1' }); await t.wait(10);
  const n = +out().match(/Zet (\d+) op lijstje/)[1]; t.click('bookOut', { wki: 'spaghetti' }); await t.wait(10);
  ok(out().includes(`Zet ${n - 1} op lijstje`) && week().sw.spaghetti === false, 'uittikken wat je al hebt');

  // een gerecht openen en terug
  t.click('bookOut', { bk: 'Chili con carne' }); await t.wait(10); ok(title() === 'Recepten' && /In je weekmenu ✓ Bekijk/.test(out()), 'het recept zelf bekijken');
  up(); await t.wait(10); ok(title() === 'Weekmenu' && /900 g rundergehakt/.test(out()), 'terug is het weekmenu');

  // op het lijstje
  t.click('bookOut', { wkput: '1' }); await t.wait(30);
  ok(all().length === n - 1 && row('Rundergehakt').amt === '900 g' && row('Rundergehakt').qty === 1 && !row('Spaghetti'), 'op het lijstje, met hoeveel je nodig hebt');
  ok(/Op je lijstje gezet ✓/.test(out()) && week().put === true, 'de knop brengt je nu naar je lijstje');
  t.click('bookOut', { bklist: '1' }); await t.wait(30); ok(t.mk('listView').hidden === false && /Rundergehakt 900 g/.test(t.strip(t.mk('listItems').innerHTML)), 'op het lijstje staat het gewicht erachter');
  const g = row('Rundergehakt').id; t.click('listItems', { act: 'pick', id: g }); await t.wait(300); t.click('listItems', { s: 'lpick', si: '0' }); await t.wait(30);
  const gekozen = all().find((x) => x.id === g); ok(gekozen.q && gekozen.qty === 2 && /nodig: 900 g/.test(t.strip(t.mk('listItems').innerHTML)), 'product gekozen: twee pakken van 500 g: ' + gekozen.name + ' ' + gekozen.qty);

  // nog een gerecht erbij en er opnieuw op: niet dubbel
  t.click('zmRec'); t.click('bookOut', { wk: '1' }); await t.wait(20); const voor = all().length;
  t.click('bookOut', { wkrm: 'Spaghetti bolognese' }); await t.wait(20); ok(!/Spaghetti/.test(out()) && /Zet \d+ op lijstje/.test(out()), 'gerecht weg');
  t.click('bookOut', { wkput: '1' }); await t.wait(30);
  ok(all().length < voor && all().filter((x) => /gehakt/i.test(x.w || x.name)).length === 1 && all().find((x) => x.id === g).amt === '500 g', 'het lijstje gaat mee, zonder dubbele regels');
  t.click('bookOut', { wkclear: '1' }); await t.wait(20); ok(week().r.length === 0 && /Kies een paar gerechten/.test(out()) && all().length > 0 && !all().some((x) => x.wk), 'leegmaken laat je lijstje staan');
  t.click('toastBtn'); await t.wait(20); ok(week().r.join() === 'Chili con carne', 'met Terugzetten is het er weer');
  up(); await t.wait(10); ok(title() === 'Recepten' && /Weekmenu 1 gerecht/.test(out()), 'terug naar Recepten, met hoeveel er in staat');

  // vanuit een recept
  t.click('bookOut', { bk: 'Lasagne' }); await t.wait(10); t.click('bookOut', { wkadd: '1' }); await t.wait(10); ok(week().r.join() === 'Chili con carne,Lasagne' && t.mk('toast').textContent === 'Staat in je weekmenu', 'vanuit een recept erbij zetten');

  // de app kiest
  t = app(); await t.wait(50); t.click('zmRec'); t.click('bookOut', { wk: '1' }); await t.wait(20);
  t.click('bookOut', { wkfill: '5' }); await t.wait(20); ok(week().r.length === 5 && new Set(week().r).size === 5, 'de app kiest er vijf: ' + week().r);
  t.click('bookOut', { wkfill: '1' }); await t.wait(20); ok(week().r.length === 6, 'en nog een erbij');
  t = app({ prefs: '{"vegan":true}' }); await t.wait(50); t.click('zmRec'); t.click('bookOut', { wk: '1' }); await t.wait(20); ok(!/voor mij/.test(out()), 'veganistisch weten we niet van de recepten: dan kiest de app niet');

  // geen verbinding, kapotte gegevens, Engels
  t = app({ week: JSON.stringify({ r: ['Hutspot', 'Bestaat niet', 5], sw: [] }) }, false); await t.wait(50); t.click('zmRec'); t.click('bookOut', { wk: '1' }); await t.wait(300);
  ok(/Hutspot/.test(out()) && /kruimige aardappelen/.test(out()) && !/Ongeveer|undefined|NaN|Prijzen zoeken/.test(out()), 'zonder prijzen werkt het lijstje gewoon: ' + out().slice(0, 200));
  t = app({ week: JSON.stringify({ r: ['Spaghetti bolognese'] }), lang: '"en"' }); await t.wait(50); t.click('zmRec'); t.click('bookOut', { wk: '1' }); await t.wait(300); ok(title() === 'Week menu' || /rundergehakt/.test(out()), 'Engels');
})().catch((e) => { console.error(e); process.exitCode = 1; });
