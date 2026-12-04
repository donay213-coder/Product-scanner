// Sneller de eerste keer: de supermarktprijzen worden al opgehaald zodra je de camera opent of in het zoekveld tikt,
// niet pas als de barcode gelezen is. Zonder die stap: geen download (scheelt data als je de app alleen opent).
const setup = require('./harness');
const cjb = [{ n: 'lidl', d: [{ n: 'Calvé pindakaas', l: 'l1', p: 1.99, s: '350 g' }] }];
const routes = (u, r) => { if (u.includes('cdn.jsdelivr.net/gh/supermarkt')) return r(JSON.parse(JSON.stringify(cjb))); };
const asked = (t) => t.calls.filter((u) => u.includes('cdn.jsdelivr.net/gh/supermarkt')).length;
(async () => {
  const OLD = { hist: JSON.stringify([{ code: '1', name: 'Oud' }]) };
  {
    const t = setup({ routes, ls: { ...OLD } }); await t.wait(100);
    t.ok(asked(t) === 0, 'alleen de app openen: nog geen download');
    t.click('startBtn'); await t.wait(50);
    t.ok(asked(t) === 1, 'camera openen: supermarktprijzen worden al opgehaald');
    t.click('startBtn'); await t.wait(50);
    t.ok(asked(t) === 1, 'niet dubbel');
  }
  {
    const t = setup({ routes, ls: { ...OLD } }); await t.wait(100);
    t.fire('eanInput', 'focus'); await t.wait(50);
    t.ok(asked(t) === 1, 'in het zoekveld tikken: ook al ophalen');
  }
  {
    const t = setup({ routes, ls: { ...OLD } }); await t.wait(100);
    t.click('tabZoek'); await t.wait(50);
    t.ok(asked(t) === 1, 'tabblad Zoeken: ook al ophalen');
  }
})().catch((e) => { console.error(e); process.exitCode = 1; });
