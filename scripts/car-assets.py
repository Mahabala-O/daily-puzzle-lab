#!/usr/bin/env python3
"""Rebuild the licensed local car photograph bank from Wikipedia/Commons.
Requires Pillow. Run with python3 scripts/car-assets.py. Cache stored outside repo.
Photographs remain under each file's recorded license; local files are resized to WebP.
"""
import subprocess,json,pathlib,urllib.parse,re,time,concurrent.futures,html,sys
from PIL import Image,ImageOps,ImageDraw
ROOT=pathlib.Path(__file__).resolve().parents[1]
CACHE=pathlib.Path('/tmp/daily-puzzle-car-assets'); CACHE.mkdir(exist_ok=True)
DEST=ROOT/'public/cars'; DEST.mkdir(parents=True,exist_ok=True)
rows=[(line.split('\t')+[''])[:4] for line in (ROOT/'scripts/car-assets-seed.tsv').read_text().splitlines()]

def api(params,commons=False):
    u=('https://commons.wikimedia.org/w/api.php?' if commons else 'https://en.wikipedia.org/w/api.php?')+urllib.parse.urlencode({'action':'query','format':'json',**params})
    key=__import__('hashlib').sha256(u.encode()).hexdigest(); f=CACHE/(key+'.json')
    if f.exists(): return json.loads(f.read_text())
    for attempt in range(4):
        r=subprocess.run(['curl','-fsSL','--max-time','60','--retry','2',u],capture_output=True)
        try:
            j=json.loads(r.stdout)
            if 'error' in j: raise ValueError(j['error'])
            f.write_text(json.dumps(j)); return j
        except Exception as e:
            if attempt==3: raise RuntimeError((u,str(e),r.stderr.decode()))
            time.sleep(2)

def clean(s): return html.unescape(re.sub('<[^>]+>','',s or '')).strip()

def batch_pages():
    out={}
    for n in range(0,len(rows),20):
        j=api({'titles':'|'.join(r[2] for r in rows[n:n+20]),'redirects':1,'prop':'pageimages|images','piprop':'name|original','imlimit':500})
        redirects={r['from']:r['to'] for r in j.get('query',{}).get('redirects',[])}
        pages={p['title']:p for p in j['query']['pages'].values()}
        for row in rows[n:n+20]: out[row[2]]=pages.get(redirects.get(row[2],row[2]))
        print('Page batch',n,flush=True)
    return out

pages=batch_pages()
choices=[]
for idx,row in enumerate(rows):
    p=pages[row[2]]
    if not p or 'pageimage' not in p: print('MISSING',row,p); continue
    images=[i['title'] for i in p.get('images',[]) if re.search(r'interior|dashboard|cockpit|steering|gear.?shif|instrument|centre console',i['title'],re.I) and not re.search(r'logo|icon|flag|svg|ogg',i['title'],re.I)]
    choices.append({'idx':idx,'row':row,'page':p,'file':('File:'+p['pageimage']).replace('_',' '),'interiors':images})
(CACHE/'choices.json').write_text(json.dumps(choices,indent=2,ensure_ascii=False))
print('Interior options:',sum(bool(c['interiors']) for c in choices))
for c in choices:
    if c['interiors']: print(c['idx']+1,c['row'][0:2],c['interiors'])
# Each selection below is a photograph of the named production model. Exclude
# concept-car and other-model illustrations which can also appear in articles.
interior_pick={5:0,7:1,8:1,10:1,12:2,18:1,20:2,22:0,28:0,35:0,38:1,47:0,49:1,50:0,57:0,68:0,69:0,70:0,71:0,75:0,79:0,80:0,81:0,88:1,89:0,92:0,99:0}
for c in choices:
    n=c['idx']+1
    if n in interior_pick: c['file']=c['interiors'][interior_pick[n]]; c['interior']=True
choices[1]['file']='File:2018 Porsche 718 Cayman S S-A 2.5 Front.jpg'
choices[94]['file']='File:2017 Alfa Romeo Giulia Veloce TB Automatic 2.0 Front.jpg'
source_lock=ROOT/'scripts/car-assets-sources.json'
if source_lock.exists():
    locked=json.loads(source_lock.read_text())
    for c,source in zip(choices,locked,strict=True):
        assert source['id']==f"car-{c['idx']+1:03d}"
        c['file']=source['file']; c['interior']=source['interior']
