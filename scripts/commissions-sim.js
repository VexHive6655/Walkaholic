const assert=require('node:assert/strict')
const {advance}=require('../cloudfunctions/commissions/rules')
const journey=require('../miniprogram/journey')
const day=86400000, now=Date.parse('2026-12-19T23:59:59+08:00')
const blank={earned:0,spent:0,chains:{}}
const list={action:'list'}
const submit=(r,id)=>({action:'submit',id,date:r.date,world:r.rows[id].world,stage:r.rows[id].stage,cost:r.rows[id].cost})
let a=advance(blank,30369,null,list,now)
assert.equal(a.result.balance,30369)
assert.equal(Object.keys(a.result.rows).length,31)
const id='i-cloak', person='c-sam'
const first=submit(a.result,id)
assert.ok(!advance(blank,999,null,first,now).result.ok)
assert.ok(!advance(blank,30369,null,{...first,cost:0},now).result.ok)
a=advance(a.state,30369,null,first,now)
assert.equal(a.result.balance,29369)
assert.ok(!advance(a.state,30369,null,first,now).result.ok)
assert.ok(!advance(a.state,30369,null,submit(a.result,id),now).result.ok)
for(const key of [person,'story-lotr'])a=advance(a.state,30369,null,submit(a.result,key),now)
assert.equal(a.result.left,0)
assert.ok(!advance(a.state,30369,null,submit(a.result,'i-staff'),now).result.ok)
assert.equal(advance(a.state,0,null,list,now).result.balance,26369)
assert.equal(advance(a.state,31369,null,list,now).result.balance,27369)
journey.snapshot();const snap=journey.exportState();snap.state.active='lotr';journey.importState(snap)
for(let i=0;i<3;i++){
 const t=now+1000+i*day
 a=advance(a.state,30369,null,list,t)
 for(const key of i===2?[person]:[id,person]) a=advance(a.state,30369,null,submit(a.result,key),t)
 journey.reconcileBoard(a.result.rows);journey.reconcileBoard(a.result.rows)
 assert.equal(journey.snapshot().items[id]||0,i>=1?1:0)
 assert.equal(!!journey.snapshot().companions[person],i===2)
}
assert.equal(a.result.balance,5369)
const legacy=advance(blank,30369,journey.exportState().state,list,now)
assert.equal(legacy.result.rows[id].cost,0);assert.equal(legacy.result.balance,30369)
// 模拟云函数事务串行提交同一确认请求，所有数据均在内存。
let wallet, lock=Promise.resolve()
const wallets={where:()=>({limit:()=>({get:async()=>({data:wallet?[wallet]:[]})})}),add:async({data})=>{if(wallet)throw Error('duplicate');wallet=data},doc:()=>({get:async()=>({data:wallet}),set:async({data})=>{wallet=data}})}
let maxCount=1, archiveRows=[], auditLogs=[]
const db={command:{aggregate:{sum:()=>1,max:()=>1}},collection:name=>name==='commission_wallets'?wallets:name==='commission_logs'?{add:async({data})=>{auditLogs.push(data)}}:name==='progress'?{where:()=>({limit:()=>({get:async()=>({data:archiveRows})})})}:{aggregate:()=>({match(q){assert.equal(q.openid,'mock');return this},group(){return this},end:async()=>({list:[{total:30369,maxCount}]})})},runTransaction(fn){lock=lock.then(()=>fn(db));return lock}}
const api={};new Function('exports','require',require('fs').readFileSync(__dirname+'/../cloudfunctions/commissions/index.js','utf8'))(api,k=>k==='./rules'?{advance}:{init(){},getWXContext:()=>({OPENID:'mock'}),database:()=>db})
async function run(){
 maxCount=2; assert.equal((await api.main(list)).ok,false);assert.equal(wallet,undefined);maxCount=1
 archiveRows=[{state:journey.exportState().state,commissionLegacy:{journeys:{}}}]
 const r=await api.main(list);assert.equal(r.rows[id].stage,0);const req=submit(r,id)
 assert.throws(()=>advance({...blank,earned:NaN},30369,null,list,now),/INVALID_LEDGER/)
 assert.throws(()=>advance({...blank,chains:{[id]:{stage:99}}},30369,null,list,now),/INVALID_CHAIN/)
 // 线上 progress 文档没有 commissionLegacy 字段时，直接按云端同步的 state 继承旧权益
 archiveRows=[{state:journey.exportState().state}]
 const liveList=await api.main(list)
 assert.equal(liveList.rows[id].stage,3)
 assert.equal(liveList.rows[person].stage,4)
 archiveRows=[{state:journey.exportState().state,commissionLegacy:{journeys:{}}}]
 wallet=undefined
 const results=await Promise.all([api.main(req),api.main(req)])
 assert.equal(results.filter(x=>x.ok).length,1);assert.equal(wallet.spent,1000)
 assert.equal(auditLogs.length,1)
 assert.equal(auditLogs[0].id,id);assert.equal(auditLogs[0].cost,1000);assert.equal(auditLogs[0].spent,1000)
 let page;global.Page=p=>{page=p;p.setData=v=>Object.assign(p.data,v)}
 global.wx={cloud:{callFunction:async({data})=>({result:await api.main(data)})}}
 require('../miniprogram/pages/board/board');await page.load()
 assert.equal(page.data.balance,29369);assert.equal(page.data.rows.length,11)
 console.log('PASS: wallet, legacy, duplicate, midnight, reward and board')
}
run().catch(e=>{console.error(e);process.exitCode=1})
