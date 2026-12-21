from pathlib import Path
import os,bz2,struct
os.chdir(Path(__file__).resolve().parent)
flash=bz2.open('../../.tools/home/.local/share/pebble-sdk/SDKs/4.44/sdk-core/pebble/emery/qemu/qemu_spi_flash.bin.bz2').read()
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

from math import hypot,sqrt
from functools import lru_cache
@lru_cache(None)
def body(b,size=64):
 hi,base,shade,deep=[
 (L,'#AAAAFF',P,'#5500AA'),
 ('#FFFFAA',A,'#FF5500','#AA5500'),
 ('#55FFFF','#55FFAA','#00AA55','#005555'),
 ('#AAFFFF','#55AAFF','#0055FF',B)][b]

 scale=size/64
 out=Image.new('RGBA',(size,size))
 def rounded(x,y,w,h,r):
  u=abs(x)-w+r;v=abs(y)-h+r
  return hypot(max(0,u),max(0,v))+min(0,max(u,v))-r
 def dist(x,y):
  if b==0:return rounded(x,y,22,22,13)
  if b==1:return rounded((x+y)/sqrt(2),(x-y)/sqrt(2),18.6,18.6,7)
  if b==2:return min(hypot(x,y+5)-15,rounded(x,y-6,23,12,12))
  return rounded(x,y,23,17,17)
 d=ImageDraw.Draw(out)
 for j in range(size):
  for i in range(size):
   x=(i+.5)/scale-32;y=(j+.5)/scale-32
   v=dist(x,y)
   if v>0:continue
   c=base
   if v>-2/scale:c=deep
   elif dist(x,y+4)>-2/scale:c=shade
   elif y<-6 and x<4 and ((x+8)/8)**2+((v+4.8)/1.7)**2<=1:c=hi
   d.point((i,j),c)
 return out
