// Back-up maken (download of deelmenu) en terugzetten met bevestiging.
const setup = require('./harness');
const { resolveObjectURL } = require('buffer');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const S = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, JSON.stringify(v)]));
const lists = { Jumbo: [{ id: 'a', ean: '', name: 'Melk', qty: 1, price: 1.05, done: false }], 'Buurtsuper Jansen': [{ id: 'b', ean: '', name: 'Brood', qty: 2, price: 2.2, done: false }] };
const mine = [{ id: 'm', shop: 'Shell', price: 1.89, date: '2026-11-19' }];
(async () => {
  // A. downloaden (geen deelmenu)
  const a = setup({ ls: { ...S({ lists, customShops: ['Buurtsuper Jansen'], prefs: { vegan: true, vegetarian: false, allergens: ['en:milk'] }, 'mine:8712': mine }), cjbTs: '123' }, extra: { File } });
  ok(a.els.bkConfirm.hidden === true, 'bevestiging verborgen bij start');
  a.click('bkExport'); await a.wait(100);
  const dl = a.state.downloads.find((d) => d.download);
  ok(dl && /^prijsscanner-backup-\d{4}-\d\d-\d\d\.json$/.test(dl.download) && dl.clicked === 1, 'back-up wordt gedownload als ' + (dl && dl.download));
  const blob = dl && resolveObjectURL(dl.href);
  const j = blob ? JSON.parse(await blob.text()) : {};
  ok(j.app === 'prijsscanner' && j.data && j.data.lists && j.data['mine:8712'] && j.data.prefs && j.data.customShops, 'bestand bevat lijstjes, eigen prijzen, voorkeuren en winkels');
  ok(!('cjbTs' in (j.data || {})), 'geen cache in de back-up');
  ok(/Back-up gemaakt/.test(a.els.toast.textContent), 'melding: ' + a.els.toast.textContent);
  // B. deelmenu (iPhone)
  const b = setup({ ls: S({ lists }), extra: { File }, navigator: { canShare: (d) => !!(d && d.files), share: async (d) => { b.state.shared = d; } } });
  b.click('bkExport'); await b.wait(100);
  const f = b.state.shared && b.state.shared.files && b.state.shared.files[0];
  ok(f && /^prijsscanner-backup-.*\.json$/.test(f.name) && JSON.parse(await f.text()).data.lists.Jumbo.length === 1, 'op de iPhone via het deelmenu (opslaan in Bestanden, mail)');
  ok(!b.state.downloads.some((d) => d.download), 'geen extra download als delen lukt');
  // C. terugzetten
  const c = setup({ ls: { ...S({ lists: { Oud: [{ id: 'o', name: 'Oud', qty: 1 }] }, customShops: ['Oude winkel'], 'mine:old': mine }), cjbTs: '9' }, extra: { File } });
  const pick = async (text) => { c.fire('bkFile', 'change', { target: { files: [new File([text], 'backup.json')], value: 'x' } }); await c.wait(100); };
  await pick('dit is geen back-up');
  ok(/geen geldige back-up/.test(c.els.bkMsg.textContent) && c.els.bkConfirm.hidden === true, 'ongeldig bestand: foutmelding, niets veranderd');
  await pick(JSON.stringify(j));
  const sum = c.strip(c.els.bkSum.textContent);
  ok(c.els.bkConfirm.hidden === false && /2 lijstjes/.test(sum) && /2 lijstjes met 2 producten/.test(sum) && /1 eigen prijs/.test(sum) && /voorkeuren/.test(sum) && /vervangt/.test(sum), 'samenvatting en waarschuwing vóór terugzetten: ' + sum);
  c.click('bkNo');
  ok(c.els.bkConfirm.hidden === true && JSON.parse(c.ls.lists).Oud, 'annuleren: niets veranderd');
  await pick(JSON.stringify(j)); c.click('bkYes');
  ok(JSON.parse(c.ls.lists).Jumbo && !JSON.parse(c.ls.lists).Oud, 'lijstjes vervangen');
  ok(JSON.parse(c.ls.customShops)[0] === 'Buurtsuper Jansen' && c.ls['mine:old'] === undefined && c.ls['mine:8712'], 'eigen winkels en prijzen vervangen');
  ok(c.ls.cjbTs === '9', 'cache onaangeroerd');
  ok(c.state.reloaded === 1, 'app herstart met de teruggezette gegevens');
})();
