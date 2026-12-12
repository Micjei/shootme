# Přátelská přestřelka

2D arénová střílečka pro kamarády. Hraje se v prohlížeči, online každý na svém počítači, nebo proti botům.
Hra má kola s nákupem zbraní, pět map, editor map a vlastní hudbu.

## Co je ve složce

| Soubor | K čemu je |
|---|---|
| `index.html` | hra |
| `editor.html` | editor map |
| `css/style.css` | vzhled stránek |
| `js/config.js` | nastavení: zbraně, ceny v obchodě, peníze za zabití, vzhled map |
| `js/engine.js` | mapa, fyzika, kolize, kreslení dlaždic |
| `js/maps.js` | vestavěné mapy a ukládání vlastních map |
| `js/game.js` | samotná hra: kola, obchod, boti, kreslení, menu |
| `js/net.js` | online hra (přímé spojení přes WebRTC) |
| `js/audio.js` | hudba a zvuky (vše se generuje v prohlížeči, žádné soubory) |
| `js/input.js` | klávesy a jejich přenastavení |
| `js/editor.js` | logika editoru map |
| `tools/build-maps.js` | skript, ze kterého vznikl `js/maps.js` (jen pro vývoj) |
| `old/index-v1.html` | záloha předchozí verze hry |

## Jak hrát

- **S boty:** otevři `index.html` (stačí dvojklik), vyber mapu a klikni **Hrát s boty**.
- **Online:** hra musí běžet z internetu, třeba z GitHub Pages (níže). Všichni zadají stejný kód místnosti.
  Kdo klikne první, je hostitel: hraje se na jeho mapě a s jeho nastavením a ostatním se mapa pošle sama.
  Když hostitel odejde, hra se přepojí na dalšího hráče.

### Kola a obchod

1. **Nákup (10 s):** otevře se obchod (klávesa B), kupuješ myší nebo čísly 1–7.
2. **Boj:** dokud někdo nedosáhne limitu zabití nebo nevyprší čas.
3. **Konec kola (5 s):** vítěz dostane $1200, ostatní $700. Za každé zabití je $300.

Koupená zbraň, vesta i granáty vydrží do konce kola, i když umřeš. V dalším kole kupuješ znovu.

| Zboží | Cena |
|---|---|
| Samopal | $600 |
| Brokovnice | $900 |
| Útočná puška | $1300 |
| Odstřelovačka | $1600 |
| Raketomet | $2300 |
| Vesta (pohltí polovinu poškození) | $400 |
| 2 granáty (max. 4) | $300 |

Ceny a odměny změníš v `js/config.js`.

### Výchozí ovládání (dá se změnit v menu → Nastavit ovládání)

| Klávesa | Akce |
|---|---|
| A / D, šipky | pohyb |
| W, mezerník | skok |
| S, ↓ | seskočit z plošiny |
| K / M | mířit nahoru / dolů |
| L | střelba |
| Q | přepnout zbraň (koupená ↔ pistole) |
| G | hodit granát |
| B | obchod |
| Tab | tabulka skóre |
| Esc | zpět do menu |

Myš jde použít taky.

## Editor map

Otevři `editor.html` (z menu hry tlačítkem **Editor map**).

- Vlevo vybereš dlaždici: zeď, plošina, bodáky/láva, start hráče, bedna se zbraní, lékárnička, guma.
- Kreslí se štětcem, obdélníkem nebo vyplněním plochy. Pravé tlačítko maže, Ctrl+Z vrací krok zpět.
- **Uložit** uloží mapu v prohlížeči a ve hře se objeví v nabídce map.
- **Vyzkoušet** otevře hru rovnou na téhle mapě.
- **Stáhnout .json** a **Načíst** slouží ke sdílení map s kamarády.

Tipy: postava doskočí asi 4 dlaždice vysoko. Na víc hráčů je potřeba aspoň 6 startů.
Žlutý přerušovaný rámeček ukazuje, kolik mapy je vidět na obrazovce. Větší mapy se posouvají za hráčem.

Vlastní mapy jsou uložené jen v daném prohlížeči. Online je ale hostitel pošle ostatním sám.

## Nahrání na GitHub Pages

1. Na https://github.com vytvoř repozitář (např. `prestrelka`, Public).
2. Klikni **uploading an existing file** a přetáhni tam **obsah celé složky** (soubory i složky `css`, `js`, `tools`, `old`).
3. **Commit changes**.
4. **Settings → Pages →** Deploy from a branch, větev `main`, složka `/ (root)` → Save.
5. Za minutu dvě je hra na `https://TVOJE-JMENO.github.io/prestrelka/`.

Novou verzi nahraješ stejně: přetáhneš změněné soubory a dáš Commit.

### Když se online nejde připojit

- Hru otevírej z adresy na GitHub Pages, ne jako soubor z disku.
- Přísná školní nebo firemní síť může přímé spojení zablokovat. Zkus domácí Wi-Fi.
