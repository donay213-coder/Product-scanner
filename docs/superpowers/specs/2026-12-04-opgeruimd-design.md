# Opgeruimd uiterlijk (voorbeeld A, met de prijsbalkjes uit C)

## Waarom
De gebruiker vindt de app slordig: dingen passen niet bij elkaar. Denk aan twee soorten vinkjes, onderstreepte winkelnamen,
rondjes om elk plusje, losse uitlegblokken, knoppen van verschillende breedte en extra regels bij elke winkel en elk product.
Na voorbeelden op het ontwerpbord (https://claude.ai/artifact/4Asg4EomwEU3mxPcaXA5oK) koos hij: "A met de lijnen van C".

## Doel
- Hetzelfde geel/zwart en dezelfde schermen, maar overal dezelfde bouwstenen en minder ruis.
- Alles blijft werken zoals nu, ook in het Engels, in de donkere stand en met de bestaande tests.

## Niet
- Geen nieuwe kleuren of lettertypes, geen nieuwe functies, geen andere tabbladen.
- Geen informatie weggooien: wat verdwijnt van het hoofdscherm komt achter een tik.

## Benaderingen
1. Alleen CSS bijschaven. Snel, maar "Gevonden als", "per stuk", de losse blokken en de Meer-kaarten blijven: lost het slordige maar half op.
2. **Gekozen: opruimen in de huidige stijl (A).** Eén laag gedeelde regels in CSS plus gerichte opmaakwijzigingen op de drie drukste
   schermen (product, lijstje, Meer), met de prijsbalkjes uit C.
3. Nieuwe stijl (B iPhone of C donker). Meer werk en het slordige lost het niet vanzelf op. Afgevallen.

## Wat er verandert
### Overal (één blok CSS aan het eind: "Opgeruimd 4-12-2026")
- Gewone knoppen: dunne lichte rand (var(--line)) in plaats van een dikke zwarte; de hoofdknop blijft zwart of geel.
- Tekstknoppen (.linkbtn): niet onderstreept, vet, in de tekstkleur.
- Aan/uit-vinkjes in Meer en bij Mijn voorkeuren: één schakelaar (zelfde stijl overal).
- Uitklappers: één pijltje-stijl.

### Productscherm
- Winkelnamen niet onderstreept (de link werkt nog; klein ↗ erachter).
- "Gevonden als: …" alleen als die naam echt anders is (een woord van de productnaam ontbreekt), of bij "controleer variant".
  Regel in lib/match.js: `Match.differs(productName, matchedName)`.
- Plusje per winkel zonder rondje.
- **Prijsbalkje** per winkel: hoeveel duurder dan de goedkoopste, als lengte (de duurste = volle lengte); de goedkoopste een kort geel streepje.
- Bespaar meer, Wat zit erin, Prijsverloop, Aanbieding en Meer opties samen in één kaart, als regels onder elkaar.

### Lijstje
- Per product: naam en prijs. De regel "€ x per stuk" alleen bij meer dan 1 stuk, zonder prijs, of als er iets te melden is
  (prijs veranderd, niet meer gevonden, statiegeld, waarschuwing, elders goedkoper).
- Aantal, weghalen, afdeling, prijsalarm en prijsverloop achter een tik op de naam.
- Afgevinkte producten onderaan ingeklapt ("N gekocht"), behalve als het lijstje per afdeling staat (daar is al "Afgevinkt").
- Recept plakken en Kassabon als kleine knoppen in plaats van onderstreepte links.

### Meer
- De losse kaarten worden regels in groepen (Instellingen, aan/uit, Hulp, Je gegevens), elk met de huidige waarde rechts
  (bv. Taal: Nederlands, Weekbudget: € 80) en de uitleg pas na een tik.
- Geluid en automatisch verversen: schakelaars.

## Beperkingen
- Eén HTML-bestand; ids blijven hetzelfde (tests en code gebruiken ze).
- Nieuwe Nederlandse teksten komen in lib/i18n-en.js (de bewaker test/i18n-coverage.test.js controleert dat).
- Raakvlakken minstens 44 px; contrast zoals nu.

## Voor de bouwer
Volgorde, precieze maten en hoe de ingeklapte stukken openen. Kijk in Chrome (licht/donker, NL/EN) of het klopt met het bord.
