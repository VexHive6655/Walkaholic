// journey/weather.js —— 可解锁天象（天气 / 特殊天气）
//
// 解锁来源：
//   * 支线任务（tasks.js 里的 WEATHER 奖励）：解锁常规天象
//   * 旅途委托板「天象」任务链（commissions 账本）：解锁特殊天象
// 状态只存本机（与 cosmetics 类似的独立存档），解锁是幂等的，不会重复发放。
const KEY = 'walkaholic_weather_v1'
const VERSION = 1

let demoMode = false
function setDemo(on) { demoMode = !!on }
function keyOf() { return demoMode ? KEY + '_demo' : KEY }

// 天象定义：id / 显示名 / 传给 bg2d 的天气类型 / 强度 / 是否极端 / 所属世界
const WEATHERS = [
  { id: 'clear', name: '晴朗', type: 'clear', intensity: 1, extreme: false, themeId: '*', icon: '☀️', desc: '收起云雨，让旅途安静下来。' },
  { id: 'fog', name: '薄雾', type: 'fog', intensity: 2, extreme: false, themeId: 'death_stranding', icon: '🌫️', desc: '时间雨暂歇，海雾漫过栈桥。' },
  { id: 'rain', name: '细雨', type: 'rain', intensity: 2, extreme: false, themeId: 'lotr', icon: '🌧️', desc: '幽谷的雨落在林梢与湖面。' },
  { id: 'snow', name: '初雪', type: 'snow', intensity: 2, extreme: false, themeId: 'xiyouji', icon: '❄️', desc: '西行路上的第一场雪。' },
  { id: 'storm_timefall', name: '时间雨雷暴', type: 'storm_timefall', intensity: 3, extreme: true, themeId: 'death_stranding', icon: '⛈️', desc: '雷云裹着时间雨，云层里偶尔落下一道分叉巨雷。' },
  { id: 'ash_storm', name: '余烬风暴', type: 'ash_storm', intensity: 3, extreme: true, themeId: 'lotr', icon: '🌋', desc: '末日火山的余烬被风卷成横流的带子。' },
  { id: 'sand_storm', name: '黄风沙暴', type: 'sand_storm', intensity: 3, extreme: true, themeId: 'xiyouji', icon: '🌪️', desc: '黄风岭的黄沙横着刮过来。' }
]

// 委托板「天象」任务链（每条 3 阶段，由 commissions 账本记账）
const CHAINS = {
  'weather-storm_timefall': {
    themeId: 'death_stranding', weatherId: 'storm_timefall', title: '借雷',
    stages: ['观测雷云', '布下引雷钉', '引雷入瓶'],
    reveal: ['天象线索 · 雷云', '天象线索 · 电荷'],
    locked: '断桥头蹲着一只旧铁罐，罐口朝着雷云。',
    lines: [
      '断桥上空聚着两种雨：一种让时间变慢，一种只想落雷。',
      '三根引雷钉按进桥面的锈缝里，钉帽开始发烫。',
      '第一道雷落进瓶口，瓶里亮起一小片紫色的云。'
    ]
  },
  'weather-ash_storm': {
    themeId: 'lotr', weatherId: 'ash_storm', title: '借风',
    stages: ['辨认风向', '收集余烬', '引风过谷'],
    reveal: ['天象线索 · 灰烬', '天象线索 · 风向'],
    locked: '火山口的灰飘到半空就停住了，像在等谁开口。',
    lines: [
      '灰烬落在盾沿上，烫出细小的孔。',
      '你把余烬拢进一只旧陶罐，风在罐口打转。',
      '风忽然转向，卷起一整条火红的尘带越过山谷。'
    ]
  },
  'weather-sand_storm': {
    themeId: 'xiyouji', weatherId: 'sand_storm', title: '借沙',
    stages: ['听风辨沙', '寻回定风珠', '放沙出谷'],
    reveal: ['天象线索 · 黄沙', '天象线索 · 风眼'],
    locked: '岭下的沙一动不动，风却先到了。',
    lines: [
      '黄风岭的沙里埋着半截脚印，风将到未到。',
      '定风珠从沙里滚出来，珠面映着一道横着走的风。',
      '珠光一暗，黄沙龙卷从岭上横推过来。'
    ]
  }
}

// 场景自带天气的中文名（未装备其它天象时显示）
const SCENE_NAMES = {
  clear: '晴朗', fog: '薄雾', mist: '薄雾', rain: '细雨', timefall: '时间雨',
  snow: '初雪', leaves: '落叶', embers: '火星', ash: '余烬', ash_storm: '余烬风暴',
  petals: '花瓣', bt_strands: 'BT 脐带', storm_timefall: '时间雨雷暴', sand_storm: '黄风沙暴'
}

function blank() {
  return { version: VERSION, unlocked: {}, equipped: {} }
}

