// journey/walk.js —— 景点解锁任务：计时散步 + 拍照打卡
//
// 规则（当前是本地校验，理由见 docs）：
//   1. 有 task 的背景景点不再"到天数自动解锁"，必须走完计时 + 拍照
//   2. 计时用时间戳差，切后台不影响（回来照样算对）
//   3. 时间窗（若配置）按本地时间判断
//   4. 照片来自相机（页面上强制 sourceType:['camera']），自用不做内容审核
const spots = require('./spots')
const log = require('./log')
const engine = require('./engine')

const MINUTE = 60 * 1000

function nowOf(now) {
  return Number(now) || Date.now()
}

function pad(n) {
  return n < 10 ? '0' + n : '' + n
}

// 本地 HH:MM
function hhmm(ts) {
  const d = new Date(ts)
  return pad(d.getHours()) + ':' + pad(d.getMinutes())
}

function toMinutes(hhmmStr) {
  const p = String(hhmmStr || '0:0').split(':')
  return (Number(p[0]) || 0) * 60 + (Number(p[1]) || 0)
}

// 是否在时间窗内（支持跨零点）
function inWindow(win, ts) {
  if (!win || !win.from || !win.to) return true
  const d = new Date(ts)
  const cur = d.getHours() * 60 + d.getMinutes()
  const from = toMinutes(win.from)
  const to = toMinutes(win.to)
  return from <= to ? cur >= from && cur <= to : cur >= from || cur <= to
}

// 某个景点对应的任务定义
function taskOf(themeId, spotId) {
  const sp = spots.byId(themeId, spotId)
  return sp && sp.task ? Object.assign({}, sp.task, { spotId: sp.id, spotName: sp.name }) : null
}

// 当前正在进行的任务状态（给页面渲染用）
function status(journey, now) {
  const t = nowOf(now)
  const w = journey && journey.walk
  if (!w || !w.spotId) return { active: false }

  const sp = spots.byId(journey.themeId, w.spotId)
  const task = sp && sp.task
  if (!task) return { active: false }

  const elapsed = Math.max(0, t - (Number(w.startedAt) || t))
  const total = (Number(task.durationMin) || 0) * MINUTE
  const remain = Math.max(0, total - elapsed)
  const windowOk = true // 不设时段限制

  return {
    active: true,
    spotId: w.spotId,
    spotName: sp.name,
    task: task,
    startedAt: w.startedAt,
    startedText: hhmm(w.startedAt),
    elapsedMs: elapsed,
    elapsedText: mmss(elapsed),
    remainMs: remain,
    remainText: mmss(remain),
    durationOk: elapsed >= total,
    windowOk: windowOk,
    windowText: task.window ? task.window.from + '–' + task.window.to : '全天',
    photoPath: w.photoPath || '',
    stepsAtStart: Number(w.stepsAtStart) || 0,
    canFinish: elapsed >= total && windowOk
  }
}

function mmss(ms) {
  const total = Math.floor(ms / 1000)
  const m = Math.floor(total / 60)
  const s = total % 60
  return pad(m) + ':' + pad(s)
}

// 开始计时
function start(journey, spotId, now) {
  const t = nowOf(now)
  const sp = spots.byId(journey.themeId, spotId)

  if (!sp) return { ok: false, reason: '景点不存在' }
  if (!sp.task) return { ok: false, reason: '这个景点不需要做任务，到天数会自动解锁' }
  if (journey.landmarks && journey.landmarks[spotId]) return { ok: false, reason: '这个景点已经解锁了' }

  // 阶段任务：没走到那一天不能提前做
  const day = engine.unlockedDay(journey.creditSteps)
  if (sp.day > day) return { ok: false, reason: '还没到第 ' + sp.day + ' 天（当前第 ' + day + ' 天）' }

  if (journey.walk && journey.walk.spotId) return { ok: false, reason: '已经有一个任务在计时中' }

  journey.walk = {
    spotId: spotId,
    startedAt: t,
    stepsAtStart: (journey.daily && Number(journey.daily.raw)) || 0,
    photoPath: ''
  }
  return { ok: true, status: status(journey, t) }
}

