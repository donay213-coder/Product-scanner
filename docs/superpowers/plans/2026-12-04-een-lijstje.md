# Eén lijstje Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Eén boodschappenlijstje; daarna kies je de winkel (of verdeel je), in plaats van een lijstje per winkel.

**Architecture:** De opslag `lists` per winkel blijft, met een extra vak `""` (nog zonder winkel). Een nieuwe module
`lib/onelist.js` rekent de stand uit (geen/één/verdeeld), waar een nieuw product heen gaat en de "vanaf"-prijs.
`public/index.html` toont alle vakken als één lijstje en maakt van het adviesblok het keuzescherm.

**Tech Stack:** vanilla JS, node:test, e2e-harnas, Chrome (CDP).

**Spec:** `docs/superpowers/specs/2026-12-04-een-lijstje-design.md`

## Global Constraints
- Vak zonder winkel heet `""` (constante `OneList.LOOSE`); het telt nooit als winkel (niet in winkelkeuzes, bestellen, keuzelijsten).
- Ids en `data-act`-waarden blijven waar het kan; nieuwe Nederlandse teksten in `lib/i18n-en.js` (bewaker moet slagen).
- Opgeruimde stijl van 4-12-2026; knoppen ≥44 px.

## Review Focus
- Een oud lijstje met producten bij twee winkels → stand "verdeeld", niets verdwijnt → test Task 2.
- Product dat de gekozen winkel niet heeft → blijft staan met "Niet bij X gevonden · bij Y" → test Task 3.
- Leeg lijstje → geen keuzescherm, wel de uitleg → test Task 2.
- Product zonder enige prijs → "prijs onbekend", telt niet mee → test Task 2.
- Bestellen met producten zonder winkel → geen lege winkelnaam in de keuzes → test Task 4.

---

### Task 1: lib/onelist.js
**Files:** Create `lib/onelist.js`; Test `test/onelist.test.js`; Modify `build-static.py` (lib-lijst, vóór `order`).
**Produces:**
- `LOOSE = ''`
- `state(lists) -> {mode: 'none'|'one'|'split', shops: string[], loose: number, n: number}`: shops = vakken ≠ "" met ≥1 product (op aantal, dan naam); mode none als geen shops, one als 1 shop en loose 0, anders split.
- `target(lists) -> string`: mode one → die winkel, anders `""`.
- `fromPrice(item) -> number|null`: laagste prijs in `item.pm` (>0), anders `item.price`, anders null.
- `elsewhere(item, shop) -> {shop, price}|null`: goedkoopste andere winkel in `pm`.
- [ ] Tests: state voor `{}`, `{"":[a]}`, `{Jumbo:[a]}`, `{Jumbo:[a],"":[b]}`, `{Jumbo:[a],Lidl:[b]}`, lege vakken tellen niet; target; fromPrice met en zonder pm; elsewhere zonder andere winkel → null.
- [ ] Rood, bouwen, groen; commit.

### Task 2: Het lijstje als één lijstje
**Files:** `public/index.html` (renderLists, liHtml, listHtml, klik- en invoerhandlers, delen, leegmaken); Test `test/e2e/onelist.e2e.js`.
- [ ] e2e: `{Jumbo:[melk],Lidl:[brood]}` → beide producten zichtbaar, stand verdeeld met kopjes "Bij Jumbo" en "Bij Lidl"; `{"":[melk]}` met pm → "vanaf € 1,09" en "Nog geen winkel gekozen"; nieuw product via invoerveld bij stand één winkel → in dat vak, bij geen winkel → in `""`; afvinken/weghalen werkt voor een product in elk vak; leeg lijstje → uitleg; product zonder prijs → "prijs onbekend".
- [ ] Rood, bouwen: kop `#listPickHead` (geen winkel / Je haalt het bij X · Wijzig / Verdeeld …), items over alle vakken (secties bij verdeeld), `findIt(id)`, invoer naar `OneList.target`, gekocht/leegmaken/delen over alle vakken; winkelchips en keuzelijst weg (ids blijven verborgen bestaan); groen; alle tests; commit.

### Task 3: Keuzescherm "Waar haal je het?"
**Files:** `public/index.html` (renderBasket → keuzescherm in `#basket`, `moveAll`, winkel zoeken); Test `test/e2e/onelist.e2e.js` (uitbreiden).
- [ ] e2e: goedkoopste keuze bovenaan; rijen per winkel met totaal; tik `moveall` Lidl → alle producten in vak Lidl, pindakaas zonder prijs met "Niet bij Lidl gevonden · bij Dirk € 4,59"; tik `split` → verdeeld; Terugzetten werkt.
- [ ] Rood, bouwen: keuzescherm in de stijl van het bord (gele beste keuze, "Alles bij één winkel" met balkjes, "Niet alles in de winkel", "Andere winkel zoeken"); `moveAll` verplaatst álles; geel blok "Waar haal je het?" met "Kies je winkel" bij geen/verdeeld; groen; commit.

### Task 4: Toevoegen en bestellen
**Files:** `public/index.html` (productknop, vaste boodschappen, recept, achter elkaar scannen, kassabon), `lib/order.js`; Tests: bestaande e2e bijwerken, `test/order.test.js`.
- [ ] Test: `Order.choices({"":[x],Jumbo:[y]})` geeft geen keuze met winkel `""`; productknop "Op je lijstje" zet in `OneList.target` (geen winkel → `""` met alle prijzen).
- [ ] Rood, bouwen, groen; alle tests; commit.

### Task 5: Afronden
- [ ] Vertalingen, alle tests, Engelse crawler, schermafbeeldingen (geen/één/verdeeld, NL/EN, licht/donker), README, push, CI.
