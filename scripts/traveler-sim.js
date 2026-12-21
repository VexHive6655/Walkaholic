const assert=require('node:assert/strict')
const {draw,actions}=require('../miniprogram/utils/traveler')
const fs=require('node:fs')
function frame(action,t){
  const ops=[]
  draw({fillRect(x,y,w,h){assert.ok([x,y,w,h].every(Number.isInteger));assert.ok(y+h<=2 && y>=-58 && x>=-24 && x+w<=24);ops.push([this.fillStyle,x,y,w,h])}},0,0,1,action,t,{badge:true})
  return ops
}
const output={}
for(const id of actions){
  const [count,ms]={idle:[40,80],walk:[12,84],run:[12,50],wave:[18,80],jump:[20,60]}[id]
  const frames=Array.from({length:count},(_,i)=>frame(id,i*ms))
  const unique=new Set(frames.map(f=>JSON.stringify(f))).size
  console.log(id,unique,'unique drawing sequences')
  assert.ok(unique>=8);output[id]={ms,frames}
}
let page;global.Page=p=>{page=p};require('../miniprogram/pages/game/game')
page.gestureIndex=0;page.setData=()=>{};page.motionTime=50
for(const id of ['wave','jump','run','idle','wave']){page.onGesture();assert.equal(page.gesture,id);assert.ok(page.gestureEnd>page.motionTime)}
if(process.argv[2])fs.writeFileSync(process.argv[2],JSON.stringify(output))
