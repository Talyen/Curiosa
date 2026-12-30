"""Finds Curio paintings that come apart when their figure steps out of the card.

Each painting in src/assets/cabinet is a figure and the place behind it. Growing the figure alone can tear
something painted as joined to it (an idol's horns from the trees), or uncover paint invented behind it. Growing
the place by the same amount can do neither. So this measures both faults and settles how each Curio moves:

  step   the figure comes out alone (the default, not written down)
  near   the place comes along with it, because the figure can't leave it cleanly
  sway   it hangs from the top of the painting, and swings to rest without growing
  ring   it swings from its own crown
  float  it hovers
  land   it is heavy, and drops into place

The first three are measured. The others are chosen below, and only hold for a painting that measures clean.

  npm run audit:curios             fails if a painting needs a different movement from the one recorded
  npm run audit:curios -- --write  measures and records them (after repainting or adding a Curio)

Needs numpy, scipy and Pillow.
"""
import json, os, sys
import numpy as np
from PIL import Image
from scipy import ndimage as nd

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FILE = os.path.join(ROOT, 'src/assets/cabinet/curios.json')
W, H = 480, 640
# Outline torn, as a percentage of the card's width, and card smudged, as a percentage of its area.
MAX_TORN, MAX_SMUDGED = 3.2, 0.8
CHOSEN = {
    'courtly-bell': 'ring',
    'harlequin-mask': 'float', 'four-pointed-star': 'float',
    'unbroken-seal': 'land', 'null-prism': 'land', 'mimics-tooth': 'land', 'gilded-egg': 'land', 'tally-stick': 'land', 'amber-matrix': 'land', 'chimera-crest': 'land',
}
yy, xx = np.mgrid[0:H, 0:W].astype(float)


def lab(im):
    a = np.asarray(im.convert('RGB').resize((W, H), Image.LANCZOS), float) / 255
    a = np.where(a > 0.04045, ((a + 0.055) / 1.055) ** 2.4, a / 12.92)
    x = a @ np.array([[0.4124, 0.3576, 0.1805], [0.2126, 0.7152, 0.0722], [0.0193, 0.1192, 0.9505]]).T / np.array([0.9505, 1, 1.089])
    f = np.where(x > 0.008856, np.cbrt(x), 7.787 * x + 16 / 116)
    return np.stack([116 * f[..., 1] - 16, 500 * (f[..., 0] - f[..., 1]), 200 * (f[..., 1] - f[..., 2])], -1)


def at(a, y, x):
    return a[np.clip(np.round(y).astype(int), 0, H - 1), np.clip(np.round(x).astype(int), 0, W - 1)]


def torn(mask, whole, place, foot, rise):
    """Outline that had no edge in the painting, and gets one once the figure has moved off it."""
    fx, fy = foot
    on = mask > 0.5
    gy, gx = np.gradient(nd.gaussian_filter(mask, 2))
    n = np.hypot(gx, gy) + 1e-6
    y, x = np.nonzero(on & ~nd.binary_erosion(on, border_value=1))
    ny, nx = (-gy / n)[y, x] * 5, (-gx / n)[y, x] * 5
    inside = at(whole, y - ny, x - nx)
    before = np.linalg.norm(inside - at(whole, y + ny, x + nx), axis=1)
    to_y, to_x = fy + (y - fy) * rise, fx + (x - fx) * rise
    after = np.linalg.norm(inside - at(place, to_y + ny, to_x + nx), axis=1)
    seen = (to_y > 8) & (to_y < H - 8) & (to_x > 8) & (to_x < W - 8) & (np.hypot(to_y - y, to_x - x) > 7)
    return 100 * (seen & (before < 14) & (after - before > 14)).sum() / W


def smudged(mask, place, foot, rise):
    """Invented paint that is uncovered and isn't an even tone, like open sky."""
    fx, fy = foot
    covered = at(mask, fy + (yy - fy) / rise, fx + (xx - fx) / rise) > 0.5
    slope = sum(np.hypot(*np.gradient(nd.gaussian_filter(place[..., c], 5))) for c in range(3))
    return 100 * (~covered & nd.binary_dilation(mask > 0.4, iterations=4) & (slope > 0.8)).sum() / (W * H)


def measure(name, about):
    layer = lambda which: Image.open(os.path.join(ROOT, f'src/assets/cabinet/{name}-{which}.webp'))
    mask = np.asarray(layer('fig').convert('RGBA').resize((W, H), Image.LANCZOS))[..., 3] / 255
    whole, place = lab(Image.open(os.path.join(ROOT, f'src/assets/curios/{name}.webp'))), lab(layer('bg'))
    foot, rise = (about['foot'][0] * W, about['foot'][1] * H), max(1.12, about['rise'])
    t, s = torn(mask, whole, place, foot, rise), smudged(mask, place, foot, rise)
    top = np.nonzero((mask[:3] > 0.5).any(0))[0]
    clean = t <= MAX_TORN and s <= MAX_SMUDGED
    if len(top):
        return 'sway', [round((top.min() + top.max()) / 2 / W, 3), 0], t, s
    if clean and CHOSEN.get(name) == 'ring':
        return 'ring', [round(about['box'][0] + about['box'][2] / 2, 3), about['box'][1]], t, s
    return (CHOSEN.get(name, 'step') if clean else 'near'), None, t, s


def main():
    curios = json.load(open(FILE))
    wrong = []
    for name, about in curios.items():
        way, hang, t, s = measure(name, about)
        if CHOSEN.get(name, way) != way:
            print(f'{name} was chosen to {CHOSEN[name]}, but it comes apart, so it has to be {way}.')
        if about.get('way', 'step') != way:
            wrong.append(f'{name}: recorded as {about.get("way", "step")}, needs {way} (torn {t:.1f}, smudged {s:.1f})')
        about.pop('way', None)
        about.pop('hang', None)
        if way != 'step':
            about['way'] = way
        if hang:
            about['hang'] = hang
    if '--write' in sys.argv:
        with open(FILE, 'w') as f:
            f.write('{\n' + ',\n'.join(f'  {json.dumps(k)}: {json.dumps(v)}' for k, v in curios.items()) + '\n}\n')
    elif wrong:
        print('\n'.join(wrong))
        sys.exit(1)
    ways = {}
    for name, about in curios.items():
        ways.setdefault(about.get('way', 'step'), []).append(name)
    for way, names in sorted(ways.items()):
        print(f'{way:6}{len(names):3}  {" ".join(names)}')


main()
