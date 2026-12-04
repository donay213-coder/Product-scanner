'use strict';
// Statiegeld in Nederland (bron: Verpact, tarieven 2026; NOS): plastic flessen water en frisdrank onder 1 liter € 0,15,
// van 1 tot en met 3 liter € 0,25; drankblikjes € 0,15. Sap en zuivel zijn (nog) uitgezonderd.
// We tonen het alleen als het zeker is: soort drank én verpakking (blik of plastic) én, bij flessen, de grootte bekend.
// Glas (bierflesjes, kratten) laten we weg: dat is een afspraak van brouwers, geen wettelijke regel.
const M = typeof module !== 'undefined' && module.exports ? require('./match') : globalThis.Match;

const SMALL = 0.15, LARGE = 0.25, CAN = 0.15;
const SOFT_CATS = ['en:waters', 'en:mineral-waters', 'en:spring-waters', 'en:flavoured-waters', 'en:flavored-waters', 'en:sodas', 'en:colas', 'en:carbonated-drinks', 'en:soft-drinks', 'en:energy-drinks', 'en:iced-teas', 'en:sports-drinks', 'en:tonic-waters'];
const NO_CATS = ['en:juices', 'en:fruit-juices', 'en:nectars', 'en:smoothies', 'en:dairies', 'en:milks', 'en:dairy-drinks', 'en:milk-substitutes', 'en:plant-milks', 'en:syrups', 'en:coffees', 'en:coffee-drinks', 'en:wines', 'en:ciders', 'en:spirits', 'en:cocktails', 'en:coconut-waters'];
const SOFT = ['water', 'mineraalwater', 'bronwater', 'spa', 'sourcy', 'chaudfontaine', 'bar le duc', 'vittel', 'evian', 'cola', 'coca cola', 'pepsi', 'fanta', 'sprite', '7up', 'sinas', 'frisdrank', 'ice tea', 'icetea', 'lipton', 'fuze tea', 'energy', 'energydrink', 'energy drink', 'red bull', 'monster', 'rockstar', 'aa drink', 'sportdrank', 'isostar', 'tonic', 'bitter lemon', 'ginger ale', 'ginger beer', 'rivella', 'royal club', 'schweppes', 'dr pepper', 'mountain dew', 'fernandes', 'crystal clear', 'vitaminwater', 'sisi', 'cassis'];
const BEER = ['bier', 'pils', 'pilsener', 'radler', 'heineken', 'grolsch', 'amstel', 'hertog jan', 'bavaria', 'jupiler', 'warsteiner', 'kornuit', 'lager', 'ipa', 'weizen', 'leffe', 'affligem', 'hoegaarden', 'la chouffe', 'duvel', 'corona', 'desperados'];
const NO = ['sap', 'jus', 'juice', 'smoothie', 'nectar', 'melk', 'zuivel', 'yoghurt', 'yogurt', 'drinkyoghurt', 'chocomel', 'fristi', 'optimel', 'kefir', 'siroop', 'ranja', 'koffie', 'latte', 'cappuccino', 'wijn', 'wine', 'cider', 'kokoswater', 'cocktail', 'rum', 'whisky', 'wodka', 'vodka', 'gin', 'bacardi', 'smirnoff', 'likeur', 'seltzer'];

function words(name) { return M.norm(name).replace(/[,.%]/g, ' ').split(/\s+/).filter(Boolean); }
function has(list, ws) {
  const s = ` ${ws.join(' ')} `;
  return list.some((k) => (k.includes(' ') ? s.includes(` ${k} `) : ws.some((w) => w === k || (k.length >= 3 && w.length >= k.length + 2 && w.endsWith(k)))));
}

function packOf(ws, tags) {
  const t = (tags || []).map(String);
  const nameCan = ws.some((w) => /^(blik|blikje|blikjes|blikken|can|cans|dose|dosen)$/.test(w));
  const namePet = ws.some((w) => /^(pet|petfles|petflesje|petflessen)$/.test(w));
  const nameGlass = ws.some((w) => /^(glas|glazen|glass)$/.test(w));
  const canTag = t.some((x) => /^[a-z]{2}:(?:[a-z0-9-]+-)?cans?$/.test(x));
  const bottleTag = t.some((x) => /^[a-z]{2}:(?:[a-z0-9-]+-)?bottles?$/.test(x));
  const petBottle = t.some((x) => /^[a-z]{2}:(?:plastic|pet|rpet)-bottles?$/.test(x));
  const plastic = t.some((x) => /^[a-z]{2}:(?:\d-)?(?:r?pet|plastics?)(?:-|$)/.test(x) || /polyethylene-terephthalate/.test(x));
  const glass = t.some((x) => /glass/.test(x));
  const can = nameCan || canTag;
  const pet = namePet || petBottle || (bottleTag && plastic && !glass);
  if (can && (pet || bottleTag || nameGlass)) return null; // tegenstrijdig: niet zeker
  if (can) return 'can';
  if (pet && !nameGlass && !(glass && !namePet && !petBottle)) return 'pet';
  return null;
}

