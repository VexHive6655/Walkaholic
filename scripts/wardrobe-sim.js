const assert=require('node:assert/strict')
const t=require('../miniprogram/utils/traveler')
const light=require('../miniprogram/utils/roadlight')
let page;global.Page=p=>{page=p};require('../miniprogram/pages/game/game')
const output=[]
function render(world,action,ms,night=false,custom=false,companion=false){
  const ops=[]
  page.ctx={fillRect(x,y,w,h){assert.ok([x,y,w,h].every(Number.isInteger) && w>0 && h>0);assert.ok(x>=-26 && x+w<=44 && y>=-62 && y+h<=4);ops.push([this.fillStyle,x,y,w,h])}}
  page.snap={themeId:world,items:{}};page.cos={equipped:{cloak:custom?{id:'test',color:'#123456'}:{id:'cloak-default',color:'#654321'}}}
  page.light=light.at(world,Date.parse(night?'2026-12-19T21:00:00+08:00':'2026-12-19T12:00:00+08:00'))
  page.motionTime=ms;page.gestureStart=0;page.gesture=action==='walk'?null:action
  page.drawTraveler(0,0,1,companion);return ops
}
for(const world of Object.keys(t.profiles)){
  assert.equal(t.pace(world,'idle'),0);assert.ok(t.pace(world,'walk')<t.pace(world,'run'))
  assert.ok(render(world,'walk',0,false,true).some(op=>op[0]==='#123456'))
  assert.ok(render(world,'walk',0).some(op=>op[0]===t.profiles[world].body))
  for(const action of t.actions){
    const duration=t.durations[action]||1200
    for(let i=0;i<duration;i+=40){
      render(world,action,i,true);render(world,action,i,false,false,true)
    }
  }
}
if(process.argv[2]){
  for(const [action,n,night] of [['walk',45,false],['idle',38,false],['walk',35,true]])for(let i=0;i<n;i++){
    output.push({action,night,figures:Object.keys(t.profiles).map(world=>render(world,action,i*80,night))})
  }
  require('node:fs').writeFileSync(process.argv[2],JSON.stringify(output))
}
console.log('PASS: wardrobe, gait, equipment, partner, night anchors, integer bounds')
