#!/usr/bin/env node
// 12 色试炼：解锁链路 / 步数门槛 / 时段限制 / 打卡 / 年度统计
//   node scripts/trial-sim.js
const path = require('path')
const ROOT = path.resolve(__dirname, '..', 'miniprogram')
let failed = 0
const ok = (c, m, e) => { console.log((c ? '  ✅ ' : '  ❌ ') + m + (e ? '  ' + e : '')); if (!c) failed++ }

const mem = {}
global.wx = {
  getStorageSync: k => (mem[k] === undefined ? '' : mem[k]),
  setStorageSync: (k, v) => { mem[k] = v },
  removeStorageSync: k => { delete mem[k] },
  getWindowInfo: () => ({ pixelRatio: 3 }),
  createSelectorQuery: () => { const q = { in: () => q, select: () => q, fields: () => q, exec: cb => cb([]) }; return q },
  showToast() {}, showModal(o) { if (o.success) o.success({ confirm: true }) },
  navigateTo() {}, navigateBack() {},
  getFileSystemManager() { return { saveFile(o) { o.fail && o.fail({}) } } },
  env: { USER_DATA_PATH: '/tmp' }
}
let pageCfg = null
global.Page = cfg => { pageCfg = cfg }

const S = require(path.join(ROOT, 'journey', 'spectrum.js'))
const cc = require(path.join(ROOT, 'journey', 'color-challenge.js'))
const T = require(path.join(ROOT, 'journey', 'trials.js'))

const DAY = new Date(2026, 11, 10, 20, 0).getTime()   // 2026-12-10 20:00

console.log('=== 1. 12 个试炼数据完整 ===')
ok(T.TRIALS.length === 12, '共 12 个试炼')
const months = T.TRIALS.map(t => t.month).sort((a, b) => a - b)
ok(months.join() === '1,2,3,4,5,6,7,8,9,10,11,12', '月份 1–12 各一')
const bad = T.TRIALS.filter(t => !t.name || !t.place || !t.metro || !t.goal || !t.inspiration || !t.steps)
ok(bad.length === 0, '每个试炼都有名称/地点/地铁/目标/灵感/步数', bad.map(t => t.name).join(',') || '无缺失')
ok(T.TRIALS.every(t => S.byId(t.colorId) && S.byId(t.colorId).month === t.month), '试炼月份与色系月份一一对应')
ok(T.TRIALS[10].steps === 6000, '11 月森林栈道要 6000 步（最重的一个）')
ok(T.TRIALS.every(t => t.afterHour == null && t.beforeHour == null), '所有试炼都不限时段')

console.log('\n=== 2. 未集满色系时全部锁定 ===')
T.resetAll()
let list = T.list(DAY, { done: {} })
ok(list.filter(t => t.unlocked).length === 0, '一个都没解锁')
let r = T.complete(0, { photo: '/tmp/a.jpg', todaySteps: 99999 }, DAY)
ok(r.ok === false, '锁定时直接完成会被拒', r.reason)

console.log('\n=== 3. 集满银灰 → 解锁 12 月试炼 ===')
for (let i = 0; i < 9; i++) cc.addPhoto({ path: '/tmp/g' + i + '.jpg', lum: 120 }, DAY + (Math.floor(i / 3) - 5) * 86400000)
const wall = cc.wall(2026, 'month', DAY)
const doneMap = {}
wall.items.forEach(x => { if (x.done) doneMap[x.id] = true })
ok(doneMap[11] === true, '银灰已点亮')

list = T.list(DAY, { done: doneMap })
const dec = list.filter(t => t.month === 12)[0]
ok(dec.unlocked === true, '12 月试炼解锁', dec.name)
ok(list.filter(t => t.unlocked).length === 1, '只解锁了这一个', list.filter(t => t.unlocked).length + ' 个')

console.log('\n=== 4. 步数门槛 ===')
r = T.complete(11, { photo: '/tmp/x.jpg', todaySteps: 1000 }, DAY)
ok(r.ok === false, '步数不够被拒', r.reason)
r = T.complete(11, { photo: '', todaySteps: 9999 }, DAY)
ok(r.ok === false, '没拍照被拒', r.reason)
r = T.complete(11, { photo: '/tmp/x.jpg', todaySteps: 5000 }, DAY)
ok(r.ok === true, '步数达标 + 有照片 -> 完成', r.trial.name)
list = T.list(DAY, { done: doneMap })
ok(list.filter(t => t.month === 12)[0].done === true, '状态变已完成')
r = T.complete(11, { photo: '/tmp/y.jpg', todaySteps: 9999 }, DAY)
ok(r.ok === false, '同一年不能重复完成', r.reason)

console.log('\n=== 5. 试炼不限时（任意时间都能打卡）===')
// 造一个 6 月已完成色系
cc.select(5, DAY)
for (let i = 0; i < 9; i++) cc.addPhoto({ path: '/tmp/r' + i + '.jpg', lum: 90 }, DAY + (Math.floor(i / 3) - 2) * 86400000)
const wall2 = cc.wall(2026, 'month', DAY)
const done2 = {}
wall2.items.forEach(x => { if (x.done) done2[x.id] = true })
ok(done2[5] === true, '赤红已点亮')

const morning = new Date(2026, 5, 10, 10, 0).getTime()   // 6月10日 10:00
r = T.complete(5, { photo: '/tmp/n.jpg', todaySteps: 9999 }, morning)
ok(r.ok === true, '上午 10 点也能打卡，不卡时段', r.ok ? r.trial.name : r.reason)

console.log('\n=== 6. 统计 / 存储隔离 ===')
const st = T.stats(DAY)
ok(st.done === 2, '今年完成 2 个（12 月 + 6 月）', st.done + '/' + st.total)
ok(Object.keys(mem).indexOf(T.KEY) >= 0, '试炼有自己的存储键', T.KEY)
ok(Object.keys(mem).indexOf(cc.KEY) >= 0, '色彩存储仍在', cc.KEY)

console.log('\n=== 7. 页面渲染 ===')
require(path.join(ROOT, 'pages', 'trial', 'trial.js'))
const p = Object.assign({}, pageCfg)
p.data = JSON.parse(JSON.stringify(pageCfg.data))
p.setData = function (patch, cb) { Object.assign(this.data, patch); if (cb) cb() }
p.onShow()
ok(p.data.list.length === 12, '试炼页渲染 12 条')
ok(p.data.list.filter(x => x.unlocked).length >= 2, '已解锁的显示为可挑战', p.data.list.filter(x => x.unlocked).length + ' 个')
ok(p.data.list.filter(x => x.done).length === 2, '已完成的有 2 个')
ok(p.data.list.filter(x => x.month === 12)[0].statusText === '已完成', '12 月显示已完成')

console.log('\n' + (failed === 0 ? '色彩试炼全链路通过 ✅' : failed + ' 项失败 ❌'))
process.exit(failed === 0 ? 0 : 1)


