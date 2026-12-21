// journey/archive.js —— 世界总结（一个世界走完后冻结一份可回看的档案）
//
// 时机：不是「时间到」，而是「这个世界的 30 天走完」，什么时候走完什么时候结束。
// 结束之后这个世界的支线仍可继续做（切回去就行），档案照旧保留。
//
// 四大维度：
//   1. 步数与行进足迹（累计 / 距离 / 日均 / 单日最高）
//   2. 任务完成记录（主线节点 / 支线 / 色彩进度 / 令牌消耗）
//   3. 景点与地标印记（奇幻节点 + 现实打卡地标，首次抵达时间）
//   4. 照片打卡精选（色彩照片 + 打卡照，按色系归组）
//
// 存储：walkaholic_archive_v1，按世界各存一份，切世界不影响，随时可查。
const journey = require('./index')
const themes = require('./themes')
const tasksMod = require('./tasks')
const cc = require('./color-challenge')
const trials = require('./trials')
const cosmetics = require('./cosmetics')
const S = require('./spectrum')

const KEY = 'walkaholic_archive_v1'
const VERSION = 1

// 平均步幅（米），用于把步数折成距离
const STRIDE_M = 0.7

let demoMode = false
function setDemo(on) { demoMode = !!on }
function keyOf() { return demoMode ? KEY + '_demo' : KEY }

/* ---------------------------- 存储 ---------------------------- */

function load() {
  let raw = null
  try {
    raw = wx.getStorageSync(keyOf())
  } catch (e) {
    raw = null
  }
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.records)) {
    return { version: VERSION, records: [] }
  }
  if (Number(raw.version) !== VERSION) return { version: VERSION, records: [] }
  return raw
}

function save(state) {
  try {
    wx.setStorageSync(keyOf(), state)
  } catch (e) {}
  return state
}

function list() {
  return load().records.slice().sort(function (a, b) { return (b.completedAt || 0) - (a.completedAt || 0) })
}

function get(themeId) {
  const all = load().records
  for (let i = 0; i < all.length; i++) if (all[i].themeId === themeId) return all[i]
  return null
}

/* ---------------------------- 工具 ---------------------------- */

function fmtDate(ts) {
  const d = new Date(Number(ts) || Date.now())
  return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate())
}

function p2(n) { return n < 10 ? '0' + n : String(n) }

function fmtTime(ts) {
  const d = new Date(Number(ts) || Date.now())
  return p2(d.getHours()) + ':' + p2(d.getMinutes())
}

// 从日志里还原「每天走了多少」（daily 只存当天，日志有累积快照）
function buildDayLog(j, log) {
  // 优先用引擎记的按日流水（准确、不受日志裁剪影响）
  if (Array.isArray(j.dayLog) && j.dayLog.length) {
    return j.dayLog.map(function (x, i) {
      return { day: i + 1, date: x.date, credit: Number(x.credit) || 0 }
    })
  }

  const marks = {}
  ;(log || []).forEach(function (e) {
    if (!e || !e.meta || e.meta.themeId !== j.themeId) return
    if (e.type !== 'node' && e.type !== 'system') return
    const day = Number(e.meta.day) || 0
    const steps = Number(e.meta.steps)
    if (day > 0 && !isNaN(steps)) marks[day] = steps
  })

  const days = Object.keys(marks).map(Number).sort(function (a, b) { return a - b })
  const out = []
  let prev = 0
  days.forEach(function (d) {
    const cum = marks[d]
    out.push({ day: d, credit: Math.max(0, cum - prev) })
    prev = Math.max(prev, cum)
  })

  // 兜底：日志被裁剪时，用总步数 / 天数 平摊
  if (!out.length) {
    const total = Number(j.creditSteps) || 0
    const n = Math.max(1, Number(j.day) || 1)
    for (let i = 1; i <= n; i++) out.push({ day: i, credit: Math.round(total / n) })
  }
  return out
}

/* ---------------------------- 冻结 ---------------------------- */

