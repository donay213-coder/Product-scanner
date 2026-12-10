// Kassabonprijzen delen zonder account (via de eigen server): bij opslaan gaan winkel, productnaam, barcode en prijs per stuk mee
// (alleen producten die op je lijstje gekoppeld zijn, geen foto, geen naam). Wie daarna een product bekijkt, ziet die prijs
// bij een winkel zonder andere prijs, met "kassabon" en wanneer. Uitschieters tellen niet. Zonder eigen server: niets.
const setup = require('./harness');
const fs = require('fs'), path = require('path');
const cjb = JSON.parse(fs.readFileSync(path.join(__dirname, '../fixtures/fake.json'), 'utf8'));
const BOL = 'https://bol.test/';
const BON = `VOMAR\nAH HALFV MELK          1,09\nCALVE PINDAKAAS        2,89\nTOTAAL                 3,98\n${new Date().toLocaleDateString('nl-NL', { day: '2-digit', month: '2-digit', year: 'numeric' }).replace(/\//g, '-')}`;
const Tesseract = { createWorker: async () => ({ recognize: async () => ({ data: { text: BON } }), terminate: async () => {} }) };
const L = { Vomar: [{ id: 'p', ean: '8712100000000', name: 'Calvé Pindakaas 650 g', price: null, qty: 1, done: false, pm: {} }, { id: 'm', ean: '', name: 'Halfvolle melk', price: null, qty: 1, done: false }] };
const today = new Date().toISOString().slice(0, 10);
(async () => {
  const posted = [];
  const shared = { items: [
    { s: 'Vomar', n: 'Calvé Pindakaas 650 g', e: '8712100000000', p: 2.89, c: 2, d: today },
    { s: 'Dirk', n: 'Calvé Pindakaas 650 g', p: 0.29, c: 1, d: today }, // uitschieter: telt niet
  ] };
  const routes = (u, r, o = {}) => {
    if (u === BOL + 'status') return r({ ok: false, lists: true, prices: true });
    if (u === BOL + 'prijzen' && o.method === 'POST') { posted.push(JSON.parse(o.body)); return r({ ok: true, n: 1 }); }
    if (u === BOL + 'prijzen') return r(JSON.parse(JSON.stringify(shared)));
    if (u.includes('world.openfoodfacts')) return r({ status: 1, product: { product_name: 'Pindakaas', brands: 'Calvé', quantity: '650 g' } });
    if (u.includes('prices.openfoodfacts')) return r({ items: [] });
    if (u.includes('cdn.jsdelivr.net/gh/supermarkt') || u.includes('checkjebon')) return r(JSON.parse(JSON.stringify(cjb)));
  };
  const ls = { introDone: 'true', lists: JSON.stringify(L), listShop: '"Vomar"' };
  const t = setup({ routes, ls, extra: { BOL_BASE: BOL, Tesseract, AbortSignal: { timeout: () => undefined } } });
  const { mk, ok, strip, click, fire, wait, scan } = t;
  await wait(60);
  // bon opslaan → delen
  mk('rcFile').files = [{ name: 'bon.jpg', type: 'image/jpeg', size: 1000 }];
  fire('rcFile', 'change', { target: mk('rcFile') }); await wait(100);
  ok(mk('rcShareRow').hidden === false && mk('rcShare').checked === true, 'keuze "prijzen delen" staat aan (eigen server kan het)');
  click('rcSave'); await wait(30);
  ok(posted.length === 1, 'één keer ingestuurd');
  const b = posted[0] || {};
  ok(b.shop === 'Vomar' && b.date === today, 'winkel en datum van de bon: ' + JSON.stringify({ shop: b.shop, date: b.date }));
  ok(JSON.stringify(b.items) === JSON.stringify([{ n: 'Calvé Pindakaas 650 g', e: '8712100000000', p: 2.89 }]), 'alleen gekoppelde producten met barcode, naam en prijs: ' + JSON.stringify(b.items));
  ok(!('photo' in b) && !('name' in b) && Object.keys(b).sort().join(',') === 'date,items,shop', 'verder niets (geen foto, geen naam)');
  // delen uit: niets insturen
  mk('rcFile').files = [{ name: 'bon.jpg', type: 'image/jpeg', size: 1000 }];
  fire('rcFile', 'change', { target: mk('rcFile') }); await wait(100);
  mk('rcShare').checked = false; fire('rcShare', 'change', { target: mk('rcShare') });
  click('rcSave'); await wait(30);
  ok(posted.length === 1 && ls.rcShare === 'false', 'delen uit: niets ingestuurd, keuze onthouden');
  // product bekijken: Vomar-prijs van een kassabon erbij; uitschieter (Dirk € 0,29) niet
  await scan('8712100000000'); await wait(300);
  const p = strip(mk('prices').innerHTML);
  ok((p.match(/Vomar/g) || []).length === 1 && /Vomar\s*Jij/.test(p), 'je eigen bonprijs gaat voor: Vomar maar één keer');
  // iemand anders bekijkt het product: Vomar-prijs van een kassabon erbij; uitschieter (Dirk € 0,29) niet
  const v = setup({ routes, ls: { introDone: 'true', liveSrv: JSON.stringify({ ok: true, prices: true, at: Date.now() }) }, extra: { BOL_BASE: BOL, AbortSignal: { timeout: () => undefined } } });
  await v.wait(50); await v.scan('8712100000000'); await v.wait(300);
  const q = v.strip(v.mk('prices').innerHTML);
  v.ok(/Vomar\s*Kassabon/.test(q) && /€ 2,89/.test(q) && /kassabon van vandaag/.test(q), 'Vomar met prijs van een kassabon: ' + q.slice(0, 220));
  v.ok(!/0,29/.test(q), 'uitschieter telt niet');

  // zonder eigen server: geen keuze en geen verzoek
  const u = setup({ routes, ls: { introDone: 'true', lists: JSON.stringify(L), listShop: '"Vomar"' }, extra: { Tesseract } });
  await u.wait(50);
  u.mk('rcFile').files = [{ name: 'bon.jpg', type: 'image/jpeg', size: 1000 }];
  u.fire('rcFile', 'change', { target: u.mk('rcFile') }); await u.wait(100);
  u.ok(u.mk('rcShareRow').hidden === true, 'zonder eigen server: geen keuze om te delen');
})().catch((e) => { console.error(e); process.exitCode = 1; });
