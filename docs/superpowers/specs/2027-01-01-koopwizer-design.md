# Verse supermarktprijzen (KoopWizer), eerlijke datums en de juiste verpakking

Goedgekeurd door de gebruiker op 1-1-2027 ("Ja maak dit alle drie en zet online").

## Waarom
Checkjebon is sinds 12-12-2026 niet bijgewerkt en bij sommige winkels al veel langer niet. De app toonde de dag van downloaden
als "bijgewerkt". Daarnaast werden 6 flesjes van 250 ml en één fles van 1,5 liter als hetzelfde product gezien.

## Wat
1. **KoopWizer eerst.** Per opgezocht product of zoekwoord vraagt de telefoon één keer de openbare KoopWizer-API
   (`/api/v1/products/search`, geen sleutel, CORS open). De prijzen komen bovenop de Checkjebon-gegevens; Checkjebon blijft voor
   winkels en producten die KoopWizer niet heeft (Plus, SPAR, Lidl). Antwoordt KoopWizer niet binnen 4 seconden of zit de limiet
   vol, dan werkt alles zoals voorheen.
2. **Echte datum.** Elke prijs heeft een datum: bij KoopWizer de dag waarop die prijs gezien is, bij Checkjebon de dag waarop de
   prijzen van díe winkel voor het laatst veranderd zijn. Ouder dan 7 dagen: "prijs van 12 dec 2026, kan oud zijn".
3. **Verpakking.** Bij dranken telt het aantal flesjes of blikjes mee, ook bij zoeken op naam.

## Keuzes
- *Aanpak:* (a) rechtstreeks vanaf de telefoon, (b) via onze eigen server, (c) 's nachts alles kopiëren. Gekozen: a. Iedere telefoon
  heeft zijn eigen limiet (60 per minuut), er is niets extra te beheren, en c mag niet volgens de voorwaarden.
- Per vraag alleen wat nodig is; antwoorden blijven op de telefoon (hooguit 7 dagen, 1500 producten). Niet tijdens het typen, wel na Zoek.
- Koppelen: eerst op het artikelnummer van de winkel in de link (AH, Jumbo, Dirk, Vomar, Poiesz), anders als nieuw product in die
  winkel, met dezelfde strenge regels (merk, naam, variant, grootte). Bij twee keer hetzelfde product in één winkel wint de verse prijs.
- KoopWizer geeft geen apart veld voor de grootte: die komt uit de naam of uit de link van een van de winkels.
- Prijzen die KoopWizer langer dan 30 dagen geleden zag, voegen we niet toe; ze mogen alleen een nog oudere Checkjebon-prijs vervangen.
- Datum per winkel: `tools/datums/build.js` in de dagelijkse taak `catalogus.yml` schrijft `supermarkten.json` op de tak `catalogus`.
- Bron staat onder de prijzen met een link naar de KoopWizer-pagina; privacytekst en bronnenlijst noemen KoopWizer.

## Niet
- Niet alle prijzen van KoopWizer downloaden, geen prijsgeschiedenis, geen eigen KoopWizer-sleutel.
