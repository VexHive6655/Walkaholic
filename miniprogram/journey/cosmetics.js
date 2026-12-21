// journey/cosmetics.js —— 通用幻化与赋能系统（Cosmetic & Token）
//
// 设计原则：外观与具体旅程彻底解耦。
//   * 斗篷 / 同伴皮肤 / 天气滤镜都只认「色系 id」，不认 IP
//   * 像素页按 equipped 状态渲染，换任何新旅途都不用改这里
//
// 阶梯解锁（单色系 30 天周期内）：
//   3 张 -> 该色系的主角斗篷染色
//   6 张 -> 该色系对应的天气滤镜 + 1 枚降级令牌
//   9 张 -> 该色系对应的同伴皮肤 + 1 枚降级令牌
const S = require('./spectrum')
const cc = require('./color-challenge')

const KEY = 'walkaholic_cosmetic_v1'
const VERSION = 1

let demoMode = false
function setDemo(on) { demoMode = !!on }
function keyOf() { return demoMode ? KEY + '_demo' : KEY }

/* ---------------------------- 外观库 ---------------------------- */

// 6 种通用天气滤镜，12 个色系两两映射
const WEATHER_FILTERS = [
  { id: 'clear', name: '晴空默认', icon: '☀️', tint: null, particle: null },
  { id: 'firefly', name: '森之萤火', icon: '🌿', tint: 'rgba(120,255,140,0.06)', particle: 'firefly' },
  { id: 'snow', name: '初雪微光', icon: '❄️', tint: 'rgba(210,235,255,0.10)', particle: 'snow' },
  { id: 'sunset', name: '暮色余晖', icon: '🔥', tint: 'rgba(255,120,40,0.14)', particle: 'ember' },
  { id: 'night', name: '星夜提灯', icon: '🔮', tint: 'rgba(20,20,50,0.34)', particle: 'star' },
  { id: 'blossom', name: '落樱微风', icon: '🌸', tint: 'rgba(255,190,220,0.10)', particle: 'petal' }
]

// 色系 -> 天气滤镜
const COLOR_WEATHER = {
  0: 'snow',      // 霜白
  1: 'night',     // 墨黑
  2: 'firefly',   // 嫩绿
  3: 'blossom',   // 樱粉
  4: 'clear',     // 天蓝（默认晴空）
  5: 'sunset',    // 赤红
  6: 'sunset',    // 明黄
  7: 'sunset',    // 橙橘
  8: 'firefly',   // 大地棕
  9: 'firefly',   // 青碧
  10: 'night',    // 玄紫
  11: 'blossom'   // 银灰
}

// 12 件主角斗篷（一色一件），id = 'cloak-<colorId>'
function buildCloaks() {
  const names = ['极光白', '焦油黑', '游侠绿', '花信粉', '晴空蓝', '烈焰红', '圣光金', '暮色橙', '古道棕', '幽谷青', '冥滩紫', '星辰银']
  return S.SPECTRUM_12.map(function (c) {
    return {
      id: 'cloak-' + c.id,
      colorId: c.id,
      name: names[c.id] + '斗篷',
      color: c.hex,
      trim: c.shades[0]
    }
  })
}

// 12 件同伴皮肤（一色一件）
function buildCompanionSkins() {
  const names = ['霜白披风', '墨影长袍', '林间花环', '樱粉纱衣', '晴空短羽', '烈焰战甲', '金光圣袍', '暮色旅装', '古道行囊', '幽谷苔衣', '玄紫星纹', '银灰链甲']
  return S.SPECTRUM_12.map(function (c) {
    return {
      id: 'comp-' + c.id,
      colorId: c.id,
      name: names[c.id],
      robe: c.hex,
      trim: c.shades[0],
      hat: c.shades[2],
      aura: c.shades[1]
    }
  })
}

const CLOAKS = buildCloaks()
const COMPANION_SKINS = buildCompanionSkins()

const DEFAULT_CLOAK = { id: 'cloak-default', colorId: -1, name: '旅人褐斗篷', color: '#5d4037', trim: '#8d6e63' }
const DEFAULT_SKIN = { id: 'comp-default', colorId: -1, name: '灰袍向导', robe: '#607d8b', trim: '#90a4ae', hat: '#455a64', aura: null }

/* ---------------------------- 存储 ---------------------------- */

function blank() {
  return {
    version: VERSION,
    unlocked: { weather: {}, cloak: {}, companion: {} },
    equipped: { weather: 'clear', cloak: 'cloak-default', companion: 'comp-default' },
    tokens: 0,
    granted: {}
  }
}

function load() {
  let raw = null
  try {
    raw = wx.getStorageSync(keyOf())
  } catch (e) {
    raw = null
  }
  if (!raw || typeof raw !== 'object' || !raw.unlocked) return blank()
  if (Number(raw.version) !== VERSION) return blank()
  return raw
}

function save(state) {
  try {
    wx.setStorageSync(keyOf(), state)
  } catch (e) {}
  return state
}

/* ---------------------------- 解锁 ---------------------------- */

