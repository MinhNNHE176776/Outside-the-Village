from pathlib import Path
from PIL import Image
import json

ROOT=Path(__file__).parent
BASE=ROOT.parent
OUT=ROOT/'assets'
groups={
 'archers': [('Sylva','nature','gatherer',3),('Gale','wind','guard',2),('Lumi','ice','cook',3)],
 'warriors':[('Doran','earth','guard',2),('Haldor','fire','smith',3),('Eirik','ice','guard',3)],
 'ogres':[('Tuk','earth','lumber',2),('Moro','shadow','guard',4),('Bruk','fire','lumber',3)],
 'wizards':[('Orin','fire','cook',3),('Yuki','ice','guard',4),('Mộc','nature','gatherer',3)],
 'witchers':[('Nami','water','cook',3),('Cỏ','nature','gatherer',2),('Ember','fire','cook',3)],
 'fighters':[('Leon','fire','guard',3),('Rook','lightning','smith',4),('Raven','shadow','guard',3)],
 'ninjas':[('Kuro','shadow','guard',4),('Lá','nature','gatherer',2),('Kaze','wind','guard',3)],
 'miners':[('Flint','earth','smith',2),('Borin','fire','smith',3),('Cobalt','ice','smith',2)],
 'skeletons':[('Bones','shadow','smith',2),('Ivory','ice','guard',2),('Vương Tro','lightning','guard',4)],
 'goblins':[('Gruk','earth','guard',2),('Zig','wind','lumber',2),('Rêu','nature','gatherer',3)]}
actors=[]

def pack(key,paths):
    frames=[]
    for p in paths:
        im=Image.open(p).convert('RGBA');box=im.getbbox()
        frames.append(im.crop(box))
    scale=min(140/max(im.height for im in frames),156/max(im.width for im in frames))
    atlas=Image.new('RGBA',(192*6,192))
    for i,im in enumerate(frames):
        im=im.resize((max(1,round(im.width*scale)),max(1,round(im.height*scale))),Image.Resampling.LANCZOS)
        atlas.alpha_composite(im,(i*192+round((192-im.width)/2),171-im.height))
    atlas.save(OUT/(key+'.webp'),lossless=True)

for directory in ['character-previews','remaining-18']:
    manifest=json.loads((BASE/directory/'manifest.json').read_text())
    for key in manifest:
        group=key.rsplit('-',1)[0];variant=int(key.rsplit('-',1)[1])-1
        name,element,job,rarity=groups[group][variant]
        pack(key,sorted((BASE/directory/'sprites'/key).glob('*.png')))
        actors.append(dict(id=key,name=name,element=element,job=job,rarity=rarity,group=group,asset='assets/'+key+'.webp'))
for key,name,element,rarity in [('greybeard','Bjorn','earth',3),('blackbeard','Soren','shadow',4)]:
    folder=BASE/'viking-complete'/key
    poses=['idle-1','idle-2','run-1','run-3','attack-windup','attack-slash']
    pack(key,[folder/(p+'.png') for p in poses])
    actors.append(dict(id=key,name=name,element=element,job='guard',rarity=rarity,group='vikings',asset='assets/'+key+'.webp'))
pack('hero',[BASE/'viking-animation'/p for p in ['pose-2-0.png','pose-2-1.png','pose-0-0.png','pose-0-1.png','pose-1-0.png','pose-1-2.png']])
Image.open(BASE/'generated_images/exec-27cc7422-12bb-44a3-9935-a67d331ddad4.png').convert('RGB').save(OUT/'forest.webp',quality=90)
(ROOT/'catalog.js').write_text('window.CHARACTERS = '+json.dumps(actors,ensure_ascii=False)+';\n')
print('Packed',len(actors),'companions + hero and forest map.')
