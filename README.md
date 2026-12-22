# Přátelská přestřelka

2D arénová střílečka pro kamarády. Hraje se v prohlížeči, online každý na svém počítači, nebo proti botům.
Hra má kola s nákupem zbraní, šest map, editor map a vlastní hudbu.

## Co je ve složce

| Soubor | K čemu je |
|---|---|
| `index.html` | hra |
| `editor.html` | editor map |
| `css/style.css` | vzhled stránek |
| `js/config.js` | nastavení: zbraně, obchod a kategorie, vylepšení z beden, peníze, vzhled map |
| `js/engine.js` | mapa, fyzika, kolize, kreslení dlaždic |
| `js/maps.js` | vestavěné mapy a ukládání vlastních map |
| `js/game.js` | samotná hra: lobby, průběh kola, obchod, boti, kreslení |
| `js/figures.js` | postavy a jejich vzhledy (voják, ninja, kovboj, robot, pirát, astronaut) |
| `js/net.js` | online hra (přímé spojení přes WebRTC) |
| `js/audio.js` | hudba a zvuky (vše se generuje v prohlížeči, žádné soubory) |
| `js/input.js` | klávesy a jejich přenastavení |
| `js/editor.js` | logika editoru map |
| `tools/build-maps.js` | skript, ze kterého vznikl `js/maps.js` (jen pro vývoj) |
| `old/index-v1.html` | záloha předchozí verze hry |

## Jak hrát

Hra začíná v **lobby**:
- **Hráči:** klikni na hráče a uprav mu jméno, barvu a vzhled postavy. U botů nastavíš i úroveň (Lehký, Střední, Těžký)
  a můžeš je odebrat. Tlačítkem **+ Přidat bota** přidáš dalšího, nejvýš 4 hráči na mapě. Když se připojí kamarád nebo přidáš druhého hráče, boti uvolní místo.
- **Starty:** každá mapa má 4 starty, každý hráč začíná kolo na jiném. Každé kolo se místa prohodí.
- **Mapa a pravidla:** vybereš mapu, jestli se mají mapy střídat, a kolik vyhraných kol je potřeba na výhru zápasu.
- **Dva hráči na jednom počítači:** tlačítko **+ Druhý hráč na tomto počítači**. Hráč 1 hraje na WASD + K/M/L,
  hráč 2 na šipkách + `.` `,` `/`. Každý má ve hře svůj obchod a svůj panel se životy.
- **Připraven:** každý člověk se potvrdí sám (tlačítkem, kliknutím na štítek nebo klávesou: hráč 1 **R**, hráč 2 **Enter**).
  **Spustit zápas** jde, až jsou připravení všichni lidé.
- **Online:** napiš kód místnosti a dej **Hrát online**. Kdo přijde první, je hostitel: nastavuje mapu, pravidla a boty.
  Hostitel spustí zápas, až jsou všichni připravení.
- **Klávesy hráče** změníš hned u něj: klikni na hráče v lobby, dole je Ovládání.
- **Hudba:** 17 skladeb. Každá mapa má tři a střídají se po kolech. V Nastavení si můžeš vybrat jednu skladbu natrvalo nebo náhodné střídání.
- **Nastavení** (vpravo nahoře): hlasitost, výběr hudby, přenastavení kláves pro oba hráče, přehled ovládání, test připojení.
- **Celá obrazovka:** tlačítko vpravo nahoře nebo dole pod hrou.
  Hra musí běžet z internetu, třeba z GitHub Pages (níže).

### Průběh kola

1. **Připravte se:** nikdo se nehýbe, dokud všichni nestisknou **Připraven** (R / Enter). Boti potvrzují sami (po 40 s se začne automaticky).
2. **Nákup (15 s):** nakupuješ. Když se všichni znovu potvrdí, kolo začne dřív.
3. **Boj:** každý má **jeden život**. Kdo umře, sleduje ostatní. Kolo vyhraje poslední přeživší (po 2:30 je remíza).
4. **Konec kola:** nahoře se ukáže malý pruh s vítězem a hra zůstane vidět. Za 5 s začne další kolo, celou tabulku ukáže Tab.