function freeze(themeId, now) {
  const t = Number(now) || Date.now()
  const root = journey.exportState().state
  const j = root.journeys && root.journeys[themeId]
  if (!j) return { ok: false, reason: '没有这个世界的数据' }
  if (!j.completedAt) return { ok: false, reason: '这个世界还没走完' }

  const meta = (themes.META && themes.META[themeId]) || { name: themeId, en: '' }
  const log = require('./store').loadLog()
  const dayLog = buildDayLog(j, log)

  const total = Number(j.creditSteps) || 0
  const days = Math.max(1, (Number(j.day) || 1))
  let best = { day: 0, credit: 0 }
  dayLog.forEach(function (d) { if (d.credit > best.credit) best = d })

  // 任务 / 支线
  const myQuestIds = tasksMod.TASKS.filter(function (x) { return x.themeId === themeId }).map(function (x) { return x.id })
  const doneQuestIds = Object.keys(j.tasks || {}).filter(function (id) { return myQuestIds.indexOf(id) >= 0 })
  const quests = doneQuestIds.map(function (id) {
    const task = tasksMod.byId(id)
    const rec = j.tasks[id]
    return {
      id: id,
      title: task ? task.title : id,
      subtitle: task ? task.subtitle : '',
      spot: task ? task.spot : '',
      doneAt: rec ? rec.doneAt : 0,
      dateText: rec ? fmtDate(rec.doneAt) : '',
      photo: rec ? rec.photo : '',
      rewards: rec && rec.souvenir ? ['拍照纪念章'] : (task ? task.rewards || [] : []).map(function (r) {
        if (r.kind === 'companion') return r.companion.name
        if (r.kind === 'item') return r.item.name
        return ''
      }).filter(Boolean)
    }
  }).sort(function (a, b) { return a.doneAt - b.doneAt })

  // 景点
  const landmarks = Object.keys(j.landmarks || {}).map(function (id) {
    const rec = j.landmarks[id]
    const spotMeta = (journey.listSpots && journey.listSpots(themeId) || []).filter(function (s) { return s.id === id })[0]
    return {
      id: id,
      name: spotMeta ? spotMeta.name : id,
      day: spotMeta ? spotMeta.day : 0,
      at: rec ? rec.at : 0,
      dateText: rec ? fmtDate(rec.at) : ''
    }
  }).sort(function (a, b) { return a.at - b.at })

  // 色彩 & 照片
  const colorState = cc.list(t)
  const rounds = colorState.map(function (c) {
    return {
      colorId: c.id,
      colorName: c.name,
      hex: c.hex,
      count: c.count,
      done: !!c.done
    }
  })
  const photos = []
  // 色彩照片
  try {
    const raw = wx.getStorageSync('walkaholic_color_v1')
    const roundsMap = (raw && raw.rounds) || {}
    Object.keys(roundsMap).forEach(function (k) {
      const r = roundsMap[k]
      const cid = Number(String(k).split('-')[1])
      const sp = S.byId(cid)
      ;(r.photos || []).forEach(function (p) {
        photos.push({ path: p.path, kind: 'color', label: sp ? sp.name : '色彩', colorName: sp ? sp.name : '', at: p.at || 0 })
      })
    })
  } catch (e) {}

  quests.forEach(function (q) {
    if (q.photo) photos.push({ path: q.photo, kind: 'quest', label: q.title, colorName: '', at: q.doneAt })
  })
  photos.sort(function (a, b) { return (a.at || 0) - (b.at || 0) })

  const cosState = cosmetics.snapshot()

  const record = {
    id: 'arc-' + themeId + '-' + (j.completedAt || t),
    themeId: themeId,
    themeName: meta.name,
    themeEn: meta.en || '',
    color: meta.color || '#d4af37',
    startedAt: j.startedAt || 0,
    completedAt: j.completedAt || t,
    startText: fmtDate(j.startedAt || t),
    endText: fmtDate(j.completedAt || t),
    days: days,

    steps: {
      total: total,
      distanceKm: Math.round(total * STRIDE_M / 100) / 10,
      avgDaily: Math.round(total / days),
      best: { day: best.day, credit: best.credit, dateText: best.day ? ('第 ' + best.day + ' 天') : '' }
    },
    timeline: dayLog,

    quests: { done: quests.length, total: myQuestIds.length, list: quests },
    landmarks: { done: landmarks.length, list: landmarks },
    color: {
      colorsDone: rounds.filter(function (r) { return r.done }).length,
      shots: photos.filter(function (p) { return p.kind === 'color' }).length,
      rounds: rounds
    },
    tokensUsed: 0,
    photoCount: photos.length,
    photos: photos
  }

  // 亮点
  record.highlights = buildHighlights(record, j, log)

  // 写入（同世界覆盖）
  const state = load()
  state.records = state.records.filter(function (r) { return r.themeId !== themeId })
  state.records.push(record)
  save(state)

  return { ok: true, record: record }
}

