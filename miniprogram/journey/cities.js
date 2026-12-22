// journey/cities.js —— 多城市景点映射（深圳 / 北京 / 重庆）
//
// 设计：
//   * 不申请定位权限：城市由用户在「支线任务」「色彩试炼」页手动选择，只存本地（换机重置）。
//   * 支线任务：按「地点 key」把深圳的 12 个点位映射到当前城市的对等景点（名称 + 坐标）；
//     3 个标题带深圳地名的任务、以及含深圳地标的拍照提示，按城市覆盖文案。
//   * 色彩试炼：11 个固定试炼（id 0–10）按城市覆盖 地点 / 地铁 / 目标 / 灵感；id 11 通用收官，不覆盖。
//   * 深圳沿用 tasks.js 的 SPOTS 原数据；北京 / 重庆坐标为人工整理的近似值，可在此校准。
//   * 世界、景点图鉴、天象、色彩等与城市无关，不在此模块。

const KEY = 'walkaholic_city_v1'
const VERSION = 1

const CITIES = [
  { id: 'shenzhen', name: '深圳' },
  { id: 'beijing', name: '北京' },
  { id: 'chongqing', name: '重庆' }
]
const DEFAULT_CITY = 'shenzhen'

const tasks = require('./tasks')

// 深圳点位沿用 tasks.SPOTS（单一数据源）
const SZ = {}
Object.keys(tasks.SPOTS).forEach(function (k) {
  const s = tasks.SPOTS[k]
  SZ[k] = { name: s.name, lat: s.lat, lng: s.lng }
})

const SPOTS = {
  shenzhen: SZ,
  beijing: {
    bay: { name: '奥林匹克森林公园 · 南园', lat: 40.017, lng: 116.391 },
    talent: { name: '什刹海 · 银锭桥', lat: 39.9406, lng: 116.385 },
    shekou: { name: '三里屯太古里', lat: 39.935, lng: 116.4545 },
    nantou: { name: '前门大街 · 正阳门', lat: 39.8996, lng: 116.3975 },
    lixiang: { name: '地坛公园 · 银杏大道', lat: 39.9528, lng: 116.4075 },
    qianhai: { name: '798 艺术区', lat: 39.984, lng: 116.495 },
    szuLiberal: { name: '北京大学 · 静园草坪', lat: 39.9944, lng: 116.3062 },
    szuLibrary: { name: '北京大学 · 图书馆', lat: 39.9931, lng: 116.308 },
    szuAzalea: { name: '北京大学 · 博雅塔', lat: 39.9938, lng: 116.3085 },
    szuLychee: { name: '北京大学 · 燕南园', lat: 39.9925, lng: 116.3055 },
    szuLake: { name: '北京大学 · 未名湖', lat: 39.9948, lng: 116.3072 },
    wutong: { name: '香山公园 · 香炉峰', lat: 39.9905, lng: 116.1902 }
  },
  chongqing: {
    bay: { name: '南滨路 · 长嘉汇', lat: 29.557, lng: 106.593 },
    talent: { name: '洪崖洞 · 嘉陵江边', lat: 29.5628, lng: 106.578 },
    shekou: { name: '解放碑 · 步行街', lat: 29.563, lng: 106.577 },
    nantou: { name: '磁器口古镇 · 正街', lat: 29.581, lng: 106.45 },
    lixiang: { name: '鹅岭公园 · 两江亭', lat: 29.553, lng: 106.55 },
    qianhai: { name: '重庆中央公园 · 大草坪', lat: 29.727, lng: 106.533 },
    szuLiberal: { name: '重庆大学 · 主教学楼', lat: 29.562, lng: 106.46 },
    szuLibrary: { name: '重庆大学 · 图书馆', lat: 29.5628, lng: 106.461 },
    szuAzalea: { name: '重庆大学 · 民主湖', lat: 29.5622, lng: 106.4592 },
    szuLychee: { name: '重庆大学 · 团结广场', lat: 29.561, lng: 106.4605 },
    szuLake: { name: '重庆大学 · 钟塔', lat: 29.5635, lng: 106.4608 },
    wutong: { name: '缙云山 · 狮子峰', lat: 29.826, lng: 106.388 }
  }
}

