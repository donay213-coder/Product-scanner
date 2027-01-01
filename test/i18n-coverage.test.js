// Bewaker van de Engelse versie: elke Nederlandse tekst die de app toont, moet een vertaling hebben in lib/i18n-en.js.
// Faalt deze test? Zet de genoemde tekst met vertaling in lib/i18n-en.js (⟨x⟩ voor wat wisselt, ⟨n⟩ voor een getal).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const I = require('../lib/i18n');
const EN = require('../lib/i18n-en');

const ROOT = path.join(__dirname, '..');
const HTML = fs.readFileSync(path.join(ROOT, 'public/index.html'), 'utf8');
const LIB = fs.readdirSync(path.join(ROOT, 'lib')).filter((f) => f.endsWith('.js') && !/^i18n/.test(f)).map((f) => fs.readFileSync(path.join(ROOT, 'lib', f), 'utf8'));

// Woorden die alleen Nederlands zijn (geen Engels woord): staat er na het vertalen nog zo'n woord, dan is de tekst niet (helemaal) vertaald.
const NL = /(?<![\p{L}\d])(de|het|een|je|jouw|niet|geen|van|bij|voor|met|naar|nog|wat|zijn|wordt|worden|kun|kon|konden|winkel|winkels|prijs|prijzen|lijstje|lijstjes|zoek|zoeken|toevoegen|goedkoper|goedkoopst|duurder|gevonden|alle|meer|minder|dicht|ook|alleen|tik|kies|probeer|boven|tot|staat|komt|deze|dit|dat|hier|waar|naam|bewaard|opslaan|opgeslagen|klaar|terug|teruggezet|vandaag|maand|eigen|keer|bekijk|bestellen|afvinken|afgevinkt|ververs|gekocht|bespaard|huismerk|aanbieding|scannen|opnieuw|verwijderen|wissen|keuze|keuzes|vaste|boodschap|boodschappen|onderdeel|onderdelen|overgeslagen|gelezen|gezet|leeg|één|uitgaven|kassabon|soortgenoot|verdeeld|gekozen)(?![\p{L}\d])/iu;

// Stukken tekst in de code die niet op het scherm komen: zoekwoorden om producten en merken te herkennen.
const NOT_SHOWN = new Set(['de ruijter', 'van de boom', '1 de beste', 'de zaanse hoeve', '!mix voor', 'beurre de cacao', 'lait de coco', 'crème de coco']);

const ent = (s) => s.replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#(\d+);/g, (m, n) => String.fromCodePoint(+n));
const unesc = (s) => s.replace(/\\u([0-9a-fA-F]{4})/g, (m, h) => String.fromCharCode(parseInt(h, 16))).replace(/\\n/g, '\n').replace(/\\(["'`])/g, '$1');
const EXPR = /\$\{(?:[^{}]|\{(?:[^{}]|\{[^{}]*\})*\})*\}/g; // ${…} in een template, ook met {…} erin
const ATTR = /\b(?:placeholder|aria-label|title|alt)="([^"]*)"/g;

// Wat de gebruiker ziet in een stuk HTML: tekst tussen de tags en de vertaalbare attributen.
function pieces(body) {
  const out = [];
  for (const a of body.matchAll(ATTR)) out.push(a[1]);
  for (const part of body.split(/<[^>]*>/)) out.push(part);
  return out.map((t) => I.norm(ent(t))).filter((t) => t && /[A-Za-zÀ-ÿ]{2}/.test(t));
}

// 1. De vaste HTML van de pagina (zonder scripts en stijl).
function staticTexts() {
  return [...new Set(pieces(HTML.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, '')))];
}

