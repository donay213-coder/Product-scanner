// eBay op de eigen server: zoeken op eBay Nederland, Duitsland en België (Browse API), alleen prijzen in euro.
const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const { pathToFileURL } = require('url');

const APP = 'https://donay213-coder.github.io';
const KEYS = { EBAY_CLIENT_ID: 'eb-id', EBAY_CLIENT_SECRET: 'eb-geheim' };
let n = 0;
async function setup({ env = KEYS, ebay } = {}) {
  const w = (await import(pathToFileURL(path.join(__dirname, '../worker/bol-worker.mjs')).href + '?e=' + ++n)).default;
  const calls = [], stored = new Map();
  globalThis.caches = { default: {
    match: async (k) => { const r = stored.get(k.url || String(k)); return r ? r.clone() : undefined; },
    put: async (k, r) => { stored.set(k.url || String(k), r.clone()); },
  } };
  globalThis.fetch = async (url, init = {}) => { calls.push({ url: String(url), init }); return ebay(new URL(String(url)), init); };
  const pending = [];
  const call = async (p) => {
    const res = await w.fetch(new Request('https://x.workers.dev' + p, { headers: { Origin: APP } }), env, { waitUntil: (x) => pending.push(x) });
    await Promise.all(pending.splice(0));
    const text = await res.text();
    return { status: res.status, json: text ? JSON.parse(text) : null };
  };
  return { call, calls };
}
const J = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json' } });
const H = (init, name) => { const h = init.headers || {}; const k = Object.keys(h).find((x) => x.toLowerCase() === name.toLowerCase()); return k ? h[k] : undefined; };
const ITEM = (o) => ({ itemId: 'v1|' + o.id, title: o.title || 'Philips Airfryer XL HD9270', price: { value: String(o.price), currency: o.cur || 'EUR' }, conditionId: String(o.cond || 1000),
  image: { imageUrl: 'https://i.ebayimg.com/' + o.id + '.jpg' }, itemWebUrl: 'https://www.ebay.nl/itm/' + o.id, itemLocation: { country: o.country || 'NL', city: 'Utrecht' },
  shippingOptions: o.ship == null ? [] : [{ shippingCostType: 'FIXED', shippingCost: { value: String(o.ship), currency: 'EUR' } }], buyingOptions: ['FIXED_PRICE'],
  ...(o.aff ? { itemAffiliateWebUrl: 'https://www.ebay.nl/itm/' + o.id + '?mkcid=1&campid=555' } : {}) });
const ok = (byMarket) => (u, init) => {
  if (u.pathname === '/identity/v1/oauth2/token') return J({ access_token: 'tok', expires_in: 7200, token_type: 'Application Access Token' });
  if (u.pathname === '/buy/browse/v1/item_summary/search') return byMarket(H(init, 'X-EBAY-C-MARKETPLACE-ID'), u, init);
  return J({}, 404);
};

test('zonder eBay-sleutels: uit, geen verzoeken naar eBay', async () => {
  const { call, calls } = await setup({ env: {}, ebay: () => J({}) });
  const r = await call('/ebay?q=airfryer');
  assert.strictEqual(r.status, 200);
  assert.deepStrictEqual(r.json, { items: [], disabled: true });
  assert.strictEqual(calls.length, 0);
});

