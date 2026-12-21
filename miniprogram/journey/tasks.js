// journey/tasks.js —— 支线任务（实景拍照打卡 → 解锁本世界的同伴 / 装备）
//
// 地点设计原则：
//   * 以「南山」为中心（深大 / 深圳湾 / 人才公园 / 蛇口 / 南头 / 前海 / 荔香）
//   * 三个世界的地点尽量错开，不出现「同一地点三个世界都用」
//   * 深圳大学系列拆成 4 个独立点位，且**同一天只能打一个**（group: 'szu'）
//   * 梧桐山（高难度爬山）全年只出现 1 次；爬山类任务总共只有 2 个
//   * 允许少量重合地点，但用「世界包装」换标题，避免直接撞名
//
// 奖励原则：奖励只出自该任务所属世界（不跨 IP）。
const C = require('./constants')
const geo = require('./geo')

const GEO_CHECK = false

// 南山为主的地点池（坐标可校准）
const SPOTS = {
  bay: { name: '深圳湾公园 · 日出剧场', lat: 22.479, lng: 113.945 },
  talent: { name: '人才公园 · 星光桥', lat: 22.515, lng: 113.940 },
  shekou: { name: '蛇口 · 海上世界', lat: 22.4845, lng: 113.9165 },
  nantou: { name: '南头古城 · 南门', lat: 22.5395, lng: 113.9215 },
  lixiang: { name: '荔香公园 · 荔枝林', lat: 22.532, lng: 113.925 },
  qianhai: { name: '前海石公园', lat: 22.528, lng: 113.885 },
  // 深圳大学系列（4 个独立点位，必须分期去）
  szuLiberal: { name: '深圳大学 · 文科楼', lat: 22.5335, lng: 113.9335 },
  szuLibrary: { name: '深圳大学 · 图书馆', lat: 22.532, lng: 113.936 },
  szuAzalea: { name: '深圳大学 · 杜鹃山', lat: 22.529, lng: 113.932 },
  szuLychee: { name: '深圳大学 · 荔园', lat: 22.5355, lng: 113.930 },
  szuLake: { name: '深圳大学 · 文山湖', lat: 22.536, lng: 113.936 },
  // 全年只出现一次的高难度
  wutong: { name: '梧桐山 · 大梧桐顶', lat: 22.5795, lng: 114.2215 }
}

function photo(hint) {
  return { required: true, hint: hint }
}

