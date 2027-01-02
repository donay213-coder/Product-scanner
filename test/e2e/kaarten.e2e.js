// Klantenkaarten: toevoegen met de camera, een foto of het nummer; laten zien bij de kassa; weghalen; alleen op deze telefoon.
const setup = require('./harness');
const NR = '4006381333931';
(async () => {
  let beeld = [], uit = 0, lampen = 0, vrij = 0;
  class BarcodeDetector { static async getSupportedFormats() { return ['ean_13', 'code_128', 'qr_code', 'aztec', 'itf']; } async detect() { const x = beeld.length > 1 ? beeld.shift() : beeld[0]; return x ? [{ rawValue: x[0], format: x[1] }] : []; } }
  const camera = { mediaDevices: { getUserMedia: async () => ({ getTracks: () => [{ stop() { uit++; } }] }) }, wakeLock: { request: async () => { lampen++; return { release() { vrij++; } }; } } };
  let t = setup({ ls: { introDone: 'true' }, navigator: camera, extra: { BarcodeDetector } });
  const { ok, strip } = t; let mk = t.mk;
  const sheet = () => strip(mk('sShBody').innerHTML), sh = async (s, d = {}) => { t.click('sSheet', { s, ...d }); await t.wait(20); }, kaarten = () => JSON.parse(t.ls.cards || '[]');
  await t.wait(50); mk('kVideo').play = async () => {};
  ok(/Bewaar hier je Bonuskaart/.test(strip(mk('cardList').innerHTML)) && mk('cardsV').textContent === '', 'nog geen kaarten: korte uitleg');

  // 1. Met de camera: pas na twee keer hetzelfde
  beeld = [['123', 'itf'], [NR, 'ean_13']];
  t.click('cardAdd'); await t.wait(60);
  ok(/Scan je kaart.*Foto of schermfoto kiezen.*Nummer typen/.test(sheet()), 'camera, foto of nummer: ' + sheet());
  await t.wait(700);
  ok(/Van welke winkel is deze kaart\?/.test(sheet()) && /Albert Heijn Jumbo Etos Kruidvat/.test(sheet()), 'gelezen, dan kiezen van welke winkel: ' + sheet());
  ok(uit === 1, 'de camera gaat uit na het scannen');
  await sh('kshop', { v: 'Albert Heijn' });
  ok(JSON.stringify(kaarten().map((c) => [c.name, c.code, c.fmt])) === JSON.stringify([['Albert Heijn', NR, 'ean_13']]), 'bewaard: ' + t.ls.cards);
  ok(/<svg[^>]*>.*<path fill="#000"/.test(mk('sShBody').innerHTML) && /4 006381 333931/.test(sheet()), 'je ziet meteen de kaart met het nummer');
  ok(lampen === 1, 'het scherm blijft aan'); await sh('close'); ok(vrij === 1, 'en mag daarna weer uit');
  ok(mk('cardsV').textContent == 1 && /Albert Heijn/.test(strip(mk('cardList').innerHTML)), 'staat in de lijst bij Meer');

  // 2. Dezelfde kaart nog een keer: de app laat hem gewoon zien
  beeld = [[NR, 'ean_13']]; t.click('cardAdd'); await t.wait(500);
  ok(/Albert Heijn/.test(sheet()) && kaarten().length === 1 && /Deze kaart had je al/.test(sheet()), 'dubbel: ' + sheet()); await sh('close');

  // 3. Een soort die niet kan
  beeld = [['abc', 'aztec']]; t.click('cardAdd'); await t.wait(500);
  ok(/kan de app niet bewaren/.test(mk('kStat').textContent) && kaarten().length === 1, 'Aztec: eerlijk zeggen dat het niet kan: ' + mk('kStat').textContent);
  beeld = []; await sh('close'); ok(uit === 3, 'venster dicht: camera uit');

  // 4. Nummer typen
  t.click('cardAdd'); await t.wait(30); await sh('ktype'); ok(/Typ het nummer/.test(sheet()) && uit === 4, 'nummer typen: camera uit');
  mk('kNr').value = '4006381333932'; await sh('knr'); ok(/Klopt het nummer\?/.test(mk('toast').textContent) && /Typ het nummer/.test(sheet()), 'een tikfout valt op: ' + mk('toast').textContent);
  mk('kNr').value = '6299 9900 1234 5678'; await sh('knr'); ok(/Van welke winkel/.test(sheet()) && !/Albert Heijn/.test(sheet()), 'nummer goed; Albert Heijn staat er niet meer bij');
  mk('kName').value = '   '; await sh('kshop'); ok(kaarten().length === 1, 'zonder naam gebeurt er niets');
  mk('kName').value = 'Sport <b>&'; t.fire('sSheet', 'keydown', { key: 'Enter', target: { id: 'kName', tagName: 'INPUT' }, preventDefault() {} }); await t.wait(20);
  ok(kaarten().length === 2 && kaarten()[1].code === '6299990012345678' && kaarten()[1].fmt === 'code_128', 'eigen naam, met Enter: ' + JSON.stringify(kaarten()[1]));
  ok(!/<b>/.test(mk('cardList').innerHTML), 'rare tekens in de naam doen niets'); await sh('close');

  // 5. Openen, weghalen en terugzetten
  const id = kaarten()[1].id; t.click('cardList', { s: 'kopen', id }); await t.wait(20); ok(/6299 9900 1234 5678/.test(sheet()), 'kaart openen vanuit de lijst');
  await sh('krm'); ok(kaarten().length === 1 && mk('toastBtn').textContent === 'Terugzetten', 'weggehaald');
  t.click('toastBtn'); ok(kaarten().length === 2 && kaarten().some((c) => c.id === id), 'en weer teruggezet');

  // 6. Niets ervan verlaat de telefoon
  ok(!t.calls.some((u) => u.includes(NR) || u.includes('6299990012345678')), 'geen enkel verzoek met een kaartnummer');

  // 7. In de winkel: één tik naar de kaart van die winkel
  const ls = { introDone: 'true', cards: t.ls.cards, listShop: '"Albert Heijn"', lists: JSON.stringify({ 'Albert Heijn': [{ id: 'm', ean: '', name: 'Melk', price: 1.15, pm: { 'Albert Heijn': 1.15 }, qty: 1, done: false }] }) };
  t = setup({ ls: { ...ls } }); mk = t.mk; await t.wait(50);
  ok(mk('cardRow').hidden === true, 'thuis geen regel Klantenkaart op het lijstje');
  t.click('listDone'); await t.wait(30);
  ok(mk('cardRow').hidden === false && mk('cardRowV').textContent === 'Albert Heijn', 'in de winkel wel, met de kaart van die winkel');
  t.click('cardRow'); await t.wait(20); ok(/Albert Heijn 4 006381 333931/.test(sheet()), 'één tik en je ziet hem');
  await sh('close'); t.click('sCardRow'); await t.wait(20); ok(/Welke kaart\? Albert Heijn Sport/.test(sheet()), 'in Samen kies je welke kaart: ' + sheet());
  await sh('close'); t.click('cardAdd'); await t.wait(30); ok(/camera werkt hier niet/.test(mk('kStat').textContent), 'zonder camera: foto of nummer');

  // 8. Kapotte opslag: de app start gewoon
  t = setup({ ls: { introDone: 'true', cards: '[{"id":1},null,{"id":"a","name":"X","code":"1","fmt":"aztec"}]' } }); await t.wait(30);
  ok(t.mk('cardsV').textContent === '', 'kapotte kaarten worden overgeslagen');
})().catch((e) => { console.error(e); process.exitCode = 1; });
