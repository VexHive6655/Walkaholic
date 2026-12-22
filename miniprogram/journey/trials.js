// journey/trials.js —— 12 色试炼（集满某色系 9 张照片后解锁对应月份的地区打卡任务）
//
// 解锁链路：色彩挑战集满 9 张 → 该色系点亮 → 对应试炼解锁
// 完成条件：当日步数 ≥ trial.steps + 拍 1 张现场照（照片为证，不做地理围栏）
// 存储：walkaholic_trial_v1（与色彩/旅程都分开）
const S = require('./spectrum')
const cc = require('./color-challenge')
const cities = require('./cities')

const KEY = 'walkaholic_trial_v1'
const VERSION = 1

// 体验模式用独立键，演示的试炼记录不写进真实档案
let demoMode = false

function setDemo(on) { demoMode = !!on }
function keyOf() { return demoMode ? KEY + '_demo' : KEY }

// 12 个试炼：全部是深圳地铁可达的轻松打卡点
const TRIALS = [
  {
    id: 0, month: 1, colorId: 0, name: '山顶俯瞰微挑战',
    place: '莲花山公园 / 笔架山', metro: '少年宫站',
    goal: '慢悠悠走上山顶广场（约 20–30 分钟），吹吹风看城市中轴线',
    steps: 3000,
    inspiration: '拍一张晴空下的城市天际线或草地'
  },
  {
    id: 1, month: 2, colorId: 1, name: '湖畔咖啡漫步',
    place: '香蜜公园 / 荔枝公园', metro: '农林站',
    goal: '绕湖慢走 1 圈（约 3,000–4,000 步），顺便买杯咖啡歇脚',
    steps: 3500,
    inspiration: '拍湖面倒影、白色栈桥或树影'
  },
  {
    id: 2, month: 3, colorId: 2, name: '春日绿意收集',
    place: '洪湖公园 / 中心公园', metro: '洪湖站',
    goal: '在树荫下散步 30 分钟，完成当月色彩拍照的第一格',
    steps: 4000,
    inspiration: '拍新绿嫩叶、水杉林或林间光斑'
  },
  {
    id: 3, month: 4, colorId: 3, name: '花海与天桥漫游',
    place: '深圳湾流花山 / 园博园', metro: '后海站',
    goal: '逛一逛春日花海与园林小径，累计满 5,000 步',
    steps: 5000,
    inspiration: '拍粉色/彩色花丛或古风园林窗框'
  },
  {
    id: 4, month: 5, colorId: 4, name: '海风日落散步',
    place: '深圳湾公园', metro: '深圳湾公园站（出站即达）',
    goal: '沿着平缓的海滨栈道走 2 公里，等一场海上日落',
    steps: 4000,
    inspiration: '拍海浪、红树林海鸟或橘色晚霞'
  },
  {
    id: 5, month: 6, colorId: 5, name: '夏夜晚风夜走',
    place: '欢乐海岸 / 海上世界', metro: '海上世界站',
    goal: '傍晚 7 点后再出门，绕水景与广场轻松夜走 3,000 步',
    steps: 3000,
    inspiration: '拍霓虹倒影、明华轮或夜色剪影'
  },
  {
    id: 6, month: 7, colorId: 6, name: '绿荫避暑穿行',
    place: '福田河绿道 / 华侨城生态广场', metro: '侨城东站',
    goal: '全程走在浓密树荫下散步 40 分钟，不晒太阳也能凑步数',
    steps: 5000,
    inspiration: '拍头顶茂密的绿叶穹顶或溪流'
  },
  {
    id: 7, month: 8, colorId: 7, name: '水库微风轻徒步',
    place: '梅林水库绿道', metro: '下梅林站（步行可达）',
    goal: '走一段平缓的涂鸦墙与大坝绿道（约 4,000 步即折返）',
    steps: 4000,
    inspiration: '拍水库蓝天、彩色涂鸦墙或草坡'
  },
  {
    id: 8, month: 9, colorId: 8, name: '天桥与街区探险',
    place: '福田 CBD 连廊 / 南头古城', metro: '中山公园站',
    goal: '穿行在立体空中连廊或古城老街小巷，发现没去过的小角落',
    steps: 4000,
    inspiration: '拍红砖老墙、复古招牌或高楼反光'
  },
  {
    id: 9, month: 10, colorId: 9, name: '秋日草坪放空',
    place: '人才公园 / 前海石公园', metro: '后海站',
    goal: '傍晚在海边大草坪散步 4,000 步，顺便坐下来吹风发呆',
    steps: 4000,
    inspiration: '拍春笋大厦夜景、海风芦苇或晚霞'
  },
  {
    id: 10, month: 11, colorId: 10, name: '森林栈道轻体验',
    place: '梅林山郊野径（短线）/ 塘朗山荔云谷', metro: '下梅林站',
    goal: '只走最轻松的一段平缓木栈道/林荫道，不求登顶，满 6,000 步即可',
    steps: 6000,
    inspiration: '拍木栈道、山间树干或石阶纹理'
  },
  {
    id: 11, month: 12, colorId: 11, name: '年度收官自由行',
    place: '任意你今年最喜欢的公园或街道', metro: '家门口也行',
    goal: '就在家门口或常去的公园完成最后一次 5,000 步散步',
    steps: 5000,
    inspiration: '拍一张收官照，合成全年「12 色色谱墙」'
  }
]

