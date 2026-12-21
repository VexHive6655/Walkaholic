// utils/voxel3d.js —— 零依赖低分辨率复古像素化 3D 体素渲染引擎
//
// 特性：
//   - 软件 Z-Buffer 逐像素遮挡（360° 任意俯仰旋转绝不穿模、无排序闪烁）
//   - 分层矩阵栈（支持头/臂/腿/尾巴/机械臂等关节枢轴动画）
//   - 阶梯式像素明暗着色 + 自动 1px 外轮廓描边 + 深度折痕描边
//   - 水平游程编码 fillRect 整数倍放大输出，兼容微信小程序 Canvas 2D / 浏览器 / Node
const LIGHT = norm3(0.42, 0.78, 0.46)
const OUTLINE_COLOR = '#171324'
const CREASE_COLOR = '#241c33'

function norm3(x, y, z) {
  const l = Math.hypot(x, y, z) || 1
  return [x / l, y / l, z / l]
}

function parseHex(hex) {
  const s = String(hex || '#888888').replace('#', '')
  const n = parseInt(s.length === 3 ? s[0]+s[0]+s[1]+s[1]+s[2]+s[2] : s, 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

function shadeHex(hex, factor, coolShadow) {
  const rgb = parseHex(hex)
  const f = factor
  const r = Math.max(0, Math.min(255, Math.round(rgb[0] * f)))
  const g = Math.max(0, Math.min(255, Math.round(rgb[1] * f)))
  const bBoost = coolShadow && f < 0.85 ? Math.round((0.85 - f) * 32) : 0
  const b = Math.max(0, Math.min(255, Math.round(rgb[2] * f + bBoost)))
  return 'rgb(' + r + ',' + g + ',' + b + ')'
}

// 4x3 仿射矩阵（行主序 12 元）
function matIdentity() {
  return [1, 0, 0, 0,  0, 1, 0, 0,  0, 0, 1, 0]
}

function matMul(a, b) {
  return [
    a[0]*b[0] + a[1]*b[4] + a[2]*b[8],
    a[0]*b[1] + a[1]*b[5] + a[2]*b[9],
    a[0]*b[2] + a[1]*b[6] + a[2]*b[10],
    a[0]*b[3] + a[1]*b[7] + a[2]*b[11] + a[3],

    a[4]*b[0] + a[5]*b[4] + a[6]*b[8],
    a[4]*b[1] + a[5]*b[5] + a[6]*b[9],
    a[4]*b[2] + a[5]*b[6] + a[6]*b[10],
    a[4]*b[3] + a[5]*b[7] + a[6]*b[11] + a[7],

    a[8]*b[0] + a[9]*b[4] + a[10]*b[8],
    a[8]*b[1] + a[9]*b[5] + a[10]*b[9],
    a[8]*b[2] + a[9]*b[6] + a[10]*b[10],
    a[8]*b[3] + a[9]*b[7] + a[10]*b[11] + a[11]
  ]
}

function transformPt(m, x, y, z) {
  return [
    m[0]*x + m[1]*y + m[2]*z + m[3],
    m[4]*x + m[5]*y + m[6]*z + m[7],
    m[8]*x + m[9]*y + m[10]*z + m[11]
  ]
}

function transformDir(m, x, y, z) {
  return norm3(
    m[0]*x + m[1]*y + m[2]*z,
    m[4]*x + m[5]*y + m[6]*z,
    m[8]*x + m[9]*y + m[10]*z
  )
}

// 6 面拓扑：逆时针绕序（从外部看），保证背面剔除一致
// 顶点索引：0:(-,-,-) 1:(+,-,-) 2:(+,-,-/+?) 定义如下：
//   0:(-,-,-) 1:(+,-,-) 2:(+,+,-) 3:(-,+,-)  (z-)
//   4:(-,-,+) 5:(+,-,+) 6:(+,+,+) 7:(-,+,+)  (z+)
const FACES = [
  { key: 'front',  idx: [4, 5, 6, 7], n: [0, 0, 1] },
  { key: 'back',   idx: [1, 0, 3, 2], n: [0, 0, -1] },
  { key: 'right',  idx: [5, 1, 2, 6], n: [1, 0, 0] },
  { key: 'left',   idx: [0, 4, 7, 3], n: [-1, 0, 0] },
  { key: 'top',    idx: [7, 6, 2, 3], n: [0, 1, 0] },
  { key: 'bottom', idx: [0, 1, 5, 4], n: [0, -1, 0] }
]

const SHADE_STEPS = [0.58, 0.72, 0.86, 1.0, 1.13]

function quantizeShade(dot) {
  const t = Math.max(0, Math.min(1, (dot + 1) * 0.5))
  const i = Math.min(SHADE_STEPS.length - 1, Math.floor(t * SHADE_STEPS.length))
  return SHADE_STEPS[i]
}

function createRenderer(gw, gh) {
  const W = gw || 104
  const H = gh || 88
  const len = W * H
  const zbuf = new Float32Array(len)
  const cbuf = new Int16Array(len)
  const tbuf = new Uint8Array(len) // 0=空 1=实体模型 2=地面圆盘/阴影 3=发光件
  const palette = ['']
  const colorCache = Object.create(null)

  let stack = [matIdentity()]
  let cur = stack[0]
  let cam = {
    yaw: 0.45,
    pitch: 0.22,
    zoom: 1,
    targetY: 14.5,
    cy: 0, sy: 1, cp: 1, sp: 0,
    fov: 118,
    scale: 2.35,
    cx: W * 0.5,
    cyScreen: H * 0.54
  }

  function colorId(css) {
    let id = colorCache[css]
    if (!id) {
      id = palette.length
      palette.push(css)
      colorCache[css] = id
    }
    return id
  }

  function begin(opts) {
    const o = opts || {}
    zbuf.fill(-1e9)
    cbuf.fill(0)
    tbuf.fill(0)
    palette.length = 1
    for (const k in colorCache) delete colorCache[k]
    stack = [matIdentity()]
    cur = stack[0]

    const yaw = Number.isFinite(o.yaw) ? o.yaw : 0.45
    const pitch = Math.max(-0.48, Math.min(0.95, Number.isFinite(o.pitch) ? o.pitch : 0.22))
    const zoom = Math.max(0.65, Math.min(2.4, Number.isFinite(o.zoom) ? o.zoom : 1))
    const targetY = Number.isFinite(o.targetY) ? o.targetY : 14.5

    cam = {
      yaw: yaw,
      pitch: pitch,
      zoom: zoom,
      targetY: targetY,
      cy: Math.cos(yaw),
      sy: Math.sin(yaw),
      cp: Math.cos(pitch),
      sp: Math.sin(pitch),
      fov: 122,
      scale: 2.02 * zoom * (W / 104),
      cx: W * 0.5,
      cyScreen: H * (o.screenY || 0.56)
    }
  }

  function project(wx, wy, wz) {
    const y0 = wy - cam.targetY
    // 绕 Y 轴水平旋转（yaw）
    const rx = wx * cam.cy + wz * cam.sy
    const rz = -wx * cam.sy + wz * cam.cy
    // 绕 X 轴俯仰旋转（pitch）
    const ry = y0 * cam.cp - rz * cam.sp
    const vz = y0 * cam.sp + rz * cam.cp
    const denom = Math.max(24, cam.fov - vz)
    const p = (cam.fov / denom) * cam.scale
    return [cam.cx + rx * p, cam.cyScreen - ry * p, vz]
  }

  function rasterTri(p0, p1, p2, cid, tag) {
    const x0 = p0[0], y0 = p0[1], z0 = p0[2]
    const x1 = p1[0], y1 = p1[1], z1 = p1[2]
    const x2 = p2[0], y2 = p2[1], z2 = p2[2]

    const area = (x1 - x0) * (y2 - y0) - (y1 - y0) * (x2 - x0)
    if (Math.abs(area) < 0.001) return

    const minX = Math.max(0, Math.floor(Math.min(x0, x1, x2)))
    const maxX = Math.min(W - 1, Math.ceil(Math.max(x0, x1, x2)))
    const minY = Math.max(0, Math.floor(Math.min(y0, y1, y2)))
    const maxY = Math.min(H - 1, Math.ceil(Math.max(y0, y1, y2)))
    if (minX > maxX || minY > maxY) return

    const inv = 1 / area
    for (let y = minY; y <= maxY; y++) {
      const py = y + 0.5
      const row = y * W
      for (let x = minX; x <= maxX; x++) {
        const px = x + 0.5
        const w0 = ((x1 - px) * (y2 - py) - (y1 - py) * (x2 - px)) * inv
        const w1 = ((x2 - px) * (y0 - py) - (y2 - py) * (x0 - px)) * inv
        const w2 = 1 - w0 - w1
        if (w0 < -0.001 || w1 < -0.001 || w2 < -0.001) continue
        const z = w0 * z0 + w1 * z1 + w2 * z2
        const idx = row + x
        if (z > zbuf[idx]) {
          zbuf[idx] = z
          cbuf[idx] = cid
          tbuf[idx] = tag
        }
      }
    }
  }

  function push() {
    stack.push(cur.slice())
  }

  function pop() {
    if (stack.length > 1) stack.pop()
    cur = stack[stack.length - 1]
  }

  function translate(x, y, z) {
    cur = matMul(cur, [1, 0, 0, x,  0, 1, 0, y,  0, 0, 1, z])
    stack[stack.length - 1] = cur
  }

  function scale(sx, sy, sz) {
    cur = matMul(cur, [sx, 0, 0, 0,  0, sy, 0, 0,  0, 0, sz, 0])
    stack[stack.length - 1] = cur
  }

  function rotX(a) {
    const c = Math.cos(a), s = Math.sin(a)
    cur = matMul(cur, [1, 0, 0, 0,  0, c, -s, 0,  0, s, c, 0])
    stack[stack.length - 1] = cur
  }

  function rotY(a) {
    const c = Math.cos(a), s = Math.sin(a)
    cur = matMul(cur, [c, 0, s, 0,  0, 1, 0, 0,  -s, 0, c, 0])
    stack[stack.length - 1] = cur
  }

  function rotZ(a) {
    const c = Math.cos(a), s = Math.sin(a)
    cur = matMul(cur, [c, -s, 0, 0,  s, c, 0, 0,  0, 0, 1, 0])
    stack[stack.length - 1] = cur
  }

  // 绘制一个 3D 体素方盒
  function box(cx, cy, cz, sx, sy, sz, color, opts) {
    const o = opts || {}
    const hx = sx * 0.5, hy = sy * 0.5, hz = sz * 0.5
    const x0 = cx - hx, x1 = cx + hx
    const y0 = cy - hy, y1 = cy + hy
    const z0 = cz - hz, z1 = cz + hz

    const local = [
      [x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0],
      [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]
    ]
    const pts = new Array(8)
    for (let i = 0; i < 8; i++) {
      const w = transformPt(cur, local[i][0], local[i][1], local[i][2])
      pts[i] = project(w[0], w[1], w[2])
    }

    const tag = o.ground ? 2 : (o.emissive ? 3 : 1)
    for (let f = 0; f < 6; f++) {
      const face = FACES[f]
      const p0 = pts[face.idx[0]]
      const p1 = pts[face.idx[1]]
      const p2 = pts[face.idx[2]]
      const p3 = pts[face.idx[3]]
      // 屏幕坐标系 Y 向下：正面在投影后跨积应 < 0
      const cross = (p1[0] - p0[0]) * (p2[1] - p0[1]) - (p1[1] - p0[1]) * (p2[0] - p0[0])
      if (cross >= 0) continue

      const baseHex = (o.faceColors && o.faceColors[face.key]) || color
      let css
      if (o.emissive) {
        css = shadeHex(baseHex, 1.08, false)
      } else if (o.flat) {
        css = baseHex
      } else {
        const wn = transformDir(cur, face.n[0], face.n[1], face.n[2])
        const dot = wn[0] * LIGHT[0] + wn[1] * LIGHT[1] + wn[2] * LIGHT[2]
        css = shadeHex(baseHex, quantizeShade(dot), true)
      }
      const cid = colorId(css)
      rasterTri(p0, p1, p2, cid, tag)
      rasterTri(p0, p2, p3, cid, tag)
    }
  }

  // 旋转展台圆盘与方位刻度（随模型一起转，增强 3D 空间手感）
  function drawTurntable(radius) {
    const r = radius || 13
    box(0, -0.6, 0, r * 1.9, 0.8, r * 1.9, '#1f2630', { ground: true, flat: true })
    box(0, -0.15, 0, r * 1.55, 0.25, r * 1.55, '#27313d', { ground: true, flat: true })
    // 四个方位刻点（前金后灰）
    box(0, 0.02, r * 0.82, 2.2, 0.25, 1.1, '#d4af37', { ground: true, flat: true })
    box(0, 0.02, -r * 0.82, 1.6, 0.25, 0.9, '#4c5c6d', { ground: true, flat: true })
    box(r * 0.82, 0.02, 0, 0.9, 0.25, 1.6, '#4c5c6d', { ground: true, flat: true })
    box(-r * 0.82, 0.02, 0, 0.9, 0.25, 1.6, '#4c5c6d', { ground: true, flat: true })
    // 脚底投影
    box(0, 0.05, 0, r * 0.92, 0.16, r * 0.72, '#13171e', { ground: true, flat: true })
  }

  // 像素外轮廓 + 深度折痕后处理
  function outlinePass() {
    const outId = colorId(OUTLINE_COLOR)
    const creaseId = colorId(CREASE_COLOR)
    const mark = new Uint8Array(len) // 1=外轮廓 2=折痕

    for (let y = 1; y < H - 1; y++) {
      const row = y * W
      for (let x = 1; x < W - 1; x++) {
        const i = row + x
        const t = tbuf[i]
        if (t === 0 || t === 2) {
          if (
            tbuf[i - 1] === 1 || tbuf[i + 1] === 1 ||
            tbuf[i - W] === 1 || tbuf[i + W] === 1 ||
            tbuf[i - 1] === 3 || tbuf[i + 1] === 3 ||
            tbuf[i - W] === 3 || tbuf[i + W] === 3
          ) {
            mark[i] = 1
          }
        } else if (t === 1) {
          // 前后部件深度差大时加一条微妙像素折痕（如手臂掠过躯干、背架在肩后）
          const z = zbuf[i]
          if (
            (tbuf[i + 1] === 1 && zbuf[i + 1] - z > 4.8) ||
            (tbuf[i + W] === 1 && zbuf[i + W] - z > 4.8)
          ) {
            mark[i] = 2
          }
        }
      }
    }

    for (let i = 0; i < len; i++) {
      if (mark[i] === 1) cbuf[i] = outId
      else if (mark[i] === 2) cbuf[i] = creaseId
    }
  }

  // 水平游程编码（RLE）整数倍像素块输出到 Canvas 2D
  function flush(ctx, canvasW, canvasH, opts) {
    const o = opts || {}
    if (o.outline !== false) outlinePass()
    const pixelSize = Math.max(1, Math.floor(Math.min(canvasW / W, canvasH / H)))
    const drawW = W * pixelSize
    const drawH = H * pixelSize
    const ox = Math.floor((canvasW - drawW) * 0.5)
    const oy = Math.floor((canvasH - drawH) * 0.5)

    for (let y = 0; y < H; y++) {
      const row = y * W
      const sy = oy + y * pixelSize
      let x = 0
      while (x < W) {
        const cid = cbuf[row + x]
        if (!cid) { x++; continue }
        let x2 = x + 1
        while (x2 < W && cbuf[row + x2] === cid) x2++
        ctx.fillStyle = palette[cid]
        ctx.fillRect(ox + x * pixelSize, sy, (x2 - x) * pixelSize, pixelSize)
        x = x2
      }
    }

    return { gw: W, gh: H, pixelSize: pixelSize, ox: ox, oy: oy }
  }

  // 供 Node 自动化测试读取非空像素统计
  function stats() {
    let modelPx = 0
    let glowPx = 0
    let minX = W, maxX = -1, minY = H, maxY = -1
    for (let y = 0; y < H; y++) {
      const row = y * W
      for (let x = 0; x < W; x++) {
        const t = tbuf[row + x]
        if (t === 1 || t === 3) {
          modelPx++
          if (t === 3) glowPx++
          if (x < minX) minX = x
          if (x > maxX) maxX = x
          if (y < minY) minY = y
          if (y > maxY) maxY = y
        }
      }
    }
    return { modelPx: modelPx, glowPx: glowPx, bounds: { minX: minX, maxX: maxX, minY: minY, maxY: maxY } }
  }

  return {
    W: W,
    H: H,
    begin: begin,
    push: push,
    pop: pop,
    translate: translate,
    scale: scale,
    rotX: rotX,
    rotY: rotY,
    rotZ: rotZ,
    box: box,
    drawTurntable: drawTurntable,
    flush: flush,
    stats: stats
  }
}

module.exports = { createRenderer: createRenderer }
