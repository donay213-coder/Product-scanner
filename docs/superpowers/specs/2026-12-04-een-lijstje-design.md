# Eén lijstje, daarna de winkel kiezen

## Waarom
Nu heeft elke winkel een eigen lijstje en zie je alleen de producten van die winkel. De gebruiker wil één boodschappenlijstje
en pas daarna kiezen waar hij het haalt. Voorbeelden: ontwerpbord, pagina "Eén lijstje"
(https://claude.ai/artifact/4Asg4EomwEU3mxPcaXA5oK#page-lijstje). Akkoord: "Ja doe maar".

## Doel
- Eén lijstje met alle producten, ook als nog geen winkel gekozen is (prijs "vanaf …", de laagste).
- Een keuzescherm "Waar haal je het?": goedkoopste keuze bovenaan (ook verdeeld over winkels), dan alle winkels met
  totaal en prijsbalkje, winkels die niet alles hebben apart. Tik = kiezen. Ook een andere winkel zoeken.
- Gekozen winkel: prijzen van die winkel; wat die winkel niet heeft blijft op het lijstje met "Niet bij X gevonden · bij Y € …".
- Verdeeld: het lijstje in stukken per winkel met subtotaal.

## Niet
- Geen meerdere lijstjes met een eigen naam (eigen keuze: één lijstje, zoals in de voorbeelden).
- Geen nieuwe prijsbronnen; de vergelijking gebruikt de prijzen die al bij elk product bewaard zijn (pm).

## Benaderingen
1. Nieuwe opslag: één rij producten met per product de gekozen winkel. Schoon, maar alles wat nu per winkel werkt
   (bestellen, delen, samen bijhouden, kassabon, verversen, back-up, ~130 plekken) moet om.
2. **Gekozen: de opslag per winkel blijft, met één extra vak "nog zonder winkel" (sleutel "").** Het scherm laat alle vakken
   samen zien als één lijstje. Kiezen = producten naar het vak van die winkel verplaatsen (bestaat al: verdelen en
   "alles naar"). Back-ups, gedeelde links en bestellen blijven werken.
3. Alleen het scherm anders en de winkels blijven tabbladen. Lost de wens niet op.

## Hoe het werkt
- Stand van het lijstje, afgeleid uit de vakken: geen winkel (alles in ""), één winkel (één vak, "" leeg), verdeeld (anders).
- Nieuw product (invoerveld, productscherm "Op je lijstje", vaste boodschappen, recept, achter elkaar scannen): naar de
  gekozen winkel als er één is, anders naar "". Het plusje bij een winkelregel op het productscherm zet het product bij díe winkel.
- Kiezen van één winkel zet álle producten in dat vak (prijs van die winkel, of geen prijs als die winkel het niet heeft).
- Verdelen gebruikt het bestaande advies (Deals.shopPlan) en verplaatst per product.
- Bestellen, delen en de kassabon werken op het hele lijstje.

## Beperkingen
- Bestaande ids en data-act-waarden blijven waar het kan; nieuwe teksten in lib/i18n-en.js.
- Opgeruimde stijl (A) van 4-12-2026.
