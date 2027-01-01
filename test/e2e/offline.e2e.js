// Werkt zonder bereik: eerder gescande producten en de laatst bewaarde supermarktprijzen blijven bruikbaar, met melding.
const setup = require('./harness');
const CODE = '8711200428953';
const CJB = [{ n: 'ah', d: [{ n: 'Calvé Pindakaas', l: 'a', p: 3.49, s: '350 g' }] }, { n: 'lidl', d: [{ n: 'Calvé pindakaas', l: 'l', p: 2.49, s: '350 g' }] }];
const P = { product_name: 'Pindakaas', brands: 'Calvé', quantity: '350 g', lang: 'nl' };
// Cache Storage van de browser, nagebootst
const mkCaches = (box) => ({ open: async (n) => ({
  match: async (k) => box[n + k] || undefined,
  put: async (k, r) => { const body = await r.json(); box[n + k] = { json: async () => JSON.parse(JSON.stringify(body)), clone() { return this; } }; },
}) });
(async () => {
  const box = {}, ls = { hist: JSON.stringify([{ code: '1', name: 'Oud' }]) };
  const clock = { t: Date.now() };
  let online = true;
  const routes = (u, r) => {
    if (!online) throw new Error('Failed to fetch');
    if (u.includes(`/api/v2/product/${CODE}.json`)) return r({ status: 1, product: P });
    if (setup.isKw(u)) return r(setup.kw(CJB, u, clock.t));
  };
  const a = setup({ routes, ls, clock, extra: { Response, caches: mkCaches(box) } });
  await a.scan(CODE); await a.wait(400);
  a.ok(/Lidl/.test(a.strip(a.mk('best').innerHTML)), 'online: prijzen gevonden');
  a.ok(JSON.parse(ls.seen || '[]').some(([c, p]) => c === CODE && p.name === 'Pindakaas'), 'product bewaard voor later zonder internet');
  await a.wait(1300); // bewaren gebeurt even later, in één keer
  a.ok(box['cjb/kw-data'], 'supermarktprijzen bewaard op het apparaat');

  // Later, 13 uur oud en zonder internet
  online = false;
  clock.t += 13 * 3600e3;
  const b = setup({ routes, ls, clock, extra: { Response, caches: mkCaches(box) }, navigator: { onLine: false } });
  await b.wait(50);
  b.ok(b.mk('offBanner').hidden === false, 'melding: geen internet');
  await b.scan(CODE); await b.wait(400);
  b.ok(/Pindakaas/.test(b.strip(b.mk('prod').innerHTML)), 'eerder gescand product: naam bekend zonder internet');
  b.ok(/Lidl/.test(b.strip(b.mk('best').innerHTML)) && /2,49/.test(b.mk('best').innerHTML), 'bewaarde prijzen (13 uur oud) gebruikt in plaats van niets');
  b.ok(/Eerder gescande producten en bewaarde prijzen werken wel/.test(b.strip(b.mk('offBanner').innerHTML)), 'melding zegt wat nog werkt: ' + b.strip(b.mk('offBanner').innerHTML));
  await b.scan('8710000000123'); await b.wait(400);
  b.ok(/zonder internet/.test(b.strip(b.mk('prod').innerHTML + b.mk('err').textContent + b.mk('pricesNote').textContent)), 'nieuw product zonder internet: uitleg om de naam te typen');
})().catch((e) => { console.error(e); process.exitCode = 1; });
