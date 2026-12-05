#!/usr/bin/env python3
"""Apply manually reviewed photo/crop profiles without modifying the live registry."""
import json,ast,re
from pathlib import Path
from PIL import Image,ImageDraw
ROOT=Path(__file__).resolve().parents[1];QA=Path('/tmp/us-market-import-photos');QA.mkdir(exist_ok=True)
# cx, cy, square side as fraction of shorter image dimension; hint same form.
# Each pair is visually checked after rendering; reviews manifest is the integration boundary.
SPECS={
1:(.507,.601,.25,.51,.58,.51,'Chunky climate-control dials','dashboard','medium'),
2:(.527,.374,.30,.527,.44,.65,'Round center vents','dashboard','medium'),
3:(.357,.477,.40,.35,.46,.78,'Sliding-door handle and window track','bodywork','hard'),
4:(.354,.690,.29,.38,.60,.63,'Sculpted center-console bridge','gear controls','hard'),
5:(.488,.650,.29,.492,.58,.64,'Shifter and console switch layout','gear controls','hard'),
6:(.658,.420,.30,.65,.43,.65,'Passenger grab handle and leather dash','trim','medium'),
7:(.554,.690,.26,.55,.59,.60,'Compact shifter and console layout','gear controls','hard'),
8:(.380,.605,.33,.38,.53,.65,'Twin climate dials and square dashboard','dashboard','medium'),
9:(.518,.725,.30,.52,.62,.64,'Push-button gear selector','gear controls','hard'),
10:(.549,.497,.29,.548,.53,.64,'Raised center audio console','dashboard','medium'),
11:(.565,.605,.37,.56,.58,.68,'Under-bed trunk and side-opening tailgate','bodywork','easy'),
12:(.594,.497,.29,.59,.53,.62,'Center vents and navigation surround','dashboard','hard'),
13:(.529,.402,.31,.53,.50,.70,'Tall squared-off center vent surrounds','dashboard','medium'),
14:(.541,.552,.32,.54,.54,.68,'Curving center-stack switches','dashboard','hard'),
15:(.516,.672,.28,.516,.58,.62,'Drive-mode dial above gear buttons','gear controls','medium'),
16:(.513,.743,.29,.515,.59,.65,'Vertical push-button shifter','gear controls','hard'),
17:(.563,.677,.27,.563,.59,.60,'Manual shifter and red-stitched console','gear controls','medium'),
18:(.817,.770,.28,.78,.62,.65,'Triple circular climate controls','dashboard','medium'),
19:(.665,.556,.27,.674,.53,.56,'Vertical rear light bars','lighting','easy'),
20:(.272,.333,.40,.285,.35,.84,'Swept chrome rear-window surround','trim','medium'),
21:(.470,.569,.25,.47,.50,.62,'Center-stack passenger grab handle','trim','medium'),
22:(.543,.754,.27,.545,.65,.60,'Wood-trimmed automatic gear gate','gear controls','hard'),
23:(.448,.446,.29,.445,.43,.57,'Tall segmented rear lamps','lighting','easy'),
24:(.425,.402,.30,.42,.40,.58,'Split front lamps and grille edge','lighting','medium'),
25:(.476,.547,.25,.48,.59,.58,'Three climate dials in red leather surround','dashboard','hard'),
26:(.489,.762,.28,.487,.60,.65,'Rotary gear selector and touch controller','gear controls','hard'),
27:(.564,.782,.28,.56,.64,.64,'Crystal rotary console controls','gear controls','hard'),
28:(.492,.729,.28,.49,.62,.64,'Twin console rotary controllers','gear controls','hard'),
29:(.800,.642,.29,.79,.60,.63,'Yellow dashboard climate panel','dashboard','hard'),
30:(.419,.697,.28,.43,.60,.64,'Angled dual-screen center console','dashboard','medium'),
31:(.486,.761,.27,.488,.62,.62,'Electronic shifter and drive-mode control','gear controls','hard'),
32:(.768,.357,.30,.785,.36,.58,'Recessed rear lamp and tailgate edge','lighting','medium'),
33:(.429,.629,.29,.429,.58,.62,'Silver center-stack frame and vents','dashboard','hard'),
34:(.599,.608,.27,.60,.56,.61,'Round climate dials and upright vents','dashboard','hard'),
35:(.708,.531,.28,.70,.54,.64,'Raised floating center-console bridge','gear controls','medium'),
36:(.552,.755,.30,.55,.62,.65,'Curved console and chrome gear gate','gear controls','hard'),
37:(.531,.505,.28,.53,.54,.66,'Layered dashboard vents and lower controls','dashboard','medium'),
38:(.510,.766,.28,.51,.63,.65,'Drive-mode dial behind the shifter','gear controls','hard'),
39:(.385,.532,.30,.385,.54,.68,'Broad stitched dashboard brow','trim','hard'),
40:(.165,.490,.36,.17,.48,.74,'Squared rear arch and cladding','bodywork','medium'),
41:(.611,.622,.28,.61,.57,.65,'Horizontal vents above climate panel','dashboard','hard'),
42:(.612,.356,.30,.612,.36,.59,'Hammerhead front lamp signature','lighting','medium'),
43:(.372,.410,.27,.37,.40,.53,'Thin rear light blade and black surround','lighting','medium'),
44:(.310,.408,.26,.30,.43,.57,'Triple front LED elements','lighting','medium'),
45:(.546,.372,.27,.547,.40,.55,'Rear lamp wrapping into the quarter panel','lighting','medium'),
46:(.531,.689,.26,.53,.57,.61,'High center console with sculpted shifter','gear controls','hard'),
47:(.539,.736,.26,.54,.60,.62,'Crossover console and compact gear selector','gear controls','hard'),
48:(.833,.428,.27,.82,.46,.59,'Capsule-shaped passenger air vent','dashboard','medium'),
49:(.745,.745,.27,.744,.60,.63,'Manual shifter and climate-control panel','gear controls','medium'),
50:(.526,.480,.27,.526,.47,.61,'Floating screen above slim central vents','dashboard','hard'),
51:(.606,.394,.26,.606,.40,.54,'Angular rear light lenses','lighting','medium'),
52:(.486,.715,.27,.487,.62,.64,'Faceted crystal gear selector','gear controls','medium'),
53:(.493,.666,.29,.49,.57,.64,'Dense two-sided console switch bank','gear controls','medium'),
54:(.445,.448,.28,.45,.48,.61,'Circular screen in textile dashboard','dashboard','medium'),
55:(.545,.397,.26,.545,.40,.53,'Split hammer-shaped front light','lighting','medium'),
56:(.479,.438,.28,.48,.50,.64,'Portrait display flanked by vertical vents','dashboard','medium'),
57:(.442,.758,.27,.44,.65,.61,'Floating console and patterned seat trim','trim','hard'),
58:(.650,.438,.28,.65,.46,.58,'Round front lamp in squared fender','lighting','medium'),
59:(.511,.746,.28,.51,.61,.64,'Glass center console and short selector','gear controls','medium'),
60:(.531,.647,.26,.53,.55,.62,'Round climate dials and compact shifter','gear controls','hard'),
61:(.678,.321,.26,.678,.35,.52,'Curved front lamp with separate elements','lighting','medium'),
62:(.759,.521,.30,.75,.51,.65,'Quilted leather rear door panel','upholstery','hard'),
63:(.779,.552,.29,.78,.54,.62,'Chrome organ-stop air vent controls','dashboard','hard'),
64:(.490,.726,.26,.49,.60,.61,'Rising rotary gear selector','gear controls','hard'),
65:(.451,.667,.27,.45,.56,.64,'Shifter surrounded by rising switch banks','gear controls','medium')
}
# Corrections after inspecting the full/initial/wider triptychs.
SPECS.update({
1:(.507,.601,.35,.51,.58,.51,'Chunky three-dial climate panel','dashboard','medium'),
2:(.625,.374,.30,.56,.44,.65,'Round center vent and radio edge','dashboard','medium'),
6:(.658,.420,.30,.65,.43,.65,'Metal-edged rectangular center vent','dashboard','medium'),
7:(.475,.820,.22,.51,.66,.65,'Compact shifter in wood-trimmed console','gear controls','hard'),
8:(.380,.605,.33,.38,.53,.65,'Climate dial in a square display surround','dashboard','medium'),
9:(.475,.880,.27,.50,.73,.64,'Push-button gear selector','gear controls','hard'),
12:(.594,.320,.29,.59,.45,.62,'Wide center vent above the display','dashboard','hard'),
13:(.620,.450,.31,.55,.50,.70,'Tall squared-off center vent surround','dashboard','medium'),
15:(.516,.525,.28,.516,.58,.62,'Large drive-mode dial above gear buttons','gear controls','medium'),
16:(.475,.880,.27,.50,.70,.65,'Vertical push-button shifter','gear controls','hard'),
18:(.817,.770,.28,.78,.62,.65,'Red hazard bar below the center screen','dashboard','hard'),
19:(.610,.730,.34,.65,.66,.60,'Machined wheel and squared wheel arch','wheels','hard'),
21:(.470,.569,.25,.47,.50,.62,'T-shaped shifter beside the console grab rail','gear controls','medium'),
22:(.543,.754,.27,.545,.65,.60,'Two-tone velour seat panels','upholstery','hard'),
29:(.780,.710,.29,.79,.62,.63,'Yellow dashboard and oval climate panel','dashboard','hard'),
30:(.300,.610,.28,.31,.55,.64,'Angled lower touchscreen console','dashboard','medium'),
37:(.520,.840,.25,.52,.81,.39,'Push-button gear row and console controls','gear controls','hard'),
38:(.510,.766,.28,.51,.63,.65,'Short electronic gear selector','gear controls','hard'),
42:(.600,.580,.30,.59,.52,.61,'Hammerhead front lamp signature','lighting','medium'),
43:(.530,.400,.23,.625,.38,.53,'Rear corner light blade and black surround','lighting','medium'),
44:(.270,.530,.26,.30,.54,.57,'Triple front LED elements','lighting','medium'),
45:(.450,.500,.27,.40,.57,.61,'Fuel flap above the sculpted rear arch','bodywork','hard'),
54:(.310,.405,.21,.29,.46,.39,'Textile dash with an upright metal vent','trim','hard'),
55:(.379,.713,.28,.42,.62,.60,'Geometric wheel with gold brake caliper','wheels','hard'),
56:(.479,.550,.31,.48,.54,.64,'Portrait display flanked by vertical vents','dashboard','medium'),
57:(.442,.758,.27,.44,.65,.61,'Diagonal-stitched seat fabric and rust bolsters','upholstery','hard'),
61:(.678,.540,.26,.65,.52,.52,'Curved front lamp with separate elements','lighting','medium'),
65:(.405,.370,.25,.49,.34,.55,'Vertical center vent with stitched dash brow','dashboard','medium')
})
# Explicit generation/source/quality concerns are never silently integrated.
SKIP={
3:'Underexposed source and generic door-handle detail do not provide a sufficiently clear clue; seek a sharper Sienna photograph.',
5:'Press-style scene with uncertain original authorship/possible rendering despite the Commons own-work claim; seek an attributable real photograph.',
58:'Visibly modified expedition build; retain for a later stock-production photo replacement.',
63:'The useful dashboard area is heavily out of focus; focused steering badge alone is not a useful model clue.'
}
def rect(cx,cy,frac,w,h):
 side=round(min(w,h)*frac);x=max(0,min(w-side,round(cx*w-side/2)));y=max(0,min(h-side,round(cy*h-side/2)))
 return [round(x/w,6),round(y/h,6),round(side/w,6),round(side/h,6)]
