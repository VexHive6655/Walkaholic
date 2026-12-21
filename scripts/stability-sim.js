#!/usr/bin/env node
// 稳定性回归：内存/缓存/定时器/载荷 四项修复的守卫
//   node scripts/stability-sim.js
const path = require('path')
const ROOT = path.resolve(__dirname, '..', 'miniprogram')
let failed = 0
const ok = (c, m, e) => { console.log((c ? '  ✅ ' : '  ❌ ') + m + (e ? '  ' + e : '')); if (!c) failed++ }

const mem = {}
const files = []
let timers = []
global.wx = {
  getStorageSync: k => (mem[k] === undefined ? '' : mem[k]),
  setStorageSync: (k, v) => { mem[k] = v },
  removeStorageSync: k => { delete mem[k] },
  getWindowInfo: () => ({ pixelRatio: 3 }),
  createSelectorQuery: () => { const q = { in: () => q, select: () => q, fields: () => q, exec: cb => cb([]) }; return q },
  showToast() {}, showModal(o) { if (o.success) o.success({ confirm: true }) },
  navigateTo() {}, navigateBack() {}, openLocation() {},
  getFileSystemManager() {
    return {
      saveFile(o) { files.push(o.filePath); if (o.success) o.success({ savedFilePath: o.filePath }) },
      unlinkSync(p) { const i = files.indexOf(p); if (i < 0) throw new Error('ENOENT'); files.splice(i, 1) },
      readdirSync() { return files.map(f => path.basename(f)) }
    }
  },
  getLocation(o) { o.success({ latitude: 22.5395, longitude: 113.9215, accuracy: 12 }) },
  env: { USER_DATA_PATH: '/tmp' },
  nextTick: fn => fn(),
  setInterval: (fn, ms) => { const t = setInterval(fn, ms); timers.push(t); return t },
  clearInterval: t => { const i = timers.indexOf(t); if (i >= 0) timers.splice(i, 1); clearInterval(t) }
}
let pageCfg = null
global.Page = cfg => { pageCfg = cfg }

const journey = require(path.join(ROOT, 'journey', 'index.js'))
const base = new Date('2026-12-08T10:00:00+08:00').getTime()
const DAY = 86400000

function mount(p) {
  require(p)
  const page = Object.assign({}, pageCfg)
  page.data = JSON.parse(JSON.stringify(pageCfg.data))
  page.__count = 0
  page.__max = 0
  page.setData = function (patch, cb) {
    const n = Buffer.byteLength(JSON.stringify(patch), 'utf8')
    page.__count++
    if (n > page.__max) page.__max = n
    Object.assign(this.data, patch)
    if (typeof cb === 'function') cb()
  }
  return page
}

console.log('=== 1. 打卡页计时器不读存储、每秒只推 3 个字段 ===')
journey.resetAll(base)
journey.restartJourney('lotr', base)
journey.syncSteps(120000, { now: base })
const walk = mount(path.join(ROOT, 'pages', 'walk', 'walk.js'))
walk.onLoad({ spotId: 'lotr-13' })
walk.refresh()
walk.onStart()
ok(walk.data.active === true, '进入计时态')

const realNow = Date.now
let fake = realNow()
Date.now = () => fake
const c0 = walk.__count
walk.__max = 0          // 只看 tick 的载荷，不含首屏渲染
for (let i = 0; i < 30; i++) { fake += 1000; walk.refresh(true) }
Date.now = realNow
ok(walk.__count - c0 === 30, '30 秒 30 次 setData（每秒一次）', (walk.__count - c0) + ' 次')
ok(walk.__max <= 200, '单次载荷 ≤ 200 字节', walk.__max + ' 字节')
ok(walk.data.elapsedText === '00:30', '计时走秒正确', walk.data.elapsedText)
ok(walk.data.canFinish === false, '时长不够时不能结束')
walk.onUnload()
ok(timers.length === 0, 'onUnload 后没有任何残留定时器', timers.length + ' 个')

console.log('\n=== 2. 照片文件：重拍覆盖，不堆积 ===')
const before = files.length
walk.data.spotId = 'lotr-13'
walk.persistPhoto('/tmp/a.jpg')
walk.persistPhoto('/tmp/b.jpg')
walk.persistPhoto('/tmp/c.jpg')
ok(files.length - before === 1, '连拍 3 次只留 1 个文件', files.slice(before).map(f => path.basename(f)).join(','))
ok(files[files.length - 1].indexOf('shot-lotr-13.jpg') >= 0, '文件名按任务固定', path.basename(files[files.length - 1]))

console.log('\n=== 3. 日志页分页：首屏只渲染 30 条 ===')
journey.restartJourney('xiyouji', base)
for (let d = 1; d <= 32; d++) journey.syncSteps(d * 10000, { now: base + d * DAY })
const logP = mount(path.join(ROOT, 'pages', 'log', 'log.js'))
logP.onShow()
ok(logP.data.matched > 30, '日志总数超过一页', logP.data.matched + ' 条')
ok(logP.data.entries.length === 30, '首屏只渲染 30 条', logP.data.entries.length + ' 条')
ok(logP.data.hasMore === true, '显示「加载更多」')
ok(logP.__max < 20 * 1024, '首屏单次载荷 < 20 KB', (logP.__max / 1024).toFixed(1) + ' KB')
const firstMax = logP.__max
const matched = logP.data.matched
logP.onMore()
ok(logP.data.entries.length === Math.min(60, matched), '加载更多 -> 追加到第二页', logP.data.entries.length + ' / ' + matched + ' 条')
for (let i = 60; i < matched; i += 30) logP.onMore()
ok(logP.data.entries.length === matched, '加载全部手记与旅程日志')
ok(logP.data.hasMore === false, '到底后隐藏「加载更多」')
ok(logP.__max > firstMax, '追加时载荷随之变大（符合预期）', (logP.__max / 1024).toFixed(1) + ' KB')

console.log('\n=== 4. 存储体积在合理范围 ===')
const stateBytes = Buffer.byteLength(JSON.stringify(journey._store.loadState()), 'utf8')
const logBytes = Buffer.byteLength(JSON.stringify(journey._store.loadLog()), 'utf8')
ok(stateBytes < 64 * 1024, 'state < 64 KB', (stateBytes / 1024).toFixed(1) + ' KB')
ok(logBytes < 1024 * 1024, 'log < 1 MB（单 key 上限）', (logBytes / 1024).toFixed(1) + ' KB')

console.log('\n=== 5. 日志条数封顶 ===')
ok(journey._store.loadLog().length <= journey.C.LOG_MAX, '日志不超过 LOG_MAX', journey._store.loadLog().length + ' / ' + journey.C.LOG_MAX)

console.log('\n' + (failed === 0 ? '稳定性回归通过 ✅' : failed + ' 项失败 ❌'))
process.exit(failed === 0 ? 0 : 1)
