// utils/progress-sync.js —— 进度云同步（防抖上传 + 启动拉取 + 冲突取更靠前的一份）
//
// 设计要点：
//   * 任何一次 store 变更（syncSteps / 完成任务 / 换背景 …）都会触发防抖上传，
//     不会每写一次存储就打一次云函数
//   * 启动时先拉云端：云端更靠前就采纳，本地更靠前就推上去
//   * 冲突（两端都改过）：比「累计计入步数」，大的赢；一样大则本地赢
//   * 云开发没开通 / 网络失败：全部静默降级，进度仍在本机，下次再补推
const journey = require('../journey/index')
const colorChallenge = require('../journey/color-challenge')
const trials = require('../journey/trials')
const cosmetics = require('../journey/cosmetics')
const archive = require('../journey/archive')
const { PROGRESS_FN } = require('./config')

const META_KEY = 'walkaholic_progress_meta_v1'
const DEBOUNCE_MS = 4000

let meta = null
let timer = null
let pushing = false
let retryOnce = false
let adoptHook = null
let initPromise = null

function readMeta() {
  try {
    const v = wx.getStorageSync(META_KEY)
    return v && typeof v === 'object' ? v : null
  } catch (e) {
    return null
  }
}

function ensureMeta() {
  if (meta) return meta
  meta = readMeta() || { revision: 0, savedAt: 0, lastSyncAt: 0, pending: false }
  return meta
}

function saveMeta() {
  try {
    wx.setStorageSync(META_KEY, ensureMeta())
  } catch (e) {
    // 写不进元数据不影响进度
  }
}

function hasCloud() {
  return require('./cloud-ready')()
}

function call(payload) {
  return new Promise(function (resolve, reject) {
    if (!hasCloud()) return reject({ code: 'NO_CLOUD', message: '没有云开发能力' })
    wx.cloud.callFunction({ name: PROGRESS_FN, data: payload }).then(function (res) {
      resolve((res && res.result) || {})
    }).catch(function (err) {
      reject(err || { code: 'CALL_FAIL', message: '云函数调用失败' })
    })
  })
}

/* ---------------------------- 上传 ---------------------------- */

// 任何存储变更都会调这里；防抖后真正上传
let changeId = 0
function markDirty() {
  // 体验模式的演示数据绝对不能传上去覆盖真实进度
  if (journey.isDemo && journey.isDemo()) return
  changeId++
  const m = ensureMeta()
  m.pending = true
  saveMeta()
  if (timer) clearTimeout(timer)
  timer = setTimeout(function () {
    timer = null
    flush()
  }, DEBOUNCE_MS)
}

function flush() {
  if (journey.isDemo && journey.isDemo()) return Promise.resolve({ ok: false, reason: 'demo' })
  if (pushing) return Promise.resolve({ ok: false, reason: 'busy' })
  const m = ensureMeta()
  if (!m.pending) return Promise.resolve({ ok: true, reason: 'clean' })
  if (!hasCloud()) return Promise.resolve({ ok: false, reason: 'no-cloud' })

  pushing = true
  retryOnce = false
  return Promise.resolve().then(pushOnce).then(function (r) {
    pushing = false
    return r
  }).catch(function (err) {
    pushing = false
    console.warn('[progress-sync] 上传失败：', (err && (err.message || err.code)) || err)
    return { ok: false, reason: (err && err.code) || 'fail' }
  })
}

function pushOnce() {
  if (journey.isDemo()) return {ok:false,reason:'demo'}
  const batch = changeId
  const m = ensureMeta()
  const payload = journey.exportState()
  if (!payload.state || !payload.state.journeys) return Promise.resolve({ ok: false, reason: 'missing-state' })

  // extras：色彩挑战 + 试炼，和旅程进度一起云存档
  let extras = null
  try {
    extras = {
      color: colorChallenge.exportState(),
      trial: trials.exportState(),
      cosmetic: cosmetics.exportState(),
      archive: archive.exportState()
    }
  } catch (e) {
    return {ok:false,reason:'extras-unavailable'}
  }

  return call({
    action: 'save',
    baseRevision: m.revision || 0,
    state: payload.state,
    log: payload.log,
    extras: extras
  }).then(function (r) {
    if (r && r.ok) {
      m.revision = Number(r.revision) || m.revision + 1
      m.savedAt = Number(r.savedAt) || Date.now()
      m.lastSyncAt = Date.now()
      m.pending = batch !== changeId
      saveMeta()
      if (m.pending) {
        if (!timer) timer=setTimeout(function(){timer=null;flush()},DEBOUNCE_MS)
        return {ok:false,reason:'newer-local-changes'}
      }
      return { ok: true, revision: m.revision }
    }

    if (journey.isDemo() || batch !== changeId) return {ok:false,reason:'local-changed'}
    if (r && r.code === 'CONFLICT') {
      const localScore = journey.progressScore()
      const remoteScore = journey.progressScore(r.state)

      // 云端更靠前 -> 采纳云端
      if (remoteScore > localScore) {
        if (!adopt(r)) return { ok: false, reason: 'archive-protected' }
        return { ok: true, adopted: true }
      }

      if (losesSteps(r.state, journey.exportState().state)) return { ok: false, reason: 'archive-protected' }
      // 本地更靠前（或持平）-> 以服务端 revision 为基线重推一次
      m.revision = Number(r.revision) || m.revision
      saveMeta()
      if (retryOnce) return { ok: false, reason: 'conflict-again' }
      retryOnce = true
      return pushOnce()
    }

    // 集合没建 / 没权限：保持 pending，下次再说
    console.warn('[progress-sync] 服务端返回：', r && (r.code || r.message))
    return { ok: false, reason: (r && r.code) || 'server' }
  })
}

