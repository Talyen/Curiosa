"""Renders the shared enemy effects from noise, light and shading: python3 scripts/enemy-effects.py [--only=fire,ice]

Every enemy draws on these few, so a new one needs no art of its own. They land in src/assets/effects.
"""
import sys
from pathlib import Path
import numpy as np
from PIL import Image
from scipy import ndimage as nd

OUT = Path(__file__).parent.parent / 'src/assets/effects'
W, H = 300, 400
rng = np.random.default_rng(7)


def noise(h, w, cells_y, cells_x, seed, wrap_y=False, wrap_x=False):
    """Smooth value noise from 0 to 1."""
    g = np.random.default_rng(seed).random((cells_y, cells_x))
    y, x = np.mgrid[0:h, 0:w]
    y, x = y / h * cells_y, x / w * cells_x
    mode = 'grid-wrap' if wrap_y or wrap_x else 'reflect'
    return nd.map_coordinates(g, [y, x], order=3, mode=mode)


def fbm(h, w, cy, cx, seed, octaves=5, **k):
    total, amp, out = 0, 1, np.zeros((h, w))
    for i in range(octaves):
        out += amp * noise(h, w, cy * 2 ** i, cx * 2 ** i, seed + i, **k)
        total += amp
        amp *= .5
    return out / total


def smooth(a, lo, hi):
    t = np.clip((a - lo) / (hi - lo), 0, 1)
    return t * t * (3 - 2 * t)


def ramp(v, stops):
    xs = [s[0] for s in stops]
    return np.stack([np.interp(v, xs, [s[1][i] for s in stops]) for i in range(3)], -1)


