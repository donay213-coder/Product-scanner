# Recepten zoeken, het echte product en één bronregel

**Vraag:** een recept opzoeken met alle ingrediënten; zoeken op spekkoek geeft spekkoek en geen spek of koek; bronnen alleen
onderaan de app, of helemaal niet als dat mag.

## Recepten
- Eigen recepten in `public/recepten.json`, pas geladen als het nodig is. Geen receptensite: die hebben geen vrije bron, en zo
  gaat er niets naar buiten en hoeft er geen bron bij.
- `lib/recipe.js`: `find` (gerecht → woorden in de naam → ingrediënt → tikfout), `exact` (voor de regel bovenaan bij
  producten), `scale` (hoeveelheden voor meer of minder mensen, ronde getallen, geen half ei).
- Scherm: Zoeken → Producten | Recepten. Recept → alles op het lijstje (als tekst), of "Kies producten met prijs", dat het
  bestaande blok Recept naar lijstje invult. Onbekend recept: zelf plakken, of een zoeklink.
- Niet: recepten van internet ophalen, een weekmenu, recepten nakijken op allergieën (dat staat er eerlijk bij).

## Het echte product
- `lib/real.js`: een product hoort bij de zoekvraag als het dat ding zelf is. De rest staat ingeklapt eronder, niet weg.
- Nagekeken met echte antwoorden op ruim 200 zoekwoorden.

## Bronnen
- Weglaten mag niet (voorwaarden van KoopWizer, PrijsProfeet en Open Food Facts). Dus één regel onderaan elk scherm; nergens
  anders meer, behalve de licentielijst en de privacytekst bij Meer, de technische test en de melding op de telefoon.
