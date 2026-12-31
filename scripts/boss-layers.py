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


def matte(full, empty, at=14, least=60):
    """What stands in the finished painting and not in the empty one, with its holes and no specks."""
    lab = lambda a: cv2.cvtColor(a, cv2.COLOR_BGR2LAB).astype(np.float32)
    m = (cv2.GaussianBlur(np.linalg.norm(lab(full) - lab(empty), axis=2), (0, 0), 1) > at).astype(np.uint8)
    m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, round_(3))
    for value in (1, 0):  # specks of figure, then pinholes in it
        _, labels, stats, _ = cv2.connectedComponentsWithStats((m == value).astype(np.uint8))
        m[np.isin(labels, 1 + np.flatnonzero(stats[1:, 4] < least * (12 if value else 4)))] = 1 - value
    return m


def bear(folder):
    im, empty = load(folder, 'iron-bear.jpg'), load(folder, 'bear-empty.jpg')
    about = shape([(300, 790), (340, 600), (350, 450), (400, 290), (540, 180), (700, 90), (800, 50), (920, 50), (1040, 150), (1140, 230), (1160, 400), (1260, 600), (1262, 725), (1210, 775), (1100, 740), (1070, 640), (1000, 600), (900, 590), (850, 700), (910, 750), (890, 840), (760, 855), (680, 800), (560, 790)])
    figure = matte(im, empty, 11) & about
    figure &= 1 - shape([(548, 603), (565, 630), (612, 735), (625, 775), (490, 775), (462, 700), (505, 640)])
    figure &= 1 - shape([(852, 592), (925, 575), (1000, 566), (1022, 606), (1078, 640), (1085, 700), (960, 712), (905, 745), (850, 700), (838, 660)])
    head = cut(im, [(785, 260), (800, 235), (830, 228), (862, 250), (900, 235), (955, 232), (1035, 250), (1060, 235), (1095, 230), (1118, 255), (1112, 300), (1095, 330), (1105, 400), (1085, 460), (1040, 500), (1005, 520), (1000, 555), (950, 577), (905, 555), (890, 510), (850, 490), (810, 430), (788, 400), (795, 330), (800, 300)], 9)
    # Behind the head is the dark of his neck.
    neck = head & cv2.erode(figure | head, round_(16))
    neck &= shape([(790, 230), (1115, 230), (1110, 400), (1060, 500), (1000, 535), (900, 535), (840, 490), (790, 400)])
    figure &= 1 - ((im[..., 2] > 105) & (im[..., 0] < im[..., 2] * 0.75) & (np.arange(H)[:, None] > 535) & (np.arange(W) > 780) & (np.arange(W) < 1010)).astype(np.uint8)
    cheek = shape([(780, 280), (870, 280), (900, 500), (840, 500), (780, 420)])
    neck |= grow(head, 14) & cheek
    paint = np.where((grow(head, 5) | (grow(head, 14) & cheek))[..., None] > 0, (14, 11, 10), im)
    ground = cut(empty, [(-5, 655), (100, 655), (240, 735), (400, 770), (620, 735), (900, 730), (1000, 695), (1200, 715), (1310, 720), (1345, 765), (1400, 745), (1440, 700), (1605, 650), (1605, 905), (-5, 905)], 14)
    yield 'sky', empty, None
    yield 'ground', empty, ground
    yield 'body', paint, whole(cv2.morphologyEx((figure & (1 - head)) | neck, cv2.MORPH_OPEN, round_(3)))
    yield 'head', im, head


