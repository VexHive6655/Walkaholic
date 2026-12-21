// journey/color-challenge.js —— 月度色彩挑战（全局养成，独立于三部作品）
//
// 一轮 = 一个颜色 × 一个月（30 天），收 9 张同色系照片（最多 12 张）。
// 存储与旅程完全分开：walkaholic_color_v1，互不影响。
const S = require('./spectrum')
const notes = require('./field-notes')

const KEY = 'walkaholic_color_v1'
const VERSION = 1

// 体验模式用独立的键，避免演示照片写进真实色彩档案
let demoMode = false

function setDemo(on) {
  demoMode = !!on
}

function keyOf() {
  return demoMode ? KEY + '_demo' : KEY
}

function nowMs(t) {
  return Number(t) || Date.now()
}

function blank() {
  return { version: VERSION, activeId: null, rounds: {}, manualCount: 0 }
}

function load() {
  let raw = null
  try {
    raw = wx.getStorageSync(keyOf())
  } catch (e) {
    raw = null
  }
  if (!raw || typeof raw !== 'object' || !raw.rounds) return blank()
  if (Number(raw.version) !== VERSION) return blank()
  return raw
}

function save(state) {
  try {
    wx.setStorageSync(keyOf(), state)
  } catch (e) {
    return null
  }
  return state
}

function yearOf(t) {
  return new Date(nowMs(t)).getFullYear()
}

function roundKey(colorId, year) {
  return year + '-' + colorId
}

function todayStepsOf(ctx) {
  return Number((ctx && ctx.todaySteps) || 0)
}

// 激活条件判定（只做提示与界面门禁，真正拍照永远留一条降级通道）
function gateFor(color, now, todaySteps) {
  const g = color.gate || {}
  const d = new Date(nowMs(now))
  const hour = d.getHours()
  const steps = Number(todaySteps) || 0
  const reasons = []

  if (g.minSteps && steps < g.minSteps) {
    reasons.push('再走 ' + (g.minSteps - steps) + ' 步')
  }
  // 不设时段限制：任何时间都可以拍

  return {
    ok: reasons.length === 0,
    reasons: reasons,
    text: reasons.length ? reasons.join(' · ') : '条件已满足'
  }
}

function ensureRound(state, colorId, now) {
  const t = nowMs(now)
  const key = roundKey(colorId, yearOf(t))
  if (!state.rounds[key]) {
    state.rounds[key] = {
      colorId: colorId,
      year: yearOf(t),
      startedAt: t,
      dueAt: t + S.CYCLE_DAYS * 24 * 3600 * 1000,
      photos: [],
      completedAt: 0
    }
  }
  return state.rounds[key]
}

function ensureState(now) {
  const state = load()
  const t = nowMs(now)
  if (state.activeId == null) {
    const rec = S.recommendFor(t)
    state.activeId = rec.id
    save(state)
  }
  return state
}

// 当前挑战的完整视图（页面直接用）
function current(now, ctx) {
  const t = nowMs(now)
  const state = ensureState(t)
  const colorId = state.activeId == null ? S.recommendFor(t).id : state.activeId
  const color = S.byId(colorId) || S.SPECTRUM_12[0]
  const round = ensureRound(state, color.id, t)
  save(state)

  const count = round.photos.length
  const dueLeft = Math.max(0, Math.ceil((round.dueAt - t) / (24 * 3600 * 1000)))
  const gate = gateFor(color, t, todayStepsOf(ctx))

  return {
    color: color,
    quota: notes.quota(state, t),
    roundId: roundKey(color.id, round.year),
    photos: round.photos.slice(),
    count: count,
    target: S.TARGET_PHOTOS,
    max: S.MAX_PHOTOS,
    done: !!round.completedAt,
    completedAt: round.completedAt || 0,
    startedAt: round.startedAt,
    dueAt: round.dueAt,
    daysLeft: dueLeft,
    gate: gate,
    gateText: S.gateText(color)
  }
}

// 12 色总览（含本轮完成度）
function list(now) {
  const t = nowMs(now)
  const state = ensureState(t)
  return S.SPECTRUM_12.map(function (c) {
    const round = state.rounds[roundKey(c.id, yearOf(t))]
    const count = round ? round.photos.length : 0
    return {
      id: c.id,
      month: c.month,
      name: c.name,
      fullName: c.fullName,
      hex: c.hex,
      count: count,
      target: S.TARGET_PHOTOS,
      done: !!(round && round.completedAt),
      isActive: c.id === state.activeId
    }
  })
}

function select(colorId, now) {
  const t = nowMs(now)
  const color = S.byId(colorId)
  if (!color) return { ok: false, reason: '没有这个色系' }
  const state = ensureState(t)
  state.activeId = color.id
  ensureRound(state, color.id, t)
  save(state)
  return { ok: true, color: color }
}

function addPhoto(item, now, ctx) {
  const t = nowMs(now)
  const state = ensureState(t)
  const color = S.byId(state.activeId)
  const round = ensureRound(state, color.id, t)

  if (round.photos.length >= S.MAX_PHOTOS) {
    return { ok: false, reason: '这一轮已经收满 ' + S.MAX_PHOTOS + ' 张了' }
  }

  const quota = notes.quota(state, t)
  if (!quota.left) return { ok: false, reason: '今日色彩照片已满，明天再来' }
  if (!item || !item.path) return { ok: false, reason: '请选择照片' }
  const photo = {
    id: 'p' + t + '-' + round.photos.length,
    path: (item && item.path) || '',
    lum: item && typeof item.lum === 'number' ? item.lum : 128,
    hue: item && typeof item.hue === 'number' ? item.hue : 0,
    at: t,
    manual: !!(item && item.manual)
  }

  round.photos.push(photo)
  if (photo.manual) state.manualCount = (Number(state.manualCount) || 0) + 1

  let justCompleted = false
  if (!round.completedAt && round.photos.length >= S.TARGET_PHOTOS) {
    round.completedAt = t
    justCompleted = true
  }

  notes.spend(state, quota)
  if (!save(state)) return { ok: false, reason: '保存失败，请检查存储空间' }
  return { ok: true, photo: photo, count: round.photos.length, justCompleted: justCompleted }
}

