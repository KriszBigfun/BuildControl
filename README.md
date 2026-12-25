# BuildControl

Magyar nyelvű 3D városépítő játék, amely böngészőben fut, telepítés nélkül.

- `game/`: a játék (TypeScript, three.js, Vite)
- `blender/modern/`: a játék grafikája Blenderben: felületek, fák, járművek, menüképek, ikonok, arcképek
- `blender/` többi része: a korábbi mintakészlet

## Indítás

```sh
cd game
npm install
npm run dev      # fejlesztői szerver
npm run build    # game/dist: index.html, art/ (képek) és audio/ (hang); a három együtt kell
npm test         # szimulációs és geometriai tesztek
```

WebGL 2-t támogató böngésző és hardveres gyorsítás kell hozzá.

## Mi van benne

- 121 épület: színezhető, bővíthető szintekkel és modulokkal, öt szintig fejleszthető
- 57 úttípus és úttervező saját keresztmetszethez; egyenes, íves, folyamatos és rácsos építés, hidak, völgyhidak, alagutak
- domborzat: lejtőt követő utak, teraszos telkek támfallal, tereprendezés (emelés, süllyesztés, simítás, szintezés)
- 7 közlekedési ág (busz, troli, villamos, metró, vasút, vízibusz, felvonó) saját járatokkal, garázsokkal, éjszakai és városon kívüli járatokkal
- csomópontok: jobbkéz-szabály, elsőbbség, stoptábla vagy jelzőlámpa saját fázisidőkkel, sávonként állítható kanyarodás, körforgalmak, négyféle autópálya-csomópont
- szabálykövető forgalom: a járművek, kerékpárok és gyalogosok elsőbbséget adnak, követési távolságot tartanak, és nem mennek át egymáson
- önkormányzat: naponta testületi ülés öt párttal, lobbizás, vétó, bizalmi csoportok, kampány, vita és választás; szabad játékban kikapcsolható
- öt adófajta, költségvetés, hitelek, nyersanyagláncok és kereskedelem, 18 rendelet, kerületek
- Életút mód: saját karakterrel, egyszerű lakóként indulsz egy magától fejlődő városban, pártot alapítasz, ellenzéki képviselő leszel, majd polgármester (az Ugrás gomb a következő eseményig tekeri az időt)
- élő lakók: saját stílus, napi és heti rutin, öregedés, családok
- nyolcfejezetes kampány öt döntéssel, valamint szabad játék öt térképen
- idő: egy játéknap 15 valódi perc, egy évszak 16 nap (4 óra); a kampányban a növekedés és az események másfélszer lassabbak
- napszakok, eső, hó, térképnézetek, mentés a böngészőbe vagy fájlba
- négy rádióadó műsorvezetőkkel, hírekkel és kitalált reklámokkal, magyarul beszélő szereplők, narrált kampány
- „Mi a következő lépés?” tanácsadó, kereshető épületlista, egyszerű és haladó kezelőfelület (Menü)
- látvány: elágazó fák levélmintás lombbal, valódi mélységű falak és tetők, lágy árnyék, tükröződő és folyó víz, fénysugarak, hajnali pára, évszakok; négy minőségi szint
- gépigény: a játék a videokártya alapján választ minőséget, menet közben igazít rajta, 60 (vagy 30) képkockára korlátozza magát, szünetben és háttérben ritkábban rajzol
- élő telkek: kertek, sövények, kocsibeállók, sétálók és forgalom a kamera körül

## A kód felépítése

| Mappa | Tartalom |
|---|---|
| `src/data` | épületek, utak, szabályok adatai |
| `src/sim` | a szimuláció, megjelenítés nélkül, Node alatt is fut |
| `src/geo` | az épületek geometriáját előállító kód |
| `src/render` | three.js megjelenítés |
| `src/ui` | kezelőfelület |
| `src/audio` | rádió, beszéd, hanghatások; a szövegek a `script.ts`-ben |
| `tools/audio` | a zene, a hatások és a beszéd előállítása (Piper TTS, CC0 magyar hangok) |
| `tools/art` | az épületek és utak kiadása a Blender-képekhez |

Új épület felvételéhez a `src/data/buildings.ts`, új úthoz a `src/data/roads.ts` bővítése elég.

## Blender-grafika újragenerálása

A `blender` mappából, a `bpy` Python-modullal:

```sh
python -m modern.tiles           # felületek (egy is megadható: python -m modern.tiles grass)
python -m modern.forest          # fák, levelek, sziklák
python -m modern.growth          # fűfélék, páfrány, nád, vadvirág, búza
python -m modern.kit             # járművek, utcabútorok
(cd ../game && ART_OUT=/tmp/art npx vitest run --config tools/art/vitest.config.ts)
python -m modern.thumbs /tmp/art /tmp/lap/th b   # épületképek; utak: /tmp/lap/tr r
python -m modern.icons /tmp/lap/ic icons         # ikonok; arcképek: /tmp/lap/pe people
python -m modern.sheet /tmp/lap ../game/public/art
```
