#!/usr/bin/env node
// 多城市景点映射（T19）：深圳 / 北京 / 重庆
//   node scripts/cities-sim.js
// 验：城市选择与隔离存储、12 个支线地点与 16 个任务解析、试炼 0–10 覆盖、
//     首次进入默认深圳、改城市不改原数据、无定位权限 API。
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
  showToast(o) { global.__toast = o && o.title },
  showModal(o) { if (o.success) o.success({ confirm: true }) },
  navigateTo() {}, navigateBack() {},
  getFileSystemManager() { return { saveFile(o) { o.fail && o.fail({}) } } },
  env: { USER_DATA_PATH: '/tmp' }
}
global.Page = cfg => { global.__page = cfg }

const cities = require(path.join(ROOT, 'journey', 'cities.js'))
const tasksMod = require(path.join(ROOT, 'journey', 'tasks.js'))
const journey = require(path.join(ROOT, 'journey', 'index.js'))
const trialsMod = require(path.join(ROOT, 'journey', 'trials.js'))

const T0 = new Date('2026-12-22T10:00:00+08:00').getTime()
const CITY_IDS = ['shenzhen', 'beijing', 'chongqing']
const KEYS = Object.keys(tasksMod.SPOTS)

console.log('=== 1. 城市清单与默认值 ===')
ok(cities.list().map(function (c) { return c.id }).join(',') === CITY_IDS.join(','), '三个城市：深圳 / 北京 / 重庆')
ok(cities.nameOf('beijing') === '北京' && cities.nameOf('chongqing') === '重庆' && cities.nameOf('shenzhen') === '深圳', '城市名正确')
ok(cities.current() === 'shenzhen', '首次进入默认深圳')
ok(cities.exists('beijing') && !cities.exists('shanghai'), '未知城市被拒绝')

console.log('=== 2. 切换与持久化 ===')
ok(cities.setCurrent('beijing') === true && cities.current() === 'beijing', '切到北京且写入本地')
ok(cities.setCurrent('nope') === false && cities.current() === 'beijing', '非法城市不改变当前值')
ok(cities.indexOf('chongqing') === 2, '索引值正确（picker 用）')

console.log('=== 3. 12 个地点 key 在每城都有映射 ===')
KEYS.forEach(function (k) {
  CITY_IDS.forEach(function (id) {
    const s = cities.spotFor(id, k)
    if (!s) ok(false, '缺映射：' + id + ' / ' + k)
  })
})
ok(true, '12 个地点 × 3 城市 = ' + (KEYS.length * CITY_IDS.length) + ' 条映射齐全')
const bounds = {
  shenzhen: { lat: [22.4, 22.7], lng: [113.8, 114.3] },
  beijing: { lat: [39.8, 40.1], lng: [116.1, 116.6] },
  chongqing: { lat: [29.4, 29.9], lng: [106.3, 106.7] }
}
let badBox = []
CITY_IDS.forEach(function (id) {
  KEYS.forEach(function (k) {
    const s = cities.spotFor(id, k)
    const b = bounds[id]
    if (!(s && typeof s.lat === 'number' && typeof s.lng === 'number' &&
      s.lat >= b.lat[0] && s.lat <= b.lat[1] && s.lng >= b.lng[0] && s.lng <= b.lng[1])) badBox.push(id + '/' + k)
  })
})
ok(badBox.length === 0, '所有坐标都落在城市范围内', badBox.join(','))
let dupName = []
;['beijing', 'chongqing'].forEach(function (id) {
  const names = KEYS.map(function (k) { return cities.spotFor(id, k).name })
  if (new Set(names).size !== names.length) dupName.push(id + ' 有重名')
  if (names.some(function (n) { return n.indexOf('深圳') >= 0 })) dupName.push(id + ' 名称仍含深圳')
})
ok(dupName.length === 0, '北京 / 重庆 12 个地点不重名、不含深圳字样', dupName.join('；'))

