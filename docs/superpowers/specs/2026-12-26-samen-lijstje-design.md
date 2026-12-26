# Samen-lijstje voor groepen

Datum: 26-12-2026. Akkoord van de gebruiker op het voorbeeld (schermen 1 t/m 7) op 26-12-2026.

## Doel
Een huis, gezin of vereniging (2 tot 10 mensen of meer) houdt samen een lijstje bij dat niet aan een winkel vastzit.
Per product staat het bij de goedkoopste winkel, tenzij de groep dat zelf anders instelt. Het gewone lijstje blijft zoals het is.

## Wat de gebruiker ziet
- **Lijstje** heeft bovenaan twee knoppen: *Van mij* (het gewone lijstje, ongewijzigd) en *Samen*. Zonder eigen server geen knoppen.
  Het blok "Samen bijhouden" bij het gewone lijstje vervalt; lopende gedeelde lijstjes verhuizen vanzelf naar *Samen* (dezelfde link).
- **Groepen**: meerdere lijstjes met een naam, plus *Nieuw* (leeg, of met wat op mijn lijstje staat; of een gekregen link plakken).
- **Hoeveel winkels?** 1, 2, 3 of Alle, met het totaal erbij. Standaard Alle. Geldt voor de hele groep, en voor wat nog niemand haalt
  en geen vaste winkel heeft ("voor de rest").
- **Per winkel een stuk** met bedrag en *Ik haal dit*. Wat iemand haalt, blijft bij die winkel. Naam is niet verplicht ("Iemand haalt dit").
- **Product zonder prijs** staat onder "Nog geen prijs" en telt niet mee. Mijn winkels ingesteld: alleen die tellen (heeft een product daar geen prijs, dan alle winkels).
- **Tik op een product**: ik haal dit / overnemen, aantal, altijd het goedkoopst of altijd bij één winkel (voor iedereen), weghalen.
- **Groot rond vinkje**: naar "Gekocht", met wie het haalde; nog een tik zet het terug.
- **Scan je bon**: foto maken of kiezen, gelezen op de telefoon. Wat zeker klopt wordt meteen afgevinkt voor de groep; bij twijfel een vraag
  (ja/nee). Daarna: wat niet op het lijstje stond, of het totaal klopt, en *Alles ongedaan maken*. Geen prijs bekend: dan die van de bon.
- **Bijgewerkt om …** is de ververs-knop. **Delen**: link delen, jouw naam, naam van het lijstje, *Nieuwe link maken* (oude stopt voor iedereen),
  *Gekochte weghalen*, *Stoppen op deze telefoon*.

## Hoe het werkt
- **Server**: elk lijstje krijgt een eigen opslagvak (Cloudflare Durable Object `Lijst`, binding `LIJSTEN`) dat wijzigingen één voor één afhandelt.
  Zo kan er bij tegelijk opslaan niets meer overschreven worden. Lijstjes uit de oude opslag (KV) worden bij het eerste gebruik overgenomen.
  Zonder die binding (code met de hand geplakt) werkt de oude opslag nog.
- **App**: het lijstje is een document dat zich laat samenvoegen. Per product hebben inhoud (`su`), afgevinkt (`du`), wie het haalt (`cu`) en
  prijzen (`pu`) elk een eigen tijd; de nieuwste wint. Iemand die afvinkt en iemand die het aantal wijzigt zitten elkaar dus niet in de weg.
  De app vergelijkt de inhoud, niet alleen het versienummer, en stuurt opnieuw wat op de server ontbreekt.
- **Privacy**: op de server staan productnamen, aantallen, prijzen, wie iets haalt (alleen als je een naam invult) en een willekeurige code per telefoon.
  De bonfoto en de bontekst blijven op de telefoon. 90 dagen niet gewijzigd: lijstje weg.

## Niet in deze versie
Kosten verdelen; producten rechtstreeks vanaf het scanscherm op een samen-lijstje zetten; de bon van een samen-lijstje telt niet mee bij je eigen uitgaven.
