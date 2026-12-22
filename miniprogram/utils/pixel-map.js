// utils/pixel-map.js —— 「我走了多远」像素地图：可爱明快的复古 RPG 像素世界
//
// 参考 walkaholic_12.md + 矢量 LOD 思路：
//   * 新调色板：浅海近岸过渡色 + 鼠尾草绿草原 + 暖沙黄戈壁 + 灰蓝雪山 + 亮白雪 + 统一深色描边
//   * createMapCamera()：双指缩放 1.0x~3.5x、单指拖拽、边界限制
//   * 「混合矢量-像素 LOD」：getDetailLevel(scale) 0→1（1.3x 起、2.8x 满）
//       - 低倍：纯整数像素块 + 像素点阵步道 + 像素小图标（经典干净）
//       - 放大：步道平滑成 Catmull-Rom/贝塞尔矢量路（深色路基 + 金色路面 + 米白虚线）；
//               地形图标切换为矢量线稿（山体受光面 + 雪线、圆树冠 + 高光、风车梯形塔 + 旋转叶片）；
//               海岸线用 map-coast.js 的矢量环（从底图提取）描边 + 浅海光晕；
//               底图位图在高倍时打开双线性平滑，不再是大色块马赛克；
//               登山线按「屏幕逻辑像素恒定」重新采样高程 → 放大后等高线越来越密，
//               并叠加 marching squares 矢量等高线。
//   * 动效：浪花起伏、风车旋转、当前进度点呼吸、白云缓慢飘过（<2.4x 可见）
//
// 两种底图（保持原有真实路线投影）：
//   1) world / highway / cross：Natural Earth 像素世界底图 pixel-world.png（1440×720）
//   2) mountain：像素等高线地形（value-noise + 等高线）

const WORLD_W = 1440
const WORLD_H = 720
const INK = '#231f34'

const PALETTE = {
  deepSea: '#254b5c',
  shallowSea: '#3b7382',
  foam: '#b8e3e6',
  landBase: '#78a665',
  landLight: '#92bf78',
  desert: '#d9b56c',
  desertDark: '#bd9650',
  mountain: '#6b7078',
  mountainLight: '#8e949c',
  snow: '#f2f5f7',
  roadDone: '#ffd166',
  roadTodo: '#f4e8c1',
  cloud: 'rgba(255, 250, 240, 0.55)'
}

/* ------------------------------ 小工具 ------------------------------ */

function clamp(v, a, b) { return Math.max(a, Math.min(b, v)) }

function r(ctx, x, y, w, h, color) {
  ctx.fillStyle = color
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h))
}