def save(name, rgb, alpha, quality=88):
    a = np.dstack([np.clip(rgb, 0, 255), np.clip(alpha, 0, 1) * 255]).astype(np.uint8)
    OUT.mkdir(parents=True, exist_ok=True)
    Image.fromarray(a).save(OUT / f'{name}.webp', quality=quality, method=6, alpha_quality=90)
    print(name, a.shape[1], a.shape[0], (OUT / f'{name}.webp').stat().st_size // 1024, 'KB')


def light(height, strength=3.0, sun=(-.5, -.7, .6)):
    """Diffuse and shine for a relief, lit from the upper left like the rest of the table."""
    gy, gx = np.gradient(height)
    n = np.dstack([-gx * strength, -gy * strength, np.ones_like(height)])
    n /= np.linalg.norm(n, axis=2, keepdims=True)
    s = np.array(sun) / np.linalg.norm(sun)
    d = np.clip(np.einsum('ijk,k->ij', n, s), 0, 1)
    half = s + np.array([0, 0, 1])
    half /= np.linalg.norm(half)
    return d, np.clip(np.einsum('ijk,k->ij', n, half), 0, 1)


FRAMES = 16


def fire():
    """A strip of frames. Noise rises through a flame's shape once per loop, so the last leads to the first."""
    w, h, period = 220, 250, 250
    big = np.tile(fbm(period, w, 4, 5, 11, 4, wrap_y=True), (3, 1))
    fine = np.tile(fbm(period, w, 8, 9, 31, 4, wrap_y=True), (3, 1))
    yy, xx = np.mgrid[0:h, 0:w].astype(float)
    up = 1 - yy / h
    frames = []
    for f in range(FRAMES):
        t = f / FRAMES
        sway = (fbm(h, w, 3, 3, 51, 2) - .5) * 26 + 5 * np.sin(2 * np.pi * (t + up * 1.1)) * up
        a = nd.map_coordinates(big, [yy + period * t, np.clip(xx + sway, 0, w - 1)], order=1)
        b = nd.map_coordinates(fine, [yy + 2 * period * t % (2 * period), np.clip(xx + sway * 1.4, 0, w - 1)], order=1, mode='wrap')
        n = .5 * a + .5 * b
        n = (n - n.mean()) / n.std()
        tongues = .60 + .20 * np.sin(xx / w * 2 * np.pi * 2.6 + 1) + .10 * np.sin(xx / w * 2 * np.pi * 5.3)
        heat = 1.05 * (1 - up / tongues) + .36 * n * (.3 + up) - .5 * (1 - smooth(np.minimum(xx, w - 1 - xx), 0, 26)) * up
        c = ramp(heat, [(0, (120, 14, 4)), (.22, (206, 44, 8)), (.45, (247, 118, 20)), (.7, (255, 190, 62)), (1.05, (255, 240, 178))])
        frames.append((c, smooth(heat, .05, .2) * (.8 + .2 * smooth(up, .0, .2))))
    save('fire', np.concatenate([f[0] for f in frames], 1), np.concatenate([f[1] for f in frames], 1), 80)


def char():
    """Card burning away from its foot: a black edge, a live ember line, and scorched paper beyond."""
    yy, xx = np.mgrid[0:H, 0:W].astype(float)
    edge = np.minimum.reduce([(H - yy) / H, .16 + xx / W * .9 + .5 * smooth(-yy, -230, -110), .22 + (W - xx) / W * .8])
    d = edge - .20 + (fbm(H, W, 5, 4, 71, 6) - .5) * .42
    scorch = np.exp(-np.clip(d, 0, None) / .10)
    c = ramp(d, [(-.06, (14, 9, 8)), (-.012, (34, 14, 8)), (.0, (255, 112, 22)), (.012, (255, 196, 92)), (.022, (150, 46, 10)), (.05, (52, 22, 10)), (.3, (92, 52, 20))])
    save('char', c, np.where(d < .02, 1, scorch * .85) * smooth(yy, 6, 80))


def ice():
    """Crystals grown inward from the rim: facets that each catch the light their own way, veined and frosted."""
    r = np.random.default_rng(5)
    pts = np.column_stack([r.random(150) * H, r.random(150) * W])
    yy, xx = np.mgrid[0:H, 0:W].astype(float)
    q = np.stack([yy.ravel() * .62 + xx.ravel() * .15, xx.ravel()], 1)
    from scipy.spatial import cKDTree
    dist, idx = cKDTree(pts * [.62, 1] + [0, 0]).query(q, k=2)
    cell = idx[:, 0].reshape(H, W)
    crack = (dist[:, 1] - dist[:, 0]).reshape(H, W)
    tilt = r.random((150, 2)) * 2 - 1
    relief = np.zeros((H, W))
    for ch, g in ((0, yy), (1, xx)):
        relief += tilt[cell, ch] * (g - np.take(pts[:, ch], cell)) * .035
    shade = .5 + np.clip(relief, -.5, .5) + (r.random(150)[cell] - .5) * .34
    rim = np.minimum.reduce([(H - yy) / H * 1.15, (.05 + xx / W * 1.5) + .5 * smooth(-yy, -200, -90), .05 + (W - xx) / W * 1.5, .34 + yy / H * 1.6])
    grow = rim - .27 + (r.random(150)[cell] - .5) * .24 + (fbm(H, W, 7, 6, 91, 4) - .5) * .12
    c = ramp(shade, [(0, (52, 112, 160)), (.35, (112, 178, 216)), (.65, (186, 228, 244)), (1, (250, 254, 255))])
    line = np.exp(-crack / 1.3)
    c = c * (1 - line[..., None] * .8) + np.array([246, 253, 255]) * line[..., None] * .8
    frost = smooth(fbm(H, W, 40, 30, 121, 3), .5, .75) * .35
    c = c * (1 - frost[..., None]) + 255 * frost[..., None]
    a = smooth(-grow, -.015, .012) * (.66 + .26 * smooth(-grow, 0, .22) + .3 * line)
    veil = np.exp(-np.clip(grow, 0, None) / .06) * .5
    save('ice', np.where((grow > 0)[..., None], np.array([226, 244, 252]), c), np.maximum(a, np.where(grow > 0, veil, 0)))


def tube(d, r):
    """The height of a round bar at distance d from its middle."""
    return np.sqrt(np.clip(r * r - d * d, 0, None))


def bars():
    """A forged gate: round bars, a rail hammered through them, rust in the pits."""
    yy, xx = np.mgrid[0:H, 0:W].astype(float)
    hgt = np.zeros((H, W))
    grain = fbm(H, W, 40, 14, 141, 4)
    for x in (24, 87, 150, 213, 276):
        hgt = np.maximum(hgt, tube(xx - x + 1.2 * np.sin(yy / 40 + x), 8.5) * (yy > 120))
    for y in (130, 384):
        hgt = np.maximum(hgt, np.minimum(tube(yy - y + (grain - .5) * 3, 13) * 1.05, 11) * (np.abs(yy - y) < 14))
        for x in (24, 87, 150, 213, 276):
            hgt = np.maximum(hgt, 9 + tube(np.hypot(xx - x, yy - y), 9) * .7 - 99 * (np.hypot(xx - x, yy - y) >= 9))
    solid = nd.gaussian_filter((hgt > 1).astype(float), .7)
    d, s = light(nd.gaussian_filter(hgt, .8) + grain * 1.4 * (hgt > .5), 1.0)
    iron = ramp(d, [(0, (10, 12, 17)), (.5, (44, 48, 58)), (.8, (92, 98, 112)), (1, (138, 146, 160))])
    rust = smooth(fbm(H, W, 12, 9, 161, 5), .52, .68)[..., None] * .55
    c = iron * (1 - rust) + iron * np.array([1.5, .85, .55]) * rust + (s ** 40)[..., None] * 150
    drop = nd.gaussian_filter(np.roll(solid, (7, 4), (0, 1)), 5) * .6 * smooth(yy, 60, 110)
    save('bars', c * solid[..., None], np.maximum(solid, drop))


def cord():
    """Two strands twisted round each other, wound twice about a card and knotted. Rendered once per material."""
    w, h = 340, 170
    yy, xx = np.mgrid[0:h, 0:w].astype(float)
    paths = [lambda x: 78 + 13 * np.sin(x / w * np.pi * 1.0 + .2) - 10, lambda x: 104 - 12 * np.sin(x / w * np.pi * 1.0) + 8]
    looks = {'silk': ((60, 62, 84), (196, 198, 216), (255, 255, 255), 4.2, 9), 'tendril': ((22, 38, 96), (74, 128, 214), (196, 236, 255), 7.5, 60), 'ribbon': ((82, 8, 26), (190, 30, 56), (255, 168, 168), 7, 24), 'coil': ((8, 30, 66), (28, 86, 176), (236, 206, 120), 13, 15)}
    for name, (dark, mid, lit, r, pitch) in looks.items():
        hgt, solid = np.zeros((h, w)), np.zeros((h, w))

        def lay(d, along, r):
            nonlocal hgt
            body = tube(d, r)
            twist = .5 + .5 * np.sin((along + d * 1.5) / pitch * 2 * np.pi)
            hgt = np.where(body > .3, np.maximum(hgt * .5, body + twist * r * .22 + .4), hgt)

        for p in paths:
            lay((yy - p(xx)) * .97, xx, r)
        # The knot, which a snake has no use for: a tight bundle and two loose ends, and a bow only for the Bride.
        kx, ky = 170, 93
        for lx, ly, rx, ry, turn in ((-26, -8, 26, 13, .35), (26, -8, 26, 13, -.35)) if name == 'ribbon' else ():
            u = (xx - kx - lx) * np.cos(turn) + (yy - ky - ly) * np.sin(turn)
            v = -(xx - kx - lx) * np.sin(turn) + (yy - ky - ly) * np.cos(turn)
            q = np.hypot(u / rx, v / ry)
            lay((q - 1) * min(rx, ry), np.arctan2(v, u) * rx, r * .92)
        for s in () if name == 'coil' else (-1, 1):
            end = kx + s * (8 + (yy - ky) * .42 + 5 * np.sin((yy - ky) / 14))
            lay(np.where((yy > ky) & (yy < ky + 58), (xx - end) * .9, 99), yy, r * .9)
        if name != 'coil':
            lay(np.hypot((xx - kx) / 1.25, yy - ky) - 4, xx + yy, r * 1.25)
        solid = nd.gaussian_filter((hgt > .4).astype(float), .7)
        d, s = light(nd.gaussian_filter(hgt, .7), 1.0)
        c = ramp(d, [(.05, dark), (.62, mid), (1, lit)]) + (s ** 30)[..., None] * (110 if name != 'silk' else 40)
        drop = nd.gaussian_filter(np.roll(solid, (6, 3), (0, 1)), 4) * .62
        save(f'cord-{name}', c * solid[..., None], np.maximum(solid, drop))


def grip():
    """The enemy's hand over a card: dark, knuckled fingers lit along one side, and long nails that come to a point."""
    ss = 2
    h, w = H * ss, W * ss
    yy, xx = np.mgrid[0:h, 0:w].astype(float) / ss
    hgt, nail, shade = np.zeros((h, w)), np.zeros((h, w)), np.zeros((h, w))
    fingers = [((345, 38), (262, 62), (196, 104), (150, 186), 25), ((350, 104), (270, 128), (196, 172), (158, 268), 26), ((350, 176), (284, 200), (226, 244), (200, 336), 24), ((350, 250), (304, 268), (268, 306), (256, 382), 20)]
    for a, b, c, d, r in fingers:
        ts = np.linspace(0, 1, 260)[:, None]
        a, b, c, d = map(np.array, (a, b, c, d))
        path = (1 - ts) ** 3 * a + 3 * (1 - ts) ** 2 * ts * b + 3 * (1 - ts) * ts ** 2 * c + ts ** 3 * d
        best, along = np.full((h, w), -99.), np.zeros((h, w))
        for (px, py), t in zip(path, ts[:, 0]):
            # Two knuckles, a waist behind the nail, and the nail running out to nothing.
            rad = r * (1 - .3 * t) * (1 + .2 * np.exp(-((t - .34) / .06) ** 2) + .16 * np.exp(-((t - .6) / .05) ** 2))
            rad *= .62 * (1 - smooth(np.array(t), .74, 1.0)) + .06 if t > .74 else 1 - .3 * smooth(np.array(t), .62, .74)
            q = 1 - np.hypot(xx - px, yy - py) / rad
            near = q * rad > best
            best, along = np.where(near, q * rad, best), np.where(near, t, along)
        round_ = np.sqrt(np.clip(best, 0, None)) * 5.2
        over = (best > 0) & (round_ > hgt)
        hgt = np.where(over, round_, hgt)
        nail = np.where(over, smooth(along, .715, .74), nail)
        shade = np.maximum(shade, smooth(best, -16, 6))
    solid = nd.gaussian_filter((hgt > 1.5).astype(float), 1.1)
    skin = fbm(h, w, 40, 26, 201, 4)
    d, shine = light(nd.gaussian_filter(hgt, 1.6) * 1.0 + skin * 2.2 * (1 - nail), 1.0)
    flesh = ramp(d, [(0, (5, 5, 8)), (.5, (17, 17, 24)), (.76, (40, 41, 52)), (.93, (96, 99, 116)), (1, (150, 154, 170))])
    horn = ramp(d, [(0, (12, 8, 12)), (.5, (58, 46, 50)), (.8, (168, 146, 128)), (1, (238, 222, 196))])
    c = flesh * (1 - nail)[..., None] + horn * nail[..., None] + (shine ** 30 * (60 + 110 * nail))[..., None]
    drop = nd.gaussian_filter(np.roll(np.roll(shade, 10, 0), -6, 1), 7) * .6
    drop[:12] = drop[12]
    alpha = np.maximum(solid, drop)
    out = np.dstack([c * solid[..., None] + np.array([8, 4, 12.]) * (1 - solid)[..., None], alpha * 255])
    out = np.asarray(Image.fromarray(np.clip(out, 0, 255).astype(np.uint8)).resize((W, H), Image.LANCZOS)).astype(float)
    save('grip', out[..., :3], out[..., 3] / 255)


def smoke():
    """Slow dark smoke that tiles sideways."""
    w = 480
    warp = fbm(H, w, 3, 4, 231, 3, wrap_x=True) * 90
    base = fbm(H, w, 4, 5, 241, 6, wrap_x=True, wrap_y=True)
    yy, xx = np.mgrid[0:H, 0:w].astype(float)
    n = nd.map_coordinates(base, [yy + warp, xx + warp * .8], order=1, mode='grid-wrap')
    n = (n - n.min()) / (n.max() - n.min())
    c = ramp(n, [(0, (8, 7, 13)), (.5, (28, 26, 38)), (.8, (84, 80, 98)), (1, (140, 136, 152))])
    save('smoke', c, .5 + .45 * smooth(n, .15, .6))


def seep():
    """Where a change has got to as it climbs a card: what lies under the line, and the line itself."""
    yy, xx = np.mgrid[0:H, 0:W].astype(float)
    n = fbm(H, W, 5, 5, 261, 6)
    level = (H - yy) / H - .36 + (n - n.mean()) * .62
    white = np.full((H, W, 3), 255.)
    save('seep', white, smooth(-level, -.004, .012))
    save('seep-line', white, np.exp(-(level / .011) ** 2) + .5 * np.exp(-np.abs(level) / .045) * (level > -.02))


def roots():
    """Bark climbing a card from the table: each root forks, thins and crosses the others."""
    yy, xx = np.mgrid[0:H, 0:W].astype(float)
    r = np.random.default_rng(23)
    hgt, along = np.zeros((H, W)), np.zeros((H, W))

    def grow(x, y, heading, rad, length, depth):
        for i in range(length):
            t = i / length
            size = rad * (1 - .82 * t) + .8
            d = np.hypot(xx - x, yy - y)
            near = d < size
            body = tube(d, size) + depth
            better = near & (body > hgt)
            hgt[better] = body[better]
            along[better] = (xx[better] - x) * np.cos(heading) - (yy[better] - y) * np.sin(heading) * 0 + i * .02 + depth * 9
            heading += r.normal(0, .085) + (-np.pi / 2 - heading) * .012
            x, y = x + np.cos(heading) * 2.2, y + np.sin(heading) * 2.2
            if depth < 3 and i in (int(length * .3), int(length * .55), int(length * .75)):
                grow(x, y, heading + r.choice([-1, 1]) * r.uniform(.45, .8), size * .72, int(length * .5), depth + 1)

    for x, a, rad, n in ((22, -1.35, 17, 122), (112, -1.75, 14, 92), (196, -1.4, 15, 104), (286, -1.85, 18, 128)):
        grow(x, H + 12, a, rad, n, 0)
    solid = nd.gaussian_filter((hgt > .6).astype(float), .7)
    grain = fbm(H, W, 16, 60, 271, 4)
    d, s = light(nd.gaussian_filter(hgt, .9) + grain * 5 * (hgt > .6) + np.sin(along * 1.5) * .5, .9)
    c = ramp(d, [(0, (20, 12, 9)), (.45, (70, 44, 28)), (.8, (134, 92, 56)), (1, (198, 152, 98))])
    moss = smooth(fbm(H, W, 10, 8, 281, 4), .55, .66)[..., None] * .6
    c = c * (1 - moss) + c * np.array([.72, 1.18, .5]) * moss
    drop = nd.gaussian_filter(np.roll(solid, (5, 4), (0, 1)), 4) * .6 * smooth(yy, 10, 40)
    save('roots', c * solid[..., None], np.maximum(solid, drop))


def claws():
    """Four ragged tears raked across a card, dark inside, with the torn paper curling at their edges."""
    yy, xx = np.mgrid[0:H, 0:W].astype(float)
    rough = (fbm(H, W, 26, 20, 301, 4) - .5) * 15
    d = np.full((H, W), 99.)
    for x0, top, foot, r in ((58, 170, 360, 8), (118, 128, 384, 11), (182, 118, 376, 11.5), (242, 140, 336, 8.5)):
        t = np.clip((yy - top) / (foot - top), 0, 1)
        mid = x0 + 46 * (1 - t) ** 1.4 - 12
        wide = r * np.sin(np.pi * np.clip(t, .001, .999)) ** .55
        inside = (yy > top - 6) & (yy < foot + 6)
        d = np.minimum(d, np.where(inside, np.abs(xx - mid) * .93 + rough * .55 * np.sin(np.pi * np.clip(t, .001, .999)) ** .5 - wide + 26 * smooth(np.abs(yy - (top + foot) / 2), (foot - top) / 2 - 14, (foot - top) / 2 + 6), 99))
    torn = smooth(-d, -.8, .8)
    lip = np.exp(-((d - 2.2) / 2.0) ** 2)
    shade = np.exp(-np.clip(d - 3, 0, None) / 7) * (d < 40) * .5
    c = np.where((torn > .5)[..., None], ramp(np.clip(-d / 12, 0, 1), [(0, (92, 24, 14)), (.3, (34, 9, 8)), (1, (6, 3, 5))]), np.where((lip > .25)[..., None], np.array([255, 246, 226]), np.array([26, 12, 10])))
    save('claws', c, np.maximum.reduce([torn, lip * .96, shade]))


def rail():
    """An iron bar with rivets, slid across in front of an opponent that braces."""
    h, w = 40, 800
    yy, xx = np.mgrid[0:h, 0:w].astype(float)
    grain = fbm(h, w, 5, 90, 331, 4)
    hgt = np.minimum(tube(yy - 18 + (grain - .5) * 2, 14) * 1.05, 10.5) * (np.abs(yy - 18) < 15)
    for x in range(40, w, 90):
        q = np.hypot(xx - x, yy - 18)
        hgt = np.where(q < 7, 10 + tube(q, 7) * .8, hgt)
    solid = nd.gaussian_filter((hgt > 1).astype(float), .7)
    d, s = light(nd.gaussian_filter(hgt, .8) + grain * 1.4 * (hgt > 1), 1.0)
    rust = smooth(fbm(h, w, 2, 26, 341, 5), .52, .68)[..., None] * .5
    iron = ramp(d, [(0, (14, 16, 22)), (.5, (58, 63, 74)), (.8, (118, 124, 138)), (1, (170, 176, 188))])
    c = iron * (1 - rust) + iron * np.array([1.4, .85, .58]) * rust + (s ** 40)[..., None] * 140
    drop = nd.gaussian_filter(np.roll(solid, 4, 0), 3) * .7 * (yy > 10)
    save('rail', c * solid[..., None], np.maximum(solid, drop))


MAKE = {f.__name__: f for f in (fire, char, ice, bars, cord, grip, smoke, seep, roots, claws, rail)}
only = next((a[7:].split(',') for a in sys.argv if a.startswith('--only=')), MAKE)
for name in only:
    MAKE[name]()
