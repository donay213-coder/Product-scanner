# Samen-lijstje Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Gedeelde lijstjes voor groepen: per product de goedkoopste winkel, "Ik haal dit", grote vinkjes en een bon die zelf afvinkt.

**Architecture:** `lib/sync.js` wordt het samenvoegbare document; `lib/samen.js` bevat de handelingen en de winkelverdeling (puur, zonder scherm);
`worker/bol-worker.mjs` krijgt een Durable Object per lijstje; `public/index.html` tekent het tabblad Samen en stuurt wijzigingen heen en weer.

**Tech Stack:** vanilla JS, node:test, e2e-harnas (vm), Cloudflare Worker + Durable Object (SQLite, gratis plan), wrangler dev voor de echte proef.

**Spec:** `docs/superpowers/specs/2026-12-26-samen-lijstje-design.md`

## Global Constraints
- Het gewone lijstje (`lists`) en zijn schermen veranderen niet, behalve dat het blok "Samen bijhouden" vervalt.
- Teksten in gewoon Nederlands; elke nieuwe tekst ook in `lib/i18n-en.js` (bewaker slaagt).
- Folder-stijl met de bestaande kleurvariabelen (licht en donker); knoppen minstens 44 px.
- Geen sleutels in code of instellingen. De bonfoto en bontekst gaan nooit naar de server.
- Grenzen: 300 producten, 20 winkelprijzen per product, namen 120, groepsnaam 40, eigen naam 20 tekens, 90 dagen bewaren.

## Review Focus
- Tien telefoons slaan op precies hetzelfde moment iets op → iedereen ziet alles (Task 2 en 5, ook tegen wrangler dev).
- Een telefoon met een klok die achterloopt vinkt iets uit → de laatste handeling telt (Task 1).
- Een lopend gedeeld lijstje van vóór deze versie, met een nog niet verstuurde wijziging → niets kwijt, zelfde link (Task 1 en 5).
- "Tomaten" op de bon en "Tomatenketchup" op het lijstje → niet vanzelf afvinken (Task 4).
- Zelf al afgevinkt en daarna de bon gescand → geen dubbele, geen "niet op het lijstje" (Task 4 en 6).
- Productnaam of eigen naam met HTML erin → als tekst tonen (Task 5).

---

### Task 1: Samenvoegbaar document (`lib/sync.js`, `test/sync.test.js`)
**Produces:** `fields(x) -> item`; `norm(doc) -> {name,n,mu,items,tomb}` (oude documenten: `name` = `shop`, `price` wordt `pm[shop]`);
`merge(a,b,now) -> doc`; `same(a,b) -> bool`; `sig(doc) -> string`; `later(now, ...tijden) -> number` (altijd na de vorige wijziging);
`fromOld(st, items, shop, now) -> doc`; `validId(id)`.
- [ ] Tests: afvinken + aantal tegelijk blijven allebei; gelijke tijden geven op beide telefoons dezelfde uitkomst; volgorde van samenvoegen maakt niet uit;
  weghalen wint van oudere en verliest van nieuwere wijziging; grafsteen 90 dagen; oud document; `fromOld` met niet-verstuurde wijziging en weggehaald product.
- [ ] Rood, bouwen, groen, commit.

### Task 2: Server (`worker/bol-worker.mjs`, `wrangler.jsonc`, `test/lists-worker.test.js`, `test/wrangler.test.js`)
**Consumes:** `Sync.fields/norm/sig` (alleen in de test: server en app maken een product precies even klein).
**Produces:** `export class Lijst`; binding `LIJSTEN`; `DELETE /lijst/<id>` → 200, daarna overal 404; `/status` → `live: true` met Durable Object.
- [ ] Tests: tien keer tegelijk PUT met dezelfde versie → één 200 en negen 409; oude KV-lijst wordt overgenomen; DELETE en daarna GET/PUT → 404, ook als KV hem nog heeft;
  90 dagen → alarm wist; zonder binding werkt KV; `fields` van de app en van de server zijn gelijk, ook met rare invoer.
- [ ] Rood, bouwen, groen; proef met `wrangler dev` (echte Durable Object) en `wrangler deploy --dry-run`; commit.

### Task 3: Handelingen en winkelverdeling (`lib/samen.js`, `test/samen.test.js`, `build-static.py`)
**Produces:** `create(name, items, now)`, `add(doc, product, now) -> id|null`, `tick(doc,id,on,me,now,{bon})`, `qty(doc,id,d,now)`, `remove(doc,id,now)`,
`pin(doc,id,shop|'',now)`, `claim(doc,ids,shop|null,me,now)`, `prices(doc,id,pm,now)`, `meta(doc,{name,n},now)`, `clearDone(doc,now)` (allemaal passen `doc` aan),
`plan(items,n,mine) -> {rows:[{x,shop,price}],sum,miss,shops}`, `view(doc,me,mine) -> {sections,done,opts,total,shops,extra}`; `me = {k,name}`.
- [ ] Tests met de producten uit het voorbeeld: 15,70 bij Alle, 16,80 bij 1 winkel, "Alles bij Dirk" € 1,34 meer; geclaimd blijft staan; vaste winkel; Mijn winkels; aantal telt mee;
  geen prijs; 300 producten.
- [ ] Rood, bouwen, groen, commit.

### Task 4: Bon koppelen met twijfel (`lib/receipt.js`, `test/receipt.test.js`)
**Produces:** `link(receiptItems, listItems) -> [{id, sure}|null]`; `match` blijft zoals hij is.
- [ ] Tests: Jumbo kipfilet → zeker; Pindakaas naturel ↔ Calvé pindakaas → twijfel; Tomaten ↔ Tomatenketchup → twijfel; Halfv melk → zeker; Knakworst → niets; al afgevinkt gaat na nog te kopen.
- [ ] Rood, bouwen, groen, commit.

### Task 5: Tabblad Samen (`public/index.html`, `lib/backup.js`, `lib/i18n-en.js`, `test/e2e/live.e2e.js`)
**Consumes:** Task 1 t/m 3. **Produces:** `groups` in de opslag, `sNow()` (huidige groep), `sChange(fn)` (wijzigen, tekenen, versturen), `readBon(file, onStatus)`.
- [ ] e2e met tien telefoons, verhuizen van een oud lijstje, link plakken, nieuwe link, stoppen, geen server → geen knoppen, HTML in namen; daarna bouwen en groen; commit.

### Task 6: Scan je bon in Samen (`public/index.html`, `test/e2e/samenbon.e2e.js`)
**Consumes:** `Receipt.parse/link`, `readBon`, `sChange`.
- [ ] e2e: bon uit het voorbeeld → 3 afgevinkt bij iedereen, vraag over pindakaas, ongedaan maken; al afgevinkt; niets gelezen; bon zonder winkelnaam; niets van de bon naar de server. Commit.

### Task 7: Echte browser, uitleg, nieuws
- [ ] Alle schermen bekijken in Chromium (licht, donker, 320 en 390 px, Engels), README en nieuwsbericht, `npm run test:all`, code-review, commit en push op de branch.