// 标题里带深圳地名的 3 个任务：按城市换标题
const TASK_TITLE = {
  beijing: {
    'ds-q5': '打卡：雾起什刹海',
    'lotr-q6': '拍摄：未名湖的雨',
    'xyj-q5': '拍摄：京城初雪'
  },
  chongqing: {
    'ds-q5': '打卡：雾起山城',
    'lotr-q6': '拍摄：钟塔的雨',
    'xyj-q5': '拍摄：山城初雪'
  }
}

// 拍照提示：16 个支线都按城市改写，避免出现深圳专属地标
const TASK_HINT = {
  beijing: {
    'ds-q1': '拍湖面、跑道、夕阳都行',
    'ds-q2': '拍银锭桥、湖面、柳树',
    'ds-q3': '拍草坪、老建筑、林荫道',
    'ds-q4': '拍街景、店铺招牌、人流',
    'ds-q5': '拍街景、树影、雾景',
    'lotr-q1': '拍湖面、栈道、夕阳都行',
    'lotr-q2': '拍图书馆立面、台阶、书架',
    'lotr-q3': '拍塔影、石阶、花丛',
    'lotr-q4': '拍正阳门、青砖墙、牌匾',
    'lotr-q5': '拍云海、山脊、日出',
    'lotr-q6': '拍湖面、树影、雨丝',
    'xyj-q1': '拍城门、老街',
    'xyj-q2': '拍老屋、树影、校道',
    'xyj-q3': '拍银杏林、步道、光影',
    'xyj-q4': '拍艺术装置、涂鸦、街区',
    'xyj-q5': '拍艺术装置、街景、雪景（或天空）'
  },
  chongqing: {
    'ds-q1': '拍江面、大桥、夕阳都行',
    'ds-q2': '拍吊脚楼、江面、草坪',
    'ds-q3': '拍教学楼、林荫道、指示牌',
    'ds-q4': '拍解放碑、街景、人流',
    'ds-q5': '拍街景、树影、雾景',
    'lotr-q1': '拍大桥、江面、夕阳都行',
    'lotr-q2': '拍图书馆立面、台阶、书架',
    'lotr-q3': '拍湖岸、树影、石阶',
    'lotr-q4': '拍古镇牌坊、青砖墙、牌匾',
    'lotr-q5': '拍云海、山脊、日出',
    'lotr-q6': '拍钟塔、树影、雨丝',
    'xyj-q1': '拍牌坊、老街',
    'xyj-q2': '拍广场、树影、校道',
    'xyj-q3': '拍两江亭、步道、光影',
    'xyj-q4': '拍大草坪、步道、天际线',
    'xyj-q5': '拍大草坪、步道、雪景（或天空）'
  }
}

