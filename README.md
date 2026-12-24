# BuildControl

Magyar nyelvű 3D városépítő játék, amely böngészőben fut, telepítés nélkül.

- `game/`: a játék (TypeScript, three.js, Vite)
- `blender/`: a korábbi Blender-mintakészlet modelljei és renderelő szkriptjei

## Indítás

```sh
cd game
npm install
npm run dev      # fejlesztői szerver
npm run build    # egyetlen önálló fájl: game/dist/index.html
npm test         # szimulációs és geometriai tesztek
```

WebGL 2-t támogató böngésző és hardveres gyorsítás kell hozzá.

## Mi van benne

- 121 épület: színezhető, bővíthető szintekkel és modulokkal, öt szintig fejleszthető
- 57 úttípus és úttervező saját keresztmetszethez; egyenes, íves, folyamatos és rácsos építés, hidak
- 7 közlekedési ág (busz, troli, villamos, metró, vasút, vízibusz, felvonó) saját járatokkal
- öt adófajta, költségvetés, hitelek, nyersanyagláncok és kereskedelem, 18 rendelet, kerületek
- nyolcfejezetes kampány öt döntéssel, valamint szabad játék négy térképen
- napszakok, eső, hó, térképnézetek, mentés a böngészőbe vagy fájlba
- „Következő lépés” tanácsadó, kereshető épületlista, egyszerű és haladó kezelőfelület (Menü)
- élő telkek: kertek, sövények, kocsibeállók, sétálók és forgalom a kamera körül

## A kód felépítése

| Mappa | Tartalom |
|---|---|
| `src/data` | épületek, utak, szabályok adatai |
| `src/sim` | a szimuláció, megjelenítés nélkül, Node alatt is fut |
| `src/geo` | az épületek geometriáját előállító kód |
| `src/render` | three.js megjelenítés |
| `src/ui` | kezelőfelület |

Új épület felvételéhez a `src/data/buildings.ts`, új úthoz a `src/data/roads.ts` bővítése elég.
