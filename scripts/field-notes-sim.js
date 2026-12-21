const assert = require('node:assert/strict')
const mem = {}
global.wx = { getStorageSync: k => mem[k] && structuredClone(mem[k]), setStorageSync: (k,v) => { mem[k] = structuredClone(v) }, removeStorageSync: k => { delete mem[k] } }
const j = require('../miniprogram/journey')
const cc = require('../miniprogram/journey/color-challenge')
const t = Date.parse('2026-12-19T23:59:59+08:00')
const next = t + 1000
j.resetAll(t)
j.restartJourney('lotr', t)
assert.equal(j.syncSteps(2999,{now:t}).note,null)
j.grantSteps(5000,{now:t})
assert.equal(j.snapshot(t).notebook.count,0)
const n = j.syncSteps(3000,{now:t}).note
assert.ok(n.description && n.trait && n.story)
assert.equal(j.syncSteps(9000,{now:t}).note,null)
assert.equal(j.readNote(1),null)
assert.equal(j.snapshot(next).notebook.today,false)
assert.equal(j.syncSteps(3000,{now:next}).note.number,2)
assert.deepEqual(j.readNote(0),{...n,total:2})
const ctx = {now:next,stepsToday:20000,photoPath:'ok.jpg'}
assert.equal(j.completeTask('lotr-q1',{...ctx,photoPath:''}).ok,false)
assert.equal(j.snapshot(next).quota.left,3)
for (const id of ['lotr-q1','lotr-q2','lotr-q4']) assert.ok(j.completeTask(id,ctx).ok)
assert.match(j.completeTask('lotr-q5',ctx).reason,/打卡已满/)
const backup = j.exportState()
j.resetAll(next)
assert.ok(j.importState(backup).ok)
assert.equal(j.checkinQuota(next).left,0)
assert.equal(j.readNote(1).number,2)
assert.equal(j.checkinQuota(next+86400000).left,3)
assert.equal(cc.addPhoto({},t).ok,false)
for(let i=0;i<3;i++) assert.ok(cc.addPhoto({path:i+'.jpg',manual:i===2},t).ok)
const saved = cc.current(t)
cc.removePhoto(saved.photos[0].id,t)
cc.resetRound(t)
cc.select(cc.list(t).find(x=>!x.isActive).id,t)
assert.equal(cc.addPhoto({path:'fourth.jpg'},t).ok,false)
assert.equal(cc.current(t).quota.left,0)
assert.equal(cc.current(next).quota.left,3)
assert.ok(cc.addPhoto({path:'tomorrow.jpg'},next).ok)
for (const id of ['lotr','xiyouji','death_stranding']) {
  j.resetAll(t); j.restartJourney(id,t)
  for(let i=0;i<30;i++) {
    const note=j.syncSteps(3000,{now:t+i*86400000}).note
    assert.ok(note && note.story && note.person && note.description && note.trait)
  }
  assert.equal(j.syncSteps(3000,{now:t+30*86400000}).note,null)
}
console.log('PASS: 三条旅途共 90 页、重复同步、奖励步数、存档、跨日、额度与删除不返还')