test('zoeken op NL, DE en BE: inloggen met de sleutels, alleen euro, nieuw/gebruikt en verzendkosten', async () => {
  const { call, calls } = await setup({ ebay: ok((mk) => J({ itemSummaries: {
    EBAY_NL: [ITEM({ id: 1, price: 65, cond: 3000, ship: 6.95 }), ITEM({ id: 2, price: 119, cond: 1000 })],
    EBAY_DE: [ITEM({ id: 3, price: 104.9, cond: 1000, ship: 14.99, country: 'DE' }), ITEM({ id: 4, price: 99, cur: 'GBP', country: 'GB' })],
    EBAY_BE: [ITEM({ id: 5, price: 89, cond: 2500, country: 'BE' }), ITEM({ id: 6, price: 0 }), ITEM({ id: 7, price: 20, cond: 7000 })],
  }[mk] })) });
  const r = await call('/ebay?q=philips%20airfryer%20xl');
  assert.strictEqual(r.status, 200);
  const tok = calls.find((c) => c.url.startsWith('https://api.ebay.com/identity/v1/oauth2/token'));
  assert.ok(tok && H(tok.init, 'authorization') === 'Basic ' + btoa('eb-id:eb-geheim'), 'inloggen met Basic-auth');
  assert.ok(/grant_type=client_credentials/.test(String(tok.init.body)) && /api_scope/.test(decodeURIComponent(String(tok.init.body))), 'client credentials met scope');
  const s = calls.filter((c) => c.url.startsWith('https://api.ebay.com/buy/browse/v1/item_summary/search'));
  assert.deepStrictEqual(s.map((c) => H(c.init, 'X-EBAY-C-MARKETPLACE-ID')).sort(), ['EBAY_BE', 'EBAY_DE', 'EBAY_NL']);
  assert.ok(s.every((c) => new URL(c.url).searchParams.get('q') === 'philips airfryer xl' && H(c.init, 'authorization') === 'Bearer tok'));
  const by = Object.fromEntries(r.json.items.map((x) => [x.id, x]));
  assert.deepStrictEqual(Object.keys(by).sort(), ['v1|1', 'v1|2', 'v1|3', 'v1|5', 'v1|7'], 'geen pond, geen prijs 0');
  assert.deepStrictEqual(by['v1|1'], { id: 'v1|1', title: 'Philips Airfryer XL HD9270', price: 65, ship: 6.95, cond: 'gebruikt', used: true, img: 'https://i.ebayimg.com/1.jpg', url: 'https://www.ebay.nl/itm/1', country: 'NL', market: 'NL' });
  assert.strictEqual(by['v1|2'].cond, 'nieuw'); assert.strictEqual(by['v1|2'].used, false); assert.strictEqual(by['v1|2'].ship, null, 'verzendkosten onbekend');
  assert.strictEqual(by['v1|3'].market, 'DE');
  assert.strictEqual(by['v1|5'].cond, 'gereviseerd'); assert.strictEqual(by['v1|5'].used, true);
  assert.strictEqual(by['v1|7'].cond, 'voor onderdelen');
});

test('partnerlink: met EBAY_CAMPAIGN_ID vraagt de server de partnerlinks op en gebruikt die', async () => {
  const { call, calls } = await setup({ env: { ...KEYS, EBAY_CAMPAIGN_ID: '555', EBAY_MARKETS: 'EBAY_NL' }, ebay: ok(() => J({ itemSummaries: [ITEM({ id: 1, price: 10, aff: true })] })) });
  const r = await call('/ebay?q=airfryer');
  const s = calls.filter((c) => c.url.includes('/item_summary/search'));
  assert.strictEqual(s.length, 1, 'alleen de ingestelde markt');
  assert.ok(/affiliateCampaignId=555/.test(H(s[0].init, 'X-EBAY-C-ENDUSERCTX')));
  assert.strictEqual(r.json.items[0].url, 'https://www.ebay.nl/itm/1?mkcid=1&campid=555');
});

test('één markt kapot: de rest komt wel; het token wordt hergebruikt en resultaten bewaard', async () => {
  const { call, calls } = await setup({ ebay: ok((mk) => (mk === 'EBAY_DE' ? J({ errors: [{}] }, 500) : J({ itemSummaries: [ITEM({ id: mk, price: 10 })] }))) });
  const r = await call('/ebay?q=airfryer');
  assert.deepStrictEqual(r.json.items.map((x) => x.market).sort(), ['BE', 'NL']);
  assert.deepStrictEqual(r.json.errors, ['DE']);
  await call('/ebay?q=airfryer');
  assert.strictEqual(calls.filter((c) => c.url.includes('/item_summary/search')).length, 3, 'tweede keer uit de bewaarde resultaten');
  await call('/ebay?q=koffiezetapparaat');
  assert.strictEqual(calls.filter((c) => c.url.includes('/oauth2/token')).length, 1, 'token hergebruikt');
});

test('alle markten kapot of eBay weigert: foutmelding, niets bewaard', async () => {
  const { call } = await setup({ ebay: ok(() => J({}, 401)) });
  const r = await call('/ebay?q=airfryer');
  assert.strictEqual(r.status, 502);
  assert.ok(/eBay/.test(r.json.error));
});

test('zoekterm controleren', async () => {
  const { call } = await setup({ ebay: ok(() => J({ itemSummaries: [] })) });
  assert.strictEqual((await call('/ebay?q=a')).status, 400);
  assert.strictEqual((await call('/ebay?q=' + 'x'.repeat(81))).status, 400);
});

test('/status meldt of eBay werkt', async () => {
  const a = await setup({ env: {}, ebay: () => J({}) });
  assert.strictEqual((await a.call('/status')).json.ebay, false);
  const b = await setup({ ebay: ok(() => J({})) });
  assert.strictEqual((await b.call('/status')).json.ebay, true);
  const c = await setup({ ebay: () => J({ error: 'invalid_client' }, 401) });
  const s = (await c.call('/status')).json;
  assert.strictEqual(s.ebay, false); assert.ok(/eBay/.test(s.ebayError));
});
