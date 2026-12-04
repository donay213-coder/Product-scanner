# De app in het Engels

Gevraagd door de gebruiker ("Doe maar eerst engels"; Duits wacht). 4 december 2026.

## Waarom
De app moet openbaar kunnen; Engels maakt hem bruikbaar voor wie geen Nederlands leest. Duits volgt later op dezelfde manier.

## Doelen
- Taalkeuze in Meer: Nederlands / English. Standaard Nederlands (ook op telefoons met Engelse instellingen: veel Nederlanders
  hebben die, en de app is Nederlands van opzet). Keuze wordt onthouden en zit in de back-up.
- In het Engels: alle teksten van de app, prijzen als €1.19 en datums in het Engels.
- Productnamen, winkelnamen, merknamen en wat de gebruiker zelf typt worden niet vertaald.

## Niet-doelen / anti-doelen
- Geen half vertaalde app publiceren: de keuze verschijnt pas als de schermen gedekt zijn.
- De Nederlandse versie mag niet veranderen (alle bestaande tests blijven gelijk).
- Geen vertaaldienst van buiten: alles staat in de app, niets gaat naar buiten.

## Aanpak (gekozen)
Een vertaallaag (`lib/i18n.js`) over de pagina: hij vertaalt tekstknopen en attributen (placeholder, aria-label, title, alt)
met een woordenlijst (`lib/i18n-en.js`): exacte teksten en patronen voor teksten met getallen en namen erin. Een
MutationObserver vertaalt wat de app later tekent. Teksten die met " · " zijn samengesteld worden per deel vertaald.
Elementen met `translate="no"` (productnamen, winkelnamen) slaat hij over. Prijzen en datums: de app formatteert met de
taal van de keuze (en-GB / nl-NL).

Overwogen en verworpen: elke tekst in de code in een functie zetten (honderden wijzigingen door de hele app, groot risico op
fouten in de Nederlandse versie). De vertaallaag laat de Nederlandse code ongemoeid.

## Controle
Unit-tests voor de vertaallaag en de woordenlijst (patronen geldig, geen dubbele). Een script in Chrome doorloopt de schermen
in het Engels en meldt overgebleven Nederlandse tekst; dat moet nul zijn voor de schermen die het doorloopt.
