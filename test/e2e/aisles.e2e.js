// Lijstje op afdeling: groepen in de looproute, afdeling zelf kiezen (onthouden per product), afgevinkt onderaan.
const setup = require('./harness');
const lists = { Jumbo: [
  { id: 'a', ean: '', name: 'Shampoo', price: 3.99, qty: 1, done: false },
  { id: 'b', ean: '', name: 'Bananen', price: 1.49, qty: 1, done: false },
  { id: 'c', ean: '', name: 'Cadeaukaart', price: null, qty: 1, done: false },
  { id: 'd', ean: '871', name: 'Calvé 350 g', ac: 'ontbijt', price: 2.49, qty: 1, done: false },
] };
const pos = (html, s) => html.indexOf(s);
const txt = (t) => t.strip(t.mk('listItems').innerHTML.replace(/<select[\s\S]*?<\/select>/g, '')); // tekst zonder de keuzelijsten
(async () => {
  const ls = { hist: JSON.stringify([{ code: '1', name: 'Oud' }]), lists: JSON.stringify(lists), listShop: '"Jumbo"' };
  const t = setup({ ls });
  await t.wait(50);
  let h = txt(t);
  t.ok(!/Groente en fruit/.test(h) && t.mk("listHead").hidden === false, "standaard: lijstje zoals je het maakte, knop Op afdeling zichtbaar");
  t.click('listGroupBtn'); await t.wait(20);
  h = txt(t);
  t.ok(ls.listGroup === 'true', 'keuze bewaard');
  t.ok(pos(h, 'Groente en fruit') >= 0 && pos(h, 'Groente en fruit') < pos(h, 'Bananen'), 'kopje Groente en fruit boven Bananen');
  t.ok(pos(h, 'Bananen') < pos(h, 'Ontbijt en beleg') && pos(h, 'Ontbijt en beleg') < pos(h, 'Calvé') && pos(h, 'Calvé') < pos(h, 'Drogisterij en baby') && pos(h, 'Drogisterij en baby') < pos(h, 'Shampoo'), 'volgorde van de looproute; Calvé via de categorie van de scan: ' + h.slice(0, 160));
  t.ok(pos(h, 'Overig') > pos(h, 'Shampoo') && pos(h, 'Overig') < pos(h, 'Cadeaukaart'), 'onbekend product onder Overig');
  const sel = (t.mk('listItems').innerHTML.match(/<select[^>]*data-id="c"[\s\S]*?<\/select>/) || [''])[0];
  t.ok(/data-act="aisleSet"/.test(sel) && /value="snoep"/.test(sel) && /value="overig" selected/.test(sel), 'keuzelijst met afdelingen, huidige gekozen');
  t.fire('listItems', 'change', { target: { dataset: { act: 'aisleSet', id: 'c' }, value: 'snoep' } }); await t.wait(10);
  h = txt(t);
  t.ok(pos(h, 'Koek, snoep en chips') >= 0 && pos(h, 'Koek, snoep en chips') < pos(h, 'Cadeaukaart') && !/Overig/.test(h), 'zelf gekozen afdeling: ' + h.slice(-120));
  t.ok(JSON.parse(ls.aisleFix).cadeaukaart === 'snoep', 'onthouden voor de volgende keer dat je dit product toevoegt');
  t.click('listItems', { act: 'done', id: 'b' }); await t.wait(10);
  h = txt(t);
  t.ok(!/Groente en fruit/.test(h) && pos(h, 'Afgevinkt') >= 0 && pos(h, 'Afgevinkt') < pos(h, 'Bananen') && pos(h, 'Cadeaukaart') < pos(h, 'Afgevinkt'), 'afgevinkt gaat naar onderen, lege afdeling verdwijnt');
  t.click('listGroupBtn'); await t.wait(10);
  t.ok(ls.listGroup === 'false' && !/Afgevinkt|Ontbijt en beleg/.test(t.strip(t.mk('listItems').innerHTML)) && !/<select/.test(t.mk('listItems').innerHTML), 'weer uit: gewone volgorde');
})().catch((e) => { console.error(e); process.exitCode = 1; });
