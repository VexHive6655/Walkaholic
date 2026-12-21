// 仅使用内存、模拟 SDK；禁止访问真实云环境。
// 契约锁定：getSteps 加固版（水印校验 + 同日只升不降），请求/响应形状与线上一致。
const assert = require('node:assert/strict')
const fs = require('node:fs')
const mem = new Map()
global.wx = {getStorageSync:k=>structuredClone(mem.get(k)),setStorageSync:(k,v)=>mem.set(k,structuredClone(v)),removeStorageSync:k=>mem.delete(k)}
const j = require('../miniprogram/journey')
const now = Date.now()
for(let d=2;d>=0;d--) j.syncSteps(10123,{now:now-d*86400000})
const old = j.exportState()
delete old.state.fieldNotes
delete old.state.noteDate
assert.ok(j.importState(old).ok)
assert.equal(j.snapshot().totalRawSteps,30369)
const get=wx.getStorageSync
wx.getStorageSync=()=>{throw Error('storage unavailable')}
assert.throws(()=>j.snapshot(),/storage unavailable/)
wx.getStorageSync=get
j.syncSteps(0);j.syncSteps(10123)
assert.equal(j.snapshot().totalRawSteps,30369)
assert.equal(j.snapshot().notebook.count,1)
let page
global.Page=p=>{ page=p; p.setData=v=>Object.assign(p.data,v) }
require('../miniprogram/pages/daily/daily')
page.onShow();page.toggleStamps();assert.equal(page.data.stamps.length,30)
page.openStamp({currentTarget:{dataset:{number:2}}});assert.equal(page.data.showStamps,true)
page.openStamp({currentTarget:{dataset:{number:1}}});assert.equal(page.data.showStamps,false)
const stamp = Math.floor(now/1000)
const row={_id:'today',steps:10123,syncCount:1}
const archive={_id:'archive',state:old.state,revision:2}
// 加固版 getSteps：同日条件更新（只升不降），累计为逐条求和
const db={command:{lt:v=>v,inc:v=>v,aggregate:{sum:v=>v}},collection(name){
  const doc=name==='progress'?archive:row
  return {where(q){return {limit(){return this},get:async()=>({data:[doc]}),update:async({data})=>{
      if(name==='step_records' && (q.steps===undefined || q.steps>doc.steps)) doc.steps=data.steps
      return {stats:{updated:1}}
    }}},doc(){return {update:async()=>{},get:async()=>({data:row})}},aggregate(){return {match(){return this},group(){return this},end:async()=>({list:[{total:20246+row.steps}]})}}}
}}
function mock(name){
  const api={}
  const sdk={init(){},database:()=>db,getWXContext:()=>({OPENID:'test',APPID:'mock-app'})}
  const source=fs.readFileSync(`${__dirname}/../cloudfunctions/${name}/index.js`,'utf8')
  new Function('exports','require',source)(api,id=>id==='wx-server-sdk'?sdk:id==='./config'?{COLLECTION:'step_records'}:require(id))
  return api.main
}
async function test(){
  const sync=mock('getSteps')
  const run=(step,timestamp=stamp,appid='mock-app')=>sync({weRunData:{stepInfoList:[{timestamp,step}],watermark:{appid}}})
  // 水印校验：异应用或缺失水印一律拒绝，不落库
  assert.equal((await run(99999,stamp,'other')).code,'DECRYPT_FAILED')
  assert.equal((await sync({weRunData:{stepInfoList:[{timestamp:stamp,step:99999}]}})).code,'DECRYPT_FAILED')
  assert.equal(row.steps,10123)
  // 只升不降：更低的迟到读数不覆盖；响应返回库内最高值
  assert.equal((await run(0)).todaySteps,10123)
  assert.equal((await run(11200)).totalSteps,31446)
  assert.equal((await run(6000)).todaySteps,11200)
  assert.equal((await run(20000,stamp-86400)).todaySteps,20000)
  const progress=mock('progress')
  // 线上并发契约：旧 baseRevision 冲突；其余照旧
  assert.equal((await progress({action:'save',state:old.state,baseRevision:1})).code,'CONFLICT')
  assert.equal((await progress({action:'save',state:old.state,baseRevision:2})).ok,true)
  const weaker=structuredClone(old.state);weaker.journeys[weaker.active].rawSteps=1
  assert.equal((await progress({action:'save',state:weaker,baseRevision:3})).ok,true)
  assert.equal((await progress({action:'load'})).found,true)
  console.log('PASS 30369 raw steps, stamps, watermark, only-increase, live archive contract')
}
test().catch(e=>{console.error(e);process.exitCode=1})
