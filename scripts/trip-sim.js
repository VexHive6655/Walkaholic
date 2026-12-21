#!/usr/bin/env node
// 行程打卡：出发/到达/差值结算/待结算重算/跨天/放弃
//   node scripts/trip-sim.js
const path = require('path')
const ROOT = path.resolve(__dirname, '..', 'miniprogram')
let failed = 0
const ok = (c, m, e) => { console.log((c ? '  ✅ ' : '  ❌ ') + m + (e ? '  ' + e : '')); if (!c) failed++ }

const mem = {}
global.wx = {
  getStorageSync: k => (mem[k] === undefined ? '' : mem[k]),
  setStorageSync: (k, v) => { mem[k] = v },
  removeStorageSync: k => { delete mem[k] }
}

const trip = require(path.join(ROOT, 'journey', 'trip.js'))

const T0 = new Date(2026, 11, 10, 9, 0).getTime()          // 09:00
const min = n => n * 60 * 1000

console.log('=== 1. 出发 ===')
trip.resetAll()
let r = trip.start({ taskId: 'trial-11', title: '森林栈道轻体验', startSteps: 1200, minSteps: 6000, now: T0 })
ok(r.ok === true, '出发成功')
ok(r.trip.startSteps === 1200 && r.trip.minSteps === 6000, '起点与目标已记')
ok(trip.current() !== null, '有进行中的行程')
r = trip.start({ taskId: 'trial-0', title: 'x', startSteps: 1, minSteps: 1, now: T0 + 1000 })
ok(r.ok === false, '已有行程时不能重复出发', r.reason)

console.log('\n=== 2. 太短不给过 ===')
r = trip.arrive({ endSteps: 1250, now: T0 + min(1) })
ok(r.ok === true && r.status === 'failed', '1 分钟就到达 -> 失败', r.trip.reason)

console.log('\n=== 3. 差值达标 -> 直接通过 ===')
trip.resetAll()
trip.start({ taskId: 'trial-11', title: '森林栈道', startSteps: 2000, minSteps: 6000, now: T0 })
// 6000 * 0.8 = 4800，走 5000 步应当通过
r = trip.arrive({ endSteps: 7000, now: T0 + min(65), photo: '/tmp/a.jpg' })
ok(r.status === 'done', '差值 5000 ≥ 4800 -> done', r.trip.deltaSteps + ' 步 / ' + r.trip.durationMin + ' 分钟')
ok(r.trip.need === 6000, '记录了目标步数')

console.log('\n=== 4. 差值偏低 -> 挂起待结算 ===')
trip.resetAll()
trip.start({ taskId: 'trial-2', title: '春日绿意', startSteps: 3000, minSteps: 4000, now: T0 })
// 只涨了 2000（4000 的 50%，落在 30%~80% 之间）
r = trip.arrive({ endSteps: 5000, now: T0 + min(40), photo: '/tmp/b.jpg' })
ok(r.status === 'pending', '差值 2000 -> pending', r.trip.reason)
ok(r.trip.settleAt === T0 + min(40) + trip.SETTLE_DELAY, '排了 30 分钟后重算')
ok(trip.history(5).filter(x => x.status === 'pending').length === 1, '历史里有这条待结算')

console.log('\n=== 5. 到点重算：这次补上了 ===')
const settleAt = r.trip.settleAt
return Promise.resolve()
  .then(function () {
    return trip.settlePending(function () { return Promise.resolve(999999) }, settleAt - 1000)
  })
  .then(function (res) {
    ok(res.changed === 0, '还没到点，不结算')
    return trip.settlePending(function () { return Promise.resolve(7200) }, settleAt + 1000)
  })
  .then(function (res) {
    ok(res.changed === 1, '到点后结算了 1 条')
    ok(res.results[0].status === 'done', '差值 4200 ≥ 3200 -> done')
    const h = trip.history(5)
    ok(h[0].status === 'done', '历史状态已更新')

    console.log('\n=== 6. 跨天不能算差值 ===')
    trip.resetAll()
    trip.start({ taskId: 'trial-5', title: '夜走', startSteps: 7800, minSteps: 3000, now: new Date(2026, 11, 10, 23, 50).getTime() })
    const nextDay = new Date(2026, 11, 11, 0, 20).getTime()
    const r2 = trip.arrive({ endSteps: 200, now: nextDay, photo: '/tmp/c.jpg' })
    ok(r2.status === 'failed', '跨天 -> 失败', r2.trip.reason)

    console.log('\n=== 7. 放弃 ===')
    trip.resetAll()
    trip.start({ taskId: 'trial-1', title: '湖畔', startSteps: 100, minSteps: 3500, now: T0 })
    ok(trip.abort().ok === true, '放弃成功')
    ok(trip.current() === null, '没有进行中的行程了')
    ok(trip.arrive({ endSteps: 9999, now: T0 + min(30) }).ok === false, '没有行程时到达会失败')

    console.log('\n' + (failed === 0 ? '行程打卡全链路通过 ✅' : failed + ' 项失败 ❌'))
    process.exit(failed === 0 ? 0 : 1)
  })
  .catch(function (err) {
    console.error(err)
    process.exit(1)
  })
