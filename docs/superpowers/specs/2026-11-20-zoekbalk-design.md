# Zoekbalk voor alle voedingsmiddelen (kort ontwerp)

Status: de gebruiker vroeg om "een zoekbalk met toegang tot alles qua voedsel, of iets wat logisch en handig is" en liet de uitwerking aan mij over (2026-11-20).

## Doel
Producten vinden zonder te scannen: op naam zoeken, het juiste product kiezen, dan prijzen, Nutri-Score en allergenen zien.

## Niet-doelen
Geen zoeken in drogisterij- of webshopassortimenten (daar is geen open bron voor); geen eigen server of database.

## Anti-doel
Bij elke toetsaanslag verzoeken naar Open Food Facts sturen (limiet 10 zoekopdrachten per minuut, en zoekwoorden zouden de telefoon verlaten terwijl je nog typt).

## Aanpak (mijn keuzes)
- Eén zoekbalk bovenaan het scanscherm voor naam of barcode (bestaande `eanForm`/`eanInput`). 6 tot 14 cijfers: barcode zoals nu; anders: zoeken op naam.
- Tijdens het typen: alleen lokaal zoeken in de supermarktdata (Checkjebon) die al op de telefoon staat. Woorden mogen deel van een woord zijn ("pinda" vindt "pindakaas"). Hetzelfde product bij meerdere ketens wordt één regel met laagste prijs en aantal winkels.
- Bij "Zoek" of Enter: daarnaast Open Food Facts op naam. Eerst Search-a-licious (search.openfoodfacts.org), bij een fout of geen resultaten de oude /cgi/search.pl. Producten die in Nederland verkocht worden eerst; met voorkeuren eerst wat past, met ✓/⚠/? en Nutri-Score.
- Tikken op een supermarktresultaat: bestaande prijsvergelijking op naam + inhoud. Tikken op een Open Food Facts-resultaat: bestaande barcode-weergave (alle informatie plus prijzen).
- Altijd een regel "Prijzen vergelijken voor '<zoekterm>'" (het oude gedrag).
- Resultaten per zoekterm in het geheugen; melding bij de limiet.
- Testknop krijgt een controle "Open Food Facts zoeken op naam" die laat zien welke zoekdienst werkt.
- Privacytekst: zoekwoorden gaan pas naar Open Food Facts als je op Zoek drukt.

## Niet gekozen
- Alleen supermarktdata: mist veel voedingsmiddelen (de gebruiker wil "alles").
- Alleen Open Food Facts: geen prijzen, trager, en de limiet maakt zoeken tijdens het typen onmogelijk.

## Onzeker
Search-a-licious en /cgi/search.pl konden niet live getest worden; veldvormen (bv. `brands` als lijst) worden ruim geaccepteerd.
