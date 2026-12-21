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
  if s==2:x+=[0,2,4,2][f];y-=3
  if s==3:d.arc((x-6,y-4,x+5,y+8),180,360,K,4)
  elif s==0 and f==3:d.rounded_rectangle((x-5,y,x+4,y+2),1,K)
  else:
   rx=[6,4,4,5][b];ry=[7,6,5,4][b]+(s==1)
   if s==4:rx=3;ry=7
   d.ellipse((x-rx,y-ry,x+rx-1,y+ry-1),K)
 out=Image.new('RGBA',mask.size)
 w,h,dy=64,64,0
 if s==0:h=[64,66,68,64][f];dy=64-h
 if s==1:w=50;h=56;dy=4
 if s==3:dy=[0,3,-6,-3,1][f]
 out.alpha_composite(pet.resize((w,h),0),((64-w)//2+(2*f-1 if s==4 else 0),dy))
 d=ImageDraw.Draw(out)
 def line(points,col=K,w=2):d.line(points,col,w)
 if s==1:
  for i in range(f+1):
   for x,j in [(9-i*3,-1),(54+i*3,1)]:line([(x,27-i*2),(x+j*2,32),(x,37+i*2)],B)
 if s==2:
  for i in range(min(f+1,3)):d.ellipse((46+i*6,7-i*3,49+i*6,10-i*3),K)
 if s==3:
  for x,y in [(6,20),(57,9)]:
   t=[2,4,5,3,1][f];line([(x-t,y),(x+t,y)],'#AA5500');line([(x,y-t),(x,y+t)],'#AA5500');d.rectangle((x-1,y-1,x+1,y+1),A)
 if s==4:
  d.ellipse((48,1,63,16),A,K,2);line([(55,4),(55,9)]);d.rectangle((55,11,56,12),K)
 return out
for b,name in enumerate(bots):
 for s,n in enumerate([4,3,4,5,2]):
  strip=Image.new('RGBA',(64*n,64))
  for f in range(n):strip.paste(bot(b,s,f),(64*f,0))
  strip.save('sprites/'+name+'-'+states[s]+'.png',optimize=True)
def txt(x,y,t,z=18,col=K,align='m',limit=188):
 while True:
  font=ImageFont.truetype('/usr/share/fonts/truetype/noto/NotoSans-CondensedBold.ttf',z)
  a,u,v,w=d.textbbox((0,0),t,font=font)
  if v-a<=limit:break
  z-=1
 d.text((x-a-{'m':(v-a)//2,'l':0,'r':v-a}[align],y-(u+w)//2),t,col,font)
def draw(img):
 global d
 d=ImageDraw.Draw(img);d.fontmode='1'
def paste(b,s,f,x,y,size):
 p=bot(b,s,f).resize((size,size),0);im.paste(p,(x,y),p)
screens=[]
def start(title,col=K,ink=W):
 global im
 im=Image.new('RGB',(200,228),W);draw(im)
 d.rectangle((0,0,199,24),col);txt(9,12,title,17,ink,'l');txt(191,12,'22:20',15,ink,'r')
def foot(t,c=K,i=W):
 d.rectangle((0,190,199,227),c);txt(100,209,t,17,i)
def save(file,label):
 im.save(file+'.png');screens.append((im,label))
start('I tuoi Bot');paste(0,0,0,36,26,128);txt(100,166,'Angelina',26)
foot('Tieni SELECT per parlare',B);save('01-home','Home')
start('Angelina',A,K);paste(0,1,2,36,26,128);txt(100,166,'Ti ascolto…',24)
foot('Rilascia per inviare',A,K);save('02-ascolto','Dettatura')
start('Angelina');paste(0,2,2,36,26,128);txt(100,166,'Ci penso…',24)
foot('BACK   Torna ai Bot');save('03-attesa','Attesa')
start('Angelina')
d.rounded_rectangle((24,32,192,64),9,B);txt(108,48,'Domani a Ferrara?',17,W)
d.rounded_rectangle((7,71,186,181),10,W,K,2)
for i,t in enumerate(['Nebbia al mattino,','poi torna il sole.','Da 1° a 8°, con','vento debole da est.']):txt(16,87+i*21,t,18,K,'l',164)
txt(173,170,'1 / 2',14,B,'r');d.rectangle((192,71,195,181),'#AAAAAA');d.rectangle((192,71,195,125),B)
foot('',B);d.rectangle((100,190,199,227),K);d.rectangle((0,190,99,227),B);txt(50,209,'Leggi',18,W);txt(150,209,'Timeline',18,W)
save('04-risposta','Risposta')
start('I tuoi Bot')
for b,t in enumerate(['Angelina','Knowledge','Ricerca web','Notturno']):
 y=25+51*b
 d.rectangle((0,y,199,y+50),B if not b else W)
 if b:d.line((8,y,191,y),'#AAAAAA')
 else:d.rounded_rectangle((5,y+3,49,y+47),10,W);d.polygon([(182,y+18),(190,y+25),(182,y+32)],W)
 paste(b,0,0,5,y+3,44);txt(60,y+25,t,20,K if b else W,'l',118)
save('05-bot','Scelta Bot')
start('Angelina');paste(0,4,1,52,29,96);txt(100,141,'Dettatura',22);txt(100,166,'non disponibile',22)
foot('SELECT   Riprova',A,K);save('06-errore','Errore')
start('OpenBot');paste(0,0,0,68,31,64)
for j,t in enumerate(['Apri le impostazioni','di OpenBot nell’app','Pebble e accedi.']):txt(100,112+26*j,t,20)
foot('SELECT   Ricontrolla',B);save('07-login','Accesso')
start('Timeline');paste(0,3,2,52,29,96);txt(100,140,'Pin aggiunto',23);txt(100,167,'Meteo a Ferrara',18)
foot('BACK   Alla risposta');save('08-timeline','Conferma Timeline')
board=Image.new('RGB',(1760,1232),'#000000');draw(board)
txt(40,54,'OpenBot   /   Pebble Time 2',46,W,'l',900);txt(1720,55,'ESEMPIO     •     200 × 228 PX     /     2×',26,L,'r',660)
for j,(im,label) in enumerate(screens):
 x=40+j%4*426;y=116+j//4*554
 txt(x,y,str(j+1).zfill(2)+'    '+label,27,L,'l',396)
 board.paste(im.resize((400,456),0),(x,y+34))
board.save('tavola-2x.png')
