// Vandaag goedkoop: bovenaan Recepten staan gerechten waarvan de ingrediënten nu in de aanbieding zijn; in het recept staat de aanbieding bij het ingrediënt.
const setup = require('./harness'), B = 'https://server.example/';
const BOOK = require('../../public/recepten.json'), Dinner = require('../../lib/dinner');
const x = (r, n, q, p, o, b) => ({ r, n, b, q, p, o, d: [], t: 'limited', f: '2020-01-01', u: '2099-01-03', url: 'https://www.winkel.nl/x' });
const PP = { rundergehakt: [x('lidl', 'Rundergehakt', '500 g', 3.99, 5.99), x('ah', 'Gehaktballetjes', '300 g', 1.99, 3.99)], 'geraspte kaas': [x('lidl', 'Geraspte kaas', '150 g', 0.99, 1.99)], zalmfilet: [x('jumbo', 'Jumbo Zalmfilet', '500 g', 5.49, 8.99, 'Jumbo')],
  kipfilet: [x('plus', 'Kipfilet', '500 g', 3.99, 5.99), x('ah', 'Gerookte kipfilet', '400 g', 0.99, 5.99)] };
const app = ({ ls = {}, down = false, slow = 0, pp = PP } = {}) => setup({ ls, extra: { BOL_BASE: B, AbortSignal: { timeout: () => undefined } },
  routes: (u, r) => {
    if (u === 'recepten.json') return r(BOOK);
    if (!u.startsWith(B + 'acties')) return null;
    if (down) throw new Error('geen internet');
    const a = () => r({ items: pp[new URL(u).searchParams.get('q')] || [], source: 'PrijsProfeet', link: 'https://www.prijsprofeet.nl' });
    return slow ? new Promise((k) => setTimeout(() => k(a()), slow)) : a();
  } });
(async () => {
  let t = app({ slow: 15 }); const { ok } = t; await t.wait(60);
  const raw = () => t.mk('bookOut').innerHTML, out = () => t.strip(raw()).replace(/\u00a0/g, ' '), asked = () => t.calls.filter((u) => u.startsWith(B + 'acties')).length;
  const names = () => [...raw().split('Alle recepten')[0].matchAll(/data-bk="([^"]*)"/g)].map((m) => m[1].replace(/&#39;/g, "'"));
  ok(t.mk('zmDayV').hidden === false && asked() === 0, 'op het eerste scherm staat het bij Recepten, zonder iets op te vragen');
  t.click('zmRec'); await t.wait(30);
  ok(/Vandaag goedkoop.*Aanbiedingen zoeken…/.test(out()) && /Alle recepten/.test(out()), 'meteen het scherm, met een regel dat hij zoekt');
  await t.wait(300);
  ok(asked() === Dinner.ASK.length, 'één keer de vaste woorden: ' + asked());
  const a = names();
  ok(a.length === 3 && /Vandaag goedkoop door de aanbiedingen/.test(out()), 'drie gerechten: ' + a);
  ok(/Kies je eigen winkels Alle recepten/.test(out()), 'nog geen winkels gekozen: een regel om dat te doen');
  ok(/Zalmfilet 500 g € 5,49 Bij Jumbo · \d+ min/.test(out()) && /Gehakt 500 g € 3,99( · geraspte kaas 150 g € 0,99)? Bij Lidl/.test(out()) && /Kipfilet 500 g € 3,99 Bij Plus/.test(out()), 'met prijs en winkel: ' + out().slice(0, 300));
  const g = a.find((n) => BOOK.find((r) => r.n === n).i.some((i) => /gehakt/.test(i)));
  t.click('bookOut', { bk: g }); await t.wait(20);
  ok(/gehakt Aanbieding bij Lidl: € 3,99 · Rundergehakt 500 g/.test(out()) && (out().match(/Aanbieding bij/g) || []).length <= 2, 'in het recept staat de aanbieding bij het gehakt: ' + out().slice(0, 300));
  t.click('bookOut', { bkadd: '1' }); await t.wait(20);
  ok(/Op je lijstje gezet ✓/.test(out()) && !/undefined/.test(out()), 'op het lijstje zetten werkt zoals altijd');
  t.click('bookOut', { bkback: '1' }); await t.wait(20);
  ok(names().join() === a.join(), 'terug: dezelfde drie');
  t.mk('zoekInput').value = 'lasagne'; t.fire('zoekInput', 'input'); await t.wait(200);
  ok(!/Vandaag goedkoop/.test(out()), 'zoek je zelf, dan staat het niet in de weg');
  t.mk('zoekInput').value = ''; const n = asked(); t.click('tabScan'); t.click('zmRec'); await t.wait(60);
  ok(asked() === n && names().join() === a.join(), 'later vandaag: niets opnieuw gevraagd, zelfde gerechten');

  t = app({ ls: { myShops: '["Jumbo"]' } }); await t.wait(60); t.click('zmRec'); await t.wait(200);
  ok(names().length === 1 && /Bij Jumbo/.test(out()) && !/Lidl|Kies je eigen/.test(out()), 'met Mijn winkels: alleen die: ' + names());
  t = app(); await t.wait(60); t.click('zmRec'); await t.wait(200); t.click('bookOut', { daymine: '1' }); ok(t.mk('pgMine').hidden === false && t.mk('moreView').hidden === false, 'die regel opent Mijn winkels');
  t = app({ ls: { prefs: '{"vegetarian":true}' } }); await t.wait(60); t.click('zmRec'); await t.wait(200);
  ok(names().length === 0 && !/Vandaag goedkoop/.test(out()) && /Alle recepten/.test(out()), 'vegetarisch en alleen vlees in de aanbieding: dan staat er niets');
  t = app({ ls: { prefs: '{"vegan":true}' } }); await t.wait(60); ok(t.mk('zmDayV').hidden === true, 'veganistisch weten we niet van de recepten'); t.click('zmRec'); await t.wait(200);
  ok(asked() === 0 && /Alle recepten/.test(out()), 'dan vraagt hij ook niets');
  t = app({ ls: { country: '"de"' } }); await t.wait(60); t.click('zmRec'); await t.wait(100); ok(asked() === 0 && !/Vandaag goedkoop/.test(out()), 'niet in Duitsland');
  t = app({ down: true }); await t.wait(60); t.click('zmRec'); await t.wait(200);
  ok(!/Vandaag goedkoop|zoeken…/.test(out()) && /Alle recepten/.test(out()) && asked() <= 4, 'geen verbinding: gewoon de recepten, en hij blijft niet proberen: ' + asked());
  t = app({ ls: { lang: '"en"' } }); await t.wait(60); t.click('zmRec'); await t.wait(200);
  ok(/€ ?3[.,]99/.test(out()), 'Engels: ' + out().slice(0, 200));
})().catch((e) => { console.error(e); process.exitCode = 1; });
