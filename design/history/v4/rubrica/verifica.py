from pathlib import Path
from PIL import Image
import os
os.chdir(Path(__file__).resolve().parent)
names='01-home 02-invio 03-attesa 04-risposta 04b-risposta-pagina2 05-bot 06-errore 07-login'.split()
assert sorted(Path().glob('0*.png'))==[Path(n+'.png') for n in names]
W,K,B,G=(255,255,255),(0,0,0),(0,85,170),(170,170,170)
def solid(p,x,y,w,h,c):
 assert p.crop((x,y,x+w,y+h)).getcolors()==[(w*h,c)],(x,y,c)
def same(p,q):assert p.size==q.size and p.tobytes()==q.tobytes()
table=Image.open('tavola-2x.png')
assert table.size==(1720,984)
for i,n in enumerate(names):
 p=Image.open(n+'.png')
 assert p.size==(200,228) and p.mode=='RGB'
 assert set([c for _,c in p.getcolors()])<={W,K,B,G,(85,85,85),(170,170,255),(255,255,170),(170,255,170),(170,255,255)}
 x,y=24+i%4*424,24+i//4*480
 same(table.crop((x,y,x+400,y+456)),p.resize((400,456),0))
 if i in (0,3,4,6,7):
  solid(p,166,0,8,228,K)
  for y,key in [(38,'up'),(114,'retry' if i>5 else 'mic'),(190,'down')]:
   slot=p.crop((170,y-12,197,y+12))
   if (i==3 and y==38) or (i==4 and y==190) or (i>5 and y!=114):
    solid(slot,0,0,27,24,K);continue
   icon=Image.open('../../design-v3/sistema/icone/'+key+'.png').convert('RGBA')
   ref=Image.new('RGB',(27,24),K);ref.paste(icon,(13-icon.width//2,12-icon.height//2),icon);same(slot,ref)
 else:solid(p,199,0,1,228,W) if i!=5 else solid(p,199,106,1,61,K)
 if i in (1,2):
  for j in range(3):solid(p,84+12*j,158,8,3,B if i-1==j else K)
 if i in (3,4):
  solid(p,154,66,6,144,W)
  for j in range(2):solid(p,160,66+j*72,3,72,B if j==i-3 else G)
  for j in range(6):assert len(p.crop((8,66+j*24,154,90+j*24)).getcolors())==2
 if i==5:
  for j in range(3):
   bg=K if j==1 else W
   solid(p,34,45+j*61,11,61,bg)
   assert len(p.crop((45,45+j*61,46,106+j*61)).getcolors())==2
 if i in (6,7):assert p.crop((71,51,95,75)).point(lambda c:255-c).getbbox()==(0,0,24,24)
compare=Image.open('confronto-2x.png')
assert compare.size==(1720,2112)
same(compare.crop((0,72,1720,1056)),Image.open('../../design-v3/sistema/tavola-2x.png'))
same(compare.crop((0,1128,1720,2112)),table)
print('OK: 8 PNG, icone, palette, 12 righe, cursori, trattini, menu, simboli, tavola e confronto')
from PIL import ImageFilter
folder=Path('../pastello')
def asset(name,size):
 f=Image.open(folder/(name+'.png'))
 assert f.mode=='P' and f.size==(size,size)
 f=f.convert('RGBA')
 assert {a for _,(_,_,_,a) in f.getcolors()}=={0,255}
 return f
def overlay(i,name,x,y,size,black=False):
 f=asset(name,size);ref=Image.new('RGB',f.size,K if black else W)
 ref.paste(f,(0,0),f)
 same(Image.open(names[i]+'.png').crop((x,y,x+size,y+size)),ref)
for b,base in enumerate([(170,170,255),(255,255,170),(170,255,170),(170,255,255)]):
 sizes=[]
 for size,suffix in [(44,''),(32,''),(24,''),(24,'-sel')]:
  f=asset('bot%d-%d%s'%(b,size,suffix),size)
  assert {c[:3] for _,c in f.getcolors() if c[3]}=={K,(85,85,85),base}|({W} if suffix else set())
  x,y,r,t=f.getbbox();sizes.append((r-x,t-y))
  assert r-x==(22 if suffix else 20 if size==24 else size)
  if size==24:
   eyes={(x,y) for x in range(24) for y in range(24) if f.getpixel((x,y))==(0,0,0,255)}
   assert {x for x,y in eyes}=={7,8,9,14,15,16}
   assert all(len({y for x,y in eyes if k<=x<k+3})==4 for k in (7,14))
   if not suffix:normal=f
   else:
    same(f.getchannel('A'),normal.getchannel('A').filter(ImageFilter.MaxFilter(3)))
    same(Image.composite(f,normal,normal.getchannel('A')),normal)
 print(b,sizes)
for i,n,x,y,s in [(0,'bot0-44',61,76,44),(1,'bot0-32',84,67,32),(2,'bot0-32',84,67,32),(3,'bot0-24',8,31,24),(4,'bot0-24',8,31,24),(5,'bot2-24',10,63,24),(5,'bot0-24-sel',10,124,24),(5,'bot1-24',10,185,24),(6,'warn',71,51,24),(7,'lock',71,51,24)]:
 overlay(i,n,x,y,s,'sel' in n)
print('OK: 18 asset indicizzati, alfa binaria e corrispondenza con i mockup')
