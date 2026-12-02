# Blikjes, flesjes, groottes en varianten apart (kort ontwerp)

Status: goedgekeurd door de gebruiker ("ga maar") op 2026-11-20.

## Waarom
De gebruiker: "Blikjes, flesjes, groottes en verschillen apart sorteren van de producten, omdat die prijzen variëren."
Op echte data (Checkjebon, 19-11-2026) gaat het nu mis: een gescand blikje Coca-Cola 33 cl toont flesjes van 25 cl als goedkoopst en bij twee ketens Coca-Cola Zero; Heineken 6 × 33 cl toont één los blikje bovenaan. Lijstjes, mandje en prijsalarm rekenen met die verkeerde prijzen.

Oorzaak 1: groottes als "250 milliliter", "1 kilo", "33 centiliter", "1,5 liters" worden niet herkend (4,2% van alle producten; bij Spar en Hoogvliet bijna een vijfde). Dan is er geen strafpunt voor een andere grootte.
Oorzaak 2: per keten wordt maar één beste product gekozen; andere smaken (Zero, Cherry) en groottes vallen daar niet expliciet buiten.

## Doelen
- Bovenaan alleen hetzelfde product: zelfde grootte (binnen 3%), geen andere smaak of variant, hoge zekerheid. Open Prices (op barcode) en eigen prijzen horen daar ook.
- Alleen die prijzen gaan naar lijstjes, mandje, prijsalarm, verversen en bestellen.
- Daaronder, ingeklapt: "Andere groottes en verpakkingen" en "Andere smaken en varianten", per groep (bv. "25 cl", "6 × 33 cl", "Zero · 33 cl") met per winkel de prijs en prijs per liter/kilo/stuk, en een knop om die variant te bekijken.
- Zoeken op naam zonder grootte: alles per grootte gegroepeerd.

## Niet-doelen
Geen eigen productdatabase; geen perfecte smaakherkenning (een vaste lijst variantwoorden plus de bestaande zekerheid).

## Aanpak (mijn keuzes)
1. `parseSize` herkent ook milliliter, mililiters, centiliter, kilo, kilogram, grams, grm, liters, en tellingen als zakjes, rollen, "6-pack".
2. Nieuwe functie `findCandidates`: per keten meerdere kandidaten, gescoord zonder grootte-straf, en per kandidaat een klasse:
   `same` (grootte gelijk of zoekvraag zonder grootte niet van toepassing, geen variantverschil, zekerheid hoog), `size` (andere of onbekende grootte, geen variantverschil), `variant` (variantwoord verschilt, of zekerheid middel).
3. `findSame` = per keten de beste `same`; vervangt `findMatches` waar het om "hetzelfde product" gaat (productpagina, verversen, bestellen, prijzen van een maand geleden).
4. `groupOthers` maakt de groepen voor de ingeklapte secties (sleutel: variantlabel + grootte), per winkel goedkoopste, groepen op laagste prijs per eenheid.

## Aan de bouwer overgelaten
Precieze lijst variantwoorden, maximum aantal kandidaten per keten (voorstel 8), teksten.
