# Nieuwe opzet: simpel, overzichtelijk, praktisch

Goedgekeurd door de gebruiker ("Bouw maar", 21-11-2026) op basis van de ontwerpschets
https://claude.ai/artifact/2ziZC6TowpzUbYpqexvQ3A (4 schermen), plus de plusknopjes per winkel in het mandje.

## Waarom
De app kreeg veel functies (huismerk, beste koop, groottes/smaken, verdelen, delen, vorige maand). Alles stond onder
elkaar op twee lange pagina's. De gebruiker wil het "simpel en overzichtelijk en tegelijk heel praktisch".

## Wat er verandert
- Vaste balk onderin: Scannen, Lijstjes, Meer (duimbereik). Kop bovenaan alleen het logo.
- Scannen: zoekbalk, camera, gele knop "Scan een product", tekstlink voor een foto. "Eerder gescand" blijft.
- Na een scan klapt de camera in; bovenaan "‹ Nieuwe scan". Daarna:
  1. product (foto, naam, grootte, Nutri-Score, allergenen kort);
  2. geel antwoord: "Hier het goedkoopst", winkel, prijs, prijs per liter, één zwarte knop "Op lijstje <winkel>";
  3. kaart "Alle winkels": één regel per winkel met rond +-knopje; bronlabel alleen als het geen supermarktprijs is;
     "Gevonden als" klein; bronuitleg ingeklapt ("Over deze prijzen");
  4. kaart "Bespaar meer": huismerk, tip beste koop, andere groottes, andere smaken, vorige maand, gezondere keuze;
  5. kaart "In de aanbieding?": knoppen naar de actiepagina's van de winkels (weekacties optie 1);
  6. "Meer opties" (ingeklapt): zelf een prijs invoeren, zoeken in de supermarkt, webshops.
  Zoeken op naam (nameForm) staat alleen open bij een onbekend product of zonder prijzen; anders achter "Verkeerd product?".
- Lijstjes: titel met deelknop; winkels als knoppen (winkels met producten + de huidige) en "+ winkel" voor de
  volledige winkelkeuze, een eigen winkel toevoegen of verwijderen; één rij om een product toe te voegen; lijstregels
  blijven met prijs per stuk, aantal, weghalen en prijsverloop (praktisch in de winkel), strakker opgemaakt;
  mandje met het advies als geel antwoord en de winkels met +; bestellen, verversen, gekochte weghalen.
- Meer: mijn voorkeuren, automatisch verversen, werkt alles?, back-up, over deze app en privacy, versie.
- Donkere modus blijft (de gebruiker gebruikt die).

## Niet
Geen nieuwe functies, geen tekstwijzigingen in berekeningen of adviezen. Alle element-id's blijven bestaan.

## Aanpak
Bestaande pagina ombouwen (zelfde code, blokken verplaatsen, nieuwe opmaak). Alternatief "nieuwe app ernaast" valt af:
dubbel onderhoud en alle 372 app-controles zouden opnieuw moeten.
