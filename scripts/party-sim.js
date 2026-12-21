const assert=require('node:assert/strict')
const fs=require('node:fs')
const party=require('../miniprogram/utils/party')
const road=require('../miniprogram/utils/roadlight')
let page;global.Page=p=>{page=p;p.setData=d=>Object.assign(p.data,d)};require('../miniprogram/pages/game/game')
const entries=Object.entries(party.styles)
assert.equal(entries.length,13);assert.equal(new Set(entries.map(([,p])=>p.height)).size,13)
assert.equal(new Set(entries.map(([,p])=>p.label)).size,13)
function frame(id,weather,time,mode,width=320,height=210,night=false){
 const style=party.styles[id],world=style.world,comp={id,name:'同行者'}
 const ops=[],text=[]
 const ctx={fillRect(x,y,w,h){assert.ok([x,y,w,h].every(Number.isInteger));assert.ok(x>=0&&y>=0&&w>0&&h>0&&x+w<=width&&y+h<=height,JSON.stringify({id,x,y,w,h,width,height}));ops.push([this.fillStyle,x,y,w,h])},fillText(str,x,y){text.push([str,x,y,parseInt(this.font)])}}
 Object.assign(page,{VW:width,VH:height,scene:{weather},snap:{themeId:world,companions:{[id]:comp}},ctx,gestureStart:0,gesture:mode==='talk'||mode==='walk'?null:mode,motionTime:time,talkUntil:mode==='talk'?7000:0,light:road.at(world,Date.parse(night?'2026-12-19T20:00:00+08:00':'2026-12-19T12:00:00+08:00'))})
 const pair=road.exchange(page.light,comp);page.setData({roadTalk:mode==='talk'?pair:null})
 page.drawParty(width,height,Math.round(height*.667))
 if(mode==='talk'&&time>500&&time<6400)assert.equal(text.map(x=>x[0]).join(''),time>=2800?pair.reply:pair.question)
 else if(mode!=='talk')assert.equal(text.length,0)
 return {ops,text}
}
for(const [id] of entries){
 for(const [w,h] of [[200,140],[300,190],[375,240]]){
  for(const a of ['walk','jump','talk','run','idle'])for(const ms of [0,600,1000,3150,6500])frame(id,'rain',ms,a,w,h,true)
 }
 const clear=frame(id,'clear',90,'walk')
 for(const wx of ['snow','timefall','rain','petals','leaves'])assert.notDeepEqual(frame(id,wx,90,'walk').ops,clear.ops)
}
assert.equal(party.styles['c-bailongma'].animal,true)
assert.notDeepEqual(frame('c-bailongma','clear',0,'walk'),frame('c-bailongma','clear',200,'walk'))
if(process.argv[2]){
 const samples=[]
 for(let i=0;i<94;i++){
  const mode=i<18||i>=88?'walk':'talk',ms=mode==='talk'?(i-18)*100:i*100
  samples.push([['c-mama','timefall'],['c-sam','snow'],['c-bailongma','petals']].map(([id,wx])=>frame(id,wx,ms,mode)))
 }
 fs.writeFileSync(process.argv[2],JSON.stringify(samples))
}
console.log('PASS 13 kits, 3 viewports, 5 environments, animal gait, ordered dialogue')