function strSeed(s) {
  let h = 2166136261
  s = String(s || '')
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

function makeRng(seed) {
  let a = (seed >>> 0) || 1
  return function () {
    a = (Math.imul(a, 1664525) + 1013904223) >>> 0
    return a / 4294967296
  }
}

// 矢量/细节权重：0 = 纯像素总览，1 = 完全矢量/细节模式（1.3x 起过渡，2.8x 满）
function getDetailLevel(scale) {
  return Math.max(0, Math.min(1, ((Number(scale) || 1) - 1.3) / 1.5))
}

/* ------------------------------ 地图相机 ------------------------------ */

// 视口（base 坐标 = 未缩放时的整块画布 W×H）上的缩放 / 平移控制器。
// 单指拖拽方向是「拖动地图」：手指右移，视野中心左移。
function createMapCamera(W, H) {
  return {
    W: W,
    H: H,
    cx: W / 2,
    cy: H / 2,
    scale: 1.0,
    minScale: 1.0,
    maxScale: 3.5,

    reset() {
      this.cx = this.W / 2
      this.cy = this.H / 2
      this.scale = 1.0
    },

    pan(dx, dy) {
      if (!isFinite(dx) || !isFinite(dy)) return
      this.cx -= dx / this.scale
      this.cy -= dy / this.scale
      this.clamp()
    },

    zoomAt(factor, sx, sy) {
      if (!isFinite(factor) || !isFinite(sx) || !isFinite(sy) || factor <= 0) return
      const next = Math.max(this.minScale, Math.min(this.maxScale, this.scale * factor))
      const wx = this.cx + (sx - this.W / 2) / this.scale
      const wy = this.cy + (sy - this.H / 2) / this.scale
      this.scale = next
      this.cx = wx - (sx - this.W / 2) / this.scale
      this.cy = wy - (sy - this.H / 2) / this.scale
      this.clamp()
    },

    clamp() {
      if (this.scale <= 1) {
        this.cx = this.W / 2
        this.cy = this.H / 2
        return
      }
      const halfW = this.W / (2 * this.scale)
      const halfH = this.H / (2 * this.scale)
      this.cx = Math.max(halfW, Math.min(this.W - halfW, this.cx))
      this.cy = Math.max(halfH, Math.min(this.H - halfH, this.cy))
    },

    resize(W, H) {
      this.W = W
      this.H = H
      this.reset()
    }
  }
}

// 相机兜底：中心/缩放出现 NaN 或越界时退回 1.0x 居中
function safeCam(cam, W, H) {
  if (!cam || !isFinite(cam.cx) || !isFinite(cam.cy) || !isFinite(cam.scale) || cam.scale < cam.minScale) {
    return createMapCamera(W, H)
  }
  return cam
}

/* ------------------------------ 矢量海岸线 ------------------------------ */

let COAST_RINGS = []
const COAST_BBOX = []
try {
  const coast = require('./map-coast')
  COAST_RINGS = (coast && coast.rings) || []
  for (let k = 0; k < COAST_RINGS.length; k++) {
    const ring = COAST_RINGS[k]
    let minx = 1e9, maxx = -1e9, miny = 1e9, maxy = -1e9
    for (let i = 0; i < ring.length; i += 2) {
      const x = ring[i] / 2, y = ring[i + 1] / 2
      if (x < minx) minx = x
      if (x > maxx) maxx = x
      if (y < miny) miny = y
      if (y > maxy) maxy = y
    }
    COAST_BBOX.push([minx, maxx, miny, maxy])
  }
} catch (e) { COAST_RINGS = [] }

// 海岸线：底图 4px/度 → lng = px/4 - 180, lat = 90 - py/4；与位图共用 worldView 投影。
function drawCoast(ctx, cam, W, H, view, detail) {
  if (!COAST_RINGS.length || detail <= 0.03) return
  const s = cam.scale || 1
  const alpha = Math.min(1, detail)
  const ax = view.scale / 4
  const bx = (-180 - view.lngMin) * view.scale
  const ay = view.scale / 4
  const by = (view.latMax - 90) * view.scale
  const halfW = W / 2, halfH = H / 2

  const trace = function () {
    ctx.beginPath()
    for (let k = 0; k < COAST_RINGS.length; k++) {
      const b = COAST_BBOX[k]
      // 屏幕包围盒粗筛
      const sx0 = (b[0] * ax + bx - cam.cx) * s + halfW
      const sx1 = (b[1] * ax + bx - cam.cx) * s + halfW
      const sy0 = (b[2] * ay + by - cam.cy) * s + halfH
      const sy1 = (b[3] * ay + by - cam.cy) * s + halfH
      if (sx1 < -8 || sx0 > W + 8 || sy1 < -8 || sy0 > H + 8) continue
      const ring = COAST_RINGS[k]
      for (let i = 0; i < ring.length; i += 2) {
        const px = ring[i] / 2, py = ring[i + 1] / 2
        const x = (px * ax + bx - cam.cx) * s + halfW
        const y = (py * ay + by - cam.cy) * s + halfH
        if (i === 0) ctx.moveTo(x, y)
        else ctx.lineTo(x, y)
      }
      ctx.closePath()
    }
  }

  ctx.save()
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  // 浅海水波等深线（宽而淡的青色光晕）
  ctx.globalAlpha = alpha * 0.5
  trace()
  ctx.strokeStyle = PALETTE.foam
  ctx.lineWidth = Math.max(2.5, s * 1.8)
  ctx.stroke()
  // 深紫黑矢量描边（海岸线本体）
  ctx.globalAlpha = alpha * 0.9
  trace()
  ctx.strokeStyle = INK
  ctx.lineWidth = Math.max(0.9, s * 0.45)
  ctx.stroke()
  ctx.globalAlpha = 1
  ctx.restore()
}

/* ------------------------------ 像素地形小图标 ------------------------------ */

const TERRAIN_DRAWERS = {
  tree(ctx, x, y, s) {
    r(ctx, x - s, y - s * 2, s * 2, s * 2, INK)
    r(ctx, x - s * 0.6, y - s * 1.6, s * 1.2, s * 1.2, '#4a7a42')
    r(ctx, x - s * 0.6, y - s * 1.6, s * 0.6, s * 0.6, '#6da859')
    r(ctx, x - s * 0.2, y, s * 0.4, s * 0.8, '#5c3c24')
  },

  mountain(ctx, x, y, s, hasSnow) {
    r(ctx, x - s * 2, y, s * 4, s, INK)
    r(ctx, x - s * 1.5, y - s, s * 3, s, PALETTE.mountain)
    r(ctx, x - s * 1.5, y - s, s * 1.2, s, PALETTE.mountainLight)
    r(ctx, x - s, y - s * 2, s * 2, s, hasSnow ? PALETTE.snow : PALETTE.mountainLight)
    if (hasSnow) r(ctx, x - s * 0.5, y - s * 2.5, s, s * 0.8, '#ffffff')
  },

  cactus(ctx, x, y, s) {
    r(ctx, x - s * 0.4, y - s * 2, s * 0.8, s * 2, '#46824b')
    r(ctx, x - s, y - s * 1.4, s * 0.6, s * 0.5, '#46824b')
    r(ctx, x + s * 0.4, y - s * 1.2, s * 0.6, s * 0.5, '#3b6e3f')
  },

  wave(ctx, x, y, s, tick) {
    const shift = Math.sin(tick * 0.06 + x * 0.1) > 0 ? 1 : 0
    r(ctx, x + shift * s * 0.4, y, s * 1.4, s * 0.5, PALETTE.foam)
  },

  windmill(ctx, x, y, s, tick) {
    r(ctx, x - s, y - s * 2.5, s * 2, s * 2.5, INK)
    r(ctx, x - s * 0.7, y - s * 2.2, s * 1.4, s * 2.2, '#e8dcc8')
    r(ctx, x - s * 0.7, y - s * 2.6, s * 1.4, s * 0.6, '#c44d3b')
    const cross = (tick >> 4) % 2 === 0
    const bx = x
    const by = y - s * 1.8
    if (cross) {
      r(ctx, bx - s * 1.8, by - s * 0.2, s * 3.6, s * 0.4, '#f5f0e6')
      r(ctx, bx - s * 0.2, by - s * 1.8, s * 0.4, s * 3.6, '#f5f0e6')
    } else {
      r(ctx, bx - s * 1.3, by - s * 1.3, s * 0.6, s * 0.6, '#f5f0e6')
      r(ctx, bx + s * 0.7, by - s * 1.3, s * 0.6, s * 0.6, '#f5f0e6')
      r(ctx, bx - s * 1.3, by + s * 0.7, s * 0.6, s * 0.6, '#f5f0e6')
      r(ctx, bx + s * 0.7, by + s * 0.7, s * 0.6, s * 0.6, '#f5f0e6')
    }
  }
}

/* ------------------------------ 矢量地形线稿（高倍率） ------------------------------ */

function roundRectPath(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + rr, y)
  ctx.lineTo(x + w - rr, y)
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr)
  ctx.lineTo(x + w, y + h - rr)
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h)
  ctx.lineTo(x + rr, y + h)
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr)
  ctx.lineTo(x, y + rr)
  ctx.quadraticCurveTo(x, y, x + rr, y)
  ctx.closePath()
}

