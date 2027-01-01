// Overal hetzelfde product: bestellen en verversen gebruiken geen andere grootte of variant.
const setup = require('./harness');
const clock = { t: Date.UTC(2026, 10, 20, 8, 0, 0) }, DAY = 864e5;
const NOW = [
  { n: 'plus', d: [{ n: 'Coca-Cola Original taste', l: 'p1', p: 0.89, s: 'Per 330 ml' }] },
  { n: 'jumbo', d: [{ n: 'Coca-Cola Original Taste 330 ml', l: 'cola-330-1STK', p: 0.95, s: '330 ml' }, { n: 'Coca-Cola Original Taste 6 x 330 ml', l: 'cola-6-2PAK', p: 4.99, s: '6 x 330 ml' }] },
  { n: 'ah', d: [{ n: 'Coca-Cola Original Taste', l: 'wi7/coca-cola', p: 1.1, s: '' }] },
  { n: 'dirk', d: [{ n: 'Coca-Cola Zero', l: 'd1', p: 0.74, s: '330 ml' }] },
];
const mq = { name: 'Original Taste', brand: 'Coca-Cola', qty: '33 cl' };
const mk = (ls = {}) => setup({
  clock, ls,
  routes: (u, r) => {
    if (setup.isKw(u)) return r(setup.kw(NOW, u));
    if (u.includes('/api/v2/product/5449000000996')) return r({ status: 1, product: { product_name: 'Original Taste', brands: 'Coca-Cola', quantity: '33 cl' } });
    if (u.includes('/api/v2/product/5000112000000')) return r({ status: 1, product: { product_name: 'Original Taste', brands: 'Coca-Cola' } });
    if (u.includes('prices.openfoodfacts') && u.includes('5000112000000')) return r({ items: [{ price: 0.85, currency: 'EUR', date: '2026-11-01', location: { osm_name: 'Plus', osm_address_city: 'Utrecht' } }] });
    if (u.includes('prices.openfoodfacts')) return r({ items: [] });
  },
});
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
(async () => {
  // bestellen
  const c = mk({ lists: JSON.stringify({ 'Albert Heijn': [{ id: 'a', ean: '5449000000996', name: 'Coca-Cola Original Taste', qty: 1, done: false, mq }], Jumbo: [{ id: 'j', ean: '5449000000996', name: 'Coca-Cola Original Taste', qty: 1, done: false, mq }] }) });
  c.click('tabList'); c.click('orderBtn'); await c.wait(500);
  const h = c.els.orderOut.innerHTML; console.log('BESTELLEN:', c.strip(h).slice(0, 300));
  ok(!/add-multiple/.test(h), 'AH: product met onbekende grootte gaat niet in het winkelmandje');
  ok(/producten\/coca-cola-original-taste-330-ml-330-ml-\d+STK/.test(h) && !/6-x-330-ml/.test(h), 'Jumbo: het losse blikje, niet de multipack');
  // verversen: item zonder bekende grootte wordt niet "niet meer gevonden"
  const d = mk({ lists: JSON.stringify({ Jumbo: [{ id: 'r', ean: '5000112000000', name: 'Coca-Cola Original Taste', price: 0.95, qty: 1, done: false, pm: { Jumbo: 0.95 }, mq: { name: 'Original Taste', brand: 'Coca-Cola', qty: '' }, upd: clock.t - 2 * DAY }] }), listShop: '"Jumbo"' });
  d.click('tabList'); d.click('refreshBtn', {}); await d.wait(600);
  const it = JSON.parse(d.ls.lists).Jumbo[0];
  ok(it.price === 0.95 && !it.gone, 'verversen zonder grootte: oude prijs blijft, niet als verdwenen gemarkeerd: ' + JSON.stringify({ p: it.price, gone: it.gone }));
})();
