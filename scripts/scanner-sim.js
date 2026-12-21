const assert=require('node:assert/strict'),road=require('../miniprogram/utils/roadlight')
let g;global.Page=p=>g=p;require('../miniprogram/pages/game/game')
const frames=[]
for(let i=0;i<24;i++){
 const ms=i*105
 const pair=[]
 for(const hour of [12,22]){
  const ops=[];g.ctx={fillRect(x,y,w,h){assert.ok(w>0&&h>0);ops.push([this.fillStyle,x,y,w,h])}}
  g.light=road.at('death_stranding',Date.UTC(2026,0,1,hour-8));g.motionTime=ms;g.snap={themeId:'death_stranding',items:{'i-odradek':1}}
  g.drawTraveler(0,0,1,false)
  const square=ops.find(([c,x,y,w,h])=>c==='#101c2d'&&w===7&&h===7);assert.ok(square)
  const [,x,y]=square
  for(const [a,b] of [[1,0],[-1,0],[0,1],[0,-1]])for(let d=4;d<=9;d++)assert.ok(ops.some(([c,u,v])=>u===x+3+a*d&&v===y+3+b*d&&['#ffffff','#d9ffff','#95e6ec'].includes(c)))
  pair.push(ops)
  g.snap.items={};g.ctx={fillRect(x,y,w,h){assert.ok(!(this.fillStyle==='#101c2d'&&w===7&&h===7))}};g.drawTraveler(0,0,1,false)
 }
 frames.push(pair)
}
if(process.argv[2])require('fs').writeFileSync(process.argv[2],JSON.stringify(frames))
console.log('PASS 4 tube axes, day/night, 24 frames, ownership')