function vectorMountain(ctx, x, y, s) {
  ctx.save()
  ctx.translate(x, y)
  ctx.strokeStyle = INK
  ctx.lineWidth = Math.max(1, s * 0.18)
  // 主山体
  ctx.beginPath()
  ctx.moveTo(-s * 1.6, 0)
  ctx.lineTo(0, -s * 2.2)
  ctx.lineTo(s * 1.6, 0)
  ctx.closePath()
  ctx.fillStyle = PALETTE.mountain
  ctx.fill()
  ctx.stroke()
  // 左侧受光亮面
  ctx.beginPath()
  ctx.moveTo(-s * 1.6, 0)
  ctx.lineTo(0, -s * 2.2)
  ctx.lineTo(-s * 0.2, 0)
  ctx.closePath()
  ctx.fillStyle = PALETTE.mountainLight
  ctx.fill()
  // 锯齿雪线
  ctx.beginPath()
  ctx.moveTo(-s * 0.65, -s * 1.3)
  ctx.lineTo(0, -s * 2.2)
  ctx.lineTo(s * 0.65, -s * 1.3)
  ctx.lineTo(s * 0.2, -s * 1.15)
  ctx.lineTo(-s * 0.15, -s * 1.35)
  ctx.closePath()
  ctx.fillStyle = PALETTE.snow
  ctx.fill()
  ctx.stroke()
  ctx.restore()
}

function vectorTree(ctx, x, y, s) {
  ctx.save()
  ctx.translate(x, y)
  // 树干
  ctx.fillStyle = '#5c3c24'
  ctx.fillRect(-s * 0.2, -s * 0.6, s * 0.4, s * 0.8)
  // 圆润树冠
  ctx.beginPath()
  ctx.arc(0, -s * 1.1, s * 0.9, 0, Math.PI * 2)
  ctx.fillStyle = '#4a7a42'
  ctx.fill()
  ctx.strokeStyle = INK
  ctx.lineWidth = Math.max(1, s * 0.18)
  ctx.stroke()
  // 高光
  ctx.beginPath()
  ctx.arc(-s * 0.25, -s * 1.3, s * 0.35, 0, Math.PI * 2)
  ctx.fillStyle = '#6da859'
  ctx.fill()
  ctx.restore()
}

function vectorCactus(ctx, x, y, s) {
  ctx.save()
  ctx.translate(x, y)
  ctx.strokeStyle = INK
  ctx.lineWidth = Math.max(1, s * 0.18)
  ctx.fillStyle = '#46824b'
  // 主干
  roundRectPath(ctx, -s * 0.45, -s * 2.2, s * 0.9, s * 2.2, s * 0.42)
  ctx.fill(); ctx.stroke()
  // 左臂
  roundRectPath(ctx, -s * 1.2, -s * 1.55, s * 0.62, s * 0.55, s * 0.26)
  ctx.fill(); ctx.stroke()
  roundRectPath(ctx, -s * 1.2, -s * 1.55, s * 0.55, s * 1.05, s * 0.26)
  ctx.fill(); ctx.stroke()
  // 右臂
  ctx.fillStyle = '#3b6e3f'
  roundRectPath(ctx, s * 0.6, -s * 1.3, s * 0.62, s * 0.5, s * 0.24)
  ctx.fill(); ctx.stroke()
  roundRectPath(ctx, s * 0.67, -s * 1.3, s * 0.55, s * 0.9, s * 0.24)
  ctx.fill(); ctx.stroke()
  ctx.restore()
}

function vectorWave(ctx, x, y, s, tick) {
  const shift = Math.sin((tick || 0) * 0.06 + x * 0.05) * s * 0.22
  ctx.save()
  ctx.translate(x + shift, y)
  ctx.strokeStyle = PALETTE.foam
  ctx.lineWidth = Math.max(1.2, s * 0.3)
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(-s * 1.25, 0)
  ctx.quadraticCurveTo(-s * 0.55, -s * 0.7, 0, 0)
  ctx.quadraticCurveTo(s * 0.55, s * 0.7, s * 1.25, 0)
  ctx.stroke()
  ctx.beginPath()
  ctx.moveTo(-s * 1.9, s * 0.9)
  ctx.quadraticCurveTo(-s * 1.35, s * 0.35, -s * 0.8, s * 0.9)
  ctx.stroke()
  ctx.restore()
}

function vectorWindmill(ctx, x, y, s, tick) {
  ctx.save()
  ctx.translate(x, y)
  ctx.strokeStyle = INK
  ctx.lineWidth = Math.max(1, s * 0.18)
  // 梯形塔身
  ctx.beginPath()
  ctx.moveTo(-s * 0.7, 0)
  ctx.lineTo(-s * 0.4, -s * 2.2)
  ctx.lineTo(s * 0.4, -s * 2.2)
  ctx.lineTo(s * 0.7, 0)
  ctx.closePath()
  ctx.fillStyle = '#e8dcc8'
  ctx.fill()
  ctx.stroke()
  // 红色圆顶
  ctx.beginPath()
  ctx.arc(0, -s * 2.2, s * 0.45, Math.PI, 0)
  ctx.closePath()
  ctx.fillStyle = '#c44d3b'
  ctx.fill()
  ctx.stroke()
  // 旋转叶片
  ctx.save()
  ctx.translate(0, -s * 2.0)
  ctx.rotate((tick || 0) * 0.025)
  ctx.strokeStyle = '#f5f0e6'
  ctx.lineWidth = Math.max(1.5, s * 0.32)
  for (let i = 0; i < 4; i++) {
    ctx.rotate(Math.PI / 2)
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.lineTo(0, -s * 1.6)
    ctx.stroke()
  }
  ctx.restore()
  ctx.restore()
}

function drawVectorTerrain(ctx, items, cam, W, H, tick) {
  const s = cam.scale || 1
  for (let i = 0; i < items.length; i++) {
    const it = items[i]
    if (s < (it.minScale || 1.0)) continue
    const sx = (it.x - cam.cx) * s + W / 2
    const sy = (it.y - cam.cy) * s + H / 2
    if (sx < -50 || sx > W + 50 || sy < -50 || sy > H + 50) continue
    const size = it.size * s * 0.75
    if (size < 1.5) continue
    if (it.type === 'mountain') vectorMountain(ctx, sx, sy, size)
    else if (it.type === 'tree') vectorTree(ctx, sx, sy, size)
    else if (it.type === 'cactus') vectorCactus(ctx, sx, sy, size)
    else if (it.type === 'wave') vectorWave(ctx, sx, sy, size, tick)
    else if (it.type === 'windmill') vectorWindmill(ctx, sx, sy, size, tick)
  }
}

