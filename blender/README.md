# BuildControl – Blender-minta

Kóddal generált, paraméterezhető modellkészlet a városépítő játékhoz: 10 épület, 6 útelem,
utcabútorok, fák és járművek. Külső modell vagy textúra nincs benne, minden innen készül.

| Mappa | Tartalom |
|---|---|
| `buildkit/` | A generátorok: `buildings.py` (épületek), `street.py` (utak, utcabútor, fák, járművek), `city.py` (mintaváros), `textures.py`, `core.py`, `stage.py` |
| `textures/` | Csempézhető PBR textúrák: `_col` szín, `_nrm` normál (OpenGL), `_orm` takarás/érdesség/fém, `_emi` éjszakai ablakfény |
| `export/` | Mind a 33 elem glTF-ben, a közös `textures/` mappára hivatkozva. A két mappát együtt kell mozgatni. |
| `renders/` | Renderelt képek |

## Használat

Python 3.13 kell hozzá, telepített Blender nem.

```bash
pip install -r requirements.txt
python build.py textures                       # textúrák újragenerálása
python build.py export                         # minden modell exportja
python build.py export modern_villa            # csak a megadott elem(ek)
python build.py render buildings:sorhaz,gyar   # épületképek
python build.py render city:street,night       # mintaváros: nappal, utcaszint, éjjel
python build.py render roads | props | variants
python build.py render city 0.3                # gyors, kis felbontású próba
```

## Testreszabás

Minden épület egy függvény, a kinézetét a paraméterei adják:

```python
from buildkit import buildings as B

B.family_house(w=13, wall="brick_yellow", roof="slate", dormers=3, pitch=48)
B.modern_apartment(floors=10, wall="plaster#e5b98a", accent="concrete", balconies=False)
B.office_tower(floors=24, glass="win_green", frame="white", podium=False)
```

Bármelyik textúra színezhető a `név#rrggbb` formával, például `plaster#c7d3cf`.

## Méretek és szabályok

- 1 egység = 1 méter, Z felfelé, az épületek homlokzata -Y felé néz, az origó a telek közepe a talajszinten.
- Az útelemek 20 × 20 m-esek (12 m úttest, 2 × 4 m járda), így egymáshoz illeszthetők. A sugárút 32 m széles.

## Ami még hiányzik a játékhoz

- LOD-ok (távolról egyszerűbb modellek) és ütközési hálók.
- Unreal-importálás kipróbálása. A glTF-fájlokat eddig csak Blenderbe visszatöltve ellenőriztem.
- A `_nrm` textúrák OpenGL-irányúak, az Unreal DirectX-irányút vár. Ha importkor fordítva jelennek meg a domborulatok, a zöld csatornát kell megfordítani.
- Emberek és állatok. A járművek és a fák egyszerűek, közelre jobb modellek kellenek.
