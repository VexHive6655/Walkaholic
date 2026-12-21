#!/usr/bin/env node
// 进度云存档：上传 / 拉取 / 换设备恢复 / 冲突处理
//   node scripts/progress-sim.js
const path = require('path')
const ROOT = path.resolve(__dirname, '..', 'miniprogram')
let failed = 0
const ok = (c, m, e) => { console.log((c ? '  ✅ ' : '  ❌ ') + m + (e ? '  ' + e : '')); if (!c) failed++ }
const clone = o => JSON.parse(JSON.stringify(o))

/* ---------- 假的云端（带乐观并发） ---------- */
const cloud = { doc: null, calls: 0 }

function fakeCallFunction(o) {
  cloud.calls++
  const d = o.data || {}
  if (d.action === 'load') {
    if (!cloud.doc) return Promise.resolve({ result: { ok: true, found: false, serverTime: Date.now() } })
    return Promise.resolve({
      result: {
        ok: true, found: true, revision: cloud.doc.revision, savedAt: cloud.doc.savedAt,
        state: clone(cloud.doc.state), log: clone(cloud.doc.log), extras: cloud.doc.extras ? clone(cloud.doc.extras) : null, serverTime: Date.now()
      }
    })
  }
  if (d.action === 'save') {
    const baseRev = Number(d.baseRevision) || 0
    const cur = cloud.doc ? cloud.doc.revision : 0
    if (cloud.doc && baseRev < cur) {
      return Promise.resolve({
        result: {
          ok: false, code: 'CONFLICT', revision: cur, savedAt: cloud.doc.savedAt,
          state: clone(cloud.doc.state), log: clone(cloud.doc.log), extras: cloud.doc.extras ? clone(cloud.doc.extras) : null, serverTime: Date.now()
        }
      })
    }
    cloud.doc = { revision: cur + 1, savedAt: Date.now(), state: clone(d.state), log: clone(d.log), extras: d.extras ? clone(d.extras) : null }
    return Promise.resolve({ result: { ok: true, revision: cur + 1, savedAt: cloud.doc.savedAt, serverTime: Date.now() } })
  }
  return Promise.resolve({ result: { ok: false, code: 'BAD_ACTION' } })
}

/* ---------- 假的小程序环境 ---------- */
const mem = {}
global.wx = {
  getStorageSync: k => (mem[k] === undefined ? '' : mem[k]),
  setStorageSync: (k, v) => { mem[k] = v },
  removeStorageSync: k => { delete mem[k] },
  getWindowInfo: () => ({ pixelRatio: 3 }),
  createSelectorQuery: () => { const q = { in: () => q, select: () => q, fields: () => q, exec: cb => cb([]) }; return q },
  showToast() {}, showModal() {}, navigateTo() {}, navigateBack() {}, openLocation() {},
  getFileSystemManager() { return { saveFile(o) { o.fail && o.fail({}) } } },
  env: { USER_DATA_PATH: '/tmp' },
  cloud: { callFunction: fakeCallFunction }
}
global.Page = cfg => { global.__page = cfg }

const journey = require(path.join(ROOT, 'journey', 'index.js'))
const C = journey.C
const base = new Date('2026-12-08T10:00:00+08:00').getTime()
const wait = ms => new Promise(r => setTimeout(r, ms))

// 一台「设备」：独立本地存储 + 独立的同步模块实例（meta 也清空）
function device(seed) {
  const local = Object.assign({}, seed || {})
  journey._store.setAdapter({
    get: k => (local[k] === undefined ? '' : local[k]),
    set: (k, v) => { local[k] = v },
    remove: k => { delete local[k] }
  })
  delete mem['walkaholic_progress_meta_v1']
  delete require.cache[require.resolve(path.join(ROOT, 'utils', 'progress-sync.js'))]
  const sync = require(path.join(ROOT, 'utils', 'progress-sync.js'))
  return { sync: sync, local: local }
}

const dump = d => ({ [C.STATE_KEY]: clone(d.local[C.STATE_KEY]), [C.LOG_KEY]: clone(d.local[C.LOG_KEY] || []) })

