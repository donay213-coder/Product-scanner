// Kassabonprijzen delen zonder account (via de eigen server): bij opslaan gaan alleen producten mee die zeker op je lijstje staan, met
// winkel, naam, barcode, prijs per stuk en de dag van de bon (geen foto, geen naam). Kent de app die prijs al, dan valt er niets te melden.
// Wie daarna een product bekijkt, ziet die prijs bij een winkel zonder andere prijs. Uitschieters tellen niet. Zonder eigen server: niets.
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
  const shared = { fix: [], items: [
    { s: 'Vomar', n: 'Calvé Pindakaas 650 g', e: '8712100000000', p: 2.89, c: 3, t: 3, ok: 1, d: today },
    { s: 'Dirk', n: 'Calvé Pindakaas 650 g', p: 0.29, c: 1, t: 1, d: today }, // uitschieter: telt niet
  ] };
  const routes = (u, r, o = {}) => {
    if (u === BOL + 'status') return r({ ok: false, lists: true, prices: true });
    if (u === BOL + 'prijzen' && o.method === 'POST') { posted.push(JSON.parse(o.body)); return r({ ok: true, n: 1 }); }
    if (u === BOL + 'prijzen') return r(JSON.parse(JSON.stringify(shared)));
    if (u.includes('world.openfoodfacts')) return r({ status: 1, product: { product_name: 'Pindakaas', brands: 'Calvé', quantity: '650 g' } });
    if (u.includes('prices.openfoodfacts')) return r({ items: [] });
    if (setup.isKw(u)) return r(setup.kw(cjb, u));
  };
  const ls = { introDone: 'true', lists: JSON.stringify(L), listShop: '"Vomar"' };
  const t = setup({ routes, ls, extra: { BOL_BASE: BOL, Tesseract, crypto: globalThis.crypto, TextEncoder, AbortSignal: { timeout: () => undefined } } });
  const { mk, ok, strip, click, fire, wait, scan } = t;
  await wait(60);
  // bon opslaan → delen
  mk('rcFile').files = [{ name: 'bon.jpg', type: 'image/jpeg', size: 1000 }];
  fire('rcFile', 'change', { target: mk('rcFile') }); await wait(100);
  ok(mk('rcShareRow').hidden === false && mk('rcShare').checked === true, 'keuze "prijzen delen" staat aan (eigen server kan het)');
  click('rcSave'); await wait(120);
  ok(posted.length === 1, 'één keer ingestuurd');
  const b = (posted[0] || { items: [] }).items, x = b[0] || {};
  ok(b.length === 1 && x.s === 'Vomar' && x.d === today && x.e === '8712100000000' && x.p === 2.89 && /Calvé Pindakaas 650 g/.test(x.n), 'alleen wat zeker op het lijstje staat, met winkel en dag van de bon: ' + JSON.stringify(b));
  ok(Object.keys(posted[0]).join() === 'items' && Object.keys(x).sort().join() === 'd,e,n,p,s,v' && /^[0-9a-f]{16}$/.test(x.v), 'verder niets (geen foto, geen naam), alleen een code');
  // delen uit: niets insturen
  mk('rcFile').files = [{ name: 'bon.jpg', type: 'image/jpeg', size: 1000 }];
  fire('rcFile', 'change', { target: mk('rcFile') }); await wait(100);
  mk('rcShare').checked = false; fire('rcShare', 'change', { target: mk('rcShare') });
  click('rcSave'); await wait(120);
  ok(posted.length === 1 && ls.rcShare === 'false', 'delen uit: niets ingestuurd, keuze onthouden');
  // product bekijken: Vomar-prijs van een kassabon erbij; uitschieter (Dirk € 0,29) niet
  await scan('8712100000000'); await wait(300);
  const p = strip(mk('prices').innerHTML);
  ok((p.match(/Vomar/g) || []).length === 1 && /Vomar\s*Jij/.test(p), 'je eigen bonprijs gaat voor: Vomar maar één keer');
  // iemand anders bekijkt het product: Vomar-prijs van een kassabon erbij; uitschieter (Dirk € 0,29) niet
  const v = setup({ routes, ls: { introDone: 'true', liveSrv: JSON.stringify({ ok: true, prices: true, at: Date.now() }) }, extra: { BOL_BASE: BOL, AbortSignal: { timeout: () => undefined } } });
  await v.wait(50); await v.scan('8712100000000'); await v.wait(300);
  const q = v.strip(v.mk('prices').innerHTML);
  v.ok(/Vomar\s*gebruikersprijs/.test(q) && /€ 2,89/.test(q) && /gezien door 3 mensen/.test(q), 'Vomar met de prijs van anderen: ' + q.slice(0, 220));
  v.ok(!/0,29/.test(q), 'uitschieter telt niet');

  // een bon van een winkel waar de app wel een prijs heeft: alleen een andere prijs telt, bij het artikel van die winkel
  for (const [betaald, dagen, hoe] of [['2,79', 0, 'melden'], ['2,99', 0, 'klopt al'], ['2,79', 9, 'bon te oud'], ['0,99', 0, 'veel te laag: vast iets anders']]) {
    const d = new Date(Date.now() - dagen * 864e5).toLocaleDateString('nl-NL', { day: '2-digit', month: '2-digit', year: 'numeric' }).replace(/\//g, '-'), txt = `JUMBO\nCALVE PINDAKAAS        ${betaald}\nTOTAAL                 ${betaald}\n${d}`, in1 = [];
    const T2 = { createWorker: async () => ({ recognize: async () => ({ data: { text: txt } }), terminate: async () => {} }) };
    const r2 = (u, r, o = {}) => (u === BOL + 'prijzen' && o.method === 'POST' ? (in1.push(...JSON.parse(o.body).items), r({ ok: true, n: 1 })) : setup.isKw(u) ? r(setup.kw([{ n: 'jumbo', d: [{ n: 'Calvé Pindakaas', p: 2.99, s: '650 g', l: 'x' }] }], u)) : routes(u, r, o));
    const g = setup({ routes: r2, ls: { introDone: 'true', lists: JSON.stringify({ Jumbo: [{ id: 'p', ean: '', q: 'Calvé Pindakaas 650 g', name: 'Calvé Pindakaas 650 g', price: null, qty: 1, done: false }] }), listShop: '"Jumbo"', liveSrv: JSON.stringify({ ok: true, prices: true, at: Date.now() }) }, extra: { BOL_BASE: BOL, Tesseract: T2, crypto: globalThis.crypto, TextEncoder, AbortSignal: { timeout: () => undefined } } });
    await g.wait(50); g.mk('nameInput').value = 'Calvé Pindakaas 650 g'; g.submit('nameForm'); await g.wait(700);
    g.mk('rcFile').files = [{ name: 'bon.jpg', type: 'image/jpeg', size: 1000 }]; g.fire('rcFile', 'change', { target: g.mk('rcFile') }); await g.wait(100); g.click('rcSave'); await g.wait(120);
    g.ok(hoe === 'melden' ? in1.length === 1 && /^jumbo\|/.test(in1[0].a) && in1[0].w === 2.99 && in1[0].p === 2.79 : in1.length === 0, `bon met € ${betaald}: ${hoe}: ` + JSON.stringify(in1));
  }

  // zonder eigen server: geen keuze en geen verzoek
  const u = setup({ routes, ls: { introDone: 'true', lists: JSON.stringify(L), listShop: '"Vomar"' }, extra: { Tesseract } });
  await u.wait(50);
  u.mk('rcFile').files = [{ name: 'bon.jpg', type: 'image/jpeg', size: 1000 }];
  u.fire('rcFile', 'change', { target: u.mk('rcFile') }); await u.wait(100);
  u.ok(u.mk('rcShareRow').hidden === true, 'zonder eigen server: geen keuze om te delen');
})().catch((e) => { console.error(e); process.exitCode = 1; });
