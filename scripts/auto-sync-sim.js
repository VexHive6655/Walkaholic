const assert=require('node:assert/strict')
const day=require('../miniprogram/utils/step-day')
const journey=require('../miniprogram/journey')
const auto=require('../miniprogram/utils/auto-sync')
let now=Date.parse('2026-12-19T23:35:00+08:00'),last=0,timer,auth=false,calls=0,updates=0,failed=false,shown=0,demo=false
Date.now=()=>now
global.setTimeout=(fn,delay)=>timer={fn,delay}
global.clearTimeout=id=>{if(timer===id)timer=null}
global.getApp=()=>({globalData:{cloudOk:true}})
global.getCurrentPages=()=>[{route:'pages/game/game',refresh(){shown++}}]
journey.isDemo=()=>demo
journey.syncSteps=(n,opts)=>{assert.equal(n,4123);assert.equal(opts.date,day.day(now));updates++}
global.wx={getStorageSync:()=>last,setStorageSync:(k,v)=>{last=v},getSetting:o=>o.success({authSetting:{'scope.werun':auth}}),getWeRunData:o=>{assert.ok(auth);o.success({cloudID:'mock',encryptedData:'x',iv:'y'})},cloud:{CloudID:v=>({cloudID:v}),async callFunction({data}){calls++;if(failed)throw Error('offline');assert.equal(data.weRunData.cloudID,'mock');assert.ok(data.encryptedData&&data.iv);return {result:{ok:true,date:day.day(now),todaySteps:4123,totalSteps:30456}}}}}
async function tick(delay){assert.equal(timer.delay,delay);now+=delay;await timer.fn()}
async function test(){
 await auto.start();assert.equal(calls,0);auth=true
 const first=auto.start();assert.equal(first,auto.start());assert.equal(auto.beginManual(),false);await first
 assert.equal(calls,1);assert.equal(shown,1);auto.stop();assert.ok(!timer)
 now+=120000;await auto.start();assert.equal(calls,1);await tick(480000);assert.equal(calls,2)
 failed=true;await tick(600000);assert.equal(updates,2);failed=false;await tick(60000);assert.equal(updates,3)
 await tick(241000);assert.equal(shown,4);assert.equal(updates,4)
 assert.ok(auto.beginManual());assert.ok(!timer);auto.markSuccess();auto.endManual();assert.equal(timer.delay,600000)
 auto.stop();demo=true;await auto.start();assert.ok(!timer);assert.equal(calls,5)
 console.log('PASS authorization, deduplication, foreground timer, retry, midnight, manual and demo')
}
test().catch(e=>{console.error(e);process.exitCode=1})
