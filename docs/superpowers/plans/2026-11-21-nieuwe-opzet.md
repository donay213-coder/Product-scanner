# Nieuwe opzet Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** De app omzetten naar de goedgekeurde opzet (onderbalk Scannen/Lijstjes/Meer, ingeklapte camera na een scan, geel antwoord, compacte winkelregels, "Bespaar meer").
**Architecture:** Zelfde single-file app (`public/index.html`), blokken verplaatsen met behoud van id's, nieuwe CSS. Gedrag dat verandert krijgt app-tests.
**Spec:** `docs/superpowers/specs/2026-11-21-nieuwe-opzet-design.md`

## Global Constraints
- Alle bestaande id's blijven; alle bestaande app-controles blijven groen (testhulp `addIdx` mag mee met de nieuwe knop).
- Donker en licht via de bestaande `--bg/--card/--ink/--mut/--line/--tag/--red/--ok`-variabelen.
- Knoppen ≥ 44 px; echte `<button>`/`<a>`; icoonknoppen met `aria-label`.

## Review Focus
- Onbekend product: zoekveld op naam moet direct zichtbaar zijn (anders kun je niets).
- "Mijn allergieën instellen" moet naar het tabblad Meer gaan, niet naar een verborgen blok scrollen.
- Een nieuwe scan vanuit de camera terwijl een product open staat: camera moet weer zichtbaar zijn.
- Lijstje van een winkel zonder producten (net gekozen via "+ winkel") moet als knop zichtbaar blijven.
- Toast en meldingsbalken mogen niet achter de onderbalk vallen.

### Task 1: Onderbalk en tabblad Meer
- [ ] Test `test/e2e/layout.e2e.js`: tabMore toont #moreView, verbergt #scanView/#listView, aria-pressed klopt; allergieën-link gaat naar Meer.
- [ ] Bouw: `<nav class="tabbar">` met tabScan/tabList/tabMore; `showTab("more")`; prefsWrap, autoRefresh, diagCard, backupCard, aboutBox naar #moreView.

### Task 2: Scan-scherm en product
- [ ] Test: na lookup #scanBox verborgen en #backBar zichtbaar; #newScan zet terug; nameForm verborgen bij bekend product met prijzen, zichtbaar bij onbekend; #fixName opent het.
- [ ] Bouw: scanBox/backBar, geel antwoord, compacte winkelregels met rond +-knopje (aria-label "Op lijstje X"), bronuitleg ingeklapt, "Bespaar meer", "In de aanbieding?", "Meer opties".

### Task 3: Lijstjes
- [ ] Test: #shopChips toont winkels met producten + huidige; klik kiest winkel; "+ winkel" opent #shopPanel.
- [ ] Bouw: kop met deelknop, winkelknoppen, compacte toevoegrij, mandje en acties.

### Task 4: Opmaak, controle, publiceren
- [ ] Nieuwe CSS; Chrome-schermafbeeldingen licht en donker; alle tests; README; build; push.
