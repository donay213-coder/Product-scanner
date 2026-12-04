# Opgeruimd uiterlijk Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** De app oogt opgeruimd (voorbeeld A) met prijsbalkjes (C), zonder dat er iets anders gaat werken.

**Architecture:** Eén CSS-blok "Opgeruimd 4-12-2026" aan het eind van de stijl in `public/index.html` voor de gedeelde bouwstenen,
plus gerichte wijzigingen in de opmaak van productscherm (`priceRow`, de uitklappers), lijstje (`liHtml`, `listHtml`) en Meer (opmaak).
Eén nieuwe regel in `lib/match.js`. Ids blijven gelijk.

**Tech Stack:** vanilla JS in één HTML-bestand, `node:test`, e2e-harnas `test/e2e/*.e2e.js`, Chrome (CDP) voor schermafbeeldingen.

**Spec:** `docs/superpowers/specs/2026-12-04-opgeruimd-design.md`

## Global Constraints
- Kleuren alleen via de bestaande variabelen (`--bg --card --ink --mut --line --tag --red --ok`); geen nieuwe lettertypes.
- Raakvlak van elke knop minstens 44 px.
- Elke nieuwe Nederlandse tekst staat in `lib/i18n-en.js`; `test/i18n-coverage.test.js` moet slagen.
- Bestaande ids en `data-act`-waarden blijven; alle bestaande tests blijven slagen (aanpassen alleen waar de spec het gedrag wijzigt).

## Review Focus
- Productnaam onbekend (alleen barcode): "Gevonden als" moet dan wél blijven → test in Task 2.
- Eén winkel of alle prijzen gelijk: geen deling door nul in de balkjes, geen balkje → test in Task 2.
- Prijs in een andere munt (bv. CHF bij buurlanden/Open Prices): geen balkje → test in Task 2.
- Product zonder prijs op het lijstje: "prijs onbekend" blijft zichtbaar → test in Task 3.
- Een geopend product (aantal/weghalen) blijft open na + of − → test in Task 3.

---

### Task 1: Gedeelde bouwstenen (CSS)
**Files:** Modify `public/index.html` (einde van `<style>`).
- [ ] Voeg het blok toe: knoppen `button,.btn` rand `var(--line)` (hoofdknoppen `.pri`, `.abtn`, `.scanbtn` ongewijzigd); `.linkbtn` zonder onderstreping, `font-weight:600`;
  schakelaar voor `input[type=checkbox]` binnen `.pl` (51×31, `appearance:none`, aan = `--ink` met `--tag`-bolletje); één pijltje voor `details>summary` van `.fold`, `.oth`, `.restli`, `.srow`.
- [ ] `npm test` en alle e2e: alles groen. Schermafbeeldingen scan/zoeken (licht en donker).
- [ ] Commit.

### Task 2: Productscherm
**Files:** Modify `lib/match.js`, `public/index.html` (`priceRow` ±r.1280, uitklappers r.336–368); Test `test/match.test.js`, `test/e2e/bars.e2e.js` (nieuw).
**Interfaces:** Produces `Match.differs(name: string, matched: string) -> boolean`: true als een woord (≥2 letters, geen maat/getal) van `name` niet (als deel) in `matched` voorkomt; `false` bij lege `name`.
- [ ] Test `differs`: `('Hagelslag puur','De Ruijter Hagelslag Puur 400g')` → false; `('Hagelslag puur','Hagelslag melk')` → true; `('','x')` → false; `('8712345678906','Pindakaas')` → true (alleen barcode bekend).
- [ ] Rood zien, `differs` maken, groen.
- [ ] e2e `bars.e2e.js`: vier EUR-prijzen 3,39/3,69/3,75/4,19 → de goedkoopste heeft `pbar best`, de duurste `width:100%`, de tweede `width:38%` (afgerond); één winkel → geen `pbar`; alle prijzen gelijk → geen balkje met breedte > 0; "Gevonden als" alleen bij een rij met een andere naam.
- [ ] Rood, dan in `priceRow`: balkje `<span class="pbar[ best]"><i style="width:N%"></i></span>` voor EUR-rijen als er ≥2 EUR-prijzen zijn en het verschil max > 0 (N = round(verschil/max·100), minimaal 4; goedkoopste: klasse `best`, geen breedte); "Gevonden als" alleen als `Match.differs(p.name||'', x.matchedName)` of `x.confidence==='middel'`; `.addi` zonder rand.
- [ ] Uitklappers `saveBox, foodBox, pvBox, promoCard` en "Meer opties" in `<div class="card fgroup">`, zonder `card`-klasse op de details (regels met lijn ertussen).
- [ ] Alle tests groen; schermafbeelding productscherm NL/EN, licht/donker. Commit.

### Task 3: Lijstje
**Files:** Modify `public/index.html` (`liHtml` r.2510, `listHtml`, klikafhandeling r.~2870, `.recbar`); Test `test/e2e/listtidy.e2e.js` (nieuw).
**Interfaces:** Consumes `histOpen`, `alarmEdit`. Produces `liOpen: Set<string>` en `data-act="edit"`.
- [ ] e2e: product met 1 stuk en prijs → `.sub` heeft `hidden`; met 2 stuks → zichtbaar; zonder prijs → zichtbaar met "prijs onbekend";
  `data-act=edit` → `.liedit` zichtbaar met −/+/weghalen; na `inc` nog open; afgevinkt product → binnen `details.donefold` met "1 gekocht".
- [ ] Rood, dan bouwen: naam als knop `nmb` (data-act edit, aria-expanded), "2×" achter de naam bij meer stuks, `.sub` alleen zichtbaar als qty>1, prijs onbekend of een melding;
  aantal, weghalen, afdeling, 🔔 en Prijsverloop in `.liedit` (open bij `liOpen`, `histOpen` of `alarmEdit`); rechts alleen het regelbedrag.
  Niet per afdeling: afgevinkte onderaan in `<details class="donefold"><summary>N gekocht</summary>`.
- [ ] Recept/Kassabon: `.recbar` knoppen als kleine pillen.
- [ ] Alle tests groen; schermafbeelding lijstje. Commit.

### Task 4: Meer
**Files:** Modify `public/index.html` (Meer r.470–575, `renderCountry`, langPick, budget, favEvery); Test `test/e2e/moretidy.e2e.js` (nieuw).
- [ ] e2e: rij Taal toont "Nederlands", Land "Nederland", Weekbudget "Geen" en na invullen 80 "€ 80,00", Vaste boodschappen "Nooit" en na "Elke week"/zaterdag "Elke week, zaterdag"; schakelaars `scanSound`/`autoRefresh` werken nog.
- [ ] Rood, dan: groepen `.sgroup` met kopjes Instellingen / Hulp / Je gegevens; elke instelling een `<details class="srow" id=…>` met `<summary><span>Label</span><span class="sval" id="…Val"></span></summary>` en de huidige inhoud erin;
  geluid/verversen als `.srow` met schakelaar; "Uitleg bekijken" als rij-knop; waarden bijwerken in de bestaande render-functies.
- [ ] Alle tests groen; schermafbeelding Meer NL/EN. Commit.

### Task 5: Afronden
- [ ] Nieuwe teksten in `lib/i18n-en.js`; `npm test`, alle e2e, Engelse crawler (`/tmp/cdp-i18n.js`).
- [ ] Schermafbeeldingen nu ↔ nieuw (product, lijstje, Meer; licht en donker); README-regel; push; CI groen.