// 色彩试炼（id 0–10）按城市覆盖：地点 / 地铁 / 目标 / 灵感
const TRIALS = {
  beijing: {
    0: { place: '景山公园 · 万春亭', metro: '8 号线 · 什刹海站', goal: '慢悠悠走上景山万春亭（约 20–30 分钟），吹吹风看故宫中轴线', inspiration: '拍一张晴空下的故宫屋顶或草地' },
    1: { place: '后海 · 什刹海', metro: '8 号线 · 什刹海站', goal: '绕后海慢走 1 圈（约 3,000–4,000 步），顺便买杯咖啡歇脚', inspiration: '拍湖面倒影、银锭桥或树影' },
    2: { place: '玉渊潭公园 · 樱花园', metro: '1 号线 · 军事博物馆站', goal: '在樱树林荫下散步 30 分钟，完成当月色彩拍照的第一格', inspiration: '拍新绿嫩叶、樱花树或林间光斑' },
    3: { place: '北京园博园 · 锦绣谷', metro: '14 号线 · 园博园站', goal: '逛一逛春日花海与园林小径，累计满 5,000 步', inspiration: '拍粉色/彩色花丛或古风园林窗框' },
    4: { place: '奥林匹克森林公园 · 奥海', metro: '8 号线 · 森林公园南门站', goal: '沿着平缓的湖边栈道走 2 公里，等一场湖边日落', inspiration: '拍湖面、水鸟或橘色晚霞' },
    5: { place: '亮马河 · 三里屯滨河步道', metro: '10 号线 · 团结湖站', goal: '傍晚 7 点后再出门，绕河景与广场轻松夜走 3,000 步', inspiration: '拍霓虹倒影、河面灯光或夜色剪影' },
    6: { place: '天坛公园 · 古柏大道', metro: '5 号线 · 天坛东门站', goal: '全程走在浓密树荫下散步 40 分钟，不晒太阳也能凑步数', inspiration: '拍头顶茂密的古柏绿荫或红墙' },
    7: { place: '颐和园 · 昆明湖', metro: '4 号线 · 北宫门站', goal: '沿昆明湖东堤走一段平缓绿道（约 4,000 步即折返）', inspiration: '拍湖面、石桥或草坡' },
    8: { place: '798 艺术区', metro: '14 号线 · 将台站', goal: '穿行在艺术区老街与小广场，发现没去过的小角落', inspiration: '拍红砖老墙、复古招牌或涂鸦' },
    9: { place: '朝阳公园 · 大草坪', metro: '14 号线 · 朝阳公园站', goal: '傍晚在大草坪散步 4,000 步，顺便坐下来吹风发呆', inspiration: '拍草坪夜景、树影或晚霞' },
    10: { place: '香山公园 · 香炉峰', metro: '西郊线 · 香山站', goal: '只走最轻松的一段山道/林荫道，不求登顶，满 6,000 步即可', inspiration: '拍山道石阶、山间树干或红叶' }
  },
  chongqing: {
    0: { place: '鹅岭公园 · 两江亭', metro: '1 号线 · 鹅岭站', goal: '慢悠悠爬上鹅岭两江亭（约 20–30 分钟），吹吹风看两江交汇', inspiration: '拍一张两江交汇的天际线或草地' },
    1: { place: '重庆中央公园 · 镜湖', metro: '10 号线 · 中央公园站', goal: '绕镜湖慢走 1 圈（约 3,000–4,000 步），顺便买杯咖啡歇脚', inspiration: '拍湖面倒影、白色栈桥或树影' },
    2: { place: '彩云湖国家湿地公园', metro: '环线 · 彩云湖站', goal: '在树荫下散步 30 分钟，完成当月色彩拍照的第一格', inspiration: '拍新绿嫩叶、水杉林或林间光斑' },
    3: { place: '重庆园博园', metro: '3 号线 · 园博园站', goal: '逛一逛春日花海与园林小径，累计满 5,000 步', inspiration: '拍粉色/彩色花丛或古风园林窗框' },
    4: { place: '南滨路 · 长嘉汇', metro: '环线 · 弹子石站', goal: '沿着平缓的滨江步道走 2 公里，等一场江上日落', inspiration: '拍江面、轮渡或橘色晚霞' },
    5: { place: '洪崖洞 · 嘉陵江滨江路', metro: '2 号线 · 临江门站', goal: '傍晚 7 点后再出门，绕江景与广场轻松夜走 3,000 步', inspiration: '拍吊脚楼灯光、江面倒影或夜色剪影' },
    6: { place: '南山植物园', metro: '3 号线 · 南坪站（转公交）', goal: '全程走在浓密树荫下散步 40 分钟，不晒太阳也能凑步数', inspiration: '拍头顶茂密的绿叶穹顶或林间小路' },
    7: { place: '照母山森林公园', metro: '5 号线 · 重光站', goal: '走一段平缓的山林绿道（约 4,000 步即折返）', inspiration: '拍林间蓝天、草坡或步道' },
    8: { place: '磁器口古镇 · 正街', metro: '1 号线 · 磁器口站', goal: '穿行在古镇老街小巷，发现没去过的小角落', inspiration: '拍红砖老墙、复古招牌或吊脚楼' },
    9: { place: '江北嘴中央公园 · 草坪', metro: '6 号线 · 大剧院站', goal: '傍晚在江边大草坪散步 4,000 步，顺便坐下来吹风发呆', inspiration: '拍大剧院夜景、江风芦苇或晚霞' },
    10: { place: '缙云山 · 黛湖步道', metro: '6 号线 · 北碚站（转公交）', goal: '只走最轻松的一段山道/林荫道，不求登顶，满 6,000 步即可', inspiration: '拍木栈道、山间树干或石阶纹理' }
  }
}

