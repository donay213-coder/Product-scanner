'use strict';
// "Wat zit erin?" en de korte beschrijving bij een product, uit de gegevens van Open Food Facts (en familie).
// Alles hier is opmaak van wat de database meldt: niets wordt erbij verzonnen of geschat,
// behalve het omrekenen van kJ naar kcal (of andersom) als het etiket er maar één noemt.

const HOSTS = ['world.openfoodfacts.org', 'world.openbeautyfacts.org', 'world.openpetfoodfacts.org', 'world.openproductsfacts.org'];
const DETAIL_FIELDS = 'product_name,product_name_nl,brands,lang,quantity,ingredients_text_nl,ingredients_text,ingredients_text_en,nutriments,nutrition_data_per,serving_size,additives_tags,ingredients_analysis_tags';
const DESC_FIELDS = 'generic_name_nl,generic_name_en,generic_name,lang,origins'; // extra bij de eerste opvraging (keurmerken en soorten komen al mee)
const TAXTYPES = ['categories', 'labels', 'additives', 'origins'];

const str = (s) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
const lc = (a) => (Array.isArray(a) ? a : []).map((t) => String(t).toLowerCase());
const ucFirst = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const lcFirst = (s) => (s && !(s[1] && s[1] === s[1].toUpperCase() && /[A-Z]/.test(s[1])) ? s[0].toLowerCase() + s.slice(1) : s);

function detailUrl(host, code) {
  if (!HOSTS.includes(host) || !/^\d{1,14}$/.test(String(code || ''))) return '';
  return `https://${host}/api/v2/product/${code}.json?fields=${DETAIL_FIELDS}`;
}
// lang: taal van de namen ('nl' of 'en', de taal van de app).
function taxUrl(tagtype, tags, lang = 'nl') {
  if (!TAXTYPES.includes(tagtype)) return '';
  const t = (tags || []).map((x) => encodeURIComponent(String(x)).replace(/%3A/gi, ':')).join(',');
  return `https://world.openfoodfacts.org/api/v2/taxonomy?tagtype=${tagtype}&tags=${t}&fields=name&lc=${lang === 'en' ? 'en' : 'nl'}`;
}