/* ---------------------------- 存储 ---------------------------- */

function load() {
  let raw = null
  try {
    raw = wx.getStorageSync(keyOf())
  } catch (e) {
    raw = null
  }
  if (!raw || typeof raw !== 'object' || !raw.records) {
    return { version: VERSION, records: {} }
  }
  if (Number(raw.version) !== VERSION) return { version: VERSION, records: {} }
  return raw
}

function save(state) {
  try {
    wx.setStorageSync(keyOf(), state)
  } catch (e) {}
  return state
}

function yearOf(t) {
  return new Date(Number(t) || Date.now()).getFullYear()
}

function recordKey(trialId, year) {
  return year + '-' + trialId
}

/* ---------------------------- 逻辑 ---------------------------- */

function byId(id) {
  const n = Number(id)
  for (let i = 0; i < TRIALS.length; i++) if (TRIALS[i].id === n) return TRIALS[i]
  return null
}

// 解锁判据：对应色系在该年已点亮（集满 9 张）
function unlockedOf(colorDone, trial) {
  return !!colorDone[trial.colorId]
}

// 直接从色彩系统算出「哪些色系已点亮」，避免调用方漏传
function colorDoneMap(now) {
  const t = Number(now) || Date.now()
  const w = cc.wall(new Date(t).getFullYear(), 'month', t)
  const map = {}
  w.items.forEach(function (x) { if (x.done) map[x.id] = true })
  return map
}

// 全部 12 个试炼 + 状态
function list(now, colorState) {
  const t = Number(now) || Date.now()
  const y = yearOf(t)
  const state = load()
  const done = (colorState && colorState.done) || colorDoneMap(t)

  const cityId = cities.current()
  return TRIALS.map(function (x) {
    const rec = state.records[recordKey(x.id, y)]
    const colorFinished = !!done[x.colorId]
    const ct = cities.trialFor(cityId, x.id)
    return Object.assign({}, x, {
      unlocked: colorFinished,
      done: !!rec,
      completedAt: rec ? rec.completedAt : 0,
      photo: rec ? rec.photo : '',
      verifySteps: rec ? rec.steps : 0,
      isCurrentMonth: x.month === (new Date(t).getMonth() + 1),
      colorName: S.byId(x.colorId) ? S.byId(x.colorId).name : '',
      place: (ct && ct.place) || x.place,
      metro: (ct && ct.metro) || x.metro,
      goal: (ct && ct.goal) || x.goal,
      inspiration: (ct && ct.inspiration) || x.inspiration
    })
  })
}

// 完成一次试炼
function complete(trialId, payload, now) {
  const t = Number(now) || Date.now()
  const trial = byId(trialId)
  if (!trial) return { ok: false, reason: '没有这个试炼' }

  const p = payload || {}
  // 兼容两种来源：行程差值 steps，或旧的当日累计 todaySteps
  const steps = Number(p.steps != null ? p.steps : p.todaySteps) || 0

  // 引擎层也要挡住：没集满对应色系不能完成（页面挡一次，这里再挡一次）
  const doneMap = colorDoneMap(t)
  if (!doneMap[trial.colorId]) {
    const c = S.byId(trial.colorId)
    return { ok: false, reason: '先集满「' + (c ? c.name : '对应色系') + '」的 9 张照片' }
  }

  if (steps < trial.steps) {
    return { ok: false, reason: '还差 ' + (trial.steps - steps) + ' 步' }
  }

  // 试炼不限时、不卡时段：想去就去，什么时候到达都算
  if (!p.photo) return { ok: false, reason: '还没有拍照' }

  const state = load()
  const y = yearOf(t)
  const key = recordKey(trial.id, y)
  if (state.records[key] && state.records[key].completedAt) {
    return { ok: false, reason: '这个试炼今年已经完成了' }
  }

  state.records[key] = {
    trialId: trial.id,
    year: y,
    completedAt: t,
    photo: p.photo,
    steps: steps,
    note: p.note || ''
  }
  save(state)
  return { ok: true, trial: trial, record: state.records[key] }
}

function stats(now) {
  const t = Number(now) || Date.now()
  const y = yearOf(t)
  const state = load()
  let done = 0
  Object.keys(state.records).forEach(function (k) {
    const r = state.records[k]
    if (r && r.year === y && r.completedAt) done++
  })
  return { year: y, done: done, total: TRIALS.length }
}

function exportState() {
  return { data: load() }
}

function importState(payload) {
  const d = payload && payload.data
  if (!d || typeof d !== 'object' || !d.records) return { ok: false, reason: '试炼存档格式不对' }
  if (Number(d.version) !== VERSION) return { ok: false, reason: '试炼存档版本不兼容' }
  save(d)
  return { ok: true }
}

function resetAll() {
  save({ version: VERSION, records: {} })
  return { ok: true }
}

module.exports = {
  KEY: KEY,
  TRIALS: TRIALS,
  byId: byId,
  list: list,
  complete: complete,
  stats: stats,
  setDemo: setDemo,
  keyOf: keyOf,
  exportState: exportState,
  importState: importState,
  resetAll: resetAll
}