const TASKS = [
  /* ============ 《死亡搁浅》4 同伴 + 4 装备（全南山） ============ */
  {
    id: 'ds-q1', themeId: 'death_stranding', city: '深圳',
    type: C.TASK_TYPES.PHOTO,
    title: '拍摄：灰港落日',
    subtitle: '深圳湾公园 · 日出剧场',
    spot: SPOTS.bay.name, geo: { latitude: SPOTS.bay.lat, longitude: SPOTS.bay.lng },
    window: null,
    requires: { stepsToday: 3000, geoCheck: GEO_CHECK },
    oneShot: true,
    photo: photo('拍桥、海面、夕阳都行'),
    rewards: [
      { kind: C.REWARD_KINDS.COMPANION, companion: { id: 'c-fragile', name: '芙拉吉尔', icon: '🚚', bonusPercent: 0.06, note: '快递公司老板 · 路网熟' } },
      { kind: C.REWARD_KINDS.ITEM, item: { id: 'i-odradek', name: '奥卓德克扫描仪', icon: '📡', count: 1, percent: 0.03 } }
    ]
  },
  {
    id: 'ds-q2', themeId: 'death_stranding', city: '深圳',
    type: C.TASK_TYPES.CHECKIN,
    title: '打卡：中央节点城瞭望台',
    subtitle: '人才公园 · 星光桥',
    spot: SPOTS.talent.name, geo: { latitude: SPOTS.talent.lat, longitude: SPOTS.talent.lng },
    window: null,
    requires: { stepsToday: 5000, geoCheck: GEO_CHECK },
    oneShot: true,
    photo: photo('拍星光桥、春笋、草坪'),
    rewards: [
      { kind: C.REWARD_KINDS.COMPANION, companion: { id: 'c-deadman', name: '亡人', icon: '🩺', bonusPercent: 0.05, note: '布里吉斯医生 · 懂人体极限' } },
      { kind: C.REWARD_KINDS.ITEM, item: { id: 'i-exo', name: '力量外骨骼', icon: '🦾', count: 1, percent: 0.04 } }
    ]
  },
  {
    id: 'ds-q3', themeId: 'death_stranding', city: '深圳',
    type: C.TASK_TYPES.CHECKIN,
    title: '打卡：布里吉斯前哨',
    subtitle: '深圳大学 · 文科楼',
    spot: SPOTS.szuLiberal.name, geo: { latitude: SPOTS.szuLiberal.lat, longitude: SPOTS.szuLiberal.lng },
    window: null,
    group: 'szu',
    requires: { stepsToday: 3000, geoCheck: GEO_CHECK },
    oneShot: true,
    photo: photo('拍文科楼、林荫道、指示牌'),
    rewards: [
      { kind: C.REWARD_KINDS.COMPANION, companion: { id: 'c-mama', name: '玛玛', icon: '👶', bonusPercent: 0.04, note: '开罗尔网络工程师 · 会带路' } },
      { kind: C.REWARD_KINDS.ITEM, item: { id: 'i-ladder', name: '攀爬梯', icon: '🪜', count: 1, percent: 0.03 } }
    ]
  },
  {
    id: 'ds-q4', themeId: 'death_stranding', city: '深圳',
    type: C.TASK_TYPES.CHECKIN,
    title: '打卡：时间雨停歇的海岸',
    subtitle: '蛇口 · 海上世界',
    spot: SPOTS.shekou.name, geo: { latitude: SPOTS.shekou.lat, longitude: SPOTS.shekou.lng },
    window: null,
    requires: { stepsToday: 4000, geoCheck: GEO_CHECK },
    oneShot: true,
    photo: photo('拍明华轮、海边栈道'),
    rewards: [
      { kind: C.REWARD_KINDS.COMPANION, companion: { id: 'c-heartman', name: '心人', icon: '💓', bonusPercent: 0.05, note: '每 21 分钟停跳一次 · 会算时间' } },
      { kind: C.REWARD_KINDS.ITEM, item: { id: 'i-carrier', name: '悬浮载具', icon: '🛸', count: 1, percent: 0.04 } }
    ]
  },

  {
    id: 'ds-q5', themeId: 'death_stranding', city: '深圳',
    type: C.TASK_TYPES.CHECKIN,
    title: '打卡：雾起蛇口',
    subtitle: '蛇口 · 海上世界',
    spot: SPOTS.shekou.name, geo: { latitude: SPOTS.shekou.lat, longitude: SPOTS.shekou.lng },
    window: null,
    requires: { stepsToday: 3000, geoCheck: GEO_CHECK },
    oneShot: true,
    photo: photo('拍海面、栈道、雾景'),
    rewards: [
      { kind: C.REWARD_KINDS.WEATHER, weather: { id: 'fog', name: '薄雾' } }
    ]
  },

  /* ============ 《魔戒》5 同伴 + 4 装备（含唯一的高难度爬山） ============ */
  {
    id: 'lotr-q1', themeId: 'lotr', city: '深圳',
    type: C.TASK_TYPES.PHOTO,
    title: '拍摄：最后的港湾',
    subtitle: '深圳湾公园 · 日出剧场',
    spot: SPOTS.bay.name, geo: { latitude: SPOTS.bay.lat, longitude: SPOTS.bay.lng },
    window: null,
    requires: { stepsToday: 3000, geoCheck: GEO_CHECK },
    oneShot: true,
    photo: photo('拍桥、海面、夕阳都行'),
    rewards: [
      { kind: C.REWARD_KINDS.COMPANION, companion: { id: 'c-sam', name: '山姆·詹吉', icon: '📦', bonusPercent: 0.05, note: '矮敦身材 · 棕黄马甲 · 背后黑铁平底锅' } },
      { kind: C.REWARD_KINDS.ITEM, item: { id: 'i-cloak', name: '精灵斗篷', icon: '🧝', count: 1, percent: 0.03 } }
    ]
  },
  {
    id: 'lotr-q2', themeId: 'lotr', city: '深圳',
    type: C.TASK_TYPES.CHECKIN,
    title: '打卡：精灵图书馆',
    subtitle: '深圳大学 · 图书馆',
    spot: SPOTS.szuLibrary.name, geo: { latitude: SPOTS.szuLibrary.lat, longitude: SPOTS.szuLibrary.lng },
    window: null,
    group: 'szu',
    requires: { stepsToday: 2500, geoCheck: GEO_CHECK },
    oneShot: true,
    photo: photo('拍图书馆立面、台阶、书架'),
    rewards: [
      { kind: C.REWARD_KINDS.COMPANION, companion: { id: 'c-gandalf', name: '甘道夫', icon: '🧙', bonusPercent: 0.07, note: '高挑身形 · 宽檐巫师尖帽 · 白长须 · 发光法杖' } },
      { kind: C.REWARD_KINDS.ITEM, item: { id: 'i-elvenring', name: '精灵之戒', icon: '💍', count: 1, percent: 0.05 } }
    ]
  },
  {
    id: 'lotr-q3', themeId: 'lotr', city: '深圳',
    type: C.TASK_TYPES.PHOTO,
    title: '拍摄：萝林花径',
    subtitle: '深圳大学 · 杜鹃山',
    spot: SPOTS.szuAzalea.name, geo: { latitude: SPOTS.szuAzalea.lat, longitude: SPOTS.szuAzalea.lng },
    window: null,
    group: 'szu',
    requires: { stepsToday: 5000, geoCheck: GEO_CHECK },
    oneShot: true,
    photo: photo('拍山坡、花丛、石阶'),
    rewards: [
      { kind: C.REWARD_KINDS.COMPANION, companion: { id: 'c-aragorn', name: '阿拉贡', icon: '🗡️', bonusPercent: 0.06, note: '游侠高个 · 披肩褐发胡茬 · 纳西尔长剑' } },
      { kind: C.REWARD_KINDS.ITEM, item: { id: 'i-phial', name: '星光瓶', icon: '🏮', count: 1, percent: 0.04 } }
    ]
  },
  {
    id: 'lotr-q4', themeId: 'lotr', city: '深圳',
    type: C.TASK_TYPES.CHECKIN,
    title: '打卡：刚铎旧墙',
    subtitle: '南头古城 · 南门',
    spot: SPOTS.nantou.name, geo: { latitude: SPOTS.nantou.lat, longitude: SPOTS.nantou.lng },
    window: null,
    requires: { stepsToday: 2000, geoCheck: GEO_CHECK },
    oneShot: true,
    photo: photo('拍城门、青砖墙、牌匾'),
    rewards: [
      { kind: C.REWARD_KINDS.COMPANION, companion: { id: 'c-legolas', name: '莱戈拉斯', icon: '🏹', bonusPercent: 0.05, note: '纤细高挑 · 亮金及腰长发 · 精灵长弓箭筒' } },
      { kind: C.REWARD_KINDS.ITEM, item: { id: 'i-lembas', name: '精灵干粮', icon: '🍞', count: 1, percent: 0.04 } }
    ]
  },
  {
    id: 'lotr-q5', themeId: 'lotr', city: '深圳',
    type: C.TASK_TYPES.PHOTO,
    title: '拍摄：末日火山',
    subtitle: '梧桐山 · 大梧桐顶',
    spot: SPOTS.wutong.name, geo: { latitude: SPOTS.wutong.lat, longitude: SPOTS.wutong.lng },
    window: null,
    requires: { stepsToday: 8000, geoCheck: GEO_CHECK },
    oneShot: true,
    hard: true,
    photo: photo('拍云海、山脊、日出'),
    rewards: [
      { kind: C.REWARD_KINDS.COMPANION, companion: { id: 'c-gimli', name: '金雳', icon: '🪓', bonusPercent: 0.04, note: '矮壮宽体 · 角盔 · 浓密红胡 · 双刃重战斧' } }
    ]
  },

  {
    id: 'lotr-q6', themeId: 'lotr', city: '深圳',
    type: C.TASK_TYPES.PHOTO,
    title: '拍摄：文山湖的雨',
    subtitle: '深圳大学 · 文山湖',
    spot: SPOTS.szuLake.name, geo: { latitude: SPOTS.szuLake.lat, longitude: SPOTS.szuLake.lng },
    window: null,
    requires: { stepsToday: 3000, geoCheck: GEO_CHECK },
    oneShot: true,
    photo: photo('拍湖面、树影、雨丝'),
    rewards: [
      { kind: C.REWARD_KINDS.WEATHER, weather: { id: 'rain', name: '细雨' } }
    ]
  },

  /* ============ 《西游记》4 同伴 + 4 装备（全南山） ============ */
  {
    id: 'xyj-q1', themeId: 'xiyouji', city: '深圳',
    type: C.TASK_TYPES.CHECKIN,
    title: '打卡：城门关隘',
    subtitle: '南头古城 · 南门',
    spot: SPOTS.nantou.name, geo: { latitude: SPOTS.nantou.lat, longitude: SPOTS.nantou.lng },
    window: null,
    requires: { stepsToday: 2000, geoCheck: GEO_CHECK },
    oneShot: true,
    photo: photo('拍城门、老街'),
    rewards: [
      { kind: C.REWARD_KINDS.COMPANION, companion: { id: 'c-sun', name: '孙悟空', icon: '🐒', bonusPercent: 0.08, note: '一个筋斗十万八千里' } },
      { kind: C.REWARD_KINDS.ITEM, item: { id: 'i-staff', name: '金箍棒', icon: '🪄', count: 1, percent: 0.04 } }
    ]
  },
  {
    id: 'xyj-q2', themeId: 'xiyouji', city: '深圳',
    type: C.TASK_TYPES.CHECKIN,
    title: '打卡：花果山后园',
    subtitle: '深圳大学 · 荔园',
    spot: SPOTS.szuLychee.name, geo: { latitude: SPOTS.szuLychee.lat, longitude: SPOTS.szuLychee.lng },
    window: null,
    group: 'szu',
    requires: { stepsToday: 3000, geoCheck: GEO_CHECK },
    oneShot: true,
    photo: photo('拍荔枝林、草地、校道'),
    rewards: [
      { kind: C.REWARD_KINDS.COMPANION, companion: { id: 'c-bajie', name: '猪八戒', icon: '🐷', bonusPercent: 0.05, note: '能扛能走 · 就是爱偷懒' } },
      { kind: C.REWARD_KINDS.ITEM, item: { id: 'i-rake', name: '九齿钉耙', icon: '⚒️', count: 1, percent: 0.03 } }
    ]
  },
  {
    id: 'xyj-q3', themeId: 'xiyouji', city: '深圳',
    type: C.TASK_TYPES.PHOTO,
    title: '拍摄：火焰山余脉',
    subtitle: '荔香公园 · 荔枝林',
    spot: SPOTS.lixiang.name, geo: { latitude: SPOTS.lixiang.lat, longitude: SPOTS.lixiang.lng },
    window: null,
    requires: { stepsToday: 4000, geoCheck: GEO_CHECK },
    oneShot: true,
    photo: photo('拍荔枝林、步道、光影'),
    rewards: [
      { kind: C.REWARD_KINDS.COMPANION, companion: { id: 'c-shaseng', name: '沙悟净', icon: '🧔', bonusPercent: 0.05, note: '挑担最稳 · 从不喊累' } },
      { kind: C.REWARD_KINDS.ITEM, item: { id: 'i-spade', name: '降妖宝杖', icon: '🥢', count: 1, percent: 0.04 } }
    ]
  },
  {
    id: 'xyj-q4', themeId: 'xiyouji', city: '深圳',
    type: C.TASK_TYPES.PHOTO,
    title: '拍摄：灵山渡口',
    subtitle: '前海石公园',
    spot: SPOTS.qianhai.name, geo: { latitude: SPOTS.qianhai.lat, longitude: SPOTS.qianhai.lng },
    window: null,
    requires: { stepsToday: 5000, geoCheck: GEO_CHECK },
    oneShot: true,
    photo: photo('拍前海石、海岸线、天际线'),
    rewards: [
      { kind: C.REWARD_KINDS.COMPANION, companion: { id: 'c-bailongma', name: '白龙马', icon: '🐴', bonusPercent: 0.04, note: '脚力最好 · 一夜千里' } },
      { kind: C.REWARD_KINDS.ITEM, item: { id: 'i-fan', name: '芭蕉扇', icon: '🪭', count: 1, percent: 0.03 } }
    ]
  },
  {
    id: 'xyj-q5', themeId: 'xiyouji', city: '深圳',
    type: C.TASK_TYPES.PHOTO,
    title: '拍摄：前海初雪',
    subtitle: '前海石公园',
    spot: SPOTS.qianhai.name, geo: { latitude: SPOTS.qianhai.lat, longitude: SPOTS.qianhai.lng },
    window: null,
    requires: { stepsToday: 3000, geoCheck: GEO_CHECK },
    oneShot: true,
    photo: photo('拍前海石、海岸线、雪景（或天空）'),
    rewards: [
      { kind: C.REWARD_KINDS.WEATHER, weather: { id: 'snow', name: '初雪' } }
    ]
  }
]