Zápas vyhraje, kdo první získá nastavený počet vyhraných kol. Pak se všichni vrátí do lobby.

Životy, zbraň a peníze jsou v pruhu pod mapou, takže nic nezakrývají. Esc se nejdřív zeptá, jestli chceš zápas ukončit (offline se hra mezitím pozastaví).

Nahoře je jen tenký pruh s hráči: barva, jméno, vyhraná kola (žluté tečky) a v boji malý pruh životů.
Mrtví jsou šedí a přeškrtnutí.

### Obchod a peníze

Obchod se otevře při nákupu (klávesa B ho zavře/otevře). Číslem vybereš kategorii, dalším číslem zboží, 0 nebo Backspace jde zpět.
Vítěz kola dostane $1200, ostatní $700.

**Peníze za zabití nedostaneš hned.** Ze zabitého vypadne měšec s $300 a musíš ho sebrat. Může ti ho vyfouknout
i někdo jiný a po 25 sekundách zmizí.

Zbraně se dají jen koupit. Na mapě se objevují na náhodných místech:
- **modré bedny s hvězdou**, které dávají náhodné vylepšení: plný zásobník, +1 granát, +25 vesta, rychlost na 8 s,
  dvojité poškození na 8 s nebo štít na 3 s,
- **lékárničky**, které vrací 50 životů.

Koupená výbava vydrží do konce kola, i když umřeš. V dalším kole kupuješ znovu.

| Kategorie | Zboží |
|---|---|
| Pistole (druhá zbraň, Q přepíná) | Rychlopalná pistole $350, Deagle $600 |
| Samopaly | Samopal $600, Uzi $750, Tichý samopal $1000 |
| Brokovnice | Dvouhlavňovka $700, Brokovnice $900, Automatická brokovnice $1600 |
| Pušky | Útočná puška $1300, Bitevní puška $1800, Kulomet $2100 |
| Odstřelovačky | Lovecká puška $900, Odstřelovačka $1600, Těžká odstřelovačka $2700 |
| Těžké zbraně | Plamenomet $1500, Granátomet $1900, Raketomet $2300 |
| Výbava | Vesta $400, Těžká vesta $900, 2 granáty $300, Rychlé boty $500 |

Ceny, poškození zbraní a odměny změníš v `js/config.js`.

### Mapy

Továrna, Noční město (domy s patry a kanál), Poušť (pyramida, oáza, kaktusy), Ledovec (klouže to, zamrzlé jezero),
Sopka (ostrovy nad lávou), Přístav (sklad, jeřáb, loď a moře), Les (kopce, rybník, patra v korunách stromů),
Džungle (řeka a chrám), Třešňový sad (pagody a můstek, padají lístky) a Hrad (věže s branou, palác a příkop). Celá mapa je vždy vidět na obrazovce.

Ve vodě se plave: drž skok a stoupáš, u hladiny vyskočíš ven. Láva a bodáky zabíjí, kaktusy ubírají 20 životů.

### Výchozí ovládání (změníš v Nastavení)

