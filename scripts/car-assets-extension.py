#!/usr/bin/env python3
"""Reproduce the 100-model extension and alternate part clues.
Requires Pillow and curl. Source photographs are locked to named Commons files.
--download fetches/optimizes missing sources; --contact writes QA sheets to /tmp;
--prepare stages JSON; --publish atomically installs that staged JSON.
The existing 100 primary clues and authored clue metadata are preserved.
"""
import ast,hashlib,html,json,pathlib,re,subprocess,sys,time,urllib.parse
from PIL import Image,ImageOps,ImageDraw
ROOT=pathlib.Path(__file__).resolve().parents[1]
CACHE=pathlib.Path('/tmp/daily-puzzle-car-extension');CACHE.mkdir(exist_ok=True)
DEST=ROOT/'public/cars';DEST.mkdir(exist_ok=True)
SOURCES=ROOT/'scripts/car-assets-extension-sources.json'
sources=json.loads(SOURCES.read_text())
UA='DailyPuzzleLabAssetImporter/1.0 (https://github.com/Mahabala-O/daily-puzzle-lab)'
def clean(s):return html.unescape(re.sub('<[^>]+>','',s or '')).strip()
def api(params):
 u='https://commons.wikimedia.org/w/api.php?'+urllib.parse.urlencode({'action':'query','format':'json',**params})
 f=CACHE/(hashlib.sha256(u.encode()).hexdigest()+'.json')
 if f.exists():return json.loads(f.read_text())
 for attempt in range(4):
  time.sleep(7)
  r=subprocess.run(['curl','-A',UA,'-fsSL','--max-time','60','--retry','2','--retry-delay','7','--retry-all-errors',u],capture_output=True)
  try:
   j=json.loads(r.stdout);assert 'error' not in j,j;f.write_text(json.dumps(j));return j
  except Exception:
   print('API retry',attempt,r.stderr.decode()[:180],flush=True)
   if attempt==3:raise
metadata_path=ROOT/'scripts/car-assets-extension-metadata.json'
metadata=json.loads(metadata_path.read_text()) if metadata_path.exists() else {}
if '--download' in sys.argv:
 for start in range(0,len(sources),20):
  batch=sources[start:start+20]
  if all(s['file'] in metadata for s in batch):continue
  j=api({'titles':'|'.join(s['file'] for s in batch),'prop':'imageinfo','iiprop':'url|size|extmetadata','iiurlwidth':1280})
  for p in j['query']['pages'].values():
   if 'imageinfo' in p:metadata[p['title']]=p['imageinfo'][0]
  metadata_path.write_text(json.dumps(metadata,ensure_ascii=False,indent=2)+'\n');print('Metadata',start,flush=True)
 for s in sources:
  out=DEST/(s['id'][-3:]+'.webp')
  if out.exists():continue
  info=metadata.get(s['file'])
  if not info:print('MISSING',s['id'],s['file'],flush=True);continue
  license=clean(info['extmetadata'].get('LicenseShortName',{}).get('value',''))
  if not re.search(r'CC|Public domain|PD|^Attribution$',license,re.I):print('BAD LICENSE',s['id'],license,flush=True);continue
  src=CACHE/(hashlib.sha256(s['file'].encode()).hexdigest()+'.jpg')
  if not src.exists():
   time.sleep(.7)
   url=info.get('thumburl',info['url']).split('?')[0].replace('thumb.wikimedia.org','upload.wikimedia.org')
   r=subprocess.run(['curl','-A',UA,'-fLsS','--max-time','90','--retry','3','--retry-delay','7','--retry-all-errors',url,'-o',str(src)],capture_output=True)
   if r.returncode:print('DOWNLOAD ERROR',s['id'],r.stderr.decode()[:180],flush=True);continue
  im=ImageOps.exif_transpose(Image.open(src)).convert('RGB');im.thumbnail((1280,960));im.save(out,'WEBP',quality=83,method=6)
  print('Downloaded',s['id'],flush=True)