// 记录照片（先拍照后计时也能用，只要提交时满足条件）
function attachPhoto(journey, photoPath) {
  if (!journey.walk || !journey.walk.spotId) return { ok: false, reason: '还没有开始任务' }
  journey.walk.photoPath = photoPath || ''
  return { ok: true }
}

// 提交：校验时长 + 时间窗 + 照片
function finish(journey, now, opts) {
  const t = nowOf(now)
  const o = opts || {}
  const st = status(journey, t)

  if (!st.active) return { ok: false, reason: '没有进行中的任务' }

  const task = st.task
  if (!st.durationOk) {
    const left = Math.ceil((task.durationMin * MINUTE - st.elapsedMs) / MINUTE)
    return { ok: false, reason: '还差约 ' + left + ' 分钟' }
  }
  // 不设时段限制：走满时长、拍完照就能提交

  const photo = o.photoPath || st.photoPath || ''
  if (task.photo && task.photo.required && !photo) {
    return { ok: false, reason: '还没有拍照' }
  }

  const sp = spots.byId(journey.themeId, st.spotId)
  journey.landmarks = journey.landmarks || {}
  journey.landmarks[st.spotId] = {
    at: t,
    by: 'walk',
    photo: photo,
    durationMin: task.durationMin,
    startedAt: st.startedAt,
    elapsedMs: st.elapsedMs
  }

  const entry = log.make(
    'landmark',
    {
      title: '解锁景点 · ' + sp.name,
      text: '走满 ' + task.durationMin + ' 分钟并完成拍照打卡。' + (photo ? '' : '（无照片）'),
      meta: {
        landmarkId: sp.id,
        index: sp.index,
        by: 'walk',
        durationMin: task.durationMin,
        photo: photo
      }
    },
    t
  )

  const done = {
    spotId: st.spotId,
    spotName: sp.name,
    durationMin: task.durationMin,
    elapsedMs: st.elapsedMs,
    photo: photo,
    entry: entry
  }
  journey.walk = null
  return { ok: true, result: done, entry: entry }
}

// 放弃
function cancel(journey) {
  if (!journey.walk) return { ok: false, reason: '没有进行中的任务' }
  journey.walk = null
  return { ok: true }
}

// 当前主题下，所有"需要做任务才能解锁"的景点
// state: done(已解锁) / available(今天可做) / overdue(过期可补做) / locked(还没到天数)
function pending(themeId, journey) {
  const owned = (journey && journey.landmarks) || {}
  const day = engine.unlockedDay(journey.creditSteps)

  return spots.list(themeId)
    .filter(function (sp) { return sp.hasTask })
    .sort(function (a, b) { return a.day - b.day })
    .map(function (sp) {
      const unlocked = !!owned[sp.id]
      const late = day - sp.day
      let state = 'available'
      if (unlocked) state = 'done'
      else if (sp.day > day) state = 'locked'
      else if (late > 0) state = 'overdue'

      return {
        id: sp.id,
        name: sp.name,
        index: sp.index,
        day: sp.day,
        task: sp.task,
        unlocked: unlocked,
        unlockedAt: owned[sp.id] ? owned[sp.id].at : 0,
        by: owned[sp.id] ? owned[sp.id].by || 'day' : '',
        state: state,
        daysLate: state === 'overdue' ? late : 0,
        currentDay: day,
        canStart: state === 'available' || state === 'overdue'
      }
    })
}

module.exports = {
  MINUTE: MINUTE,
  taskOf: taskOf,
  status: status,
  start: start,
  attachPhoto: attachPhoto,
  finish: finish,
  cancel: cancel,
  pending: pending,
  inWindow: inWindow,
  mmss: mmss
}