| Akce | Hráč 1 | Hráč 2 |
|---|---|---|
| pohyb | A / D | ← / → |
| skok | W, mezerník | ↑ |
| seskočit z plošiny | S | ↓ |
| mířit nahoru / dolů | K / M | `.` / `,` |
| střelba (v obchodě koupit) | L | `/` |
| přepnout zbraň (v obchodě zpět) | Q | `;` |
| granát | G | `'` |
| připraven | R | Enter |
| obchod | B | `\` |
| tabulka skóre | Tab | — |
| ukončit zápas (zeptá se) | Esc | — |

V obchodě hráč 1 vybírá čísly nebo myší, hráč 2 šipkami nahoru/dolů a střelbou.
Myš jde použít taky.

## Editor map

Otevři `editor.html` (z menu hry tlačítkem **Editor map**).

- Vlevo vybereš dlaždici: zeď, plošina, pevná bedna, bodáky/láva, voda, budova v pozadí, strom, lampa, start hráče, guma.
- Budovy, stromy a lampy jsou kulisy, dá se jimi procházet. Dům uděláš tak, že do budovy dáš patra z plošin.
- Bedny a lékárničky se nekreslí, ve hře se objevují samy na místech, kde je pod nimi zem nebo plošina.
- Kreslí se štětcem, obdélníkem nebo vyplněním plochy. Pravé tlačítko maže, Ctrl+Z vrací krok zpět.
- **Uložit** uloží mapu v prohlížeči a ve hře se objeví v nabídce map.
- **Vyzkoušet** otevře hru rovnou na téhle mapě.
- **Stáhnout .json** a **Načíst** slouží ke sdílení map s kamarády.

Tipy: postava doskočí asi 4 dlaždice vysoko. Každá mapa má 4 starty (S), pátý start přesune ten nejstarší. Mapu, která má startů víc, srovná tlačítko „Nechat 4 nejlepší“.
Celá mapa se ve hře zmenší na obrazovku, nejlépe vypadá velikost 48×27 (nebo 40×22).

Vlastní mapy jsou uložené jen v daném prohlížeči. Online je ale hostitel pošle ostatním sám.

## Nahrání na GitHub Pages

1. Na https://github.com vytvoř repozitář (např. `prestrelka`, Public).
2. Klikni **uploading an existing file** a přetáhni tam **obsah celé složky** (soubory i složky `css`, `js`, `tools`, `old`).
3. **Commit changes**.
4. **Settings → Pages →** Deploy from a branch, větev `main`, složka `/ (root)` → Save.
5. Za minutu dvě je hra na `https://TVOJE-JMENO.github.io/prestrelka/`.

Novou verzi nahraješ stejně: přetáhneš změněné soubory a dáš Commit.

### Když se online nejde připojit

V menu je tlačítko **Test připojení**. Ať ho zmáčkne každý z vás a podle výsledku:

- **Síťová knihovna se nenačetla:** vypni blokovač reklam pro tuhle stránku a hru otevři z GitHub Pages, ne jako soubor.
- **Signalizační server není dosažitelný:** síť nebo blokovač blokuje `0.peerjs.com`. Zkus jinou síť nebo prohlížeč.
- **STUN nefunguje:** síť blokuje přímé spojení. Pomůže jiná síť (třeba data z mobilu) nebo TURN server.

Hlášky ve hře:
- **„Hostitel neodpovídá“** nebo **„počítače se nedokázaly propojit napřímo“:** našli jste se, ale síť nepustí
  přímé spojení. Pomůže TURN server.

Na stejné Wi-Fi být nemusíte. Když ale sedíte vedle sebe, stejná Wi-Fi je nejjistější způsob, jak spojení vyzkoušet.

### TURN server (spojení přes přísné sítě)

1. Zaregistruj se zdarma na https://www.expressturn.com nebo https://www.metered.ca (Open Relay).
2. V jejich přehledu najdeš adresu serveru, jméno a heslo.
3. Otevři `js/config.js` a doplň je do `FS.TURN`, třeba:

```js
FS.TURN = [
  { urls: ['turn:relay1.expressturn.com:3478?transport=udp', 'turn:relay1.expressturn.com:3478?transport=tcp', 'turns:relay1.expressturn.com:443?transport=tcp'],
    username: 'TVOJE_JMENO', credential: 'TVOJE_HESLO' }
];
```

4. Commitni a pushni. Test připojení pak ukáže „TURN server funguje“.

Jméno a heslo bude vidět v kódu stránky. U bezplatného účtu na hraní s kamarády to nevadí.
