// journey/trip.js —— 行程打卡（出发 → 到达，用微信运动的前后差值结算）
//
// 这是本项目里「最能反映真实行走」的验证方式：
//   * 出发时记一次今日累计步数 startSteps
//   * 到达时再记一次 endSteps，差值就是这一程走的步数
//   * 微信运动有同步延迟，所以差值偏小时先挂「待结算」，过一段时间再重算
//
// 硬件/软件限制（设计依据）：
//   * wx.getWeRunData 只给「当日累计」，没有分钟级明细 → 只能算区间差值
//   * 数据有分钟级延迟 → 必须允许 pending 重算，否则会误判
//   * 没有后台定位权限 → 不做实时轨迹，只用时间戳 + 步数差值
//   * 微信运动 0 点重置 → 跨天要单独处理
const STORE_KEY = 'walkaholic_trip_v1'
const VERSION = 1

// 容差：差值达到门槛的 80% 就认（微信运动偶尔少算）
const PASS_RATIO = 0.8
// 低于门槛的 30% 视为「还没同步」，挂起等待重算
const PENDING_RATIO = 0.3
// 挂起后多久重算（毫秒）
const SETTLE_DELAY = 30 * 60 * 1000
// 最短时长：防止「出发」和「到达」连点
const MIN_MINUTES = 3

function nowMs(t) {
  return Number(t) || Date.now()
}

function dayOf(t) {
  const d = new Date(nowMs(t))
  return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate()
}

function blank() {
  return { version: VERSION, active: null, history: [] }
}

function load() {
  let raw = null
  try {
    raw = wx.getStorageSync(STORE_KEY)
  } catch (e) {
    raw = null
  }
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.history)) return blank()
  if (Number(raw.version) !== VERSION) return blank()
  return raw
}

function save(state) {
  try {
    wx.setStorageSync(STORE_KEY, state)
  } catch (e) {}
  return state
}

/* ---------------------------- 结算规则 ---------------------------- */

// 依据：时长、步数差值、跨天
function evaluate(trip, endSteps, now) {
  const t = nowMs(now)
  const durationMs = Math.max(0, t - trip.startAt)
  const durationMin = Math.round(durationMs / 60000)
  const crossDay = dayOf(trip.startAt) !== dayOf(t)

  // 跨天：微信运动 0 点重置，差值不可信
  if (crossDay) {
    return {
      status: 'failed',
      reason: '跨天了（微信运动 0 点重置），这一程没法算差值，请重新出发',
      durationMin: durationMin,
      deltaSteps: 0
    }
  }

  const delta = Math.max(0, Number(endSteps) - Number(trip.startSteps))

  if (durationMin < MIN_MINUTES) {
    return {
      status: 'failed',
      reason: '这一程只有 ' + durationMin + ' 分钟，太短了（至少 ' + MIN_MINUTES + ' 分钟）',
      durationMin: durationMin,
      deltaSteps: delta
    }
  }

  const need = Number(trip.minSteps) || 0
  const passAt = Math.ceil(need * PASS_RATIO)
  const pendingAt = Math.ceil(need * PENDING_RATIO)

  if (delta >= passAt) {
    return { status: 'done', durationMin: durationMin, deltaSteps: delta, need: need }
  }

  // 差值不够：可能是微信运动还没同步完
  if (delta >= pendingAt) {
    return {
      status: 'pending',
      reason: '步数还在同步中（差 ' + delta + ' / 需 ' + need + '）',
      durationMin: durationMin,
      deltaSteps: delta,
      need: need
    }
  }

  return {
    status: 'pending',
    reason: '微信运动可能还没更新（当前差 ' + delta + ' 步），过一会儿会自动重算',
    durationMin: durationMin,
    deltaSteps: delta,
    need: need
  }
}

/* ---------------------------- 对外 ---------------------------- */

// 出发
function start(payload) {
  const p = payload || {}
  const t = nowMs(p.now)
  const state = load()
  if (state.active) {
    return { ok: false, reason: '已经有一程在进行中', trip: state.active }
  }

  const trip = {
    id: 'trip' + t,
    taskId: p.taskId || '',        // 例如 'trial-11'
    title: p.title || '',
    startAt: t,
    startDate: dayOf(t),
    startSteps: Number(p.startSteps) || 0,
    startLoc: p.startLoc || null,
    minSteps: Number(p.minSteps) || 0,
    status: 'running'
  }
  state.active = trip
  save(state)
  return { ok: true, trip: trip }
}

// 到达：给定结束时的累计步数
function arrive(payload) {
  const p = payload || {}
  const t = nowMs(p.now)
  const state = load()
  const trip = state.active
  if (!trip || trip.status !== 'running') return { ok: false, reason: '没有进行中的行程' }

  const verdict = evaluate(trip, p.endSteps, t)
  const done = Object.assign({}, trip, verdict, {
    endAt: t,
    endSteps: Number(p.endSteps) || 0,
    endLoc: p.endLoc || null,
    photo: p.photo || '',
    settleAt: verdict.status === 'pending' ? t + SETTLE_DELAY : 0
  })

  if (verdict.status === 'running') done.status = 'pending'

  state.active = null
  state.history.unshift(done)
  if (state.history.length > 100) state.history.length = 100
  save(state)

  return { ok: true, trip: done, status: done.status }
}

// 待结算的行程到点重算（app.onShow 调）
function settlePending(stepReader, now) {
  const t = nowMs(now)
  const state = load()
  let changed = 0
  const results = []

  const targets = state.history.filter(function (x) {
    return x.status === 'pending' && x.settleAt && x.settleAt <= t
  })
  if (!targets.length) return Promise.resolve({ ok: true, changed: 0, results: [] })
  if (typeof stepReader !== 'function') return Promise.resolve({ ok: true, changed: 0, results: [] })

  return Promise.resolve(stepReader()).then(function (steps) {
    if (typeof steps !== 'number') return { ok: false, changed: 0, results: [] }

    targets.forEach(function (x) {
      const verdict = evaluate(x, steps, x.endAt || t)
      if (verdict.status === 'done') {
        x.status = 'done'
        x.deltaSteps = verdict.deltaSteps
        changed++
        results.push({ trip: x, status: 'done' })
      } else if (verdict.deltaSteps >= (x.minSteps || 0) * PENDING_RATIO) {
        // 还是不够：给一次更长的等待
        x.settleAt = t + SETTLE_DELAY
      } else {
        x.status = 'failed'
        x.reason = '步数没对上（' + verdict.deltaSteps + ' / 需 ' + x.minSteps + '）'
        changed++
        results.push({ trip: x, status: 'failed' })
      }
    })
    save(state)
    return { ok: true, changed: changed, results: results }
  })
}

function current() {
  const state = load()
  return state.active || null
}

function history(limit) {
  const state = load()
  return state.history.slice(0, Number(limit) || 20)
}

function abort() {
  const state = load()
  state.active = null
  save(state)
  return { ok: true }
}

function resetAll() {
  save(blank())
  return { ok: true }
}

module.exports = {
  KEY: STORE_KEY,
  PASS_RATIO: PASS_RATIO,
  PENDING_RATIO: PENDING_RATIO,
  MIN_MINUTES: MIN_MINUTES,
  SETTLE_DELAY: SETTLE_DELAY,
  evaluate: evaluate,
  start: start,
  arrive: arrive,
  settlePending: settlePending,
  current: current,
  history: history,
  abort: abort,
  resetAll: resetAll
}
