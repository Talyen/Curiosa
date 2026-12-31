"""Cuts a boss's wide painting into the layers that move apart in battle.

  python3 scripts/boss-layers.py <masters folder> [boss] [--check=<picture>]

The folder is `Enemies/Bosses 16x9 (2K)` in Drive and holds the 16:9 masters: the finished painting, and a copy with the figure (or its wings) painted out by
Google Flow, which gives real paint behind whatever moves. A layer is drawn round by hand, in the painting's own
1600 by 900, and GrabCut finds the true edge near that line. Paint is grown a little way under the layer in front, so
nothing opens up as they part. Layers go to src/assets/bosses, with where each one lies in layers.json.

Needs opencv-python, numpy and Pillow.
"""
import json, os, sys
import cv2
import numpy as np
from PIL import Image

W, H, OUT = 1600, 900, 0.8
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DEST = os.path.join(ROOT, 'src/assets/bosses')
round_ = lambda r: cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * r + 1,) * 2)
grow = lambda m, r: cv2.dilate(m, round_(r))
soft = lambda m, s: cv2.GaussianBlur(m.astype(np.float32), (0, 0), s)


def load(folder, name):
    return cv2.resize(cv2.imread(os.path.join(folder, name)), (W, H), interpolation=cv2.INTER_AREA)


def shape(points):
    m = np.zeros((H, W), np.uint8)
    cv2.fillPoly(m, [np.array(points)], 1)
    return m


def cut(image, points, band=14):
    """The true edge within a band either side of a hand-drawn one."""
    m = shape(points)
    pad = cv2.copyMakeBorder(m, band, band, band, band, cv2.BORDER_REPLICATE)
    outer, inner = (f(pad, round_(band))[band:-band, band:-band] for f in (cv2.dilate, cv2.erode))
    g = np.where(inner, 1, np.where(outer, np.where(m, 3, 2), 0)).astype(np.uint8)
    cv2.grabCut(image, g, None, np.zeros((1, 65)), np.zeros((1, 65)), 4, cv2.GC_INIT_WITH_MASK)
    return whole(((g == 1) | (g == 3)).astype(np.uint8))


def whole(m):
    """Its largest piece, without pinholes."""
    m = cv2.morphologyEx(cv2.morphologyEx(m, cv2.MORPH_OPEN, np.ones((3, 3))), cv2.MORPH_CLOSE, np.ones((5, 5)))
    _, labels, stats, _ = cv2.connectedComponentsWithStats(m)
    return (labels == 1 + stats[1:, 4].argmax()).astype(np.uint8)


