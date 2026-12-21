#!/usr/bin/env node
// 体验模式（?demo=1）：演示数据不能污染真实进度，也不能上传云端
//   node scripts/demo-sim.js
const path = require('path')
const ROOT = path.resolve(__dirname, '..', 'miniprogram')
let failed = 0
const ok = (c, m, e) => { console.log((c ? '  ✅ ' : '  ❌ ') + m + (e ? '  ' + e : '')); if (!c) failed++ }

const mem = {}
let cloudCalls = 0
global.wx = {
  getStorageSync: k => (mem[k] === undefined ? '' : mem[k]),
  setStorageSync: (k, v) => { mem[k] = v },
  removeStorageSync: k => { delete mem[k] },
  getWindowInfo: () => ({ pixelRatio: 3 }),
  createSelectorQuery: () => { const q = { in: () => q, select: () => q, fields: () => q, exec: cb => cb([]) }; return q },
  showToast() {}, showModal() {}, navigateTo() {}, navigateBack() {}, reLaunch() {}, openLocation() {},
  getFileSystemManager() { return { saveFile(o) { o.fail && o.fail({}) } } },
  getLocation(o) { o.success({ latitude: 22.5395, longitude: 113.9215, accuracy: 8 }) },
  env: { USER_DATA_PATH: '/tmp' },
  nextTick: fn => fn(),
  cloud: {
    callFunction() { cloudCalls++; return Promise.resolve({ result: { ok: true } }) },
    uploadFile() { return Promise.resolve({ fileID: 'x' }) }
  }
}
let pageCfg = null
global.Page = cfg => { pageCfg = cfg }

const journey = require(path.join(ROOT, 'journey', 'index.js'))
const C = journey.C
const sync = require(path.join(ROOT, 'utils', 'progress-sync.js'))
const base = new Date('2026-12-08T10:00:00+08:00').getTime()

console.log('=== 1. 先造一份真实进度 ===')
journey.resetAll(base)
journey.syncSteps(50000, { now: base })
ok(journey.progressScore() === 50000, '真实进度 50000', journey.progressScore())
const realRaw = JSON.stringify(mem[C.STATE_KEY])
ok(JSON.parse(realRaw).journeys.lotr.creditSteps === 50000 || JSON.parse(realRaw).journeys.death_stranding.creditSteps === 50000, '真实存档已落盘')

console.log('\n=== 2. 进入体验模式 ===')
journey.enterDemo()
ok(journey.isDemo() === true, '已在体验模式')
let snap = journey.snapshot(base)
ok(snap.progress.day === 19, '演示进度 · 第 19 天', '第 ' + snap.progress.day + ' 天')
ok(snap.creditSteps === 180000, '演示步数 180000', snap.creditSteps)
ok(snap.heroCount >= 3, '已解锁多个背景景点', 'heroCount=' + snap.heroCount)
ok(!!snap.companions['c-deadman'], '有队友：亡人')
ok(!!snap.items['i-exo'], '有装备：力量外骨骼')
ok(snap.quests.filter(q => q.done).length === 2, '完成 2 个支线', snap.quests.filter(q => q.done).length + ' 个')

console.log('\n=== 3. 真实进度一个字节都没动 ===')
ok(JSON.stringify(mem[C.STATE_KEY]) === realRaw, '真实存档内容完全一致')
const realDays = JSON.parse(realRaw).journeys.lotr.creditSteps
const realDs = JSON.parse(realRaw).journeys.death_stranding.creditSteps
ok(realDays === 50000 || realDs === 50000, '真实进度仍是 50000')

console.log('\n=== 4. 体验模式不上传云端 ===')
cloudCalls = 0
sync.markDirty()
return Promise.resolve()
  .then(() => sync.flush())
  .then(function (r) {
    ok(r && r.reason === 'demo', 'flush 被拦下', r && r.reason)
    ok(cloudCalls === 0, '一次云函数都没调用', cloudCalls + ' 次')
    return sync.syncNow()
  })
  .then(function (r) {
    ok(r && r.reason === 'demo', '手动同步也被拦下', r && r.reason)
    ok(cloudCalls === 0, '仍然没有云调用', cloudCalls + ' 次')

    console.log('\n=== 5. 重复进入不会叠加 ===')
    journey.enterDemo()
    ok(journey.snapshot(base).creditSteps === 180000, '还是 180000，没有重复播种', journey.snapshot(base).creditSteps)

    console.log('\n=== 6. 退出后回到真实进度 ===')
    journey.exitDemo()
    ok(journey.isDemo() === false, '已退出体验模式')
    snap = journey.snapshot(base)
    ok(snap.creditSteps === 50000, '真实进度回来了', snap.creditSteps)
    ok(!snap.companions['c-deadman'], '演示拿到的队友没留下')

    console.log('\n=== 7. 页面提示 ===')
    journey.enterDemo()
    require(path.join(ROOT, 'pages', 'index', 'index.js'))
    const ip = Object.assign({}, pageCfg)
    ip.data = JSON.parse(JSON.stringify(pageCfg.data))
    ip.setData = function (p, cb) { Object.assign(this.data, p); if (cb) cb() }
    ip.onShow()
    ok(ip.data.demo === true, '首页显示体验模式提示条')

    require(path.join(ROOT, 'pages', 'game', 'game.js'))
    const gp = Object.assign({}, pageCfg)
    gp.data = JSON.parse(JSON.stringify(pageCfg.data))
    gp.setData = function (p, cb) { Object.assign(this.data, p); if (cb) cb() }
    gp.onLoad(); gp.refresh()
    ok(gp.data.demo === true, '像素页也显示提示条')
    ok(gp.data.day === 19, '像素页展示的是演示进度', '第 ' + gp.data.day + ' 天')

    journey.exitDemo()
    console.log('\n' + (failed === 0 ? '体验模式全链路通过 ✅' : failed + ' 项失败 ❌'))
    process.exit(failed === 0 ? 0 : 1)
  })
  .catch(function (err) {
    console.error(err)
    process.exit(1)
  })


