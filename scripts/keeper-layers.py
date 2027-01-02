"""Cuts a shopkeeper's painting into the layers that move apart in the shop.

  python3 scripts/keeper-layers.py <masters folder> [keeper] [--check=<picture>]

As scripts/boss-layers.py, whose tools it uses, but in the shopkeeper's own 1600 by 1200. The folder holds
`<keeper>.png` and, where something large moves, `<keeper>-empty.png`: the same painting with the shopkeeper painted out.
Layers go to src/assets/keepers, with where each one lies in layers.json.
"""
import json, os, sys
import cv2
import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DEST = os.path.join(ROOT, 'src/assets/keepers')
W, H, OUT = 1600, 1200, 1
tools = {'__file__': os.path.join(ROOT, 'scripts/boss-layers.py')}
exec(open(tools['__file__']).read().split('def titan')[0], tools)
tools['W'], tools['H'] = W, H
cut, shape, spread, grow, soft = (tools[k] for k in ('cut', 'shape', 'spread', 'grow', 'soft'))
shrink = lambda m, r: cv2.erode(m, tools['round_'](r))


def disc(x, y, r):
    m = np.zeros((H, W), np.uint8)
    cv2.circle(m, (x, y), r, 1, -1)
    return m


def load(folder, name):
    return cv2.resize(cv2.imread(os.path.join(folder, name)), (W, H), interpolation=cv2.INTER_AREA)


def magpie(folder):
    im = load(folder, 'magpie.png')
    at = lambda points: [(round(x * W / 2212), round(y * W / 2212)) for x, y in points]
    head = cut(im, at([(985, 190), (1100, 205), (1190, 255), (1220, 290), (1290, 350), (1340, 440), (1325, 480), (1280, 540), (1235, 595), (1180, 625), (1130, 690), (1110, 735), (1040, 765), (985, 765), (930, 710), (905, 705), (868, 640), (800, 690), (780, 600), (790, 560), (735, 420), (760, 340), (830, 250), (900, 210)]), 8)
    bird = cut(im, at([(985, 190), (1100, 205), (1190, 255), (1290, 350), (1345, 450), (1420, 530), (1560, 610), (1680, 720), (1790, 860), (1900, 1000), (2045, 1225), (2170, 1445), (2060, 1445), (1800, 1390), (1730, 1470), (1650, 1495), (1520, 1500), (1400, 1510), (1250, 1420), (1130, 1500), (1020, 1540), (1005, 1530), (1060, 1440), (1000, 1420), (860, 1520), (845, 1505), (880, 1460), (930, 1420), (860, 1390), (775, 1390), (880, 1300), (930, 1250), (1020, 1200), (990, 1150), (900, 1060), (845, 930), (828, 830), (880, 740), (905, 705), (868, 640), (800, 690), (780, 600), (735, 420), (760, 340), (830, 250), (900, 210)]), 12) | head
    # His own throat stays on the body, so a turned head never opens a gap.
    throat = shape([(665, 475), (760, 430), (960, 330), (968, 400), (880, 475), (800, 556), (715, 556), (665, 520)]) & shrink(bird, 3)
    body = (bird & (1 - head)) | (throat & head)
    body[:500, :650] = 0
    iris = disc(741, 276, 35)
    glass = cv2.inpaint(im, grow(iris, 2), 9, cv2.INPAINT_TELEA)
    yield 'room', spread(im, 1 - grow(bird, 16)), None
    yield 'body', im, body
    yield 'head', glass, head
    yield 'iris', im, iris
    yield 'drawer-a', im, cut(im, at([(168, 185), (215, 158), (380, 190), (378, 330), (350, 342), (170, 325)]), 5)
    yield 'drawer-b', im, cut(im, at([(340, 545), (365, 510), (415, 512), (450, 520), (480, 498), (505, 520), (537, 535), (535, 672), (405, 674), (340, 668)]), 5)
    yield 'drawer-c', im, cut(im, at([(640, 835), (690, 820), (710, 830), (725, 805), (765, 825), (803, 830), (803, 960), (690, 965), (640, 955)]), 5)
    yield 'flame', im, cut(im, at([(318, 905), (338, 965), (345, 1010), (335, 1038), (300, 1038), (292, 1010), (300, 965)]), 4)

    hsv = cv2.cvtColor(im, cv2.COLOR_BGR2HSV).astype(np.float32)
    light = im.astype(np.float32).max(2) / 255
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    figure, mine, top = bird.astype(np.float32), (body & (1 - (head & (1 - throat)))).astype(np.float32), head.astype(np.float32)

    # Him as he looks when the lamp burns high: warm, strongest near it and along every edge that faces it.
    near = np.clip(1.25 - np.hypot(xx - 230, (yy - 720) * 0.9) / 900, 0, 1)
    facing = np.clip(cv2.GaussianBlur(figure, (0, 0), 26) - cv2.GaussianBlur(np.roll(figure, 46, 1), (0, 0), 26), 0, 1)
    warm = np.clip(im * np.array([1.1, 1.55, 2.0]) + np.array([6, 22, 46]) * light[..., None], 0, 255)
    lamp = np.clip(near * 0.75 + facing * 1.1, 0, 1) * (0.35 + 0.65 * np.clip(light * 2.2, 0, 1))
    yield 'lit-room', warm, 0.62 * np.clip(near * 1.3, 0, 1) ** 1.5 * np.clip(light * 2.6, 0, 1) * (1 - grow(bird, 3))
    yield 'lit-body', warm, lamp * mine
    yield 'lit-head', warm, lamp * top
    # And by the window behind him, blue along his back.
    away = np.clip(cv2.GaussianBlur(figure, (0, 0), 20) - cv2.GaussianBlur(np.roll(np.roll(figure, -40, 1), 26, 0), (0, 0), 20), 0, 1)
    cool = np.clip(im * np.array([2.3, 1.75, 1.3]) + np.array([64, 40, 20]) * (0.3 + light[..., None]), 0, 255)
    yield 'cool-body', cool, np.clip(away * 1.5, 0, 1) * mine
    yield 'cool-head', cool, np.clip(away * 1.5, 0, 1) * top

    # The colors in his feathers, turned up, in slanting bands for a shine to cross him one after another.
    hue, sat = hsv[..., 0], hsv[..., 1] / 255
    plume = ((hue > 72) & (hue < 149)).astype(np.float32) * np.clip((sat - 0.18) * 5, 0, 1) * np.clip((light - 0.13) * 5, 0, 1)
    plume *= 1 - grow(disc(739, 273, 78), 2)
    plume = cv2.GaussianBlur(plume, (0, 0), 1.2)
    hsv2 = hsv.copy(); hsv2[..., 1] = np.clip(hsv[..., 1] * 1.35, 0, 255); hsv2[..., 2] = np.clip(hsv[..., 2] * 1.7 + 26, 0, 255)
    shine = cv2.cvtColor(hsv2.astype(np.uint8), cv2.COLOR_HSV2BGR)
    along = xx * 0.78 + yy * 0.62
    for i in range(7):
        band = np.exp(-((along - (620 + i * 165)) / 105) ** 2)
        yield f'sheen-{i}', shine, plume * band * (top if i < 3 else mine)

    # An eyelid for the eye behind the glass, of his own brow feathers, with a dark lash along its edge; and the other eye, shut.
    lid = im.copy()
    lid[233:323, 694:788] = cv2.resize(im[205:270, 596:664], (94, 90), interpolation=cv2.INTER_CUBIC) * 0.78
    fold = np.hypot(xx - 741, (yy - 255) * 1.0)
    lid = lid * (1 - 0.45 * np.clip((fold - 24) / 30, 0, 1))[..., None]
    seat = disc(741, 277, 41)
    edge = (seat & (1 - shrink(seat, 5)) & (yy > 283)).astype(np.float32)[..., None]
    yield 'lid', lid * (1 - edge) + np.array([14, 9, 8]) * edge, seat
    hole = shape([(549, 320), (566, 319), (580, 328), (584, 350), (581, 360), (566, 362), (554, 348)])
    shut = spread(im, 1 - grow(hole, 3)) * 0.55 + np.array([38, 26, 22]) * 0.45
    cv2.polylines(shut, [np.array([(550, 340), (558, 350), (569, 356), (583, 356)])], False, (10, 7, 6), 3, cv2.LINE_AA)
    yield 'shut', shut, hole
    yield 'pupil', im, disc(740, 275, 20)