/* ---------------------------- 亮点 ---------------------------- */

function buildHighlights(record, j, log) {
  const out = []

  out.push({
    at: record.startedAt,
    kind: 'start',
    title: '踏上《' + record.themeName + '》',
    desc: '第 1 天 · 从起点出发',
    steps: 0,
    photo: ''
  })

  // 单日最高
  if (record.steps.best && record.steps.best.credit > 0) {
    out.push({
      at: 0,
      kind: 'best',
      title: '单日最高 ' + record.steps.best.credit.toLocaleString() + ' 步',
      desc: record.steps.best.dateText || '',
      steps: record.steps.best.credit,
      photo: ''
    })
  }

  // 景点
  record.landmarks.list.forEach(function (l) {
    out.push({
      at: l.at,
      kind: 'landmark',
      title: '抵达 · ' + l.name,
      desc: l.dateText + (l.day ? ' · 第 ' + l.day + ' 天解锁' : ''),
      steps: 0,
      photo: ''
    })
  })

  // 支线 / 同伴 / 装备
  record.quests.list.forEach(function (q) {
    out.push({
      at: q.doneAt,
      kind: 'quest',
      title: '完成 · ' + q.title,
      desc: q.spot + (q.rewards.length ? ' · 获得 ' + q.rewards.join('、') : ''),
      steps: 0,
      photo: q.photo
    })
  })

  // 色彩满格
  record.color.rounds.forEach(function (r) {
    if (!r.done) return
    const photo = (record.photos || []).filter(function (p) { return p.colorName === r.colorName })[0]
    out.push({
      at: 0,
      kind: 'color',
      title: '点亮「' + r.colorName + '」',
      desc: '集满 9 张同色系照片',
      steps: 0,
      photo: photo ? photo.path : ''
    })
  })

  out.push({
    at: record.completedAt,
    kind: 'end',
    title: '《' + record.themeName + '》世界完成',
    desc: '共 ' + record.steps.total.toLocaleString() + ' 步 · ' + record.steps.distanceKm + ' km',
    steps: record.steps.total,
    photo: ''
  })

  // 补上时间文本
  out.forEach(function (h) {
    h.dateText = h.at ? (fmtDate(h.at) + ' ' + fmtTime(h.at)) : ''
  })

  return out.sort(function (a, b) {
    const x = a.at || 0
    const y = b.at || 0
    if (x && y) return x - y
    return 0
  })
}

/* ---------------------------- 自动归档 ---------------------------- */

// 把所有「已走完但还没归档」的世界补一份
function ensureAll(now) {
  const root = journey.exportState().state
  const list_ = []
  Object.keys(root.journeys || {}).forEach(function (id) {
    const j = root.journeys[id]
    if (!j || !j.completedAt) return
    if (get(id)) return
    const r = freeze(id, now)
    if (r.ok) list_.push(r.record)
  })
  return list_
}

function resetAll() {
  save({ version: VERSION, records: [] })
  return { ok: true }
}

module.exports = {
  KEY: KEY,
  setDemo: setDemo,
  keyOf: keyOf,
  list: list,
  get: get,
  freeze: freeze,
  ensureAll: ensureAll,
  resetAll: resetAll,
  exportState: function () { return { data: load() } },
  importState: function (payload) {
    const d = payload && payload.data
    if (!d || !Array.isArray(d.records)) return { ok: false, reason: '总结存档格式不对' }
    save(d)
    return { ok: true }
  }
}



