# Verder zoeken Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Na een zoekopdracht terug naar dezelfde resultaten ("‹ N resultaten") en meteen iets nieuws zoeken vanaf het productscherm.

**Architecture:** De zoekbalk van het scanscherm staat boven `#scanBox` en blijft zichtbaar op het productscherm. Eén toestand `backTo`
(`{kind:"scan"|"zoek", q, html, n, attr, val}`) wordt gezet bij een tik op een resultaat en door `lookup(code,q,back)` bewaard of gewist.

**Tech Stack:** vanilla JS in `public/index.html`, e2e-harnas `test/e2e/*.e2e.js`, `node:test`, Chromium voor schermafbeeldingen.

**Spec:** `docs/superpowers/specs/2026-12-04-verder-zoeken-design.md`

## Global Constraints
- Ids `eanForm`, `eanInput`, `searchOut`, `scanBox`, `backBar`, `newScan`, `result` blijven; `searchAgain` vervalt.
- Elke nieuwe Nederlandse tekst in `lib/i18n-en.js`; `test/i18n-coverage.test.js` slaagt.
- Raakvlakken ≥ 44 px; alleen bestaande kleurvariabelen.

## Review Focus
- Een barcode typen in het veld op het productscherm opent dat product (geen zoeklijst) en wist `backTo` → test in Task 1.
- Terug naar resultaten na doorklikken naar een variant ("Bekijk") → nog steeds de oorspronkelijke lijst → test in Task 2.
- Een resultaat zonder prijs/zonder foto (Open Food Facts-rij, `data-code`) wordt ook gemarkeerd → test in Task 2.
- Leeg veld met kruisje terwijl de zwevende lijst open is → lijst weg, product zichtbaar → test in Task 3.
- Achter elkaar scannen blijft werken met de balk boven de camera → bestaande tests (usability, batch) moeten slagen.

---

### Task 1: Zoekbalk op het productscherm, "‹ Scannen" (scherm 4)
**Files:** Modify `public/index.html` (markup r.365–400, `lookup` r.1056, `newScan` r.3187); Test `test/e2e/verderzoeken.e2e.js` (nieuw), `test/e2e/layout.e2e.js` (label).
**Produces:** `backTo` (module-let, `null` of object), `lookup(code, q, back)` met `back`: `undefined` → `backTo=null`, `true` → houden, object → zetten.
- [ ] Test: html: `id="eanForm"` vóór `<section id="scanBox">`; geen `id="searchAgain"`; na `scan(code)`: `eanInput.value === ''`, `eanInput.placeholder === 'Zoek een ander product'`, `backBar` zichtbaar, `newScan` niet hidden, tekst "Scannen"; na `click('newScan')`: placeholder weer "Zoek product of barcode". Kruisje `eanClear`: zichtbaar als er tekst staat, klik → veld leeg, `searchOut` leeg.
- [ ] Rood. Bouwen: markup verplaatsen, `#eanClear` in het formulier, `#backRes` naast `#newScan` in `#backBar`, `searchAgain` weg; placeholder wisselen in `lookup`/`newScan`; `scanView.dataset.mode="prod"|""`. Groen; alle tests; commit.

### Task 2: Terug naar de resultaten (scherm 1 → 2)
**Files:** Modify `public/index.html` (`searchOut`-klik r.3202, `zoekOut`-klik r.2140, `drawWorld`, liveSearch/fullSearch via `setOut(h)`); Test `verderzoeken.e2e.js`.
**Consumes:** `backTo`, `lookup(...,back)`. **Produces:** `setOut(html)`, `markSeen(html, attr, val) -> html`, `backToResults()`.
- [ ] Test: typ "pinda", tik `{sq:…}` → `backRes` zichtbaar met "‹ N resultaten" (N = aantal `class="sr wt` in de lijst), veld "pinda"; `click('backRes')` → `result` hidden, `scanBox` zichtbaar, `searchOut` bevat dezelfde lijst met precies één `seen` en "net bekeken" bij dat product, veld "pinda". Na "Bekijk" (`others` `data-oq`) blijft `backRes`. Na een scan: `backRes` hidden. Tabblad Zoeken: tik resultaat → `backRes`; klik → `zoekView` zichtbaar, `zoekOut` met `seen`.
- [ ] Rood, bouwen, groen; alle tests; commit.

### Task 3: Typen op het productscherm (scherm 3)
**Files:** Modify `public/index.html` (CSS, `liveSearch`); Test `verderzoeken.e2e.js`.
- [ ] Test: op het productscherm `type('hagel')` → `searchOut` heeft resultaten en `result` blijft zichtbaar; tik een resultaat → nieuw product, `backRes` "‹ N resultaten" voor "hagel", veld "hagel"; kruisje terwijl de lijst open is → lijst leeg, `result` zichtbaar.
- [ ] Rood; CSS: `#scanView[data-mode="prod"] #searchOut:not(:empty)` zwevend (absoluut onder het veld, kaart, schaduw, max-hoogte met scroll); groen; commit.

### Task 4: Afronden
- [ ] Vertalingen, "Nieuw in de app" (Verder zoeken), README; `npm test` + alle e2e; schermafbeeldingen (licht/donker, NL/EN) van scherm 1–4; push; CI groen.