/* ============================ 校验 ============================ */

function toMinutes(hhmm) {
  const p = String(hhmm || '0:0').split(':')
  return (Number(p[0]) || 0) * 60 + (Number(p[1]) || 0)
}

function inWindow(win, now) {
  if (!win || !win.from || !win.to) return true
  const d = new Date(Number(now) || Date.now())
  const cur = d.getHours() * 60 + d.getMinutes()
  const from = toMinutes(win.from)
  const to = toMinutes(win.to)
  return from <= to ? cur >= from && cur <= to : cur >= from || cur <= to
}

// 球面距离（保留：以后要加地点校验直接用）
function distanceM(a, b) {
  if (!a || !b) return Infinity
  const R = 6371000
  const rad = Math.PI / 180
  const dLat = (b.latitude - a.latitude) * rad
  const dLng = (b.longitude - a.longitude) * rad
  const s =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(a.latitude * rad) * Math.cos(b.latitude * rad) * Math.sin(dLng / 2) * Math.sin(dLng / 2)
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(s)))
}

// ctx = { now, stepsToday, location, photoPath }
function verify(task, ctx) {
  const c = ctx || {}
  const now = Number(c.now) || Date.now()
  const req = task.requires || {}

  if (req.stepsToday && (Number(c.stepsToday) || 0) < req.stepsToday) {
    return { ok: false, reason: '今天还差 ' + (req.stepsToday - (Number(c.stepsToday) || 0)) + ' 步' }
  }
  // 不设时段限制：任何时间都可以打卡
  if (task.photo && task.photo.required && !c.photoPath) {
    return { ok: false, reason: '还没有拍照' }
  }
  if (req.geoCheck) {
    if (!c.location) return { ok: false, reason: '需要定位' }
    const r = geo.check(task, c.location)
    if (!r.ok) return { ok: false, reason: r.reason }
  }
  return { ok: true, reason: '' }
}

