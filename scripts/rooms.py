"""The dim room behind a meeting, an enemy, a reagent in use or an open crate: its own painting, small, out of focus and dark enough to read over.

    python3 scripts/rooms.py            only the paintings without a room yet
    python3 scripts/rooms.py --all      every one
"""
import sys
from pathlib import Path
from PIL import Image, ImageEnhance, ImageFilter, ImageStat

ASSETS = Path(__file__).resolve().parent.parent / 'src/assets'
# How light a room may be, and how strong its strongest color, out of 255, so ivory words can be read on any part of it.
MEAN, PEAK, STRONGEST = 38, 74, 104

for folder in ('events', 'enemies', 'reagents', 'shop'):
    rooms = ASSETS / folder / 'rooms'
    rooms.mkdir(exist_ok=True)
    for painting in sorted((ASSETS / folder).glob('*.webp')):
        room = rooms / painting.name
        if room.exists() and '--all' not in sys.argv:
            continue
        image = Image.open(painting).convert('RGB')
        image.thumbnail((480, 480), Image.LANCZOS)
        image = image.filter(ImageFilter.GaussianBlur(13))
        # Pale paintings turn to gray mud when they are only dimmed.
        image = ImageEnhance.Color(image).enhance(1.4).point(lambda v: round(255 * (v / 255) ** 1.35))
        # White cloth, snow and pages take the color of the painting they are in.
        mean = ImageStat.Stat(image).mean
        cast = [(m / max(mean)) ** 0.45 for m in mean]
        image = Image.merge('RGB', [band.point(lambda v, c=c: round(v * c)) for band, c in zip(image.split(), cast)])
        light = image.convert('L')
        scale = min(1, MEAN / ImageStat.Stat(light).mean[0], PEAK / light.getextrema()[1], STRONGEST / max(high for _, high in image.getextrema()))
        # Stretched over a whole screen, compression shows as blocks. Small and exact stays smooth.
        image = image.point(lambda v: round(v * scale))
        image.thumbnail((120, 120), Image.LANCZOS)
        image.save(room, lossless=True, quality=100, method=6)
        print(room.relative_to(ASSETS))
