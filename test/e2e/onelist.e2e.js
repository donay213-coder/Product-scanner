// Eén lijstje: alle producten samen, daarna kies je de winkel (of verdeel je). Opslag blijft per winkel, met vak "" zonder winkel.
const setup = require('./harness');
const it = (id, name, pm, price, extra = {}) => ({ id, ean: '', name, price, qty: 1, done: false, alt: null, pm, ...extra });
const melk = (p) => it('m', 'Halfvolle melk 1 l', { Lidl: 1.09, Jumbo: 1.19, Dirk: 1.15 }, p);
const pinda = (p) => it('p', 'Calvé Pindakaas 650 g', { Jumbo: 4.79, Dirk: 4.59 }, p);
const open = async (lists) => {
  const t = setup({ ls: { introDone: 'true', lists: JSON.stringify(lists), listShop: '"Jumbo"' } });
  await t.wait(30); t.click('tabList'); await t.wait(30);
  return t;
};
const L = (t) => JSON.parse(t.ls.lists);
(async () => {
  // oud lijstje bij twee winkels: alles zichtbaar, verdeeld
  let t = await open({ Jumbo: [melk(1.19)], Lidl: [it('b', 'Bananen', { Lidl: 1.49 }, 1.49)] });
  let txt = t.strip(t.mk('listItems').innerHTML);
  t.ok(/Halfvolle melk/.test(txt) && /Bananen/.test(txt), 'producten van beide winkels op één lijstje: ' + txt.slice(0, 120));
  t.ok(/Bij Jumbo/.test(txt) && /Bij Lidl/.test(txt), 'verdeeld: kopjes per winkel');
  t.ok(/Verdeeld/.test(t.strip(t.mk('listPickHead').innerHTML)), 'kop: verdeeld: ' + t.strip(t.mk('listPickHead').innerHTML));
  // afvinken en weghalen werken in elk vak
  t.click('listItems', { act: 'done', id: 'b' }); await t.wait(10);
  t.ok(L(t).Lidl[0].done === true, 'afvinken in het vak van Lidl');
  t.click('listItems', { act: 'rm', id: 'm' }); await t.wait(10);
  t.ok(!(L(t).Jumbo || []).length, 'weghalen in het vak van Jumbo');

  // nog geen winkel: vanaf-prijs en de kop zegt het
  t = await open({ '': [melk(1.09)] });
  txt = t.strip(t.mk('listItems').innerHTML);
  t.ok(/vanaf € 1,09/.test(txt), 'zonder winkel: "vanaf" met de laagste prijs: ' + txt);
  t.ok(/Nog geen winkel gekozen/.test(t.strip(t.mk('listPickHead').innerHTML)), 'kop: nog geen winkel');
  t.mk('liName').value = 'Kaas'; t.submit('listAdd'); await t.wait(10);
  t.ok(L(t)[''].some((x) => x.name === 'Kaas'), 'nieuw product zonder gekozen winkel → vak ""');
  t.ok(/prijs onbekend/.test(t.strip(t.mk('listItems').innerHTML)), 'product zonder prijs: "prijs onbekend"');

  // één winkel: nieuw product gaat naar die winkel, kop zegt waar
  t = await open({ Dirk: [melk(1.15)] });
  t.ok(/Je haalt het bij/.test(t.strip(t.mk('listPickHead').innerHTML)) && /Dirk/.test(t.strip(t.mk('listPickHead').innerHTML)), 'kop: je haalt het bij Dirk');
  t.mk('liName').value = 'Kaas'; t.submit('listAdd'); await t.wait(10);
  { const k = L(t).Dirk.find((x) => x.name === 'Kaas'); t.click('listItems', { act: 'price', id: k.id }); t.mk('priceVal').value = '3,50'; t.click('listItems', { act: 'priceSave', id: k.id }); } // eigen prijs bij het product
  t.ok(L(t).Dirk.some((x) => x.name === 'Kaas' && x.price === 3.5), 'nieuw product → vak Dirk');


  // keuzescherm: goedkoopste keuze bovenaan, alle winkels met totaal, kiezen = alles daarheen
  const was = () => it('w', 'Wasmiddel', { Lidl: 5.99, Dirk: 12.99, Jumbo: 13.49 }, null);
  t = await open({ '': [melk(1.09), pinda(4.59), was()] });
  t.ok(t.mk('pickSum').hidden === false && /Waar haal je het\?/.test(t.strip(t.mk('pickSum').innerHTML)), 'geel blok "Waar haal je het?" bij nog geen winkel');
  t.ok(t.mk('basketCard').hidden === true, 'keuzescherm eerst dicht');
  t.click('listPickHead'); await t.wait(10);
  const pk = t.strip(t.mk('basket').innerHTML);
  t.ok(t.mk('basketCard').hidden === false, 'tik op de kop: keuzescherm open');
  t.ok(/Goedkoopst/.test(pk) && /Verdeeld: Lidl en Dirk/.test(pk) && /€ 11,67/.test(pk), 'beste keuze: verdeeld over Lidl en Dirk € 11,67: ' + pk.slice(0, 160));
  t.ok(/Alles bij één winkel/.test(pk) && /Dirk € 18,73/.test(pk) && /Jumbo € 19,47/.test(pk), 'per winkel het totaal');
  t.ok(/Niet alles in de winkel/.test(pk) && /Lidl/.test(pk.split('Niet alles in de winkel')[1] || '') && /2 van 3/.test(pk), 'Lidl apart: 2 van 3');
  t.ok(/data-act="moveall" data-shop="Jumbo"[^>]*>[\s\S]*?class="pbar"/.test(t.mk('basket').innerHTML), 'balkje bij een duurdere winkel');
  t.click('basket', { act: 'moveall', shop: 'Lidl' }); await t.wait(10);
  let l = L(t);
  t.ok((l.Lidl || []).length === 3 && !(l[''] || []).length, 'Lidl gekozen: alle producten in het vak Lidl');
  t.ok(l.Lidl.find((x) => x.id === 'p').price === null, 'pindakaas heeft bij Lidl geen prijs');
  txt = t.strip(t.mk('listItems').innerHTML);
  t.ok(/Niet bij Lidl gevonden · bij Dirk € 4,59/.test(txt), 'niet bij Lidl: waar wel: ' + txt.slice(0, 200));
  t.ok(/Je haalt het bij/.test(t.strip(t.mk('listPickHead').innerHTML)) && t.mk('basketCard').hidden === true, 'kop: bij Lidl, keuzescherm weer dicht');
  t.click('listPickHead'); await t.wait(10);
  t.click('basket', { act: 'split', n: '2' }); await t.wait(10);
  l = L(t);
  t.ok((l.Lidl || []).length === 2 && (l.Dirk || []).length === 1 && l.Dirk[0].id === 'p', 'verdeeld: pindakaas naar Dirk, de rest bij Lidl');
  t.ok(/Verdeeld/.test(t.strip(t.mk('listPickHead').innerHTML)) && /Bij Dirk · 1/.test(t.strip(t.mk('listItems').innerHTML)), 'kop en stukken: verdeeld');
  t.click('listPickHead'); await t.wait(10);
  t.click('basket', { act: 'unsplit' }); await t.wait(10);
  t.ok((L(t).Lidl || []).length === 3, 'terugzetten: weer alles bij Lidl');
  // gekocht bij een vorige winkel (na kiezen van een andere winkel): blijft zichtbaar bij "gekocht"
  t = await open({ Jumbo: [{ id: 'd', ean: '', name: 'Gekochte melk', qty: 1, done: true, price: 1.19, pm: { Jumbo: 1.19 } }], Lidl: [{ id: 'k', ean: '', name: 'Kaas', qty: 1, done: false, price: 4.5, pm: { Lidl: 4.5 } }] });
  let gi = t.strip(t.mk('listItems').innerHTML);
  t.ok(/Je haalt het bij/.test(t.strip(t.mk('listPickHead').innerHTML)) && /1 gekocht/.test(gi) && /Gekochte melk/.test(gi), 'één winkel: gekocht bij een andere winkel staat bij gekocht: ' + gi);
  t.click('listItems', { act: 'done', id: 'd' }); await t.wait(10);
  t.ok(JSON.parse(t.ls.lists).Jumbo[0].done === false, 'en is weer terug te zetten');
  // leeg lijstje: uitleg, geen kop
  t = await open({});
  t.ok(/Nog niets op je lijstje/.test(t.strip(t.mk('listItems').innerHTML)), 'leeg: uitleg');
  t.ok(t.mk('listPickHead').hidden === true, 'leeg: geen kop');
  // leeg lijstje met een eerder gekozen winkel: het eerste product komt daar; zonder gekozen winkel: nog zonder winkel
  t.mk('liName').value = 'brood'; t.submit('listAdd'); await t.wait(10);
  t.ok((L(t).Jumbo || []).length === 1 && /Je haalt het bij/.test(t.strip(t.mk('listPickHead').innerHTML)), 'leeg, eerder Jumbo gekozen: brood bij Jumbo');
  const v = setup({ ls: { introDone: 'true' } }); await v.wait(30); v.click('tabList');
  v.mk('liName').value = 'brood'; v.submit('listAdd'); await v.wait(10);
  v.ok((JSON.parse(v.ls.lists)[''] || []).length === 1, 'nooit een winkel gekozen: brood nog zonder winkel');
})().catch((e) => { console.error(e); process.exitCode = 1; });