infos={}
for start in range(0,len(choices),20):
    j=api({'titles':'|'.join(c['file'] for c in choices[start:start+20]),'prop':'imageinfo','iiprop':'url|size|extmetadata','iiurlwidth':1440},True)
    for p in j['query']['pages'].values():
        if 'imageinfo' in p: infos[p['title']]=p['imageinfo'][0]
    print('Metadata batch',start,flush=True)
(CACHE/'selected.json').write_text(json.dumps(choices,ensure_ascii=False,indent=2))
(CACHE/'infos.json').write_text(json.dumps(infos,ensure_ascii=False,indent=2))

def download(c):
    n=c['idx']+1; info=infos.get(c['file'])
    if not info: return n,'MISSING INFO'
    ext=info.get('extmetadata',{})
    license=clean(ext.get('LicenseShortName',{}).get('value',''))
    if not re.search('CC|Public domain|PD|GFDL',license,re.I): return n,'LICENSE '+license
    f=CACHE/f'{n:03d}.jpg'
    if not f.exists():
        time.sleep(0.35)
        result=subprocess.run(['curl','-fLsS','--max-time','90','--retry','2','--retry-all-errors',re.sub(r'/\d+px-', '/1280px-', info.get('thumburl',info['url']).split('?')[0]).replace('thumb.wikimedia.org','upload.wikimedia.org'),'-o',str(f)],capture_output=True)
        if result.returncode: return n,result.stderr.decode()
    try:
        image=ImageOps.exif_transpose(Image.open(f)).convert('RGB')
        image.thumbnail((1280,960))
        image.save(DEST/f'{n:03d}.webp','WEBP',quality=83,method=6)
        return n,'ok'
    except Exception as e: return n,str(e)
if '--metadata-only' not in sys.argv:
    with concurrent.futures.ThreadPoolExecutor(max_workers=1) as pool:
        for result in pool.map(download,choices): print('Download',*result,flush=True)