/* ------------------------------ 像素地形散布 ------------------------------ */

// 在路线附近散布地形小图标（base 坐标），由路线 id 决定种子 → 每条线固定不变。
// 每个图标有 minScale：缩放到该倍率才显现（LOD 分级）。
function scatterTerrain(route, basePts, W, H, isTopo) {
  const rnd = makeRng(strSeed(route.id || 'route') + 97)
  const items = []
  const pts = basePts && basePts.length ? basePts : [[W / 2, H / 2]]
  const n = isTopo ? 10 : 18
  const alpine = isTopo || route.cat === 'mountain' || route.id === 'g318' || route.id === 'g109'
  const coastal = route.cat === 'world' || route.id === 'cross-us' || route.id === 'cross-sn'

  for (let i = 0; i < n; i++) {
    const si = Math.floor(rnd() * pts.length)
    const a = pts[Math.min(si, pts.length - 1)]
    const b = pts[Math.min(si + 1, pts.length - 1)]
    const t = rnd()
    const x = a[0] + (b[0] - a[0]) * t + (rnd() - 0.5) * W * 0.22
    const y = a[1] + (b[1] - a[1]) * t + (rnd() - 0.5) * H * 0.30
    const lat = route.points && route.points[si] ? route.points[si].lat : 30
    const absLat = Math.abs(lat)
    const roll = rnd()
    const roll2 = rnd()
    let type = 'tree'
    let size = 3
    let minScale = 1.15

    if (alpine) {
      if (roll < 0.5) { type = 'mountain'; size = 5 + Math.floor(roll2 * 3); minScale = 1.0 }
      else if (roll < 0.85) { type = 'tree'; size = 3; minScale = 1.2 }
      else { type = 'mountain'; size = 4; minScale = 1.25 }
    } else if (absLat >= 42) {
      if (roll < 0.45) { type = 'tree'; size = 3; minScale = 1.15 }
      else if (roll < 0.8) { type = 'mountain'; size = 4 + Math.floor(roll2 * 3); minScale = 1.05 }
      else { type = 'tree'; size = 4; minScale = 1.35 }
    } else if (absLat >= 22) {
      if (roll < 0.32) { type = 'tree'; size = 3; minScale = 1.15 }
      else if (roll < 0.68) { type = 'cactus'; size = 3; minScale = 1.2 }
      else if (roll < 0.88 || !coastal) { type = 'mountain'; size = 4; minScale = 1.05 }
      else { type = 'wave'; size = 4; minScale = 1.25 }
    } else {
      if (roll < 0.4) { type = 'tree'; size = 3; minScale = 1.15 }
      else if (roll < 0.7 && coastal) { type = 'wave'; size = 4; minScale = 1.2 }
      else if (roll < 0.88) { type = 'cactus'; size = 3; minScale = 1.2 }
      else { type = 'mountain'; size = 4; minScale = 1.1 }
    }

    items.push({ type: type, x: x, y: y, size: size, minScale: minScale })
  }

  // 亚欧大陆桥终点鹿特丹的风车（缓慢旋转）
  if (route.id === 'eurasia' && pts.length) {
    const e = pts[pts.length - 1]
    items.push({ type: 'windmill', x: e[0] - W * 0.05, y: e[1] - H * 0.05, size: 5, minScale: 1.0 })
  }
  // 海面浪花（只在跨洋/沿海长线）
  if (coastal) {
    items.push({ type: 'wave', x: W * 0.05, y: H * 0.92, size: 4, minScale: 1.0 })
    items.push({ type: 'wave', x: W * 0.95, y: H * 0.90, size: 4, minScale: 1.0 })
    items.push({ type: 'wave', x: W * 0.92, y: H * 0.10, size: 4, minScale: 1.1 })
  }
  return items
}

function drawTerrain(ctx, items, cam, W, H, tick) {
  const s = cam.scale || 1
  for (let i = 0; i < items.length; i++) {
    const it = items[i]
    if (s < (it.minScale || 1.0)) continue
    const sx = (it.x - cam.cx) * s + W / 2
    const sy = (it.y - cam.cy) * s + H / 2
    if (sx < -40 || sx > W + 40 || sy < -40 || sy > H + 40) continue
    const size = Math.max(2, Math.round(it.size * s * 0.75))
    if (it.type === 'tree') TERRAIN_DRAWERS.tree(ctx, sx, sy, size)
    else if (it.type === 'mountain') TERRAIN_DRAWERS.mountain(ctx, sx, sy, size, s >= 1.8)
    else if (it.type === 'cactus') TERRAIN_DRAWERS.cactus(ctx, sx, sy, size)
    else if (it.type === 'wave') TERRAIN_DRAWERS.wave(ctx, sx, sy, size, tick)
    else if (it.type === 'windmill') TERRAIN_DRAWERS.windmill(ctx, sx, sy, size, tick)
  }
}

// 缓慢飘过的像素白云（总览可见，放大渐隐）
function drawClouds(ctx, W, H, s, tick) {
  if (s >= 2.4) return
  ctx.globalAlpha = Math.max(0.1, (2.4 - s) * 0.25)
  const cx1 = ((tick * 0.15) % (W + 60)) - 30
  r(ctx, cx1, H * 0.18, 28, 8, PALETTE.cloud)
  r(ctx, cx1 + 6, H * 0.18 - 4, 16, 4, PALETTE.cloud)
  ctx.globalAlpha = 1
}

/* ------------------------------ 投影 ------------------------------ */

function bboxOf(points) {
  let minLat = 90, maxLat = -90, minLng = 180, maxLng = -180
  for (let i = 0; i < points.length; i++) {
    const p = points[i]
    if (p.lat < minLat) minLat = p.lat
    if (p.lat > maxLat) maxLat = p.lat
    if (p.lng < minLng) minLng = p.lng
    if (p.lng > maxLng) maxLng = p.lng
  }
  return { minLat: minLat, maxLat: maxLat, minLng: minLng, maxLng: maxLng }
}