def bot(b,s,f,size=64):
 out=body(b,size).copy();d=ImageDraw.Draw(out)
 def rect(x,y,w,h,c,r=1):
  d.rounded_rectangle((x,y,x+w-1,y+h-1),r,c)
 for sign in (-1,1):
  x=32+sign*[9,7,8,9][b]; y=32
  rx=4;ry=7
  if b==2:y+=2;x-=sign
  if s==0:
   y+=[0,-1,-2,0][f];ry=[7,7,6,1][f]
  if s==1:ry=[6,7,8][f]
  if s==2:x+=[0,1,2,1][f];y-=[1,2,3,2][f]
  if s==3:
   y+=[1,2,-3,-1,0][f]
   for k in range(-5,5):
    u=abs(k+.5)
    rect(x+k,y-3+int(u*u/5),1,3,K,0)
   continue
  if s==4:x+=[-2,2,-1,0][f];rx=3;ry=6
  if s==5:ry=[1,3,6,8,7][f]
  if s==6:ry=[7,5,3,1][f]
  a,z,w,h=[round(i*size/64) for i in (x-rx,y-ry,x+rx,y+ry)]
  if ry==1:rect(a,z,w-a,h-z,K,0)
  else:d.ellipse((a,z,w-1,h-1),K)
 if s==1:
  for i in range(f+1):
   h=[6,12,8][i]
   for x in (6-3*i,56+3*i):rect(x,32-h//2,2,h,A,0)
 if s==2:
  for i in range(3):
   u=41+i*8;v=3-(2 if i==f else 0)
   d.ellipse((u,v,u+4,v+4),K if i==f else B)
 if s==3:
  for x,y in [(5,10),(58,10)]:
   r=[2,3,5,4,2][f]
   rect(x-1,y-r,3,r*2+1,A,0);rect(x-r,y-1,r*2+1,3,A,0)
 if s==4:
  d.ellipse((50,0,63,13),A,K,1);rect(55,2,3,5,K,0);rect(55,9,3,3,K,0)
 return out
states+=['entrata','uscita']
times=[[1700,400,1800,100],[160]*3,[270]*4,[70,80,110,90,90],[55,55,55,95],[40,40,55,55,80],[50,45,45,40]]
root=Path('sprites');root.mkdir(exist_ok=True)
def mini(b):return bot(b,0,0,44)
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
 im=Image.new('RGB',(200,228),W);d=ImageDraw.Draw(im)
def text(x,y,t,z=24,c=K,left=False):
 pts=[];k=0
 for char in t:
  a,p=fonts[z][char];pts.extend((i+k,j) for i,j in p);k+=a
 l,r=min(i for i,j in pts),max(i for i,j in pts)
 u,v=min(j for i,j in pts),max(j for i,j in pts)
 X=x-l if left else x-(r+l+1)//2
 Y=y-(u+v+1)//2
 assert X+l>=0 and X+r<200 and Y+u>=0 and Y+v<im.height,(t,X+r)
 d.point([(X+i,Y+j) for i,j in pts],c)
def box(x,y,w,h,r,c):d.rounded_rectangle((x,y,x+w-1,y+h-1),r,c)
def pet(s,f,x,y,size=128,b=0):
 p=mini(b) if size==44 else bot(b,s,f).resize((size,size),0)
 im.paste(p,(x,y),p)
def save(n):
 im.save(n+'.png',optimize=True);screens.append(im)
def icon(name,y):
 global d
 size={'up':(15,9),'down':(15,9),'mic':(15,18),'send':(19,17),'retry':(17,17)}[name]
 p=Image.new('RGBA',size);a=ImageDraw.Draw(p)
 if name in ['up','down']:
  for x in range(15):
   v=abs(x-7);a.line((x,v,x,v+1),W)
  if name=='down':p=p.transpose(Image.Transpose.FLIP_TOP_BOTTOM)
 if name=='mic':
  a.rounded_rectangle((4,0,10,10),3,W)
  a.arc((0,1,14,14),0,180,W,2);a.rectangle((7,14,8,16),W);a.rectangle((4,16,10,17),W)
 if name=='send':
  a.polygon([(0,0),(18,8),(0,16),(3,9),(11,8),(3,7)],W)
  a.polygon([(4,4),(12,7),(5,6)],(0,0,0,0));a.polygon([(4,12),(12,9),(5,10)],(0,0,0,0))
 if name=='retry':
  a.arc((0,0,16,16),-88,210,W,2);a.polygon([(0,0),(0,7),(7,7)],W)
 assert p.getbbox()==(0,0,*size)
 Path('icone').mkdir(exist_ok=True);p.save('icone/'+name+'.png')
 im.paste(p,(183-size[0]//2,y-size[1]//2),p)
def head(side='',name=''):
 start()
 text(83 if side else 100,10,'22:49',18)
 if name:text(83 if side else 100,36,name,18)
 if not side:return
 box(166,0,34,228,0,K)
 if side in ['home','read']:icon('down',190)
 if side=='home':icon('up',38)
 icon('mic' if side in ['home','read'] else side,114)
def action(t):text(83,196,t,18,B)
head('home')
for i in range(3):box(10,36+i*5,15,2,0,B)
text(31,42,'Bot',18,B,True)
pet(0,0,27,48,112);text(83,161,'Angelina');action('Parla');save('01-home')
head('send','Angelina');pet(1,2,19,36);text(83,161,'Ti ascolto');action('Invia');save('02-ascolto')
head('','Angelina');pet(2,1,36,55)
text(100,196,'Ci penso');save('03-attesa')
head('read');pet(0,0,1,21,44);text(45,43,'Angelina',18,K,True);text(138,43,'1 / 3',18,B)
def measure(t):
 return sum(fonts[-24][c][0] for c in t)
lines=['']
for word in 'Per sabato ti consiglio il treno delle 9:15. Arrivi a Bologna alle 10:40, in tempo per la mostra delle 11:30. Porta il biglietto sul telefono.'.split():
 s=(lines[-1]+' '+word).strip()
 if measure(s)>146:lines.append(word)
 else:lines[-1]=s
for i,t in enumerate(lines[:6]):
 text(8,78+i*24,t,-24,K,True)
assert im.crop((154,66,160,210)).getextrema()==((255,255),)*3
box(160,66,3,144,0,grey);box(160,66,3,48,0,B)
save('04-risposta')
head();text(10,32,'Bot',18,K,True);text(173,32,'1 / 4',18,B)
for b,t in enumerate(['Angelina','Knowledge','Ricerca web']):
 y=45+61*b
 if b==0:box(0,y,200,61,0,K)
 pet(0,0,10,y+8,44,b);text(63,y+30,t,24,K if b else W,True)
save('05-bot')
head('retry','Angelina');pet(4,3,35,43,96)
text(83,143,'Dettatura');text(83,166,'non attiva');action('Riprova');save('06-errore')
head('retry');pet(0,0,51,25,64)
for i,t in enumerate(['Apri le impostazioni','di OpenBot nell’app','Pebble e accedi.']):text(83,104+i*23,t,18)
action('Ricontrolla');save('07-login')
head('','Angelina');pet(3,2,36,55);text(100,196,'Risposta pronta');save('08-fatto')
board=Image.new('RGB',(860,492),'#555555')
for i,p in enumerate(screens):
 assert all(all(v%85==0 for v in c) for n,c in p.getcolors(64))
 board.paste(p,(12+i%4*212,12+i//4*240))
board.resize((1720,984),0).save('tavola-2x.png',optimize=True)
im=Image.new('RGB',(860,1056),'#555555');d=ImageDraw.Draw(im)
for i,t in enumerate(['V3   /   Slick','V3   /   Sistema']):
 text(12,18+528*i,t,24,W,True)
 im.paste(board if i else Image.open('../tavola-2x.png').resize(board.size,0),(0,36+528*i))
im.resize((1720,2112),0).save('confronto-2x.png',optimize=True)
preview=Image.new('RGB',(128,128),W)
for i in range(4):
 p=bot(i,0,0);preview.paste(p,(i%2*64,i//2*64),p)
preview.resize((1024,1024),0).save('bot-8x.png')
from zipfile import ZipFile
from verifica import verify
verify()
assert len(list(root.glob('*.png')))==32
for p in screens:assert p.size==(200,228)
comparison=Image.open('confronto-2x.png')
for i,name in enumerate(['../tavola-2x.png','tavola-2x.png']):
 y=72+1056*i
 assert comparison.crop((0,y,1720,y+984)).tobytes()==Image.open(name).convert('RGB').tobytes()
with ZipFile('sistema.zip','w',8) as z:
 for path in [*Path().glob('0*.png'),*root.glob('*.png'),*Path('icone').glob('*.png'),'bot-8x.png','NOTE.md','verifica.py','genera.py','tavola-2x.png','confronto-2x.png']:z.write(path)
with ZipFile('sistema.zip') as z:assert z.testzip() is None and len(z.namelist())==51
