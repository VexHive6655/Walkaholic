// journey/distances.js —— 「你走了多远」的距离对照表
//
// 步数按标称步幅换算成真实距离（不是虚拟里程），再和 12 条长线对照：
//   环球 3 条（1 万 ~ 2.2 万公里）
//   国道 3 条（G318 / G109 / G30）
//   穿越 3 条（横穿中国、纵穿中国、横穿美国）
//   登山 3 条（冈仁波齐转山 52km、EBC 130km、环勃朗峰 170km）
//
// 坐标都是城市/地标的近似位置，只用来画折线，不做导航。

// 标称步幅：成人步行约 0.72 米/步。300,000 步 ≈ 216 km。
const STEP_LENGTH_M = 0.72

const CATEGORIES = [
  { id: 'world', name: '环球', desc: '万公里级别的洲际长线' },
  { id: 'highway', name: '国道', desc: '中国几条最长的国道' },
  { id: 'cross', name: '穿越', desc: '横穿或纵穿一片大陆' },
  { id: 'mountain', name: '登山', desc: '高海拔徒步与转山' }
]

const ROUTES = [
  /* ---------------- 环球 ---------------- */
  {
    id: 'eurasia', cat: 'world', name: '亚欧大陆桥', km: 10900,
    from: '连云港', to: '鹿特丹',
    note: '沿新亚欧大陆桥一路向西，横穿七个时区',
    points: [
      { name: '连云港', lat: 34.60, lng: 119.22 },
      { name: '郑州', lat: 34.75, lng: 113.62 },
      { name: '西安', lat: 34.34, lng: 108.94 },
      { name: '兰州', lat: 36.06, lng: 103.83 },
      { name: '乌鲁木齐', lat: 43.83, lng: 87.62 },
      { name: '阿拉木图', lat: 43.24, lng: 76.89 },
      { name: '莫斯科', lat: 55.75, lng: 37.62 },
      { name: '明斯克', lat: 53.90, lng: 27.57 },
      { name: '华沙', lat: 52.23, lng: 21.01 },
      { name: '柏林', lat: 52.52, lng: 13.40 },
      { name: '鹿特丹', lat: 51.92, lng: 4.48 }
    ]
  },
  {
    id: 'southroad', cat: 'world', name: '南方丝路', km: 19800,
    from: '广州', to: '开普敦',
    note: '从南海出发，经印度洋、红海、东非一路向南',
    points: [
      { name: '广州', lat: 23.13, lng: 113.26 },
      { name: '南宁', lat: 22.82, lng: 108.32 },
      { name: '昆明', lat: 25.04, lng: 102.71 },
      { name: '曼谷', lat: 13.76, lng: 100.50 },
      { name: '新加坡', lat: 1.35, lng: 103.82 },
      { name: '科伦坡', lat: 6.93, lng: 79.86 },
      { name: '孟买', lat: 19.08, lng: 72.88 },
      { name: '迪拜', lat: 25.20, lng: 55.27 },
      { name: '开罗', lat: 30.04, lng: 31.24 },
      { name: '内罗毕', lat: -1.29, lng: 36.82 },
      { name: '开普敦', lat: -33.92, lng: 18.42 }
    ]
  },
  {
    id: 'border', cat: 'world', name: '环中国边境', km: 22000,
    from: '丹东', to: '北海',
    note: '沿着陆地边境与海岸线绕一圈',
    points: [
      { name: '丹东', lat: 40.00, lng: 124.38 },
      { name: '长白山', lat: 42.00, lng: 128.06 },
      { name: '珲春', lat: 42.87, lng: 130.36 },
      { name: '绥芬河', lat: 44.40, lng: 131.15 },
      { name: '抚远', lat: 48.36, lng: 134.29 },
      { name: '漠河', lat: 52.97, lng: 122.54 },
      { name: '满洲里', lat: 49.60, lng: 117.43 },
      { name: '二连浩特', lat: 43.65, lng: 111.98 },
      { name: '额济纳', lat: 41.96, lng: 101.07 },
      { name: '乌鲁木齐', lat: 43.83, lng: 87.62 },
      { name: '喀什', lat: 39.47, lng: 75.99 },
      { name: '狮泉河', lat: 32.50, lng: 80.10 },
      { name: '拉萨', lat: 29.65, lng: 91.14 },
      { name: '林芝', lat: 29.65, lng: 94.36 },
      { name: '昆明', lat: 25.04, lng: 102.71 },
      { name: '南宁', lat: 22.82, lng: 108.32 },
      { name: '北海', lat: 21.48, lng: 109.12 }
    ]
  },

  /* ---------------- 国道 ---------------- */
  {
    id: 'g318', cat: 'highway', name: 'G318 沪聂线', km: 5476,
    from: '上海', to: '拉萨',
    note: '中国人的景观大道，从东海之滨一路爬升到雪域高原',
    points: [
      { name: '上海', lat: 31.23, lng: 121.47 },
      { name: '武汉', lat: 30.59, lng: 114.30 },
      { name: '宜昌', lat: 30.69, lng: 111.29 },
      { name: '重庆', lat: 29.56, lng: 106.55 },
      { name: '成都', lat: 30.57, lng: 104.07 },
      { name: '雅安', lat: 30.01, lng: 103.00 },
      { name: '康定', lat: 30.05, lng: 101.96 },
      { name: '理塘', lat: 29.99, lng: 100.27 },
      { name: '芒康', lat: 29.68, lng: 98.59 },
      { name: '八宿', lat: 30.05, lng: 96.92 },
      { name: '林芝', lat: 29.65, lng: 94.36 },
      { name: '拉萨', lat: 29.65, lng: 91.14 }
    ]
  },
  {
    id: 'g109', cat: 'highway', name: 'G109 京拉线', km: 3900,
    from: '北京', to: '拉萨',
    note: '从华北平原穿过黄土高原、柴达木，翻上青藏高原',
    points: [
      { name: '北京', lat: 39.90, lng: 116.41 },
      { name: '大同', lat: 40.08, lng: 113.30 },
      { name: '呼和浩特', lat: 40.84, lng: 111.75 },
      { name: '银川', lat: 38.49, lng: 106.23 },
      { name: '中卫', lat: 37.51, lng: 105.19 },
      { name: '兰州', lat: 36.06, lng: 103.83 },
      { name: '西宁', lat: 36.62, lng: 101.78 },
      { name: '格尔木', lat: 36.40, lng: 94.90 },
      { name: '那曲', lat: 31.48, lng: 92.05 },
      { name: '拉萨', lat: 29.65, lng: 91.14 }
    ]
  },
  {
    id: 'g30', cat: 'highway', name: 'G30 连霍线', km: 4395,
    from: '连云港', to: '霍尔果斯',
    note: '横贯中国东西的主动脉，尽头就是国门',
    points: [
      { name: '连云港', lat: 34.60, lng: 119.22 },
      { name: '徐州', lat: 34.26, lng: 117.18 },
      { name: '商丘', lat: 34.41, lng: 115.65 },
      { name: '郑州', lat: 34.75, lng: 113.62 },
      { name: '洛阳', lat: 34.62, lng: 112.45 },
      { name: '西安', lat: 34.34, lng: 108.94 },
      { name: '天水', lat: 34.58, lng: 105.72 },
      { name: '兰州', lat: 36.06, lng: 103.83 },
      { name: '张掖', lat: 38.93, lng: 100.45 },
      { name: '嘉峪关', lat: 39.77, lng: 98.29 },
      { name: '哈密', lat: 42.83, lng: 93.51 },
      { name: '乌鲁木齐', lat: 43.83, lng: 87.62 },
      { name: '霍尔果斯', lat: 44.20, lng: 80.42 }
    ]
  },

  /* ---------------- 穿越 ---------------- */
  {
    id: 'cross-we', cat: 'cross', name: '横穿中国（东→西）', km: 5500,
    from: '上海', to: '阿里',
    note: '从长江口一路向西，穿过四川盆地、青藏高原到阿里',
    points: [
      { name: '上海', lat: 31.23, lng: 121.47 },
      { name: '武汉', lat: 30.59, lng: 114.30 },
      { name: '重庆', lat: 29.56, lng: 106.55 },
      { name: '成都', lat: 30.57, lng: 104.07 },
      { name: '拉萨', lat: 29.65, lng: 91.14 },
      { name: '日喀则', lat: 29.27, lng: 88.88 },
      { name: '阿里', lat: 32.50, lng: 80.10 }
    ]
  },
  {
    id: 'cross-sn', cat: 'cross', name: '纵穿中国（北→南）', km: 5000,
    from: '漠河', to: '三亚',
    note: '从最北的漠河一路南下到热带海岸',
    points: [
      { name: '漠河', lat: 52.97, lng: 122.54 },
      { name: '哈尔滨', lat: 45.80, lng: 126.53 },
      { name: '长春', lat: 43.82, lng: 125.32 },
      { name: '沈阳', lat: 41.80, lng: 123.43 },
      { name: '北京', lat: 39.90, lng: 116.41 },
      { name: '郑州', lat: 34.75, lng: 113.62 },
      { name: '武汉', lat: 30.59, lng: 114.30 },
      { name: '长沙', lat: 28.23, lng: 112.94 },
      { name: '广州', lat: 23.13, lng: 113.26 },
      { name: '三亚', lat: 18.25, lng: 109.51 }
    ]
  },
  {
    id: 'cross-us', cat: 'cross', name: '横穿美国', km: 4800,
    from: '纽约', to: '旧金山',
    note: '从东海岸穿过大平原与落基山，抵达西海岸',
    points: [
      { name: '纽约', lat: 40.71, lng: -74.01 },
      { name: '芝加哥', lat: 41.88, lng: -87.63 },
      { name: '丹佛', lat: 39.74, lng: -104.99 },
      { name: '盐湖城', lat: 40.76, lng: -111.89 },
      { name: '旧金山', lat: 37.77, lng: -122.42 }
    ]
  },

  /* ---------------- 登山 ---------------- */
  {
    id: 'kailash', cat: 'mountain', name: '冈仁波齐转山', km: 52,
    from: '塔尔钦', to: '塔尔钦',
    note: '一圈 52 公里，翻过海拔 5,600 米的卓玛拉山口',
    points: [
      { name: '塔尔钦', lat: 30.98, lng: 81.30 },
      { name: '曲古寺', lat: 31.02, lng: 81.28 },
      { name: '止热普寺', lat: 31.06, lng: 81.18 },
      { name: '卓玛拉山口', lat: 31.05, lng: 81.14 },
      { name: '祖楚寺', lat: 30.99, lng: 81.13 },
      { name: '塔尔钦', lat: 30.98, lng: 81.30 }
    ]
  },
  {
    id: 'ebc', cat: 'mountain', name: '珠峰大本营徒步', km: 130,
    from: '卢卡拉', to: '珠峰大本营',
    note: '从卢卡拉一路爬升到海拔 5,364 米的营地',
    points: [
      { name: '卢卡拉', lat: 27.69, lng: 86.71 },
      { name: '南崎巴扎', lat: 27.80, lng: 86.71 },
      { name: '腾波切', lat: 27.83, lng: 86.76 },
      { name: '丁波切', lat: 27.89, lng: 86.83 },
      { name: '罗布切', lat: 27.95, lng: 86.83 },
      { name: '戈拉克谢普', lat: 28.00, lng: 86.86 },
      { name: '珠峰大本营', lat: 28.00, lng: 86.85 }
    ]
  },
  {
    id: 'tmb', cat: 'mountain', name: '环勃朗峰 TMB', km: 170,
    from: '霞慕尼', to: '霞慕尼',
    note: '绕勃朗峰一圈，横跨法国、意大利、瑞士三国',
    points: [
      { name: '霞慕尼', lat: 45.92, lng: 6.87 },
      { name: '莱孔塔米纳', lat: 45.79, lng: 6.77 },
      { name: '库尔马约尔', lat: 45.79, lng: 6.97 },
      { name: '尚佩', lat: 45.95, lng: 6.87 },
      { name: '霞慕尼', lat: 45.92, lng: 6.87 }
    ]
  }
]

