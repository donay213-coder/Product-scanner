// De rustige app: drie knoppen onderin, en elke regel opent een eigen scherm met een pijl terug. Alles wat er eerst los stond, zit er nog in.
const setup = require('./harness');
const fs = require('fs'), path = require('path');
const html = fs.readFileSync(process.env.HTML || path.join(__dirname, '../../dist/index.html'), 'utf8');
const cjb = JSON.parse(fs.readFileSync(path.join(__dirname, '../fixtures/fake.json'), 'utf8'));
const CODE = '8712100000000';
const routes = (u, r) => {
  if (u.includes(`/api/v2/product/${CODE}`)) return r({ status: 1, product: { product_name: 'Pindakaas', brands: 'Calvé', quantity: '650 g' } });
  if (setup.isKw(u)) return r(setup.kw(cjb, u));
  return null;
};
const M = (id, name, pm, shop) => ({ id, ean: '', name, q: name, price: pm[shop] ?? null, qty: 1, done: false, upd: Date.now(), pm });
const LS = () => ({ introDone: 'true', newsSeen: '"2099-01-01"', listShop: '"Dirk"', lists: JSON.stringify({ Dirk: [M('a', 'Melk', { Dirk: 1.15, Jumbo: 1.25 }, 'Dirk'), M('b', 'Brood', { Dirk: 2.19, Jumbo: 2.29 }, 'Dirk')] }) });
// Tik op een regel met data-pg of een pijl met data-up, zoals in de echte app (één luisteraar voor de hele pagina).
const tik = (t, d, box) => t.fire('_document', 'click', { target: { closest: () => ({ dataset: d, closest: () => (box ? { id: box } : null) }) } });
(async () => {
  const t = setup({ routes, ls: LS() }), { mk, ok, click, strip, wait, ls } = t, all = () => Object.values(JSON.parse(ls.lists)).flat();
  await wait(50);

  // 1. Onderin precies drie knoppen
  const nav = (html.match(/<nav[\s\S]*?<\/nav>/) || [''])[0];
  ok(JSON.stringify([...nav.matchAll(/<button[^>]*id="(\w+)"/g)].map((m) => m[1])) === '["tabScan","tabList","tabMore"]' && strip(nav).replace(/[^A-Za-z ]/g, '').replace(/\s+/g, ' ').trim() === 'Zoeken Lijstje Meer', 'onderin drie knoppen: ' + strip(nav));

  // 2. Elk scherm heeft een regel die het opent, een titel en een pijl terug
  const pages = [...html.matchAll(/data-pg="(pg\w+)"/g)].map((m) => m[1]), uniek = [...new Set(pages)];
  ok(uniek.length === 13, 'dertien eigen schermen: ' + uniek.join(', '));
  ok(uniek.every((id) => new RegExp(`id="${id}"[^>]*>\\s*<div class="bb"><button[^>]*data-up="1" aria-label="Terug">[\\s\\S]*?</button><h2`).test(html) || (console.log(id), false)), 'allemaal met pijl terug en titel');
  const home = { pgDeals: 'scanView', pgHist: 'scanView', pgFavs: 'scanView', pgShops: 'result', pgAbout: 'result', pgCards: 'moreView', pgMine: 'moreView', pgPrefs: 'moreView', pgBuy: 'moreView', pgBig: 'moreView', pgLand: 'moreView', pgHelp: 'moreView', pgData: 'moreView' };
  ok(uniek.every((id) => { tik(t, { pg: id }); const open = mk(home[id]).dataset.page === id && mk(id).hidden === false; tik(t, { up: '1' }, id); return open && mk(home[id]).dataset.page === '' && mk(id).hidden === true; }), 'open en weer dicht');

  // 3. Wat eerst los op het scherm stond, bestaat nog
  const weg = ['nameForm', 'addForm', 'wrongBtn', 'chips', 'webshops', 'promos', 'others', 'foodBox', 'scopePick', 'pricesNote', 'refreshBtn', 'rcBtn', 'recBtn', 'orderBtn', 'listShare', 'listClearDone', 'listClearAll', 'listGroupBtn', 'liScan', 'shopAdd', 'listShop', 'meldBtn', 'meldTest', 'budgetBox', 'spendBox', 'favAutoBox', 'autoRefresh', 'scanSound', 'introAgain', 'diagCard', 'backupCard', 'aboutBox', 'prefsBox', 'zoekForm', 'zmRec', 'batchBtn', 'photo'].filter((id) => !html.includes(`id="${id}"`));
  ok(!weg.length, 'alle functies zitten er nog in' + (weg.length ? ', mist: ' + weg : ''));

  // 4. Een product: één prijs, één gele knop; andere winkels en de rest achter een regel
  await t.scan(CODE); await wait(300);
  ok(/^€ 3,09 Jumbo is waarschijnlijk het goedkoopst/.test(strip(mk('best').innerHTML)) && (mk('best').innerHTML.match(/<button/g) || []).length === 1, 'grote prijs, winkel en één knop: ' + strip(mk('best').innerHTML).slice(0, 80));
  ok(mk('pgShops').hidden === true && mk('pgAbout').hidden === true && /^vanaf € 3,19$/.test(strip(mk('rowShopsV').textContent)), 'andere winkels: ' + mk('rowShopsV').textContent);
  tik(t, { pg: 'pgShops' });
  const venster = strip(t.row(t.addIdx('Albert Heijn')));
  ok(/^Albert Heijn € 3,19 Zet op mijn lijstje/.test(venster) && /Prijs klopt niet\?/.test(venster) && mk('sSheet').hidden === false, 'tik op een winkel: ' + venster);
  click('sSheet', { s: 'rwrong' });
  ok(mk('sSheet').hidden === true && mk('wrongForm').hidden === false, 'Prijs klopt niet: het invulblok staat open');
  t.row(t.addIdx('Jumbo'), 'radd'); await wait(30);
  ok(all().length === 3 && /data-on/.test(mk('best').innerHTML) && /Staat op je lijstje/.test(strip(mk('best').innerHTML)), 'erop gezet: de knop zegt dat het erop staat');
  ok(mk('toastBtn').hidden === false && mk('toastBtn').textContent === 'Bekijk', 'melding met Bekijk'); click('toastBtn'); ok(mk('listView').hidden === false, 'Bekijk opent het lijstje');
  t.row(t.addIdx('Jumbo'), 'radd'); click('tabList'); ok(mk('toastBox').hidden === true, 'zelf naar het lijstje: het balkje gaat weg'); click('listItems', { act: 'dec', id: all().find((x) => /Pindakaas/.test(x.name)).id });

  // 5. Weggehaald? Met één tik terug, op dezelfde plek
  const voor = JSON.stringify(JSON.parse(ls.lists));
  click('listItems', { act: 'rm', id: 'a' }); await wait(20);
  ok(!all().some((x) => x.id === 'a') && mk('toast').textContent === 'Weggehaald' && mk('toastBtn').textContent === 'Terugzetten', 'weggehaald, met Terugzetten');
  click('toastBtn'); await wait(20); ok(JSON.stringify(JSON.parse(ls.lists)) === voor, 'alles staat weer precies zoals het stond');
  click('listClearAll'); click('listClearAll'); await wait(20); ok(!all().length && mk('listShare').hidden === true, 'leeggemaakt');
  click('toastBtn'); await wait(20); ok(JSON.stringify(JSON.parse(ls.lists)) === voor, 'ook dat is terug te zetten');

  // 6. Naar de winkel en terug
  click('listDone'); await wait(10);
  ok(mk('listAdd').hidden === true && mk('listPickHead').hidden === true && mk('listDoneWrap').hidden === true && mk('listModeBar').hidden === false, 'in de winkel: alleen het lijstje');
  click('listItems', { act: 'done', id: 'a' }); await wait(10); ok(all().find((x) => x.id === 'a').done === true, 'afvinken');
  click('listEdit'); await wait(10); ok(mk('listAdd').hidden === false && mk('listModeBar').hidden === true, 'Lijstje aanpassen: weer gewoon');

  // 7. Een aanbieding die meer kost dan wat je al betaalt staat niet op het lijstje
  const B = 'https://bol.test/', PP = (p) => [{ r: 'aldi', n: 'Halfvolle melk', b: 'Milsani', q: '1 l', p, d: [], t: 'limited', f: '2020-01-01', u: '2099-01-03', url: 'https://www.aldi.nl/x' }];
  await Promise.all([[0.99, true], [1.49, false]].map(async ([p, zien]) => {
    const u = setup({ extra: { BOL_BASE: B }, routes: (x, r) => (x.startsWith(B + 'acties') ? r({ items: /melk/i.test(decodeURIComponent(x)) ? PP(p) : [], source: 'PrijsProfeet' }) : routes(x, r)), ls: LS() });
    await u.wait(2600); u.click('tabList'); await u.wait(50);
    const d = u.strip(u.mk('deals').innerHTML), l = u.strip(u.mk('listItems').innerHTML);
    u.ok(/Aldi/.test(d) && /Aanbieding bij Aldi/.test(l) === zien, `aanbieding € ${p} bij een prijs van € 1,15: ${zien ? 'staat erbij' : 'alleen bij Aanbiedingen'}: ` + l.slice(0, 90));
  }));
})().catch((e) => { console.error(e); process.exitCode = 1; });
