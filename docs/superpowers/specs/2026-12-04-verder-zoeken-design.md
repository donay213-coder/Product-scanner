# Verder zoeken na een zoekopdracht

## Waarom
Na een zoekopdracht wil de gebruiker makkelijk verder zoeken. Nu wissen "Nieuwe scan" en het vergrootglas op het productscherm
het zoekwoord en de resultaten, en wie via het tabblad Zoeken kwam ziet niet dat de lijst daar nog staat.
Voorbeelden op het ontwerpbord, pagina "Verder zoeken" (https://claude.ai/artifact/4Asg4EomwEU3mxPcaXA5oK#page-zoeken).
Gekozen: opties 1 en 2 samen; "Doe 2 3 en 4 nu" (scherm 2–4, scherm 1 is daar de basis van).

## Doel
- Scherm 1/2: op het productscherm na een zoekopdracht een knop "‹ N resultaten" die terugbrengt naar dezelfde lijst, met het
  zoekwoord nog in het veld en het net bekeken product gemarkeerd ("net bekeken"). Zo voor de zoekbalk op het scanscherm én voor het tabblad Zoeken.
- Scherm 3: het zoekveld staat ook op het productscherm, met het zoekwoord erin. Typen toont meteen resultaten over het product heen;
  een tik opent dat product (en "‹ N resultaten" gaat dan over die nieuwe zoekopdracht). Een kruisje maakt het veld leeg.
- Scherm 4: na een scan staat het veld er leeg ("Zoek een ander product") en heet de knop "‹ Scannen".

## Niet
- Geen nieuwe zoekbronnen, geen andere resultaten; de lijst komt terug zoals hij was (niet opnieuw gezocht).
- Het tabblad Zoeken zelf verandert niet.

## Benaderingen
1. Alleen een terugknop (optie 1). Lost "lijst kwijt" op, niet "snel iets nieuws zoeken".
2. Alleen een zoekveld op het productscherm (optie 2). Snel iets nieuws, maar de vorige lijst is weg.
3. **Gekozen: beide.** De bestaande zoekbalk van het scanscherm blijft zichtbaar op het productscherm (zelfde veld, zelfde live zoeken),
   plus een terugknop die de bewaarde lijst terugzet.

## Hoe
- De zoekbalk (`#eanForm`, `#searchOut`) staat niet meer in `#scanBox` maar erboven; `#scanBox` (camera) klapt in op het productscherm, de balk blijft.
- Opgeslagen bij een tik op een resultaat: waar het vandaan kwam (scanscherm of tabblad Zoeken), het zoekwoord, de lijst (HTML zoals de app hem tekende),
  het aantal resultaten en welk resultaat (data-sq / data-code / data-q). Een scan, Laatst bekeken, Vaste boodschappen of een folderdeal wist dit;
  doorklikken op het productscherm (Bekijk, huismerk, gezonder, naam verbeteren) houdt het.
- Op het productscherm tonen de resultaten van het zoekveld zich als zwevend blok onder het veld (product erachter blijft staan).
- Nieuwe teksten met Engelse vertaling.

## Mijn keuzes (bouwer)
- Het veld houdt de huidige vorm (veld + gele zoekknop) in plaats van het vergrootglas in het veld van het bord: zo ziet het er op beide schermen hetzelfde uit.
- De ster (vaste boodschap) blijft waar hij nu staat.
