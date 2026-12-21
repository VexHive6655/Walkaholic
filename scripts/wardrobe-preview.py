from pathlib import Path
import sys,json
from PIL import Image,ImageDraw,ImageFont
out=Path(__file__).resolve().parents[1]
seq=json.loads(Path(sys.argv[1]).read_text())
def font(size):return ImageFont.truetype('C:/Windows/Fonts/msyh.ttc',size)
small=font(17);large=font(25)
labels=['配送员','林间旅人','山路行者']
def sprite(ops,night=False,mask=False):
    im=Image.new('RGB',(80,66),'#17273f' if night else '#e0ebda');d=ImageDraw.Draw(im,'RGBA')
    if not mask:
        d.rectangle((0,56,80,66),fill='#354053' if night else '#c3c79b');d.line((0,56,79,56),fill='#556076' if night else '#879b70')
    for c,x,y,w,h in ops:
        if c.startswith('rgba'):
            if mask:continue
            a=c[5:-1].split(',');c=tuple(map(int,a[:3]))+(round(float(a[-1])*255),)
        elif mask:
            if c in ['#f3cc89','#bc8155']:continue
            c='#151723'
        d.rectangle((39+x,56+y,38+x+w,55+y+h),c)
    return im.resize((320,264),Image.Resampling.NEAREST)
def title(im,txt):
    d=ImageDraw.Draw(im);d.text((24,15),'WALKAHOLIC    /    '+txt,font=large,fill='#f6dda1')
    for n,name in enumerate(labels):d.text((184+n*332,76),name,font=small,anchor='mm',fill='#e2e8d7')
frames=[]
for f in seq:
    mode='夜行 · 照明' if f['night'] else ('停步 · 休整' if f['action']=='idle' else '白昼 · 步态')
    im=Image.new('RGB',(1032,410),'#142c32');title(im,mode);d=ImageDraw.Draw(im)
    subtitles=['冷光肩灯','铜框风灯','竹骨纸灯'] if f['night'] else (['收紧背带','展开地图','扶正斗笠'] if f['action']=='idle' else ['负重短步','轻快碎步','长步前行'])
    for i,ops in enumerate(f['figures']):
        im.paste(sprite(ops,f['night']),(24+i*332,98));d.text((184+i*332,385),subtitles[i],font=small,anchor='mm',fill='#f2d5a5')
    frames.append(im)
frames[0].save(out/'三途同行.gif',save_all=True,append_images=frames[1:],loop=0,duration=80,disposal=1,optimize=True)
sheet=Image.new('RGB',(1032,1210),'#142c32');title(sheet,'剪影  /  行装  /  休整  /  夜行')
for row,n in enumerate([0,0,59,88]):
    f=seq[n]; tiles=[sprite(ops,f['night'],row==0) for ops in f['figures']]
    assert len(set(im.tobytes() for im in tiles))==3
    for col,im in enumerate(tiles):sheet.paste(im,(24+332*col,98+276*row))
sheet.save(out/'三途剪影.png')