function byId(id) {
  for (let i = 0; i < TASKS.length; i++) if (TASKS[i].id === id) return TASKS[i]
  return null
}

// 当前世界的支线任务 + 完成状态
function list(state, now) {
  const themeId = (state && state.themeId) || 'death_stranding'
  const done = (state && state.tasks) || {}
  const t = Number(now) || Date.now()

  return TASKS.filter(function (x) { return x.themeId === themeId }).map(function (x) {
    const rec = done[x.id]
    return Object.assign({}, x, {
      done: !!rec,
      doneAt: rec ? rec.doneAt : 0,
      photoPath: rec ? rec.photo || '' : '',
      windowText: x.window ? x.window.from + '–' + x.window.to : '全天',
      windowOk: inWindow(x.window, t),
      rewardsText: (function () {
        const list = (x.rewards || []).map(describeShort).filter(Boolean)
        // 天象奖励直接挂在支线上，解锁前也要让玩家看见
        const hasWeather = (x.rewards || []).some(function (r) { return r.kind === C.REWARD_KINDS.WEATHER })
        if (hasWeather) return list
        return rec && !rec.souvenir ? list : ['拍照纪念章']
      })(),
      rewardKinds: (x.rewards || []).map(function (r) { return r.kind })
    })
  })
}

function describeShort(r) {
  if (!r || !r.kind) return ''
  if (r.kind === C.REWARD_KINDS.BUFF) return (r.buff.label || '加成') + ' +' + Math.round((r.buff.percent || 0) * 100) + '% / ' + (r.buff.durationHours || 24) + 'h'
  if (r.kind === C.REWARD_KINDS.ITEM) return '装备：' + (r.item.name || r.item.id) + (r.item.percent ? ' +' + Math.round(r.item.percent * 100) + '%' : '')
  if (r.kind === C.REWARD_KINDS.COMPANION) return '队友：' + (r.companion.name || '')
  if (r.kind === C.REWARD_KINDS.LANDMARK) return '景点 #' + (r.landmarkIndex || r.landmarkId)
  if (r.kind === C.REWARD_KINDS.WEATHER) return '天象：' + ((r.weather && r.weather.name) || '')
  return ''
}

// 同一天是否已经完成过同组任务（深大系列用）
function sameGroupDoneToday(state, group, now) {
  if (!group) return false
  const done = (state && state.tasks) || {}
  const t = Number(now) || Date.now()
  const d = new Date(t)
  const today = d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate()
  return Object.keys(done).some(function (id) {
    const task = byId(id)
    if (!task || task.group !== group) return false
    const at = Number(done[id] && done[id].doneAt) || 0
    if (!at) return false
    const dd = new Date(at)
    return (dd.getFullYear() + '-' + (dd.getMonth() + 1) + '-' + dd.getDate()) === today
  })
}

module.exports = {
  TASKS: TASKS,
  SPOTS: SPOTS,
  byId: byId,
  list: list,
  verify: verify,
  inWindow: inWindow,
  distanceM: distanceM,
  sameGroupDoneToday: sameGroupDoneToday
}



