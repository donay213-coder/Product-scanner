// Jouw allergenen (Mijn voorkeuren) rood en onderstreept in de ingrediënten van "Wat zit erin?".
const setup = require('./harness');
const T = require('../../public/allergenen.json');
const P = { product_name: 'Chocoladereep', brands: 'Merk', quantity: '100 g', lang: 'nl', allergens_tags: ['en:milk', 'en:soybeans'] };
const D = { ...P, ingredients_text_nl: 'suiker, cacaoboter, volle MELKPOEDER, emulgator (_soja_lecithine), kokosmelk, hazelnoten', nutriments: { sugars_100g: 50 } };
const routes = (calls) => (u, r) => {
  calls.push(u);
  if (/\/api\/v2\/product\/8711111111111\.json\?fields=/.test(u)) return r({ status: 1, product: u.includes('nutriments') ? D : P });
  if (u === 'allergenen.json') return r(T);
  if (u.includes('prices.openfoodfacts')) return r({ items: [] });
  if (u.includes('cdn.jsdelivr.net')) return r([]);
};
const marks = (html) => [...html.matchAll(/<mark class="ah">([\s\S]*?)<\/mark>/g)].map((m) => m[1].replace(/<[^>]+>/g, '')).join('|');
(async () => {
  const c1 = [];
  const t = setup({ ls: { prefs: JSON.stringify({ allergens: ['en:milk', 'en:soybeans'] }) }, routes: routes(c1) });
  await t.scan('8711111111111'); await t.wait(300);
  t.mk('foodBox').open = true; t.fire('foodBox', 'toggle', {}); await t.wait(300);
  const html = t.mk('foodOut').innerHTML, s = t.strip(html);
  const ing = (/<p class="ing">([\s\S]*?)<\/p>/.exec(html) || ['', ''])[1];
  t.ok(marks(ing) === 'MELKPOEDER|soja|lecithine', 'melkpoeder en sojalecithine rood, cacaoboter/kokosmelk/hazelnoten niet: ' + marks(ing));
  t.ok(/<mark class="ah"><b>soja<\/b><\/mark>/.test(html), 'vet blijft vet binnen het rood');
  t.ok(/staat bij jouw allergieën \(melk, soja\)/.test(s), 'uitleg wat rood betekent: ' + s.slice(0, 200));
  t.ok(c1.filter((u) => u === 'allergenen.json').length === 1, 'woordenlijst één keer opgehaald');

  const c2 = [];
  const u = setup({ routes: routes(c2) });
  await u.scan('8711111111111'); await u.wait(300);
  u.mk('foodBox').open = true; u.fire('foodBox', 'toggle', {}); await u.wait(300);
  u.ok(!/<mark/.test(u.mk('foodOut').innerHTML) && !c2.includes('allergenen.json'), 'zonder eigen allergenen: niets rood en niets extra opgehaald');
})().catch((e) => { console.error(e); process.exitCode = 1; });