for start in range(0,100,25):
    sheet=Image.new('RGB',(1500,1350),'#eeeeee'); d=ImageDraw.Draw(sheet)
    for c in choices[start:start+25]:
        n=c['idx']+1; f=DEST/f'{n:03d}.webp'
        if not f.exists(): continue
        im=Image.open(f); im.thumbnail((290,225))
        x=((n-1)%5)*300; y=((n-1-start)//5)*270
        sheet.paste(im,(x,y)); d.text((x+4,y+228),f"{n:03d} {c['row'][0]} {c['row'][1]}",fill='black')
    sheet.save(CACHE/f'sheet-{start//25+1}.jpg')

# Crop centers and sizes are hand-selected against contact sheets. The side is
# measured against the photograph's shorter dimension so displayed crops are square.
crop_specs=json.loads((ROOT/'scripts/car-assets-crops.json').read_text())
bank=[]
for c in choices:
    n=c['idx']+1; f=DEST/f'{n:03d}.webp'; info=infos[c['file']]
    if not f.exists(): raise RuntimeError(f'Missing photograph {n}; rerun to retry downloads')
    im=Image.open(f); w,h=im.size
    cx,cy,fraction,detail=crop_specs[str(n)]; side=min(w,h)*fraction
    x=max(0,min(w-side,cx*w-side/2)); y=max(0,min(h-side,cy*h-side/2))
    ext=info['extmetadata']; make,model,page,aliases=c['row']
    a=clean(ext.get('Artist',{}).get('value','')) or clean(ext.get('Credit',{}).get('value',''))
    # Wikimedia authors occasionally include a long bilingual username note;
    # the complete linked original description remains available in sourceUrl.
    bank.append(dict(id=f'car-{n:03d}',make=make,model=model,aliases=aliases.split('|') if aliases else [],detail=detail,image=f'/cars/{n:03d}.webp',width=w,height=h,crop=[round(x/w,6),round(y/h,6),round(side/w,6),round(side/h,6)],author=a,license=clean(ext.get('LicenseShortName',{}).get('value','')),licenseUrl=(ext.get('LicenseUrl',{}).get('value','') or info['descriptionurl']).replace('http://creativecommons.org/','https://creativecommons.org/'),sourceUrl=info['descriptionurl']))
(ROOT/'src/detail/cars.json').write_text(json.dumps(bank,indent=2,ensure_ascii=False)+'\n')
for start in range(0,100,25):
    sheet=Image.new('RGB',(1250,1450),'#eeeeee'); d=ImageDraw.Draw(sheet)
    for b in bank[start:start+25]:
        n=int(b['id'][-3:]); im=Image.open(ROOT/'public'/b['image'].lstrip('/')); w,h=im.size
        x,y,cw,ch=b['crop']; im=im.crop((round(x*w),round(y*h),round((x+cw)*w),round((y+ch)*h))).resize((240,240),Image.Resampling.LANCZOS)
        px=((n-1)%5)*250; py=((n-1-start)//5)*290
        sheet.paste(im,(px,py)); d.text((px+4,py+243),f"{n:03d} {b['make']} {b['model']}",fill='black');d.text((px+4,py+258),b['detail'],fill='black')
    sheet.save(CACHE/f'crops-{start//25+1}.jpg')
print(f'Wrote {len(bank)} car records, {sum(bool(c.get("interior")) for c in choices)} interiors.',flush=True)

credits=['# Car photograph credits', '', 'Each photograph was resized and converted to WebP. The game displays selected crops from these photographs; the source photographs and their licenses remain available at the links below. These photographs are licensed independently of the application code.', '', 'For CC BY-SA photographs, the resized and cropped adaptations remain available under the same Creative Commons license as the source photograph.', '', '| File | Car | Photographer | License | Original |', '| --- | --- | --- | --- | --- |']
for b in bank:
    author=b['author'].replace('|','\\|').replace('\n',' ')
    credits.append(f"| {b['image'].rsplit('/',1)[1]} | {b['make']} {b['model']} | {author} | [{b['license']}]({b['licenseUrl']}) | [Source]({b['sourceUrl']}) |")
(DEST/'CREDITS.md').write_text('\n'.join(credits)+'\n')

# Add standard source/rights XMP to the WebP container without recompressing the
# original VP8/VP8L image payload. This preserves every decoded image pixel.
def embed_source_xmp(path, entry):
    import struct
    from xml.sax.saxutils import escape
    raw=path.read_bytes()
    assert raw[:4]==b'RIFF' and raw[8:12]==b'WEBP'
    chunks=[]; offset=12
    while offset<len(raw):
        tag=raw[offset:offset+4]; size=int.from_bytes(raw[offset+4:offset+8],'little')
        payload=raw[offset+8:offset+8+size]
        if tag!=b'XMP ': chunks.append([tag,payload])
        offset+=8+size+(size%2)
    if chunks[0][0]==b'VP8X':
        payload=bytearray(chunks[0][1]); payload[0]|=4; chunks[0][1]=bytes(payload)
    else:
        payload=bytes([4,0,0,0])+(entry['width']-1).to_bytes(3,'little')+(entry['height']-1).to_bytes(3,'little')
        chunks.insert(0,[b'VP8X',payload])
    xmp=(f'<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description rdf:about="" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:xmpRights="http://ns.adobe.com/xap/1.0/rights/" xmlns:impeccable="https://impeccable.style/ns/1.0/" dc:source="{escape(entry["sourceUrl"])}" xmpRights:WebStatement="{escape(entry["licenseUrl"])}" impeccable:origin="{escape(entry["sourceUrl"])}"><dc:creator><rdf:Seq><rdf:li>{escape(entry["author"])}</rdf:li></rdf:Seq></dc:creator><dc:rights><rdf:Alt><rdf:li xml:lang="x-default">{escape(entry["license"])}; resized and converted to WebP.</rdf:li></rdf:Alt></dc:rights></rdf:Description></rdf:RDF></x:xmpmeta>').encode()
    chunks.append([b'XMP ',xmp])
    body=b'WEBP'+b''.join(tag+struct.pack('<I',len(payload))+payload+(b'\0' if len(payload)%2 else b'') for tag,payload in chunks)
    path.write_bytes(b'RIFF'+struct.pack('<I',len(body))+body)

for entry in bank:
    embed_source_xmp(DEST/entry['image'].rsplit('/',1)[1], entry)

# Rebuild the locked 100-model extension and its alternative part clues after
# refreshing the original primary bank. --base-only is available for authoring.
if '--base-only' not in sys.argv and (ROOT/'scripts/car-assets-extension-crops.json').exists():
    subprocess.run([sys.executable,str(ROOT/'scripts/car-assets-extension.py'),'--download','--publish'],check=True)
