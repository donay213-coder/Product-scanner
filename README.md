# Prijsscanner

Scan een barcode met je telefooncamera en zie bij welke winkel het product het goedkoopst is.
De app is een PWA: je kunt hem op je beginscherm zetten. Online: https://donay213-coder.github.io/Product-scanner/

Bronnen: Open Food Facts, Open Prices, KoopWizer, PrijsProfeet, weekfolders (folder_scraper, MIT), dagelijkse productbestanden van webshops
via partnerprogramma's en (na aansluiten) bol en eBay live via `worker/bol-worker.mjs`.
Links naar webshops kunnen partnerlinks zijn: koop je via zo'n link iets, dan krijgt de app een vergoeding van de winkel. Je betaalt niets extra.

Privacy: geen account en geen tracking; lijstjes, voorkeuren en allergieën blijven op je telefoon. Zie "Over deze app en privacy" onderaan in de app.

## Werken aan de app (lees dit eerst)

Deze repository bevat alles: de broncode én de gepubliceerde app.

- **Broncode:** `public/index.html` (de app), `lib/*.js` (bouwstenen), `test/` (tests), `build-static.py` (bouwt `dist/`),
  `tools/feeds/` (webshopcatalogus), `tools/datums/` (datum van de supermarktprijzen per winkel), `worker/` (eigen server bij Cloudflare).
- **Gepubliceerd:** `index.html`, `sw.js`, `manifest.webmanifest`, `icon.svg` en `icons/` in de hoofdmap. **Niet met de hand aanpassen:**
  GitHub maakt ze opnieuw.
- **Zo gaat een wijziging online:** pas de broncode aan, draai `npm run test:all`, en push naar `main`. De workflow
  *Testen en publiceren* (`.github/workflows/app.yml`) draait alle tests, en alleen als alles slaagt bouwt en publiceert hij de app.
  Bij een fout blijft de vorige versie online.
- **Eén sessie tegelijk.** Werk altijd vanaf de nieuwste `main` (`git pull`) en push kleine stappen, zodat niemand elkaars werk overschrijft.
- Het adres van de eigen server zet je als variabele `BOL_BASE` bij Settings → Secrets and variables → Actions → Variables.

## Starten

```bash
node server.js        # Node 18 of nieuwer, geen npm install nodig
# open http://localhost:3000
npm test              # unit tests (koppeling, voorkeuren, back-up, iconen, privacytekst)
npm run test:e2e      # bouwt dist/ en test de hele app met nagemaakte bronnen
```

De camera werkt alleen via **https** (of localhost). Voor gebruik op je telefoon zet je de server dus online:

- **Render / Railway / Fly.io:** koppel deze map (er zit een `Dockerfile` bij). Je krijgt automatisch https.
- **Eigen PC of Raspberry Pi:** draai `node server.js` en geef er https aan met bijvoorbeeld een Cloudflare Tunnel.

## Waar komen de prijzen vandaan?

