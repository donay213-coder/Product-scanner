const test = require('node:test');
const assert = require('node:assert');
const { lookup } = require('../server');

// Nagemaakt antwoord van KoopWizer; Open Food Facts en Open Prices geven niets.
const shop = (retailer, price, name, size, brand) => ({ id: retailer + name + size, name, brand, offers: [{ retailer, priceCents: Math.round(price * 100), url: `https://www.${retailer}.nl/p/${size}`, observedAt: new Date().toISOString() }] });
const fake = (data) => { const asked = []; global.fetch = async (u) => { u = String(u); asked.push(u); const kw = u.includes('koopwizer.com/api'); if (kw && !data) throw new Error('weg'); return { ok: true, status: 200, json: async () => (kw ? { data, meta: {} } : { items: [] }) }; }; return asked; };
const real = global.fetch;
test.after(() => { global.fetch = real; });

test('server: alleen hetzelfde product bij de prijzen, andere groottes en smaken apart', async () => {
  const asked = fake([shop('vomar', 0.89, 'Original taste', '330-ml', 'Coca-Cola'), shop('jumbo', 4.99, 'Original Taste', '6-x-330-ml', 'Coca-Cola'), shop('dirk', 0.74, 'Zero', '330-ml', 'Coca-Cola')]);
  const r = await lookup('', 'coca cola original taste 330 ml');
  assert.deepStrictEqual(r.prices.map((p) => [p.source, p.shop, p.price]), [['Supermarkt', 'Vomar', 0.89]]);
  assert.ok(r.prices[0].at > 0, 'met de datum van de prijs');
  assert.deepStrictEqual(r.sources.supermarkten, { status: 'ok', gevonden: 1 });
  assert.deepStrictEqual(r.others.size.map((g) => g.label), ['6 × 33 cl']);
  assert.deepStrictEqual(r.others.variant.map((g) => g.label), ['Zero · 33 cl']);
  assert.strictEqual(r.qa.q, 'coca cola original taste 330 ml');
  assert.ok(asked.some((u) => u.endsWith('q=coca%20cola%20original%20taste')), 'vraag zonder inhoud');
});

test('server: KoopWizer niet bereikbaar: dat staat in het antwoord, en er wordt niets onthouden', async () => {
  fake(null);
  const r = await lookup('', 'hagelslag puur 400 g');
  assert.deepStrictEqual([r.prices.length, r.sources.supermarkten.status], [0, 'niet bereikbaar']);
  fake([shop('dirk', 1.99, 'Hagelslag puur', '400-g', 'Merkloos')]);
  assert.strictEqual((await lookup('', 'hagelslag puur 400 g')).prices.length, 1);
});