// 深大系列（group: szu）在各城市的名字
const GROUP_TEXT = {
  shenzhen: { szu: '深大系列' },
  beijing: { szu: '北大系列' },
  chongqing: { szu: '重大系列' }
}

/* ---------------------------- 城市选择（本地记忆） ---------------------------- */

let demoMode = false
function setDemo(on) { demoMode = !!on }
function keyOf() { return demoMode ? KEY + '_demo' : KEY }

function exists(id) {
  for (let i = 0; i < CITIES.length; i++) if (CITIES[i].id === id) return true
  return false
}
function list() { return CITIES.slice() }
function nameOf(id) {
  for (let i = 0; i < CITIES.length; i++) if (CITIES[i].id === id) return CITIES[i].name
  return ''
}
function indexOf(id) {
  for (let i = 0; i < CITIES.length; i++) if (CITIES[i].id === id) return i
  return 0
}
function current() {
  let v = ''
  try { v = wx.getStorageSync(keyOf()) } catch (e) { v = '' }
  return exists(v) ? v : DEFAULT_CITY
}
function setCurrent(id) {
  if (!exists(id)) return false
  try { wx.setStorageSync(keyOf(), id) } catch (e) { return false }
  return true
}

/* ---------------------------- 支线 / 试炼解析 ---------------------------- */

const SZ_NAME_TO_KEY = {}
Object.keys(SZ).forEach(function (k) { SZ_NAME_TO_KEY[SZ[k].name] = k })

// 任务 → 地点 key（优先用 task.spotKey；否则按深圳地点名反查）
function spotKeyFor(task) {
  if (!task) return ''
  if (task.spotKey && SZ[task.spotKey]) return task.spotKey
  return SZ_NAME_TO_KEY[task.subtitle] || SZ_NAME_TO_KEY[task.spot] || ''
}

function spotFor(cityId, key) {
  const map = SPOTS[exists(cityId) ? cityId : DEFAULT_CITY] || SPOTS[DEFAULT_CITY]
  const s = map && map[key]
  return s ? { name: s.name, lat: s.lat, lng: s.lng } : null
}

function taskTitle(cityId, taskId) {
  const m = TASK_TITLE[cityId]
  return (m && m[taskId]) || ''
}

function taskHint(cityId, taskId) {
  const m = TASK_HINT[cityId]
  return (m && m[taskId]) || ''
}

function trialFor(cityId, trialId) {
  const m = TRIALS[cityId]
  return (m && m[trialId]) || null
}

function groupText(cityId, group) {
  if (!group) return ''
  const m = GROUP_TEXT[exists(cityId) ? cityId : DEFAULT_CITY]
  return (m && m[group]) || ''
}

module.exports = {
  KEY: KEY,
  VERSION: VERSION,
  CITIES: CITIES,
  DEFAULT_CITY: DEFAULT_CITY,
  SPOTS: SPOTS,
  TRIALS: TRIALS,
  TASK_TITLE: TASK_TITLE,
  TASK_HINT: TASK_HINT,
  setDemo: setDemo,
  keyOf: keyOf,
  current: current,
  setCurrent: setCurrent,
  list: list,
  nameOf: nameOf,
  indexOf: indexOf,
  exists: exists,
  spotKeyFor: spotKeyFor,
  spotFor: spotFor,
  taskTitle: taskTitle,
  taskHint: taskHint,
  trialFor: trialFor,
  groupText: groupText
}
