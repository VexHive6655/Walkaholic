// utils/pixel-map.js —— 「你走了多远」的高精细度像素地图绘制
//
// 两种底图：
//   1) world / highway / cross 等长线：用 Natural Earth 50m 陆地边界生成的 1440×720 像素世界底图
//      images/map/pixel-world.png（等距圆柱投影，0.25°/像素），按路线包围盒等比例裁切
//   2) 登山（bbox 只有 0.2° 左右）：像素等高线地形（value-noise 地形 + 等高线），否则世界底图放大
//      会只剩几个色块。路线改为按自身坐标铺满画布。
//
// 路线统一画成「像素点阵步道」：已走 = 金色方块链，未走 = 米色点线，路过站 = 方块，当前 = 菱形光标。
const WORLD_W = 1440
const WORLD_H = 720

function clamp(v, a, b) { return Math.max(a, Math.min(b, v)) }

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

  // 把包围盒补成与画布同纵横比（经纬度同比例 → 不拉伸海岸线）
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
    // 触到纬度边界时再用经度补，尽量保持同比例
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

function drawDiamond(ctx, cx, cy, r, fill, stroke) {
  const x = Math.round(cx), y = Math.round(cy)
  ctx.fillStyle = stroke
  ctx.fillRect(x - r, y - 1, r * 2 + 1, 3)
  ctx.fillRect(x - 1, y - r, 3, r * 2 + 1)
  ctx.fillRect(x - r + 1, y - 2, r * 2 - 1, 5)
  ctx.fillRect(x - 2, y - r + 1, 5, r * 2 - 1)
  if (fill) {
    ctx.fillStyle = fill
    ctx.fillRect(x - r + 2, y - 1, r * 2 - 3, 3)
    ctx.fillRect(x - 1, y - r + 2, 3, r * 2 - 3)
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
  ctx.fillStyle = 'rgba(5, 13, 19, 0.88)'
  ctx.fillRect(lx, ly, bw, bh)
  ctx.fillStyle = '#d4af37'
  ctx.fillRect(lx, ly, bw, 1)
  ctx.fillRect(lx, ly + bh - 1, bw, 1)
  ctx.fillRect(lx, ly, 1, bh)
  ctx.fillRect(lx + bw - 1, ly, 1, bh)
  ctx.fillStyle = '#ffe6a6'
  ctx.textBaseline = 'alphabetic'
  ctx.fillText(text, lx + 5, ly + 12)
}

// 画一条像素点阵步道（已走/未走都共用）
function trail(ctx, pts, opts) {
  if (!pts || pts.length < 2) return
  const o = opts || {}
  if (o.outline) drawDotted(ctx, pts, o.step || 4, (o.size || 4) + (o.outline || 2), o.outlineColor || 'rgba(4,10,14,0.85)')
  drawDotted(ctx, pts, o.step || 4, o.size || 4, o.color || '#ffd166')
}

function drawStations(ctx, route, ptsScreen, reachedIndex, done, W, H, withLabels) {
  const n = ptsScreen.length
  for (let i = 0; i < n; i++) {
    const p = ptsScreen[i]
    const reached = done || i <= reachedIndex
    const edge = i === 0 || i === n - 1
    if (edge) {
      // 起终点旗帜块
      const s = 9
      ctx.fillStyle = 'rgba(4,10,14,0.9)'
      ctx.fillRect(Math.round(p[0] - s / 2) - 1, Math.round(p[1] - s / 2) - 1, s + 2, s + 2)
      ctx.fillStyle = i === 0 ? '#7ef0b0' : '#ffd166'
      ctx.fillRect(Math.round(p[0] - s / 2), Math.round(p[1] - s / 2), s, s)
      ctx.fillStyle = 'rgba(4,10,14,0.65)'
      ctx.fillRect(Math.round(p[0] - s / 2) + 2, Math.round(p[1] - s / 2) + 2, 2, 2)
      if (withLabels) {
        if (i === 0) drawTag(ctx, '起点 · ' + route.from, p[0] - 4, p[1] + 18, W, H, 'left')
        else drawTag(ctx, '终点 · ' + route.to, p[0] + 6, p[1] - 28, W, H, 'right')
      }
    } else {
      const s = reached ? 5 : 3
      ctx.fillStyle = 'rgba(4,10,14,0.9)'
      ctx.fillRect(Math.round(p[0] - s / 2) - 1, Math.round(p[1] - s / 2) - 1, s + 2, s + 2)
      ctx.fillStyle = reached ? '#ffd166' : '#a9c0bc'
      ctx.fillRect(Math.round(p[0] - s / 2), Math.round(p[1] - s / 2), s, s)
    }
  }
}

function drawCurrent(ctx, cx, cy, done) {
  if (done) return
  // 闪烁光晕 + 菱形光标
  ctx.fillStyle = 'rgba(255, 236, 166, 0.16)'
  ctx.fillRect(Math.round(cx) - 9, Math.round(cy) - 9, 19, 19)
  ctx.fillStyle = 'rgba(125, 240, 190, 0.2)'
  ctx.fillRect(Math.round(cx) - 5, Math.round(cy) - 5, 11, 11)
  drawDiamond(ctx, cx, cy, 6, '#fff2bf', '#0b1418')
  ctx.fillStyle = '#ffca55'
  ctx.fillRect(Math.round(cx) - 1, Math.round(cy) - 1, 3, 3)
}

/* ------------------------------ 世界底图路线 ------------------------------ */
function paintWorld(ctx, opts) {
  const W = opts.W, H = opts.H, route = opts.route
  ctx.imageSmoothingEnabled = false
  ctx.fillStyle = '#0a1b27'
  ctx.fillRect(0, 0, W, H)

  if (opts.image) {
    const view = worldView(route, W, H)
    const sc = view.scale
    try {
      ctx.drawImage(opts.image, -(view.lngMin + 180) * sc, -(90 - view.latMax) * sc, 360 * sc, 180 * sc)
    } catch (e) { /* 图片没加载出来也继续画路线 */ }
    // 画面边缘压暗一点，让路线更突出
    const top = ctx.createLinearGradient(0, 0, 0, H)
    top.addColorStop(0, 'rgba(5,12,18,0.30)')
    top.addColorStop(0.45, 'rgba(5,12,18,0.0)')
    top.addColorStop(1, 'rgba(5,12,18,0.34)')
    ctx.fillStyle = top
    ctx.fillRect(0, 0, W, H)

    const all = (route.points || []).map(function (p) { return projectWorld(view, p.lng, p.lat) })
    const donePts = (opts.split.done || []).map(function (p) { return projectWorld(view, p.lng, p.lat) })
    const todoPts = (opts.split.todo || []).map(function (p) { return projectWorld(view, p.lng, p.lat) })

    trail(ctx, todoPts, { step: 7, size: 2, color: 'rgba(233,222,190,0.52)' })
    trail(ctx, donePts, { step: 4, size: 4, outline: 2, color: '#ffd166' })
    drawStations(ctx, route, all, opts.passedIndex || 0, !!opts.done, W, H, true)

    const cur = opts.split.cur || (opts.done ? route.points[route.points.length - 1] : null)
    if (cur) {
      const c = projectWorld(view, cur.lng, cur.lat)
      drawCurrent(ctx, c[0], c[1], opts.done)
    }
    // 左上角路线编号（装饰性 atlas 标题）
    ctx.fillStyle = 'rgba(5,13,19,0.72)'
    ctx.fillRect(0, 0, Math.min(W, 162), 18)
    ctx.fillStyle = '#8fd3ff'
    ctx.font = 'bold 9px "Courier New", monospace'
    ctx.fillText('PIXEL ROUTE ATLAS · ' + (route.id || '').toUpperCase(), 6, 12)
  }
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
  const colors = ['#0e2e2b', '#143a33', '#1a463c', '#215345', '#2d614d', '#4d7055', '#7b7c5a', '#9c8e6e', '#bfae89', '#dfd5b4', '#eef0df', '#ffffff']
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const e = elev[y * cols + x]
      const bi = Math.min(colors.length - 1, Math.floor(e * colors.length))
      // 等高线：每升高 1/6 画一条浅色线
      const ci = Math.floor(e * 6)
      let edge = false
      if (x > 0 && Math.floor(elev[y * cols + x - 1] * 6) !== ci) edge = true
      if (y > 0 && Math.floor(elev[(y - 1) * cols + x] * 6) !== ci) edge = true
      ctx.fillStyle = edge ? 'rgba(249,232,185,0.42)' : colors[bi]
      ctx.fillRect(x * cell, y * cell, cell, cell)
      // 低地零星的树 / 草地像素
      if (!edge && e < 0.43 && hash2(x + 13, y + 31, seed) > 0.955) {
        ctx.fillStyle = '#0c3028'
        ctx.fillRect(x * cell + cell, y * cell, cell, cell)
      }
    }
  }

  // 像素步道
  function proj(p) { return projectTopo(route, W, H, p.lng, p.lat) }
  const all = (route.points || []).map(proj)
  const donePts = (opts.split.done || []).map(proj)
  const todoPts = (opts.split.todo || []).map(proj)

  trail(ctx, todoPts, { step: 8, size: 2, color: 'rgba(255,244,205,0.60)' })
  trail(ctx, donePts, { step: 5, size: 5, outline: 2, color: '#ffd166' })
  drawStations(ctx, route, all, opts.passedIndex || 0, !!opts.done, W, H, true)
  const cur = opts.split.cur || (opts.done ? route.points[route.points.length - 1] : null)
  if (cur) drawCurrent(ctx, proj(cur)[0], proj(cur)[1], opts.done)

  ctx.fillStyle = 'rgba(5,13,19,0.72)'
  ctx.fillRect(0, 0, Math.min(W, 182), 18)
  ctx.fillStyle = '#8fd3ff'
  ctx.font = 'bold 9px "Courier New", monospace'
  ctx.fillText('PIXEL TRAIL MAP · ' + (route.id || '').toUpperCase(), 6, 12)
}

module.exports = {
  worldView: worldView,
  projectWorld: projectWorld,
  projectTopo: projectTopo,
  paintWorld: paintWorld,
  paintTopo: paintTopo,
  bboxOf: bboxOf,
  trail: trail
}
