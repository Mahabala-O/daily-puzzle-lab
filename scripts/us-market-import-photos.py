#!/usr/bin/env python3
"""Fetch explicitly researched Commons sources; authoring output is separate from the game bank."""
import json,re,html,subprocess,time,hashlib,urllib.parse,ast
from pathlib import Path
from PIL import Image,ImageOps,ImageDraw
ROOT=Path(__file__).resolve().parents[1]
CACHE=Path('/tmp/us-market-import-photos');CACHE.mkdir(exist_ok=True)
UA='DailyPuzzleLab-licensed-photo-audit/1.0 (Commons source attribution retained)'
def clean(s): return html.unescape(re.sub('<[^>]+>','',s or '')).strip()
def request(url,path):
 if path.exists(): return
 result=subprocess.run(['curl','--fail','--location','--silent','--show-error','--max-time','120','--retry','2','--retry-delay','2','--user-agent',UA,url,'-o',str(path)],capture_output=True)
 if result.returncode:
  path.unlink(missing_ok=True);raise RuntimeError(result.stderr.decode()[:500])
 time.sleep(.6)
def metadata(titles):
 url='https://commons.wikimedia.org/w/api.php?'+urllib.parse.urlencode(dict(action='query',format='json',titles='|'.join(titles),prop='imageinfo',iiprop='url|size|extmetadata',iiurlwidth=1600,redirects=1))
 p=CACHE/(hashlib.sha256(url.encode()).hexdigest()+'.json');request(url,p)
 return json.loads(p.read_text())
def fetch():
 bank=json.loads((ROOT/'src/detail/cars.json').read_text());known={(c['make'].lower(),c['model'].lower()) for c in bank}
 out=[];seen=set()
 for source in ['asian','european']:
  candidates=json.loads((ROOT/f'scripts/us-market-{source}-photo-candidates.json').read_text())['candidates']
  # Prefer explicitly U.S.-photographed alternatives where multiple sources exist.
  if source=='european': candidates=sorted(candidates,key=lambda c:0 if ('2007 Mercedes' in c.get('file','') or '2022 Audi' in c.get('file','')) else 1)
  for c in candidates:
   key=(c['make'].lower(),c['model'].lower())
   if key in known or key in seen: continue
   if c['model']=='QX65': continue # future-model identity/availability requires separate review
   seen.add(key);c=dict(c);c['file']=c.get('sourceFile',c.get('file'));c['id']=f'us-import-{len(out)+1:03d}';out.append(c)
 infos={}
 for i in range(0,len(out),15):
  data=metadata([c['file'] for c in out[i:i+15]])
  for p in data.get('query',{}).get('pages',{}).values():
   if p.get('imageinfo'): infos[p['title'].replace('_',' ')]=p['imageinfo'][0]
  print('Metadata',i,len(infos),flush=True)
 for c in out:
  info=infos.get(c['file'].replace('_',' '))
  if not info: c['downloadError']='No Commons metadata';continue
  c['info']=info;ext=info.get('extmetadata',{})
  c['metadataLicense']=clean(ext.get('LicenseShortName',{}).get('value',''));c['metadataAuthor']=clean(ext.get('Artist',{}).get('value',''))
  if not re.search(r'^CC|Public domain',c['metadataLicense'],re.I): c['downloadError']='License requires manual review: '+c['metadataLicense'];continue
  path=CACHE/(c['id']+'.source')
  try:
   request(info.get('thumburl',info['url']),path)
   im=ImageOps.exif_transpose(Image.open(path)).convert('RGB');im.thumbnail((1600,1200))
   im.save(ROOT/'public/cars'/f"{c['id']}.webp",'WEBP',quality=85,method=6)
   c['width'],c['height']=im.size;c['downloaded']=True
   print(c['id'],c['make'],c['model'],im.size,c['metadataLicense'],flush=True)
  except Exception as e: c['downloadError']=str(e);print(c['id'],'ERROR',e,flush=True)
 (ROOT/'scripts/us-market-import-sources.json').write_text(json.dumps(out,indent=2,ensure_ascii=False)+'\n')
 sheets(out)
def sheets(out):
 for start in range(0,len(out),12):
  sheet=Image.new('RGB',(1440,1160),'#ececec');draw=ImageDraw.Draw(sheet)
  for j,c in enumerate(out[start:start+12]):
   x=(j%4)*360;y=(j//4)*385
   p=ROOT/'public/cars'/f"{c['id']}.webp"
   if p.exists():
    im=Image.open(p);im.thumbnail((352,330));sheet.paste(im,(x,y))
   draw.text((x+4,y+334),f"{c['id']} {c['make']} {c['model']}",fill='black')
  sheet.save(CACHE/f'full-{start//12+1}.jpg')
if __name__=='__main__': fetch()
