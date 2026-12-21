#!/usr/bin/env node
// 色彩 / 试炼 是否随云存档一起备份与恢复
//   node scripts/cloud-extras-sim.js
const path = require('path')
const ROOT = path.resolve(__dirname, '..', 'miniprogram')
let failed = 0
const ok = (c, m, e) => { console.log((c ? '  ✅ ' : '  ❌ ') + m + (e ? '  ' + e : '')); if (!c) failed++ }
const clone = o => JSON.parse(JSON.stringify(o))

const mem = {}
const cloud = { doc: null }

function fakeCall(o) {
  const d = o.data || {}
  if (d.action === 'load') {
    if (!cloud.doc) return Promise.resolve({ result: { ok: true, found: false } })
    return Promise.resolve({
      result: {
        ok: true, found: true, revision: cloud.doc.revision, savedAt: cloud.doc.savedAt,
        state: clone(cloud.doc.state), log: clone(cloud.doc.log),
        extras: cloud.doc.extras ? clone(cloud.doc.extras) : null
      }
    })
  }
  const baseRev = Number(d.baseRevision) || 0
  const cur = cloud.doc ? cloud.doc.revision : 0
  if (cloud.doc && baseRev < cur) {
    return Promise.resolve({
      result: {
        ok: false, code: 'CONFLICT', revision: cur,
        state: clone(cloud.doc.state), log: clone(cloud.doc.log),
        extras: cloud.doc.extras ? clone(cloud.doc.extras) : null
      }
    })
  }
  cloud.doc = {
    revision: cur + 1, savedAt: Date.now(),
    state: clone(d.state), log: clone(d.log),
    extras: d.extras ? clone(d.extras) : null
  }
  return Promise.resolve({ result: { ok: true, revision: cur + 1, savedAt: cloud.doc.savedAt } })
}

global.wx = {
  getStorageSync: k => (mem[k] === undefined ? '' : mem[k]),
  setStorageSync: (k, v) => { mem[k] = v },
  removeStorageSync: k => { delete mem[k] },
  getWindowInfo: () => ({ pixelRatio: 3 }),
  createSelectorQuery: () => { const q = { in: () => q, select: () => q, fields: () => q, exec: cb => cb([]) }; return q },
  showToast() {}, showModal() {}, navigateTo() {}, navigateBack() {},
  getFileSystemManager() { return { saveFile(o) { o.fail && o.fail({}) } } },
  env: { USER_DATA_PATH: '/tmp' },
  cloud: { callFunction: fakeCall }
}

const journey = require(path.join(ROOT, 'journey', 'index.js'))
const cc = require(path.join(ROOT, 'journey', 'color-challenge.js'))
const tr = require(path.join(ROOT, 'journey', 'trials.js'))
const base = new Date('2026-12-10T10:00:00+08:00').getTime()

function freshStore() {
  const local = {}
  journey._store.setAdapter({
    get: k => (local[k] === undefined ? '' : local[k]),
    set: (k, v) => { local[k] = v },
    remove: k => { delete local[k] }
  })
  delete mem['walkaholic_progress_meta_v1']
  delete require.cache[require.resolve(path.join(ROOT, 'utils', 'progress-sync.js'))]
  return require(path.join(ROOT, 'utils', 'progress-sync.js'))
}

Promise.resolve()
  .then(function () {
    console.log('=== 1. 造数据：旅程 + 色彩 + 试炼 ===')
    const sync = freshStore()
    journey.resetAll(base)
    journey.syncSteps(60000, { now: base })

    cc.resetAll()
    tr.resetAll()
    for (let i = 0; i < 9; i++) cc.addPhoto({ path: '/tmp/c' + i + '.jpg', lum: 120 + i }, base + (Math.floor(i / 3) - 2) * 86400000)
    ok(cc.current(base, { todaySteps: 0 }).count === 9, '色彩 9 张（本轮完成）')

    // 12 月自动推荐银灰，上面 9 张已经点亮它 -> 12 月试炼应可完成
    const r0 = tr.complete(0, { photo: '/tmp/x.jpg', steps: 9999 }, base)
    ok(r0.ok === false, '没点亮的色系仍然锁定', r0.reason)

    const r2 = tr.complete(11, { photo: '/tmp/trial.jpg', steps: 9999 }, base)
    ok(r2.ok === true, '已点亮银灰 -> 12 月试炼可完成', r2.trial.name)

    console.log('\n=== 2. 上传（含 extras）===')
    sync.markDirty()
    return sync.flush()
  })
  .then(function (r) {
    ok(r && r.ok === true, '上传成功')
    ok(!!cloud.doc && !!cloud.doc.extras, '云端收到 extras')
    ok(!!cloud.doc.extras.color && !!cloud.doc.extras.color.data, 'extras 里有色彩存档')
    ok(!!cloud.doc.extras.trial && !!cloud.doc.extras.trial.data, 'extras 里有试炼存档')

    console.log('\n=== 3. 模拟换手机：本地全清，只留云端 ===')
    delete mem[cc.keyOf()]
    delete mem[tr.keyOf()]
    delete mem['walkaholic_journey_v1']
    delete mem['walkaholic_journey_log_v1']
    ok(cc.current(base, { todaySteps: 0 }).count === 0, '本机色彩已清空')
    ok(tr.stats(base).done === 0, '本机试炼已清空')

    const sync2 = freshStore()
    return sync2.pull()
  })
  .then(function (r) {
    ok(r && r.adopted === true, '采纳了云端存档')
    ok(cc.current(base, { todaySteps: 0 }).count === 9, '色彩照片恢复了 9 张', cc.current(base, { todaySteps: 0 }).count)
    ok(tr.stats(base).done === 1, '试炼完成记录恢复了 1 条', tr.stats(base).done)
    ok(journey.progressScore() > 0, '旅程进度也回来了', journey.progressScore())

    console.log('\n=== 4. 三个存储键仍然各自独立 ===')
    ok(cc.keyOf() === 'walkaholic_color_v1', '色彩键独立')
    ok(tr.keyOf() === 'walkaholic_trial_v1', '试炼键独立')
    ok(journey.C.STATE_KEY === 'walkaholic_journey_v1', '旅程键独立')

    console.log('\n' + (failed === 0 ? '云存档含色彩/试炼 ✅' : failed + ' 项失败 ❌'))
    process.exit(failed === 0 ? 0 : 1)
  })
  .catch(function (err) {
    console.error(err)
    process.exit(1)
  })

