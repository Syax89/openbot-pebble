from PIL import Image,ImageDraw,ImageFont
K,W,B,P,A,G,L='#000000','#FFFFFF','#0055AA','#AA55FF','#FFAA00','#00AA55','#FFAAFF'
bots=['assistente','knowledge','ricerca-web','notturno']
states=['riposo','ascolto','ci-penso','fatto','serve-una-mano']
def bot(b,s,f):
 c=[P,'#55AAFF',G,A][b]
 im=Image.new('RGBA',(64,64))
 d=ImageDraw.Draw(im)
 def r(box,rad,col):d.rounded_rectangle(box,rad,col,K,2)
 def line(points,col=K,w=2):d.line(points,col,w)
 r((22,43,41,55),4,c)
 for x in [24,34]:r((x,55,x+5,59),1,K)
 for x in [14,42]:
  y=40 if s==3 and f in [1,2,3] else 46
  r((x,y,x+7,y+5),2,c)
 r((12,16,51,45),9,c);r((17,22,46,40),5,W)
 for x in [24,36]:
  if s==3:line([(x-1,31),(x+2,28),(x+5,31)])
  elif s==0 and f==3:line([(x,30),(x+4,30)])
  else:r((x,26,x+3,32),2,K)
 if s==1:d.ellipse((30,34,33,37),K)
 elif s==4:line([(29,36),(35,36)])
 else:line([(28,35),(30,37),(33,37),(36,35)])
 h=Image.new('RGBA',im.size);d=ImageDraw.Draw(h)
 if b==0:
  d.pieslice((15,6,48,32),180,360,B,K,2);line([(16,19),(48,19)])
  d.polygon([(43,16),(60,19),(57,22),(43,21)],B,K,2);r((30,5,33,7),1,K)
 if b==1:
  r((21,12,42,19),1,K);d.polygon([(7,11),(32,4),(56,11),(32,18)],'#555555',K,2)
  line([(31,11),(52,13),(52,23)],A);d.ellipse((50,21,54,25),A,K)
 if b==2:
  d.pieslice((18,5,45,33),180,360,'#FFAA55',K,2);line([(20,14),(44,14)],'#AA5500',3);d.ellipse((7,15,56,21),'#FFAA55',K,2)
 if b==3:
  d.pieslice((15,6,48,34),180,360,'#00AAAA',K,2);r((13,15,50,21),3,W);r((28,1,35,8),4,W)
 if s==2:h=h.rotate([0,5,10,5][f],center=(32,19))
 im.alpha_composite(h)
 dx=2*f-1 if s==4 else 0
 dy=[[0,-1,-2,0],[0]*3,[0]*4,[0,-2,-4,-2,0],[0]*2][s][f]
 out=Image.new('RGBA',im.size);out.alpha_composite(im,(dx,dy));d=ImageDraw.Draw(out)
 if s==1:
  for i in range(f+1):
   for x,j in [(9-i*3,-1),(54+i*3,1)]:line([(x,27-i*2),(x+j*2,32),(x,37+i*2)],B)
 if s==2:
  for i in range(min(f+1,3)):d.ellipse((48+i*6,10-i*4,51+i*6,13-i*4),K)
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