Promise.resolve()
  .then(function () {
    console.log('=== 1. A：本地有进度，云端为空 -> 自动建档上传 ===')
    const A = device()
    journey.resetAll(base)
    journey.syncSteps(45000, { now: base })
    ok(journey.progressScore() === 45000, 'A 本地 45000')

    return A.sync.init().then(function () {
      ok(cloud.doc && cloud.doc.revision === 1, '云端建档 · 版本 1')
      ok(journey.progressScore(cloud.doc.state) === 45000, '云端存的是 A 的进度')

      console.log('\n=== 2. B：新手机，本地为空 -> 拉回进度 ===')
      const B = device()
      ok(journey.progressScore() === 0, 'B 起初是空的')
      return B.sync.init().then(function (r) {
        ok(r.adopted === true, '采纳云端存档')
        ok(journey.progressScore() === 45000, '恢复出 45000 步')
        ok(journey.snapshot(base).progress.day === 5, '天数恢复到第 5 天')
        return { B: B, A: dump(A) }
      })
    })
  })

  .then(function (ctx) {
    console.log('\n=== 3. B 走到 80000 并上传 ===')
    journey.syncSteps(80000, { now: base })
    return ctx.B.sync.flush().then(function (r) {
      ok(r.ok === true, 'B 上传成功')
      ok(cloud.doc.revision === 2, '云端版本 2')
      ok(journey.progressScore(cloud.doc.state) === 80000, '云端 80000')
      return { A: ctx.A, B: ctx.B, bDump: dump(ctx.B) }
    })
  })

  .then(function (ctx) {
    console.log('\n=== 4. C：拿着 80000 走到 90000，但用旧基线推送 -> 本地更靠前，重推胜出 ===')
    const Cdev = device(ctx.bDump)
    ok(journey.progressScore() === 80000, 'C 起始 80000')
    journey.syncSteps(90000, { now: base })
    ok(journey.progressScore() === 90000, 'C 现在 90000')

    return Cdev.sync.flush().then(function (r) {
      ok(r.ok === true, 'C 推送完成（冲突后重推）')
      ok(cloud.doc.revision === 3, '云端版本 3')
      ok(journey.progressScore(cloud.doc.state) === 90000, '云端被更新为 90000')

      console.log('\n=== 5. A 拿着很旧的 45000 推送 -> 云端更靠前，自动采纳 ===')
      const A2 = device(ctx.A)
      ok(journey.progressScore() === 45000, 'A2 本地还是 45000')
      A2.sync.markDirty()   // 有改动待上传，flush 才会真的推
      return A2.sync.flush().then(function (r2) {
        ok(r2.ok === true && r2.adopted === true, '采纳了云端，没有覆盖')
        ok(journey.progressScore() === 90000, 'A 追平到 90000', journey.progressScore())
        ok(cloud.doc.revision === 3, '云端版本没被旧的覆盖', 'rev ' + cloud.doc.revision)

        console.log('\n=== 6. 换设备恢复（清缓存后重装）===')
        const N = device()
        return N.sync.init().then(function (r3) {
          ok(r3.adopted === true, '新设备采纳云端')
          ok(journey.progressScore() === 90000, '恢复出 90000', journey.progressScore())
          ok(journey.snapshot(base).progress.day === 10, '天数恢复到第 10 天')
        })
      })
    })
  })

  .then(function () {
    console.log('\n=== 7. 防抖：连续改动只上传一次 ===')
    cloud.doc = null
    cloud.calls = 0
    const D = device()
    journey.resetAll(base)
    journey.syncSteps(10000, { now: base })
    journey.syncSteps(20000, { now: base })
    journey.syncSteps(30000, { now: base })
    return wait(60).then(function () {
      ok(cloud.calls === 0, '防抖窗口内没有请求', cloud.calls + ' 次')
      return D.sync.flush()
    }).then(function () {
      ok(cloud.calls >= 1, 'flush 后上传', cloud.calls + ' 次')
      ok(journey.progressScore(cloud.doc.state) === 30000, '传的是最新值 30000')
    })
  })

  .then(function () {
    console.log('\n=== 8. 版本不兼容的存档要拒绝 ===')
    const bad = journey.importState({ state: { version: 99, active: 'lotr', journeys: {} }, log: [] })
    ok(bad.ok === false, '版本不符被拒', bad.reason)
    const empty = journey.importState({ state: null })
    ok(empty.ok === false, '空存档被拒', empty.reason)
    ok(journey.importState(journey.exportState()).ok === true, '自己导出的能导回')

    console.log('\n=== 9. 云开发不可用时静默降级 ===')
    const E = device()
    delete global.wx.cloud
    return E.sync.pull().then(function (r) {
      ok(r.ok === false && r.reason === 'no-cloud', '返回 no-cloud 不抛错', r.reason)
      journey.syncSteps(5000, { now: base })
      ok(journey.progressScore() === 5000, '本地进度照常写', journey.progressScore())

      console.log('\n' + (failed === 0 ? '进度云存档全链路通过 ✅' : failed + ' 项失败 ❌'))
      process.exit(failed === 0 ? 0 : 1)
    })
  })
  .catch(function (err) {
    console.error(err)
    process.exit(1)
  })


