#!/usr/bin/env python3
"""Discover Commons photograph candidates for the model extension (authoring only)."""
import concurrent.futures,hashlib,json,pathlib,subprocess,urllib.parse,time
ROOT=pathlib.Path(__file__).resolve().parents[1]
CACHE=pathlib.Path('/tmp/daily-puzzle-car-extension');CACHE.mkdir(exist_ok=True)
rows=[(s.split('\t')+[''])[:5] for s in (ROOT/'scripts/car-assets-extension-seed.tsv').read_text().splitlines()]
def api(params):
 u='https://en.wikipedia.org/w/api.php?'+urllib.parse.urlencode({'action':'query','format':'json',**params});f=CACHE/(hashlib.sha256(u.encode()).hexdigest()+'.json')
 if f.exists():return json.loads(f.read_text())
 for attempt in range(4):
  time.sleep(7)
  r=subprocess.run(['curl','-A','DailyPuzzleLabAssetImporter/1.0 (https://github.com/Mahabala-O/daily-puzzle-lab)','-fsSL','--max-time','60','--retry','1','--retry-delay','7','--retry-all-errors',u],capture_output=True)
  try:
   j=json.loads(r.stdout);assert 'error' not in j,j;f.write_text(json.dumps(j));return j
  except Exception:
   print('Retry',params.get('titles'),attempt,r.stderr.decode()[:200],flush=True)
   if attempt==3:raise
   time.sleep(7)
result=[]
for start in range(0,len(rows),10):
 batch=rows[start:start+10]; pages={}; redirects={}; continuation={}
 while True:
  j=api({'titles':'|'.join(r[2] for r in batch),'redirects':1,'prop':'pageimages|images','piprop':'name','imlimit':500,**continuation})
  for r in j.get('query',{}).get('redirects',[]): redirects[r['from']]=r['to']
  for p in j['query']['pages'].values():
   if p['title'] not in pages: pages[p['title']]={**p,'images':[]}
   pages[p['title']]['images'].extend(p.get('images',[]))
  print('Batch',start,'continue',j.get('continue'),flush=True)
  if 'continue' not in j:break
  continuation=j['continue']
 for i,row in enumerate(batch,start+101):
  p=pages[redirects.get(row[2],row[2])]; images=[f['title'] for f in p.get('images',[]) if f['title'].lower().endswith(('.jpg','.jpeg','.png'))]
  result.append(dict(id=f'car-{i:03d}',row=row,title=p['title'],front=('File:'+p.get('pageimage','')).replace('_',' '),images=images))
(CACHE/'discovery.json').write_text(json.dumps(result,ensure_ascii=False,indent=2))
for b in result:
 cand=[f for f in b['images'] if any(k in f.lower() for k in ['interior','dashboard','cockpit','rear','back','steering','seat','door','exhaust','tail'])]
 print(b['id'],b['row'][:2],b['front']);print('\n'.join(cand[:25]))
