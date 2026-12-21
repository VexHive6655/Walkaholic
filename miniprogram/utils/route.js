// utils/route.js —— 虚拟路线数据 + 计算逻辑（地图页和首页共用，只此一份）
//
// 【设计规则】站点只维护「真实里程 km」，步数由 STEPS_PER_KM 折算出来，所以
//   各段"每公里需要多少步"永远一致，不会出现"100 km 比 130 km 还费步数"的怪事。
//
// 【STEPS_PER_KM 就是节奏旋钮】
//   100  → 1 步 ≈ 10 m（虚拟节奏，全程 15.6 万步，每天 8000 步约 20 天走完）★ 当前
//   200  → 1 步 ≈ 5 m （中等，全程 31 万步，约 40 天）
//   1333 → 1 步 ≈ 0.75 m（真实步幅，全程 208 万步，约 260 天，适合当"年度旅程"）
// 改一个数字，所有阈值和地图进度会自动重算。
//
// 里程取城市间可步行路线（G103/G104/京沪沿线 + 运河绿道）的近似值，不是直线距离。

const STEPS_PER_KM = 100

const RAW_STATIONS = [
  { index: 1, name: '北京', latitude: 39.9042, longitude: 116.4074, km: 0, note: '起点 · 天安门出发' },
  { index: 2, name: '天津', latitude: 39.0842, longitude: 117.2009, km: 130, note: '沿北运河—海河绿道' },
  { index: 3, name: '济南', latitude: 36.6512, longitude: 117.1201, km: 430, note: '泉城 · 黄河大桥' },
  { index: 4, name: '徐州', latitude: 34.2058, longitude: 117.2841, km: 740, note: '五省通衢' },
  { index: 5, name: '南京', latitude: 32.0603, longitude: 118.7969, km: 1070, note: '金陵 · 长江' },
  { index: 6, name: '苏州', latitude: 31.2989, longitude: 120.5853, km: 1280, note: '姑苏 · 运河古渡' },
  { index: 7, name: '上海', latitude: 31.2304, longitude: 121.4737, km: 1380, note: '黄浦江' },
  { index: 8, name: '杭州', latitude: 30.2741, longitude: 120.1551, km: 1560, note: '终点 · 西湖' }
]

// 由里程派生 needSteps，保证比例一致
const STATIONS = RAW_STATIONS.map(function (s) {
  return Object.assign({}, s, { needSteps: Math.round(s.km * STEPS_PER_KM) })
})

const ROUTE_KM = STATIONS[STATIONS.length - 1].km
const ROUTE_NEED = STATIONS[STATIONS.length - 1].needSteps

const ICONS = {
  done: '/images/marker-done.png',
  current: '/images/marker-current.png',
  todo: '/images/marker-todo.png'
}

function round1(n) {
  return Math.round(n * 10) / 10
}

// 根据累计步数算出：当前第几站、下一站、距离、进度百分比、虚拟里程
function getProgress(totalSteps) {
  const total = Math.max(0, Number(totalSteps) || 0)

  let station = STATIONS[0]
  for (let i = 0; i < STATIONS.length; i++) {
    if (total >= STATIONS[i].needSteps) station = STATIONS[i]
  }
  const next = STATIONS.find(function (s) { return s.needSteps > total }) || null

  const legStart = station.needSteps
  const legTotal = next ? Math.max(1, next.needSteps - legStart) : 1
  const legWalked = Math.min(legTotal, total - legStart)

  return {
    total: total,
    station: station,
    next: next,
    toNext: next ? next.needSteps - total : 0,
    // 虚拟里程：按 STEPS_PER_KM 折算回来的公里数，只用于展示
    walkedKm: round1(total / STEPS_PER_KM),
    totalKm: ROUTE_KM,
    legKm: next ? next.km - station.km : 0,
    legPercent: next ? Math.round((legWalked / legTotal) * 100) : 100,
    routePercent: Math.min(100, Math.round((total / ROUTE_NEED) * 100)),
    finished: !next
  }
}

// 折线：把站点依次连起来
function buildPolyline() {
  return [
    {
      points: STATIONS.map(function (s) { return { latitude: s.latitude, longitude: s.longitude } }),
      color: '#07C160CC',
      width: 5,
      dottedLine: false,
      arrowLine: true,
      borderColor: '#FFFFFFFF',
      borderWidth: 1
    }
  ]
}

// 标记点：已到达=绿色，当前=橙色且更大，未到达=灰色
function buildMarkers(progress) {
  const current = progress.station.index
  return STATIONS.map(function (s) {
    const reached = s.index <= current
    const isCurrent = s.index === current
    return {
      id: s.index,
      latitude: s.latitude,
      longitude: s.longitude,
      width: isCurrent ? 34 : 26,
      height: isCurrent ? 34 : 26,
      iconPath: isCurrent ? ICONS.current : (reached ? ICONS.done : ICONS.todo),
      anchor: { x: 0.5, y: 0.5 },
      zIndex: isCurrent ? 99 : s.index,
      callout: {
        content: s.index + '. ' + s.name,
        color: isCurrent ? '#FFFFFF' : '#1F2D3D',
        bgColor: isCurrent ? '#07C160' : '#FFFFFF',
        fontSize: 11,
        padding: 5,
        borderRadius: 6,
        borderWidth: 1,
        borderColor: isCurrent ? '#07C160' : '#E5E9F2',
        display: 'ALWAYS',
        textAlign: 'center'
      }
    }
  })
}

// 让地图自动缩放到能装下整条路线
function buildIncludePoints() {
  return STATIONS.map(function (s) { return { latitude: s.latitude, longitude: s.longitude } })
}

module.exports = {
  STATIONS: STATIONS,
  STEPS_PER_KM: STEPS_PER_KM,
  ROUTE_KM: ROUTE_KM,
  ROUTE_NEED: ROUTE_NEED,
  getProgress: getProgress,
  buildPolyline: buildPolyline,
  buildMarkers: buildMarkers,
  buildIncludePoints: buildIncludePoints
}