// Duitsland (Pfand, Verpackungsgesetz): € 0,25 op elke wegwerpfles van plastic en elk blikje, ongeacht de drank
// (sinds 2022; melk en melkdranken in plastic flessen sinds 2024). Glas (Mehrweg 8 of 15 cent, of zonder Pfand) en karton
// laten we weg: dat is aan de verpakking niet zeker te zien.
const DE_PFAND = 0.25;
const DRINK_CATS = ['en:beverages', 'en:waters', 'en:sodas', 'en:juices', 'en:fruit-juices', 'en:nectars', 'en:milks', 'en:dairy-drinks', 'en:beers', 'en:energy-drinks', 'en:iced-teas', 'en:smoothies', 'en:plant-milks'];
const DRINK = [...SOFT, ...BEER, 'wasser', 'saft', 'schorle', 'limo', 'limonade', 'eistee', 'milch', 'kakao', 'kaffee', 'smoothie', 'nektar', 'juice', 'sap', 'melk', 'drink', 'drank', 'haferdrink', 'sojadrink', 'buttermilch', 'kefir', 'ayran'];
const NOT_DRINK = ['siroop', 'sirup', 'konzentrat', 'ranja', 'schokolade', 'pulver', 'bohnen', 'pads', 'kapseln'];
function ofDe(p) {
  const ws = words(p.name), cats = new Set(p.cats || []);
  if (has(NOT_DRINK, ws)) return null;
  if (!(DRINK_CATS.some((c) => cats.has(c)) || has(DRINK, ws))) return null;
  const pack = packOf(ws, p.pack);
  if (!pack) return null;
  const it = M.prepareItem({ n: p.name, s: p.qty || '', p: 1 });
  const n = it.pack > 1 ? it.pack : 1, round = (x) => Math.round(x * 100) / 100;
  if (pack === 'can') {
    const many = n === 1 && ((it.size && it.size.unit === 'ml' && it.size.amount > 1000) || ws.some((w) => /^(dosen|blikjes|blikken|cans|multipack|tray)$/.test(w)));
    return many ? { each: DE_PFAND, n: 0, total: null, kind: 'blikje' } : { each: DE_PFAND, n, total: round(DE_PFAND * n), kind: 'blikje' };
  }
  if (!it.size || it.size.unit !== 'ml') return null;
  const ml = it.size.amount / n;
  if (ml < 100 || ml > 3000) return null;
  return { each: DE_PFAND, n, total: round(DE_PFAND * n), kind: 'fles' };
}

function of(p, opts = {}) {
  if (!p || !p.name) return null;
  if (opts.country === 'de') return ofDe(p);
  const ws = words(p.name), cats = new Set(p.cats || []);
  if (has(NO, ws) || NO_CATS.some((c) => cats.has(c))) return null;
  const beer = cats.has('en:beers') || has(BEER, ws);
  if (!beer && cats.has('en:alcoholic-beverages')) return null;
  const soft = !beer && (SOFT_CATS.some((c) => cats.has(c)) || has(SOFT, ws));
  if (!beer && !soft) return null;
  const pack = packOf(ws, p.pack);
  if (!pack) return null;
  const it = M.prepareItem({ n: p.name, s: p.qty || '', p: 1 });
  const pak = /(\d+)\s*-?\s*(?:pak|pakken)\b/.exec(ws.join(' ')); // "4-pak"
  const n = it.pack > 1 ? it.pack : pak && Number(pak[1]) > 1 ? Number(pak[1]) : 1;
  const round = (x) => Math.round(x * 100) / 100;
  if (pack === 'can') {
    // Meer blikjes maar het aantal staat er niet ("blik | 1,98 liter", "blikjes", "multipack"): alleen het bedrag per blikje.
    const many = n === 1 && ((it.size && it.size.unit === 'ml' && it.size.amount > 1000) || ws.some((w) => /^(blikjes|blikken|cans|multipack|tray)$/.test(w)));
    return many ? { each: CAN, n: 0, total: null, kind: 'blikje' } : { each: CAN, n, total: round(CAN * n), kind: 'blikje' };
  }
  if (beer || !it.size || it.size.unit !== 'ml') return null; // bier in plastic: zeldzaam en niet zeker; grootte onbekend
  const ml = it.size.amount / n;
  if (ml > 3000) return null;
  const each = ml < 1000 ? SMALL : LARGE;
  return { each, n, total: round(each * n), kind: ml < 1000 ? 'kleine fles' : 'grote fles' };
}

const eur = (x) => '€ ' + x.toFixed(2).replace('.', ',');
function label(d) {
  if (!d) return '';
  const many = { blikje: 'blikjes', fles: 'flessen', 'kleine fles': 'kleine flessen', 'grote fles': 'grote flessen' }[d.kind];
  if (!d.n) return `${eur(d.each)} per ${d.kind}`;
  return d.n > 1 ? `${d.n} ${many} × ${eur(d.each)}` : d.kind;
}

const API = { of, label, SMALL, LARGE, CAN };
if (typeof module !== 'undefined' && module.exports) module.exports = API; else globalThis.Deposit = API;