// 2. Teksten in de code: strings en templates (⟨x⟩ voor ${…}; een prijs ${eur(…)} wordt €⟨x⟩).
function codeTexts() {
  const segs = new Set();
  const add = (body) => { for (const t of pieces(unesc(body))) if (NL.test(t) && /[a-z]{3}/.test(t)) segs.add(t); };
  const tpl = (b) => b.replace(/\$\{(?:[A-Z_]+SVG|sIc\([^{}]*\))\}/g, '<svg>').replace(/\$\{eur\(/g, '€${eur(').replace(EXPR, '⟨x⟩'); // ${PLUSSVG} en ${sIc(…)} zijn plaatjes
  const code = [...HTML.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]).join('\n');
  // Een template binnen ${…} van een andere template telt ook mee.
  const templates = (c) => { for (const m of c.matchAll(/`((?:\\.|\$\{(?:[^{}]|\{(?:[^{}]|\{[^{}]*\})*\})*\}|[^`\\])*)`/g)) { add(tpl(m[1])); for (const e of m[1].matchAll(EXPR)) templates(e[0].slice(2, -1)); } };
  templates(code);
  for (const m of code.matchAll(/"((?:\\.|[^"\\\n])*)"/g)) if (/[< ]/.test(m[1])) add(m[1]);
  // lib/: regel voor regel (zonder commentaar), zodat een regex of commentaar geen string kan openbreken.
  for (const src of LIB) for (const line of src.replace(/^\s*\/\/.*$/gm, '').replace(/\s\/\/ .*$/gm, '').split('\n')) {
    for (const m of line.matchAll(/'((?:\\.|[^'\\])*)'/g)) if (m[1].includes(' ')) add(m[1]);
    for (const m of line.matchAll(/`((?:\\.|\$\{(?:[^{}]|\{[^{}]*\})*\}|[^`\\])*)`/g)) add(tpl(m[1]));
  }
  return [...segs].filter((t) => !NOT_SHOWN.has(t) && !/^https?:\/\//.test(t));
}

// Sleutels uit de woordenlijst in dezelfde vorm als de stukken uit de code.
const keyForm = (s) => I.norm(String(s).replace(/^§/, '')).replace(/⟨n⟩/g, '⟨x⟩').replace(/€⟨x⟩/g, '⟨x⟩');
function missing(pairs, texts, asKey) {
  const D = I.compile(pairs), keys = new Set(pairs.map(([k]) => keyForm(k)));
  const ok = (t) => (asKey && keys.has(keyForm(t))) || !NL.test(I.text(t, D) ?? t);
  return texts.filter((t) => !ok(t) && !ok(t.replace(/^[·,;:] /, ''))); // ", …" of "· …" plakt aan een andere tekst
}

test('vaste teksten op de pagina hebben allemaal een Engelse vertaling', () => {
  const texts = staticTexts();
  assert.ok(texts.length > 150, 'de vaste teksten zijn gevonden');
  assert.deepStrictEqual(missing(EN, texts, false), []);
});

test('teksten uit de code hebben allemaal een Engelse vertaling', () => {
  const texts = codeTexts();
  assert.ok(texts.length > 300, 'de teksten in de code zijn gevonden');
  assert.deepStrictEqual(missing(EN, texts, true), []);
});

test('de bewaker merkt het als een vertaling ontbreekt', () => {
  const zonder = (k) => EN.filter(([nl]) => nl !== k);
  assert.ok(missing(zonder('Lijstje'), staticTexts(), false).includes('Lijstje'));
  assert.deepStrictEqual(missing(zonder('Lijstje teruggezet'), ['Lijstje teruggezet'], true), ['Lijstje teruggezet']);
  assert.deepStrictEqual(missing(EN, ['Lijstje teruggezet'], true), []);
});

// Zinnen zoals de app ze op het scherm zet (met namen, getallen en datums ingevuld): helemaal Engels.
test('voorbeeldzinnen zoals de app ze toont, helemaal in het Engels', () => {
  const D = I.compile(EN);
  const zinnen = [
    'Back-up van 03/12/2026: 2 lijstjes met 14 producten, 3 eigen prijzen, 1 eigen winkel, je voorkeuren. Dit vervangt wat nu op dit apparaat staat.',
    'Back-up: 1 lijstje met 1 product. 1 onderdeel kon niet gelezen worden en wordt overgeslagen. Dit vervangt wat nu op dit apparaat staat.',
    'Back-up: opgeslagen gegevens. 2 onderdelen konden niet gelezen worden en worden overgeslagen. Dit vervangt wat nu op dit apparaat staat.',
    'Volgende keer: Monday 7 December (3 vaste boodschappen).',
    'Volgende keer: Monday 7 December (1 vaste boodschap).',
    'Geen internet. Eerder gescande producten en bewaarde prijzen werken wel.',
    '€1.20 goedkoper dan alles bij één winkel',
    '★ 3 keuzes zijn gezonder én goedkoper per kg',
    '★ 1 keuze is gezonder én goedkoper per kg',
    'Huismerk tot 48% goedkoper · 4 andere groottes',
    'Op je lijstje van Jumbo gezet',
    'Op je lijstje van Jumbo · €1.20',
    'Deze back-up is leeg of onleesbaar.',
    '(alleen in het Nederlands bekend)',
    'Bekijk of vul aan op Open Food Facts ↗',
    '€0.15 statiegeld · krijg je terug bij inleveren',
    '🔔 €1.20 bij Jumbo, onder je richtprijs €1.50',
    'Geen zekere alternatieven gevonden. 3 producten overgeslagen omdat gegevens ontbreken. Controleer altijd de verpakking.',
    '★ ook goedkoper (€1.20/kg)',
    '1.2 km van je · open tot 21:00',
    'Geen van jouw winkels heeft alles; zo heb je 3 van 5 producten',
    'Geen winkel heeft alles; zo heb je 3 van 5 producten',
    '(3 winkels), dat scheelt €1.20 met de beste enkele winkel.',
    '2 producten zonder prijs zijn niet meegeteld.',
    '€5.00 over je weekbudget van €50.00',
    '4 producten · 1 zonder prijs',
    'Gelezen: €12.30 (met €0.45 statiegeld). Geen totaal op de bon gevonden: controleer de bedragen.',
    '5 producten gelezen (bon van 03/12/2026). Controleer de regels en bedragen.',
    'Kassabon opgeslagen: 3 afgevinkt op je lijstje, 2 extra bij je uitgaven',
    'Bij de kassa komt er €0.45 statiegeld bij, plus €0.15 per blikje bij 2 producten; dat krijg je terug als je ze inlevert.',
    'Bij de kassa komt er statiegeld bij: €0.15 per blikje bij 1 product; dat krijg je terug als je ze inlevert.',
    'Alles in je AH-winkelmandje (alle 4 producten)',
    'Alles in je AH-winkelmandje (1 product)',
    'Alles in je AH-winkelmandje (2 van 3 producten)',
    '2 winkels (Jumbo en Lidl): €12.30, €0.40 duurder',
  ];
  const left = zinnen.map((s) => [s, I.text(s, D)]).filter(([s, r]) => NL.test(r == null ? s : r));
  assert.deepStrictEqual(left, []);
});