function load() {
  let raw = null
  try {
    raw = wx.getStorageSync(keyOf())
  } catch (e) {
    raw = null
  }
  if (!raw || typeof raw !== 'object' || !raw.unlocked || !raw.equipped) return blank()
  if (Number(raw.version) !== VERSION) return blank()
  return raw
}

function save(state) {
  try {
    wx.setStorageSync(keyOf(), state)
  } catch (e) {}
  return state
}

function byId(id) {
  for (let i = 0; i < WEATHERS.length; i++) if (WEATHERS[i].id === id) return WEATHERS[i]
  return null
}

function isUnlocked(id) {
  if (id === 'clear') return true
  return !!load().unlocked[id]
}

// 幂等解锁：重复调用不会重复发放
function grant(id) {
  const w = byId(id)
  if (!w) return { ok: false, justUnlocked: false, reason: '未知天象' }
  const state = load()
  if (w.id === 'clear' || state.unlocked[id]) {
    return { ok: true, justUnlocked: false, weather: w }
  }
  state.unlocked[id] = true
  save(state)
  return { ok: true, justUnlocked: true, weather: w }
}

function equip(themeId, id) {
  const state = load()
  if (id && !byId(id)) return { ok: false, reason: '没有这个天象' }
  if (id && id !== 'clear' && !state.unlocked[id]) return { ok: false, reason: '这个天象还没解锁' }
  state.equipped[themeId] = id || ''
  save(state)
  return { ok: true }
}

function current(themeId) {
  const st = load()
  const id = st.equipped[themeId]
  const w = id && byId(id)
  if (w && (w.id === 'clear' || st.unlocked[w.id])) return w
  return null
}

// 可选项：0 = 本境天象（默认），其后是已解锁的晴朗与奖励天象
function options(themeId) {
  const st = load()
  const cur = st.equipped[themeId] || ''
  const list = [{ id: '', name: '本境天象', equipped: cur === '', unlocked: true }]
  WEATHERS.forEach(function (w) {
    if (w.id === 'clear' || st.unlocked[w.id]) {
      list.push({ id: w.id, name: w.name, equipped: cur === w.id, unlocked: true, extreme: !!w.extreme, icon: w.icon })
    }
  })
  return list
}

// 当前生效的天象：有装备（且已解锁）用装备的，否则用场景自带天气
function resolve(themeId, sceneWeather) {
  const w = current(themeId)
  if (w) {
    return { id: w.id, name: w.name, type: w.type, intensity: w.intensity, extreme: !!w.extreme, override: true }
  }
  const t = sceneWeather || 'clear'
  return {
    id: '',
    name: SCENE_NAMES[t] || SCENE_NAMES.clear,
    type: t,
    intensity: t === 'clear' ? 1 : 2,
    extreme: t === 'storm_timefall' || t === 'ash_storm' || t === 'sand_storm',
    override: false
  }
}

function snapshot(themeId) {
  const st = load()
  const eq = st.equipped[themeId] || ''
  return {
    themeId: themeId,
    equipped: eq,
    list: WEATHERS.map(function (w) {
      return {
        id: w.id, name: w.name, icon: w.icon, desc: w.desc, extreme: !!w.extreme, themeId: w.themeId,
        unlocked: w.id === 'clear' || !!st.unlocked[w.id],
        equipped: eq === w.id
      }
    })
  }
}

// 某个世界的天象任务链（board 页用）
function chainsFor(themeId) {
  const out = []
  Object.keys(CHAINS).forEach(function (id) {
    if (CHAINS[id].themeId === themeId) out.push(Object.assign({ id: id }, CHAINS[id]))
  })
  return out
}

function chainWeatherName(chainId) {
  const c = CHAINS[chainId]
  const w = c && byId(c.weatherId)
  return w ? w.name : ''
}

function exportState() {
  return { data: load() }
}

function importState(payload) {
  const d = payload && payload.data
  if (!d || typeof d !== 'object' || !d.unlocked) return { ok: false, reason: '天象存档格式不对' }
  if (Number(d.version) !== VERSION) return { ok: false, reason: '天象存档版本不兼容' }
  save(d)
  return { ok: true }
}

function resetAll() {
  save(blank())
  return { ok: true }
}

module.exports = {
  KEY: KEY,
  WEATHERS: WEATHERS,
  CHAINS: CHAINS,
  SCENE_NAMES: SCENE_NAMES,
  setDemo: setDemo,
  keyOf: keyOf,
  byId: byId,
  isUnlocked: isUnlocked,
  grant: grant,
  equip: equip,
  current: current,
  options: options,
  resolve: resolve,
  snapshot: snapshot,
  chainsFor: chainsFor,
  chainWeatherName: chainWeatherName,
  exportState: exportState,
  importState: importState,
  resetAll: resetAll
}