// Keurmerken die niets over het product zeggen (verpakking, recycling, de score zelf, "landbouw uit de EU").
const NOISE_LABEL = /green-dot|triman|nutriscore|recycl|agriculture|^en:fsc|^en:pefc|^en:made-in|^en:produced-in/;
function descInfo(o, lang = 'nl') {
  if (!o) return { gen: '', origins: '', labels: [] };
  const main = String(o.lang || '').toLowerCase(), nl = main === 'nl';
  return {
    gen: lang === 'en' ? str(o.generic_name_en) || (main === 'en' ? str(o.generic_name) : '') : str(o.generic_name_nl) || (nl ? str(o.generic_name) : ''),
    origins: nl || (lang === 'en' && main === 'en') ? str(o.origins) : '',
    labels: [...new Set(lc(o.labels_tags))].filter((t) => !NOISE_LABEL.test(t)).slice(0, 4),
  };
}
// names: { cats: ['Broodbeleg', …] (Nederlandse namen, specifiekste eerst), labels: ['Vegetarisch', …] }
function describe(info, names) {
  if (!info) return '';
  const n = names || {}, out = [], gen = str(info.gen), g = gen.toLowerCase();
  if (gen) out.push(ucFirst(gen));
  // Geen dubbele soorten: "hazelnootpastas" naast de omschrijving "hazelnootpasta", of "chocoladehagelslag" naast "chocoladehagelslag puur"
  const stem = (x) => x.toLowerCase().replace(/('s|s)$/, ''), same = (a, b) => Math.min(a.length, b.length) >= 4 && (a.includes(b) || b.includes(a));
  const cats = [];
  for (const c of (n.cats || []).map(str)) if (c && !(g && same(stem(c), stem(g))) && !cats.some((k) => same(stem(k), stem(c)))) cats.push(c);
  cats.splice(2);
  if (cats.length) out.push(cats.map((c, i) => (i ? lcFirst(c) : ucFirst(c))).join(', '));
  const labs = (n.labels || []).map(str).filter(Boolean);
  if (labs.length) out.push(labs.join(', '));
  if (str(info.origins)) out.push('Herkomst: ' + str(info.origins));
  return out.length ? out.join('. ') + '.' : '';
}

// Ingrediënten: Nederlands, anders de hoofdtaal als die Nederlands is, anders Engels, anders wat er is.
// Open Food Facts zet allergenen tussen liggende streepjes: "_soja_lecithine"; op echte etiketten staan ze vaak in
// HOOFDLETTERS ("HAZELNOTEN, [SOJA]"). Die worden ook vet, behalve als de hele tekst in hoofdletters staat.
function ingredients(o, lang = 'nl') {
  if (!o) return null;
  const main = String(o.lang || '').toLowerCase();
  const order = lang === 'en' ? [[o.ingredients_text_en, 'en'], [main === 'en' ? o.ingredients_text : '', 'en'], [o.ingredients_text_nl, 'nl'], [main === 'nl' ? o.ingredients_text : '', 'nl']]
    : [[o.ingredients_text_nl, 'nl'], [main === 'nl' ? o.ingredients_text : '', 'nl'], [o.ingredients_text_en, 'en']];
  const pick = [...order, [o.ingredients_text, main]].find(([t]) => str(t));
  if (!pick) return null;
  const text = str(pick[0]), segs = [];
  const letters = text.match(/\p{L}/gu) || [], caps = (text.match(/\p{Lu}/gu) || []).length > letters.length / 2;
  const push = (t, b) => { const l = segs[segs.length - 1]; if (l && l.b === b && !b) l.t += t; else segs.push({ t, b }); };
  text.split(/_([^_]+)_/).forEach((t, i) => {
    if (!t) return;
    if (i % 2 === 1 || caps) return push(t, i % 2 === 1);
    t.split(/([\p{L}\d]+)/u).forEach((w) => { if (w) push(w, /^\p{Lu}{2,}$/u.test(w)); });
  });
  return { text, lang: pick[1], segs };
}

const fmt = (v) => {
  const a = Math.abs(v), d = a === 0 ? 0 : a < 0.1 ? 3 : a < 1 ? 2 : a < 100 ? 1 : 0;
  return Number(v).toLocaleString('nl-NL', { maximumFractionDigits: d, useGrouping: false });
};
const num = (x) => {
  if (typeof x === 'number') return Number.isFinite(x) && x >= 0 ? x : null;
  if (typeof x === 'string' && /^\s*\d+([.,]\d+)?\s*$/.test(x)) return parseFloat(x.replace(',', '.'));
  return null;
};
const ROWS = [['fat', 'Vet'], ['saturated-fat', 'waarvan verzadigd', true], ['carbohydrates', 'Koolhydraten'], ['sugars', 'waarvan suikers', true], ['fiber', 'Vezels'], ['proteins', 'Eiwitten'], ['salt', 'Zout']];
function nutrition(o) {
  const n = (o && o.nutriments) || {};
  const energy = (sfx) => {
    let kj = num(n['energy-kj' + sfx]); if (kj == null) kj = num(n['energy' + sfx]); // energy_* is bij Open Food Facts altijd kJ
    let kcal = num(n['energy-kcal' + sfx]);
    if (kj == null && kcal == null) return '';
    if (kj == null) kj = Math.round(kcal * 4.184);
    if (kcal == null) kcal = Math.round(kj / 4.184);
    return `${fmt(kj)} kJ / ${fmt(kcal)} kcal`;
  };
  const rows = [], add = (k, label, v, s, sub) => { if (v || s) rows.push({ k, label, v, s, sub: !!sub }); };
  add('energy', 'Energie', energy('_100g'), energy('_serving'), false);
  for (const [k, label, sub] of ROWS) {
    const a = num(n[k + '_100g']), b = num(n[k + '_serving']);
    add(k, label, a == null ? '' : fmt(a) + ' g', b == null ? '' : fmt(b) + ' g', sub);
  }
  if (!rows.length) return null;
  const liquid = /\d\s*(ml|cl|dl|l|liter|liters)\b/i.test(String((o && o.quantity) || ''));
  // Portie als hoeveelheid: "1 portion (330 ml)" wordt "330 ml"
  const sv = str(o.serving_size), q = /(\d+(?:[.,]\d+)?)\s*(mg|g|kg|ml|cl|dl|l)\b/i.exec(sv);
  return { per: liquid ? '100 ml' : '100 g', serving: rows.some((r) => r.s) ? (q ? `${q[1]} ${q[2].toLowerCase()}` : sv) : '', rows };
}

function additives(o) {
  return [...new Set(lc(o && o.additives_tags).filter((t) => t.startsWith('en:')).map((t) => t.slice(3)).filter((t) => /^e\d+[a-z]*$/.test(t)))];
}
function additiveLabel(key, table) {
  const t = table && table[key], code = t ? t[0] : 'E' + String(key).slice(1), name = t && t[1] ? lcFirst(t[1]) : '';
  return name ? `${code} ${name}` : code;
}
function palmOil(o) {
  const t = lc(o && o.ingredients_analysis_tags);
  return t.includes('en:palm-oil-free') ? 'geen' : t.includes('en:palm-oil') ? 'bevat' : t.includes('en:may-contain-palm-oil') ? 'mogelijk' : '';
}

// Tabel E-nummer → [code, Nederlandse naam] uit taxonomies/additives.txt van Open Food Facts (tools/enummers).
function enummers(txt) {
  const out = {};
  for (const block of String(txt || '').split(/\n\s*\n/)) {
    const lines = block.split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#') && !l.startsWith('<'));
    const syn = (lang) => { const l = lines.find((x) => x.startsWith(lang + ':')); return l ? l.slice(lang.length + 1).split(',').map(str) : null; };
    const en = syn('en');
    if (!en || !/^E\d+[a-z]*(\([ivx]+\))?$/i.test(en[0])) continue;
    const code = en[0], key = code.toLowerCase().replace(/[()]/g, ''), nl = syn('nl');
    const first = (s) => (s || []).slice(1).find((x) => x && !x.toLowerCase().includes(code.toLowerCase())) || '';
    out[key] = [code, first(nl) || first(en)];
  }
  return out;
}

// ---------- Jouw allergenen in de ingrediënten (rood) ----------
// Woorden per allergeen uit taxonomies/allergens.txt van Open Food Facts (nl, en, de, fr), plus gangbare Nederlandse
// woorden die daar ontbreken. Alleen een hulp bij het lezen: "Bevat" en "Kan sporen bevatten" blijven leidend.
const ALG_LANGS = ['nl', 'en', 'de', 'fr'];
const ALG_EXTRA_NL = {
  'en:gluten': ['tarwegluten', 'gerstemout', 'gerstemoutextract', 'durumtarwe', 'speltbloem', 'roggebloem', 'havervlokken'],
  'en:crustaceans': ['garnaal', 'garnalen', 'krab', 'kreeft', 'langoustine', 'langoustines', 'rivierkreeft'],
  'en:eggs': ['eigeel', 'eidooier', 'eipoeder', 'kippenei', 'kippeneieren', 'heelei', 'volei'],
  'en:fish': ['zalm', 'tonijn', 'kabeljauw', 'makreel', 'haring', 'ansjovis', 'sardine', 'sardines', 'koolvis', 'heek', 'pollak', 'visolie', 'vissaus', 'visgelatine'],
  'en:milk': ['wei', 'weipoeder', 'weiproduct', 'weiproducten', 'weieiwit', 'caseïne', 'caseïnaat', 'kwark', 'slagroom', 'roomboter', 'mascarpone', 'ricotta', 'mozzarella', 'melkchocolade', 'karnemelkpoeder'],
  'en:molluscs': ['mossel', 'mosselen', 'oester', 'oesters', 'inktvis', 'octopus', 'kokkels', 'sint-jakobsschelpen'],
  'en:celery': ['selder', 'bleekselderij', 'knolselderij', 'selderijzaad'],
  'en:mustard': ['mosterdzaad', 'mosterdpoeder'],
  'en:sesame-seeds': ['sesamolie', 'tahin', 'tahini'],
  'en:sulphur-dioxide-and-sulphites': ['e220', 'e221', 'e222', 'e223', 'e224', 'e226', 'e227', 'e228', 'natriummetabisulfiet', 'kaliummetabisulfiet'],
  'en:lupin': ['lupinemeel'],
  'en:peanuts': ['arachideolie', 'pindaolie'],
};
// Geen allergeen, al lijkt het erop: plantaardige "boter" en "melk", melkzuur (E270), nootmuskaat.
const ALG_NOT_PREFIX = ['melkzuur', 'boterzuur', 'nootmuskaat'];
const ALG_NOT_PHRASE = ['cocoa butter', 'cacao butter', 'peanut butter', 'shea butter', 'nut butter', 'almond butter', 'coconut milk', 'coconut cream',
  'almond milk', 'oat milk', 'soy milk', 'soya milk', 'rice milk', 'beurre de cacao', 'lait de coco', 'crème de coco', 'cacao boter', 'pinda boter', 'shea boter', 'kokos melk', 'kokos room'];
function allergenTable(txt, keys) {
  const want = new Set(keys || []), out = {};
  for (const block of String(txt || '').split(/\n\s*\n/)) {
    const lines = block.split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#') && !l.startsWith('<'));
    const syn = (lang) => { const l = lines.find((x) => x.startsWith(lang + ':')); return l ? l.slice(lang.length + 1).split(',').map((w) => str(w).toLowerCase()).filter(Boolean) : null; };
    const en = syn('en');
    if (!en) continue;
    const key = 'en:' + en[0].replace(/\s+/g, '-');
    if (!want.has(key)) continue;
    const e = {};
    for (const lang of ALG_LANGS) { const w = syn(lang); if (w) e[lang] = w; }
    e.nl = [...new Set([...(e.nl || []), ...(ALG_EXTRA_NL[key] || [])])];
    out[key] = e;
  }
  return out;
}
function allergenWords(table, keys, lang) {
  if (!table) return [];
  return [...new Set((keys || []).flatMap((k) => (table[k] && table[k][lang]) || []).map((w) => String(w).toLowerCase()))];
}
// Markeer (a: true) waar een woord staat: als heel woord, of in het Nederlands/Duits aan het begin van een samenstelling
// ("melkpoeder", "sojalecithine"; niet "cacaoboter" of "kokosmelk"). De tekst zelf verandert niet.
function highlight(segs, phrases, lang) {
  if (!phrases || !phrases.length || !segs || !segs.length) return segs;
  const plain = segs.map((x) => x.t).join(''), low = plain.toLowerCase();
  if (low.length !== plain.length) return segs;
  const isL = (ch) => !!ch && /[\p{L}\d]/u.test(ch), compound = lang === 'nl' || lang === 'de';
  const blocked = [];
  for (const p of ALG_NOT_PHRASE) for (let i = low.indexOf(p); i >= 0; i = low.indexOf(p, i + 1)) blocked.push([i, i + p.length]);
  const ranges = [];
  for (const p of [...phrases].sort((a, b) => b.length - a.length)) {
    for (let i = low.indexOf(p); i >= 0; i = low.indexOf(p, i + 1)) {
      if (isL(low[i - 1])) continue;
      let end = i + p.length;
      if (isL(low[end])) {
        if (!compound || p.length < 3) continue;
        while (isL(low[end])) end++;
        if (ALG_NOT_PREFIX.some((x) => low.slice(i, end).startsWith(x))) continue;
      }
      if (blocked.some(([a, b]) => i >= a && end <= b)) continue;
      ranges.push([i, end]);
    }
  }
  if (!ranges.length) return segs;
  const inR = (pos) => ranges.some(([a, b]) => pos >= a && pos < b);
  const out = [];
  let pos = 0;
  for (const sg of segs) {
    let cur = null;
    for (const ch of sg.t) {
      const a = inR(pos);
      if (!cur || cur.a !== a) { cur = { t: '', b: sg.b, a }; out.push(cur); }
      cur.t += ch; pos += ch.length;
    }
  }
  return out.map((x) => (x.a ? x : { t: x.t, b: x.b }));
}

const API = { DETAIL_FIELDS, allergenTable, allergenWords, highlight, DESC_FIELDS, detailUrl, taxUrl, descInfo, describe, ingredients, nutrition, fmt, additives, additiveLabel, palmOil, enummers };
if (typeof module !== 'undefined' && module.exports) module.exports = API; else globalThis.Food = API;
