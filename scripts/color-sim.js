#!/usr/bin/env node
// 色彩挑战自检：12 色数据 / 激活条件 / 9 张完成 / 排序 / 年度墙 / 降级
//   node scripts/color-sim.js
const path = require('path')
const fs = require('fs')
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
  navigateTo() {}, navigateBack() {}, openLocation() {}, openSetting() {},
  getFileSystemManager() { return { saveFile(o) { o.fail && o.fail({}) } } },
  env: { USER_DATA_PATH: '/tmp' }
}
let pageCfg = null
global.Page = cfg => { pageCfg = cfg }

const S = require(path.join(ROOT, 'journey', 'spectrum.js'))
const cc = require(path.join(ROOT, 'journey', 'color-challenge.js'))

// 固定时间：2026-03-10 10:00
const T = new Date('2026-03-10T10:00:00+08:00').getTime()
const at = (h, m) => new Date(2026, 2, 10, h, m || 0).getTime()

console.log('=== 1. 12 色数据完整性 ===')
ok(S.SPECTRUM_12.length === 12, '共 12 个色系')
const months = S.SPECTRUM_12.map(c => c.month).sort((a, b) => a - b)
ok(months.join() === '1,2,3,4,5,6,7,8,9,10,11,12', '月份 1–12 各一个')
const missing = []
S.SPECTRUM_12.forEach(function (c) {
  if (!c.name || !c.fullName || !/^#[0-9a-f]{6}$/i.test(c.hex)) missing.push(c.name + ':基础')
  if (!c.shades || c.shades.length !== 5) missing.push(c.name + ':shades')
  if (!c.layers || !c.scene || !c.prompt) missing.push(c.name + ':文案')
  if (!c.gate || typeof c.gate.minSteps !== 'number') missing.push(c.name + ':gate')
})
ok(missing.length === 0, '四要素齐全（层次/激活/场景/回报）', missing.join(',') || '无缺失')
ok(S.SPECTRUM_12.every(c => c.layers.length >= 6 && c.scene.length >= 8), '文案不是占位符')
ok(S.SPECTRUM_ORDER.length === 12 && new Set(S.SPECTRUM_ORDER).size === 12, '彩虹光谱顺序覆盖 12 色')

console.log('\n=== 2. 按月份推荐 ===')
ok(S.recommendFor(new Date('2026-03-15').getTime()).name === '嫩绿', '3 月推荐嫩绿')
ok(S.recommendFor(new Date('2026-12-01').getTime()).name === '银灰', '12 月推荐银灰')
ok(S.recommendFor(new Date('2026-06-01').getTime()).name === '赤红', '6 月推荐赤红')

console.log('\n=== 3. 激活条件 ===')
const green = S.byId(2)
const g1 = cc.gateFor(green, at(10), 1000)
ok(g1.ok === false && g1.text.indexOf('步') >= 0, '步数不够 -> 未激活', g1.text)
const g2 = cc.gateFor(green, at(10), 4000)
ok(g2.ok === true, '步数够了 -> 激活', g2.text)

const ink = S.byId(1)   // 18:00 之后
ok(cc.gateFor(ink, at(10), 9000).ok === true, '墨黑不设时段：10:00 也能拍', cc.gateFor(ink, at(10), 9000).text)
ok(cc.gateFor(ink, at(20), 9000).ok === true, '墨黑 20:00 -> 激活')

const yellow = S.byId(6)  // 09:00 之前
ok(cc.gateFor(yellow, at(10), 9000).ok === true, '明黄不设时段：10:00 也能拍')
ok(cc.gateFor(yellow, at(7), 9000).ok === true, '明黄 07:00 -> 激活')

console.log('\n=== 4. 默认选中当月色系 ===')
cc.resetAll()
const cur0 = cc.current(T, { todaySteps: 5000 })
ok(cur0.color.month === 3, '3 月默认嫩绿', cur0.color.fullName)
ok(cur0.count === 0 && cur0.target === 9 && cur0.max === 12, '目标 9 张上限 12 张')
ok(cur0.daysLeft === 30, '周期 30 天', cur0.daysLeft + ' 天')

console.log('\n=== 5. 拍满 9 张 ===')
let last = null
for (let i = 1; i <= 9; i++) {
  last = cc.addPhoto({ path: '/tmp/p' + i + '.jpg', lum: 100 + i * 10, hue: 120 }, T + Math.floor((i - 1) / 3) * 86400000 + i * 1000, { todaySteps: 5000 })
}
ok(last.ok === true && last.count === 9, '收到第 9 张')
ok(last.justCompleted === true, '第 9 张触发完成')
ok(cc.current(T, { todaySteps: 5000 }).done === true, '本轮标记为已完成')

for (let i = 10; i <= 12; i++) cc.addPhoto({ path: '/tmp/p' + i + '.jpg', lum: 50, hue: 120 }, T + Math.floor((i - 1) / 3) * 86400000 + i * 1000)
ok(cc.addPhoto({ path: '/tmp/p13.jpg' }, T + 13000).ok === false, '第 13 张被拒', cc.addPhoto({ path: '/tmp/x.jpg' }, T + 14000).reason)
ok(cc.current(T, { todaySteps: 5000 }).count === 12, '上限 12 张')

console.log('\n=== 6. 排序 / 删除 / 年度墙 ===')
cc.sortByBrightness(T)
const lumList = cc.current(T, { todaySteps: 5000 }).photos.map(p => p.lum)
ok(lumList[0] >= lumList[lumList.length - 1], '按明暗从亮到暗', lumList.slice(0, 3).join(','))

const target = cc.current(T, { todaySteps: 5000 }).photos[0]
cc.removePhoto(target.id, T)
cc.removePhoto(cc.current(T, { todaySteps: 5000 }).photos[0].id, T)
cc.removePhoto(cc.current(T, { todaySteps: 5000 }).photos[0].id, T)
ok(cc.current(T, { todaySteps: 5000 }).count === 9, '还剩 9 张')
cc.removePhoto(cc.current(T, { todaySteps: 5000 }).photos[0].id, T)
ok(cc.current(T, { todaySteps: 5000 }).done === false, '掉到 9 张以下自动撤销完成')

const wall = cc.wall(2026, 'month', T)
ok(wall.items.length === 12, '年度墙 12 块')
ok(wall.items.filter(x => x.id === 2)[0].count === 8, '嫩绿那格显示 8 张', wall.items.filter(x => x.id === 2)[0].count)
ok(wall.doneCount === 0, '还没有点亮的色系')

const wallS = cc.wall(2026, 'spectrum', T)
ok(wallS.items[0].name === '赤红', '光谱顺序第一个是赤红', wallS.items[0].name)

console.log('\n=== 7. 降级通道（条件不满足也能拍）===')
cc.resetAll()
const curLow = cc.current(at(10), { todaySteps: 100 })
ok(curLow.gate.ok === false, '战力不足时门禁为关')
const manual = cc.addPhoto({ path: '/tmp/m1.jpg', manual: true }, at(10))
ok(manual.ok === true, '仍然可以降级打卡', '第 ' + manual.count + ' 张')
ok(cc.stats(at(10)).manualCount === 1, '降级次数被记录')

console.log('\n=== 8. 与旅程存储完全分离 ===')
const keys = Object.keys(mem)
ok(keys.indexOf(cc.KEY) >= 0, '色彩挑战有独立存储键', cc.KEY)
ok(keys.indexOf('walkaholic_journey_v1') < 0, '没有写入任何旅程存储键', keys.join(','))

console.log('\n=== 9. 页面渲染 ===')
require(path.join(ROOT, 'pages', 'color', 'color.js'))
const p = Object.assign({}, pageCfg)
p.data = JSON.parse(JSON.stringify(pageCfg.data))
p.setData = function (patch, cb) { Object.assign(this.data, patch); if (cb) cb() }
p.onLoad({})
p.onShow()
ok(p.data.colors.length === 12, '12 色选择器渲染')
ok(p.data.cells.length === 9, '九宫格 9 格', p.data.cells.filter(c => c.has).length + ' 格有照片')
ok(!!p.data.cur.color.scene, '任务卡有场景引导')

require(path.join(ROOT, 'pages', 'color-wall', 'color-wall.js'))
const w = Object.assign({}, pageCfg)
w.data = JSON.parse(JSON.stringify(pageCfg.data))
w.setData = function (patch, cb) { Object.assign(this.data, patch); if (cb) cb() }
w.onLoad({ year: 2026 })
w.onShow()
ok(w.data.items.length === 12, '年度墙页渲染 12 块')
ok(w.data.year === 2026, '年份参数生效')

console.log('\n=== 10. 体验模式隔离 ===')
cc.setDemo(false)
cc.resetAll()
cc.addPhoto({ path: '/tmp/real.jpg' }, T, { todaySteps: 5000 })
const realCount = cc.current(T, { todaySteps: 5000 }).count
ok(realCount === 1, '真实档案 1 张')
ok(cc.keyOf() === 'walkaholic_color_v1', '真实模式用主键', cc.keyOf())

cc.setDemo(true)
ok(cc.keyOf() === 'walkaholic_color_v1_demo', '体验模式用独立键', cc.keyOf())
ok(cc.current(T, { todaySteps: 5000 }).count === 0, '体验模式看不到真实照片')
cc.addPhoto({ path: '/tmp/demo.jpg' }, T, { todaySteps: 5000 })
ok(cc.current(T, { todaySteps: 5000 }).count === 1, '体验模式自己记 1 张')

cc.setDemo(false)
ok(cc.current(T, { todaySteps: 5000 }).count === realCount, '切回真实模式，数据没被污染', cc.current(T, { todaySteps: 5000 }).count)

console.log('\n' + (failed === 0 ? '色彩挑战全链路通过 ✅' : failed + ' 项失败 ❌'))
process.exit(failed === 0 ? 0 : 1)



