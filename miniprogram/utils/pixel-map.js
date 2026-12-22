// utils/pixel-map.js —— 「我走了多远」像素地图：可爱明快的复古 RPG 像素世界
//
// 参考 walkaholic_12.md：
//   * 新调色板：浅海近岸过渡色 + 鼠尾草绿草原 + 暖沙黄戈壁 + 灰蓝雪山 + 亮白雪 + 统一深色描边
//   * createMapCamera()：双指缩放 1.0x~3.5x、单指拖拽、边界限制
//   * LOD 地形：缩放 < 1.3 看大陆与路线；1.3~2.2 浮现树 / 仙人掌 / 山丘 / 浪花；
//               >= 2.2 出现雪山顶与细节地标；白云随缩放淡出
//   * 动效：浪花起伏、风车旋转、当前进度点呼吸、白云缓慢飘过
//
// 两种底图（保持原有真实路线投影）：
//   1) world / highway / cross：Natural Earth 像素世界底图 pixel-world.png（1440×720，
//      已按新调色板重映射），按路线包围盒等比例裁切
//   2) mountain：像素等高线地形（value-noise + 等高线），按路线自身坐标铺满画布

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

/* ------------------------------ 地图相机 ------------------------------ */

// 视口（base 坐标 = 未缩放时的整块画布 W×H）上的缩放 / 平移控制器。
// 注意：与指南示例不同，这里的单指拖拽方向是「拖动地图」：手指右移，视野中心左移。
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
      this.cx -= dx / this.scale
      this.cy -= dy / this.scale
      this.clamp()
    },

    zoomAt(factor, sx, sy) {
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

/* ------------------------------ 地形小图标 ------------------------------ */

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
  const cam = opts.cam || createMapCamera(W, H)
  const s = Math.max(0.2, cam.scale || 1)
  const tick = opts.tick || 0
  ctx.imageSmoothingEnabled = false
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

  const toS = function (b) { return [(b[0] - cam.cx) * s + W / 2, (b[1] - cam.cy) * s + H / 2] }
  const bOf = function (p) { return projectWorld(view, p.lng, p.lat) }
  const allBase = (route.points || []).map(bOf)
  const doneBase = (opts.split.done || []).map(bOf)
  const todoBase = (opts.split.todo || []).map(bOf)
  const all = allBase.map(toS)
  const donePts = doneBase.map(toS)
  const todoPts = todoBase.map(toS)

  // LOD 地形图标（缓存于 route 对象，避免每帧重建）
  const terrainKey = route.id + '|' + Math.round(W) + 'x' + Math.round(H)
  if (opts.cache && opts.cache.terrainKey !== terrainKey) {
    opts.cache.terrainKey = terrainKey
    opts.cache.terrain = scatterTerrain(route, allBase, W, H, false)
  }
  const terrain = (opts.cache && opts.cache.terrain) || scatterTerrain(route, allBase, W, H, false)
  drawTerrain(ctx, terrain, cam, W, H, tick)

  // 像素点阵步道：未走（米白点线）/ 已走（亮金方链 + 深色描边）
  trail(ctx, todoPts, { step: Math.max(6, Math.round(7 * s)), size: 2, color: 'rgba(244,232,193,0.85)' })
  trail(ctx, donePts, { step: Math.max(4, Math.round(4 * s)), size: Math.max(3, Math.round(4 * Math.min(s, 1.6))), outline: 2, color: PALETTE.roadDone })

  drawStations(ctx, route, all, opts.passedIndex || 0, !!opts.done, W, H, true)

  const cur = opts.split.cur || (opts.done ? route.points[route.points.length - 1] : null)
  if (cur) {
    const c = toS(bOf(cur))
    drawCurrent(ctx, c[0], c[1], opts.done, tick)
  }

  drawClouds(ctx, W, H, s, tick)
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

function paintTopo(ctx, opts) {
  const W = opts.W, H = opts.H, route = opts.route
  const cam = opts.cam || createMapCamera(W, H)
  const s = Math.max(0.2, cam.scale || 1)
  const tick = opts.tick || 0
  const seed = 7 + String(route.id).split('').reduce(function (n, c) { return n + c.charCodeAt(0) }, 0) % 997
  const cell = Math.max(2, Math.round(W / 150))
  const cols = Math.ceil(W / cell), rows = Math.ceil(H / cell)
  const elev = new Float32Array(cols * rows)
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const u = x / cols, v = y / rows
      const e = fbm(u * 3.4 + seed * 0.13, v * 3.4 + seed * 0.07, seed)
      elev[y * cols + x] = Math.pow(clamp(e, 0, 1), 1.25)
    }
  }
  // 明快高原配色：低地草绿 → 高山灰岩 → 雪顶
  const colors = ['#5c8d52', '#6c9c5c', '#78a665', '#84b070', '#92bf78', '#a1cc87',
    '#8e949c', '#99a4ac', '#aeb8be', '#c6d6d8', '#dfe8ea', '#f2f5f7']

  // 地形底图（base 坐标）按相机矩阵绘制
  ctx.save()
  ctx.translate(W / 2, H / 2)
  ctx.scale(s, s)
  ctx.translate(-cam.cx, -cam.cy)
  ctx.imageSmoothingEnabled = false
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const e = elev[y * cols + x]
      const bi = Math.min(colors.length - 1, Math.floor(e * colors.length))
      const ci = Math.floor(e * 6)
      let edge = false
      if (x > 0 && Math.floor(elev[y * cols + x - 1] * 6) !== ci) edge = true
      if (y > 0 && Math.floor(elev[(y - 1) * cols + x] * 6) !== ci) edge = true
      ctx.fillStyle = edge ? 'rgba(35,31,52,0.34)' : colors[bi]
      ctx.fillRect(x * cell, y * cell, cell, cell)
    }
  }
  ctx.restore()

  const toS = function (b) { return [(b[0] - cam.cx) * s + W / 2, (b[1] - cam.cy) * s + H / 2] }
  const bOf = function (p) { return projectTopo(route, W, H, p.lng, p.lat) }
  const allBase = (route.points || []).map(bOf)
  const doneBase = (opts.split.done || []).map(bOf)
  const todoBase = (opts.split.todo || []).map(bOf)
  const all = allBase.map(toS)
  const donePts = doneBase.map(toS)
  const todoPts = todoBase.map(toS)

  const terrainKey = route.id + '|' + Math.round(W) + 'x' + Math.round(H)
  if (opts.cache && opts.cache.terrainKey !== terrainKey) {
    opts.cache.terrainKey = terrainKey
    opts.cache.terrain = scatterTerrain(route, allBase, W, H, true)
  }
  const terrain = (opts.cache && opts.cache.terrain) || scatterTerrain(route, allBase, W, H, true)
  drawTerrain(ctx, terrain, cam, W, H, tick)

  trail(ctx, todoPts, { step: Math.max(6, Math.round(8 * s)), size: 2, color: 'rgba(255,244,205,0.80)' })
  trail(ctx, donePts, { step: Math.max(4, Math.round(5 * s)), size: Math.max(3, Math.round(5 * Math.min(s, 1.6))), outline: 2, color: PALETTE.roadDone })

  drawStations(ctx, route, all, opts.passedIndex || 0, !!opts.done, W, H, true)
  const cur = opts.split.cur || (opts.done ? route.points[route.points.length - 1] : null)
  if (cur) {
    const c = toS(bOf(cur))
    drawCurrent(ctx, c[0], c[1], opts.done, tick)
  }

  drawClouds(ctx, W, H, s, tick)
}

module.exports = {
  INK: INK,
  PALETTE: PALETTE,
  WORLD_W: WORLD_W,
  WORLD_H: WORLD_H,
  createMapCamera: createMapCamera,
  TERRAIN_DRAWERS: TERRAIN_DRAWERS,
  scatterTerrain: scatterTerrain,
  worldView: worldView,
  projectWorld: projectWorld,
  projectTopo: projectTopo,
  paintWorld: paintWorld,
  paintTopo: paintTopo,
  bboxOf: bboxOf,
  trail: trail
}