/* ---------------------------- 下载 ---------------------------- */

// 加成进度不能替代真实步数。两端各有领先的旅途时保留两份，等人工核对。
function losesSteps(before, after) {
  const previous = (before && before.journeys) || {}
  const incoming = (after && after.journeys) || {}
  return Object.keys(previous).some(id => {
    const oldRaw = Number((previous[id] || {}).rawSteps || 0)
    const newRaw = Number((incoming[id] || {}).rawSteps || 0)
    return !Number.isFinite(newRaw) || newRaw < oldRaw
  })
}

function adopt(r) {
  if (losesSteps(journey.exportState().state, r.state)) return false
  const res = journey.importState({ state: r.state, log: r.log })
  if (!res.ok) {
    console.warn('[progress-sync] 存档导入被拒：', res.reason)
    return false
  }

  // 一起恢复色彩与试炼（失败不影响主进度）
  try {
    if (r.extras && r.extras.color) colorChallenge.importState(r.extras.color)
    if (r.extras && r.extras.trial) trials.importState(r.extras.trial)
    if (r.extras && r.extras.cosmetic) cosmetics.importState(r.extras.cosmetic)
    if (r.extras && r.extras.archive) archive.importState(r.extras.archive)
  } catch (e) {
    console.warn('[progress-sync] extras 恢复失败：', e)
  }
  const m = ensureMeta()
  m.revision = Number(r.revision) || 0
  m.savedAt = Number(r.savedAt) || 0
  m.lastSyncAt = Date.now()
  m.pending = false
  saveMeta()
  if (typeof adoptHook === 'function') {
    try { adoptHook() } catch (e) {}
  }
  return true
}

// 启动时调用：决定「采纳云端」还是「把本地推上去」
function pull() {
  if (journey.isDemo && journey.isDemo()) return Promise.resolve({ ok: false, reason: 'demo' })
  if (!hasCloud()) return Promise.resolve({ ok: false, reason: 'no-cloud' })

  const batch = changeId
  const revision = ensureMeta().revision
  return call({ action: 'load' }).then(function (r) {
    if (journey.isDemo() || pushing || batch !== changeId || revision !== ensureMeta().revision) return {ok:false,reason:'local-changed'}
    if (!r || !r.ok) {
      console.warn('[progress-sync] 拉取失败：', r && (r.code || r.message))
      return { ok: false, reason: (r && r.code) || 'load-fail' }
    }

    const m = ensureMeta()

    if (!r.found) {
      // 云端没有：本地有进度就推上去
      const localScore = journey.progressScore()
      if (localScore > 0) {
        m.pending = true
        saveMeta()
        return flush()
      }
      return { ok: true, reason: 'empty' }
    }

    const remoteRev = Number(r.revision) || 0
    const localScore = journey.progressScore()
    const remoteScore = journey.progressScore(r.state)

    // 云端更新，且不比本地落后 -> 采纳
    if (remoteRev > (m.revision || 0) && remoteScore >= localScore) {
      const okAdopt = adopt(r)
      return { ok: okAdopt, adopted: okAdopt, reason: okAdopt ? 'adopt' : 'bad-archive' }
    }

    if (losesSteps(r.state, journey.exportState().state)) return { ok: false, reason: 'archive-protected' }
    // 本地更靠前，或云端版本更旧 -> 推
    if (localScore > 0) {
      m.pending = true
      saveMeta()
      return flush()
    }
    return { ok: true, reason: 'nothing' }
  }).catch(function (err) {
    console.warn('[progress-sync] 拉取异常：', (err && (err.message || err.code)) || err)
    return { ok: false, reason: (err && err.code) || 'fail' }
  })
}

/* ---------------------------- 对外 ---------------------------- */

function init() {
  ensureMeta()
  if (!initPromise) {
    // 存储一变更就打标记，不用每个调用点手动写
    journey._store.onSave(markDirty)
    initPromise = pull()
  }
  return initPromise
}

// 启动时的「拉自己 openid 的云端存档」是否已经完成（成功/失败都算一次结束）
function whenReady() {
  return initPromise || Promise.resolve({ ok: false, reason: 'not-initialized' })
}

function status() {
  const m = ensureMeta()
  return {
    revision: m.revision || 0,
    savedAt: m.savedAt || 0,
    lastSyncAt: m.lastSyncAt || 0,
    pending: !!m.pending,
    hasCloud: hasCloud()
  }
}

// 手动触发一次（资料页的「立即同步」）
function syncNow() {
  if (journey.isDemo && journey.isDemo()) return Promise.resolve({ ok: false, reason: 'demo' })
  const m = ensureMeta()
  m.pending = true
  saveMeta()
  if (timer) {
    clearTimeout(timer)
    timer = null
  }
  return flush()
}

// 云端存档被采纳时的回调（用来让当前页面重新读一次数据）
function onAdopt(fn) {
  adoptHook = typeof fn === 'function' ? fn : null
}

module.exports = {
  init: init,
  whenReady: whenReady,
  pull: pull,
  flush: flush,
  syncNow: syncNow,
  markDirty: markDirty,
  status: status,
  onAdopt: onAdopt
}



