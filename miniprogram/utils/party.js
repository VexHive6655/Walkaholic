// 旅程页专用的视觉参数，不写入背包，也不参与加成计算。
const roster = require('../journey/roster')
const specs = {
  'c-fragile':[98,'快递匣','..wwww../.w....w./bbbbbbbb/bccccccb/bccyyccb/bbbbbbbb/bccccccb/bbbbbbbb'],
  'c-deadman':[105,'随行药箱','..aaaa../.a....a./wwwwwwww/wwwoowww/wwooooww/wwwoowww/wwwwwwww/aaaaaaaa'],
  'c-mama':[94,'缆线盘','..cccc../.caaaac./caawwaac/cawabawc/cawabawc/caawwaac/.caaaac./..cccccc'],
  'c-heartman':[101,'心率仪','bbbbbbbbb/bcccccccb/bcccwcccb/bccwcwccb/bwwccwwwb/bcccccccb/bbbbbbbbb/..orrro..'],
  'c-sam':[82,'野炊锅','...ww.../.aaaaaa./wwwwwwww/baaaaaab/.baaaab./.bbaaab./..bbbb..'],
  'c-gandalf':[111,'星图卷筒','...yy.../..wbbw../..yaay../..yaay../..yaay../..ywwy../..yaay../..yaay../..ywwy../..bbbb..'],
  'c-aragorn':[106,'皮革行囊','..aaaa../.aooooa./aooooooa/aaaaaaaa/aaayyaaa/aooyyooa/aooooooa/aaaaaaaa'],
  'c-legolas':[103,'叶纹水壶','...yy.../...ww.../..gggg../.gggwgg./.ggwggg./.gwgggg./..gggg../...aa...'],
  'c-gimli':[86,'矿石样本袋','..gbww../.ggwccb./ayyyyyya/aooyyooa/aooyyooa/aaaooaaa/.aaaaaa.'],
  'c-sun':[92,'桃枝布袋','.....gg./....gg../.rroorr./roooorry/roooorrr/.rrrorr./..yyyy../..aaaa..'],
  'c-bajie':[96,'干粮篓','..aaaa../.awwwwa./yyyyyyyy/aoaoaoao/oooooooo/oaoaoaoa/oooooooo/aaaaaaaa'],
  'c-shaseng':[109,'旅行葫芦','...aa.../...yy.../..oooo../..oyoo../...rr.../..oooo../.oyoooo./.oyoooo./..oooo../...aa...'],
  'c-bailongma':[100,'织锦鞍毯','ryyyyyyr/ryryyryr/ryyrryyr/ryryyryr/ryyyyyyr/.r.rr.r.']
}
const palette={a:'#734734',b:'#26334a',c:'#4ca2bb',w:'#fff5db',y:'#ffcf59',o:'#dc863a',r:'#c7433f',g:'#519854'}
const styles={}
for(const world of ['lotr','death_stranding','xiyouji']){
  for(const c of roster.build(world).companions){
    const [height,label,pattern]=specs[c.id]
    const dots=[]
    pattern.split('/').forEach((row,y)=>Array.from(row).forEach((key,x)=>{if(palette[key])dots.push([palette[key],x,y])}))
    styles[c.id]={height,label,dots,world,look:c.look,animal:!!c.look.beast}
  }
}
function styleOf(id,world){const p=styles[id];return p && p.world===world?p:null}
// 像素边界取整而非缩放 Canvas，脚底始终在同一条基线上。
function surface(ctx,x,y,percent,flip){
  if(percent===100&&!flip)return ctx
  return {fillRect(u,v,w,h){
    const top=Math.round((v-y)*percent/100),bottom=Math.round((v+h-y)*percent/100)
    ctx.fillStyle=this.fillStyle
    ctx.fillRect(flip?2*x-u-w:u,y+top,w,Math.max(1,bottom-top))
  }}
}
function stamp(r,style,x,y){
  r('#241c30',x-1,y-1,10,10)
  for(const [color,u,v] of style.dots)r(color,x+u,y+v,1,1)
}
function weather(scene,equipped){
  const particle=equipped && equipped.weather && equipped.weather.particle
  return ['rain','snow','petals','leaves'].includes(particle)?particle:scene && scene.weather
}
function environment(r,weather,ms,step,dy,animal){
  const f=Math.floor(ms/110)%6
  if(weather==='rain'||weather==='timefall'){
    if(step){
      const x=-6-f
      r('#a7dcf8',x,-1-Math.min(f,5-f),2,1);r('#d0f7ff',x-3,-2,1,1);r('#85bfdf',x-2,0,5,1)
    }
    if(!animal){r('#8cdcec',-7,-35+dy+f,1,2);r('#defbff',-8,-36+dy+f,1,1)}
  }else if(weather==='snow'){
    const u=animal?18:10,v=dy+(animal?-22:-26)
    if(f<5){r('rgba(235,251,255,0.8)',u+f,v-f,2+f,2);r('rgba(221,248,255,0.6)',u+f+2,v-f-2,2,1)}
    r('#e7faff',animal?-10:-6,dy+(animal?-23:-23),6,1)
  }else if(step&&(weather==='petals'||weather==='leaves')){
    r(weather==='petals'?'#ffafb6':'#ffca58',-8-f*2,-2-f,3,1);r('#ffebad',-8-f*2,-3-f,1,1)
  }
}
function horse(ctx,x,y,s,action,ms,style,wxType,responding,cloth){
  function r(c,u,v,w,h){ctx.fillStyle=c;ctx.fillRect(x+u*s,y+v*s,w*s,h*s)}
  const moving=action==='walk'||action==='run',t=ms/(action==='run'?85:150),phase=Math.floor(t)%8
  const nod=responding?Math.round(3-3*Math.cos(ms/180)):action==='idle'?Math.round(4-4*Math.cos(ms/450)):0
  const lift=action==='jump'?-Math.round(8*Math.sin(Math.PI*Math.min(1,ms/1150))):0
  const dy=lift+(moving?[0,1,0,-1][phase%4]:0),ink='#242039',white=style.look.body,shade='#a8bfd3'
  r('rgba(21,24,49,0.36)',-15,0,33,2)
  for(let i=0;i<4;i++){
    const p=(phase+[0,4,5,1][i])%8,base=(i<2?-10:7)+(i%2?3:0)
    const foot=base+(moving?[4,2,0,-2,-4,-2,0,3][p]:0),floor=lift-(moving?[0,0,0,0,1,3,4,2][p]:0)
    const knee=Math.round((foot+base)/2)+(floor<lift?2:0),color=i%2?white:shade
    r(ink,base-2,-15+dy,5,9);r(color,base-1,-14+dy,3,7)
    r(ink,Math.min(knee,base)-2,-9+dy,Math.abs(knee-base)+5,4);r(color,knee-1,-9+dy,3,3)
    r(ink,Math.min(knee,foot)-1,-7+dy,Math.abs(knee-foot)+4,Math.max(2,7+floor-dy));r(color,foot,-7+dy,2,Math.max(1,5+floor-dy));r(ink,foot-1,floor-2,5,2)
  }
  for(let i=0;i<6;i++)r(i%2?shade:'#dceaf7',-16-Math.round(Math.sin(t*.5+i*.4)*2)-Math.min(i,3),-21+i*2+dy,5,3)
  r(ink,-14,-23+dy,27,12);r(white,-13,-22+dy,25,9);r(shade,-11,-14+dy,19,2)
  r(cloth||'#46689b',-9,-23+dy,16,9);stamp(r,style,-6,-22+dy)
  const v=-33+dy+nod
  r(ink,6,v+3,9,14-nod);r(white,7,v+4,7,13-nod);r(shade,5,v+4,3,11-nod)
  r(ink,8,v-3,3,6);r(ink,13,v-3,3,5);r(white,9,v-2,1,3)
  r(ink,7,v,12,9);r(white,8,v+1,10,7);r(ink,15,v+5,8,6);r('#e2ccbf',16,v+6,6,4);r(ink,20,v+7,1,1)
  r(ink,14,v+3,2,ms%3100>2950?1:3);r('#c34a38',9,v+8,6,2);r('#ffd667',13,v+9,2,2)
  environment(r,wxType,ms,moving,dy,true)
}
function bubble(ctx,width,anchor,y,text){
  const size=width<275?10:12,limit=Math.min(16,Math.floor((width-38)/size))
  const lines=[];for(let i=0;i<text.length;i+=limit)lines.push(text.slice(i,i+limit))
  const w=Math.min(limit,text.length)*size+16,h=lines.length*(size+3)+8
  const left=Math.round(Math.max(4,Math.min(width-w-4,anchor-w/2))),top=Math.max(3,y-h-8)
  const tail=Math.min(left+w-12,Math.max(left+6,anchor))
  ctx.fillStyle='#281f32';ctx.fillRect(left-2,top-2,w+4,h+4);ctx.fillRect(tail-2,top+h,10,7)
  ctx.fillStyle='#fff3cb';ctx.fillRect(left,top,w,h);ctx.fillRect(tail,top+h,6,5)
  ctx.fillStyle='#291f32';ctx.font=size+'px sans-serif'
  lines.forEach((line,i)=>ctx.fillText(line,left+8,top+size+3+i*(size+3)))
}
module.exports={styles,styleOf,surface,stamp,weather,environment,horse,bubble}