// 等比例投影：经纬度同一 scale（等距圆柱），画布完全被裁切后的世界底图铺满
function worldView(route, W, H) {
  const b = bboxOf(route.points || [])
  const spanLng = Math.max(b.maxLng - b.minLng, 0.02)
  const spanLat = Math.max(b.maxLat - b.minLat, 0.02)
  let lngMin = b.minLng - Math.max(spanLng * 0.10, 0.25)
  let lngMax = b.maxLng + Math.max(spanLng * 0.10, 0.25)
  let latMin = Math.max(-85, b.minLat - Math.max(spanLat * 0.16, 0.25))
  let latMax = Math.min(85, b.maxLat + Math.max(spanLat * 0.16, 0.25))
  const target = W / H

  let cur = (lngMax - lngMin) / (latMax - latMin)
  if (cur < target) {
    const need = (latMax - latMin) * target
    const c = (lngMin + lngMax) / 2
    lngMin = c - need / 2
    lngMax = c + need / 2
  } else if (cur > target) {
    const need = (lngMax - lngMin) / target
    const c = (latMin + latMax) / 2
    latMin = c - need / 2
    latMax = c + need / 2
    if (latMin < -85) { latMax += (-85 - latMin); latMin = -85 }
    if (latMax > 85) { latMin -= (latMax - 85); latMax = 85 }
    latMin = Math.max(-90, latMin)
    latMax = Math.min(90, latMax)
    cur = (lngMax - lngMin) / (latMax - latMin)
    if (cur < target) {
      const need2 = (latMax - latMin) * target
      const c2 = (lngMin + lngMax) / 2
      lngMin = c2 - need2 / 2
      lngMax = c2 + need2 / 2
    }
  }

  return { lngMin: lngMin, lngMax: lngMax, latMin: latMin, latMax: latMax, scale: W / (lngMax - lngMin), W: W, H: H }
}

function projectWorld(view, lng, lat) {
  return [(lng - view.lngMin) * view.scale, (view.latMax - lat) * view.scale]
}

function projectTopo(route, W, H, lng, lat) {
  const b = bboxOf(route.points || [])
  const padX = Math.round(W * 0.15)
  const padY = Math.round(H * 0.15)
  const lngSpan = Math.max(b.maxLng - b.minLng, 0.00001)
  const latSpan = Math.max(b.maxLat - b.minLat, 0.00001)
  return [
    padX + (lng - b.minLng) / lngSpan * (W - padX * 2),
    padY + (b.maxLat - lat) / latSpan * (H - padY * 2)
  ]
}

/* ------------------------------ 路线绘制 ------------------------------ */

function drawDotted(ctx, pts, step, size, color) {
  if (!pts || pts.length < 2) return
  let carry = 0
  ctx.fillStyle = color
  for (let i = 1; i < pts.length; i++) {
    const ax = pts[i - 1][0], ay = pts[i - 1][1]
    const bx = pts[i][0], by = pts[i][1]
    const dx = bx - ax, dy = by - ay
    const len = Math.sqrt(dx * dx + dy * dy)
    if (!len) continue
    let d = carry
    while (d < len) {
      const t = d / len
      const x = ax + dx * t, y = ay + dy * t
      ctx.fillRect(Math.round(x - size / 2), Math.round(y - size / 2), size, size)
      d += step
    }
    carry = d - len
  }
}

function trail(ctx, pts, opts) {
  if (!pts || pts.length < 2) return
  const o = opts || {}
  if (o.outline) {
    drawDotted(ctx, pts, o.step || 4, (o.size || 4) + (o.outline || 2), o.outlineColor || INK)
  }
  drawDotted(ctx, pts, o.step || 4, o.size || 4, o.color || PALETTE.roadDone)
}

// Catmull-Rom → 贝塞尔：把折线屏幕点平滑成路线（pts: [[x,y], ...]）
function smoothPath(ctx, pts) {
  if (!pts || pts.length < 2) return false
  ctx.beginPath()
  ctx.moveTo(pts[0][0], pts[0][1])
  for (let i = 1; i < pts.length; i++) {
    const p0 = pts[Math.max(0, i - 2)]
    const p1 = pts[i - 1]
    const p2 = pts[i]
    const p3 = pts[Math.min(pts.length - 1, i + 1)]
    const cp1x = p1[0] + (p2[0] - p0[0]) / 6
    const cp1y = p1[1] + (p2[1] - p0[1]) / 6
    const cp2x = p2[0] - (p3[0] - p1[0]) / 6
    const cp2y = p2[1] - (p3[1] - p1[1]) / 6
    ctx.bezierCurveTo(cp1x, cp1y, cp2x, cp2y, p2[0], p2[1])
  }
  return true
}

// 矢量路线：未走 = 米白虚线；已走 = 深紫黑路基 + 亮金路面
function drawVectorTrail(ctx, todo, done, scale) {
  if (!ctx.beginPath) return
  ctx.save()
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  if (todo && todo.length >= 2) {
    smoothPath(ctx, todo)
    ctx.strokeStyle = 'rgba(244, 232, 193, 0.75)'
    ctx.lineWidth = Math.max(2, scale * 1.1)
    if (ctx.setLineDash) ctx.setLineDash([scale * 2.5, scale * 2.5])
    ctx.stroke()
    if (ctx.setLineDash) ctx.setLineDash([])
  }
  if (done && done.length >= 2) {
    smoothPath(ctx, done)
    ctx.strokeStyle = INK
    ctx.lineWidth = Math.max(4, scale * 2.4)
    ctx.stroke()
    smoothPath(ctx, done)
    ctx.strokeStyle = PALETTE.roadDone
    ctx.lineWidth = Math.max(2, scale * 1.4)
    ctx.stroke()
  }
  ctx.restore()
}

