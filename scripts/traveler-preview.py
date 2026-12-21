from PIL import Image,ImageDraw,ImageFont
from pathlib import Path
import json,sys
ops=json.loads(Path(sys.argv[1]).read_text())
out=Path(__file__).resolve().parents[1]
def font(n):return ImageFont.truetype('C:/Windows/Fonts/msyh.ttc',n)
def sprite(mode,i):
    tile=Image.new('RGBA',(48,64));d=ImageDraw.Draw(tile)
    for c,x,y,w,h in ops[mode]['frames'][i]:
        if c.startswith('rgba'):c=(26,21,42,85)
        d.rectangle((24+x,60+y,23+x+w,59+y+h),c)
    return tile
labels={'walk':'散步','idle':'呼吸','wave':'挥手','jump':'跳跃','run':'小跑'}
frames=[];timing=[]
for mode in ['idle','walk','wave','jump','run']:
    seq=ops[mode]['frames'];n=len(seq)
    for i in range(n*({'run':3,'walk':2}.get(mode,1))):
        im=Image.new('RGB',(148,94),'#87cfcb');d=ImageDraw.Draw(im)
        d.rectangle((0,42,148,80),'#bce2ca');d.rectangle((0,55,148,82),'#fce4ae')
        for x,y in [(16,28),(93,15),(126,36)]:
            d.rectangle((x,y,x+21,y+2),'#fff4d4');d.rectangle((x+5,y-3,x+13,y),'#fff4d4')
        for x in range(-15,180,37):d.polygon([(x-30,74),(x,40+x%15),(x+25,74)],'#71aea2')
        for x in range(-12,180,17):
            y=46+(x*3)%17;d.rectangle((x-1,y,x+1,78),'#456660')
            for k in range(3):d.polygon([(x-5-k,y+8+k*5),(x,y+k*4),(x+5+k,y+8+k*5)],'#336762')
        d.rectangle((0,73,148,93),'#659856');d.rectangle((0,78,148,86),'#ddb57a');d.line((0,77,148,77),'#efcf89')
        for x in range(0,148,9):
            u=(x+4-(i*(2 if mode=='walk' else 3 if mode=='run' else 0)))%148
            d.line((u,84-x%5,u+2,84-x%5),'#bd8557');d.point((u,89+x%4),'#ffeb90')
        tile=sprite(mode,i%n);im.paste(tile,(50,22),tile)
        im=im.resize((592,376),Image.Resampling.NEAREST);d=ImageDraw.Draw(im)
        d.rectangle((16,14,174,48),'#18383c');d.text((25,18),'旅人   /   '+labels[mode],font=font(18),fill='#ffedb3')
        frames.append(im);timing.append(ops[mode]['ms'])
frames[0].save(out/'旅人动作.gif',save_all=True,append_images=frames[1:],duration=timing,loop=0,disposal=2)
sheet=Image.new('RGB',(1120,890),'#152c33');d=ImageDraw.Draw(sheet);d.text((33,18),'WALKAHOLIC    /    旅人动作差分',font=font(28),fill='#ffe4ab')
for r,mode in enumerate(['walk','run','jump','wave','idle']):
    y=86+158*r;d.text((25,y+53),labels[mode],font=font(22),fill='#fbd398')
    for col in range(8):
        i=int(col*len(ops[mode]['frames'])/8);tile=sprite(mode,i).resize((96,128),Image.Resampling.NEAREST);x=113+124*col
        d.rectangle((x-8,y,x+103,y+137),'#b5d1b4');d.rectangle((x-8,y+119,x+103,y+137),'#d1a974');sheet.paste(tile,(x,y),tile)
sheet.save(out/'旅人分帧.png')
