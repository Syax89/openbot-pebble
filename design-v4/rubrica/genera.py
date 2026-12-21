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
K,W,B,G='#000000','#FFFFFF','#0055AA','#AAAAAA'
fonts={18:gothic(6436341),24:gothic(6618529),-24:gothic(6609244)}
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
old=Path('../../design-v3/sistema')
def save(name):
 im.save(name+'.png',optimize=True);screens.append(im)
from math import hypot,sqrt
assets=Path('../pastello');assets.mkdir(exist_ok=True)
colors=['AAAAFF','FFFFAA','AAFFAA','AAFFFF']
def indexed(size,b=0):
 p=Image.new('P',(size,size),0)
 p.putpalette(bytes.fromhex('000000 555555 '+colors[b]+' 000000 FFFFFF'))
 return p
def export(p,name):
 p.save(assets/name,transparency=0,bits=4,optimize=True)
def sprite(b,size,sel=False):
 # Distanze delle sagome v3 Sistema, campionate alla risoluzione di destinazione.
 p=indexed(size,b)
 scale=(20 if size==24 else size)/[44,46.54,46,46][b]


 def rounded(x,y,w,h,r):
  u=abs(x)-w+r;v=abs(y)-h+r
  return hypot(max(0,u),max(0,v))+min(0,max(u,v))-r
 def dist(x,y):
  if b==0:return rounded(x,y,22,22,13)
  if b==1:return rounded((x+y)/sqrt(2),(x-y)/sqrt(2),18.6,18.6,7)
  if b==2:return min(hypot(x,y+5)-15,rounded(x,y-6,23,12,12))
  return rounded(x,y,23,17,17)

 for y in range(size):
  for x in range(size):
   v=scale*dist((x+.5-size/2)/scale,(y+.5-size/2)/scale+(1 if b==2 else 0))
   if v<=0:p.putpixel((x,y),1 if v>-(1 if size==24 else 2) else 2)
 if sel:
  from PIL import ImageFilter
  rim=p.point([0]+[255]*255,'L').filter(ImageFilter.MaxFilter(3))
  for y in range(size):
   for x in range(size):
    if rim.getpixel((x,y)) and not p.getpixel((x,y)):p.putpixel((x,y),4)
 d=ImageDraw.Draw(p)
 w,h,gap={44:(7,12,8),32:(5,8,6),24:(3,4,4)}[size]
 for x in [size//2-gap//2-w,size//2+gap//2]:
  y=(size-h)//2+int(b==2)
  d.ellipse((x,y,x+w-1,y+h-1),3)
 return p
def fname(b,size,sel=False):return 'bot%d-%d%s.png'%(b,size,'-sel' if sel else '')
for b in range(4):
 for size in (44,32,24):export(sprite(b,size),fname(b,size))
 export(sprite(b,24,True),fname(b,24,True))
def badge(x,y,w,b=0,selected=False):
 icon=Image.open(assets/fname(b,w,selected)).convert('RGBA')
 im.paste(icon,(x,y),icon)
# Tre colonne per famiglia, due fondi.
sheet=Image.new('RGB',(624,128),W)
ImageDraw.Draw(sheet).rectangle((0,64,623,127),K)
for b in range(4):
 for j,size in enumerate([44,32,24]):
  for black in [0,1]:
   icon=Image.open(assets/fname(b,size,size==24 and black)).convert('RGBA')
   sheet.paste(icon,(156*b+[32,84,124][j]-size//2,32+64*black-size//2),icon)
sheet.resize((1872,384),0).save(assets/'pastello.png')
def head(*icons):
 start()
 text(83 if icons else 100,10,'22:49',18)
 if icons:box(166,0,34,228,0,K)
 for name in icons:
  icon=Image.open(old/'icone'/(name+'.png')).convert('RGBA')
  y=dict(up=38,down=190).get(name,114)
  im.paste(icon,(183-icon.width//2,y-icon.height//2),icon)
head('up','mic','down')
for i in range(3):box(10,36+5*i,15,2,0,B)
text(31,42,'Bot',18,B,True)
badge(61,76,44);text(83,141,'Angelina');text(83,190,'Parla',18,B)
save('01-home')
for state,(title,name) in enumerate([('Invio in corso','02-invio'),('In attesa','03-attesa')]):
 head();text(100,37,'Angelina',18);badge(84,67,32)
 text(100,130,title)
 for i in range(3):box(84+12*i,158,8,3,0,B if state==i else K)
 save(name)
pages=[['Per la mostra di','sabato ti consiglio','il treno delle 9:15.','Arriva a Bologna','alle 10:40 senza','dover cambiare.'],['Dalla stazione','puoi raggiungere','il museo a piedi','in venti minuti.','La visita inizia','alle 11:30.']]
for n,lines in enumerate(pages):
 head('mic','up' if n else 'down')
 badge(8,31,24);text(40,43,'Angelina',18,K,True);text(136,43,str(n+1)+' / 2',18,B)
 for i,t in enumerate(lines):
  assert sum(fonts[-24][c][0] for c in t)<=146,t
  text(8,78+i*24,t,-24,K,True)
 box(160,66,3,144,0,G);box(160,66+72*n,3,72,0,B)
 save(['04-risposta','04b-risposta-pagina2'][n])
head();text(10,32,'Bot',18,K,True);text(173,32,'2 / 3',18,B)
for i,(bot_id,nome) in enumerate([(2,'Ricerca'),(0,'Angelina'),(1,'Knowledge')]):
 y=45+61*i
 if i==1:box(0,y,200,61,0,K)
 badge(10,y+18,24,bot_id,i==1)
 text(45,y+30,nome,24,W if i==1 else K,True)
save('05-bot')
for error in [True,False]:
 head('retry')
 mark=Image.new('1',(24,24));a=ImageDraw.Draw(mark)
 if error:
  a.polygon([(11,0),(12,0),(23,21),(23,23),(0,23),(0,21)],1)
  a.polygon([(11,5),(12,5),(21,21),(2,21)],0)
  a.rectangle((11,10,12,15),1);a.rectangle((11,18,12,19),1)
  lines=['Dettatura','non disponibile']
 else:
  a.rounded_rectangle((5,0,18,18),6,outline=1,width=2)
  a.rounded_rectangle((0,10,23,23),2,0,1,2)
  a.rectangle((11,15,12,18),1)
  lines=['Apri le impostazioni','di OpenBot nell’app','Pebble e accedi.']
 symbol=indexed(24);symbol.paste(3,(0,0,24,24),mark)
 export(symbol,"warn.png" if error else "lock.png")
 im.paste(K,(71,51,95,75),mark)
 for i,t in enumerate(lines):text(83,119+i*24-(0 if error else 12),t,24 if error else 18)
 text(83,196,'Riprova' if error else 'Ricontrolla',18,B)
 save('06-errore' if error else '07-login')
board=Image.new('RGB',(860,492),'#555555')
for i,p in enumerate(screens):board.paste(p,(12+i%4*212,12+i//4*240))
board.resize((1720,984),0).save('tavola-2x.png',optimize=True)
im=Image.new('RGB',(860,1056),'#555555');d=ImageDraw.Draw(im)
for i,title in enumerate(['V3  /  Sistema','V4  /  Rubrica vocale']):
 text(12,18+i*528,title,24,W,True)
 im.paste(board if i else Image.open(old/'tavola-2x.png').resize(board.size,0),(0,36+i*528))
im.resize((1720,2112),0).save('confronto-2x.png',optimize=True)
