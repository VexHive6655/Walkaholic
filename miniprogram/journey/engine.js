// journey/engine.js —— 纯函数层（不碰 wx、不碰存储，方便 Node 里直接跑仿真）
//
// 三条不变量：
//   1. 节点只看累计步数，day = floor(步数 / 10000) + 1，达不到阈值就不可能推进（天然不可跳关）
//   2. 步数只增不减（credit 单调），所以天数只增不减
//   3. 加成只作用于"计入旅程的步数"，不改写真实步数
const C = require('./constants')

const STEPS_PER_NODE = C.STEPS_PER_NODE
const TOTAL_NODES = C.TOTAL_NODES

// 第 day 天（1-based）解锁所需累计步数：Day1 = 0，Day2 = 10000，… Day30 = 290000
function requireStepsFor(day) {
  const d = Math.min(Math.max(1, Math.floor(day) || 1), TOTAL_NODES)
  return (d - 1) * STEPS_PER_NODE
}

// 累计步数 -> 已解锁到第几天（至少 Day1）
function unlockedDay(creditSteps) {
  const s = Math.max(0, Number(creditSteps) || 0)
  const day = Math.floor(s / STEPS_PER_NODE) + 1
  return Math.min(TOTAL_NODES, day)
}

// 核心：把累计步数翻译成进度快照
function progressOf(creditSteps) {
  const s = Math.max(0, Math.round(Number(creditSteps) || 0))
  const day = unlockedDay(s)
  const base = requireStepsFor(day)
  const intoNode = Math.max(0, s - base)
  const nextDay = day < TOTAL_NODES ? day + 1 : null
  const nextRequire = nextDay ? requireStepsFor(nextDay) : null

  return {
    steps: s,
    day: day,
    nextDay: nextDay,
    requireSteps: base, // 当前节点解锁所需
    nextRequireSteps: nextRequire, // 下一节点解锁所需
    intoNode: intoNode, // 当前节点内已走
    toNext: nextDay ? Math.max(0, nextRequire - s) : 0, // 距下一节点还差
    nodePercent: nextDay ? Math.min(100, Math.round((intoNode / STEPS_PER_NODE) * 100)) : 100,
    journeyPercent: Math.min(100, Math.round((s / C.JOURNEY_TOTAL_STEPS) * 100)),
    completed: s >= C.JOURNEY_TOTAL_STEPS
  }
}

// 是否允许推进到某一天（供外部做前置校验/UI 禁用）
function canAdvanceTo(creditSteps, day) {
  return Math.max(0, Number(creditSteps) || 0) >= requireStepsFor(day)
}

/* ============================ 加成计算 ============================ */

// 汇总当前生效的加速百分比：限时 buff + 常驻队友，封顶 MAX_SPEED_PERCENT
function speedPercent(state, now) {
  const t = Number(now) || Date.now()
  let total = 0
  const sources = []

  // 限时 buff
  const buffs = (state && state.buffs) || []
  for (let i = 0; i < buffs.length; i++) {
    const b = buffs[i]
    if (!b || b.kind !== C.BUFF_KINDS.SPEED) continue
    if (b.expiresAt && b.expiresAt <= t) continue
    total += Number(b.percent) || 0
    sources.push({ type: 'buff', id: b.id, label: b.label, percent: Number(b.percent) || 0, expiresAt: b.expiresAt })
  }

  // 队友常驻加成（被"请下场"的队友不提供加成）
  const companions = (state && state.companions) || {}
  const benched = (state && state.benched) || {}
  Object.keys(companions).forEach(function (id) {
    if (benched[id]) return
    const c = companions[id]
    const p = Number(c && c.bonusPercent) || 0
    if (!p) return
    total += p
    sources.push({ type: 'companion', id: id, label: c.name || id, percent: p, expiresAt: 0 })
  })

  // 装备的常驻加成
  const itemMeta = (state && state.itemMeta) || {}
  Object.keys(itemMeta).forEach(function (id) {
    const m = itemMeta[id]
    const p = Number(m && m.percent) || 0
    if (!p) return
    total += p
    sources.push({ type: 'item', id: id, label: (m && m.name) || id, percent: p, expiresAt: 0 })
  })

  const capped = Math.min(C.MAX_SPEED_PERCENT, Math.max(0, total))
  return {
    percent: capped,
    multiplier: 1 + capped,
    sources: sources,
    capped: capped < total
  }
}

// 真实步数 -> 计入旅程的步数
function creditSteps(rawSteps, multiplier) {
  const raw = Math.max(0, Math.round(Number(rawSteps) || 0))
  const m = Math.max(1, Number(multiplier) || 1)
  return Math.round(raw * m)
}

/* ============================ 日结 ============================ */

// 一天的步数增量（微信运动返回的是"今日累计"，覆盖式，所以要按天取增量）
// 返回 { state, delta, dayReset }
function accumulateDay(state, todaySteps, multiplier, dateStr) {
  const next = Object.assign({}, state)
  const today = Math.max(0, Math.round(Number(todaySteps) || 0))
  const m = Math.max(1, Number(multiplier) || 1)

  // 防御性拷贝：避免和入参共享 daily 对象
  next.daily = Object.assign({ date: '', raw: 0, credit: 0 }, next.daily || {})
  if (next.daily.date !== dateStr) {
    next.daily = { date: dateStr, raw: 0, credit: 0 }
  }

  const dayCredit = creditSteps(today, m)
  // 只取增量：步数回退（换手机/清缓存）不会让进度倒退
  const creditDelta = Math.max(0, dayCredit - next.daily.credit)
  const rawDelta = Math.max(0, today - next.daily.raw)

  next.daily.raw = Math.max(next.daily.raw, today)
  next.daily.credit = Math.max(next.daily.credit, dayCredit)

  next.creditSteps = (Number(next.creditSteps) || 0) + creditDelta
  next.rawSteps = (Number(next.rawSteps) || 0) + rawDelta

  // 按日流水（世界总结要用：日均、单日最高、时间轴）
  next.dayLog = Array.isArray(next.dayLog) ? next.dayLog : []
  const hit = next.dayLog.filter(function (x) { return x.date === dateStr })[0]
  if (hit) {
    hit.credit = Math.max(hit.credit || 0, next.daily.credit)
    hit.raw = Math.max(hit.raw || 0, next.daily.raw)
  } else {
    next.dayLog.push({ date: dateStr, credit: next.daily.credit, raw: next.daily.raw })
    if (next.dayLog.length > 60) next.dayLog.shift()
  }

  return { state: next, delta: creditDelta, rawDelta: rawDelta }
}

// 根据累计步数补齐"已解锁到第几天"，返回新状态 + 本次新解锁的天数列表
function refreshDay(state, creditSteps) {
  const next = Object.assign({}, state)
  const day = unlockedDay(creditSteps)
  const before = Math.max(1, Number(next.day) || 1)
  next.day = Math.max(before, day)

  const unlocked = []
  for (let d = before + 1; d <= next.day; d++) unlocked.push(d)
  return { state: next, unlocked: unlocked }
}

module.exports = {
  STEPS_PER_NODE: STEPS_PER_NODE,
  TOTAL_NODES: TOTAL_NODES,
  requireStepsFor: requireStepsFor,
  unlockedDay: unlockedDay,
  progressOf: progressOf,
  canAdvanceTo: canAdvanceTo,
  speedPercent: speedPercent,
  creditSteps: creditSteps,
  accumulateDay: accumulateDay,
  refreshDay: refreshDay
}
