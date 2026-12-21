from pathlib import Path
import os,bz2,struct
os.chdir(Path(__file__).resolve().parent)
flash=bz2.open('../.tools/home/.local/share/pebble-sdk/SDKs/4.44/sdk-core/pebble/emery/qemu/qemu_spi_flash.bin.bz2').read()
def gothic(start):
 p=start+1030
 glyph={}
 for c,off in struct.iter_unpack('<HH',flash[p:p+1484]):
  i=p+1484+off
  w,h,x,y,a=struct.unpack_from('<BBbbb',flash,i)
  glyph[chr(c)]=(a,[(x+j%w,y+j//w) for j in range(w*h) if flash[i+5+j//8]&(1<<(j%8))])
 return glyph
from PIL import Image,ImageDraw,ImageFont
K,W,B,P,A,G,L='#000000','#FFFFFF','#0055AA','#AA55FF','#FFAA00','#00AA55','#FFAAFF'
bots=['assistente','knowledge','ricerca-web','notturno']
states=['riposo','ascolto','ci-penso','fatto','serve-una-mano']
def bot(b,s,f):
 import random
 rng=random.Random(44+b)
 hi,base,shade,deep=[
 (L,'#AAAAFF',P,'#5500AA'),
 ('#FFFFAA',A,'#FF5500','#AA5500'),
 ('#55FFFF','#55FFAA','#00AA55','#005555'),
 ('#AAFFFF','#55AAFF','#0055FF',B)][b]
 mask=Image.new('1',(64,64));m=ImageDraw.Draw(mask)
 if b==0:m.rounded_rectangle((10,10,53,53),12,1)
 if b==1:
  for x in range(64):
   for y in range(64):
    a=abs(x-31.5);z=abs(y-31.5)
    if a+z<=27 and max(a,z)<=23 and 2*max(a,z)+min(a,z)<=47:mask.putpixel((x,y),1)
 if b==2:
  for box in [(8,23,33,48),(15,12,39,39),(30,14,50,37),(31,23,55,47),(19,23,45,52)]:m.ellipse(box,1)
 if b==3:m.rounded_rectangle((9,15,54,49),17,1)
 pet=Image.new('RGBA',mask.size);d=ImageDraw.Draw(pet)
 for y in range(6,58):
  for x in range(6,58):
   if not mask.getpixel((x,y)):continue
   def inside(a,z):return mask.getpixel((x+a,y+z))
   tone=base
   if not inside(-2,-4):tone=hi
   if not inside(3,6):tone=shade
   if not inside(1,2):tone=deep
   if not inside(-1,-1):tone=shade
   d.point((x,y),tone)
   if not all(inside(a,z) for a,z in [(1,0),(-1,0),(0,1),(0,-1)]) and rng.random()<.36:
    d.line((x,y,x+(1 if x>32 else -1),y+(1 if y>32 else -1)),tone)
 for j in range(95):
  x=rng.randrange(10,54);y=rng.randrange(10,54)
  if mask.getpixel((x,y)) and mask.getpixel((x-2,y+2)) and (y<22 or y>40 or x<16 or x>47):
   d.line((x,y,x-1,y+rng.randint(1,2)),hi if y<40 else base)
 for i in [-1,1]:
  x=32+i*[9,7,7,8][b];y=[31,29,32,32][b]
  if s==2:x+=[0,2,3,1][f];y-=3
  if s==3:d.arc((x-6,y-4,x+5,y+8),180,360,K,4)
  elif s==0 and f==3:d.rounded_rectangle((x-5,y,x+4,y+2),1,K)
  else:
   rx=[6,4,4,5][b];ry=[7,6,5,4][b]+(s==1)
   if s==4:rx=3;ry=6
   d.ellipse((x-rx,y-ry,x+rx-1,y+ry-1),K)
 out=Image.new('RGBA',(64,64))
 w,h,x,y=64,64,0,0
 if s==0:h=[64,66,68,64][f];y=64-h
 if s==1:w=50;h=[56,58,60][f];y=60-h
 if s==2:y=[0,-1,-2,-1][f]
 if s==3:y=[0,4,-7,-4,1][f]
 if s==4:x=[-4,4,-2,0][f]
 if s==5:w,h=[(12,12),(44,40),(70,68),(66,60),(64,64)][f];y=(64-h)//2
 if s==6:w,h=[(64,64),(68,53),(38,39),(10,10)][f];y=(64-h)//2
 out.alpha_composite(pet.resize((w,h),0),((64-w)//2+x,y))
 d=ImageDraw.Draw(out)
 if s==1:
  for i in range(f+1):
   for j in [-1,1]:
    u=32+j*(22+i*3)
    d.line([(u,26-i*2),(u+j*2,32),(u,38+i*2)],A,2)
 if s==2:
  for i in range(3):
   u=41+i*8;v=5-(2 if i==f else 0)
   d.ellipse((u,v,u+4,v+4),W if i==f else base)
 if s==3:
  for u,v in [(6,18),(57,10)]:
   t=[1,3,5,4,1][f]
   d.line((u-t,v,u+t,v),A,2);d.line((u,v-t,u,v+t),A,2)
 if s==4:
  d.ellipse((47,0,62,15),A,K,1);d.rectangle((54,3,55,8),K);d.rectangle((54,10,55,11),K)
 return out
states+=['entrata','uscita']
times=[[1700,400,1800,100],[160]*3,[270]*4,[70,80,110,90,90],[55,55,55,95],[40,40,55,55,80],[50,45,45,40]]
root=Path('sprites');root.mkdir(exist_ok=True)
def mini(b):return bot(b,0,0).resize((44,44),0)
for b,name in enumerate(bots):
 mini(b).save(root/(name+'-lista.png'),optimize=True)
 for s,t in enumerate(times):
  strip=Image.new('RGBA',(64*len(t),64))
  for f in range(len(t)):strip.paste(bot(b,s,f),(64*f,0))
  strip.save(root/(name+'-'+states[s]+'.png'),optimize=True)
fonts={18:gothic(6436341),24:gothic(6618529),-24:gothic(6609244)}
V='#AAAAFF';grey='#AAAAAA';mint='#55FFAA'
screens=[]
def start():
 global im,d
 im=Image.new('RGB',(200,228),K);d=ImageDraw.Draw(im)
def text(x,y,t,z=24,c=W,left=False):
 pts=[];k=0
 for char in t:
  a,p=fonts[z][char];pts.extend((i+k,j) for i,j in p);k+=a
 l,r=min(i for i,j in pts),max(i for i,j in pts)
 u,v=min(j for i,j in pts),max(j for i,j in pts)
 X=x-l if left else x-(r+l+1)//2
 Y=y-(u+v+1)//2
 assert X+l>=0 and X+r<200 and Y+u>=0 and Y+v<228,(t,X+r)
 d.point([(X+i,Y+j) for i,j in pts],c)
def box(x,y,w,h,r,c):d.rounded_rectangle((x,y,x+w-1,y+h-1),r,c)
def pet(s,f,x,y,size=128,b=0):
 p=mini(b) if size==44 else bot(b,s,f).resize((size,size),0)
 im.paste(p,(x,y),p)
def save(n):
 im.save(n+'.png',optimize=True);screens.append(im)
def head(t,c=V):
 text(12,15,t,18,c,True);text(188-17,15,'22:49',18,grey)
def action(t,c=V,mic=False):
 box(12,178,176,44,22,c)
 text(114 if mic else 100,200,t,24,K)
 if mic:
  box(66,189,8,14,4,K);d.arc((62,193,77,208),0,180,K,2);d.rectangle((69,207,70,211),K)
start()
for i in range(3):box(12,8+6*i,17,3,1,V)
text(37,15,'Bot',18,V,True);text(171,15,'22:49',18,grey)
pet(0,0,36,22)
text(100,155,'Angelina')
action('Parla',V,True);save('01-home')
start();head('Angelina',A);pet(1,2,36,22);text(100,155,'Ti ascolto');action('Invia',A)
save('02-ascolto')
start();head('Angelina');pet(2,1,36,34);text(100,176,'Ci penso')
save('03-attesa')
start();pet(0,0,4,0,44);text(51,22,'Angelina',18,V,True);text(169,22,'1 / 3',18)
for i,t in enumerate(['Per sabato ti','consiglio il treno','delle 9:15. Arrivi','a Bologna alle','10:40, in tempo','per la mostra.']):text(12,59+i*24,t,24,W,True)
for i in range(3):box(74+i*18,209,14,5,2,V if not i else '#555555')
d.line([(169,206),(176,213),(183,206)],V,3)
save('04-risposta')
start();head('I tuoi Bot')
for b,t in enumerate(['Angelina','Knowledge','Ricerca web','Notturno']):
 y=32+b*48
 if not b:
  box(4,y,192,48,13,W);d.line([(177,y+17),(184,y+24),(177,y+31)],K,3)
 pet(0,0,6,y+2,44,b);text(54,y+24,t,24,W if b else K,True)
save('05-bot')
start();head('Angelina',A);pet(4,3,52,32,96);text(100,148,'Dettatura non attiva');action('Riprova',A);save('06-errore')
start();head('OpenBot');pet(0,0,68,30,64)
for i,t in enumerate(['Apri le impostazioni','di OpenBot nell’app','Pebble e accedi.']):text(100,104+i*24,t,24)
action('Ricontrolla');save('07-login')
start();head('Angelina',mint);pet(3,2,36,36);text(100,175,'Risposta pronta');save('08-fatto')
board=Image.new('RGB',(860,492),'#555555')
for i,p in enumerate(screens):board.paste(p,(12+i%4*212,12+i//4*240))
board.resize((1720,984),0).save('tavola-2x.png',optimize=True)
for path in [*root.glob('*.png'),*Path('.').glob('0*.png'),Path('tavola-2x.png')]:
 p=Image.open(path)
 if path.parent==root:
  assert p.mode=='RGBA' and {v for n,v in p.getchannel('A').getcolors()}=={0,255}
  assert p.size==((44,44) if '-lista' in path.name else (64*len(times[next(i for i,s in enumerate(states) if path.stem.endswith('-'+s))]),64))
 elif path.name.startswith('0'):assert p.size==(200,228)
 assert all(all(v%85==0 for v in color) for n,color in p.getcolors(64))
print('PNG sprite, byte:',sum(p.stat().st_size for p in root.glob('*.png')))