def countess(folder):
    im, bare, empty = (load(folder, n + '.jpg') for n in ('blood-countess', 'countess-bare', 'countess-empty'))
    figure = cut(bare, [(-5, 545), (80, 555), (200, 575), (200, 470), (240, 445), (330, 540), (330, 440), (265, 430), (265, 360), (340, 310), (330, 250), (400, 215), (490, 180), (600, 190), (660, 100), (740, 50), (820, 38), (900, 65), (960, 120), (985, 190), (1050, 240), (1130, 240), (1190, 300), (1190, 370), (1150, 430), (1240, 415), (1310, 400), (1350, 450), (1290, 490), (1310, 560), (1250, 640), (1290, 700), (1420, 690), (1300, 740), (1400, 740), (1500, 775), (1605, 780), (1605, 905), (-5, 905)], 60)
    teal = (cv2.GaussianBlur(bare, (0, 0), 1)[..., 1].astype(int) - cv2.GaussianBlur(bare, (0, 0), 1)[..., 2] > 34).astype(np.uint8)
    far = shape([(395, 235), (505, 225), (490, 335), (395, 340)]) & (bare[..., 1].astype(int) - bare[..., 2] > 12).astype(np.uint8)  # a window seen between two locks
    figure = whole(figure & grow(matte(bare, empty, 12), 2) & (1 - (teal | cv2.morphologyEx(far, cv2.MORPH_OPEN, round_(3)))))
    # Hair and cape stream from her on either side, each tucked in behind what holds it.
    hair = {'left': shape([(150, 120), (560, 120), (628, 205), (640, 330), (560, 395), (535, 440), (505, 560), (420, 600), (150, 590)]),
            'right': shape([(1500, 150), (1010, 150), (985, 230), (1000, 320), (1095, 380), (1040, 440), (1045, 520), (1060, 640), (1110, 740), (1230, 762), (1500, 700)])}
    cape = {'left': shape([(-5, 500), (200, 560), (420, 595), (500, 560), (540, 520), (552, 640), (470, 750), (400, 800), (330, 905), (-5, 905)]),
            'right': shape([(1605, 700), (1230, 762), (1110, 740), (1060, 640), (1020, 640), (985, 740), (960, 905), (1605, 905)])}
    body = figure.copy()
    for part in (*hair.values(), *cape.values()):
        body &= 1 - part
    body = whole(body)
    yield 'sky', empty, None
    for side in ('left', 'right'):
        strands = figure & hair[side]
        m = figure & cape[side]
        yield f'cape-{side}', spread(bare, m), m | (grow(m, 45) & (body | strands))
    for side in ('left', 'right'):
        strands = figure & hair[side]
        yield f'hair-{side}', np.where(strands[..., None] > 0, bare, spread(bare, strands)), strands | (grow(strands, 45) & body)
    yield 'body', bare, body
    # Her ribbon of blood, by how much redder it makes what it crosses.
    a, b = im.astype(np.float32), bare.astype(np.float32)
    red = np.maximum(a[..., 2] - b[..., 2], (b[..., 1] - a[..., 1]) * 0.9)
    path = shape([(455, 440), (530, 440), (560, 540), (690, 500), (700, 600), (745, 555), (800, 600), (905, 560), (1000, 490), (1080, 480), (1150, 540), (1140, 640), (1105, 715), (1010, 700), (1010, 620), (1070, 590), (1060, 545), (980, 555), (920, 625), (830, 650), (755, 630), (600, 625), (590, 575), (520, 590), (455, 540)])
    yield 'ribbon', np.maximum(a, (40, 30, 200)), np.clip((soft(red, 0.6) - 38) / 60, 0, 1) * soft(path, 6)


