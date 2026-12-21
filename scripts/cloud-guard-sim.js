// Synthetic records only. Never initialize the real SDK.
// 锁定「线上 progress 函数 + 候选版客户端同步」的兼容行为。
const assert=require('node:assert/strict'),fs=require('fs')
const read=name=>fs.readFileSync(__dirname+'/../cloudfunctions/'+name+'/index.js','utf8')
const day=require('../miniprogram/utils/step-day')
async function test(){
 const clock=Date.now,mid=Date.parse('2026-12-20T00:00:01+08:00')
 try{
  Date.now=()=>mid
  assert.equal(day.fresh(mid-2000,600000),false);assert.equal(day.fresh(mid-999,600000),true)
  assert.equal(day.valid({todaySteps:10,totalSteps:200,date:'2026-12-19'}),false)
 }finally{Date.now=clock}
 let ready=false,resolveUpload
 global.getApp=()=>({globalData:{cloudOk:ready}})
 const memory=new Map()
 global.wx={getStorageSync(k){return memory.get(k)},setStorageSync(k,v){memory.set(k,structuredClone(v))},cloud:{callFunction(){throw Error('unexpected cloud call')}}}
 require('../miniprogram/journey').snapshot()
 const sync=require('../miniprogram/utils/progress-sync')
 assert.equal((await sync.syncNow()).reason,'no-cloud')
 ready=true
 wx.cloud.callFunction=()=>new Promise(resolve=>{resolveUpload=resolve})
 const pending=sync.syncNow();await Promise.resolve();sync.markDirty()
 resolveUpload({result:{ok:true,revision:1}})
 assert.equal((await pending).reason,'newer-local-changes');assert.equal(sync.status().pending,true)
 wx.cloud.callFunction=async({data})=>{assert.equal(data.baseRevision,1);return {result:{ok:true,revision:2}}}
 assert.equal((await sync.syncNow()).ok,true);assert.equal(sync.status().pending,false)
 // 线上 progress 函数：乐观并发 + 逐档存取，不校验版本与步数回退
 const original={version:1,active:'lotr',journeys:{lotr:{rawSteps:30369,items:{old:1}}}}
 let doc={_id:'old',openid:'fake',revision:4,state:original}
 const sdk={init(){},getWXContext:()=>({OPENID:'fake'}),database:()=>({
   collection:()=>({
     where:q=>({limit(){return this},get:async()=>({data:doc?[doc]:[]})}),
     add:async({data})=>{doc=data},
     doc:()=>({update:async({data})=>{Object.assign(doc,data)}})
   })
 })}
 const api={};new Function('exports','require',read('progress'))(api,()=>sdk)
 const state=structuredClone(original);state.journeys.lotr.items.new=1
 assert.equal((await api.main({action:'save',state,baseRevision:3})).code,'CONFLICT')
 assert.equal((await api.main({action:'save',state,baseRevision:4})).ok,true)
 assert.equal(doc.revision,5)
 const load=await api.main({action:'load'})
 assert.equal(load.found,true);assert.equal(load.revision,5)
 const weaker=structuredClone(original);weaker.journeys.lotr.rawSteps=1
 assert.equal((await api.main({action:'save',state:weaker,baseRevision:5})).ok,true)
 console.log('PASS midnight cache, disabled cloud, pending changes, live archive contract')
}
test().catch(e=>{console.error(e);process.exitCode=1})
