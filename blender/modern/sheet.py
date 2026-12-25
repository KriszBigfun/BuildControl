"""Packs the rendered pictures into sprite sheets the game loads.   python -m modern.sheet <render dir> <game/public/art>"""
import glob, json, os, sys
from PIL import Image, ImageEnhance
src, out = sys.argv[1:3]; os.makedirs(out, exist_ok=True); ART = os.path.join(out, '..', '..', 'src', 'ui', 'art.json'); IDX = json.load(open(ART)) if os.path.exists(ART) else {}  # sheets without new pictures stay as they are


def pop(im, sat, con, br=1.0):
    a = im.getchannel('A'); c = im.convert('RGB'); c = ImageEnhance.Brightness(ImageEnhance.Contrast(ImageEnhance.Color(c).enhance(sat)).enhance(con)).enhance(br); c.putalpha(a); return c


def sheet(name, files, w, h, cols, sat, con, br, q):
    rows = -(-len(files) // cols); o = Image.new('RGBA', (cols * w, rows * h)); ids = []
    for i, f in enumerate(files): im = pop(Image.open(f).convert('RGBA'), sat, con, br).resize((w, h), Image.LANCZOS); o.paste(im, (i % cols * w, i // cols * h)); ids.append(os.path.basename(f)[:-4])
    o.save(f'{out}/{name}.webp', quality=q, method=6, alpha_quality=80); IDX[name] = {'cols': cols, 'rows': rows, 'ids': ids}; print(name, len(ids), o.size, os.path.getsize(f'{out}/{name}.webp') // 1024, 'KB')


g = lambda d: sorted(glob.glob(f'{src}/{d}/*.png'))
if g('th'): sheet('epuletek', g('th'), 176, 132, 11, 1.18, 1.08, 1.0, 80)
if g('tr'): sheet('utak', g('tr'), 176, 132, 8, 1.15, 1.08, 1.0, 80)
if g('ic'): sheet('ikonok', g('ic'), 96, 96, 8, 1.55, 1.14, .96, 86)
if g('pe'): sheet('arcok', g('pe'), 256, 256, 4, 1.35, 1.10, .97, 84)
if os.path.exists(f'{src}/key/key.png') and '--key' in sys.argv: pop(Image.open(f'{src}/key/key.png').convert('RGBA'), 1.2, 1.08).save(f'{out}/cim.webp', quality=82, method=6); print('cim', os.path.getsize(f'{out}/cim.webp') // 1024, 'KB')
json.dump(IDX, open(ART, 'w'))
