# Folder-stijl (variant C) — ontwerp

Datum: 26-12-2026. Gebruiker koos op het ontwerpbord "Prijsscanner – mooier, vier varianten" variant **C · Folder** en vroeg: "Kan je zoals voorbeeld c de app maken". Het bord (Scannen, Product, Lijstje) is het goedgekeurde ontwerp.

## Doel en waarom
De app aantrekkelijker maken voor het oog, met de energie van een supermarktfolder: rood en geel, dikke schuine letters, een prijssticker. Alleen het uiterlijk verandert.

## Wel / niet
- Wel: kleuren, letters, vormen van knoppen en kaarten, kopbalken, de goedkoopste-prijs-band met sticker, het totaal in het lijstje, tabbalk, donker thema.
- Niet: geen nieuwe functies, geen teksten weg, geen andere volgorde of andere knoppen. Alles wat de tests nu controleren blijft werken.
- Anti-doel: onleesbaar druk. Rood en geel alleen voor kopbalk, de goedkoopste prijs, plusjes en het totaal; de rest blijft rustig wit/grijs.

## Aanpak
Gekozen: één stijllaag achteraan in de bestaande CSS ("Folder-stijl"), die de kleurvariabelen en een beperkt aantal onderdelen overschrijft. Afgewezen: alle bestaande regels herschrijven (groot risico, veel diff); per scherm nieuwe opmaak (ander gedrag, tests breken).

## Keuzes (mijn calls, gebruiker kan corrigeren)
- Letter: Rubik (variabel, 300–900, recht en schuin), in de app zelf (`public/fonts/*.woff`, OFL-licentie erbij), geen verbinding met Google. Alleen westerse tekens (~59 kB per bestand). Offline beschikbaar via de service worker.
- Kleuren licht: achtergrond wit, kaarten lichtgrijs `#F4F4F2`, folderrood `#E2231A` (vlakken), rode tekst `#C41A12`, geel `#FFD60A`, inkt zwart. Donker: achtergrond `#121212`, kaarten `#1E1E1E`, rode vlakken blijven `#E2231A` (wit erop 4,6:1), rode tekst `#FF6B5E`.
- Koppen (logo, schermtitels, sectiekoppen) en prijzen: Rubik 900 schuin. Sectielabels niet meer in hoofdletters.
- Kopbalk: rood vlak over de volle breedte met schuine onderrand: op Scannen logo + zoekveld, op het productscherm terug + zoekveld, op Zoeken/Lijstje/Meer de schermtitel met knoppen.
- Productscherm: "Hier het goedkoopst" als zwart schuin labeltje, winkelnaam groot, prijs in een rode ster-sticker (CSS clip-path, licht gedraaid), gele band met schuine bovenrand, zwarte ronde knop "Op je lijstje".
- Knoppen en zoekvelden rond (pil); plusjes bij winkels rood rond met wit plus; "Lijstje is klaar" zwart met witte schuine tekst.
- Lijstje: totaal "Nog te kopen" in een gele band met schuine bovenrand.
- Tabbalk: actieve tab rood in plaats van gele pil; tellertje rood.
- Prijsbalkjes blijven (eerdere keuze gebruiker), goedkoopste geel, duurdere zachtrood.
- Statusbalk (theme-color) rood, zodat hij aansluit op de kopbalk.
- Schermen die niet op het bord stonden (Zoeken, Meer, keuzevensters) krijgen dezelfde kopbalk, letters en knopvormen, verder ongewijzigd.

## Aan de bouwer
Exacte marges, de ster-vorm, en hoe ver onderdelen schuin staan, zolang het lijkt op het bord en niets overlapt op 375–430 px breed.

## Plan (native uitgevoerd)
1. Fonts toevoegen + build kopieert `public/fonts` + service worker cachet ze; test in `assets.test.js`.
2. Stijllaag schrijven; theme-color rood.
3. Nieuwsbericht (+ Engelse vertaling) en README.
4. `npm test`, alle e2e, screenshots licht/donker van alle hoofdschermen, fouten herstellen.
5. Rebasen op main, pushen, publicatie controleren.
