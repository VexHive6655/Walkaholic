// 纯场景层：时钟、灯具和旅途对白。独立于物品、存档和任务进度。
const worlds = {
  death_stranding: {
    lamp:'配送肩灯', shade:'rgba(5,18,39,0.64)', glow:'120,228,255',
    prompt:['要在下次时间雨前赶到吗？','肩灯开了。前面的路看得清吗？'],
    replies:{
      'c-fragile':['先去雨棚。收件人说不急，别把包裹淋湿了。','看得清。把光压低一点，免得雨幕反光。'],
      'c-deadman':['不急，先把背带调松一格。你的肩膀都勒红了。','看得清。回来记得把灯接上充电座。'],
      'c-mama':['跟着桥桩走。过了最后一根，左边就是屋檐。','桥索在反光。沿着那一排亮点走就好。'],
      'c-heartman':['等我记下湖岸的水位。两分钟就好。','灯下那一圈白色，是旧湖岸留下的盐。']
    }
  },
  lotr: {
    lamp:'铜框风灯',shade:'rgba(13,14,47,0.62)',glow:'255,185,84',
    prompt:['下一程往林子里走吗？','风灯里的油还够吗？'],
    replies:{
      'c-sam':['先在树荫下吃点东西吧。我给你留了块面包。','够到下个路口。到了那儿，咱们就生火煮汤。'],
      'c-gandalf':['先听听水声。林子里的小路也有自己的主意。','够了。等月亮越过树梢，便让它替我们领路。'],
      'c-aragorn':['沿溪往上游去。那里的石头上有旧路标。','够用。把灯罩拢些，我看看泥地上的足迹。'],
      'c-legolas':['林间有风。你听，白桦叶已经在打招呼了。','手边的路交给风灯，远处的星光交给我。'],
      'c-gimli':['走石坡吧。光看这块花岗岩，我就想知道山后有什么。','省着点儿用。洞口往里，可没有月亮。']
    }
  },
  xiyouji: {
    lamp:'竹骨纸灯',shade:'rgba(25,13,53,0.60)',glow:'255,128,58',
    prompt:['翻过这道岭，何处能歇脚？','掌上灯了，前头可有借宿处？'],
    replies:{
      'c-sun':['俺瞧见山腰有炊烟。莫急，待俺先去问问。','那边檐下也亮着灯，待俺去叩门。'],
      'c-bajie':['山脚下有个茶棚！隔着半里地，老猪都闻见饼香了。','灯笼往这边照照，瞧这招牌，写的可是个「店」字？'],
      'c-shaseng':['溪边有块平石。师父且坐，我去打水。','前头有钟声。师父慢行，我护着灯火。'],
      'c-bailongma':['白马轻轻打了个响鼻，朝溪边的柳荫走去。','白马收住蹄子，抬头望向远处的一点檐灯。']
    }
  }
}
function at(id,ms){
  const hour=Math.floor((ms+28800000)/3600000)%24
  const night=hour<6||hour>=19
  const twilight=hour===6||hour===18
  return {world:worlds[id]||worlds.lotr,id,night,twilight,title:night?'夜行':hour===6?'清晨':hour===18?'黄昏':'白昼'}
}
function exchange(state,comp){
  const pair=comp && state.world.replies[comp.id]
  if(!Array.isArray(pair))return null
  const i=Number(state.night)
  return {question:state.world.prompt[i],speaker:comp.id==='c-bailongma'?'':comp.name,reply:pair[i]}
}
function tint(ctx,state,w,h){
  if(!state.night&&!state.twilight)return
  ctx.fillStyle=state.night?state.world.shade:'rgba(254,136,68,0.18)'
  ctx.fillRect(0,0,w,h)
  if(!state.night)return
  for(let i=0;i<17;i++){
    ctx.fillStyle=i%3?'#9eb9d0':'#e8f4fc'
    ctx.fillRect((i*53+19)%w,4+((i*17)%Math.max(1,Math.floor(h*.22))),1,1)
  }
  const x=Math.round(w*.82),y=Math.round(h*.15)
  ctx.fillStyle='#e8f1eb'
  for(let k=-6;k<=6;k++){
    const radius=Math.round(Math.sqrt(42-k*k))
    ctx.fillRect(x-radius,y+k,Math.abs(k)>4?radius*2:4,1)
  }
}
// 角色右侧灯源与投在路面的光分层绘制，地面光不随起跳离地。
function draw(ctx,state,x,floor,s,dy,ms,under){
  if(!state.night)return
  const tech=state.id==='death_stranding',paper=state.id==='xiyouji'
  const swing=Math.round(Math.sin(ms/180)),u=tech?8:14+swing,v=(tech?-21:-11)+dy
  function r(color,a,b,w,h){ctx.fillStyle=color;ctx.fillRect(x+a*s,floor+b*s,w*s,h*s)}
  const glow=a=>'rgba('+state.world.glow+','+a+')'
  if(under){
    for(let i=0;i<3;i++){
      r(glow(.11),u-14+i*4,-2+i,32-i*8,5-i)
      r(glow(.08),u-11+3*i,v-9+2*i,22-6*i,18-4*i)
    }
    if(tech)for(let i=0;i<10;i++)r(glow(.12),u+3+i*2,v+i*2,5+i,2)
    return
  }
  const outline='#271d30'
  if(tech){
    r(outline,5,v-2,7,5);r('#42637a',6,v-1,4,3);r('#47cfee',9,v-1,3,3);r('#e7ffff',10,v-1,2,2)
  }else{
    r('#73442d',5,v-7,u-4,1);r(outline,u,v-7,1,4)
    r(outline,u-3,v-3,7,8);r(paper?'#dc4832':'#b87f39',u-4,v-2,9,6)
    r(paper?'#ff8b38':'#ffd267',u-3,v-2,7,6);r('#fff4aa',u-1,v-1,3,4)
    if(paper){r('#b93e29',u-4,v+1,9,1);r('#d84f29',u,v+5,1,3);r('#ffc351',u,v+7,2,1)}
    else{r(outline,u-3,v-2,1,6);r(outline,u+3,v-2,1,6);r('#c38138',u-2,v-4,5,1)}
  }
}
// 原创十字灯组：机械臂固定于背架，四支灯管的亮纹同时由内向外扫过。
function scanner(ctx,state,x,floor,s,dy,ms,under){
  const night=state.night
  const u=23+Math.round(Math.sin(ms/440)),v=-34+dy+Math.round(Math.sin(ms/315))
  const ink='#101c2d',metal='#557289',edge='#a9c6d4',orange='#ffab39'
  function r(c,a,b,w=1,h=1){ctx.fillStyle=c;ctx.fillRect(x+a*s,floor+b*s,w*s,h*s)}
  const pulse=Math.floor(ms/105)%12
  if(under){
    if(!night)return
    // 灯头与光斑分开锚定，跳起时光斑仍在路面。
    for(let i=0;i<3;i++){
      r('rgba(87,224,255,0.085)',u-14+i*3,v-8+i,29-6*i,17-2*i)
      r('rgba(92,203,255,0.075)',u-8+i,v-14+i*3,17-i*2,29-6*i)
      r('rgba(133,232,255,0.12)',u-10+i*3,-2+i,29-6*i,5-i)
    }
    for(let i=0;i<12;i++){
      const top=Math.round(v*(12-i)/12),bottom=Math.round(v*(11-i)/12)
      r('rgba(85,208,255,0.14)',u-Math.floor(i/2),top,3+i,bottom-top)
    }
    return
  }
  const base=-20+dy
  r(ink,5,base-3,8,6);r(metal,6,base-2,6,4);r(orange,7,base-1,3,2)
  r(ink,11,base-2,9,4);r(edge,11,base-1,8);r(metal,11,base,8)
  for(let i=0;i<6;i++){
    const a=17+i,b=base-i-2
    r(ink,a,b,4,4);r(i%2?edge:metal,a+1,b+1,2,2)
  }
  r(ink,15,base-3,5,5);r(orange,16,base-2,3,3);r(ink,17,base-1)
  r(ink,u-2,v+2,5,base-v-6);r(metal,u-1,v+2,3,base-v-6)
  for(const [dx,dyArm] of [[1,0],[0,1],[-1,0],[0,-1]]){
    function strip(d,half,c){r(c,u+dx*d-Math.abs(dyArm)*half,v+dyArm*d-Math.abs(dx)*half,1+2*Math.abs(dyArm)*half,1+2*Math.abs(dx)*half)}
    for(let i=3;i<=11;i++){
      strip(i,2,ink)
      if(i===11)continue
      if(i===3||i===10){strip(i,1,i===3?metal:edge);strip(i,0,i===3?orange:ink);continue}
      const flash=Math.abs(pulse-(i-4))<=1
      strip(i,1,flash?'#a6ffff':night?'#36cdef':'#358ca9')
      strip(i,0,flash?'#ffffff':night?'#d9ffff':'#95e6ec')
    }
  }
  r(ink,u-3,v-3,7,7);r(metal,u-2,v-2,5,5);r(edge,u-2,v-2,4)
  r(ink,u-1,v-1,3,3);r(pulse<3?'#fff8b4':orange,u,v);r(orange,u+2,v+2)
}
module.exports={at,exchange,tint,draw,scanner}
