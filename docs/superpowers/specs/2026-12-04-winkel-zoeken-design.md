# Winkel zoeken bij Lijstjes, en producten van een nieuwe winkel ophalen

Goedgekeurd door de gebruiker ("Doe maar", 4 december 2026).

## Waarom
Het "+ winkel"-blok bij Lijstjes heeft een lange keuzelijst (ruim 70 winkels). Zoeken is sneller. Een winkel die de app
nog niet kent, is nu alleen een naam: de gebruiker wil dat de app dan meteen ophaalt wat er over die winkel te vinden is,
zodat producten met prijs met één tik op het lijstje kunnen.

## Doelen
- Zoekveld bovenaan het "+ winkel"-blok; tijdens typen alleen de passende winkels (hoofdletters en accenten maken niet uit).
- Tik op een winkel: dat lijstje wordt het actieve lijstje.
- Winkel niet gevonden: knop "<naam> toevoegen". De app voegt hem toe als eigen winkel en zoekt meteen in open bronnen:
  webshopcatalogus (partnerfeeds), weekaanbiedingen (folders), Open Prices (door gebruikers ingestuurde prijzen).
- Bovenaan dat lijstje: "Gevonden bij <winkel>": producten met prijs, bron en datum, elk met een plusje.
  Niets gevonden: dat staat er eerlijk bij; opnieuw zoeken of verbergen kan.

## Niet-doelen / anti-doelen
- Niet alle producten op het lijstje zetten: de gebruiker kiest zelf.
- Geen scraping, geen onofficiële winkel-API's, geen sleutels.
- Geen zoekactie voor winkels mét supermarktprijzen (Checkjebon-ketens) en tankstations.

## Aanpak (gekozen)
Pure functies in `lib/shopfind.js` (zoeken in winkelnamen, Open Prices-vestigingen kiezen, prijzen samenvoegen),
de app doet de verzoeken en tekent. Open Prices: eerst `/api/v1/locations?osm_name__like=<naam>`, dan per gekozen vestiging
`/api/v1/prices?location_id=<id>&size=100&order_by=-date`. Vestigingen in NL/BE/DE gaan voor (DE eerst als alle eigen
winkels Duits zijn); alleen als er daar geen zijn, ook andere landen. Hooguit 5 vestigingen, hooguit 200 producten.
Alternatief overwogen: alles bij elke winkelkeuze opvragen — verworpen (onnodig verkeer, de gebruiker vroeg het voor nieuwe winkels).

## Keuzes van de bouwer
- Resultaten bewaard per winkel in localStorage (`shopFinds`, hooguit 10 winkels); niet in de back-up (is opnieuw op te halen).
- Volgorde bij dubbele producten: webshop, dan folder, dan Open Prices; binnen Open Prices de nieuwste prijs.
- Privacyuitleg krijgt een regel: bij een nieuwe winkel gaat de winkelnaam naar Open Prices.
- Uitbreiding tijdens het bouwen: ook bestaande winkels zonder supermarktprijzen (Hema, Action, Kruidvat, REWE …) zoeken één keer
  als je ze kiest (zoekveld of keuzelijst); de gebruiker zei "een winkel die niet toegevoegd is", en die winkels hebben nog geen producten.
- "Verbergen" wordt onthouden, zodat de app niet bij elke keuze opnieuw gaat zoeken; "Opnieuw zoeken" kan altijd.
- Toevoegknop alleen als geen winkelnaam met de zoekterm begint (geen "lid toevoegen" naast Lidl).