def build():
 sources=json.loads((ROOT/'scripts/us-market-import-sources.json').read_text());out=[]
 for c in sources:
  n=int(c['id'].split('-')[-1])
  if n not in SPECS or n in SKIP or not c.get('downloaded'):continue
  cx,cy,frac,hx,hy,hfrac,detail,cat,difficulty=SPECS[n];w=c['width'];h=c['height']
  crop=rect(cx,cy,frac,w,h);hint=rect(hx,hy,hfrac,w,h)
  # Basic geometry, with pixel rounding tolerance, before visual review.
  x,y,cw,ch=crop;xx,yy,ww,hh=hint
  assert abs(cw*w-ch*h)<.01,(n,'initial not square')
  assert abs(ww*w-hh*h)<.01,(n,'hint not square')
  assert xx<=x+.002 and yy<=y+.002 and xx+ww>=x+cw-.002 and yy+hh>=y+ch-.002,(n,'hint misses initial')
  ext=c['info']['extmetadata'];lic=c['metadataLicense'];lu=ext.get('LicenseUrl',{}).get('value') or c['licenseUrl']
  author=c['metadataAuthor']
  if n==58:author='Oleg Yunakov'
  car=dict(id=c['id'],make=c['make'],model=c['model'],aliases=[],detail=detail,image=f"/cars/{c['id']}.webp",width=w,height=h,crop=crop,author=author,license=lic,licenseUrl=lu.replace('http://creativecommons.org/','https://creativecommons.org/'),sourceUrl=c['info']['descriptionurl'])
  segment='everyday'
  if c['make'] in {'Porsche','Maserati','Alfa Romeo'}:segment='performance'
  if c['make'] in {'Bentley','Rolls-Royce','Polestar','Ineos'}:segment='special'
  clue=dict(category=cat,difficulty=difficulty,segment=segment,era='modern',hintCrop=hint)
  out.append(dict(car=car,clue=clue,visualReview=False))
 # Separate draft profiles; final reviewed manifest is written only after inspecting every rendered pair.
 (ROOT/'scripts/us-market-import-crop-profiles.json').write_text(json.dumps(out,indent=2,ensure_ascii=False)+'\n')
 (ROOT/'scripts/us-market-import-skipped.json').write_text(json.dumps([{'id':f'us-import-{n:03d}','reason':reason} for n,reason in SKIP.items()],indent=2)+'\n')
 for start in range(0,len(out),6):
  sheet=Image.new('RGB',(1100,2220),'#eeeeee');d=ImageDraw.Draw(sheet)
  for j,e in enumerate(out[start:start+6]):
   c=e['car'];im=Image.open(ROOT/'public'/c['image'].lstrip('/'));y=j*370
   full=im.copy();full.thumbnail((330,320));sheet.paste(full,(0,y+25))
   for k,r in enumerate([c['crop'],e['clue']['hintCrop']]):
    x,yy,w,h=r;part=im.crop((round(x*im.width),round(yy*im.height),round((x+w)*im.width),round((yy+h)*im.height))).resize((350,350),Image.Resampling.LANCZOS);sheet.paste(part,(360+k*370,y+20))
   d.text((4,y+3),f"{c['id']} {c['make']} {c['model']} | {c['detail']}",fill='black')
  sheet.save(QA/f'pairs-{start//6+1:02d}.jpg',quality=94)
 print('Draft pairs',len(out),'QA',QA)
if __name__=='__main__':build()
