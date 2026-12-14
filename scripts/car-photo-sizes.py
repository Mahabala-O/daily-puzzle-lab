"""Write smaller copies of the In Detail photos for srcset.

For every photo in src/detail/cars.json, writes public/cars/<name>-<w>w.webp for
each width in WIDTHS narrower than the original. The game's crop maths uses the
natural size stored in cars.json, so variants only need to keep the aspect ratio.
src/detail/photos.ts must list the same WIDTHS. Re-run after adding photos:

    python3 scripts/car-photo-sizes.py
"""
import json
from pathlib import Path

from PIL import Image

WIDTHS = (320, 640)
ROOT = Path(__file__).resolve().parent.parent

def main() -> None:
    cars = json.loads((ROOT / 'src/detail/cars.json').read_text())
    written = 0
    for image in sorted({car['image'] for car in cars}):
        source = ROOT / 'public' / image.lstrip('/')
        with Image.open(source) as photo:
            for width in WIDTHS:
                if width >= photo.width:
                    continue
                target = source.with_name(f'{source.stem}-{width}w.webp')
                if target.exists():
                    continue
                height = round(photo.height * width / photo.width)
                photo.resize((width, height), Image.LANCZOS).save(target, 'WEBP', quality=80, method=6)
                written += 1
    print(f'wrote {written} variants')

if __name__ == '__main__':
    main()
