#!/usr/bin/env python3
"""Finalize the manually reviewed import-photo manifest; does not edit live registries."""
import ast,json,collections,xml.etree.ElementTree as ET
from pathlib import Path
from PIL import Image
ROOT=Path(__file__).resolve().parents[1]
# Extract only the existing helper, avoiding the asset rebuilder's top-level effects.
tree=ast.parse((ROOT/'scripts/car-assets.py').read_text())
fn=next(n for n in tree.body if isinstance(n,ast.FunctionDef) and n.name=='embed_source_xmp')
ns={};exec(compile(ast.Module(body=[fn],type_ignores=[]),'<embed_source_xmp helper>','exec'),ns)
entries=json.loads((ROOT/'scripts/us-market-import-crop-profiles.json').read_text())
skips=json.loads((ROOT/'scripts/us-market-import-skipped.json').read_text())
for skipped in skips:
 (ROOT/'public/cars'/f"{skipped['id']}.webp").unlink(missing_ok=True)
for entry in entries:
 car=entry['car'];p=ROOT/'public'/car['image'].lstrip('/')
 ns['embed_source_xmp'](p,car)
 raw=p.read_bytes();assert raw[:4]==b'RIFF' and int.from_bytes(raw[4:8],'little')==len(raw)-8
 offset=12;xmp=None
 while offset<len(raw):
  tag=raw[offset:offset+4];size=int.from_bytes(raw[offset+4:offset+8],'little')
  if tag==b'XMP ':xmp=raw[offset+8:offset+8+size]
  offset+=8+size+(size%2)
 assert xmp is not None
 xml=ET.fromstring(xmp)
 assert car['sourceUrl'].encode() in xmp and car['licenseUrl'].encode() in xmp
 with Image.open(p) as im:assert im.size==(car['width'],car['height'])
 for rect in [car['crop'],entry['clue']['hintCrop']]:
  x,y,w,h=rect
  assert min(rect)>=0 and x+w<=1.000002 and y+h<=1.000002
  assert abs(w*car['width']-h*car['height'])<.02
 x,y,w,h=car['crop'];xx,yy,ww,hh=entry['clue']['hintCrop']
 assert xx<=x+.002 and yy<=y+.002 and xx+ww>=x+w-.002 and yy+hh>=y+h-.002
 assert ww>1.25*w and hh>1.25*h
 entry['visualReview']=True
assert len({e['car']['id'] for e in entries})==len(entries)
assert len({(e['car']['make'].lower(),e['car']['model'].lower()) for e in entries})==len(entries)
(ROOT/'scripts/us-market-import-reviewed-photos.json').write_text(json.dumps(entries,indent=2,ensure_ascii=False)+'\n')
summary={'reviewedPhotos':len(entries),'categories':dict(collections.Counter(e['clue']['category'] for e in entries)),'difficulty':dict(collections.Counter(e['clue']['difficulty'] for e in entries)),'filesBytes':sum((ROOT/'public'/e['car']['image'].lstrip('/')).stat().st_size for e in entries),'skipped':skips,'additionalSourceExclusion':'Infiniti QX65 future-model/availability review; duplicate alternative sources omitted.','qaPath':'/tmp/us-market-import-photos/pairs-01.jpg through pairs-11.jpg','checks':['Every full photograph and initial/wider pair visually inspected; no readable model answer in accepted crops.','Square normalized crop geometry, in-bounds rectangles and wider containment validated.','Existing source XMP helper embedded creator, Commons source and license; RIFF chunks and XML verified.','Commons identity/description and source/license metadata saved in us-market-import-sources.json.','No live cars.json, clues.json or credits modified by this bounded task.'],'limitations':['Some interiors are shared across related model families; editorial difficulty is a judgment, not an automated recognition guarantee.','Worldwide photographs were used only for identified U.S.-sold families; selected parts were reviewed against the named production generation.','The older Outback/Tucson cabin sources are less sharp than recent photographs and should be prioritized for future replacement.','Browser gameplay validation belongs to registry integration; this manifest is staged for the parent task.']}
(ROOT/'scripts/us-market-import-validation.json').write_text(json.dumps(summary,indent=2,ensure_ascii=False)+'\n')
print(json.dumps({k:v for k,v in summary.items() if k in ['reviewedPhotos','categories','difficulty','filesBytes']},indent=2))
