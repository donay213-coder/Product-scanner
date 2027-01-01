// De app vraagt pas prijzen op als je scant of zoekt: openen, de camera en het zoekveld kosten geen internet.
// Het grote prijsbestand dat vroeger op de telefoon stond, ruimt de app zelf op.
const setup = require('./harness');
const SHOPS = [{ n: 'lidl', d: [{ n: 'Calvé pindakaas', l: 'l1', p: 1.99, s: '350 g' }] }];
const routes = (u, r) => { if (setup.isKw(u)) return r(setup.kw(SHOPS, u)); if (u.includes('/api/v2/product/')) return r({ status: 1, product: { product_name: 'Pindakaas', brands: 'Calvé', quantity: '350 g' } }); };
const asked = (t) => t.calls.filter((u) => setup.isKw(u)).length;
(async () => {
  const box = { '/cjb-data': 1, '/kw-data': { json: async () => ({ q: {}, p: {} }) } };
  const caches = { open: async () => ({ match: async (k) => (box[k] && box[k].json ? box[k] : undefined), put: async (k, r) => { box[k] = r; }, delete: async (k) => delete box[k] }) };
  const ls = { hist: JSON.stringify([{ code: '1', name: 'Oud' }]), cjbTs: '123', cjbStat: '{"b":1}', shopDates: '{"d":{}}' };
  const t = setup({ routes, ls, extra: { caches } }); await t.wait(100);
  t.click('startBtn'); await t.wait(30);
  t.mk('eanInput').focus(); await t.wait(30);
  t.click('zoekMore'); await t.wait(30);
  t.ok(asked(t) === 0, 'openen, camera, zoekveld en tabblad Zoeken: er wordt niets opgevraagd');
  await t.wait(1700);
  t.ok(!box['/cjb-data'] && !('cjbTs' in ls) && !('cjbStat' in ls) && !('shopDates' in ls), 'het oude prijsbestand en de datums ervan zijn opgeruimd');
  t.ok(!!box['/kw-data'] && ls.hist.includes('Oud'), 'de rest blijft staan');
  await t.scan('8711200428953'); await t.wait(300);
  t.ok(asked(t) > 0 && /1,99/.test(t.els.best.innerHTML), 'na een scan vraagt de app de prijzen op');
})().catch((e) => { console.error(e); process.exitCode = 1; });
