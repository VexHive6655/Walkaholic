const assert=require('node:assert/strict')
const road=require('../miniprogram/utils/roadlight')
const traveler=require('../miniprogram/utils/traveler')
const at=(id,h)=>road.at(id,Date.parse('2026-12-19T'+h+':00+08:00'))
const preview=[]
let page;global.Page=p=>{page=p;p.setData=d=>Object.assign(p.data,d)};require('../miniprogram/pages/game/game')
let count=0
for(const world of ['death_stranding','lotr','xiyouji']){
  for(const [h,label] of [['05:59','夜行'],['06:00','清晨'],['07:00','白昼'],['17:59','白昼'],['18:00','黄昏'],['19:00','夜行']])assert.equal(at(world,h).title,label)
  const day=at(world,'12:00'),night=at(world,'23:00')
  assert.equal(road.exchange(day,null),null)
  for(const t of require('../miniprogram/journey/tasks').TASKS){
    const cr=t.rewards.find(r=>r.companion);if(!cr)continue
    const comp=cr.companion
    if(t.themeId!==world){assert.equal(road.exchange(night,comp),null);continue}
    count++
    const a=road.exchange(day,comp),b=road.exchange(night,comp)
    assert.notEqual(a.reply,b.reply);assert.equal(a.speaker,comp.id==='c-bailongma'?'':comp.name)
    page.snap={themeId:world,companions:{[comp.id]:comp},benched:{}}
    page.gestureIndex=0;page.refreshLight(Date.parse('2026-12-19T20:00:00+08:00'));page.onGesture();assert.deepEqual(page.data.roadTalk,b)
    page.snap.benched[comp.id]=true;page.refreshLight(Date.now());assert.equal(page.data.roadTalk,null)
  }
  for(const state of [day,night]){
    const ops=[];const ctx={fillRect(...p){ops.push([this.fillStyle,...p])}}
    road.tint(ctx,state,130,82);road.draw(ctx,state,60,69,1,0,0,true)
    if(!state.night)assert.equal(ops.length,0)
    traveler.draw(ctx,60,69,1,'walk',0,{badge:true})
    const n=ops.length;road.draw(ctx,state,60,69,1,0,0,false);assert.equal(ops.length>n,state.night)
    preview.push({world,title:state.night?state.world.lamp:'白昼',ops})
  }
}
assert.equal(count,13);if(process.argv[2])require('fs').writeFileSync(process.argv[2],JSON.stringify(preview))
console.log('PASS: 3 worlds, 13 companions, 26 exchanges, time boundaries and bench')