function removePhoto(photoId, now) {
  const t = nowMs(now)
  const state = ensureState(t)
  const color = S.byId(state.activeId)
  const round = ensureRound(state, color.id, t)
  const before = round.photos.length

  round.photos = round.photos.filter(function (p) { return p.id !== photoId })
  if (round.photos.length === before) return { ok: false, reason: '没找到这张照片' }

  // 掉到 9 张以下就撤销完成标记
  if (round.photos.length < S.TARGET_PHOTOS) round.completedAt = 0

  save(state)
  return { ok: true, count: round.photos.length, done: !!round.completedAt }
}

function movePhoto(from, to, now) {
  const t = nowMs(now)
  const state = ensureState(t)
  const color = S.byId(state.activeId)
  const round = ensureRound(state, color.id, t)
  const n = round.photos.length
  const a = Number(from)
  const b = Number(to)
  if (!(a >= 0 && a < n && b >= 0 && b < n) || a === b) return { ok: false, reason: '位置不合法' }

  const moved = round.photos.splice(a, 1)[0]
  round.photos.splice(b, 0, moved)
  save(state)
  return { ok: true }
}

// 按明度从亮到暗（真机上 lum 由 utils/photo-metrics 算）
function sortByBrightness(now) {
  const t = nowMs(now)
  const state = ensureState(t)
  const color = S.byId(state.activeId)
  const round = ensureRound(state, color.id, t)
  round.photos.sort(function (x, y) { return (Number(y.lum) || 0) - (Number(x.lum) || 0) })
  save(state)
  return { ok: true, count: round.photos.length }
}

function resetRound(now) {
  const t = nowMs(now)
  const state = ensureState(t)
  const color = S.byId(state.activeId)
  const round = ensureRound(state, color.id, t)
  round.photos = []
  round.completedAt = 0
  round.startedAt = t
  round.dueAt = t + S.CYCLE_DAYS * 24 * 3600 * 1000
  save(state)
  return { ok: true }
}

// 年度色谱墙：12 块，可按时序或彩虹光谱排
function wall(year, sortBy, now) {
  const t = nowMs(now)
  const y = Number(year) || yearOf(t)
  const state = ensureState(t)

  let items = S.SPECTRUM_12.map(function (c) {
    const round = state.rounds[roundKey(c.id, y)]
    const photos = round ? round.photos : []
    return {
      id: c.id,
      month: c.month,
      name: c.name,
      fullName: c.fullName,
      hex: c.hex,
      count: photos.length,
      target: S.TARGET_PHOTOS,
      done: !!(round && round.completedAt),
      completedAt: round ? (round.completedAt || 0) : 0,
      isActive: c.id === state.activeId,
      isRecommended: c.month === (new Date(t).getMonth() + 1),
      // 迷你 3×3 缩略（没有图就用色块，界面好画）
      cells: (function () {
        const out = []
        for (let i = 0; i < 9; i++) {
          const p = photos[i]
          out.push(p ? { has: true, lum: p.lum } : { has: false, lum: 0 })
        }
        return out
      })()
    }
  })

  if (sortBy === 'spectrum') {
    items = S.SPECTRUM_ORDER.map(function (id) {
      return items.filter(function (x) { return x.id === id })[0]
    }).filter(Boolean)
  }

  const doneCount = items.filter(function (x) { return x.done }).length
  return { year: y, items: items, doneCount: doneCount, total: items.length }
}

// 本轮所有照片路径（批量保存用）
function photoPaths(now) {
  const cur = current(now)
  return cur.photos.map(function (p) { return p.path }).filter(Boolean)
}

function stats(now) {
  const t = nowMs(now)
  const state = ensureState(t)
  const y = yearOf(t)
  let shots = 0
  let done = 0
  Object.keys(state.rounds).forEach(function (k) {
    const r = state.rounds[k]
    if (!r || r.year !== y) return
    shots += r.photos.length
    if (r.completedAt) done++
  })
  return { year: y, shots: shots, colorsDone: done, manualCount: state.manualCount || 0 }
}

// 云存档用
function exportState() {
  return { data: load() }
}

function importState(payload) {
  const d = payload && payload.data
  if (!d || typeof d !== 'object' || !d.rounds) return { ok: false, reason: '色彩存档格式不对' }
  if (Number(d.version) !== VERSION) return { ok: false, reason: '色彩存档版本不兼容' }
  save(d)
  return { ok: true }
}

function resetAll() {
  save(blank())
  return { ok: true }
}

module.exports = {
  KEY: KEY,
  setDemo: setDemo,
  keyOf: keyOf,
  VERSION: VERSION,
  gateFor: gateFor,
  current: current,
  photoQuota(now) { return notes.quota(load(), nowMs(now)) },
  list: list,
  select: select,
  addPhoto: addPhoto,
  removePhoto: removePhoto,
  movePhoto: movePhoto,
  sortByBrightness: sortByBrightness,
  resetRound: resetRound,
  wall: wall,
  photoPaths: photoPaths,
  stats: stats,
  exportState: exportState,
  importState: importState,
  resetAll: resetAll
}