def golem(folder):
    im, empty = load(folder, 'forge-golem.jpg'), load(folder, 'golem-empty.jpg')
    arms = {
        # shoulder to elbow, then elbow to tool
        'high-left': ([(445, 350), (435, 300), (500, 285), (545, 300), (610, 305), (700, 300), (700, 345), (610, 350), (520, 400), (480, 360)],
                      [(445, 350), (435, 300), (432, 230), (440, 205), (425, 235), (408, 210), (468, 170), (480, 130), (520, 122), (550, 145), (622, 112), (585, 60), (625, 36), (665, 45), (690, 95), (688, 155), (655, 176), (625, 130), (562, 165), (560, 195), (530, 205), (540, 280), (500, 330), (490, 352)]),
        'low-left': ([(410, 520), (420, 440), (500, 412), (560, 400), (560, 500), (470, 530), (425, 535)],
                     [(238, 495), (262, 415), (250, 395), (252, 345), (300, 335), (315, 310), (265, 270), (275, 215), (325, 210), (395, 260), (382, 320), (335, 312), (345, 370), (350, 395), (420, 425), (455, 460), (440, 520), (380, 515), (320, 470), (300, 430), (268, 505)]),
        'high-right': ([(1185, 345), (1190, 290), (1130, 285), (1060, 295), (1000, 290), (905, 300), (900, 340), (1000, 350), (1085, 400), (1150, 360)],
                       [(1160, 355), (1110, 330), (1078, 275), (1085, 215), (1040, 195), (1030, 160), (1050, 135), (985, 130), (950, 105), (932, 65), (945, 50), (975, 75), (1015, 65), (1028, 105), (1060, 125), (1105, 115), (1135, 160), (1238, 228), (1230, 240), (1190, 222), (1210, 275), (1195, 280), (1188, 300), (1185, 345)]),
        'low-right': ([(1215, 520), (1190, 425), (1100, 415), (1040, 400), (1040, 500), (1120, 530), (1180, 535)],
                      [(1180, 520), (1165, 460), (1200, 405), (1245, 385), (1238, 335), (1258, 318), (1240, 285), (1255, 250), (1300, 252), (1315, 290), (1300, 295), (1290, 270), (1262, 285), (1285, 312), (1320, 312), (1340, 385), (1362, 390), (1352, 348), (1380, 385), (1360, 425), (1320, 410), (1300, 400), (1270, 460), (1215, 520)]),
    }
    body = cut(im, [(345, 790), (400, 720), (425, 690), (372, 640), (370, 570), (400, 545), (440, 520), (490, 490), (500, 430), (560, 370), (640, 325), (705, 320), (725, 290), (705, 265), (703, 222), (735, 222), (740, 265), (752, 300), (785, 305), (785, 250), (805, 205), (800, 150), (842, 148), (845, 215), (832, 300), (855, 300), (870, 262), (868, 222), (897, 222), (897, 280), (890, 315), (950, 320), (1040, 360), (1100, 420), (1110, 490), (1165, 520), (1200, 550), (1228, 580), (1225, 650), (1200, 700), (1265, 785), (1215, 812), (1130, 822), (1050, 812), (1062, 750), (1000, 758), (1000, 735), (960, 655), (925, 640), (985, 545), (1080, 578), (1080, 640), (1095, 670), (1040, 740), (990, 758), (620, 758), (560, 700), (582, 805), (480, 825), (395, 820)], 14)
    # Firelight either side of his trunk is the furnace's, which stays where it is.
    fire = ((im[..., 2] > 150) & (im[..., 1] > 40)).astype(np.uint8)
    gaps = shape([(585, 560), (630, 545), (735, 640), (670, 660), (618, 742), (560, 700), (525, 680), (525, 605)]) | shape([(985, 545), (1078, 582), (1082, 650), (1060, 690), (1000, 740), (960, 650), (925, 640)])
    figure = matte(im, empty, 14)
    brick = ((im[..., 2].astype(int) - im[..., 0] > 24) & (im[..., 2] > 62)).astype(np.uint8)
    body &= 1 - (cv2.morphologyEx(fire | brick, cv2.MORPH_OPEN, round_(4)) & gaps)
    body = whole(body)
    bench = cut(empty, [(180, 905), (190, 850), (300, 765), (420, 752), (1060, 752), (1260, 775), (1365, 780), (1300, 860), (1200, 905)], 14)
    yield 'sky', empty, None
    # Smoke, teal on whatever was behind it.
    a = im.astype(np.float32)
    teal = np.clip((np.minimum(a[..., 0], a[..., 1]) - a[..., 2] - 34) / 50, 0, 1)
    air = shape([(690, 225), (700, 90), (740, -5), (950, -5), (930, 100), (985, 130), (990, 190), (900, 225), (860, 170), (800, 150), (760, 222)])
    top = np.clip(np.arange(H) / 50, 0, 1)[:, None]
    yield 'smoke', np.where(teal[..., None] > 0.5, a, (150, 150, 40)), soft(teal * air, 0.8) * top
    room = cv2.morphologyEx((np.minimum(a[..., 0], a[..., 1]) - a[..., 2] > 10).astype(np.uint8), cv2.MORPH_OPEN, round_(2))
    for name, (upper, fore) in arms.items():
        f, u = (whole(cut(im, part, 8) & (1 - room)) for part in (fore, upper))
        yield f'{name}-arm', im, u
        yield f'{name}-tool', im, f
    yield 'bench', empty, bench
    glow = np.clip((a[..., 2] - 150) / 80, 0, 1) * shape([(440, 880), (440, 850), (600, 810), (900, 765), (900, 740), (940, 740), (1000, 765), (1060, 750), (1060, 785), (1040, 825), (990, 815), (600, 885)])
    yield 'sword', im, glow
    yield 'body', im, body