// 像素小旗块：起点 / 终点 / 中途站
function drawStations(ctx, route, ptsScreen, reachedIndex, done, W, H, withLabels) {
  const n = ptsScreen.length
  for (let i = 0; i < n; i++) {
    const p = ptsScreen[i]
    const reached = done || i <= reachedIndex
    const edge = i === 0 || i === n - 1
    if (edge) {
      const s = 9
      r(ctx, p[0] - s / 2 - 1, p[1] - s / 2 - 1, s + 2, s + 2, INK)
      r(ctx, p[0] - s / 2, p[1] - s / 2, s, s, i === 0 ? '#7ef0b0' : PALETTE.roadDone)
      r(ctx, p[0] - s / 2 + 2, p[1] - s / 2 + 2, 2, 2, 'rgba(15,36,32,0.65)')
      if (withLabels) {
        if (i === 0) drawTag(ctx, '起点 · ' + route.from, p[0] - 4, p[1] + 18, W, H, 'left')
        else drawTag(ctx, '终点 · ' + route.to, p[0] + 6, p[1] - 28, W, H, 'right')
      }
    } else {
      const s = reached ? 5 : 3
      r(ctx, p[0] - s / 2 - 1, p[1] - s / 2 - 1, s + 2, s + 2, INK)
      r(ctx, p[0] - s / 2, p[1] - s / 2, s, s, reached ? PALETTE.roadDone : PALETTE.roadTodo)
    }
  }
}

function drawTag(ctx, text, x, y, W, H, align) {
  text = String(text || '')
  if (!text) return
  ctx.font = 'bold 10px "Courier New", Consolas, monospace'
  const tw = ctx.measureText ? ctx.measureText(text).width : text.length * 7
  const bw = Math.ceil(tw) + 10
  const bh = 17
  let lx = align === 'right' ? x - bw : x
  let ly = y
  lx = clamp(lx, 4, Math.max(4, W - bw - 4))
  ly = clamp(ly, 4, Math.max(4, H - bh - 4))
  ctx.fillStyle = 'rgba(15, 36, 32, 0.92)'
  ctx.fillRect(lx, ly, bw, bh)
  ctx.fillStyle = '#e8b858'
  ctx.fillRect(lx, ly, bw, 1)
  ctx.fillRect(lx, ly + bh - 1, bw, 1)
  ctx.fillRect(lx, ly, 1, bh)
  ctx.fillRect(lx + bw - 1, ly, 1, bh)
  ctx.fillStyle = '#ffe6a6'
  ctx.textBaseline = 'alphabetic'
  ctx.fillText(text, lx + 5, ly + 12)
}

// 当前位置：呼吸脉冲的方块光标（外描边 + 亮金 + 红心）
function drawCurrent(ctx, cx, cy, done, tick) {
  if (done) return
  const pulse = Math.sin((tick || 0) * 0.1) > 0 ? 1 : 0
  r(ctx, cx - 4, cy - 4 - pulse, 8, 8, INK)
  r(ctx, cx - 3, cy - 3 - pulse, 6, 6, '#ffe066')
  r(ctx, cx - 1, cy - 1 - pulse, 2, 2, '#ff6b6b')
}

/* ------------------------------ 世界底图路线 ------------------------------ */

function paintWorld(ctx, opts) {
  const W = opts.W, H = opts.H, route = opts.route
  if (!isFinite(W) || !isFinite(H) || W <= 0 || H <= 0 || !route) return
  const cam = safeCam(opts.cam, W, H)
  const s = Math.max(0.2, Math.min(4, cam.scale || 1))
  const tick = opts.tick || 0
  const detail = getDetailLevel(s)
  const fast = !!opts.fast // 手势中的快速帧：只画底图 + 路线，细节层等松手后再补
  ctx.imageSmoothingEnabled = detail > 0.45
  ctx.fillStyle = PALETTE.deepSea
  ctx.fillRect(0, 0, W, H)

  const view = worldView(route, W, H)
  const sc = view.scale

  // 世界位图：在 base 坐标里按相机矩阵绘制
  ctx.save()
  ctx.translate(W / 2, H / 2)
  ctx.scale(s, s)
  ctx.translate(-cam.cx, -cam.cy)
  if (opts.image) {
    try {
      ctx.drawImage(opts.image, -(view.lngMin + 180) * sc, -(90 - view.latMax) * sc, 360 * sc, 180 * sc)
    } catch (e) { /* 图片没加载出来也继续画路线 */ }
  }
  ctx.restore()

  // 矢量海岸线（随放大显现/增强；手势快速帧跳过）
  if (!fast) drawCoast(ctx, cam, W, H, view, detail)

  const toS = function (b) { return [(b[0] - cam.cx) * s + W / 2, (b[1] - cam.cy) * s + H / 2] }
  const bOf = function (p) { return projectWorld(view, p.lng, p.lat) }
  const allBase = (route.points || []).map(bOf)
  const doneBase = (opts.split.done || []).map(bOf)
  const todoBase = (opts.split.todo || []).map(bOf)
  const all = allBase.map(toS)
  const donePts = doneBase.map(toS)
  const todoPts = todoBase.map(toS)

  // LOD 地形图标（缓存于 cache，避免每帧重建；手势快速帧跳过）
  if (!fast) {
    const terrainKey = route.id + '|' + Math.round(W) + 'x' + Math.round(H)
    if (opts.cache && opts.cache.terrainKey !== terrainKey) {
      opts.cache.terrainKey = terrainKey
      opts.cache.terrain = scatterTerrain(route, allBase, W, H, false)
    }
    const terrain = (opts.cache && opts.cache.terrain) || scatterTerrain(route, allBase, W, H, false)
    if (detail >= 0.5) drawVectorTerrain(ctx, terrain, cam, W, H, tick)
    else drawTerrain(ctx, terrain, cam, W, H, tick)
  }

  // 像素点阵 → 矢量路线（随 detail 交叉淡入淡出）
  if (detail <= 0.02) {
    trail(ctx, todoPts, { step: Math.max(6, Math.round(7 * s)), size: 2, color: 'rgba(244,232,193,0.85)' })
    trail(ctx, donePts, { step: Math.max(4, Math.round(4 * s)), size: Math.max(3, Math.round(4 * Math.min(s, 1.6))), outline: 2, color: PALETTE.roadDone })
  } else if (detail >= 0.98) {
    drawVectorTrail(ctx, todoPts, donePts, s)
  } else {
    ctx.save()
    ctx.globalAlpha = 1 - detail
    trail(ctx, todoPts, { step: Math.max(6, Math.round(7 * s)), size: 2, color: 'rgba(244,232,193,0.85)' })
    trail(ctx, donePts, { step: Math.max(4, Math.round(4 * s)), size: Math.max(3, Math.round(4 * Math.min(s, 1.6))), outline: 2, color: PALETTE.roadDone })
    ctx.restore()
    ctx.save()
    ctx.globalAlpha = detail
    drawVectorTrail(ctx, todoPts, donePts, s)
    ctx.restore()
  }

  drawStations(ctx, route, all, opts.passedIndex || 0, !!opts.done, W, H, !fast)

  const cur = opts.split.cur || (opts.done ? route.points[route.points.length - 1] : null)
  if (cur) {
    const c = toS(bOf(cur))
    drawCurrent(ctx, c[0], c[1], opts.done, tick)
  }

  if (!fast) drawClouds(ctx, W, H, s, tick)
}