/* ---------------------------- 计算 ---------------------------- */

// 步数 -> 公里
function walkedKm(steps) {
  const n = Math.max(0, Number(steps) || 0)
  return (n * STEP_LENGTH_M) / 1000
}

function byCategory(catId) {
  return ROUTES.filter(function (r) { return r.cat === catId })
}

function routeById(id) {
  for (let i = 0; i < ROUTES.length; i++) if (ROUTES[i].id === id) return ROUTES[i]
  return null
}

// 球面距离（公里）
function distanceKm(a, b) {
  const R = 6371
  const rad = Math.PI / 180
  const dLat = (b.lat - a.lat) * rad
  const dLng = (b.lng - a.lng) * rad
  const s =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) * Math.sin(dLng / 2)
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(s)))
}

// 折线上按比例取点（用折线的几何长度做插值，和 route.km 无关）
function pointAt(route, fraction) {
  const pts = route.points || []
  if (pts.length === 0) return null
  if (pts.length === 1) return Object.assign({}, pts[0])

  const f = Math.max(0, Math.min(1, Number(fraction) || 0))
  const segs = []
  let total = 0
  for (let i = 1; i < pts.length; i++) {
    const d = distanceKm(pts[i - 1], pts[i])
    segs.push(d)
    total += d
  }
  if (total <= 0) return Object.assign({}, pts[0])

  const target = total * f
  let acc = 0
  for (let i = 0; i < segs.length; i++) {
    if (acc + segs[i] >= target) {
      const t = segs[i] > 0 ? (target - acc) / segs[i] : 0
      return {
        name: '你在这里',
        lat: pts[i].lat + (pts[i + 1].lat - pts[i].lat) * t,
        lng: pts[i].lng + (pts[i + 1].lng - pts[i].lng) * t
      }
    }
    acc += segs[i]
  }
  return Object.assign({}, pts[pts.length - 1])
}

module.exports = {
  STEP_LENGTH_M: STEP_LENGTH_M,
  CATEGORIES: CATEGORIES,
  ROUTES: ROUTES,
  walkedKm: walkedKm,
  byCategory: byCategory,
  routeById: routeById,
  pointAt: pointAt,
  distanceKm: distanceKm
}
