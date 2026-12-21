// 第一档安全加固包：getProgress 按天去重、login 防重建档。仅合成数据。
const assert=require('node:assert/strict')
const fs=require('fs')
const read=name=>fs.readFileSync(__dirname+'/../cloudfunctions/'+name+'/index.js','utf8')
async function test(){
  // ---------- getProgress ----------
  let agg={total:30369,maxCount:1}, record=null
  const db={command:{aggregate:{sum:()=>1,max:()=>1}},collection:()=>({
    where:()=>({limit(){return this},get:async()=>({data:record?[record]:[]})}),
    aggregate:()=>({match(){return this},group(){return this},end:async()=>({list:[agg]})})
  })}
  const sdk={init(){},getWXContext:()=>({OPENID:'x'}),database:()=>db}
  const progressApi={};new Function('exports','require',read('getProgress'))(progressApi,()=>sdk)
  let r=await progressApi.main()
  assert.equal(r.ok,true);assert.equal(r.totalSteps,30369);assert.equal(r.todaySteps,0)
  record={steps:4123,date:'2026-12-19'};r=await progressApi.main();assert.equal(r.todaySteps,4123)
  agg={total:30369,maxCount:2};assert.equal((await progressApi.main()).code,'RECORD_REVIEW')
  agg={total:30369,maxCount:1};record={steps:99999};assert.equal((await progressApi.main()).code,'RECORD_REVIEW')
  // ---------- login ----------
  const users=new Map()
  let foundCalls=0
  const loginDb={collection:()=>({
    where:()=>({limit(){return this},get:async()=>{
      foundCalls++
      const list=[...users.values()].filter(u=>u.openid==='u')
      // 偶数次读返回空，模拟并发竞态下 found/add 之间的窗口
      return {data:foundCalls%2===0?[]:list}
    }}),
    add:async({data})=>{if(users.has(data._id))throw Error('dup');users.set(data._id,data);return {_id:data._id}}
  })}
  const loginSdk={init(){},getWXContext:()=>({OPENID:'u'}),database:()=>loginDb}
  const loginApi={};new Function('exports','require',read('login'))(loginApi,()=>loginSdk)
  const first=await loginApi.main({action:'login'})
  assert.equal(first.ok,true);assert.equal(first.isNew,true);assert.equal(first.user._id,'u')
  // 竞态路径：读不到但建档冲突，回退为老用户，不产生重复文档
  const second=await loginApi.main({action:'login'})
  assert.equal(second.isNew,false);assert.equal(users.size,1)
  const third=await loginApi.main({action:'login'})
  assert.equal(third.isNew,false)
  assert.equal(users.size,1)
  console.log('PASS getProgress per-day max, review guard, login single archive')
}
test().catch(e=>{console.error(e);process.exitCode=1})