/* ------------------------------ 登山：像素等高线地形 ------------------------------ */

function hash2(ix, iy, seed) {
  let n = (ix * 374761393 + iy * 668265263 + seed * 69069) | 0
  n = (n ^ (n >>> 13)) | 0
  n = (n * 1274126177) | 0
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295
}

function valueNoise(x, y, seed) {
  const ix = Math.floor(x), iy = Math.floor(y)
  const fx = x - ix, fy = y - iy
  const u = fx * fx * (3 - 2 * fx)
  const v = fy * fy * (3 - 2 * fy)
  const a = hash2(ix, iy, seed), b = hash2(ix + 1, iy, seed)
  const c = hash2(ix, iy + 1, seed), d = hash2(ix + 1, iy + 1, seed)
  return (a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v
}

function fbm(x, y, seed) {
  return valueNoise(x, y, seed) * 0.55 +
    valueNoise(x * 2.03 + 5.2, y * 2.03 + 1.3, seed + 7) * 0.30 +
    valueNoise(x * 4.1 + 9.1, y * 4.1 + 4.7, seed + 19) * 0.15
}

// 两个网格角点之间的等高线交点（线性插值）
function edgePoint(ea, eb, level, ax, ay, bx, by) {
  const t = Math.abs(eb - ea) < 1e-9 ? 0.5 : clamp((level - ea) / (eb - ea), 0, 1)
  return [ax + (bx - ax) * t, ay + (by - ay) * t]
}

// marching squares（单 level）：把网格里所有等高线线段加进当前 path
function contourAtLevel(grid, cols, rows, level, xAt, yAt, ctx) {
  // 角点：p0=左上, p1=右上, p2=右下, p3=左下
  for (let j = 0; j < rows - 1; j++) {
    for (let i = 0; i < cols - 1; i++) {
      const e0 = grid[j * cols + i]
      const e1 = grid[j * cols + i + 1]
      const e2 = grid[(j + 1) * cols + i + 1]
      const e3 = grid[(j + 1) * cols + i]
      const c = (e0 > level ? 1 : 0) | (e1 > level ? 2 : 0) | (e2 > level ? 4 : 0) | (e3 > level ? 8 : 0)
      if (c === 0 || c === 15) continue
      const x0 = xAt(i), x1 = xAt(i + 1), y0 = yAt(j), y1 = yAt(j + 1)
      const T = edgePoint(e0, e1, level, x0, y0, x1, y0)
      const R = edgePoint(e1, e2, level, x1, y0, x1, y1)
      const B = edgePoint(e3, e2, level, x0, y1, x1, y1)
      const L = edgePoint(e0, e3, level, x0, y0, x0, y1)
      switch (c) {
        case 1: case 14: ctx.moveTo(L[0], L[1]); ctx.lineTo(T[0], T[1]); break
        case 2: case 13: ctx.moveTo(T[0], T[1]); ctx.lineTo(R[0], R[1]); break
        case 3: case 12: ctx.moveTo(L[0], L[1]); ctx.lineTo(R[0], R[1]); break
        case 4: case 11: ctx.moveTo(R[0], R[1]); ctx.lineTo(B[0], B[1]); break
        case 6: case 9: ctx.moveTo(T[0], T[1]); ctx.lineTo(B[0], B[1]); break
        case 7: case 8: ctx.moveTo(L[0], L[1]); ctx.lineTo(B[0], B[1]); break
        case 5:
          ctx.moveTo(L[0], L[1]); ctx.lineTo(T[0], T[1])
          ctx.moveTo(R[0], R[1]); ctx.lineTo(B[0], B[1])
          break
        case 10:
          ctx.moveTo(T[0], T[1]); ctx.lineTo(R[0], R[1])
          ctx.moveTo(B[0], B[1]); ctx.lineTo(L[0], L[1])
          break
      }
    }
  }
}

function paintTopo(ctx, opts) {
  const W = opts.W, H = opts.H, route = opts.route
  if (!isFinite(W) || !isFinite(H) || W <= 0 || H <= 0 || !route) return
  const cam = safeCam(opts.cam, W, H)
  const s = Math.max(0.2, Math.min(4, cam.scale || 1))
  const tick = opts.tick || 0
  const detail = getDetailLevel(s)
  const fast = !!opts.fast // 手势中的快速帧：更粗的格子、跳过等高线/地形/文字
  const seed = 7 + String(route.id).split('').reduce(function (n, c) { return n + c.charCodeAt(0) }, 0) % 997
  // 屏幕上的“逻辑像素”边长（不随缩放变大）：正常 4px 起步，手势快速帧 6px 起步
  const cell = fast ? Math.max(6, Math.round(W / 55)) : Math.max(4, Math.round(W / 90))
  const colors = ['#5c8d52', '#6c9c5c', '#78a665', '#84b070', '#92bf78', '#a1cc87',
    '#8e949c', '#99a4ac', '#aeb8be', '#c6d6d8', '#dfe8ea', '#f2f5f7']

  // 按屏幕逻辑像素恒定的粒度，重新采样「可见的 base 区域」→ 放大后细节自动变密
  const cb = cell / s
  const bLeft = cam.cx - W / (2 * s)
  const bTop = cam.cy - H / (2 * s)
  const i0 = Math.floor(bLeft / cb) - 1
  const i1 = Math.ceil((bLeft + W / s) / cb) + 1
  const j0 = Math.floor(bTop / cb) - 1
  const j1 = Math.ceil((bTop + H / s) / cb) + 1
  const cols = i1 - i0 + 1
  const rows = j1 - j0 + 1
  if (!isFinite(cols) || !isFinite(rows) || cols < 2 || rows < 2 || cols > 500 || rows > 500) return
  const cache = opts.cache || (opts.cache = {})
  let grid = cache.topoGrid
  if (!grid || grid.length !== cols * rows) {
    grid = new Float32Array(cols * rows)
    cache.topoGrid = grid
  }
  for (let j = 0; j < rows; j++) {
    const v = ((j0 + j) * cb) / H
    for (let i = 0; i < cols; i++) {
      const u = ((i0 + i) * cb) / W
      grid[j * cols + i] = Math.pow(clamp(fbm(u * 3.4 + seed * 0.13, v * 3.4 + seed * 0.07, seed), 0, 1), 1.25)
    }
  }
  const xAt = function (gi) { return ((i0 + gi) * cb - cam.cx) * s + W / 2 }
  const yAt = function (gj) { return ((j0 + gj) * cb - cam.cy) * s + H / 2 }

  // 色块（每个屏幕逻辑像素一个格；相邻格 +1px 防缝隙）
  // fillStyle 只在颜色变化时才设置，减少大量重复的颜色解析开销
  let lastFill = ''
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const e = grid[j * cols + i]
      const bi = Math.min(colors.length - 1, Math.floor(e * colors.length))
      const ci = Math.floor(e * 6)
      let edge = false
      if (i > 0 && Math.floor(grid[j * cols + i - 1] * 6) !== ci) edge = true
      if (j > 0 && Math.floor(grid[(j - 1) * cols + i] * 6) !== ci) edge = true
      const fill = edge ? 'rgba(35,31,52,0.34)' : colors[bi]
      if (fill !== lastFill) { ctx.fillStyle = fill; lastFill = fill }
      ctx.fillRect(Math.round(xAt(i)), Math.round(yAt(j)), cell + 1, cell + 1)
    }
  }

  // 矢量等高线（放大后逐渐显现）：同一网格上的 marching squares 曲线。
  // 分档（每条等高线一条 path）绘制并限制规模：避免把上万段塞进单条 path 在部分设备/模拟器上崩原生渲染器
  if (!fast && detail > 0.45 && cols * rows <= 25000) {
    for (let k = 2; k < 6; k++) {
      ctx.save()
      ctx.beginPath()
      contourAtLevel(grid, cols, rows, k / 6, xAt, yAt, ctx)
      ctx.strokeStyle = 'rgba(35,31,52,' + (0.18 + 0.42 * detail).toFixed(3) + ')'
      ctx.lineWidth = Math.max(0.8, Math.min(2, s * 0.5))
      ctx.lineJoin = 'round'
      ctx.lineCap = 'round'
      ctx.stroke()
      ctx.restore()
    }
  }

  const toS = function (b) { return [(b[0] - cam.cx) * s + W / 2, (b[1] - cam.cy) * s + H / 2] }
  const bOf = function (p) { return projectTopo(route, W, H, p.lng, p.lat) }
  const allBase = (route.points || []).map(bOf)
  const doneBase = (opts.split.done || []).map(bOf)
  const todoBase = (opts.split.todo || []).map(bOf)
  const all = allBase.map(toS)
  const donePts = doneBase.map(toS)
  const todoPts = todoBase.map(toS)

  // 地形图标（像素 / 矢量随 detail 切换；手势快速帧跳过）
  if (!fast) {
    const terrainKey = route.id + '|' + Math.round(W) + 'x' + Math.round(H)
    if (opts.cache && opts.cache.terrainKey !== terrainKey) {
      opts.cache.terrainKey = terrainKey
      opts.cache.terrain = scatterTerrain(route, allBase, W, H, true)
    }
    const terrain = (opts.cache && opts.cache.terrain) || scatterTerrain(route, allBase, W, H, true)
    if (detail >= 0.5) drawVectorTerrain(ctx, terrain, cam, W, H, tick)
    else drawTerrain(ctx, terrain, cam, W, H, tick)
  }

  if (detail <= 0.02) {
    trail(ctx, todoPts, { step: Math.max(6, Math.round(8 * s)), size: 2, color: 'rgba(255,244,205,0.80)' })
    trail(ctx, donePts, { step: Math.max(4, Math.round(5 * s)), size: Math.max(3, Math.round(5 * Math.min(s, 1.6))), outline: 2, color: PALETTE.roadDone })
  } else if (detail >= 0.98) {
    drawVectorTrail(ctx, todoPts, donePts, s)
  } else {
    ctx.save()
    ctx.globalAlpha = 1 - detail
    trail(ctx, todoPts, { step: Math.max(6, Math.round(8 * s)), size: 2, color: 'rgba(255,244,205,0.80)' })
    trail(ctx, donePts, { step: Math.max(4, Math.round(5 * s)), size: Math.max(3, Math.round(5 * Math.min(s, 1.6))), outline: 2, color: PALETTE.roadDone })
    ctx.restore()
    ctx.save()
    ctx.globalAlpha = detail
    drawVectorTrail(ctx, todoPts, donePts, s)
    ctx.restore()
  }

  drawStations(ctx, route, all, opts.passedIndex || 0, !!opts.done, W, H, !fast)
  const cur = opts.split.cur || (opts.done ? route.points[route.points.length - 1] : null)
  if (cur) {
    const c = toS(bOf(cur))
    drawCurrent(ctx, c[0], c[1], opts.done, tick)
  }

  if (!fast) drawClouds(ctx, W, H, s, tick)
}

module.exports = {
  INK: INK,
  PALETTE: PALETTE,
  WORLD_W: WORLD_W,
  WORLD_H: WORLD_H,
  getDetailLevel: getDetailLevel,
  createMapCamera: createMapCamera,
  TERRAIN_DRAWERS: TERRAIN_DRAWERS,
  scatterTerrain: scatterTerrain,
  worldView: worldView,
  projectWorld: projectWorld,
  projectTopo: projectTopo,
  paintWorld: paintWorld,
  paintTopo: paintTopo,
  bboxOf: bboxOf,
  trail: trail,
  smoothPath: smoothPath,
  drawVectorTrail: drawVectorTrail
}
