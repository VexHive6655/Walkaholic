// utils/werun.js —— 取「当前今日累计步数」（行程打卡用）
//
// 硬件/软件限制：
//   * 微信运动只给当日累计，没有分钟级明细
//   * 数据有同步延迟，所以这里只负责「取一个数」，容差判断交给 journey/trip.js
//   * 每次取都要走云函数解密，比较贵 → 加 10 分钟缓存，出发/到达共用
const { GET_STEPS_FN } = require('./config')

const stepDay = require('./step-day')
const CACHE_KEY = 'walkaholic_steps_cache_v1'
const FRESH_MS = 10 * 60 * 1000

function readCache() {
  try {
    const v = wx.getStorageSync(CACHE_KEY)
    return v && typeof v === 'object' && typeof v.steps === 'number' ? v : null
  } catch (e) {
    return null
  }
}

function writeCache(steps) {
  try {
    wx.setStorageSync(CACHE_KEY, { steps: steps, at: Date.now() })
  } catch (e) {}
}

function wxp(api, options) {
  return new Promise(function (resolve, reject) {
    api(Object.assign({}, options, { success: resolve, fail: reject }))
  })
}

// 真正的云端拉取
function fetchFromCloud() {
  return wxp(wx.getWeRunData)
    .then(function (weRun) {
      // 与线上 getSteps 相同的协议：优先 CloudID（由微信在云端解出），附上加密兜底字段
      const payload = { encryptedData: weRun.encryptedData, iv: weRun.iv }
      if (weRun.cloudID) payload.weRunData = wx.cloud.CloudID(weRun.cloudID)
      return wx.cloud.callFunction({ name: GET_STEPS_FN, data: payload })
    })
    .then(function (res) {
      const r = (res && res.result) || {}
      if (!r.ok) {
        return { ok: false, reason: r.message || r.code || '同步失败' }
      }
      if (!stepDay.valid(r)) return {ok:false,reason:'日期或步数异常，请重新同步'}
      const steps = r.todaySteps
      writeCache(steps)
      return { ok: true, steps: steps, cached: false }
    })
    .catch(function (err) {
      const msg = (err && (err.errMsg || err.message)) || String(err)
      return { ok: false, reason: msg }
    })
}

// options.force = true 时忽略缓存
function currentSteps(options) {
  const force = !!(options && options.force)
  const value = readCache()
  const cache = value && stepDay.fresh(value.at,FRESH_MS) ? value : null

  if (!force && cache) {
    return Promise.resolve({ ok: true, steps: cache.steps, cached: true, at: cache.at })
  }

  if (!require('./cloud-ready')()) {
    if (cache) return Promise.resolve({ ok: true, steps: cache.steps, cached: true, at: cache.at })
    return Promise.resolve({ ok: false, reason: '云开发未就绪，读不到微信运动步数' })
  }

  return fetchFromCloud()
}

function cacheAge() {
  const c = readCache()
  return c ? Date.now() - c.at : -1
}

module.exports = {
  currentSteps: currentSteps,
  cacheAge: cacheAge,
  FRESH_MS: FRESH_MS
}
