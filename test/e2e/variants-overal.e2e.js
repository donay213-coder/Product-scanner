// Overal hetzelfde product: bestellen, prijzen van een maand geleden en verversen gebruiken geen andere grootte of variant.
const setup = require('./harness');
const clock = { t: Date.UTC(2026, 10, 20, 8, 0, 0) }, DAY = 864e5;
const NOW = [
  { n: 'plus', d: [{ n: 'Coca-Cola Original taste', l: 'p1', p: 0.89, s: 'Per 330 ml' }] },
  { n: 'jumbo', d: [{ n: 'Coca-Cola Original Taste 330 ml', l: 'cola-330-1STK', p: 0.95, s: '330 ml' }, { n: 'Coca-Cola Original Taste 6 x 330 ml', l: 'cola-6-2PAK', p: 4.99, s: '6 x 330 ml' }] },
  { n: 'ah', d: [{ n: 'Coca-Cola Original Taste', l: 'wi7/coca-cola', p: 1.1, s: '' }] },
  { n: 'dirk', d: [{ n: 'Coca-Cola Zero', l: 'd1', p: 0.74, s: '330 ml' }] },
];
const OLD = [
  { n: 'plus', d: [{ n: 'Coca-Cola Original taste', l: 'p1', p: 0.85, s: 'Per 330 ml' }] },
  { n: 'jumbo', d: [{ n: 'Coca-Cola Original Taste', l: 'j-los', p: 0.8, s: '' }, { n: 'Coca-Cola Original Taste 6 x 330 ml', l: 'cola-6-2PAK', p: 4.79, s: '6 x 330 ml' }] },
  { n: 'ah', d: [{ n: 'Coca-Cola Original Taste', l: 'wi7/coca-cola', p: 1.05, s: '' }] },
];
const mq = { name: 'Original Taste', brand: 'Coca-Cola', qty: '33 cl' };
const mk = (ls = {}) => setup({
  clock, ls,
  routes: (u, r) => {
    if (u.startsWith('https://api.github.com/repos/supermarkt/checkjebon/commits')) return r([{ sha: 'deadbeef', commit: { committer: { date: '2026-10-21T05:00:00Z' } } }]);
    if (u.includes('checkjebon@deadbeef') || u.includes('checkjebon/deadbeef')) return r(JSON.parse(JSON.stringify(OLD)));
    if (u.includes('cdn.jsdelivr.net') || u.includes('raw.githubusercontent')) return r(JSON.parse(JSON.stringify(NOW)));
    if (u.includes('/api/v2/product/5449000000996')) return r({ status: 1, product: { product_name: 'Original Taste', brands: 'Coca-Cola', quantity: '33 cl' } });
    if (u.includes('/api/v2/product/5000112000000')) return r({ status: 1, product: { product_name: 'Original Taste', brands: 'Coca-Cola' } });
    if (u.includes('prices.openfoodfacts') && u.includes('5000112000000')) return r({ items: [{ price: 0.85, currency: 'EUR', date: '2026-11-01', location: { osm_name: 'Plus', osm_address_city: 'Utrecht' } }] });
    if (u.includes('prices.openfoodfacts')) return r({ items: [] });
  },
});
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
(async () => {
  // productpagina: prijzen van een maand geleden
  const a = mk();
  await a.scan('5449000000996'); a.click('oldBtn'); await a.wait(600);
  const o = a.strip(a.els.oldOut.innerHTML); console.log('OUD:', o);
  ok(/Plus .*€ 0,85 → nu € 0,89/.test(o), 'Plus toen en nu (zelfde blikje)');
  ok(!/€ 0,80|€ 4,79|€ 1,05|€ 1,10/.test(o), 'geen los product zonder grootte, multipack of andere grootte als "toen"');
  // lijstje: prijs van een maand geleden
  const b = mk({ lists: JSON.stringify({ Jumbo: [{ id: 'x', ean: '5449000000996', name: 'Coca-Cola Original Taste', price: 0.95, qty: 1, done: false, pm: { Jumbo: 0.95 }, mq, upd: clock.t }] }), listShop: '"Jumbo"' });
  b.click('tabList'); b.click('listItems', { act: 'hist', id: 'x' }); b.click('listItems', { act: 'old', id: 'x' }); await b.wait(600);
  const l = b.strip(b.els.listItems.innerHTML); console.log('LIJST:', l.slice(0, 300));
  ok(!/€ 0,80/.test(l) && /Niet gevonden bij Jumbo/.test(l), 'lijstje: geen prijs van een ander product als prijs van vorige maand');
  // bestellen
  const c = mk({ lists: JSON.stringify({ 'Albert Heijn': [{ id: 'a', ean: '5449000000996', name: 'Coca-Cola Original Taste', qty: 1, done: false, mq }], Jumbo: [{ id: 'j', ean: '5449000000996', name: 'Coca-Cola Original Taste', qty: 1, done: false, mq }] }) });
  c.click('tabList'); c.click('orderBtn'); await c.wait(500);
  const h = c.els.orderOut.innerHTML; console.log('BESTELLEN:', c.strip(h).slice(0, 300));
  ok(!/add-multiple/.test(h), 'AH: product met onbekende grootte gaat niet in het winkelmandje');
  ok(/producten\/cola-330-1STK/.test(h) && !/cola-6-2PAK/.test(h), 'Jumbo: het losse blikje, niet de multipack');
  // verversen: item zonder bekende grootte wordt niet "niet meer gevonden"
  const d = mk({ lists: JSON.stringify({ Jumbo: [{ id: 'r', ean: '5000112000000', name: 'Coca-Cola Original Taste', price: 0.95, qty: 1, done: false, pm: { Jumbo: 0.95 }, mq: { name: 'Original Taste', brand: 'Coca-Cola', qty: '' }, upd: clock.t - 2 * DAY }] }), listShop: '"Jumbo"' });
  d.click('tabList'); d.click('refreshBtn', {}); await d.wait(600);
  const it = JSON.parse(d.ls.lists).Jumbo[0];
  ok(it.price === 0.95 && !it.gone, 'verversen zonder grootte: oude prijs blijft, niet als verdwenen gemarkeerd: ' + JSON.stringify({ p: it.price, gone: it.gone }));
})();
