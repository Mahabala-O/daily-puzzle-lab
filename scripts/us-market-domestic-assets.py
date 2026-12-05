#!/usr/bin/env python3
"""Prepare licensed local photos and regenerate visually authored clue pairs.

Source filenames/metadata are locked in the adjacent plan/metadata manifests.
Downloaded originals live in /tmp/us-market-domestic-photos/{id}.source.
Run without flags for WebP/full-photo review sheets; --reviewed builds the
reviewed manifest after us-market-domestic-crops.json has been authored.
No final game bank is modified here.
"""
import ast
import html
import json
from pathlib import Path
import re
import sys
from PIL import Image, ImageOps, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
SCRIPTS = ROOT / 'scripts'
CACHE = Path('/tmp/us-market-domestic-photos')
PLAN = json.loads((SCRIPTS / 'us-market-domestic-photo-plan.json').read_text())
META = json.loads((SCRIPTS / 'us-market-domestic-photo-metadata.json').read_text())
DEST = ROOT / 'public/cars'
PROFILE_PATH = SCRIPTS / 'us-market-domestic-crops.json'
PROFILES = json.loads(PROFILE_PATH.read_text()) if PROFILE_PATH.exists() else {}
saved_paths = {}

def clean(value): return html.unescape(re.sub('<[^>]+>', '', value or '')).strip()

tree = ast.parse((SCRIPTS / 'car-assets.py').read_text())
embed = next(n for n in tree.body if isinstance(n, ast.FunctionDef) and n.name == 'embed_source_xmp')
exec(compile(ast.Module(body=[embed], type_ignores=[]), 'car-assets.py', 'exec'))

prepared = []
for spec in PLAN:
    source = CACHE / (spec['id'] + '.source')
    if not source.exists(): continue
    try:
        with Image.open(source) as original:
            im = ImageOps.exif_transpose(original).convert('RGB')
    except Exception:
        continue
    im.thumbnail((1280, 960))
    info = META[spec['file']]; ext = info['extmetadata']
    license_name = clean(ext.get('LicenseShortName', {}).get('value', ''))
    assert re.search(r'CC|Public domain|^Attribution$', license_name, re.I), spec
    filename = spec['id'] + '.webp'
    car = dict(id=spec['id'], make=spec['make'], model=spec['model'], aliases=[], detail='',
        image='/cars/' + filename, width=im.width, height=im.height,
        author=clean(ext.get('Artist', {}).get('value')) or spec['author'], license=license_name,
        licenseUrl=(ext.get('LicenseUrl', {}).get('value') or spec['licenseUrl']).replace('http://', 'https://'), sourceUrl=info['descriptionurl'])
    assert car['author'] and car['licenseUrl'].startswith('https://')
    out = (DEST / filename) if PROFILES.get(car['id'], {}).get('visualReview') else (CACHE / ('review-' + filename))
    if not out.exists(): im.save(out, 'WEBP', quality=83, method=6)
    embed_source_xmp(out, car)
    saved_paths[car['id']] = out
    prepared.append(car)

for start in range(0, len(prepared), 20):
    sheet = Image.new('RGB', (1800, 1350), '#eee'); draw = ImageDraw.Draw(sheet)
    for i, car in enumerate(prepared[start:start + 20]):
        x, y = i % 4 * 450, i // 4 * 270
        im = Image.open(saved_paths[car['id']]); im.thumbnail((440, 225))
        sheet.paste(im, (x, y)); draw.text((x + 4, y + 230), car['id'] + ' ' + car['make'] + ' ' + car['model'], fill='black')
    sheet.save(CACHE / f'full-{start//20+1}.jpg', quality=92)

if '--reviewed' in sys.argv:
    specs = json.loads((SCRIPTS / 'us-market-domestic-crops.json').read_text())
    rows = []
    for car in prepared:
        spec = specs.get(car['id'])
        if not spec or not spec.get('visualReview'): continue
        car.update(detail=spec['detail'], crop=spec['crop'], aliases=spec.get('aliases', []))
        clue = {k: spec[k] for k in ['category', 'difficulty', 'segment', 'era', 'hintCrop']}
        rows.append(dict(car=car, clue=clue, visualReview=True))
    (SCRIPTS / 'us-market-domestic-reviewed-photos.json').write_text(json.dumps(rows, ensure_ascii=False, indent=2) + '\n')
    for start in range(0, len(rows), 15):
        sheet = Image.new('RGB', (1800, 1350), '#eee'); draw = ImageDraw.Draw(sheet)
        for i, row in enumerate(rows[start:start + 15]):
            car, clue = row['car'], row['clue']; x, y = i % 3 * 600, i // 3 * 270
            im = Image.open(DEST / car['image'].rsplit('/', 1)[1])
            for j, crop in enumerate([car['crop'], clue['hintCrop']]):
                a, b, w, h = crop
                image = im.crop((round(a*im.width), round(b*im.height), round((a+w)*im.width), round((b+h)*im.height))).resize((250,250))
                sheet.paste(image, (x + j*270, y))
            draw.text((x + 2, y + 251), car['id'] + ' ' + car['make'] + ' ' + car['model'], fill='black')
        sheet.save(CACHE / f'pairs-{start//15+1}.jpg', quality=92)
    print('Reviewed manifest:', len(rows))
print('Prepared photos:', len(prepared))