def spread(image, keep):
    """The paint inside `keep`, carried on past its edge, with nothing of whatever covers it."""
    keep = cv2.erode(keep, np.ones((5, 5)))
    _, labels = cv2.distanceTransformWithLabels(1 - keep, cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
    at = np.zeros((labels.max() + 1, 3), np.float32)
    at[labels[keep > 0]] = image[keep > 0]
    far = at[labels]
    far = cv2.GaussianBlur(far, (0, 0), 5)
    return np.where(keep[..., None] > 0, image, far)


def titan(folder):
    im, empty = load(folder, 'stone-titan.jpg'), load(folder, 'titan-empty.jpg')
    rock = cut(empty, [(435, 905), (530, 835), (600, 822), (650, 770), (715, 750), (755, 720), (820, 712), (890, 695), (970, 692), (1000, 730), (1060, 730), (1135, 745), (1180, 685), (1215, 680), (1290, 575), (1400, 475), (1430, 450), (1470, 440), (1485, 370), (1495, 355), (1520, 365), (1552, 300), (1590, 305), (1605, 330), (1605, 905)])
    ridge = cut(im, [(-5, 295), (12, 295), (40, 330), (80, 315), (100, 385), (124, 356), (145, 390), (178, 415), (230, 455), (280, 500), (335, 508), (380, 532), (500, 512), (565, 503), (590, 520), (600, 545), (650, 592), (720, 585), (760, 630), (800, 680), (840, 905), (-5, 905)])
    hand = cut(im, [(666, 818), (698, 742), (728, 692), (775, 676), (806, 692), (835, 666), (885, 674), (907, 706), (942, 680), (988, 692), (1008, 714), (1060, 706), (1160, 655), (1262, 606), (1255, 640), (1215, 680), (1185, 690), (1150, 745), (1115, 780), (1092, 802), (1062, 812), (1042, 835), (1012, 872), (974, 870), (962, 838), (932, 852), (906, 880), (862, 872), (852, 834), (832, 840), (806, 864), (764, 860), (752, 830), (738, 826), (716, 850), (680, 840)], 9)
    near = cut(im, [(1040, 905), (1100, 800), (1150, 745), (1185, 690), (1215, 680), (1290, 575), (1400, 475), (1430, 450), (1470, 440), (1485, 370), (1495, 355), (1520, 365), (1552, 300), (1590, 305), (1605, 330), (1605, 905)]) & (1 - hand)
    body = cut(im, [(285, 510), (300, 400), (330, 300), (370, 235), (405, 155), (450, 150), (535, 138), (550, 110), (585, 80), (600, 60), (620, 20), (650, -5), (890, -5), (915, 60), (935, 30), (970, 50), (1015, 50), (1070, 75), (1140, 100), (1220, 120), (1280, 175), (1300, 240), (1340, 290), (1360, 380), (1395, 425), (1415, 470), (1400, 900), (700, 900), (760, 640), (690, 560), (640, 470), (600, 390), (530, 350), (485, 345), (455, 420), (400, 480), (385, 530)], 22)
    head = cut(im, [(602, 60), (620, 20), (650, -5), (890, -5), (912, 50), (922, 95), (945, 90), (960, 130), (962, 190), (950, 232), (952, 300), (935, 360), (900, 420), (850, 452), (812, 450), (760, 405), (720, 350), (680, 300), (645, 265), (625, 220), (600, 150)]) & body
    down = np.arange(H)[:, None]
    front = ridge | near | hand | ((rock > 0) & (down > 770)).astype(np.uint8)
    seen = body & (1 - grow(front, 5))
    # What the ridge hides goes on straight down, and his flank down and to the right as it is painted, so nothing pokes out as he rises.
    below, slant = np.zeros((141, 5), np.uint8), np.zeros((141, 141), np.uint8)
    below[:71] = 1
    cv2.line(slant, (70, 70), (10, 0), 1, 5)
    under = cv2.dilate(body, below)
    under[:, :830] = cv2.dilate(body, slant)[:, :830]
    under[:, :560] = 0
    whole_body = seen | (under & front) | (body & front)
    whole_body[430:, 560:] = cv2.morphologyEx(whole_body, cv2.MORPH_CLOSE, round_(9))[430:, 560:]
    # The far arm sinks into mist, as painted.
    fade = whole_body.astype(np.float32)
    fade[:, :560] *= np.clip((492 - down) / 95, 0, 1) ** 1.3
    core = seen & (1 - grow(head, 4))
    core[540:, 640:840] &= cv2.erode(seen, round_(11))[540:, 640:840]
    yield 'sky', spread(empty, 1 - grow(ridge | rock, 12)), None
    yield 'body', spread(im, core), fade
    yield 'head', im, head
    yield 'ridge', spread(im, ridge & (1 - grow(rock, 7))), ridge | (grow(ridge, 40) & rock)
    yield 'rock', empty, rock
    yield 'hand', im, hand
    yield 'near', spread(im, near & (1 - grow(hand, 4))), near
    # Where the waterfall runs, drawn by hand, thinning into its own spray.
    fall = cv2.resize(cv2.imread(os.path.join(folder, 'titan-fall.png'), 0), (W, H)) / 255
    yield 'fall', np.full_like(im, 255), fall * np.clip((668 - down) / 110, 0, 1)
    # Loose stones under his fingers, cut from the rock they lie on.
    for n, (x, y, r) in enumerate([(730, 790, 20), (800, 800, 15), (905, 810, 18), (1000, 815, 13), (760, 772, 11)]):
        t = np.arange(7) / 7 * 2 * np.pi + n
        stone = shape(np.int32(np.stack([x + r * np.cos(t) * (1 + 0.2 * np.sin(5 * t)), y + r * 0.75 * np.sin(t)], 1)))
        ink = stone & (1 - cv2.erode(stone, round_(1)))
        yield f'stone{n}', np.where(ink[..., None] > 0, (34, 20, 38), empty * 1.12), stone


def seraph(folder):
    im, bare = load(folder, 'seraph.jpg'), load(folder, 'seraph-bare.jpg')
    side = [(800, 100), (740, 112), (715, 170), (660, 185), (610, 215), (560, 235), (520, 255), (528, 330), (545, 365), (505, 385), (540, 430), (575, 475), (560, 545), (580, 650), (590, 760), (615, 800), (560, 905)]
    figure = cut(bare, side + [(1025, 905), (1075, 865), (1085, 800), (1120, 795), (1145, 905), (1180, 800), (1140, 700), (1060, 610), (1030, 480), (1060, 430), (1095, 385), (1070, 345), (1080, 260), (1030, 225), (965, 215), (965, 185), (900, 170), (860, 112)], 26)
    # Sky shows between the locks of hair, and between feathers.
    blue = lambda a: ((a[..., 0].astype(int) - a[..., 2]) > 45).astype(np.uint8)
    figure &= 1 - blue(bare)
    figure[790:, 1050:1125] &= bare[790:, 1050:1125, 1] < 110
    apart = np.linalg.norm(cv2.cvtColor(im, cv2.COLOR_BGR2LAB).astype(float) - cv2.cvtColor(bare, cv2.COLOR_BGR2LAB), axis=2)
    wings = cv2.morphologyEx((cv2.GaussianBlur(apart, (0, 0), 1) > 16).astype(np.uint8) & (1 - figure), cv2.MORPH_CLOSE, np.ones((7, 7)))
    lines, _ = cv2.findContours(wings, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    wings[:] = 0
    cv2.drawContours(wings, [c for c in lines if cv2.contourArea(c) > 4000], -1, 1, -1)
    wings &= 1 - (figure | blue(im))
    high = [(-5, 305), (285, 305), (395, 290), (450, 303), (500, 343), (545, 378), (700, 385)]
    low = [(-5, 592), (430, 590), (500, 583), (560, 572), (700, 565)]
    parts = {'high': shape([(-5, -5), (800, -5), (800, 385)] + high[::-1]), 'mid': shape(high + low[::-1]), 'low': shape(low + [(800, 905), (-5, 905)])}
    clouds = soft(((bare[..., 2].astype(int) - bare[..., 0] > 6).astype(np.uint8)), 1.5) > 0.5
    clouds = cv2.morphologyEx(clouds.astype(np.uint8), cv2.MORPH_OPEN, round_(5)) & (1 - grow(figure, 3))
    clouds[:200] = 0
    yield 'sky', smooth_under(bare, grow(clouds | figure, 9) | cv2.circle(np.zeros((H, W), np.uint8), (800, 190), 160, 1, -1)), None
    yield 'clouds', spread(bare, clouds & (1 - grow(figure, 6))), clouds | (grow(clouds, 60) & grow(figure, 6))
    for name in ('high', 'low', 'mid'):
        for left in (True, False):
            region = parts[name] if left else parts[name][:, ::-1]
            m = wings & region
            m = whole(m)
            under = figure.copy()
            under[:235] = 0  # only locks of hair up there, too thin to hide anything
            tucked = grow(m, 34) & under
            tucked |= cv2.morphologyEx(cv2.copyMakeBorder(m, 40, 40, 40, 40, cv2.BORDER_CONSTANT), cv2.MORPH_CLOSE, round_(18))[40:-40, 40:-40] & grow(figure, 2)
            if name != 'mid':
                tucked |= grow(m, 12) & wings & (1 - region)
            yield f"{name}-{'left' if left else 'right'}", spread(im, m), m | tucked
    yield 'figure', bare, figure
    # The same cloud, turned over and joined to itself, streams past without an end.
    bank = np.dstack([spread(bare, clouds & (1 - grow(figure, 6))), clouds * 255.0]).astype(np.float32)[300:, :540]
    bank[..., 3] *= np.clip(np.arange(600) / 140, 0, 1)[:, None]
    tile = cv2.resize(np.hstack([bank, bank[:, ::-1]]), (W, H))
    yield 'stream', cv2.GaussianBlur(tile[..., :3], (0, 0), 3), cv2.GaussianBlur(tile[..., 3], (0, 0), 5) / 255


def smooth_under(image, hole):
    """Open sky where something stood: far colors flow in, so no edge is left."""
    keep = (1 - hole).astype(np.float32)
    out, w = np.zeros((H, W, 3), np.float32), np.zeros((H, W, 1), np.float32)
    for s in (20, 60, 180):
        k = soft(keep, s)[..., None]
        c = soft(image * keep[..., None], s)
        take = np.clip(k * 4, 0, 1) * (1 - w)
        out += take * c / np.maximum(k, 1e-4)
        w += take
    out /= np.maximum(w, 1e-4)
    edge = soft(hole, 3)[..., None]
    return image * (1 - edge) + out * edge


def save(boss, layers):
    os.makedirs(DEST, exist_ok=True)
    places, seen = {}, []
    w, h = round(W * OUT), round(H * OUT)
    for name, paint, mask in layers:
        paint = np.clip(paint, 0, 255).astype(np.uint8)
        file = os.path.join(DEST, f'{boss}-{name}.webp')
        rgb = Image.fromarray(cv2.cvtColor(paint, cv2.COLOR_BGR2RGB)).resize((w, h), Image.LANCZOS)
        box = (0, 0, w, h)
        if mask is not None:
            alpha = Image.fromarray((soft(mask, 0.9) * 255).astype(np.uint8)).resize((w, h), Image.LANCZOS)
            rgb.putalpha(alpha)
            if name != 'stream':  # a tile keeps its full size, so it still meets itself
                box = alpha.point(lambda v: 255 if v > 4 else 0).getbbox()
                rgb = rgb.crop(box)
        rgb.save(file, quality=88, method=6)
        places[name] = [round(100 * v, 3) for v in (box[0] / w, box[1] / h, (box[2] - box[0]) / w, (box[3] - box[1]) / h)]
        view = paint if mask is None else (paint * soft(mask, 0.9)[..., None] + np.array([90, 200, 90]) * (1 - soft(mask, 0.9)[..., None])).astype(np.uint8)
        seen.append(cv2.resize(view, (640, 360), interpolation=cv2.INTER_AREA))
    return places, seen


if __name__ == '__main__':
    folder = sys.argv[1]
    only = [a for a in sys.argv[2:] if not a.startswith('--')]
    check = next((a.split('=')[1] for a in sys.argv if a.startswith('--check=')), None)
    record = os.path.join(DEST, 'layers.json')
    places = json.load(open(record)) if os.path.exists(record) else {}
    for boss, make in {'stone-titan': titan, 'seraph': seraph}.items():
        if only and boss not in only:
            continue
        cv2.setRNGSeed(1)  # GrabCut picks at random, so each run cuts alike
        places[boss], seen = save(boss, make(folder))
        if check:
            seen += [np.zeros_like(seen[0])] * (-len(seen) % 3)
            cv2.imwrite(check.replace('.jpg', f'-{boss}.jpg'), np.vstack([np.hstack(seen[i:i + 3]) for i in range(0, len(seen), 3)]))
    with open(record, 'w') as f:
        json.dump(places, f, indent=1)
        f.write('\n')
