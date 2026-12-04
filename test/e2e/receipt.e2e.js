// Kassabon fotograferen: tekst lezen op de telefoon, regels controleren, opslaan als gekocht (bespaarteller),
// producten op je lijstje afvinken met de prijs van de bon en die prijs bewaren als jouw prijs.
const setup = require('./harness');
const AH = `ALBERT HEIJN
AH HALFV MELK          1,05
CALVE PINDAKAAS        3,49
BONUS CALVE           -0,50
WC PAPIER              2,99
SUBTOTAAL              7,03
TOTAAL                 7,03
04-12-2026 14:32`;
let ocrCalls = 0;
const Tesseract = { createWorker: async (lang) => ({ recognize: async () => { ocrCalls++; return { data: { text: AH } }; }, terminate: async () => {} }), lang: null };
const L = { 'Albert Heijn': [
  { id: 'm', ean: '8710000000001', name: 'AH Halfvolle melk 1 l', price: 1.15, qty: 1, done: false, pm: { 'Albert Heijn': 1.15, Jumbo: 1.25 } },
  { id: 'p', ean: '', q: 'Calvé Pindakaas 350 g', name: 'Calvé Pindakaas 350 g', price: 3.49, qty: 1, done: true, pm: {} },
  { id: 'b', ean: '', name: 'Bananen', price: null, qty: 1, done: false } ] };
(async () => {
  const ls = { hist: JSON.stringify([{ code: '1', name: 'Oud' }]), lists: JSON.stringify(L), listShop: '"Albert Heijn"',
    spent: JSON.stringify([{ id: 'p', t: Date.now() - 3600e3, name: 'Calvé Pindakaas 350 g', shop: 'Albert Heijn', price: 3.49, qty: 1, saved: null }]) };
  const t = setup({ ls, extra: { Tesseract } });
  await t.wait(50);
  t.mk('rcPanel').hidden = true;
  t.mk('rcFile').files = [{ name: 'bon.jpg', type: 'image/jpeg', size: 1000 }];
  t.fire('rcFile', 'change', { target: t.mk('rcFile') }); await t.wait(100);
  const raw = t.mk('rcOut').innerHTML, h = t.strip(raw);
  t.ok(ocrCalls === 1 && t.mk('rcPanel').hidden === false, 'foto gelezen op de telefoon');
  t.ok(/AH halfv melk/.test(h) && /AH Halfvolle melk 1 l/.test(h), 'melk gekoppeld aan je lijstje: ' + h);
  t.ok(/Calve pindakaas/.test(h) && /data-rp="1"[^>]*value="2,99"/.test(raw), 'pindakaas met bonus: € 2,99 betaald');
  t.ok(/WC papier|Wc papier/.test(h) && /niet op je lijstje/.test(h), 'wc-papier staat niet op je lijstje: telt wel mee bij uitgaven');
  t.ok(/klopt/.test(t.strip(t.mk('rcSum').innerHTML)), 'totaal klopt met de bon: ' + t.strip(t.mk('rcSum').innerHTML));
  t.ok(t.mk('rcShop').value === 'Albert Heijn', 'winkel herkend');
  t.fire('rcOut', 'change', { target: { dataset: { rp: '0' }, value: '1,09' } });
  t.click('rcSave'); await t.wait(20);
  const lists = JSON.parse(ls.lists)['Albert Heijn'], spent = JSON.parse(ls.spent);
  const melk = lists.find((x) => x.id === 'm');
  t.ok(melk.done === true && melk.price === 1.09, 'melk afgevinkt met de (verbeterde) prijs van de bon');
  t.ok(JSON.parse(ls['mine:8710000000001'])[0].price === 1.09 && JSON.parse(ls['mine:8710000000001'])[0].shop === 'Albert Heijn', 'bewaard als jouw prijs voor die barcode');
  t.ok(JSON.parse(ls['mine:Calvé Pindakaas 350 g'])[0].price === 2.99, 'ook zonder barcode (op naam)');
  t.ok(spent.length === 3, 'uitgaven: melk, pindakaas (niet dubbel), wc-papier: ' + spent.map((e) => e.name).join(', '));
  t.ok(spent.find((e) => e.id === 'p').price === 2.99, 'pindakaas was al afgevinkt: nu met de bonprijs');
  t.ok(spent.some((e) => /papier/i.test(e.name) && e.price === 2.99), 'wc-papier telt mee');
  t.ok(lists.find((x) => x.id === 'b').done === false, 'bananen niet op de bon: niet afgevinkt');
  t.ok(t.mk('rcPanel').hidden === true, 'blok dicht na opslaan');
})().catch((e) => { console.error(e); process.exitCode = 1; });
