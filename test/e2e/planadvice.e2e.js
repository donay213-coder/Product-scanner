// Eén winkel of meer: tot 3 winkels, drempel per extra winkel zelf te kiezen, alleen jouw winkels.
const setup = require('./harness');
const it = (id, name, pm) => ({ id, ean: '', name, qty: 1, done: false, price: null, pm, upd: Date.now() });
const start = { Jumbo: [it('a', 'Koffie', { Lidl: 5, Dirk: 10, Jumbo: 10 }), it('b', 'Wasmiddel', { Lidl: 10, Dirk: 5, Jumbo: 10 }), it('c', 'Kaas', { Lidl: 10, Dirk: 10, Jumbo: 5 })] };
(async () => {
  const ls = { lists: JSON.stringify(start), listShop: '"Jumbo"' };
  const t = setup({ ls });
  t.click('tabList');
  t.click('listPickHead');
  let b = t.strip(t.mk('basket').innerHTML);
  t.ok(/Goedkoopst € 15,00 Verdeeld: (Lidl, Dirk en Jumbo|Lidl, Jumbo en Dirk|Dirk, Lidl en Jumbo|Dirk, Jumbo en Lidl|Jumbo, Lidl en Dirk|Jumbo, Dirk en Lidl) /.test(b) && /€ 15,00/.test(b) && /€ 10,00 goedkoper dan alles bij/.test(b), 'elke extra winkel scheelt € 5: advies 3 winkels: ' + b.slice(0, 200));
  t.ok(/Alles bij één winkel .*Lidl € 25,00/.test(b) && /\(€ 25,00\)/.test(b), 'ook: alles bij één winkel kost € 25,00');
  t.ok(/data-act="split" data-n="3"/.test(t.mk('basket').innerHTML) && /class="pkbest" data-act="split"/.test(t.mk('basket').innerHTML), 'tik op het advies: zo verdelen');
  t.fire('basket', 'change', { target: { dataset: { act: 'splitmin' }, value: '10' } });
  b = t.strip(t.mk('basket').innerHTML);
  t.ok(ls.splitMin === '10' && /Advies € 25,00 Alles bij/.test(b), 'drempel € 10: advies alles bij één winkel');
  t.ok(/2 winkels \([^)]*\): € 20,00, € 5,00 goedkoper/.test(b) && /3 winkels \([^)]*\): € 15,00, € 10,00 goedkoper/.test(b), 'met wat 2 en 3 winkels zouden schelen: ' + b);
  t.ok(/minder dan € 10,00/.test(b) && /minder dan € 20,00 \(€ 10,00 per extra winkel\)/.test(b), 'met de reden');
  const ls2 = { lists: JSON.stringify(start), listShop: '"Jumbo"', myShops: JSON.stringify(['Lidl', 'Dirk']) };
  const u = setup({ ls: ls2 });
  u.click('tabList');
  u.click('listPickHead');
  const c = u.strip(u.mk('basket').innerHTML);
  u.ok(!/Jumbo\)|Jumbo:|, Jumbo|Jumbo en/.test(c.replace(/lijstje van Jumbo/g, '')) && /Alleen jouw winkels/.test(c), 'Mijn winkels: alleen Lidl en Dirk vergeleken: ' + c.slice(0, 300));
  u.ok(/Goedkoopst € 20,00 Verdeeld: (Lidl en Dirk|Dirk en Lidl) /.test(c) && /€ 5,00 goedkoper dan alles bij (Lidl|Dirk)/.test(c), 'Lidl en Dirk samen € 20,00 (scheelt € 5)');
})().catch((e) => { console.error(e); process.exitCode = 1; });
