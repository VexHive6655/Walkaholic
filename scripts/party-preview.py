from pathlib import Path
from PIL import Image,ImageDraw,ImageFont
import sys,json
seq=json.loads(Path(sys.argv[1]).read_text(encoding='utf-8'))
out=Path(__file__).resolve().parents[1]
def font(n):return ImageFont.truetype('C:/Windows/Fonts/msyh.ttc',n)
fonts={n:font(n) for n in [12,14,17,21]}
frames=[]
for i,cols in enumerate(seq):
    im=Image.new('RGB',(1016,334),'#172934');d=ImageDraw.Draw(im)
    d.text((17,10),'WALKAHOLIC    /    '+('同行' if i<18 or i>=88 else '停步 · 交流'),fill='#ffe6a7',font=fonts[21])
    for j,p in enumerate(cols):
        left=16+j*332
        tile=Image.new('RGB',(320,210),['#7293a4','#92adb3','#edb891'][j]);b=ImageDraw.Draw(tile,'RGBA')
        for x in range(-30,440,70):b.polygon([(x-72,150),(x,59+(x*3)%51),(x+85,150)],fill=['#486579','#638587','#ae7774'][j])
        b.rectangle((0,140,320,210),fill=['#425751','#ccd9de','#818454'][j]);b.rectangle((0,155,320,177),fill=['#8599a0','#a7bab8','#d0a978'][j])
        for k in range(34):
            u=(k*51-i*(0 if j==0 else 2))%320;v=(k*29+i*(9 if not j else 3))%151
            if j==0:b.line((u,v,u,v+8),fill='#c5eaff')
            else:b.rectangle((u,v,u+2+(j==2),v+2),fill=['','#ffffff','#ffcdca'][j])
        for c,x,y,w,h in p['ops']:
            if c.startswith('rgba'):
                a=c[5:-1].split(',');c=tuple(map(int,a[:3]))+(round(float(a[-1])*255),)
            b.rectangle((x,y,x+w-1,y+h-1),fill=c)
        for s,x,y,size in p['text']:b.text((x,y-size-1),s,font=fonts[size],fill='#211c2b')
        im.paste(tile,(left,53));d.text((left,275),['配送路 · 时间雨','林中小径 · 雪','山路 · 落花'][j],font=fonts[17],fill='#fae0ac');d.text((left,302),['缆线盘    /    护目与溅水','野炊锅    /    呼气与积雪','织锦鞍毯    /    四足与点头'][j],font=fonts[14],fill='#b9cfcc')
    frames.append(im)
frames[0].save(out/'同行互动.gif',save_all=True,append_images=frames[1:],loop=0,duration=100,disposal=1)
frames[52].save(out/'同行回应.png')
