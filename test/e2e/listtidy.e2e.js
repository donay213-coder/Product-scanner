// Opgeruimd lijstje: per product naam en prijs; "per stuk" alleen als het iets zegt; aantal en weghalen achter een tik; gekochte producten ingeklapt.
const setup = require('./harness');
const it = (id, name, price, qty = 1, done = false) => ({ id, ean: '', name, price, qty, done, alt: null, pm: price ? { Jumbo: price } : null });
const L = { Jumbo: [it('a', 'Halfvolle melk 1 l', 1.19), it('b', 'Bananen', null), it('c', 'Calvé Pindakaas 650 g', 4.79, 2), it('d', 'Volkorenbrood', 2.39, 1, true)] };
const item = (t, id) => (t.mk('listItems').innerHTML.split(/<div class="li(?=[" ])/).find((s) => s.includes(`data-id="${id}"`)) || '');
const subOf = (h) => (h.match(/<div class="sub"[^>]*>/) || [''])[0];
const editOf = (h) => (h.match(/<div class="liedit"[^>]*>/) || ['<div class="liedit" ontbreekt>'])[0];
(async () => {
  const t = setup({ ls: { introDone: 'true', lists: JSON.stringify(L), listShop: '"Jumbo"' } });
  await t.wait(30); t.click('tabList'); await t.wait(30);
  t.ok(/hidden/.test(subOf(item(t, 'a'))) && /€ 1,19 per stuk/.test(t.strip(item(t, 'a'))), '1 stuk met prijs: regel "per stuk" verborgen (wel in de opmaak)');
  t.ok(subOf(item(t, 'c')) && !/hidden/.test(subOf(item(t, 'c'))) && /€ 4,79 per stuk/.test(t.strip(item(t, 'c'))), '2 stuks: "per stuk" zichtbaar');
  t.ok(/2×/.test(t.strip(item(t, 'c'))), '2 stuks: "2×" bij de naam');
  t.ok(/Kies product<\/button>/.test(item(t, 'b')) && !/Kies product/.test(item(t, 'a')), 'zonder prijs: een knop "Kies product" op de plek van de prijs');
  t.ok(/data-act="edit" data-id="a"/.test(item(t, 'a')) && /hidden/.test(editOf(item(t, 'a'))), 'naam is een knop; aantal en weghalen eerst verborgen');
  t.click('listItems', { act: 'edit', id: 'a' }); await t.wait(30);
  const a = item(t, 'a');
  t.ok(editOf(a) && !/hidden/.test(editOf(a)) && /data-act="dec"/.test(a) && /data-act="inc"/.test(a) && /data-act="rm"/.test(a), 'na tik op de naam: −, + en weghalen zichtbaar');
  t.ok(/aria-expanded="true"/.test(a), 'naamknop zegt dat hij open is');
  t.click('listItems', { act: 'inc', id: 'a' }); await t.wait(30);
  t.ok(!/hidden/.test(editOf(item(t, 'a'))) && /2×/.test(t.strip(item(t, 'a'))), 'na + blijft hij open, nu 2 stuks');
  t.click('listItems', { act: 'edit', id: 'a' }); await t.wait(30);
  t.ok(/hidden/.test(editOf(item(t, 'a'))), 'nog een tik: dicht');
  const html = t.mk('listItems').innerHTML;
  t.ok(/<details class="donefold"><summary>1 gekocht<\/summary>[\s\S]*data-id="d"/.test(html), 'afgevinkt product ingeklapt onder "1 gekocht"');
  t.ok(html.indexOf('data-id="d"') > html.indexOf('data-id="c"'), 'gekocht staat onderaan');
})().catch((e) => { console.error(e); process.exitCode = 1; });
