// Bespaarteller: afgevinkte boodschappen tellen als gekocht; uitgegeven en bespaard per week en maand.
const setup = require('./harness');
const lists = { Lidl: [
  { id: 'a', ean: '871', name: 'Calvé Pindakaas 350 g', price: 2.49, qty: 2, done: false, pm: { Lidl: 2.49, 'Albert Heijn': 3.49, Jumbo: 3.29 } },
  { id: 'b', ean: '', name: 'Bananen', price: null, qty: 1, done: false, pm: {} },
] };
(async () => {
  const ls = { hist: JSON.stringify([{ code: '1', name: 'Oud' }]), lists: JSON.stringify(lists), listShop: '"Lidl"' };
  const t = setup({ ls });
  await t.wait(50);
  t.ok(t.mk('spendBox').hidden === true, 'nog niets afgevinkt: geen teller');
  t.click('listItems', { act: 'done', id: 'a' }); await t.wait(50);
  t.ok(t.mk('spendBox').hidden === false, 'na afvinken: teller zichtbaar');
  const w = t.strip(t.mk('spendWeek').innerHTML);
  t.ok(/€ 4,98 uitgegeven/.test(w) && /€ 1,80 bespaard/.test(w), 'deze week: uitgegeven en bespaard: ' + w);
  t.ok(/€ 4,98/.test(t.strip(t.mk('spendMonth').innerHTML)), 'deze maand ook');
  t.ok(JSON.parse(ls.spent).length === 1, 'bewaard op het apparaat (gaat mee in de back-up)');
  t.click('listItems', { act: 'done', id: 'b' }); await t.wait(50);
  t.ok(/1 zonder prijs/.test(t.strip(t.mk('spendWeek').innerHTML)), 'product zonder prijs apart genoemd');
  t.click('listItems', { act: 'done', id: 'a' }); await t.wait(50);
  t.ok(!/4,98/.test(t.strip(t.mk('spendWeek').innerHTML)) && JSON.parse(ls.spent).length === 1, 'vinkje meteen teruggezet: telt niet meer');
  t.click('spendClear'); t.ok(JSON.parse(ls.spent).length === 1, 'op nul zetten vraagt eerst bevestiging');
  t.click('spendClear'); await t.wait(20);
  t.ok(JSON.parse(ls.spent).length === 0 && t.mk('spendBox').hidden === true, 'tweede tik: teller op nul');
})().catch((e) => { console.error(e); process.exitCode = 1; });
