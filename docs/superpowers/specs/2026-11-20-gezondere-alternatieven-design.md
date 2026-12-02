# Gezondere alternatieven en voorkeuren (kort ontwerp)

Status: goedgekeurd door de gebruiker ("ga maar") op 2026-11-20. Klein-tot-middelgroot, één bestand (`public/index.html`) plus één nieuwe lib.

## Doel en waarom
Bij een gescand product een knop "Gezondere keuzes": producten van hetzelfde soort met een betere Nutri-Score, met de prijs erbij. Dat onderscheidt de app van gewone prijsapps. Daarnaast voorkeuren (vegetarisch, vegan, allergenen) die alternatieven filteren en bij elk gescand product een ✓ / ⚠ / ? tonen, voor zover Open Food Facts (OFF) die gegevens heeft.

## Niet-doelen
- Geen medisch of allergie-advies en nooit de claim "vrij van". Altijd "controleer de verpakking".
- Geen eigen voedingsscore; we gebruiken de Nutri-Score van OFF.
- Geen servermodus (alleen de statische versie op GitHub Pages).
- Geen sync van voorkeuren tussen apparaten.

## Anti-doel (zou een mislukking zijn, ook al werkt het technisch)
Een product tonen als geschikt terwijl de gegevens onvolledig zijn.

## Beperkingen die we vonden
- OFF-zoeken (`/api/v2/search`) kan op categorie, land en Nutri-Score; niet op naam. Limiet 10 zoekopdrachten per minuut en 15 productopvragen per minuut per IP; bij rechtstreekse aanvragen vanaf de telefoon geldt dat per gebruiker.
- Echte antwoorden konden niet live worden gecontroleerd (sandbox zonder netwerk, robots.txt blokkeert de fetcher). Veldnamen volgen de OFF-documentatie; tests gebruiken nagemaakte antwoorden.
- Gegevens komen van vrijwilligers en ontbreken vaak.

## Aanpak en keuzes (mijn keuzes, door de gebruiker goedgekeurd)
Gekozen: categoriezoekopdracht bij OFF + filteren en rangschikken in de browser + prijs via de al geladen Checkjebon-data.
Niet gekozen: zoeken op productnaam (kan niet bij OFF), een eigen server of database (kost beheer, past niet bij gratis statisch hosten), de OFF "attribute"-filters als enige filter (we willen de strenge logica zelf kunnen testen).

1. **Alternatieven.** Meest specifieke categorie van het product (max. 2 pogingen: specifiek, dan één niveau hoger). Eerst met Nutri-Score-filter in de zoekopdracht; levert dat te weinig op, dan zonder filter en in de browser filteren. Alleen strikt betere score, alleen in NL verkocht, huidige product en dubbelen eruit, maximaal 5. Gesorteerd op score, daarna goedkoopst. Prijs alleen als Checkjebon het product met hoge zekerheid koppelt, anders "prijs onbekend". Tikken opent het product (bestaande flow).
2. **Voorkeuren.** Paneel "Mijn voorkeuren", bewaard in localStorage (`prefs`). Vegetarisch en vegan alleen "ja" bij een expliciet `en:vegetarian`/`en:vegan`; "misschien" en onbekend tellen als onbekend. Per allergeen: `bevat` (allergens_tags), `sporen` (traces_tags, telt als niet geschikt), `geen melding` alleen als de ingrediënten als compleet zijn gemarkeerd (`en:ingredients-completed`), anders `onbekend`.
3. **Streng bij alternatieven.** Is er een voorkeur gekozen, dan alleen alternatieven met uitkomst "ja"; onbekende en niet-geschikte worden overgeslagen en geteld ("n overgeslagen door ontbrekende gegevens").
4. **Reparatie verversen.** Bij toevoegen aan een lijstje wordt `mq` (naam, merk, inhoud) bewaard. Verversen gebruikt die voor de Checkjebon-koppeling en vraagt OFF niet meer om het product (alleen Open Prices per barcode). Oude items zonder `mq` doen één keer de OFF-opvraging en krijgen dan `mq`.

## Aan de bouwer overgelaten
Precieze teksten en opmaak, de lijst algemene categorieën die we overslaan, cache-duur voor zoekresultaten (voorstel: sessie).
