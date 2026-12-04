// Weekbudget: instellen bij Meer; in de bespaarteller hoeveel er nog over is; bij het lijstje of het erin past.
const setup = require('./harness');
const now = Date.now();
const lists = { Lidl: [{ id: 'a', ean: '', name: 'Kaas', price: 15, qty: 2, done: false, pm: {} }] };
(async () => {
  const ls = { hist: JSON.stringify([{ code: '1', name: 'Oud' }]), lists: JSON.stringify(lists), listShop: '"Lidl"',
    spent: JSON.stringify([{ id: 'x', t: now - 60e3, name: 'Melk', shop: 'Lidl', price: 25, qty: 1, saved: 0 }]) };
  const t = setup({ ls });
  await t.wait(50);
  const note = () => t.strip(t.mk('listNote').textContent).replace(/ /g, ' ');
  t.ok(!/budget/i.test(note()) && !/budget/i.test(t.strip(t.mk('spendBudget').innerHTML || '')), 'zonder budget: niets over budget');
  t.fire('budgetIn', 'change', { target: { value: '50' } }); await t.wait(10);
  t.ok(ls.budget === '50', 'budget bewaard');
  const b = t.strip(t.mk('spendBudget').innerHTML).replace(/ /g, ' ');
  t.ok(/Weekbudget € 50,00: nog € 25,00/.test(b), 'bespaarteller: nog € 25 over deze week: ' + b);
  t.ok(/€ 5,00 meer dan je nog over hebt/.test(note()), 'lijstje van € 30 past niet: € 5 te veel: ' + note());
  t.fire('budgetIn', 'change', { target: { value: '80' } }); await t.wait(10);
  t.ok(/Past in je weekbudget/.test(note()) && /nog € 55,00/.test(note()), 'met € 80: past, nog € 55 over');
  t.fire('budgetIn', 'change', { target: { value: '' } }); await t.wait(10);
  t.ok(!ls.budget || ls.budget === '0', 'leeg: geen budget');
  t.ok(!/budget/i.test(note()), 'en geen melding meer');
})().catch((e) => { console.error(e); process.exitCode = 1; });
