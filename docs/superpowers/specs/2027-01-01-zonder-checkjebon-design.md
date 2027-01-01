# Supermarktprijzen alleen van KoopWizer en PrijsProfeet

**Vraag:** Checkjebon vervangen door KoopWizer en PrijsProfeet.

**Waarom:** Checkjebon was een groot bestand (alle prijzen, één keer per dag op de telefoon) met prijzen die soms weken of maanden oud waren. KoopWizer heeft per prijs een datum, PrijsProfeet de aanbiedingen van deze week.

## Aanpak
- **Gekozen: alleen vragen wat nodig is.** Bij een scan, een zoekopdracht, verversen, een recept of bestellen vraagt de app dat ene product op. De antwoorden blijven 7 dagen op de telefoon en samen vormen ze de "winkels" waar de rest van de app in zoekt. De rest van de code blijft daardoor hetzelfde.
- Niet gekozen: alles ophalen in een eigen bestand (mag niet van KoopWizer) en Checkjebon stil op de achtergrond houden (de vraag was vervangen).

## Regels
- Vragen pas als je even stopt met typen; hooguit 45 per minuut; PrijsProfeet alleen na Zoek of een scan.
- Een scan vraagt merk + naam zonder inhoud, en daarna het soort product zonder merk voor goedkopere keuzes.
- Een soort product ("halfvolle melk") vraagt ook de goedkoopste op. Een woord voor iets vers ("tomaten") vraagt het verse product zoals het bij winkels heet ("trostomaten").
- De indeling (groente, zuivel, schoonmaak) komt van de winkels zelf, niet meer alleen uit de naam.
- Zegt een winkel niet hoeveel erin zit, dan telt de prijs niet als zelfde product. Bij verversen blijft dan de oude prijs staan.
- KoopWizer onbereikbaar: de app zegt het en gebruikt wat hij nog weet.
- Het oude prijsbestand op de telefoon ruimt de app zelf op.

## Wat het kost
- Plus en SPAR hebben alleen nog aanbiedingen; Lidl bijna alleen aanbiedingen.
- Zonder internet werkt alleen wat de telefoon al opgevraagd heeft.
- Gemeten met 36 gewone boodschappen: 147 winkelprijzen (was 150), en 42 met een onbekende inhoud.
