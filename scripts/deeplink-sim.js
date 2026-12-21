#!/usr/bin/env node
// 体验版启动页参数（deep link）自检
//   node scripts/deeplink-sim.js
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
  navigateTo() {}, navigateBack() {}, openLocation() {},
  getFileSystemManager() { return { saveFile(o) { o.fail && o.fail({}) } } },
  getLocation(o) { o.success({ latitude: 22.5395, longitude: 113.9215, accuracy: 12 }) },
  env: { USER_DATA_PATH: '/tmp' },
  nextTick: fn => fn()
}
let pageCfg = null
global.Page = cfg => { pageCfg = cfg }

const journey = require(path.join(ROOT, 'journey', 'index.js'))
const base = new Date('2026-12-08T10:00:00+08:00').getTime()

journey.resetAll(base)
journey.restartJourney('lotr', base)
journey.syncSteps(120000, { now: base })   // 第 13 天

function mount(p) {
  delete require.cache[require.resolve(p)]
  require(p)
  const page = Object.assign({}, pageCfg)
  page.data = JSON.parse(JSON.stringify(pageCfg.data))
  page.setData = function (patch, cb) { Object.assign(this.data, patch); if (cb) cb() }
  return page
}

console.log('=== 1. 距离地图：?route= / ?cat= ===')
const mapP = mount(path.join(ROOT, 'pages', 'map', 'map.js'))
mapP.onLoad({ route: 'g318' })
mapP.onShow()
ok(mapP.data.catId === 'highway', 'route=g318 自动切到国道分类', mapP.data.catId)
ok(mapP.data.routeId === 'g318', '选中 G318', mapP.data.routeName)

const mapP2 = mount(path.join(ROOT, 'pages', 'map', 'map.js'))
mapP2.onLoad({ cat: 'mountain' })
mapP2.onShow()
ok(mapP2.data.catId === 'mountain', 'cat=mountain 生效', mapP2.data.routeName)

const mapP3 = mount(path.join(ROOT, 'pages', 'map', 'map.js'))
mapP3.onLoad({ cat: 'nonsense', route: 'nope' })
mapP3.onShow()
ok(mapP3.data.catId === 'world', '乱传参数时回落到默认分类', mapP3.data.catId)

console.log('\n=== 2. 景点图鉴：?id= ===')
const spotP = mount(path.join(ROOT, 'pages', 'spots', 'spots.js'))
spotP.onLoad({ id: 'lotr-13' })
spotP.onShow()
ok(spotP.data.detail && spotP.data.detail.id === 'lotr-13', '自动展开指定景点', spotP.data.detail ? spotP.data.detail.name : '无')

const spotP2 = mount(path.join(ROOT, 'pages', 'spots', 'spots.js'))
spotP2.onLoad({ id: '不存在的景点' })
spotP2.onShow()
ok(spotP2.data.detail === null, '找不到就正常显示列表，不崩')

console.log('\n=== 3. 日志：?type= ===')
const logP = mount(path.join(ROOT, 'pages', 'log', 'log.js'))
logP.onLoad({ type: 'node' })
logP.onShow()
ok(logP.data.active === 'node', 'type=node 生效', '当前筛选 ' + logP.data.active)
ok(logP.data.entries.length > 0 && logP.data.entries.every(e => e.type === 'node'), '只显示剧情类', logP.data.entries.length + ' 条')

const logP2 = mount(path.join(ROOT, 'pages', 'log', 'log.js'))
logP2.onLoad({ type: '乱写' })
logP2.onShow()
ok(logP2.data.active === '', '非法 type 被忽略')

console.log('\n=== 4. 支线任务：?task= ===')
const questP = mount(path.join(ROOT, 'pages', 'quest', 'quest.js'))
questP.onLoad({ task: 'lotr-q2' })
questP.onShow()
const focused = questP.data.quests.filter(q => q.focused)
ok(focused.length === 1 && focused[0].id === 'lotr-q2', '高亮指定支线', focused[0] ? focused[0].short : '无')

console.log('\n=== 5. 打卡页：?spotId=（已有）===')
const walkP = mount(path.join(ROOT, 'pages', 'walk', 'walk.js'))
walkP.onLoad({ spotId: 'lotr-13' })
walkP.refresh()
ok(walkP.data.spotId === 'lotr-13', '选中指定景点任务', walkP.data.spotName)

console.log('\n=== 6. 无参数页面不受影响 ===')
const profP = mount(path.join(ROOT, 'pages', 'profile', 'profile.js'))
profP.onShow()
ok(typeof profP.data.openid === 'string', '资料页无参数也正常')

console.log('\n' + (failed === 0 ? '启动页参数全部通过 ✅' : failed + ' 项失败 ❌'))
process.exit(failed === 0 ? 0 : 1)
