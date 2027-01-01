# Melding bij aanbiedingen op je lijstje

**Waarom.** De app laat aanbiedingen alleen zien als je hem opent. Met een melding hoor je het ook als je er niet aan denkt.

**Wat je merkt.** Bij Meer (en bij ⋯ in Lijstje, en onder "Deze week in de aanbieding") staat "Melding bij aanbiedingen". Aanzetten geeft meteen
een eerste melding. Daarna kijkt de server elke ochtend tussen 9 en 10 uur (Nederlandse tijd) naar wat op je lijstje staat en je vaste
boodschappen. Alleen bij iets nieuws komt er één melding, met product, winkel, prijs en einddatum. Tikken opent de aanbiedingen in de app.

## Keuzes
- **De server zoekt, niet de telefoon.** Een iPhone eist bij elk bericht iets in beeld, en laat een webapp niet zelf op de achtergrond kijken.
  Daarom bewaart de server de namen van hooguit 30 producten. Dat staat erbij voordat je het aanzet, en in de privacytekst.
- **Afgewogen:** e-mail (dan is een adres en een maildienst nodig) en een agenda-abonnement (te laat en geen echte melding). Niet gekozen.
- **Eén opslagvak per telefoon** met een eigen wekker: geen lijst met alle telefoons, en uitzetten wist alles in één keer.
- **Geen sleutels invullen:** de server maakt zijn sleutelpaar zelf en bewaart het in het vak "sleutels".
- **Eigen versleuteling** (RFC 8291 en 8292, met WebCrypto) in plaats van een pakket: 80 regels, getest met het voorbeeld uit de RFC.
- **Niet** voor het Samen-lijstje en niet voor Duitse winkels (PrijsProfeet kent alleen Nederlandse).

## Dezelfde regels als de app
De server gebruikt `Folders.forItems`, dus een melding noemt alleen wat in de app ook staat. Die regel is hiervoor verbeterd (`Search.kindOf`):
"melk", "eieren" of "wc papier" vinden nu het echte product, "Coca-Cola Zero" geen gewone cola, en iets wat ervan gemaakt is (groentesap met
wortel, spekkoek banaan) telt niet mee. Nagekeken met echte aanbiedingen voor 75 gewone lijstjeswoorden.

## Grenzen en fouten
- Dezelfde aanbieding hooguit één keer, tot hij voorbij is. Storing of te druk: twee keer na 20 minuten opnieuw, anders de volgende ochtend.
- Telefoon niet meer bereikbaar (404/410), uitgezet, of app 60 dagen niet geopend: alles gewist.
- Alleen bezorgadressen van Apple, Google, Mozilla en Microsoft; hooguit 100 nieuwe telefoons per dag; proef hooguit 5 per dag.
- iPhone: alleen als de app op het beginscherm staat (iOS 16.4 of nieuwer). De app legt dat uit.

## Niet te testen vanaf de ontwikkelcomputer
Het laatste stuk via Apple of Google naar een echte telefoon. Dat doet de knop "Stuur nu een proefmelding".
