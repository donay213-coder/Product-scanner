# Aanbiedingen van PrijsProfeet erbij

Gevraagd door de gebruiker op 1-1-2027 ("Ja voeg prijsprofeet ook toe").

## Waarom
De weekfolders in de app dekken vijf winkels (AH, Jumbo, Hoogvliet, Aldi, Nettorama). PrijsProfeet heeft elke nacht de aanbiedingen
van negentien Nederlandse ketens, ook Plus, SPAR, Lidl, Dirk, Coop, DekaMarkt, Vomar en Poiesz. Juist bij Plus zijn de gewone
prijzen in de app oud.

## Wat
1. Bij een product, bij Zoeken en bij je vaste boodschappen en lijstje: de aanbiedingen van PrijsProfeet.
2. Een gewone korting op precies dit product telt mee als prijs. "2 voor € 5", "1+1 gratis" en "vanaf" staan erbij als
   aanbieding, maar tellen niet als prijs: één stuk kost dan gewoon de volle prijs.
3. Onderaan elk scherm en bij de aanbiedingen staat "Aanbiedingen via PrijsProfeet", met link.

## Aanpakken die we bekeken
- a. Rechtstreeks vanaf de telefoon: kan niet, PrijsProfeet staat dat niet toe (geen CORS).
- b. Via onze eigen server, per product of zoekwoord. **Gekozen.** Werkt zonder sleutel; PrijsProfeet ziet alleen de server.
- c. Elke nacht alle aanbiedingen ophalen en op GitHub zetten: mag niet (voorwaarden 1.24, art. 7: niet publiceren als bestand
  of in een openbare map).

## Regels uit de voorwaarden (versie 1.24, 29-12-2026)
- Gratis, ook voor een openbare app, met zichtbare vermelding en link op elk scherm waar de gegevens staan (art. 6).
- Prijzen hooguit 24 uur bewaren (art. 7): server 6 uur, telefoon 12 uur, bij storing tot 18 uur.
- Alleen opvragen waar iemand naar kijkt; niet de hele lijst aflopen (art. 6).
- Limiet zonder sleutel 120 zoekopdrachten per minuut; met de gratis sleutel (PRIJSPROFEET_KEY, alleen in Cloudflare) 150.

## Niet
- Geen gewone prijzen, geen prijsgeschiedenis, geen koppeling op barcode via PrijsProfeet: dat is Pro of Business (betaald).
- Geen foto's van PrijsProfeet (die zijn van de winkels).
