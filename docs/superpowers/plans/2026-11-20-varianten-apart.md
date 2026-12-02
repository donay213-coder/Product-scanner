# Varianten apart — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Op de productpagina bovenaan alleen hetzelfde product; andere groottes/verpakkingen en andere smaken/varianten apart en ingeklapt; lijstjes, mandje, verversen, bestellen en "een maand geleden" rekenen alleen met hetzelfde product.

**Architecture:** Pure functies in `lib/match.js` (grootte herkennen, kandidaten per keten classificeren, groeperen); `public/index.html` gebruikt ze in `viaBrowser`, `render`, bestellen en oude prijzen.

**Tech Stack:** vanilla JS (UMD-libs), node:test, vm-harness voor app-tests.

**Spec:** `docs/superpowers/specs/2026-11-20-varianten-apart-design.md`

## Global Constraints
- Zelfde grootte = binnen 3% (bestaande `sizeCompare`).
- Alleen `same` met zekerheid `hoog` gaat naar lijstjes/mandje/prijsalarm/bestellen.
- Ingeklapte secties heten exact "Andere groottes en verpakkingen" en "Andere smaken en varianten".
- Geen nieuwe externe verzoeken.

## Review Focus
- Zoekvraag zonder grootte ("pindakaas"): geen "zelfde"-rijen, alles per grootte; de pagina mag niet leeg of kapot zijn.
- Product zonder herkende grootte in de data (Lidl "Coca-Cola", grootte leeg): valt onder "grootte onbekend", niet onder hetzelfde product.
- Huismerken (AH Cola) blijven buiten beide secties (merkstraf blijft).
- Halfvolle vs volle melk: andere variant, niet hetzelfde product.
- Bestaande lijstjes en tests (pindakaas 650 g, halfvolle melk 1 l) blijven dezelfde prijzen geven.

---

### Task 1: Groottes herkennen
**Files:** Modify `lib/match.js` (UNIT, COUNT, toBase); Test `test/match.test.js`
**Interfaces:** Produces `parseSize(s) -> {unit:'ml'|'g'|'st', amount} | null` (zelfde vorm als nu).
- [ ] Test `groottes: milliliter, centiliter, kilo, kilogram, liters, grm, zakjes, rollen, 6-pack`: `parseSize('250 milliliter')` → `{unit:'ml',amount:250}`; `'56 mililiters'`→ml 56; `'33 centiliter'`→ml 330; `'1 kilo'`→g 1000; `'1,5 kilogram'`→g 1500; `'2 kgrams'`→g 2000; `'500 grm'`→g 500; `'250 grams'`→g 250; `'1,5 liters'`→ml 1500; `'20 zakjes'`→st 20; `'6 rollen'`→st 6; `'6-pack'`→st 6; bestaande vormen ongewijzigd.
- [ ] Rood zien, implementeren (langere eenheden eerst in de alternatie), groen, commit.

### Task 2: Kandidaten classificeren en groeperen
**Files:** Modify `lib/match.js`; Test `test/match.test.js`
**Interfaces:** Produces
- `findCandidates(chains, q, {min=0.6, perChain=8}) -> Candidate[]`, Candidate = findMatches-rij + `cls: 'same'|'size'|'variant'`, `variant: string[]`, `sizeLabel: string`.
- `findSame(chains, q) -> Match[]` (vorm van `findMatches`, per keten beste `same`, op prijs).
- `findSameRaw(raw, q) -> Match[]` (als `findMatchesRaw`).
- `groupOthers(cands) -> {size: Group[], variant: Group[]}`, Group = `{label, name, q, offers:[{chain, price, unit, name, size}]}`; per keten goedkoopste; groepen op laagste prijs per eenheid.
- `sizeLabel(item) -> string` ("33 cl", "250 ml", "1,5 l", "6 × 33 cl", "350 g", "1,5 kg", "6 stuks", "grootte onbekend").
Regels: basisscore op tokens zonder variantwoorden en zonder groottestraf; variantwoorden die in vraag of product verschillen → `variant`; anders vraag met grootte en grootte niet `same` → `size`; anders zekerheid (met grootte) `hoog` → `same`, `middel` → `variant` ("mogelijk andere variant"). Vraag zonder grootte: niet-varianten → `size`.
- [ ] Tests met de Coca-Cola-set (Plus 0,89 en Jumbo 0,95 same; Hoogvliet 25 cl → size "25 cl"; Jumbo 6 × 330 ml → size "6 × 33 cl"; Dirk Zero → variant "Zero · 33 cl"; AH Cola → afwezig), melk-set (Volle → variant), zonder-grootte-set ("coca cola" → geen same).
- [ ] Rood, implementeren, groen, commit.

### Task 3: Productpagina
**Files:** Modify `public/index.html` (viaBrowser, render, CSS, HTML `#others`); Test `test/e2e/variants.e2e.js`
**Interfaces:** Consumes Task 2. `viaBrowser` geeft `others: {size, variant}`; `prices`/`current.rows` alleen `same` + Open Prices + eigen prijzen.
- [ ] App-test: Coca-Cola-scan toont bovenaan alleen Plus/Jumbo; secties ingeklapt met aantallen; "Bekijk" zoekt die variant; lijstje krijgt alleen same-prijzen (pm); "coca cola" zonder grootte toont melding en open groottes.
- [ ] Rood, implementeren, groen, alle app-tests, commit.

### Task 4: Overal hetzelfde product
**Files:** Modify `public/index.html` (bestellen `findLink`, `showOld`, `oldLine`).
- [ ] `findLink` en oude prijzen via `findSame`/`findSameRaw`; bestaande tests groen; controle op echte data; commit.

### Task 5: Controleren en publiceren
- [ ] Echte data (Coca-Cola, Heineken, melk, pindakaas), Chrome-schermafbeelding, alle tests, push.
