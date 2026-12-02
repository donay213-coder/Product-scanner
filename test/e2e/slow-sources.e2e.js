// Een trage of hangende bron (Open Prices, Open Food Facts) mag een scan niet laten hangen.
const setup = require('./harness');
const cjb = [{ n: 'plus', d: [{ n: 'Coca-Cola Original taste', l: 'p1', p: 0.89, s: 'Per 330 ml' }] }];
const fast = (f, ms) => setTimeout(f, ms > 1000 ? ms / 100 : ms); // tijd x100 sneller, zodat de test niet minuten duurt
const run = (hang) => setup({
  extra: { setTimeout: fast },
  routes: (u, r) => {
    if (u.includes('/api/v2/product/5449000000996')) return hang === 'off' ? new Promise(() => {}) : r({ status: 1, product: { product_name: 'Original Taste', brands: 'Coca-Cola', quantity: '33 cl' } });
    if (u.includes('prices.openfoodfacts')) return hang === 'op' ? new Promise(() => {}) : r({ items: [] });
    if (u.includes('cdn.jsdelivr.net')) return r(JSON.parse(JSON.stringify(cjb)));
  },
});
(async () => {
  const a = run('op');
  await a.scan('5449000000996'); await a.wait(400);
  a.ok(/Plus/.test(a.strip(a.mk('prices').innerHTML)) && /€ 0,89/.test(a.strip(a.mk('prices').innerHTML)), 'Open Prices hangt: supermarktprijzen staan er toch');
  a.ok(/Open Prices.*niet bereikbaar|Open Prices.*traag/i.test(a.strip(a.mk('pricesNote').textContent)), 'en de app zegt dat Open Prices niet antwoordde: ' + a.mk('pricesNote').textContent);
  const b = run('off');
  await b.scan('5449000000996'); await b.wait(400);
  b.ok(b.mk('pricesNote').textContent.length > 0, 'Open Food Facts hangt: de scan loopt niet vast: ' + b.mk('pricesNote').textContent);
})();
