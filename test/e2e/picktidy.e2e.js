// "Waar haal je het?" netjes: terugzetten alleen na een echte wijziging, Mijn winkels bovenaan (andere ingeklapt),
// en de knop onderin heet "Lijstje" (het is één lijstje).
const fs = require('fs'), path = require('path');
const setup = require('./harness');
const it = (id, name, pm, price) => ({ id, ean: '', name, price, qty: 1, done: false, alt: null, pm });
const melk = (p) => it('m', 'Halfvolle melk 1 l', { Lidl: 1.09, Jumbo: 1.19, Dirk: 1.15, 'Albert Heijn': 1.0 }, p);
const pinda = (p) => it('p', 'Calvé Pindakaas 650 g', { Jumbo: 4.79, Dirk: 4.59, 'Albert Heijn': 4.0 }, p);
const open = async (lists, more = {}) => {
  const t = setup({ ls: { introDone: 'true', lists: JSON.stringify(lists), listShop: '"Jumbo"', ...more } });
  await t.wait(30); t.click('tabList'); await t.wait(30);
  return t;
};
const L = (t) => JSON.parse(t.ls.lists);
const pick = async (t) => { t.click('listPickHead'); await t.wait(10); return t.mk('basket').innerHTML; };
(async () => {
  // 1. Terugzetten alleen als er echt iets veranderd is
  let t = await open({ Lidl: [melk(1.09), pinda(null)] });
  await pick(t);
  t.click('basket', { act: 'moveall', shop: 'Lidl' }); await t.wait(10);
  let h = await pick(t);
  t.ok(!/data-act="unsplit"/.test(h), 'tik op de winkel waar je het al haalt: geen "Vorige keuze terugzetten"');
  t.click('basket', { act: 'moveall', shop: 'Jumbo' }); await t.wait(10);
  t.ok((L(t).Jumbo || []).length === 2 && !(L(t).Lidl || []).length, 'Jumbo gekozen: alles bij Jumbo');
  h = await pick(t);
  t.ok(/data-act="unsplit"/.test(h), 'na een echte wijziging: wel terugzetten');
  t.click('basket', { act: 'moveall', shop: 'Jumbo' }); await t.wait(10);
  h = await pick(t);
  t.ok(/data-act="unsplit"/.test(h), 'nog eens Jumbo (niets veranderd): terugzetten naar Lidl blijft');
  t.click('basket', { act: 'unsplit' }); await t.wait(10);
  t.ok((L(t).Lidl || []).length === 2 && !(L(t).Jumbo || []).length, 'terugzetten: weer alles bij Lidl');
  t.ok(t.mk('toast').textContent === 'Lijstje teruggezet', 'melding in enkelvoud: ' + t.mk('toast').textContent);

  // 2. Mijn winkels: die bovenaan, andere winkels ingeklapt; "laagste" en het gele blok gaan over jouw winkels
  t = await open({ '': [melk(1.0), pinda(4.0)] }, { myShops: JSON.stringify(['Jumbo', 'Dirk']) });
  t.ok(/Alles bij Dirk/.test(t.strip(t.mk('pickSum').innerHTML)) && /€ 5,74/.test(t.strip(t.mk('pickSum').innerHTML)), 'geel blok: goedkoopst van jouw winkels (Dirk € 5,74): ' + t.strip(t.mk('pickSum').innerHTML));
  h = await pick(t);
  const [top, rest = ''] = h.split(/<details class="morerows pkother"[^>]*>/);
  t.ok(/data-shop="Dirk"/.test(top) && /data-shop="Jumbo"/.test(top), 'jouw winkels staan bovenaan');
  t.ok(!/data-act="moveall" data-shop="Albert Heijn"/.test(top) && !/data-act="moveall" data-shop="Lidl"/.test(top), 'andere winkels niet tussen jouw winkels');
  t.ok(/Andere winkels \(2\)/.test(t.strip(rest)) && /data-shop="Albert Heijn"/.test(rest) && /data-shop="Lidl"/.test(rest), 'andere winkels ingeklapt: ' + t.strip(rest).slice(0, 160));
  t.ok(/Dirk\s*€ 5,74\s*laagste/.test(t.strip(top)), '"laagste" bij de goedkoopste van jouw winkels: ' + t.strip(top).slice(0, 200));
  t.ok(/€ 0,74 goedkoper/.test(t.strip(rest)), 'een andere winkel die goedkoper is, zegt hoeveel: ' + t.strip(rest).slice(0, 200));
  // open blijft open als het scherm opnieuw getekend wordt (bv. als de folderaanbiedingen binnenkomen)
  t.fire('basket', 'toggle', { target: { dataset: { fold: 'others' }, open: true } });
  t.fire('basket', 'change', { target: { dataset: { act: 'splitmin' }, value: '3' } }); await t.wait(10);
  t.ok(/<details class="morerows pkother" data-fold="others" open>/.test(t.mk('basket').innerHTML), 'Andere winkels blijft open na opnieuw tekenen');
  t.fire('basket', 'toggle', { target: { dataset: { fold: 'others' }, open: false } });
  t.fire('basket', 'change', { target: { dataset: { act: 'splitmin' }, value: '3' } }); await t.wait(10);
  t.ok(/<details class="morerows pkother" data-fold="others">/.test(t.mk('basket').innerHTML), 'en dicht blijft dicht');
  t.click('basket', { act: 'moveall', shop: 'Albert Heijn' }); await t.wait(10);
  t.ok((L(t)['Albert Heijn'] || []).length === 2, 'een ingeklapte winkel is nog steeds te kiezen');

  // zonder Mijn winkels: alles zoals het was, niets ingeklapt
  t = await open({ '': [melk(1.0), pinda(4.0)] });
  h = await pick(t);
  t.ok(!/pkother/.test(h) && /data-shop="Albert Heijn"/.test(h) && /Alles bij Albert Heijn/.test(t.strip(h)), 'zonder Mijn winkels: alle winkels, niets ingeklapt');
  // Mijn winkels zonder prijzen: alle winkels vergeleken, niets ingeklapt
  t = await open({ '': [melk(1.0), pinda(4.0)] }, { myShops: JSON.stringify(['Hoogvliet']) });
  h = await pick(t);
  t.ok(!/pkother/.test(h) && /data-shop="Albert Heijn"/.test(h), 'Mijn winkels zonder prijzen: alle winkels, niets ingeklapt');

  // 3. De knop onderin heet "Lijstje"
  const html = fs.readFileSync(process.env.HTML || path.join(__dirname, '../../dist/index.html'), 'utf8');
  const tab = (html.match(/<button id="tabList"[\s\S]*?<\/button>/) || [''])[0].replace(/<[^>]+>/g, '').trim();
  t.ok(tab === 'Lijstje', 'knop onderin: "Lijstje" (was: ' + tab + ')');
  const shown = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ');
  t.ok(!/[Ll]ijstjes/.test(shown.replace(/Lijstjes, vaste boodschappen|\(lijstjes, eigen prijzen/g, '')), 'vaste teksten noemen het lijstje in enkelvoud (behalve wat er op het apparaat staat): ' + (shown.match(/.{0,40}[Ll]ijstjes.{0,40}/) || [''])[0]);
  t.ok(/>Naar je lijstje</.test(html), 'knop na achter elkaar scannen: "Naar je lijstje"');
})().catch((e) => { console.error(e); process.exitCode = 1; });
