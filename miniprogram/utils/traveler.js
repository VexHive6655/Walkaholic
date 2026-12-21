// 原创邮路旅人。锚点为两脚之间的地面；所有位移都是整数美术像素。
const ink='#231f34', boot='#633938', leather='#ab5940', brass='#ffc458', glint='#fff5c5'
const skin='#ffcd93', cheek='#ee8764', scarf='#ed5639', dark='#9d3440'
const face=[
'      #######       ',
'    ##hhhhhhh##     ',
'   #hhhhhllllhh#    ',
'  #hhllhhhlhhhah#   ',
'  #hhhhhhaaahaaa#   ',
' #hhahhaasssaasss#  ',
' #haaasssffffssfs#  ',
' #aasssffffffffff#  ',
' #asssfffeeefeeef#  ',
' #assffffffffffff#  ',
' #asffpffffffffff#  ',
' #asfppfffffffffff# ',
'  #ssfffpffpffffp#  ',
'   #ssffppfffffff#  ',
'    ##ssffffffff#   ',
'      ##pppppp##    ',
'        ######      ']
const cap=[
'       ########     ',
'     ##bbbbbbbb##   ',
'    #bwwwwbbbbbbc#  ',
'   #bwbbbbbbbbbbcc# ',
'   #bbbbbbbbbbbccc# ',
'  #cbbbbbbbbbbcccc# ',
'  #ccccccccccccccc# ',
'  #yyyyyyyyyyyyyyy# ',
'  #doooooooooooooo##',
'   ######bbbbbbbbbbb##',
'         ############ ']
const coat=[
'    #########   ',
'  ##bbbbbbwbb#  ',
' #ccbbbbbwwbbb# ',
' #ccbbbbbybbbb# ',
' #ccbbbbbybbbb# ',
' #ccbbbbbybbbc# ',
' #cccbbbbybbbc# ',
' #aaaooooyooaa# ',
' #aaaaoooyyoaa# ',
' #cbbbbbbbbbcc# ',
'#cccbbbbbbbbccc#',
'#cccccccccccccc#',
' ############## ']
function compile(lines){
  const runs=[]
  lines.forEach((line,y)=>{for(let i=0,j;i<line.length;i=j){
    for(j=i+1;j<line.length && line[j]===line[i];j++); if(line[i]!==' ')runs.push([line[i],i,y,j-i])
  }})
  return runs
}
const party=require('./party')
const HEAD=compile(face), CAP=compile(cap), COAT=compile(coat)
// 触地、压低、收脚、前摆；另一侧相差半个周期。
const feet=[ [6,0],[4,0],[2,0],[0,0],[-2,0],[-4,0],[-6,1],[-6,3],[-3,5],[0,5],[4,4],[6,2] ]
const bob=[0,1,1,0,-1,-1,0,1,1,0,-1,-1]
const wave=[0,3,7,12,16,17,15,17,16,14,17,15,17,13,7,3,0,0]
const jump=[0,1,3,2,-3,-7,-10,-12,-13,-13,-12,-10,-7,-3,0,3,2,1,0,0]
const actions=['walk','idle','wave','jump','run']
const durations={idle:3000,wave:1440,jump:1200,run:3200}
// 每套行装共享同一地面锚点。时间单位是毫秒，stride 是着地时的半步幅。
const profiles={
  death_stranding:{body:'#416889',trim:'#95e2ea',walk:100,run:65,stride:5,lift:0.7,height:-1,lean:3,swing:2},
  lotr:{body:'#41865a',trim:'#b9d578',walk:76,run:48,stride:6,lift:1.15,height:2,lean:0,swing:5},
  xiyouji:{body:'#c05739',trim:'#ffbc52',walk:90,run:55,stride:7,lift:1,height:-2,lean:0,swing:4}
}
const base={body:'#268d83',trim:'#78d9b4',walk:84,run:50,stride:6,lift:1,height:0,lean:0,swing:5}
function pace(world,action){
  const p=profiles[world]||base
  if(action!=='walk' && action!=='run')return 0
  return 4*p.stride*(action==='run'?1.5:1)*1000/(12*p[action])
}
function pose(action,ms,world){
  const p=profiles[world]||base
  const run=action==='run', moving=run||action==='walk'
  const f=Math.floor(ms/(run?p.run:p.walk))%12
  const j=action==='jump'?jump[Math.floor(ms/60)%20]:0
  const w=action==='wave'?wave[Math.floor(ms/80)%18]:0
  const idle=action==='idle' ? Math.max(0,Math.min(1,(ms-300)/500,(2650-ms)/450)) : 0
  const bounce=world==='death_stranding'?Math.max(0,bob[f]):bob[f]
  const dy=p.height+(moving?bounce+(run?-1:0):j+(action==='idle'?Math.round(Math.sin(ms/410)):0))
  return {f,j,w,run,moving,dy,idle,p}
}
function draw(ctx,x,y,s,action,ms,opt){
  opt=opt||{};ms=Math.max(0,ms||0)
  const {world}=opt
  const cargo=world==='death_stranding',forest=world==='lotr',hill=world==='xiyouji'
  const {f,j,w,run,moving,dy,idle,p}=pose(action,ms,world)
  const body=opt.body||p.body,trim=opt.trim||p.trim,hair=opt.hair||'#513039'
  const palette={'#':ink,h:hair,l:'#9b5340',a:boot,s:'#39283b',f:skin,p:cheek,e:'#ae6049',b:body,w:trim,c:'#285066',y:brass,o:leather,d:dark}
  x=Math.round(x);y=Math.round(y)
  function rect(c,u,v,a=1,b=1){ctx.fillStyle=c;ctx.fillRect(x+u*s,y+v*s,a*s,b*s)}
  function stamp(rows,u,v){for(let i=0;i<rows.length;i++){const r=rows[i];rect(palette[r[0]],u+r[1],v+r[2],r[3])}}
  function limb(u,v,U,V,c,r){
    const n=Math.max(1,Math.ceil(Math.max(Math.abs(U-u),Math.abs(V-v))/2))
    for(let b=r;b>=r-1;b--)for(let i=0;i<=n;i++)rect(b===r?ink:c,Math.round(u+(U-u)*i/n)-b,Math.round(v+(V-v)*i/n)-b,b*2+1,b*2+1)
  }
  const wet=opt.weather==='timefall'||opt.weather==='rain'
  const shift=p.lean+(run?2:0)+(wet&&moving?1:0), wind=Math.floor(ms/120)%8
  const pause=Math.round(idle*3)
  const flutter=Math.round(2*Math.sin(ms/180))
  const shadow=10+Math.floor(Math.min(j,0)/3)
  rect('rgba(26,21,42,0.32)',-shadow,0,shadow*2,2);rect('rgba(26,21,42,0.22)',-shadow+3,-1,shadow*2-6,1)
  if(!wet && opt.weather!=='snow' && moving && (f%6)<4){const k=f%6;rect('#f3cc89',-9-k*2,-2-k,2,1);rect('#bc8155',-12-k,-1,2,1)}
  function leg(near){
    const sign=near?-1:1, p=feet[(f+(near?0:6))%12]
    const gait=profiles[world]||base
    const dx=moving?p[0]*(run?1.5:1)*gait.stride/6:sign*(j<0?5:cargo?4:3)
    const foot=Math.round(dx),floor=(moving?-Math.round(p[1]*gait.lift)-(run?Math.max(0,p[1]-1):0):Math.min(0,j)+(j<0&&near?-3:0))
    const knee=Math.round((foot+sign*2)/2)+(floor<0?3:1),ky=-6+dy+(floor< -2?-1:0)
    const pants=near?'#48516a':'#30324c'
    limb(sign*2,-11+dy,knee,ky,pants,2);limb(knee,ky,foot,floor-3,pants,2)
    rect(ink,foot-3,floor-4,6,4);rect(ink,foot-2,floor-3,8,3);rect(near?leather:boot,foot-2,floor-4,4,3);rect(near?'#dd844a':leather,foot-2,floor-4,4);rect(boot,foot+1,floor-2,4);rect(brass,foot+3,floor-2,1)
  }
  leg(false);leg(true)
  const swing=moving?Math.round(p.swing*Math.cos(f*Math.PI/6)):0
  if(forest){
    // 风从身后掀起斗篷，末端比脚步迟两帧。
    const tail=flutter+(run?3:0)
    for(let i=0;i<7;i++){
      const u=-7-i-Math.round(i*tail/6),v=-23+dy+2*i
      rect(ink,u-1,v,10+i,4);rect('#234742',u,v+1,9+i,3)
      rect(body,u+1,v,4,2);rect(trim,u,v+1,1,1)
    }
    rect(ink,-15-tail,-8+dy,9,2);rect(trim,-14-tail,-9+dy,7,2)
  }
  // 远侧手先画，近侧手最后画。挥手时手腕绕肘转动。
  function arm(near){
    const a=near?-1:1, sx=a*5+shift, sy=-20+dy
    const raised=near?w:0, spread=j<0?5:0
    const ex=a*(7+spread+Math.round(raised/3))+shift+a*swing, ey=sy+4-Math.floor(raised/2)-spread
    let hx=ex+(raised?[-3,-1,1,0][Math.floor(ms/120)%4]:run?4:1),hy=sy+8-raised-spread*2-(run?4:0)
    if(near && idle){
      // 负重时收紧肩带、林中展开地图、山路上抬手扶檐。
      hx+=Math.round(idle*((cargo?1:hill?-6:9)-hx))
      hy-=Math.round(idle*(cargo?8+flutter:hill?20:5))
    }
    limb(sx,sy,ex,ey,near?body:'#335068',3);limb(ex,ey,hx,hy,body,2)
    rect(ink,hx-2,hy-2,5,5);rect(skin,hx-1,hy-1,3,3);rect(cheek,hx-1,hy+1,3);if(raised>11)rect(skin,hx-1,hy-2,1)
  }
  arm(false)
  const packY=-23+dy+(moving?bob[(f+11)%12]:0)
  if(cargo){
    const top=packY-15-Math.round(idle*2)
    rect(ink,-14,top-2,12,29);rect('#68889c',-12,top-1,8,27)
    for(let n=0;n<3;n++){
      const u=-16+n%2,v=top+9*n
      rect(ink,u,v,14,9);rect(n===1?'#ae6231':'#365066',u+1,v+1,12,7)
      rect(n===1?'#ffc055':'#89b5c9',u+1,v+1,12,2);rect('#253043',u+3,v+1,2,7)
      rect('#fff1bb',u+7,v+4,4,2);rect('#1e3140',u+8,v+4,1,2)
    }
    rect(ink,-14,top-6,1,7);rect('#7aeeff',-15,top-6,3,2)
  }else if(hill){
    // 靛蓝布包和两个打结布角。
    rect(ink,-15,packY,11,11);rect('#375685',-14,packY+1,9,9)
    rect('#83a5bc',-13,packY+1,6,2);rect('#162944',-11,packY,2,10)
    rect(ink,-14,packY-3,4,3);rect('#83a5bc',-13,packY-2,2,2)
  }else if(!forest){
    rect(ink,-12,packY,9,13);rect(leather,-11,packY+1,7,11);rect(boot,-11,packY+6,7,1);rect(brass,-11,packY+2,7,1);rect('#fce7ad',-10,packY+5,2,2)
  }
  stamp(COAT,-8+shift,-22+dy)
  // 围巾逐段延迟，避免跟躯干一起平移。
  if(cargo){
    rect('#182e42',shift-5,dy-22,3,12);rect('#fabc4c',shift-5,dy-18,3,2)
    rect('#24364c',shift-7,dy-12,15,3);rect('#aee8f0',shift+2,dy-12,3,2)
  }else if(hill){
    for(let i=0;i<4;i++){
      const u=-7-i+Math.round(flutter*i/3), v=-14+dy+i*2
      rect(ink,u,v,15+i,3);rect(body,u+1,v,13+i,2);rect(trim,u+2,v,2,2)
    }
    rect('#783837',-7,dy-15,15,2);rect(brass,3,dy-15,2,2)
  }
  if(!cargo && !forest)for(let i=4;i>=0;i--){const v=-23+dy+Math.round(Math.sin((wind-i)*Math.PI/4)*1.6)+(moving?0:i)-(run?i:0);const u=-6-i*3;rect(ink,u,v,5,5);rect(i%2?scarf:dark,u,v+1,4,3);rect('#ff9553',u,v+1,4)}
  const hy=-38+dy+(forest?Math.round(pause/2):cargo?1:0), hx=-10+shift+(run?1:0)
  stamp(HEAD,hx,hy)
  if(hill){
    const top=hy-5-Math.round(idle*2)
    for(let i=0;i<6;i++){
      const radius=2+3*i
      rect(ink,hx+10-radius,top+i*2,radius*2+1,3)
      rect(i%2?'#ce7836':'#ebb153',hx+11-radius,top+i*2+1,radius*2-1,2)
      rect('#fff0a3',hx+9-i*2,top+i*2+1,2,1)
    }
    rect(ink,hx-7,top+12,35,1);rect('#713b2c',hx-6,top+11,33,1)
    rect('#a03d31',hx+7,top,7,2)
  }else if(forest){
    // 带叶扣的软兜帽。
    for(let i=0;i<5;i++){
      const u=hx-5+Math.floor(i/2),v=hy-4+i*2
      rect(ink,u,v,13+i*3,4);rect(body,u+1,v+1,11+i*3,3);rect(trim,u+2,v+1,5,1)
    }
    rect(ink,hx-3,hy+5,6,11);rect(body,hx-2,hy+5,5,10);rect('#245746',hx,hy+6,3,8)
    rect(ink,hx+1,hy+2,7,4);rect('#f7c967',hx+2,hy+3,5,2);rect(glint,hx+5,hy+2,2,1)
  }else{
    stamp(CAP,hx-2,hy-5)
    rect(ink,hx+2,hy-1,5,5);rect(brass,hx+3,hy,3,3);rect(glint,hx+4,hy,1,2)
    if(cargo){
      rect(ink,hx-1,hy+4,7,9);rect('#39546e',hx,hy+5,5,7)
      rect('#89eaff',hx+1,hy+7,3,2);rect('#25374a',hx+2,hy+11,1,3)
    }
  }
  if(wet){
    if(cargo){rect('#17344a',hx+3,hy+5,17,3);rect('#91ddec',hx+5,hy+6,14,1)}
    if(forest){rect('#173e36',hx-3,hy+5,23,2);rect(trim,hx-2,hy+5,20,1)}
    if(hill){rect('#ffd074',hx-5,hy+6,31,1);rect('#afedff',hx+25,hy+7+wind,1,2)}
  }
  if(opt.weather==='snow')rect('#effaff',hx+6,hy-4,9,2)
  const blink=ms%3200>3020 || j>1 || (idle && ms>=1460 && ms<1580)
  for(const u of [9,15]){
    if(blink)rect(ink,hx+u,hy+10,3)
    else if(w>11 || j< -5){rect(ink,hx+u,hy+9,2);rect(ink,hx+u-1,hy+10);rect(ink,hx+u+2,hy+10)}
    else{rect(ink,hx+u,hy+8,2,4);rect('#ffffff',hx+u+1,hy+8);rect('#62443e',hx+u,hy+11)}
  }
  rect('#f07b6a',hx+6,hy+12,3);rect('#f07b6a',hx+16,hy+12,2)
  rect(boot,hx+12,hy+13,2,(w>9||j<0)?2:1)
  rect(ink,-7+shift,-23+dy,15,4);rect(scarf,-6+shift,-23+dy,13,3);rect('#ff975e',-5+shift,-23+dy,10);rect(dark,-5+shift,-20+dy,8)
  if(cargo||forest){
    rect(cargo?'#23384e':'#1e4d3c',-6+shift,-23+dy,13,4);rect(trim,-6+shift,-23+dy,12)
    rect(cargo?'#ffae50':brass,2+shift,-22+dy,3,2)
  }
  if(forest && idle>0.15){
    const u=1,v=-17+dy-pause, width=3+pause*3
    rect(ink,u,v,width+2,9);rect('#ffde99',u+1,v+1,width,7)
    rect('#c09255',u+3,v+1,1,7);rect('#9d6143',u+2,v+5,2,1)
    if(width>=9){rect('#b95740',u+6,v+3,3,1);rect('#b95740',u+7,v+2,1,3)}
  }
  if(opt.style)party.stamp(rect,opt.style,-16,-18+dy+(moving?bob[(f+11)%12]:0))
  arm(true)
  party.environment(rect,opt.weather,ms,moving,dy,false)
  if(opt.badge){rect(brass,3+shift,-19+dy,3,3);rect(glint,4+shift,-19+dy)}
  if(w>9||j< -5){const u=14+shift,v=-36+dy-wind%3;rect(glint,u-2,v,5);rect(glint,u,v-2,1,5);rect(brass,u+4,v-4,2,2)}
}
module.exports={draw,pose,actions,durations,pace,profiles}