def frost(folder):
    im, empty = load(folder, 'frostwarden.jpg'), load(folder, 'frost-empty.jpg')
    figure = matte(im, empty, 14)
    helm = cut(im, [(728, -5), (872, -5), (872, 130), (886, 155), (880, 240), (850, 350), (825, 402), (800, 408), (775, 395), (735, 320), (718, 250), (715, 155), (728, 130)], 8)
    arms = cut(im, [(450, 640), (500, 603), (690, 592), (775, 570), (770, 530), (757, 500), (775, 470), (825, 470), (843, 505), (828, 540), (830, 565), (900, 592), (1100, 600), (1190, 640), (1200, 770), (1150, 800), (1060, 775), (925, 712), (880, 712), (850, 755), (940, 780), (985, 835), (955, 845), (930, 815), (870, 800), (862, 840), (885, 860), (880, 905), (718, 905), (715, 860), (738, 840), (735, 802), (680, 812), (650, 845), (618, 830), (660, 780), (755, 755), (735, 705), (690, 712), (590, 780), (500, 785), (455, 745)], 12)
    plate = cut(im, [(905, 420), (938, 320), (945, 250), (990, 190), (1050, 170), (1085, 240), (1150, 300), (1165, 380), (1165, 470), (1140, 482), (1148, 560), (1070, 555), (1040, 482), (960, 495), (910, 470)], 10)
    hood = shape([(712, 262), (735, 330), (790, 410), (800, 480), (860, 500), (905, 520), (1000, 560), (1160, 560), (1150, 470), (920, 440), (925, 330), (900, 250)])
    ice = shape([(445, -5), (1200, -5), (1260, 200), (1300, 450), (1390, 700), (1400, 905), (330, 905), (180, 750), (290, 470), (385, 180)])
    yield 'sky', empty, None
    yield 'ice', empty, soft(ice, 10)
    # His hood melts into the ice he stands in.
    yield 'torso', spread(im, (hood | plate) & (1 - grow(helm, 9))), np.maximum(soft(cv2.erode(hood, round_(8)), 7), plate)
    yield 'helm', im, helm
    yield 'arms', im, arms


def treant(folder):
    im, empty = load(folder, 'blight-treant.jpg'), load(folder, 'treant-empty.jpg')
    figure = matte(im, empty, 14)
    sun = (im[..., 1] > 118) & (im[..., 2] > 125) & (im[..., 1].astype(int) - im[..., 0] > 38)
    sun = cv2.morphologyEx(sun.astype(np.uint8), cv2.MORPH_OPEN, round_(3))
    figure &= 1 - sun
    down = np.arange(H)[:, None]
    mask = cut(im, [(868, 300), (895, 248), (945, 243), (965, 285), (972, 255), (990, 262), (998, 310), (985, 355), (950, 385), (920, 445), (900, 447), (885, 420), (865, 340)], 7)
    moss = {
        'a': [(380, 84), (472, 100), (465, 180), (420, 295), (402, 260), (385, 160)], 'b': [(560, 35), (622, 35), (612, 95), (590, 155), (568, 105)],
        'c': [(1200, 148), (1280, 142), (1275, 210), (1240, 268), (1208, 215)], 'd': [(1165, 332), (1252, 325), (1245, 410), (1215, 525), (1190, 440), (1168, 390)],
        'e': [(520, 345), (588, 330), (582, 430), (558, 475), (530, 420)], 'f': [(300, 478), (372, 500), (368, 600), (345, 672), (325, 600), (300, 560)],
        'g': [(872, 512), (965, 485), (945, 560), (905, 645), (880, 590)],
    }
    olive = ((im[..., 1].astype(int) - im[..., 0] > 9) & (im[..., 1] >= im[..., 2].astype(int) - 4) & (im[..., 1] > 40)).astype(np.uint8)
    olive = cv2.morphologyEx(olive, cv2.MORPH_CLOSE, round_(3))
    hang = {k: whole(figure & olive & shape(p)) for k, p in moss.items()}
    held = np.zeros((H, W), np.uint8)
    bough = np.zeros((H, W), np.uint8)
    for m in hang.values():
        held |= m
        top = np.flatnonzero(m.any(1))[0]
        bough[:top + 60] |= m[:top + 60]
    # The bough a strand hangs from carries on behind it.
    bare = figure & (1 - grow(held, 2))
    body = bare | (cv2.morphologyEx(bare, cv2.MORPH_CLOSE, round_(24)) & grow(bough, 3))
    bark = spread(im, bare)
    crown = {'left': shape([(-5, -5), (560, -5), (560, 180), (420, 300), (-5, 300)]), 'right': shape([(1085, -5), (1605, -5), (1605, 480), (1140, 480), (1085, 330)])}
    trunk = body & (1 - crown['left']) & (1 - crown['right'])
    yield 'sky', empty, None
    yield 'ground', empty, np.broadcast_to(np.clip((down - 650) / 90, 0, 1), (H, W)).astype(np.float32)
    for side, m in crown.items():
        yield f'crown-{side}', np.where(grow(held, 3)[..., None] > 0, bark, im), body & (m | (grow(m, 14) & trunk))
    yield 'trunk', np.where(grow(mask, 4)[..., None] > 0, (14, 12, 10), np.where(grow(held, 3)[..., None] > 0, bark, im)), (trunk | mask) & (down < 880)
    yield 'mask', im, mask
    for k, m in hang.items():
        yield f'moss-{k}', im, m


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
    for boss, make in {'stone-titan': titan, 'seraph': seraph, 'iron-bear': bear, 'blood-countess': countess, 'forge-golem': golem, 'frostwarden': frost, 'blight-treant': treant}.items():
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
