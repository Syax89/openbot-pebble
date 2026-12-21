from pathlib import Path
from PIL import Image
import os
def verify():
 os.chdir(Path(__file__).resolve().parent)
 rows=[];total=0
 for p in sorted(Path('sprites').glob('*.png')):
  im=Image.open(p)
  assert im.mode=='RGBA' and im.size==Image.open('..'/p).size
  assert all(a in (0,255) and all(c%85==0 for c in (r,g,b)) for n,(r,g,b,a) in im.getcolors(64))
  w=im.height;n=im.width//w
  counts=[0,0,0]
  bot=p.stem.rsplit('-',1)[0]
  for name in ['assistente','notturno','knowledge','ricerca-web']:
   if p.stem.startswith(name+'-'):bot=name;break
  ref=Image.open(p.parent/(bot+'-riposo.png')).crop((0,0,64,64)).getchannel('A')
  body={(x,y) for y in range(64) for x in range(64) if ref.getpixel((x,y))}
  for i in range(n):
   alpha=im.crop((i*w,0,(i+1)*w,w)).getchannel('A')
   pts={(x,y) for y in range(w) for x in range(w) if alpha.getpixel((x,y))}
   if w==64:
    assert body<=pts
    for x,y in body:
     assert not any((x+u,y+v) not in body and (x+u,y+v) in pts for u,v in [(1,0),(-1,0),(0,1),(0,-1)])
   for x,y in pts:
    k=sum((x+u,y+v) in pts for u in (-1,0,1) for v in (-1,0,1))-1
    if k<3:counts[k]+=1
  total+=n
  if sum(counts):print(p,counts)
  rows.append(f'| {p.name} | {n} | {counts[0]} | {sum(counts)} |')
 assert all(r.endswith('| 0 | 0 |') for r in rows) and len(rows)==32
 note=Path('NOTE.md')
 note.write_text(note.read_text().split('## Controllo sprite')[0].rstrip()+f"""

## Controllo sprite

Eseguire `../../.tools/venv/bin/python -B verifica.py`. Test su {total} immagini incluse le quattro miniature. Ogni fotogramma è isolato prima di contare gli otto vicini. I bordi esterni valgono trasparente. Gli isolati (zero vicini) sono compresi nella colonna con meno di tre. Il test controlla anche alfa binaria, palette, ingombro rispetto alla Slick e copertura del corpo di riferimento.

| PNG | Fotogrammi | Isolati | Meno di 3 vicini |
|---|---:|---:|---:|
"""+'\n'.join(rows)+'\n')
 print(total,'frames',len(rows),'files')
if __name__=='__main__':verify()
