# Winkel zoeken bij Lijstjes – plan

**Goal:** zoekveld voor winkels bij Lijstjes; nieuwe winkel → producten uit open bronnen ophalen en tonen.
**Spec:** docs/superpowers/specs/2026-12-04-winkel-zoeken-design.md
**Uitvoering:** native (in deze sessie), TDD.

## Review focus
- Zoekterm met accent of hoofdletters ("lidl", "Hema", "Etos") vindt de bekende winkel; geen dubbele winkel aangemaakt.
- Open Prices onbereikbaar: de winkel wordt toch toegevoegd, melding "Open Prices niet bereikbaar", geen hangende laadtekst.
- `osm_name__like` geeft ook vestigingen met andere namen ("Satisfaction" bij "Action"): die tellen niet mee.
- Prijzen in een andere munt, categorieprijzen zonder product of zonder naam: overslaan.
- HTML in productnamen uit Open Prices wordt ge-escaped.

### Task 1: lib/shopfind.js (+ test/shopfind.test.js)
`norm(s)`, `matchShops(q, names, max=8) -> {hits, exact}`, `sameShop(name, q)`,
`pickLocations(items, q, {prefer, max=5})`, `fromPrices(items) -> [{name,price,ean,date,place,country,promo,img,src:'Open Prices'}]`,
`fromCatalog(cat, shop)`, `fromFolders(list, shop)`, `merge(groups, max=200)`.
Toevoegen aan build-static.py (na folders.js).

### Task 2: app (public/index.html) (+ test/e2e/shopsearch.e2e.js)
Zoekformulier bovenaan #shopPanel (#shopName, #shopHits), kaart #shopFound boven het lijstje, `findForShop(shop)`,
privacyregel, README-regel.