KEEPERS = {'magpie': magpie}


def save(keeper, name, image, mask, places):
    path = os.path.join(DEST, f'{keeper}-{name}.webp')
    rgb = cv2.cvtColor(image.astype(np.uint8), cv2.COLOR_BGR2RGB)
    if mask is None:
        Image.fromarray(rgb).save(path, quality=84, method=6)
        places[name] = [0, 0, 100, 100]
        return
    alpha = np.clip(soft(mask, 0.9), 0, 1)
    ys, xs = np.where(alpha > 0.01)
    x0, y0, x1, y1 = xs.min(), ys.min(), xs.max() + 1, ys.max() + 1
    Image.fromarray(np.dstack([rgb, (alpha * 255).astype(np.uint8)])[y0:y1, x0:x1]).save(path, quality=86, method=6, exact=False)
    places[name] = [round(float(v), 3) for v in (x0 / W * 100, y0 / H * 100, (x1 - x0) / W * 100, (y1 - y0) / H * 100)]


if __name__ == '__main__':
    names = [a for a in sys.argv[2:] if not a.startswith('--')] or list(KEEPERS)
    check = next((a.split('=')[1] for a in sys.argv if a.startswith('--check=')), None)
    os.makedirs(DEST, exist_ok=True)
    book = os.path.join(DEST, 'layers.json')
    places = json.load(open(book)) if os.path.exists(book) else {}
    for keeper in names:
        mine, seen = {}, []
        for name, image, mask in KEEPERS[keeper](sys.argv[1]):
            save(keeper, name, image, mask, mine)
            a = np.ones((H, W, 1)) if mask is None else np.clip(soft(mask, 0.9), 0, 1)[..., None]
            seen.append(cv2.resize((image * a + np.array([60, 200, 60]) * (1 - a)).astype(np.uint8), (533, 400)))
        places[keeper] = mine
        if check:
            while len(seen) % 3: seen.append(np.zeros_like(seen[0]))
            cv2.imwrite(check, np.vstack([np.hstack(seen[i:i + 3]) for i in range(0, len(seen), 3)]))
    json.dump(places, open(book, 'w'), indent=1)
