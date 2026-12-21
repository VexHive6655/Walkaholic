"""Build original 16x16 inventory stamps. Run with Pillow from any directory."""
from pathlib import Path
from PIL import Image, ImageDraw
out = Path(__file__).resolve().parents[1]/'miniprogram/images/stamps'
out.mkdir(exist_ok=True)
# Two-tone inventory glyphs. One character = one pixel.
patterns = {
'odradek':'..aa...aa/..abb.bba/...ab.ba./aa..aaa.. /abbaawaab/..aabaa.a/...ab.ba./..ab...ba/..a.....a',
'exo':'.aa...aa./abb...bba/aba...aba/.abbbba../.awaaaaw./.abb.bba./.ab...ba./.ab...ba./aab...baa',
'ladder':'..a....a/..abbbba/..a....a/..abbbba/..a....a/..abbbba/..a....a/..abbbba/..a....a',
'carrier':'..aaaaa../..abbbw../..abbbb../aaaaaaaaa/abbbbbbaa/.aaaaaaa./........./..wwwww../...bbb...',
'cloak':'...aaa.../..abbba../..ababa../...awa.../..ababa../..ababa../.abbabba./.abaabba./aaaabaaab',
'elvenring':'...bwb.../..bwwwb../...bbb.../.aaa.aaa./aa.....aa/aw.....ba/aa.....aa/.aa...aa./..aaaaa..',
'phial':'...aaa.../....w..../...bwb.../...bwb.../..bwwwb../.bwwwwab./.bwawabb./.bbbwabb./..bbbbb..',
'lembas':'....b..../..bbabb../.bwaaabb./bwaaaaaab/bbaaaaabb/.bbaabbb./..bbabb../...bbb.../....b....',
'staff':'.......aa/......awa/.....bba./....bb.../...bb..../..bb...../.abb...../awa....../aa.......',
'rake':'a.a.a.a.a/aaaaaaaaa/...aba.../....b..../....b..../....b..../....b..../....b..../....a....',
'spade':'..bbbbb../...awa.../....a..../....a..../....a..../....a..../...bbb.../..bbwbb../...bbb...',
'fan':'...aaaa../..abbbaa./.abbwbba./.abwabba./.bwaabba./.baabba../.aa....../.a......./a........'}
colors=['#46cbd1','#a8b6db','#f1a451','#79cabb','#6aba75','#f7c559','#81daea','#edbf64','#f16b49','#b9c3d1','#7abcd5','#68c676']
ink='#242737';gold='#ffbf50';white='#fff5ca'
def save(k,im):
    mask=im.getchannel('A'); edge=Image.new('RGBA',im.size)
    for x,y in [(1,0),(-1,0),(0,1),(0,-1)]:edge.paste(ink,(x,y,x+16,y+16),mask)
    lock=edge.copy();lock.paste(ink,(0,0,16,16),mask);edge.alpha_composite(im)
    for suffix,img in [('',edge),('-lock',lock)]:img.resize((128,128),Image.Resampling.NEAREST).save(out/(k+suffix+'.png'),optimize=True)
for (key,shape),color in zip(patterns.items(),colors):
    im=Image.new('RGBA',(16,16)); d=ImageDraw.Draw(im)
    for y,line in enumerate(shape.split('/')):
        for x,c in enumerate(line):
            if c in 'abw':d.point((3+x,3+y),{'a':color,'b':gold if key not in ['lembas','elvenring','ladder','rake','carrier'] else '#42786b','w':white}[c])
    save('i-'+key,im)
# Neutral traveler tokens, distinguished by hood shape, pin and scarf.
for i,key in enumerate('fragile deadman mama heartman sam gandalf aragorn legolas gimli sun bajie shaseng bailongma'.split()):
    im=Image.new('RGBA',(16,16)); d=ImageDraw.Draw(im);color=colors[i%12];pin=[gold,'#ff8a72',white][i%3]
    d.rectangle((4,5,11,11),color); d.rectangle((5,4,10,5),color);d.rectangle((5,7,10,9),ink)
    d.point([(6,8),(9,8)],white);d.rectangle((4,11,11,13),color);d.rectangle((5,10,10,11),pin);d.line((9,11,10,13),pin)
    if i%4==0:d.polygon([(4,5),(5,2),(7,4),(10,4),(11,2),(11,6)],color)
    if i%4==1:d.rectangle((3,5,12,5),pin);d.rectangle((6,2,9,4),color)
    if i%4==2:d.rectangle((3,7,4,10),pin);d.rectangle((11,7,12,10),pin)
    if i%4==3:d.line((7,4,10,2),pin);d.point((11,2),pin)
    d.point((6,5),white);save('c-'+key,im)
im=Image.new('RGBA',(16,16));d=ImageDraw.Draw(im);d.rectangle((2,4,13,11),white);d.line([(2,5),(7,9),(13,5)],'#b67249');d.rectangle((7,8,9,10),'#dc593a');save('letter',im)