if '--contact' in sys.argv:
 for start in range(0,len(sources),20):
  sheet=Image.new('RGB',(1600,1250),'#eeeeee');d=ImageDraw.Draw(sheet)
  for i,s in enumerate(sources[start:start+20]):
   f=DEST/(s['id'][-3:]+'.webp')
   if not f.exists():continue
   im=Image.open(f);im.thumbnail((390,210));x=(i%4)*400;y=(i//4)*250;sheet.paste(im,(x,y));d.text((x+4,y+212),s['id']+' '+s['make']+' '+s['model'],fill='black')
  sheet.save(CACHE/f'extension-full-{start//20+1}.jpg')
# Reuse the metadata writer, without executing the legacy rebuild pipeline.
legacy=ast.parse((ROOT/'scripts/car-assets.py').read_text())
embed=next(n for n in legacy.body if isinstance(n,ast.FunctionDef) and n.name=='embed_source_xmp')
exec(compile(ast.Module(body=[embed],type_ignores=[]),str(ROOT/'scripts/car-assets.py'),'exec'))
def rect(im,spec):
 w,h=im.size;cx,cy,f=spec;side=min(w,h)*f
 x=max(0,min(w-side,cx*w-side/2));y=max(0,min(h-side,cy*h-side/2))
 return [round(x/w,6),round(y/h,6),round(side/w,6),round(side/h,6)]
def picture(entry,crop):
 im=Image.open(ROOT/'public'/entry['image'].lstrip('/'));w,h=im.size;x,y,cw,ch=crop
 return im.crop((round(x*w),round(y*h),round((x+cw)*w),round((y+ch)*h))).resize((180,180),Image.Resampling.LANCZOS)
if '--prepare' in sys.argv or '--publish' in sys.argv:
 primary_specs=json.loads((ROOT/'scripts/car-assets-extension-crops.json').read_text())
 variants=json.loads((ROOT/'scripts/car-assets-variants.json').read_text())
 profiles=json.loads((ROOT/'scripts/car-assets-profiles.json').read_text())
 bank=json.loads((ROOT/'src/detail/cars.json').read_text());extras=[b for b in bank if b['id'].startswith('us-')];original=[b for b in bank if re.fullmatch(r'car-0\d\d|car-100',b['id'])]
 assert len(original)==100
 fixes=json.loads((ROOT/'scripts/car-assets-primary-fixes.json').read_text())
 original=[fixes.get(b['id'],{}).get('entry',b) for b in original]
 clue_path=ROOT/'src/detail/clues.json';clues=json.loads(clue_path.read_text());new=[]
 for s in sources:
  info=metadata[s['file']];ext=info['extmetadata'];image='/cars/'+s['id'][-3:]+'.webp';im=Image.open(ROOT/'public'/image.lstrip('/'));spec=primary_specs[s['id']]
  entry={k:s[k] for k in ['id','make','model','aliases']}
  entry.update(detail=spec['detail'],image=image,width=im.width,height=im.height,crop=rect(im,spec['crop']),author=s.get('author') or clean(ext.get('Artist',{}).get('value','')) or clean(ext.get('Credit',{}).get('value','')),license=clean(ext.get('LicenseShortName',{}).get('value','')),licenseUrl=(ext.get('LicenseUrl',{}).get('value','') or info['descriptionurl']).replace('http://creativecommons.org/','https://creativecommons.org/'),sourceUrl=info['descriptionurl'])
  clue=dict(category=spec['category'],difficulty=spec['difficulty'],segment=s['segment'],era=s['era'],hintCrop=rect(im,spec['hint']))
  new.append(entry);clues[s['id']]=clue
 by_id={b['id']:b for b in original}
 for spec in variants:
  base=by_id[spec['base']];im=Image.open(ROOT/'public'/base['image'].lstrip('/'));entry={**base,'id':spec['id'],'detail':spec['detail'],'crop':rect(im,spec['crop'])}
  new.append(entry);clues[entry['id']]=dict(category=spec['category'],difficulty=spec['difficulty'],**profiles[base['id']],hintCrop=rect(im,spec['hint']))
 for b in original:clues[b['id']].update(profiles[b['id']])
 for id,fix in fixes.items():clues[id]['hintCrop']=fix['hintCrop']
 hint_overrides=ROOT/'scripts/car-assets-hint-overrides.json'
 if hint_overrides.exists():
  for id,spec in json.loads(hint_overrides.read_text()).items():
   b=by_id[id];im=Image.open(ROOT/'public'/b['image'].lstrip('/'));clues[id]['hintCrop']=rect(im,spec)
 bank=original+new+extras
 # Every new wider hint must retain the original clue as it adds context.
 for b in new:
  x,y,w,h=b['crop'];hx,hy,hw,hh=clues[b['id']]['hintCrop']
  ex,ey=2/b['width'],2/b['height']
  assert hx<=x+ex and hy<=y+ey and hx+hw>=x+w-ex and hy+hh>=y+h-ey, b['id']
 assert len(bank)>=250
 assert len({b['make']+'\x00'+b['model'] for b in original+new})==200
 assert len({b['id'] for b in bank})==len(bank)
 for b in bank:
  assert b['author'] and b['licenseUrl'].startswith('https://'), (b['id'],b['author'],b['licenseUrl'])
  assert clues[b['id']]['segment'] in ['everyday','performance','special']
  assert clues[b['id']]['era'] in ['classic','modern']
  for key in ['crop']:
   x,y,w,h=b[key];assert x>=0 and y>=0 and x+w<=1.00001 and y+h<=1.00001
 (CACHE/'cars.next.json').write_text(json.dumps(bank,ensure_ascii=False,indent=2)+'\n')
 (CACHE/'clues.next.json').write_text(json.dumps({b['id']:clues[b['id']] for b in bank},ensure_ascii=False,indent=2)+'\n')
 for start in range(0,len(new),20):
  sheet=Image.new('RGB',(1600,1200),'#eeeeee');d=ImageDraw.Draw(sheet)
  for i,b in enumerate(new[start:start+20]):
   x=(i%4)*400;y=(i//4)*240;sheet.paste(picture(b,b['crop']),(x,y));sheet.paste(picture(b,clues[b['id']]['hintCrop']),(x+190,y))
   d.text((x+4,y+184),b['id']+' '+b['make']+' '+b['model'],fill='black');d.text((x+4,y+202),b['detail']+' | crop / wider hint',fill='black')
  sheet.save(CACHE/f'extension-crops-{start//20+1}.jpg')
 print('Staged',len(bank),'clues for 200 distinct vehicles.',flush=True)
 if '--publish' in sys.argv:
  for name in ['cars','clues']:
   target=ROOT/f'src/detail/{name}.json';temp=target.with_suffix('.json.tmp');temp.write_bytes((CACHE/f'{name}.next.json').read_bytes());temp.replace(target)
  for fix in fixes.values():embed_source_xmp(DEST/fix['entry']['image'].rsplit('/',1)[1],fix['entry'])
  for s in sources:
   b=next(b for b in bank if b['id']==s['id']);embed_source_xmp(DEST/(s['id'][-3:]+'.webp'),b)
  credits=['# Car photograph credits','','Each photograph was resized and converted to WebP. The game displays selected crops. Photographs are licensed independently of application code. For CC BY-SA photographs, resized and cropped adaptations remain available under the same Creative Commons license as their source.','','| File | Car | Photographer | License | Original |','| --- | --- | --- | --- | --- |']
  credited=set()
  for b in bank:
   if b['image'] in credited:continue
   credited.add(b['image'])
   author=b['author'].replace('|','\\|').replace('\n',' ');credits.append(f"| {b['image'].rsplit('/',1)[1]} | {b['make']} {b['model']} | {author} | [{b['license']}]({b['licenseUrl']}) | [Source]({b['sourceUrl']}) |")
  (DEST/'CREDITS.md').write_text('\n'.join(credits)+'\n');print('Published atomically.',flush=True)