console.log('=== 4. 支线按城市解析（全部 16 个任务 + 当前世界快照） ===')
CITY_IDS.forEach(function (id) {
  cities.setCurrent(id)
  const snap = journey.snapshot(T0)
  ok(snap.city && snap.city.id === id && snap.city.name === cities.nameOf(id) && snap.city.list.length === 3, id + '：snapshot.city 正确')
  const themeQuests = tasksMod.TASKS.filter(function (t) { return t.themeId === snap.themeId })
  ok(snap.quests.length === themeQuests.length, id + '：当前世界 ' + snap.themeId + ' 的支线数正确（' + snap.quests.length + '）')

  let badSpot = [], badTitle = [], badHint = [], badGroup = []
  tasksMod.TASKS.forEach(function (task) {
    const key = cities.spotKeyFor(task)
    const sp = cities.spotFor(id, key)
    if (!sp || !key) badSpot.push(task.id)
    if (id === 'shenzhen') {
      if (!sp || sp.name !== task.subtitle || sp.lat !== task.geo.latitude || sp.lng !== task.geo.longitude) badSpot.push(task.id + '(sz未保持)')
    } else if (sp && sp.name === task.subtitle) {
      badSpot.push(task.id + '(未替换)')
    }
    const wantTitle = cities.taskTitle(id, task.id)
    if (wantTitle && task.title === wantTitle) badTitle.push(task.id + '(原值?)')
  })
  snap.quests.forEach(function (q) {
    const task = tasksMod.byId(q.id)
    const sp = cities.spotFor(id, cities.spotKeyFor(task))
    if (!sp || q.spot !== sp.name || q.subtitle !== sp.name || !q.geo ||
      q.geo.latitude !== sp.lat || q.geo.longitude !== sp.lng || q.cityId !== id) badSpot.push(q.id + '(snapshot)')
    const wantTitle = cities.taskTitle(id, q.id)
    if (wantTitle && q.title !== wantTitle) badTitle.push(q.id)
    const wantHint = cities.taskHint(id, q.id)
    if (wantHint && (!q.photo || q.photo.hint !== wantHint)) badHint.push(q.id)
    if (q.group === 'szu') {
      const g = cities.groupText(id, 'szu')
      if (!g || q.groupText !== g) badGroup.push(q.id)
    }
  })
  // 标题 / 提示覆盖：对全部 16 个任务校验期望值（北京、重庆都有 3 个标题 + 16 个提示）
  if (id !== 'shenzhen') {
    tasksMod.TASKS.forEach(function (task) {
      const hint = cities.taskHint(id, task.id)
      if (!hint) badHint.push(task.id + '(缺提示)')
    })
    ;['ds-q5', 'lotr-q6', 'xyj-q5'].forEach(function (tid) {
      if (!cities.taskTitle(id, tid)) badTitle.push(tid + '(缺标题)')
    })
  }
  ok(badSpot.length === 0, id + '：16 个任务的 spot / subtitle / geo 都按城市解析', badSpot.join(','))
  ok(badTitle.length === 0, id + '：带深圳地名的标题已按城市覆盖', badTitle.join(','))
  ok(badHint.length === 0, id + '：拍照提示按城市覆盖齐全', badHint.join(','))
  ok(badGroup.length === 0, id + '：深大系列文案按城市（' + cities.groupText(id, 'szu') + '）', badGroup.join(','))
})

console.log('=== 5. 试炼 0–10 按城市覆盖、11 保持通用 ===')
CITY_IDS.forEach(function (id) {
  cities.setCurrent(id)
  const list = trialsMod.list(T0, { done: {} })
  ok(list.length === 12, id + '：12 个试炼')
  let bad = []
  list.forEach(function (t) {
    const origin = trialsMod.TRIALS.filter(function (x) { return x.id === t.id })[0]
    const ct = cities.trialFor(id, t.id)
    if (ct) {
      if (t.place !== ct.place || t.metro !== ct.metro || t.goal !== ct.goal || t.inspiration !== ct.inspiration) bad.push(String(t.id))
    } else if (t.place !== origin.place || t.metro !== origin.metro || t.goal !== origin.goal || t.inspiration !== origin.inspiration) {
      bad.push(String(t.id) + '(未保持原值)')
    }
  })
  ok(bad.length === 0, id + '：试炼地点 / 地铁 / 目标 / 灵感解析正确', bad.join(','))
  const last = list.filter(function (t) { return t.id === 11 })[0]
  ok(last && last.place.indexOf('任意') >= 0, id + '：第 12 个试炼保持通用描述')
})

console.log('=== 6. 体验模式不影响真实城市记录 ===')
cities.setCurrent('beijing')
cities.setDemo(true)
ok(cities.current() === 'shenzhen', '体验模式默认深圳（独立存储键）')
cities.setCurrent('chongqing')
ok(cities.current() === 'chongqing', '体验模式可切换')
cities.setDemo(false)
ok(cities.current() === 'beijing', '退出体验模式后恢复真实记录（北京）')

console.log('=== 7. 无定位权限 API / 数据未改 ===')
const src = ['journey/cities.js', 'pages/quest/quest.js', 'pages/trial/trial.js']
  .map(function (f) { return fs.readFileSync(path.join(ROOT, f), 'utf8') }).join('\n')
ok(!/getLocation|chooseLocation|onLocationChange|getFuzzyLocation|scope\.userLocation/.test(src), '新代码不调用任何定位权限 API')
ok(tasksMod.TASKS.filter(function (t) { return t.city === '深圳' }).length === 16, 'tasks.js 原数据仍为深圳（只读引用，未改）')
ok(tasksMod.SPOTS.bay.name === '深圳湾公园 · 日出剧场' && tasksMod.SPOTS.bay.lat === 22.479 &&
  tasksMod.SPOTS.wutong.name === '梧桐山 · 大梧桐顶' && tasksMod.TASKS.every(function (t) { return typeof t.subtitle === 'string' && t.subtitle.length > 0 }), 'tasks.js 原始地点文案 / 坐标未被改写')

console.log('\n' + (failed === 0 ? '多城市映射（深圳/北京/重庆）全链路通过 ✅' : failed + ' 项失败 ❌'))
process.exit(failed === 0 ? 0 : 1)