| Bron | Wat | Opmerking |
|---|---|---|
| Open Food Facts | productnaam, merk, inhoud, foto, Nutri-Score, categorie, vegetarisch/vegan en allergenen | gratis, op barcode; ook zoeken per categorie voor gezondere alternatieven. Gegevens onder de ODbL-licentie: bron vermelden |
| Open Prices | prijzen die gebruikers hebben ingestuurd, incl. "aanbieding"-vlag | dun voor NL-producten |
| KoopWizer (gratis API, met bronvermelding) | online prijzen van AH, Jumbo, Dirk, Hoogvliet, DekaMarkt, Vomar, Poiesz, Aldi en Ekoplaza (Lidl voor een klein deel, Plus en SPAR niet), elke nacht bijgewerkt | per product of zoekwoord opgevraagd, pas als je even stopt met typen; bij een soort product ook de goedkoopste, bij groente en fruit het verse product; en apart de winkels met alleen huismerken (Lidl en Aldi, en Ekoplaza), want KoopWizer geeft twintig producten per vraag en zet voorop wat bij veel winkels ligt; geen barcodes: de app koppelt op merk + naam + inhoud; hooguit 45 vragen per minuut; antwoorden blijven 7 dagen op de telefoon (`lib/koopwizer.js`) |
| PrijsProfeet (gratis laag, met bronvermelding) | aanbiedingen van deze week bij negentien Nederlandse supermarkten, elke nacht bijgewerkt | via de eigen server (`/acties`), per product of zoekwoord; server bewaart 6 uur, telefoon 12 uur (samen hooguit 24 uur, dat moet van hen). Een gewone korting telt als prijs; "2 voor" en "1+1 gratis" staan er alleen bij (`lib/prijsprofeet.js`) |
| UPCitemdb | naam en webshopaanbiedingen voor niet-voedingsproducten | gratis proefversie, beperkt aantal per dag |
| Webshops (partnerprogramma's) | actuele prijzen van o.a. Coolblue, Praxis, Hema, Blokker, bol: van weegschaal en koelkast tot boormachine en cement | dagelijks bestand `catalog.json` op de tak `catalogus`, gemaakt door de taak Webshopcatalogus uit de productbestanden van Awin, TradeTracker, Daisycon en dergelijke. Links kunnen partnerlinks zijn (vergoeding bij een aankoop) |
| Eigen invoer | prijzen die je zelf toevoegt | blijft op je telefoon |

Aanbiedingen en webshops worden als links getoond (weekacties per keten, Supermarktscanner, Folders.nl,
Google Shopping, Tweakers Pricewatch, Beslist, bol, Coolblue, enzovoort), omdat er geen open bron is voor live actieprijzen.

## Wat de app kan

- Vier tabbladen onderin: Scannen, Zoeken, Lijstje en Meer (voorkeuren, automatisch verversen, test, back-up, privacy). Na een scan klapt de camera in en staat het antwoord bovenaan: waar het goedkoopst is, met één knop naar je lijstje. Daaronder alle winkels, "Bespaar meer" (huismerk, grotere verpakking, andere groottes en smaken, vorige maand, gezonder) en "In de aanbieding?".

- Barcode scannen (camera, foto of typen) of zoeken op naam; prijzen per winkel, goedkoopste bovenaan
- Verder zoeken: bij een product blijft de zoekbalk bovenaan staan ("Zoek een ander product"). Typ je iets, dan liggen de resultaten meteen over het product heen (tik op het product sluit ze). Kwam je via een zoekopdracht (zoekbalk of tabblad Zoeken), dan brengt "‹ N resultaten" je terug naar dezelfde lijst, met je zoekwoord nog in het veld en het net bekeken product gemarkeerd; na een scan staat er "‹ Scannen". Doorklikken naar een andere variant of een huismerk houdt de weg terug
- Bovenaan alleen precies hetzelfde product (zelfde grootte, verpakking en smaak). Andere groottes en verpakkingen (los blikje, fles, multipack) en andere smaken of varianten (Zero, light, houdbaar, met stukjes, bio, lactosevrij) staan apart en ingeklapt, met prijs per liter of kilo en een knop "Bekijk". Zoek je op naam zonder grootte, dan staat alles per grootte. Lijstjes, mandje, prijsalarm, verversen, bestellen en de prijzen van vorige maand gebruiken alleen hetzelfde product.
- Nutri-Score, NOVA, Eco-Score; allergenen ("bevat", "kan sporen bevatten") en vegetarisch/vegan bij elk product
- Mijn winkels (Meer): kies de winkels waar je komt; "goedkoopst" gaat dan over die winkels, met "Elders goedkoper" erbij als het ergens anders minder kost; andere winkels staan ingeklapt. Dat geldt ook bij "Waar haal je het?": jouw winkels bovenaan (met "laagste" en het gele blok over jouw winkels), andere winkels ingeklapt onder "Andere winkels", met hoeveel goedkoper als dat zo is
- Laatst bekeken: scans én zoekopdrachten met prijs en winkel, met één tik weer open (wissen kan)
- Vaste boodschappen: ster op de productkaart; op het scanscherm met prijs, verschil sinds toevoegen (▼/▲) en een knop "Lijstje"
- Achter elkaar scannen (knop "Achter elkaar" naast "Foto kiezen"): camera blijft open, elk product gaat op je lijstje (bij de winkel die je gekozen hebt, of nog zonder winkel); barcodes typen kan ook
- Geluidje en groene flits bij een gelukte scan (uit te zetten bij Meer); tip "Zet op beginscherm" op de iPhone; korte uitleg de eerste keer
- Korte beschrijving onder de productnaam (omschrijving, soort, keurmerken, herkomst; bij boeken schrijver, uitgever en onderwerpen; bij muziek artiest, datum en label)
- "Wat zit erin?" (uitklappen): ingrediënten met de allergenen vetgedrukt, voedingswaarde per 100 g of 100 ml en per portie, E-nummers met Nederlandse naam, palmolie. Pas bij openklappen opgehaald bij Open Food Facts (of Open Beauty Facts / Open Pet Food Facts). Gezocht op naam? Dan via de zoekdienst, met de gevonden productnaam erbij om te controleren. De namen van E-nummers staan in `public/enummers.json`, gemaakt met `tools/enummers/build.js` uit de taxonomie van Open Food Facts.
- Mijn voorkeuren (vegetarisch, vegan, 14 allergenen) met waarschuwingen bij producten en in de lijstjes
- Gezondere keuzes: producten uit dezelfde categorie met een betere Nutri-Score, met prijs
- Eén boodschappenlijstje: alles staat erop, en daarna kies je waar je het haalt. "Op je lijstje" bij een product zet het bij de gekozen winkel (nog geen winkel: zonder winkel, met "vanaf"-prijs); de plusknop in een rij zet het bij die winkel. Tik op de kop ("Kies je winkel" / "Je haalt het bij …" / "Verdeeld") voor "Waar haal je het?": de beste keuze bovenaan, dan elke winkel met het totaal voor je hele lijstje, een balkje voor hoeveel duurder, en winkels die niet alles hebben apart. Tik op een winkel en alles staat daar; wat die winkel niet heeft, zegt waar het wel is ("Niet bij Lidl gevonden · bij Dirk € 4,59"). Verdeeld staat het lijstje per winkel onder elkaar. Vorige keuze terugzetten kan (alleen als er echt iets veranderd is). Wat je openklapt, blijft open als de prijzen of folders intussen binnenkomen. Oude lijstjes per winkel blijven gewoon werken (de opslag is per winkel gebleven)
- Eén winkel of meer? Advies bovenaan "Waar haal je het?": de goedkoopste combinatie van 1, 2 of 3 winkels (alleen jouw winkels als je Mijn winkels hebt gekozen). Een extra winkel raadt de app pas aan als die minstens € 3 scheelt (per extra winkel; zelf te kiezen: € 1, 2, 3, 5 of 10) of als je anders producten mist. Wat meer winkels toch zouden schelen staat er altijd bij, ook onder de drempel, met wat je dan waar koopt en een knop "Toch zo verdelen" (terugzetten kan)
- Goedkoper huismerk: bij een A-merk per winkel het eigen merk van hetzelfde soort product en dezelfde smaak, met besparing per liter of kilo. Huismerken: AH (ook Perla, Delicata, De Zaanse Hoeve, Care, Etos, Streeckgenoten), Jumbo (ook Jumbo's, La Place, HEMA, Kraakman, Wapenaer), PLUS (ook GIJS), SPAR (ook Bakkershart, FoodClub), Dirk (ook Vleeschmeesters), DekaMarkt (Dekavers), Hoogvliet (ook Koggelandse), Vomar, Poiesz, Coop, Jan Linders, de Superunie-merken bij al die ketens behalve AH en Jumbo (G'woon, 1 de Beste, Melkan, First Choice, Bonbébé, Daily Chef, Vismarine, Schuttersbier, Bon Appetit, Bakkers Weelde, TopVit, Bumblies), en de eigen merken van Lidl (Milbona, Solevita, Crownfield …) en Aldi (Milsani, Moser Roth, Tandil …). Is het gescande product zelf een huismerk, dan geen tip. Smaak telt mee, ook als "vanillesmaak" of "aardbeiensmaak" (naturel krijgt geen vanille als tip); "10% vet" telt niet als ander product.
- Tip "beste koop": een andere grootte of verpakking die per liter of kilo minstens 10% goedkoper is
- Lijstje delen als tekst met een link; wie de link opent, kan het lijstje in zijn eigen app zetten (het lijstje zit in de link zelf, er is geen server)
- Samen-lijstje (tabblad Samen bij Lijstje; alleen met de eigen server, zie hieronder), voor een huis, gezin of vereniging, los van je eigen lijstje:
  - Maak een lijstje en deel de link, of plak een link die je kreeg. Je kunt aan meer lijstjes meedoen. Iedereen met de link ziet binnen een paar seconden wat er bijkomt, afgevinkt of weggehaald wordt; ook met tien mensen tegelijk gaat er niets verloren.
  - Per product staat het bij de goedkoopste winkel (alleen jouw winkels als je Mijn winkels hebt gekozen), of altijd bij een winkel die je zelf kiest. Kies voor de groep 1, 2, 3 of alle winkels; per keuze zie je het totaal.
  - "Ik haal dit" laat zien wie naar welke winkel gaat. Je naam invullen is niet verplicht.
  - "Scan je bon": de telefoon leest de foto en vinkt af wat zeker op het lijstje staat. Bij twijfel vraagt de app het. De foto en de tekst van de bon blijven op je telefoon. Deze bon telt niet mee bij je eigen uitgaven.
  - Link bij de verkeerde persoon? "Nieuwe link maken" stopt de oude voor iedereen. Een lijstje dat je in een oudere versie deelde, verhuist vanzelf naar Samen en houdt zijn link.
  - Op de server staan naam van het lijstje, producten met aantal en prijzen per winkel, afgevinkt, en de namen die mensen zelf invullen. Alarmen en je eigen lijstje blijven op je telefoon
- Meer winkels per product: hetzelfde product onder een andere naam bij een andere winkel wordt herkend (Goudberen = Goudbeertjes, Pilsener/Pilsner = Pils, Weißbier = Weiss, Chocolate = Chocolade, Caramel = Karamel; "0% suiker", "zonder toegevoegde suiker", "no/zero sugar", "suikervrij", "sugar free" en "Free" = zero), en omschrijvingen als "original", "bier", "ice tea", "sugar", "multipack" of "value pack" tellen niet mee. Wat wél een andere soort is, blijft apart: bij bier de soort (Pils ≠ Dubbelbock), 0.0, cafeïnevrij, Dark, Protein, Silver en edities als Ice of Watermelon. Gemeten op 200 bekende snoep- en drinkproducten (namen van AH, prijzen van 10 december): op de productpagina gemiddeld 2,95 → 3,23 winkels (99 → 108 producten in 3 of meer winkels), in zoekresultaten 1,94 → 2,19
- Folderprijzen als prijs: een aanbieding uit de weekfolder (Aldi, Nettorama, Hoogvliet, AH) telt als prijs bij precies hetzelfde product (geen keuzes als "paprika of naturel", geen bereik als "300-400 gram", geen "2 voor"): bij een winkel zonder prijs erbij met "folderprijs t/m …", en is de folder goedkoper dan de gewone prijs, dan die prijs met "van €…"
- Prijzen delen (met de eigen server): klopt een prijs niet, heeft een winkel geen bron of scan je een bon, dan kun je delen wat je in de winkel zag, zonder naam. Noemen minstens 3 mensen dezelfde prijs (6 als die heel anders is dan de bron), dan gebruikt de app die overal, met "gezien door 16 mensen", tot de bron een nieuwe prijs geeft. Bij een of twee mensen staat er alleen "iemand zag € 2,69" bij; zijn twee prijzen even vaak genoemd, dan "prijs onzeker". Een lagere prijs tijdens een aanbieding telt tot de einddatum, een kwart lager zonder bekende aanbieding een week. Zonder bereik wacht de melding op de telefoon
- Lijstje maken, dan winkelen: eerst staat alles in de volgorde waarin je het toevoegt (nog zonder afvinkrondjes). Tik op "Lijstje is klaar ✓" en de app zet alles op afdeling, van ingang tot kassa, en je kunt afvinken; toevoegen is dan even weg. "Aanpassen" brengt je terug naar maken. Een leeg lijstje begint weer bij maken. De knop "Op afdeling" blijft om zelf te wisselen
- Toevoegen zonder prijsveld: typ wat je nodig hebt ("Wat moet je nog halen?") en kies een suggestie uit de supermarktprijzen (met "vanaf"-prijs en in hoeveel winkels); die gaat erop met de prijs per winkel. Met + komt alleen de naam erop. Een eigen prijs zet je bij het product zelf (tik op de naam → "Eigen prijs"), bij producten die je zelf typte of waarvan de prijs onbekend is
- Rustiger scherm: het logo alleen op het beginscherm van Scannen; bij een product staan terug (‹) en zoeken op één rij, de foto bovenaan naast de naam, de beschrijving in 2 regels (tik = alles) en de barcode onder "Wat zit erin?" (zonder dat deel onder de naam). Het nieuwskaartje laat eerst 2 punten zien ("Nog N nieuwe dingen ›") en staat niet bij een product. Bij Lijstje staan recept, kassabon, gekochte weghalen en leegmaken onder ⋯, Bestellen is één rij. Bij Zoeken geen lege fotovakjes (alleen het winkellabel), "Winkel · N winkels", en de links naar andere winkels en de uitleg zijn ingeklapt
- Maak mijn lijstje goedkoper (knop onder het lijstje, `lib/cheaper.js`): zoekt bij elk product met een prijs dezelfde soort van een goedkoper merk, ongeveer even groot. Precies dezelfde soort staat aangevinkt; "lijkt erop, maar is net anders" staat uit. Je kiest zelf, en Terugzetten maakt het ongedaan. Haal je alles bij één winkel, dan blijft het bij die winkel
- Grotere letters (Meer): de hele app 15% of 30% groter, ook knoppen en plaatjes
- Lijstje op afdeling (knop "Op afdeling"): groente, brood, vlees, kaas, zuivel … in de volgorde van een gewone looproute; afgevinkt gaat naar onderen. Afdeling uit de categorie van de scan of uit de naam; zelf aanpassen kan en wordt per product onthouden
- Bespaarteller bovenaan Lijstje: wat je afvinkt telt als gekocht; uitgegeven en bespaard deze week en maand (bespaard = verschil met het gemiddelde van de andere winkels)
- Statiegeld: bij blikjes en plastic flessen water en frisdrank (€ 0,15 onder 1 liter en per blikje, € 0,25 voor 1 tot 3 liter; sap en zuivel niet), alleen als verpakking, soort en grootte zeker zijn; bij het goedkoopste, per product in je lijstje en opgeteld onder het totaal
- Engels (Meer → Taal / Language): de hele app in het Engels, met prijzen als €1.19 en Engelse datums. Een vertaallaag (`lib/i18n.js` met de woordenlijst `lib/i18n-en.js`) vertaalt wat op het scherm staat; de Nederlandse app zelf blijft ongewijzigd. Productnamen, winkelnamen en wat je zelf typt worden niet vertaald. Productinformatie uit Open Food Facts (omschrijving, soort, keurmerken, ingrediënten) komt in het Engels als Open Food Facts die heeft, anders in het Nederlands. Nieuwe teksten in de app moeten in de woordenlijst erbij; `test/i18n-coverage.test.js` faalt als een tekst op de pagina of in de code geen vertaling heeft (en een gedeeld lijstje gaat in het Engels de deur uit)
- Opgeruimd uiterlijk: overal dezelfde knoppen, schakelaars en pijltjes; bij elke winkel een prijsbalkje (hoe veel duurder dan de goedkoopste), "Gevonden als" alleen als de naam echt anders is; op het lijstje alleen naam en prijs (aantal en weghalen na een tik op de naam, gekochte producten ingeklapt); Meer als regels met de huidige waarde rechts
- Folder-look (variant C): rood en geel zoals een weekfolder, dikke schuine letters (Rubik, zit in de app zelf: `public/fonts`, SIL Open Font License, geen verbinding met een letterdienst), rode kopbalk met schuine onderrand, de goedkoopste prijs in een rode sticker op een gele band, rode plusjes, het totaal van het lijstje in een gele band; werkt ook in donker. Alles staat in één stijllaag achteraan de CSS ("Folder-stijl"); ontwerp: `docs/superpowers/specs/2026-12-26-folderstijl-design.md`
- Nieuw in de app: na een update ziet wie de app al gebruikte één keer een kaartje met wat er nieuw is (onder de scanknop, weg met Begrepen). Nieuwe gebruikers krijgen de korte uitleg in plaats daarvan. Bij een volgende update: `NEWS` in `public/index.html` aanpassen (nieuwe `id` en punten)
- Duitsland-stand (Meer → Waar doe je boodschappen?): één keuze voor wie in Duitsland boodschappen doet. Duitse winkels én prijzen die gebruikers in Duitsland bij Open Prices instuurden tellen dan als jouw winkels (tenzij je zelf winkels kiest bij Mijn winkels), statiegeld wordt Pfand, je eerste lijstje is bij een Duitse winkel, Duitse winkels staan bovenaan de winkelkeuze, de zoekknoppen gaan naar Duitse winkels en de kassabon wordt ook in het Duits gelezen. Nederlandse supermarktprijzen blijven zichtbaar onder Andere winkels
- Prijzen uit (Meer opties op het productscherm): standaard "Alleen Nederland" (of "Alleen Duitsland" als je Duitsland als land kiest); prijzen uit het buitenland staan dan niet tussen de winkels en gaan niet mee naar je lijstje, met een regel hoeveel er verborgen zijn. Winkels die je zelf koos bij Mijn winkels tellen altijd mee. Met "Alle landen" staan ze apart onder "Andere landen": per land de laagste bekende prijs, met hoeveel goedkoper of duurder dan in je eigen land. Prijzen buiten Nederland komen van Open Prices (per barcode, dus precies dit product; door gebruikers ingestuurd, hooguit een jaar oud); alleen landen met de euro, statiegeld/Pfand niet meegeteld
- Winkel zoeken in "Waar haal je het?" (Andere winkel zoeken): typ een naam en je ziet alleen de passende winkels (hoofdletters en accenten maken niet uit). Staat de winkel er niet bij, dan voeg je hem met één tik toe. Kies je een winkel waarvan de app geen supermarktprijzen heeft (een nieuwe winkel, of bv. Hema, Action, REWE), dan haalt de app één keer op wat open bronnen erover weten: de webshopcatalogus, de weekaanbiedingen en Open Prices (prijzen die gebruikers bij vestigingen met die naam hebben ingestuurd, eerst uit Nederland, België en Duitsland). Die producten staan bovenaan het lijstje, elk met een plusje; niets gevonden staat er eerlijk bij
- Bronnen staan op één plek: de regel onderaan elk scherm (`#srcFoot`), plus de lijst met licenties bij Meer. Helemaal weglaten mag niet: KoopWizer vraagt de bron met een link naar de bladzijde van het antwoord, PrijsProfeet een zichtbare link op elk scherm waar de gegevens staan (alleen betaald zonder), Open Food Facts naamsvermelding (ODbL). De melding op je telefoon houdt "Via PrijsProfeet" als laatste regel.
- Zoeken geeft eerst het product zelf (`lib/real.js`): spekkoek is geen spek en geen koek, tomatenketchup geen tomaat. Wat er alleen op lijkt staat ingeklapt onder "Andere producten met …". Dezelfde regel geldt voor suggesties, aanbiedingen en de productdatabases.
- Recepten zoeken (tabblad Zoeken → Recepten): 148 eigen recepten in `public/recepten.json`, op naam van het gerecht of op ingrediënt ("kip rijst", "zonder vlees"), ook met een tikfout. Alles gebeurt op de telefoon. Per recept: aantal personen (hoeveelheden rekenen mee), ingrediënten uittikken die je al hebt, alles in één keer op je lijstje, of per ingrediënt een product met prijs kiezen. Zoek je bij Producten naar een gerecht, dan staat het recept in één regel bovenaan. Nieuw recept: één regel erbij in `recepten.json` (`n` naam, `a` andere namen, `m` minuten, `s` "16 stuks" als het niet voor 4 personen is, `v` zonder vlees of vis, `i` ingrediënten, `b` stappen); `test/recepten.test.js` kijkt of elke regel klopt.
- Vandaag goedkoop (bovenaan Recepten, `lib/dinner.js`): elke dag drie gerechten waarvan het vlees, de vis of de groente nu in de aanbieding is, met de winkel en de prijs erbij. Streng: alleen als de aanbieding écht dat ingrediënt is (gerookte kipfilet is geen kipfilet, paprikachips is geen paprika) en het hoofdingrediënt voor 4 personen hooguit € 6 kost. Heb je Mijn winkels gekozen, dan alleen die; ook "vegetarisch" en "halal" bij de voorkeuren tellen mee. In het recept zelf staat bij elk ingrediënt de aanbieding. De aanbiedingen worden pas opgevraagd als je Recepten opent.
- Huismerken: "stroopwafels lidl" zoekt alleen bij Lidl (`KoopWizer.shopIn`), "stroopwafels van Sondey" gewoon op het merk. Wat niet vooraan staat zit onder "Nog … producten". Bij scannen zie je aan het begin van de barcode of iets van Lidl of Aldi is (`KoopWizer.codeShop`); die winkels zeggen bijna nooit hoeveel erin zit, dus daar is merk plus naam genoeg. Kent niemand de barcode, of staat de naam in een andere taal, dan wijs je zelf het product aan en onthoudt de app dat op je telefoon. Wat er niet is: het hele assortiment van Lidl (de bron heeft alleen wat Lidl online zet) en de gewone prijzen van Plus, SPAR en Coop (alleen hun aanbiedingen).
- Weekmenu (bovenaan Recepten, `lib/weekmenu.js`): kies een paar gerechten (of laat de app er vijf kiezen, met afwisseling en eerst wat vandaag goedkoop is) en zet alles in één keer op je lijstje. Wat je vaker nodig hebt, telt bij elkaar op: twee keer 400 g gehakt wordt 800 g, "1 ui" en "4 uien" worden 5 uien, theelepels en eetlepels tellen samen. Wat je meestal in huis hebt (zout, olie) staat uit. De prijs is een schatting met hele pakken: per ingrediënt de middelste van wat de winkels vragen (met Mijn winkels of een lijstje met een vaste winkel: alleen die), of een aanbieding als die lager is; kent een winkel de maat niet, dan rekenen we met een gewone verpakking. Op het lijstje staat erachter hoeveel je nodig hebt; kies je een product, dan rekent de app uit hoeveel pakken dat zijn. Zet je een aangepast weekmenu er nog een keer op, dan verandert het lijstje mee in plaats van dubbel te tellen. Alles blijft op de telefoon; voor de prijzen gaat per ingrediënt één vraag naar KoopWizer.
- Recept naar lijstje: plak de ingrediënten; per ingrediënt krijg je tot 6 producten om uit te kiezen (welke melk, welke boter), eerst die van jouw winkel, met prijs en prijs per liter of kilo. De app kiest niets vooraf: kies je niets, dan komt het ingrediënt als tekst op je lijstje. Alleen echte kandidaten (zelfde woord, zelfde afdeling, dezelfde soort verpakking: geen melkbiscuits of roombotergebak); zout, peper en olie staan standaard uit
- Kassabon fotograferen: de tekst wordt op je telefoon gelezen (Tesseract, eenmalig enkele MB downloaden); jij controleert de regels en bedragen; daarna worden producten op je lijstje afgevinkt met de prijs van de bon, die prijs wordt jouw prijs en alles telt mee in de bespaarteller
- Aanbiedingen voor jouw boodschappen: vaste boodschappen en lijstjes naast de folders van deze week
- Werkt zonder bereik: bewaarde supermarktprijzen (ook als ze ouder zijn, met de datum erbij), eerder gescande producten en de scanner zelf
- Sneller de eerste keer: de supermarktprijzen worden al opgehaald zodra je de camera opent of gaat zoeken
- Afstand meetellen bij "één winkel of meer": winkels bij jou in de buurt uit OpenStreetMap. Ligt een extra winkel binnen 400 m van een andere winkel uit het rondje, dan telt hij voor een derde van de drempel; ligt hij verder dan 5 km van je af, dubbel. De vestigingen staan per vak van ~25 km op de tak `winkels` (wekelijks gemaakt door `tools/winkels/build.js`, workflow *Winkels in de buurt*); de app haalt alleen het vak rond je plek op, je locatie gaat nergens heen. Gegevens © OpenStreetMap-bijdragers (ODbL)
- Openingstijden (uit OpenStreetMap): bij het advies staat per winkel of de dichtstbijzijnde vestiging nu open is ("open tot 21:00", "dicht, opent morgen om 08:00"), en boven je lijstje hoe ver de dichtstbijzijnde vestiging is en of hij open is. Alleen gewone tijden worden gelezen; staat er iets ingewikkelds (maanden, zonsopgang, opmerkingen), dan zegt de app niets in plaats van iets verkeerds. Feestdagen kent de app niet
- Winkels bij jou in de buurt in de winkelzoeker (Lijstje → Waar haal je het? → Andere winkel zoeken): ook supermarkten en buurtwinkels zonder keten uit OpenStreetMap (bv. een toko of een Edeka-zelfstandige), met afstand. Kies je er een, dan komt hij erbij met afstand en openingstijden, en zoekt de app zijn producten in open bronnen. Nog geen locatie gebruikt? Dan staat er "Ook winkels bij mij in de buurt"
- Weekbudget (Meer): de bespaarteller laat zien hoeveel er deze week nog over is, en bij je lijstje of het erin past
- Vaste boodschappen vanzelf op je lijstje (Meer): elke week of om de week op een gekozen dag; wat er al op staat blijft staan
- Zaklamp en inzoomen bij scannen, als de camera van de telefoon dat vanuit de browser toestaat (op de iPhone vaak niet)
- Duitsland: Pfand (€ 0,25 per wegwerpfles van plastic en per blikje, ook sap en melk) bij Duitse winkels of als al je winkels Duits zijn; Duitse kassabonnen (REWE, EDEKA, Aldi, Lidl, Kaufland, Penny, dm, Rossmann) worden ook gelezen
- Melding "Er is een nieuwe versie" als een open tabblad na een tijdje terugkomt
- Prijzen verversen (knop en automatisch) en prijsalarm met richtprijs. Geen prijshistorie: geen prijsverloop, geen "prijzen van een maand geleden" en geen "▼ was €…"; de app toont alleen de prijzen van nu (oude prijsreeksen in bewaarde lijstjes worden bij het openen opgeruimd)
- Lijstje bestellen: eerst kies je hoe (alleen winkels waar je online kunt bestellen): alles bij de goedkoopste winkel, verdeeld over 2 of 3 winkels als dat goedkoper is (met hoeveel), alles bij Albert Heijn (met één tik in het mandje, ook als dat iets duurder is) of zoals je lijstjes nu staan. Bezorgkosten en minimumbedragen zitten er niet in. Daarna per winkel: Albert Heijn in één keer in het winkelmandje (ah.nl/mijnlijst/add-multiple), Jumbo per product via de productpagina, andere webshops via zoeklinks; Lidl, Aldi en Dirk bezorgen niet (lijstje meenemen). Andere winkels hebben geen officiële manier om een mandje te vullen; de app logt nergens in. Je lijstjes zelf veranderen niet
- Back-up maken en terugzetten; testknop "Werkt alles?"; pagina "Over deze app en privacy"
- Ook producten die geen eten zijn: kent Open Food Facts een barcode niet, dan zoekt de app in Open Beauty Facts (verzorging) en Open Products Facts (gereedschap, huishouden). Knoppen naar Gamma, Karwei, Praxis, Hornbach, Hubo, Hema, Blokker, Xenos, Action, Kruidvat en Etos; die winkels zijn ook kiesbaar voor lijstjes en eigen prijzen. Zodra een winkel via een partnerprogramma is aangesloten, staan zijn actuele prijzen gewoon tussen de andere winkels (op barcode, en anders op naam), en verschijnen zijn producten bij het zoeken onder "In webshops".
- Geen account, geen tracking, geen externe lettertypes; alles wat je invoert blijft op het apparaat

## Beperkingen

- Huismerken (AH, Jumbo, Dirk-eigen merk) bestaan maar bij één keten en worden niet aan andere ketens gekoppeld.
- Groottes en varianten worden uit de productnamen van de supermarkten gehaald. Een onbekende schrijfwijze kan een variant missen; staat iets twijfelachtigs bovenaan, controleer dan de naam onder "Gevonden als".
- Een product op je lijstje zonder bekende grootte (bijvoorbeeld ooit gezocht op alleen "pindakaas") wordt niet meer ververst: de oude prijs blijft staan. Zoek het opnieuw op met grootte.
- De dataset wordt elke 6 uur ververst; zie `/api/health`.
- Webshopprijzen zijn er pas als een winkel je aanvraag in een partnerprogramma heeft goedgekeurd; tot die tijd zijn er alleen de knoppen naar de winkels. bol werkt niet met een productbestand maar met een API met geheime sleutel; daarvoor is later nog een kleine tussenserver nodig.
- Weekaanbiedingen komen van PrijsProfeet (negentien ketens, alleen met de eigen server) en uit de weekfolders van AH, Jumbo, Hoogvliet, Aldi en Nettorama (folder_scraper, open bestand). Heeft PrijsProfeet bij een winkel een treffer, dan vervalt de folder van die winkel. De koppeling aan een product gaat op barcode of op naam: controleer de actie in de winkel.
- PrijsProfeet werkt zonder sleutel (120 zoekopdrachten per minuut voor alle gebruikers samen). Wordt dat te weinig: vraag op prijsprofeet.nl/api een gratis sleutel aan en zet hem in Cloudflare als `PRIJSPROFEET_KEY` (Secret), nooit in de app of op GitHub. De gewone prijzen van PrijsProfeet zijn betaald (Pro of Business) en zitten niet in de app. De gegevens mogen niet als bestand op GitHub gezet worden (voorwaarden art. 7).
- Huismerken worden herkend aan de merknaam vooraan (AH, Jumbo, 1 de Beste enzovoort). Bij Lidl staat het merk niet in de naam; daar telt een product als eigen merk als alle woorden ook in huismerken van andere winkels voorkomen. Huismerk, beste koop, verdelen en delen werken alleen in de statische versie (GitHub Pages).
- Gezondere alternatieven en voorkeuren (vegetarisch, vegan, allergenen) komen uit Open Food Facts, ingevuld door vrijwilligers en vaak onvolledig. De app zegt alleen "past" bij een duidelijke melding; ontbreken ingrediënten, dan is het "onbekend" en wordt zo'n alternatief overgeslagen. Dit is geen medisch advies; controleer altijd de verpakking. Alleen in de statische versie.
- Open Food Facts staat 10 zoekopdrachten en 15 productopvragen per minuut per IP toe; bij rechtstreekse aanvragen vanaf de telefoon geldt dat per gebruiker. Zoekresultaten worden per sessie bewaard.
- Prijzen in de lijstjes worden ververst met de knop "Prijzen verversen" en, als de instelling aan staat, automatisch bij het openen van het lijstje (als ze ouder zijn dan 12 uur). Dit werkt in de statische versie (`dist/`, GitHub Pages). Mislukt een bron, dan blijven de oude prijzen staan. Handmatig toegevoegde producten worden niet ververst.
- Verversen haalt de laatste beschikbare data op: supermarktprijzen van KoopWizer en aanbiedingen van PrijsProfeet (allebei elke nacht bijgewerkt); ingestuurde prijzen (Open Prices) kunnen ouder zijn.
- Is een supermarktprijs ouder dan een week, dan staat erbij van wanneer hij is en dat hij oud kan zijn. Ouder dan drie maanden: dan laat de app hem weg.
- Zonder internet werkt de app met wat de telefoon de laatste dagen al opgevraagd heeft.

## Webshopprijzen aansluiten

1. Meld je aan als publisher bij een netwerk (Awin, TradeTracker, Daisycon) en vraag per winkel toegang aan.
2. Kopieer daarna de link naar het productbestand (productfeed) van die winkel: CSV of XML, gzip mag, zip niet.
3. Zet die link in GitHub bij Settings → Secrets and variables → Actions als geheim `FEED_1`, `FEED_2`, … (tot `FEED_30`). Inhoud: alleen de link, of `Naam|link` als de winkelnaam er niet uit af te leiden is.
4. Start de taak met de hand (Actions → Webshopcatalogus → Run workflow) of wacht tot de volgende ochtend.

Welke winkels uit de app een productbestand aanbieden (gecontroleerd november 2026):

| Winkel | Netwerk | Stand |
|---|---|---|
| Coolblue, Praxis | Awin | open voor aanmelding |
| Hema, Xenos | TradeTracker | open voor aanmelding |
| Karwei | TradeTracker | programma gesloten |
| bol | eigen partnerprogramma | live via de eigen bol-server (zie hieronder) |
| Gamma | (vroeger Daisycon) | geen open programma gevonden |
| Hornbach, Hubo, Blokker, Action, Kruidvat, Etos | – | geen programma gevonden |
| Supermarkten | KoopWizer en PrijsProfeet | zitten er al in |

Namen uit de bestanden ("HEMA NL", "XENOS", "Praxis NL") worden de namen uit de app. Belgische winkels (Coolblue BE, links naar .be) en andere valuta worden overgeslagen.

De taak (`.github/workflows/catalogus.yml`, code in `tools/feeds/`) bewaart per winkel en barcode de goedkoopste prijs van producten die op voorraad zijn,
maximaal 400.000 producten (eerlijk verdeeld per winkel, producten met barcode eerst). Links met sleutels komen niet in het logboek.
De app wordt gebouwd met `CATALOG_BASE=https://raw.githubusercontent.com/donay213-coder/Product-scanner/catalogus/ python3 build-static.py`;
zonder `CATALOG_BASE` doet de app geen webshopverzoeken.

## Eigen server (Cloudflare Worker): bol, eBay, MusicBrainz en UPCitemdb

`worker/bol-worker.mjs` is een kleine gratis server bij Cloudflare voor diensten die de app niet rechtstreeks kan of mag vragen:

- **bol** (Marketing Catalog API): de geheime sleutel mag niet in de app. `/ean/<barcode>` bij scannen (tegelijk met de andere bronnen,
  maximaal 6 seconden), `/zoek?q=…` pas na de Zoek-knop, `/status` voor het testrapport. Zonder bol-sleutels geeft hij stil niets terug.
- **eBay** (Browse API): `/ebay?q=…` voor het tabblad Zoeken. Zoekt op eBay Nederland, Duitsland en België (instelbaar met
  `EBAY_MARKETS`, alleen euro-landen), alleen Kopen-direct, en geeft prijs, verzendkosten (als eBay die meegeeft), nieuw of gebruikt
  en het land terug. Zonder eBay-sleutels geeft hij `{ items: [], disabled: true }`. Resultaten 10 minuten bewaard.
- **MusicBrainz** (muziek): wil een User-Agent met contactadres, dat kan een browser niet meegeven. `/mb/<barcode>`.
  De app vraagt MusicBrainz eerst rechtstreeks en gaat bij "te druk" (503) naar de server.
- **UPCitemdb** (overige barcodes): staat alleen verzoeken van zijn eigen website toe. `/upc/<barcode>`, alleen via de server.
  Gratis 100 per dag; gevonden namen bewaart de server 30 dagen, niet gevonden 7 dagen.

De server bedient alleen de app (`ALLOWED_ORIGINS`, standaard `https://donay213-coder.github.io`), bewaart bol-antwoorden zo lang
als bol aangeeft (`cache-control`; zonder aanwijzing 10 minuten) en zet nooit sleutels in een antwoord.

Instellen:

1. Makkelijkst, zonder kopiëren: *Workers & Pages → Create application → GitHub*, kies deze repository, laat de naam `product-scanner` staan
   (moet gelijk zijn aan `name` in `wrangler.jsonc`) en kies *Save and Deploy*. Cloudflare leest `wrangler.jsonc`, maakt de opslag `OPSLAG`
   zelf aan (stap 4 is dan niet nodig) en zet de server na elke wijziging op `main` opnieuw online. Koppelingen (bindings) horen dan in
   `wrangler.jsonc`; sleutels vul je in Cloudflare zelf in en die blijven staan (`keep_vars`).
   Een server weggooien laat de opslag staan: verwijder bij opnieuw beginnen ook `product-scanner-opslag` onder *KV*, anders stopt de build.
   De server begint bij `worker/index.mjs`: alles uit `bol-worker.mjs`, plus de meldingen.
   Of met de hand (zonder meldingen): maak een Worker met *Start with Hello World* en plak de inhoud van `worker/bol-worker.mjs` erin. Upload het bestand niet
   als *static files*: dan wordt de code niet uitgevoerd en kun je geen opslag koppelen. Beide werken al zonder bol.
2. Voor bol: meld je aan bij het bol-partnerprogramma en maak bij Account → Open API een Client ID en Client secret.
   Zet bij Settings → Variables and Secrets `BOL_CLIENT_ID` en `BOL_CLIENT_SECRET` (als Secret) en `BOL_SITE_ID` (je site-ID, voor de vergoeding).
   Of zet in `BOL_LINK` één partnerlink die je in je bol-account voor een product hebt gemaakt; die wordt dan het patroon.
3. Voor eBay: maak een gratis account op developer.ebay.com, maak bij *Application Keys* een **Production**-keyset en zet
   `EBAY_CLIENT_ID` (App ID) en `EBAY_CLIENT_SECRET` (Cert ID) als Secret. Voor een vergoeding: meld je aan bij eBay Partner Network
   en zet je campagne-ID in `EBAY_CAMPAIGN_ID`; de resultaten krijgen dan partnerlinks.
4. Samen-lijstjes: gekoppeld via GitHub (stap 1) gaat dit vanzelf. Elk lijstje krijgt een eigen opslagvak (Durable Object `LIJSTEN`, zie
   `wrangler.jsonc`), zodat twee mensen die tegelijk opslaan elkaar niet overschrijven. `/status` meldt dan `"lists": true` en `"live": true`.
   Lijstjes uit de oude opslag worden overgenomen zodra iemand ze opent. Laat `migrations` in `wrangler.jsonc` staan: Cloudflare onthoudt die stappen.
   Wie de link heeft, kan het lijstje zien en wijzigen (er zijn geen accounts); een lijstje verdwijnt 90 dagen na de laatste wijziging.
   Dit zit in het gratis plan van Cloudflare. Code met de hand geplakt? Maak dan onder *Storage & Databases → KV* een opslag en koppel die bij de
   Worker onder *Settings → Bindings → KV namespace* met de naam `LISTS`. Dat werkt ook; de app herstelt het zelf als twee mensen precies tegelijk opslaan.
   Plak na een update van `worker/bol-worker.mjs` de nieuwe inhoud opnieuw in de Worker.
   **Prijzen delen** (`/prijzen`, `/status` meldt `"prices": true`) werkt alleen gekoppeld via GitHub en gaat dan vanzelf (opslagvak `PRIJZEN`).
   Per melding: winkel, product (naam, barcode of artikelnummer), de prijs van de bron, de prijs in de winkel, de dag en een code die per
   telefoon én per product anders is; geen naam, foto of IP-adres. Tegen misbruik: één melding per telefoon per product, hooguit twee telefoons per
   verbinding per dag bij één product en 400 meldingen per verbinding per dag (tellers met een geheim dat elke nacht gewist wordt).
   Meldingen verdwijnen na een jaar. De telregels staan bovenin `worker/prijzen.mjs`.
   **Meldingen bij aanbiedingen** (`/melding`, `/status` meldt `"melding": true`) werken alleen gekoppeld via GitHub en gaan dan vanzelf: niets in
   te vullen, de server maakt zijn eigen sleutel. Elke telefoon krijgt een eigen opslagvak (Durable Object `MELDINGEN`) met een wekker, die elke
   ochtend tussen 9 en 10 uur kijkt (`worker/melding.mjs`, de tekst staat in `worker/bericht.mjs`, het versturen in `worker/push.mjs`).
   Dezelfde aanbieding wordt één keer gemeld. Gewist na uitzetten, of als de app 60 dagen niet geopend is.
5. Bouw de app met het adres van de Worker: `BOL_BASE=https://<naam>.<account>.workers.dev/ python3 build-static.py`.
   Zonder `BOL_BASE` doet de app geen verzoeken naar de server (dan geen bol en geen UPCitemdb; MusicBrainz alleen rechtstreeks).

## Duitsland: winkels en tankprijzen

- **Winkels**: bij Meer → Mijn winkels staat een groep Duitsland (REWE, EDEKA, Aldi Süd, Aldi Nord, Lidl Duitsland, Kaufland, Netto, Penny, dm, Rossmann). Ze zijn ook te kiezen voor lijstjes en eigen prijzen. Kies je ze bij Mijn winkels, dan staan er bij elk product zoekknoppen naar hun site (via Google, alleen binnen de site van die winkel). Een open prijsbron zoals KoopWizer bestaat in Duitsland niet, dus prijzen komen van Open Prices of van jezelf.
- **Tankprijzen** (Meer → Tanken in Duitsland): officiële prijzen van de Markttransparenzstelle für Kraftstoffe via Tankerkönig (licentie CC BY 4.0), binnen 5 km, goedkoopste eerst. Werkt via de eigen server:
  1. Vraag een gratis sleutel aan op onboarding.tankerkoenig.de (bij het schrijven tijdelijk gesloten wegens onderhoud).
  2. Zet hem in Cloudflare bij de worker als geheim `TANKERKOENIG_KEY` (Settings → Variables and Secrets → Add → type Secret). Nooit in de app of in GitHub.
  3. `/status` van de worker meldt dan `"tank": true`.
  De server vraagt hooguit één keer per minuut bij de bron (voorwaarde van Tankerkönig) en bewaart per buurt (afgerond op ~1 km) 5 minuten.

## Tabblad Zoeken: alle bronnen tegelijk

**Tijdelijk eenvoudig (sinds 4-12-2026):** de knoppen Alles/Nieuw/Tweedehands/Buitenland, de groepen tweedehands en buitenland
en de knoppen naar Marktplaats, 2dehands en eBay staan uit beeld. Je ziet "In de supermarkt" vanzelf per soort (zoals de zoekbalk
op het scanscherm), daarna webshops op prijs, de folder, de productdatabases en de overige links. De volledige versie hieronder zit
nog in de app: zet in de browser `localStorage.zoekAlles = "true"` (of zet `ZOEK_SIMPEL` in `public/index.html` op `false`) om hem terug te krijgen.

Zoek op naam of barcode in supermarkten (KoopWizer, PrijsProfeet), webshopfeeds, bol en eBay tegelijk. Resultaten staan in drie groepen —
**nieuw in Nederland**, **tweedehands** en **buitenland** (eBay in andere euro-landen) — elk van laag naar hoog, met bron, staat,
land en verzendkosten als die bekend zijn. Alleen titels die echt bij de zoekwoorden passen; accessoires ("hoes voor …") vallen weg.
Bij een barcode zoekt de app eerst de naam (webshopcatalogus, bol, Open Food Facts) en zoekt dan op naam én barcode.

Marktplaats, Amazon, 2dehands en Google Shopping hebben geen open koppeling om prijzen op te halen (Marktplaats verbiedt het in zijn
voorwaarden; Amazon geeft pas toegang na voldoende verkopen via partnerlinks). Die krijgen een knop naar hun eigen zoekpagina.

## Alternatieven per soort

Bij een voedingsmiddel haalt de app de Nederlandse naam van de soort op (categorie bij Open Food Facts, bijvoorbeeld "Hazelnootpasta's").
"Bespaar meer" toont dan goedkopere producten van dezelfde soort, ook als ze anders heten (Nutella → hazelnootpasta van AH of Lidl):
ander merk, dezelfde kenmerken (zero, light, bio, lactosevrij, halfvol …), liefst dezelfde smaak, per winkel de goedkoopste per kilo of liter.
Bij "Gezondere keuzes" krijgen producten die gezonder én goedkoper per kilo/liter zijn een ★ en staan ze bovenaan.

## Meer producten op barcode

Kent Open Food Facts een barcode niet, dan vraagt de app Open Beauty Facts, Open Products Facts en Open Pet Food Facts.
Kennen ook de webshopcatalogus en bol hem niet, dan één voor één: Open Library (boeken, codes 978/979), anders MusicBrainz,
en als laatste UPCitemdb (via de eigen server). Deze bronnen geven alleen een naam, geen prijs; ze staan in de lijst met bronnen bij Meer.

## Instellingen (optioneel)

`PORT`.