// 幂等：按「色系-档位」记账，重复调用不会多发令牌
function sync(now) {
  const t = Number(now) || Date.now()
  const state = load()
  const colors = cc.list(t)
  const justUnlocked = []
  let tokensGained = 0

  colors.forEach(function (c) {
    const count = Number(c.count) || 0
    const cid = c.id

    // 3 张：主角斗篷
    if (count >= 3 && !state.granted[cid + '-3']) {
      state.granted[cid + '-3'] = 1
      const cloak = CLOAKS.filter(function (x) { return x.colorId === cid })[0]
      if (cloak && !state.unlocked.cloak[cloak.id]) {
        state.unlocked.cloak[cloak.id] = true
        justUnlocked.push({ kind: 'cloak', item: cloak, at: 3 })
      }
    }

    // 6 张：天气滤镜 + 1 令牌
    if (count >= 6 && !state.granted[cid + '-6']) {
      state.granted[cid + '-6'] = 1
      const wid = COLOR_WEATHER[cid]
      if (wid && !state.unlocked.weather[wid]) {
        state.unlocked.weather[wid] = true
        const w = WEATHER_FILTERS.filter(function (x) { return x.id === wid })[0]
        justUnlocked.push({ kind: 'weather', item: w, at: 6 })
      }
      state.tokens = (Number(state.tokens) || 0) + 1
      tokensGained += 1
    }

    // 9 张：同伴皮肤 + 1 令牌
    if (count >= 9 && !state.granted[cid + '-9']) {
      state.granted[cid + '-9'] = 1
      const skin = COMPANION_SKINS.filter(function (x) { return x.colorId === cid })[0]
      if (skin && !state.unlocked.companion[skin.id]) {
        state.unlocked.companion[skin.id] = true
        justUnlocked.push({ kind: 'companion', item: skin, at: 9 })
      }
      state.tokens = (Number(state.tokens) || 0) + 1
      tokensGained += 1
    }
  })

  save(state)
  return { ok: true, justUnlocked: justUnlocked, tokensGained: tokensGained, tokens: state.tokens }
}

/* ---------------------------- 装备 ---------------------------- */

function equippedOf(state) {
  const w = WEATHER_FILTERS.filter(function (x) { return x.id === state.equipped.weather })[0] || WEATHER_FILTERS[0]
  const cloak = [DEFAULT_CLOAK].concat(CLOAKS).filter(function (x) { return x.id === state.equipped.cloak })[0] || DEFAULT_CLOAK
  const comp = [DEFAULT_SKIN].concat(COMPANION_SKINS).filter(function (x) { return x.id === state.equipped.companion })[0] || DEFAULT_SKIN
  return { weather: w, cloak: cloak, companion: comp }
}

function equip(kind, id, now) {
  const state = load()
  if (kind === 'weather') {
    const okItem = id === 'clear' || state.unlocked.weather[id]
    if (!okItem) return { ok: false, reason: '这个滤镜还没解锁' }
    state.equipped.weather = id
  } else if (kind === 'cloak') {
    const okItem = id === 'cloak-default' || state.unlocked.cloak[id]
    if (!okItem) return { ok: false, reason: '这件斗篷还没解锁' }
    state.equipped.cloak = id
  } else if (kind === 'companion') {
    const okItem = id === 'comp-default' || state.unlocked.companion[id]
    if (!okItem) return { ok: false, reason: '这个皮肤还没解锁' }
    state.equipped.companion = id
  } else {
    return { ok: false, reason: '没有这类外观' }
  }
  save(state)
  return { ok: true }
}

/* ---------------------------- 令牌 ---------------------------- */

function tokens() {
  return Number(load().tokens) || 0
}

// 消耗 1 枚令牌。调用方负责确认可用
function spendToken(reason) {
  const state = load()
  const n = Number(state.tokens) || 0
  if (n <= 0) return { ok: false, reason: '没有降级令牌了' }
  state.tokens = n - 1
  state.spendLog = (state.spendLog || 0) + 1
  save(state)
  return { ok: true, left: state.tokens, reason: reason || '' }
}

/* ---------------------------- 视图 ---------------------------- */

function snapshot() {
  const state = load()
  const eq = equippedOf(state)

  const weather = WEATHER_FILTERS.map(function (w) {
    return Object.assign({}, w, {
      unlocked: w.id === 'clear' || !!state.unlocked.weather[w.id],
      equipped: eq.weather.id === w.id
    })
  })

  const cloak = [DEFAULT_CLOAK].concat(CLOAKS).map(function (c) {
    return Object.assign({}, c, {
      unlocked: c.id === 'cloak-default' || !!state.unlocked.cloak[c.id],
      equipped: eq.cloak.id === c.id
    })
  })

  const companion = [DEFAULT_SKIN].concat(COMPANION_SKINS).map(function (c) {
    return Object.assign({}, c, {
      unlocked: c.id === 'comp-default' || !!state.unlocked.companion[c.id],
      equipped: eq.companion.id === c.id
    })
  })

  const unlockedCount = {
    weather: weather.filter(function (x) { return x.unlocked }).length,
    cloak: cloak.filter(function (x) { return x.unlocked }).length,
    companion: companion.filter(function (x) { return x.unlocked }).length
  }

  return {
    weather: weather,
    cloak: cloak,
    companion: companion,
    equipped: { weather: eq.weather, cloak: eq.cloak, companion: eq.companion },
    tokens: Number(state.tokens) || 0,
    unlockedCount: unlockedCount
  }
}

function exportState() {
  return { data: load() }
}

function importState(payload) {
  const d = payload && payload.data
  if (!d || typeof d !== 'object' || !d.unlocked) return { ok: false, reason: '幻化存档格式不对' }
  if (Number(d.version) !== VERSION) return { ok: false, reason: '幻化存档版本不兼容' }
  save(d)
  return { ok: true }
}

function resetAll() {
  save(blank())
  return { ok: true }
}

module.exports = {
  KEY: KEY,
  WEATHER_FILTERS: WEATHER_FILTERS,
  CLOAKS: CLOAKS,
  COMPANION_SKINS: COMPANION_SKINS,
  DEFAULT_CLOAK: DEFAULT_CLOAK,
  DEFAULT_SKIN: DEFAULT_SKIN,
  sync: sync,
  equip: equip,
  tokens: tokens,
  spendToken: spendToken,
  snapshot: snapshot,
  setDemo: setDemo,
  keyOf: keyOf,
  exportState: exportState,
  importState: importState,
  resetAll: resetAll
}

