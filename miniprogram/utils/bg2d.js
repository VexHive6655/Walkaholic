// miniprogram/utils/bg2d.js —— Walkaholic 高精细 2D 正交像素背景引擎（v7）
// 接入自《更新后的javascript没有.md》，并按本项目做了三处适配：
//   1) 与 pages/game/game.js 的 resolveScene() 字段对齐（startSky / skyEnd / mtnLight ... shape）
//   2) 支持项目已有的天气类型（timefall / leaves / petals / embers / bt_strands / mist / ash ...）
//   3) 动态天空支持按 ratio 在 startSky→skyEnd 之间插值（保留原游戏的昼夜演进）
// 特性（原 v7）：
//   - 375×240 逻辑分辨率、2px 整数网格对齐、#231f34 深紫黑描边
//   - 24 小时连续日月轨道（消除整点跳跃）+ Bayer 有序抖动渐变天空
//   - 7 层舒缓视差 + 有机多峰山脉 + 双层细节森林
//   - 精雕核心建筑（风电场群 / 瑞文戴尔双级立体瀑布与拱桥 / 七层密檐宝塔），按当日进度极慢从右移至左
//   - 材质化起伏路面（±4px 偶数取整缓坡 + 草皮破边），导出 roadOffsetAt 供人物与同伴采样
//   - 低频贯穿天地分叉大闪电 + 慢速弥散雾气 + 热浪/冰霜滤镜
//   - 2 分钟慢航三大精细化彩蛋（BT 巨鲸摆尾划水喷气 / 天空巨鹰扇翅滑翔 / 筋斗云大圣红披风金箍棒）

const INK = '#231f34'
const bgAssets = require('./bgAssets')
const BAYER4 = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5]
]

// 背景引擎自带的高精细地标（其余 shape 由 game.js 的 drawHero 继续绘制）
const BUILTIN_SHAPES = { wind_farm: 1, rivendell: 1, pagoda: 1 }

// 内部瞬态动画状态（雷暴闪电与慢航彩蛋计时）
let boltLife = 0
let boltX = 160
let eggFrame = 0

function r(ctx, x, y, w, h, color) {
  ctx.fillStyle = color
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h))
}

function wrap(v, m) {
  m = m || 1
  return ((v % m) + m) % m
}

function hash(n) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453
  return s - Math.floor(s)
}

function hexToRgb(c) {
  const s = String(c == null ? '' : c).trim()
  if (s.charAt(0) === '#') {
    let h = s.slice(1)
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2]
    const n = parseInt(h.slice(0, 6), 16)
    if (!isNaN(n)) return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
  }
  const m = s.match(/^rgba?\(([^)]+)\)$/i)
  if (m) {
    const p = m[1].split(',').map(Number)
    return [p[0] || 0, p[1] || 0, p[2] || 0]
  }
  return [128, 128, 128]
}

function lerpHex(a, b, t) {
  const A = hexToRgb(a), B = hexToRgb(b)
  t = Math.max(0, Math.min(1, Number(t) || 0))
  return 'rgb(' +
    Math.round(A[0] + (B[0] - A[0]) * t) + ',' +
    Math.round(A[1] + (B[1] - A[1]) * t) + ',' +
    Math.round(A[2] + (B[2] - A[2]) * t) + ')'
}

/* ==================== 共享地面起伏函数 ==================== */
// ±4px 偶数取整缓坡，供背景路面、路边物体、主角与同伴共同采样
function roadOffsetAt(worldX) {
  const a = Math.sin(worldX * 0.011) * 3.0
  const b = Math.sin(worldX * 0.026 + 1.3) * 1.6
  return Math.round((a + b) / 2) * 2
}

/* ==================== 1. 24 小时连续光照与日月轨道 ==================== */
function timeLighting(hourFloat) {
  const h = ((Number(hourFloat) % 24) + 24) % 24
  const sunT = (h - 5.5) / 13.0
  const sunAlpha = (h >= 5.0 && h <= 19.0)
    ? Math.max(0, Math.min(1, Math.sin(Math.max(0, Math.min(1, (h - 5.0) / 14.0)) * Math.PI) * 1.3))
    : 0
  const moonRaw = h >= 18.0 ? h - 18.0 : h + 6.0
  const moonT = moonRaw / 12.0
  const moonAlpha = (h >= 18.0 || h <= 6.0)
    ? Math.max(0, Math.min(1, Math.sin(Math.max(0, Math.min(1, moonT)) * Math.PI) * 1.3))
    : 0
  const dawnW = Math.max(0, 1 - Math.abs(h - 6.2) / 1.8)
  const duskW = Math.max(0, 1 - Math.abs(h - 17.8) / 1.8)
  const warmW = Math.max(dawnW, duskW)
  const nightW = Math.max(0, Math.min(1, (moonAlpha - 0.15) * 1.1))
  return {
    hour: h,
    isDay: h >= 5.5 && h < 18.5,
    night: !(h >= 5.5 && h < 18.5),
    sunT: Math.max(0, Math.min(1, sunT)),
    sunAlpha,
    moonT: Math.max(0, Math.min(1, moonT)),
    moonAlpha,
    warmW,
    nightW,
    heat: h >= 11.2 && h <= 14.8,
    cold: h >= 21 || h <= 5.5
  }
}

/* ==================== 2. 随机天气系统 ==================== */
function pickWeather(themeId, seed) {
  const s = Math.abs(Math.sin((seed || Date.now()) * 0.0017))
  const intensity = s < 0.4 ? 1 : (s < 0.75 ? 2 : 3)
  if (s < 0.22) return { type: 'clear', name: '晴朗', intensity: 1, extreme: false }
  if (s < 0.44) return { type: 'fog', name: intensity === 3 ? '浓雾' : (intensity === 2 ? '中雾' : '薄雾'), intensity, extreme: false }
  if (s < 0.66) return { type: 'rain', name: intensity === 3 ? '暴雨' : (intensity === 2 ? '中雨' : '细雨'), intensity, extreme: false }
  if (s < 0.84) return { type: 'snow', name: intensity === 3 ? '暴雪' : (intensity === 2 ? '中雪' : '小雪'), intensity, extreme: false }
  if (themeId === 'death_stranding') return { type: 'storm_timefall', name: '时间雨雷暴', intensity: 3, extreme: true }
  if (themeId === 'lotr') return { type: 'ash_storm', name: '余烬风暴', intensity: 3, extreme: true }
  return { type: 'sand_storm', name: '黄风沙暴', intensity: 3, extreme: true }
}

/* ==================== 3. 天空、日月与静止远景锚点 ==================== */
// 静态天空层（可被离屏缓存）：抖动渐变 + 冷暖色调 + 霞光
function drawSkyBase(ctx, VW, gy, scene, light) {
  const sky = (scene && scene.startSky && scene.startSky.length >= 2) ? scene.startSky : ['#5b6f7a', '#9fb3bd']
  const top = sky[0]
  const mid = lerpHex(sky[0], sky[1], 0.5)
  const bot = sky[1]
  const splitY = Math.round(gy * 0.48)

  for (let y = 0; y < gy; y += 2) {
    const upper = y < splitY
    const cA = upper ? top : mid
    const cB = upper ? mid : bot
    const t = upper ? y / Math.max(1, splitY) : (y - splitY) / Math.max(1, gy - splitY)
    r(ctx, 0, y, VW, 2, cA)
    for (let x = 0; x < VW; x += 2) {
      const thr = (BAYER4[(y >> 1) & 3][(x >> 1) & 3] + 0.5) / 16
      if (t > thr) r(ctx, x, y, 2, 2, cB)
    }
  }

  if (light.warmW > 0.02) {
    r(ctx, 0, 0, VW, gy, 'rgba(255,128,62,' + (light.warmW * 0.25).toFixed(3) + ')')
    r(ctx, 0, gy - 40, VW, 40, 'rgba(255,186,112,' + (light.warmW * 0.30).toFixed(3) + ')')
  }
  if (light.nightW > 0.02) {
    r(ctx, 0, 0, VW, gy, 'rgba(10,16,44,' + (light.nightW * 0.54).toFixed(3) + ')')
  }
}

// 动态层：星群、日月
function drawSkyBodies(ctx, VW, gy, light, frame) {
  if (light.nightW > 0.25) {
    const sa = (light.nightW - 0.25) * 0.9
    for (let i = 0; i < 28; i++) {
      const bx = wrap(i * 53 + 17, VW)
      const by = wrap(i * 19 + 7, Math.max(12, gy - 48))
      const sz = ((frame >> 5) + i) % 7 === 0 ? 2 : 1
      r(ctx, bx, by, sz, sz, 'rgba(232,244,255,' + sa.toFixed(2) + ')')
    }
  }

  if (light.sunAlpha > 0.02) {
    const sx = Math.round(VW * (0.08 + light.sunT * 0.84))
    const sy = Math.round(gy - 10 - Math.sin(light.sunT * Math.PI) * (gy - 36))
    ctx.save()
    ctx.globalAlpha = light.sunAlpha
    r(ctx, sx - 18, sy - 18, 36, 36, 'rgba(255,220,140,0.14)')
    r(ctx, sx - 11, sy - 11, 22, 22, 'rgba(255,235,170,0.24)')
    r(ctx, sx - 6, sy - 6, 12, 12, light.warmW > 0.4 ? '#ffbe76' : '#fffbe0')
    ctx.restore()
  }

  if (light.moonAlpha > 0.02) {
    const mx = Math.round(VW * (0.08 + light.moonT * 0.84))
    const my = Math.round(gy - 12 - Math.sin(light.moonT * Math.PI) * (gy - 40))
    ctx.save()
    ctx.globalAlpha = light.moonAlpha
    r(ctx, mx - 13, my - 13, 26, 26, 'rgba(190,220,255,0.12)')
    r(ctx, mx - 5, my - 5, 10, 10, '#eaf3ff')
    r(ctx, mx - 2, my - 5, 4, 4, '#cadbf0')
    ctx.restore()
  }
}

function drawSkyAndCelestial(ctx, VW, gy, scene, light, frame) {
  drawSkyBase(ctx, VW, gy, scene, light)
  drawSkyBodies(ctx, VW, gy, light, frame)
}

// 静态天空离屏缓存（只保留最近一帧；环境变化时重建；无 wx 环境自动降级）
const skyCache = { key: '', canvas: null, failed: false }

function makeOffscreen(w, h) {
  try {
    if (typeof wx !== 'undefined' && typeof wx.createOffscreenCanvas === 'function') {
      return wx.createOffscreenCanvas({ type: '2d', width: w, height: h })
    }
  } catch (e) { /* ignore */ }
  return null
}

function skyKey(scene, light, VW, gy) {
  const sky = (scene && scene.startSky) || ['', '']
  return sky[0] + '|' + sky[1] + '|' + light.warmW.toFixed(2) + '|' + light.nightW.toFixed(2) + '|' + VW + 'x' + gy
}

function drawDistantAnchor(ctx, VW, gy, themeId) {
  const ax = Math.round(VW * 0.24)
  if (themeId === 'death_stranding') {
    const cols = ['rgba(120,200,255,0.12)', 'rgba(255,220,150,0.09)']
    cols.forEach((c, idx) => {
      for (let i = -28; i <= 28; i += 4) {
        const y = gy - 82 - Math.round((1 - (i * i) / 784) * 22) + idx * 3
        r(ctx, ax + i, y, 4, 2, c)
      }
    })
  } else if (themeId === 'lotr') {
    r(ctx, ax - 24, gy - 88, 48, 88, 'rgba(130,150,175,0.22)')
    r(ctx, ax - 14, gy - 102, 28, 16, 'rgba(235,245,255,0.24)')
  } else {
    r(ctx, ax - 16, gy - 94, 32, 8, 'rgba(245,215,140,0.20)')
    r(ctx, ax - 10, gy - 86, 6, 86, 'rgba(220,190,130,0.16)')
    r(ctx, ax + 4, gy - 86, 6, 86, 'rgba(220,190,130,0.16)')
  }
}

/* ==================== 4. 有机多峰山脉 ==================== */
function mountainHeightAt(worldX, seed) {
  const x = worldX * 0.012 + seed * 3.7
  const w1 = Math.sin(x) * 22
  const w2 = Math.sin(x * 2.17 + 1.4) * 14
  const w3 = Math.cos(x * 4.31 - 0.8) * 6
  const ridge = (1 - Math.abs(Math.sin(x * 0.72 + 0.5))) * 26
  return Math.max(12, Math.min(82, Math.round(20 + w1 + w2 + w3 + ridge)))
}

function drawOrganicMountains(ctx, VW, gy, scene, scrollX) {
  const mtnFar = scene.mtnFar || scene.mtnDark
  const mtnRidge = scene.mtnRidge || scene.mtnLight

  const fScroll = scrollX * 0.04
  for (let x = 0; x < VW; x += 2) {
    const h = Math.round(mountainHeightAt(x + fScroll, 1.2) * 1.05)
    r(ctx, x, gy - h, 2, h, mtnFar)
  }

  const mScroll = scrollX * 0.10
  for (let x = 0; x < VW; x += 2) {
    const wx = x + mScroll
    const h = Math.round(mountainHeightAt(wx, 5.8) * 0.84)
    const hNext = Math.round(mountainHeightAt(wx + 4, 5.8) * 0.84)
    const baseCol = hNext > h ? scene.mtnLight : scene.mtnDark
    r(ctx, x, gy - h, 2, h, baseCol)
    if (Math.abs(hNext - h) <= 2 && h > 36) r(ctx, x, gy - h, 2, 2, mtnRidge)
    if (scene.snowCap && h > 42 + Math.round(Math.sin(wx * 0.15) * 4)) {
      r(ctx, x, gy - h, 2, 5 + (Math.abs(Math.sin(wx * 0.2)) > 0.5 ? 2 : 0), '#eef6fa')
    }
    if (x % 8 === 0 && h > 24) {
      const rockY = gy - Math.round(h * (0.45 + hash(Math.floor(wx / 8)) * 0.25))
      r(ctx, x, rockY, 2, 4, 'rgba(15,15,25,0.22)')
    }
  }
}

/* ==================== 5. 精雕核心建筑（按一天进度极慢移至左侧） ==================== */
function drawOneTurbine(ctx, x, gy, height, bladeLen, speed, phase, scaleColor, frame) {
  const topY = gy - height
  const w = height > 65 ? 6 : (height > 48 ? 4 : 3)
  r(ctx, x - Math.floor(w / 2) - 1, topY, w + 2, height, INK)
  r(ctx, x - Math.floor(w / 2), topY + 1, w, height - 1, scaleColor)
  r(ctx, x - Math.floor(w / 2), topY + 1, Math.max(1, Math.floor(w / 2)), height - 1, '#e4edf5')
  if (height > 65) {
    for (let y = topY + 14; y < gy - 12; y += 9) r(ctx, x + 1, y, 2, 2, '#64748b')
  }
  r(ctx, x - 4, topY - 4, 10, 5, INK)
  r(ctx, x - 3, topY - 3, 8, 3, '#d0dae3')
  ctx.save()
  ctx.translate(x, topY - 1)
  for (let i = 0; i < 3; i++) {
    ctx.save()
    ctx.rotate(frame * speed + phase + (i * Math.PI * 2) / 3)
    ctx.fillStyle = INK
    ctx.fillRect(-2, -bladeLen - 1, 4, bladeLen + 1)
    ctx.fillStyle = '#f2f7fb'
    ctx.fillRect(-1, -bladeLen, 2, bladeLen)
    ctx.restore()
  }
  ctx.restore()
  r(ctx, x - 2, topY - 3, 4, 4, '#64748b')
  if ((frame + Math.round(phase * 10)) % 68 < 22) r(ctx, x + 4, topY - 6, 2, 2, '#ff4d4d')
}

function drawCoreBuildingSlow(ctx, VW, gy, shape, dayFrac, frame, weather) {
  if (!BUILTIN_SHAPES[shape]) return false
  const x = Math.round(VW * (0.78 - dayFrac * 0.56))
  const isStorm = weather && (weather.type === 'rain' || weather.type === 'storm_timefall') && weather.intensity >= 3
  const speed = isStorm ? 0.042 : 0.012

  if (shape === 'wind_farm') {
    r(ctx, x - 42, gy - 20, 22, 20, '#2a363c')
    r(ctx, x - 40, gy - 18, 18, 18, '#3d4f57')
    r(ctx, x - 36, gy - 14, 4, 4, '#6ae8ff')
    r(ctx, x - 28, gy - 14, 4, 4, '#ffab39')
    drawOneTurbine(ctx, x + 36, gy, 44, 15, speed * 0.85, 1.4, '#8fa0ad', frame)
    drawOneTurbine(ctx, x - 24, gy, 58, 20, speed * 0.95, 0.5, '#a4b4c2', frame)
    drawOneTurbine(ctx, x + 4, gy, 78, 27, speed, 0.0, '#b8c6d1', frame)
  } else if (shape === 'rivendell') {
    r(ctx, x - 46, gy - 54, 92, 54, '#2c3545')
    r(ctx, x - 44, gy - 52, 34, 52, '#3d4a5e')
    r(ctx, x + 14, gy - 46, 30, 46, '#232b38')
    r(ctx, x - 46, gy - 54, 92, 4, '#528f6e')
    r(ctx, x - 18, gy - 32, 34, 3, '#487a5e')

    const drawSpire = (sx, sy, sw, sh) => {
      r(ctx, sx - 1, sy - sh - 1, sw + 2, sh + 2, INK)
      r(ctx, sx, sy - sh, sw, sh, '#d8e3ed')
      r(ctx, sx, sy - sh, Math.max(2, Math.floor(sw * 0.4)), sh, '#f2f7fb')
      r(ctx, sx - 1, sy - sh - 6, sw + 2, 6, '#5b92b5')
      r(ctx, sx + 1, sy - sh - 12, Math.max(2, sw - 2), 6, '#7bb1d4')
      r(ctx, sx + Math.floor(sw / 2) - 1, sy - sh - 17, 2, 5, '#e8f4fc')
      for (let wy = sy - sh + 6; wy < sy - 6; wy += 9) {
        r(ctx, sx + Math.floor(sw / 2) - 1, wy, 3, 5, '#ffd54f')
      }
    }
    drawSpire(x - 36, gy - 52, 10, 32)
    drawSpire(x - 22, gy - 52, 14, 48)
    drawSpire(x + 18, gy - 46, 12, 38)
    drawSpire(x + 32, gy - 46, 9, 26)

    r(ctx, x - 12, gy - 42, 32, 5, INK)
    r(ctx, x - 11, gy - 41, 30, 3, '#e9eff5')
    r(ctx, x - 11, gy - 38, 4, 4, '#b8c6d4')
    r(ctx, x + 15, gy - 38, 4, 4, '#b8c6d4')
    r(ctx, x - 6, gy - 44, 2, 2, '#ffe082')
    r(ctx, x + 3, gy - 44, 2, 2, '#ffe082')
    r(ctx, x + 12, gy - 44, 2, 2, '#ffe082')

    const wfX = x - 8, wfW = 22
    r(ctx, wfX, gy - 50, wfW, 18, '#2b8ab0')
    r(ctx, wfX + 2, gy - 50, wfW - 4, 18, '#4bbbe0')
    r(ctx, wfX - 2, gy - 33, wfW + 4, 4, '#bfefff')
    r(ctx, wfX - 2, gy - 29, wfW + 4, 29, '#24799c')
    r(ctx, wfX, gy - 29, wfW, 29, '#48bce0')
    const flow = (frame >> 1) % 12
    for (let s = 0; s < 5; s++) {
      const sx = wfX + 2 + s * 4
      r(ctx, sx, gy - 49 + ((flow + s * 3) % 12), 2, 5, '#e8fbff')
      r(ctx, sx - 1, gy - 28 + ((flow * 2 + s * 5) % 22), 2, 7, '#f2fdff')
    }
    const mistW = 34 + Math.round(Math.sin(frame * 0.06) * 4)
    r(ctx, wfX - 6, gy - 7, mistW, 7, 'rgba(220,248,255,0.55)')
    r(ctx, wfX - 2, gy - 11, mistW - 8, 5, 'rgba(235,252,255,0.42)')
  } else {
    // pagoda：七层密檐宝塔
    r(ctx, x - 44, gy - 18, 88, 18, INK)
    r(ctx, x - 42, gy - 16, 84, 16, '#8f3229')
    r(ctx, x - 46, gy - 19, 92, 4, '#472d27')
    r(ctx, x - 10, gy - 12, 20, 12, '#3a221c')
    r(ctx, x - 34, gy - 12, 5, 5, '#ffd54f')
    r(ctx, x + 29, gy - 12, 5, 5, '#ffd54f')
    for (let t = 0; t < 7; t++) {
      const w = 44 - t * 4
      const bx = x - Math.round(w / 2)
      const by = gy - 18 - t * 11
      r(ctx, bx - 1, by - 1, w + 2, 11, INK)
      r(ctx, bx, by, w, 9, t % 2 ? '#8c6958' : '#a37e6d')
      r(ctx, bx, by, 5, 9, '#c7a493')
      r(ctx, bx - 4, by, w + 8, 3, '#422a24')
      r(ctx, bx - 5, by - 2, 2, 2, '#422a24')
      r(ctx, bx + w + 3, by - 2, 2, 2, '#422a24')
      r(ctx, bx - 4, by + 3, 2, 2, '#f4c553')
      r(ctx, bx + w + 2, by + 3, 2, 2, '#f4c553')
      r(ctx, x - 2, by + 4, 4, 4, '#ffd54f')
    }
    r(ctx, x - 2, gy - 108, 4, 16, '#f4c553')
    r(ctx, x - 4, gy - 102, 8, 2, '#ffe082')
  }
  return true
}

/* ==================== 6. 双层细节森林 ==================== */
function drawTreePixel(ctx, x, baseY, type, h, colDark, colLight, trunkCol) {
  const tw = h > 20 ? 3 : 2
  r(ctx, x, baseY - Math.round(h * 0.35), tw, Math.round(h * 0.35), trunkCol)
  if (type === 'pine') {
    const tiers = h > 22 ? 4 : 3
    for (let t = 0; t < tiers; t++) {
      const w = (tiers - t) * 4 + 2
      const ty = baseY - Math.round(h * 0.28) - t * 5
      r(ctx, x - Math.round((w - tw) / 2), ty, w, 4, colDark)
      r(ctx, x - Math.round((w - tw) / 2), ty, Math.max(2, Math.round(w * 0.45)), 2, colLight)
    }
  } else {
    const cw = Math.round(h * 0.58)
    const ch = Math.round(h * 0.48)
    const cy = baseY - Math.round(h * 0.32) - ch
    r(ctx, x - Math.round(cw * 0.4), cy + 2, cw, ch, colDark)
    r(ctx, x - Math.round(cw * 0.3), cy, Math.round(cw * 0.72), Math.round(ch * 0.7), colLight)
    r(ctx, x - Math.round(cw * 0.15), cy + 1, 3, 2, 'rgba(255,255,240,0.22)')
  }
}

function drawDetailedForest(ctx, VW, gy, scene, scrollX) {
  const forestFar = scene.forestFar || scene.hillDark
  const forestNear = scene.forestNear || scene.hillLight
  const treeType = scene.treeType || 'broadleaf'

  r(ctx, 0, gy - 12, VW, 12, 'rgba(220,235,240,0.10)')
  const fStep = 14, fScroll = scrollX * 0.24
  const fStart = Math.floor(fScroll / fStep), fOff = wrap(fScroll, fStep)
  for (let i = -1; i * fStep - fOff < VW + fStep; i++) {
    const idx = fStart + i
    if (hash(idx * 3.1) < 0.32) continue
    const tx = Math.round(i * fStep - fOff + hash(idx * 7.3) * 6)
    const th = 12 + Math.round(hash(idx * 5.7) * 12)
    drawTreePixel(ctx, tx, gy + roadOffsetAt(tx + scrollX) * 0.2, treeType, th, forestFar, forestNear, '#2a221d')
  }

  const nStep = 30, nScroll = scrollX * 0.42
  const nStart = Math.floor(nScroll / nStep), nOff = wrap(nScroll, nStep)
  for (let i = -1; i * nStep - nOff < VW + nStep; i++) {
    const idx = nStart + i
    if (hash(idx * 9.7) < 0.50) continue
    const tx = Math.round(i * nStep - nOff + hash(idx * 11.1) * 12)
    const th = 18 + Math.round(hash(idx * 13.3) * 14)
    drawTreePixel(ctx, tx, gy + roadOffsetAt(tx + scrollX) * 0.35, treeType, th, forestNear, scene.groundTop, '#3b2b20')
  }
}

/* ==================== 7. 材质化起伏路面 ==================== */
function drawRichGroundAndRoad(ctx, VW, VH, gy, scene, themeId, scrollX) {
  const roadBase = scene.roadBase || scene.road || '#5c554c'
  const roadDark = scene.roadDark || '#2f2a26'
  const roadHi = scene.roadHi || '#9e9589'
  const rh = 18

  for (let x = 0; x < VW; x += 2) {
    const wx = x + scrollX, dy = roadOffsetAt(wx), lgy = gy + dy
    r(ctx, x, lgy, 2, VH - lgy, scene.ground)
    const hEdge = 3 + (hash(Math.floor(wx / 4) * 2.3) > 0.5 ? 2 : 0)
    r(ctx, x, lgy, 2, hEdge, scene.groundTop)
    const ry = lgy + 14
    r(ctx, x, ry, 2, rh, roadBase)
    if (hash(Math.floor(wx / 6) * 4.1) > 0.55) {
      r(ctx, x, ry - 1, 2, 2, scene.groundTop)
      r(ctx, x, ry + rh - 1, 2, 2, scene.ground)
    }
  }

  if (themeId === 'death_stranding') {
    for (let i = 0; i < 18; i++) {
      const rx = wrap(i * 28 - scrollX, VW + 40) - 20
      const ry = gy + 14 + roadOffsetAt(rx + scrollX)
      r(ctx, rx, ry + 3 + (i % 3) * 4, 4, 2, roadDark)
      if (i % 5 === 0) r(ctx, rx + 8, ry + 6, 12, 3, 'rgba(130,200,235,0.22)')
      if (i % 3 === 0) r(ctx, rx + 4, ry + 11, 2, 2, roadHi)
    }
  } else if (themeId === 'lotr') {
    for (let x = 0; x < VW; x += 2) {
      const ry = gy + 14 + roadOffsetAt(x + scrollX)
      r(ctx, x, ry + 4, 2, 2, roadDark)
      r(ctx, x, ry + 12, 2, 2, roadDark)
    }
    for (let i = 0; i < 22; i++) {
      const rx = wrap(i * 24 - scrollX, VW + 40) - 20
      const ry = gy + 14 + roadOffsetAt(rx + scrollX)
      r(ctx, rx, ry + 2 + (i % 4) * 4, 3, 2, i % 2 ? roadHi : roadDark)
    }
  } else {
    const tileW = 24, off = wrap(scrollX, tileW)
    for (let x = -tileW; x < VW + tileW; x += tileW) {
      const sx = Math.round(x - off)
      const ry = gy + 14 + roadOffsetAt(sx + scrollX)
      r(ctx, sx, ry, 2, rh, roadDark)
      r(ctx, sx + 12, ry + 9, 2, 9, roadDark)
      r(ctx, sx + 3, ry + 2, 16, 2, roadHi)
    }
  }

  const fOff = wrap(scrollX * 1.4, 44)
  for (let i = -1; i * 44 - fOff < VW + 44; i++) {
    const fx = Math.round(i * 44 - fOff)
    r(ctx, fx, VH - 6, 2, 6, 'rgba(18,16,26,0.45)')
    r(ctx, fx + 4, VH - 4, 2, 4, 'rgba(18,16,26,0.40)')
  }
}

/* ==================== 7.5 扩展素材库（bgAssets）：地面小物件 / 天空彩蛋 / 扩展地标 ==================== */
const THEME_WORLD = { death_stranding: 'ds', lotr: 'lotr', xiyouji: 'xyj' }
const THEME_EXTRA_LANDMARK = { death_stranding: 'timefall_shelter', lotr: 'weathertop', xiyouji: 'wuzhi_mountain' }

// 地面稀疏小物件：与路面共享 roadOffsetAt，慢速随场景滚动；每世界 3 种随机出现
function drawGroundProps(ctx, VW, VH, gy, themeId, scrollX, frame, light) {
  const world = THEME_WORLD[themeId] || 'ds'
  const set = bgAssets.PROPS_BY_WORLD[world]
  if (!set) return
  const keys = Object.keys(set)
  const step = 104
  const off = wrap(scrollX, step)
  const base = Math.floor(scrollX / step)
  for (let i = -1; i * step - off < VW + step; i++) {
    const idx = base + i
    if (hash(idx * 3.7 + 1.3) < 0.42) continue
    const key = keys[Math.floor(hash(idx * 5.1 + 0.7) * keys.length) % keys.length]
    const x = Math.round(i * step - off + hash(idx * 7.7) * 36 + 30)
    const y = gy + 16 + roadOffsetAt(x + scrollX)
    set[key](ctx, x, y, frame + idx * 7, { night: !!(light && light.night), nightAlpha: light ? light.nightW : 0 })
  }
}

// 天空与远景彩蛋（bgAssets）
function drawSkyEggsExtra(ctx, VW, gy, themeId, frame, light) {
  const eggs = bgAssets.SKY_EGGS_EXTRA
  if (themeId === 'death_stranding') {
    // 高空浮空 BT（极慢漂移）+ 低空货运无人机
    const bx = Math.round(wrap(VW * 0.62 + frame * 0.02, VW + 60) - 30)
    eggs.ds_floating_bt(ctx, bx, Math.round(gy * 0.52), frame)
    const dx = Math.round(wrap(VW + 40 - frame * 0.08, VW + 80) - 40)
    eggs.ds_drone(ctx, dx, Math.round(gy * 0.30 + Math.sin(frame * 0.03) * 3), frame)
  } else if (themeId === 'lotr') {
    // 夜晚限定：甘道夫烟火
    if (light && light.nightW > 0.3) {
      eggs.lotr_firework(ctx, Math.round(VW * 0.72), Math.round(gy * 0.22), frame)
    }
  } else {
    // 西游记：远山仙鹤
    const cx = Math.round(wrap(VW * 0.35 + frame * 0.05, VW + 60) - 30)
    eggs.xyj_crane(ctx, cx, Math.round(gy * 0.34 + Math.sin(frame * 0.02) * 4), frame)
  }
}

// 扩展地标（bgAssets.LANDMARKS_EXTRA）：显式 shape 用慢移位置；否则中景补一个该世界的扩展地标
function drawExtraLandmark(ctx, VW, gy, themeId, frame, light, weather, shape, slowX) {
  const fn = bgAssets.LANDMARKS_EXTRA[shape]
  if (!fn) return false
  const wtype = (weather && weather.type) || 'clear'
  fn(ctx, slowX, gy, frame, { weather: wtype, nightAlpha: light ? light.nightW : 0 })
  return true
}

/* ==================== 8. v7 三大精细化彩蛋 ==================== */
function drawEasterEggs(ctx, VW, themeId, frame) {
  const cycle = eggFrame % 9600
  if (cycle > 7200) return
  const t = cycle / 7200

  if (themeId === 'death_stranding') {
    const wx = Math.round(VW + 60 - t * (VW + 150))
    const wy = 46 + Math.round(Math.sin(frame * 0.015) * 4)
    const body = 'rgba(28, 52, 76, 0.44)'
    const belly = 'rgba(72, 118, 148, 0.34)'
    const tailWag = Math.round(Math.sin(frame * 0.05) * 4)
    const finFlap = Math.round(Math.sin(frame * 0.04) * 2)

    for (let i = 0; i < 4; i++) {
      const sx = wx + 12 + i * 11
      const sway = Math.round(Math.sin(frame * 0.03 + i * 1.4) * 2)
      r(ctx, sx + sway, wy + 16, 1, 14 + (i % 2) * 8, 'rgba(18, 28, 42, 0.28)')
    }
    r(ctx, wx + 2, wy + 4, 10, 10, body)
    r(ctx, wx + 6, wy, 30, 14, body)
    r(ctx, wx + 12, wy - 4, 20, 4, body)
    r(ctx, wx + 36, wy + 3, 16, 9, body)
    r(ctx, wx + 50, wy + 6, 10, 5, body)
    r(ctx, wx + 4, wy + 12, 28, 3, belly)
    r(ctx, wx + 10, wy + 11, 16, 1, 'rgba(180,225,245,0.22)')
    r(ctx, wx + 8, wy + 8, 2, 2, 'rgba(170,235,255,0.52)')
    r(ctx, wx + 18, wy + 12 + finFlap, 8, 4, body)
    r(ctx, wx + 22, wy + 15 + finFlap, 5, 3, body)
    r(ctx, wx + 58, wy + 7 + Math.round(tailWag * 0.5), 6, 4, body)
    r(ctx, wx + 62, wy + 2 + tailWag, 8, 4, body)
    r(ctx, wx + 62, wy + 10 + tailWag, 8, 4, body)
    if (frame % 260 < 50) {
      const sp = Math.round((frame % 260) / 8)
      r(ctx, wx + 14, wy - 6 - sp, 2, 3, 'rgba(210,240,255,0.32)')
      r(ctx, wx + 18, wy - 5 - sp, 2, 3, 'rgba(210,240,255,0.24)')
    }
  } else if (themeId === 'lotr') {
    const ex = Math.round(-50 + t * (VW + 110))
    const ey = 40 + Math.round(Math.sin(frame * 0.014) * 6)
    const dark = 'rgba(42, 32, 28, 0.82)'
    const wingCol = 'rgba(68, 52, 42, 0.80)'
    const flap = Math.round(Math.sin(frame * 0.07) * 6)

    r(ctx, ex - 10, ey + 1, 7, 4, dark)
    r(ctx, ex - 12, ey, 4, 6, wingCol)
    r(ctx, ex - 4, ey, 14, 5, dark)
    r(ctx, ex + 9, ey - 2, 5, 5, dark)
    r(ctx, ex + 14, ey, 3, 2, '#f2c14e')
    const wy = ey + (flap < 0 ? flap : Math.round(flap * 0.5))
    r(ctx, ex - 2, wy - 5, 10, 6, wingCol)
    r(ctx, ex - 8, wy - 9, 10, 5, dark)
    r(ctx, ex - 13, wy - 11, 3, 2, dark)
    r(ctx, ex - 15, wy - 8, 3, 2, dark)
    r(ctx, ex + 4, ey - 4 - Math.round(flap * 0.4), 8, 3, 'rgba(68, 52, 42, 0.55)')
  } else {
    const cx = Math.round(-50 + t * (VW + 110))
    const cy = 38 + Math.round(Math.sin(frame * 0.02) * 3)
    const puff = Math.round(Math.sin(frame * 0.08) * 2)

    r(ctx, cx - 22, cy + 4 + (puff > 0 ? 1 : 0), 10, 3, 'rgba(255,248,220,0.28)')
    r(ctx, cx - 12, cy + 2, 12, 4, 'rgba(255,248,220,0.48)')
    r(ctx, cx, cy + 1, 26, 6, '#ffe5a3')
    r(ctx, cx + 2, cy - 2, 10, 6, '#fff8e1')
    r(ctx, cx + 10, cy - 4, 12, 7, '#ffffff')
    r(ctx, cx + 18, cy - 1, 10, 5, '#fff8e1')
    r(ctx, cx + 4, cy + 5, 18, 2, '#f4c553')

    const mx = cx + 11, my = cy - 13
    const capeWave = Math.round(Math.sin(frame * 0.16) * 2)
    r(ctx, mx - 8, my + 3 + capeWave, 6, 3, '#d94538')
    r(ctx, mx - 12, my + 4 - capeWave, 5, 2, '#c0392b')
    r(ctx, mx, my + 4, 4, 6, '#3e2723')
    r(ctx, mx - 1, my + 9, 2, 3, '#3e2723')
    r(ctx, mx + 3, my + 9, 2, 3, '#3e2723')
    r(ctx, mx, my, 4, 4, '#5d4037')
    r(ctx, mx - 1, my, 6, 1, '#ffd54f')
    r(ctx, mx - 4, my + 1, 12, 2, '#c93832')
    r(ctx, mx - 5, my + 1, 2, 2, '#ffd54f')
    r(ctx, mx + 7, my + 1, 2, 2, '#ffd54f')
  }
}

/* ==================== 9. 大闪电 + 慢速弥散雾气 + 温度滤镜 ==================== */
function drawMegaLightning(ctx, VW, VH, gy) {
  if (boltLife <= 0) return
  r(ctx, 0, 0, VW, VH, 'rgba(215,242,255,' + (boltLife > 10 ? 0.28 : 0.12) + ')')
  let cx = boltX
  for (let y = 0; y < gy; y += 10) {
    const j = Math.round((hash(y * 1.7 + boltX) - 0.5) * 16)
    const nx = cx + j
    r(ctx, Math.min(cx, nx) - 1, y, Math.abs(j) + 4, 10, 'rgba(130,220,255,0.75)')
    r(ctx, nx, y, 2, 10, '#ffffff')
    if (y > 20 && y < gy - 30 && y % 30 === 0) {
      const dir = (y % 60 === 0) ? 1 : -1
      r(ctx, nx + dir * 4, y + 4, 10, 2, '#d8f6ff')
      r(ctx, nx + dir * 10, y + 6, 2, 12, '#a8e8ff')
    }
    cx = nx
  }
  boltLife--
}

function drawWeatherAndFilters(ctx, VW, VH, gy, light, weather, frame) {
  const raw = weather && weather.type
  const type = ({ mist: 'fog', ash: 'ash_storm', timefall: 'timefall', bt_strands: 'bt_strands' })[raw] || raw
  const k = (weather && weather.intensity) || 2

  if (type === 'fog') {
    for (let i = 0; i < 6; i++) {
      const w = 130 + i * 28 + Math.round(Math.sin(frame * 0.004 + i) * 20)
      const fx = Math.round(wrap(frame * (0.025 + i * 0.008) + i * 78, VW + w) - w)
      const fy = gy - 54 + i * 10
      r(ctx, fx, fy, w, 12, 'rgba(225,238,244,' + ((0.05 + k * 0.032) * (i % 2 ? 0.8 : 1.0)).toFixed(3) + ')')
    }
  }

  if (type === 'rain' || type === 'timefall' || type === 'storm_timefall') {
    const ext = type === 'storm_timefall'
    const n = ext ? 40 : 10 + k * 5
    ctx.fillStyle = type === 'timefall' ? 'rgba(191,233,255,0.46)' : (ext ? 'rgba(165,228,255,0.52)' : 'rgba(190,225,245,0.38)')
    for (let i = 0; i < n; i++) {
      const rx = wrap(i * 29 - frame * (ext ? 4 : 2) + VW * 8, VW)
      const ry = wrap(i * 23 + frame * (ext ? 7 : 5), gy)
      ctx.fillRect(Math.round(rx), Math.round(ry), 1, ext ? 8 : 5)
    }
    if (type === 'timefall') {
      for (let i = 0; i < 6; i++) {
        const gx = Math.round(wrap(i * 67 + frame * 0.4, VW))
        r(ctx, gx, gy - 2, 14, 3, 'rgba(191,233,255,0.14)')
      }
    }
    if (ext && frame % 600 === 40) {
      boltX = 80 + Math.round(hash(frame) * 210)
      boltLife = 15
    }
  }

  if (type === 'snow') {
    ctx.fillStyle = 'rgba(245,250,255,0.72)'
    for (let i = 0; i < 28; i++) {
      const sx = wrap(i * 37 + Math.round(Math.sin(frame * 0.015 + i) * 10) + VW * 4, VW)
      const sy = wrap(i * 19 + frame * 0.6, VH)
      ctx.fillRect(Math.round(sx), Math.round(sy), 2, 2)
    }
  }

  if (type === 'leaves') {
    for (let i = 0; i < 20; i++) {
      const px = wrap(i * 47 + Math.sin(frame * 0.04 + i) * 16, VW)
      const py = wrap(i * 19 + frame * (0.7 + (i % 4) * 0.15), gy)
      const c = i % 3 === 0 ? 'rgba(255,198,92,0.80)' : (i % 3 === 1 ? 'rgba(241,196,15,0.74)' : 'rgba(211,120,60,0.74)')
      r(ctx, px, py, (frame + i) % 8 < 4 ? 3 : 2, 2, c)
    }
  }

  if (type === 'petals') {
    for (let i = 0; i < 24; i++) {
      const px = wrap(i * 43 + Math.sin(frame * 0.03 + i) * 14, VW)
      const py = wrap(i * 21 + frame * (0.6 + (i % 3) * 0.2), gy)
      r(ctx, px, py, 3, 2, i % 3 === 0 ? 'rgba(255,255,255,0.85)' : 'rgba(248,187,208,0.85)')
    }
  }

  if (type === 'embers') {
    for (let i = 0; i < 30; i++) {
      const px = wrap(i * 37 - frame * 0.8, VW)
      const py = gy - 4 - wrap(i * 23 + frame * (1.2 + (i % 3) * 0.4), gy - 12)
      const a = 0.5 + 0.3 * Math.sin(frame * 0.12 + i)
      r(ctx, px, py, 2, 2, 'rgba(255,170,70,' + Math.max(0.15, a).toFixed(2) + ')')
    }
  }

  if (type === 'bt_strands') {
    for (let i = 0; i < 7; i++) {
      const bx = wrap(i * 53, VW) + Math.sin(frame / 42 + i) * 7
      const h = 40 + ((i * 37) % 70)
      let sx = bx
      for (let y = 0; y < h; y += 6) {
        sx += ((i * 13 + y * 7 + (frame >> 3)) % 5) - 2
        r(ctx, sx, y, 2, 6, 'rgba(8,8,12,0.72)')
      }
      r(ctx, sx - 1, h - 4, 4, 4, 'rgba(8,8,12,0.80)')
    }
    for (let i = 0; i < 6; i++) {
      const px = wrap(i * 61 + Math.sin(frame * 0.05 + i) * 8, VW)
      const py = wrap(i * 17 + frame * 0.5, gy)
      r(ctx, px, py, 2, 2, 'rgba(0,168,255,0.50)')
    }
  }

  if (type === 'ash_storm') {
    const band = wrap(frame * 1.6, 80)
    for (let x = -80; x < VW + 80; x += 80) {
      r(ctx, x + band, gy - 50, 56, 3, 'rgba(120,96,86,0.18)')
      r(ctx, x + band + 24, gy - 32, 40, 2, 'rgba(120,96,86,0.14)')
    }
    for (let i = 0; i < 40; i++) {
      const px = wrap(i * 31 - frame * 4, VW)
      const py = wrap(i * 17 + Math.round(Math.sin(frame * 0.06 + i) * 8) + VH, VH)
      const breathe = 0.45 + 0.25 * Math.sin(frame * 0.1 + i)
      r(ctx, px, py, 2, 2, ((i + frame) % 3 === 0 ? 'rgba(255,190,90,' : 'rgba(255,110,40,') + breathe.toFixed(2) + ')')
    }
  }

  if (type === 'sand_storm') {
    const band = wrap(frame * 3.2, 120)
    for (let x = -120; x < VW + 120; x += 120) {
      r(ctx, x + band, gy - 62, 90, 4, 'rgba(225,185,110,0.18)')
      r(ctx, x + band + 40, gy - 40, 70, 3, 'rgba(225,185,110,0.14)')
      r(ctx, x + band + 70, gy - 18, 80, 3, 'rgba(225,185,110,0.12)')
    }
    for (let i = 0; i < 36; i++) {
      const px = wrap(i * 41 - frame * 7, VW)
      const py = wrap(i * 23 + Math.sin(frame * 0.05 + i) * 10, gy)
      r(ctx, px, py, 4, 2, 'rgba(225,185,110,0.40)')
    }
  }

  if (light.heat) {
    for (let i = 0; i < 6; i++) {
      const hy = gy - 16 + i * 6
      const hx = Math.round(Math.sin(frame * 0.03 + i * 1.4) * 10)
      r(ctx, hx, hy, VW, 2, 'rgba(255,225,140,0.05)')
    }
  }
  if (light.cold || type === 'snow') {
    const ice = 'rgba(205,238,255,0.36)'
    r(ctx, 0, 0, 26, 3, ice); r(ctx, 0, 3, 12, 4, ice)
    r(ctx, VW - 26, 0, 26, 3, ice); r(ctx, VW - 12, 3, 12, 4, ice)
    r(ctx, 0, VH - 3, 28, 3, ice); r(ctx, VW - 28, VH - 3, 28, 3, ice)
  }
}

/* ==================== 对外主入口 ==================== */
function renderBackground(ctx, VW, VH, opts) {
  const o = opts || {}
  const gy = Math.round(VH * 0.667)
  let scene = o.scene || { startSky: ['#5b6f7a', '#9fb3bd'], shape: '', ground: '#2f3a41', groundTop: '#8aa0aa' }
  // 兼容原游戏：按 ratio 在 startSky → skyEnd 之间插值
  if (scene.skyEnd && scene.skyEnd.length >= 2 && typeof o.ratio === 'number') {
    scene = Object.assign({}, scene, {
      startSky: [
        lerpHex(scene.startSky[0], scene.skyEnd[0], o.ratio),
        lerpHex(scene.startSky[1], scene.skyEnd[1], o.ratio)
      ]
    })
  }
  const themeId = o.themeId || 'death_stranding'
  const frame = o.frame || 0
  const scrollX = o.scrollX || 0
  const d = new Date(Date.now() + 28800000)
  const hourFloat = o.hour != null ? o.hour : (d.getUTCHours() + d.getUTCMinutes() / 60)
  const light = o.light || timeLighting(hourFloat)
  const weather = o.weather || { type: 'clear', intensity: 1 }
  const dayFrac = o.dayFrac != null ? o.dayFrac : (hourFloat / 24)

  eggFrame++

  // 静态天空（离屏缓存优先）
  let sky = null
  if (o.cache !== false && !skyCache.failed) {
    const key = skyKey(scene, light, VW, gy)
    if (skyCache.key === key && skyCache.canvas) {
      sky = skyCache.canvas
    } else {
      const c = makeOffscreen(VW, gy)
      if (c) {
        try {
          drawSkyBase(c.getContext('2d'), VW, gy, scene, light)
          skyCache.key = key
          skyCache.canvas = c
          sky = c
        } catch (e) {
          skyCache.failed = true
        }
      } else {
        skyCache.key = ''
        skyCache.canvas = null
      }
    }
  }
  if (sky) {
    try { ctx.drawImage(sky, 0, 0) } catch (e) { drawSkyBase(ctx, VW, gy, scene, light) }
  } else {
    drawSkyBase(ctx, VW, gy, scene, light)
  }
  drawSkyBodies(ctx, VW, gy, light, frame)
  drawDistantAnchor(ctx, VW, gy, themeId)
  drawEasterEggs(ctx, VW, themeId, frame)
  drawSkyEggsExtra(ctx, VW, gy, themeId, frame, light)
  drawOrganicMountains(ctx, VW, gy, scene, scrollX)
  // 中景扩展地标（bgAssets）：每个世界一个，位于核心建筑后方
  const midShape = THEME_EXTRA_LANDMARK[themeId]
  if (midShape && scene.shape !== midShape) {
    drawExtraLandmark(ctx, VW, gy, themeId, frame, light, weather, midShape, Math.round(VW * 0.30))
  }
  let builtIn = drawCoreBuildingSlow(ctx, VW, gy, scene.shape, dayFrac, frame, weather)
  // 显式使用扩展地标作为主地标时，也走慢移位置
  if (!builtIn && bgAssets.LANDMARKS_EXTRA[scene.shape]) {
    builtIn = drawExtraLandmark(ctx, VW, gy, themeId, frame, light, weather, scene.shape, Math.round(VW * (0.78 - dayFrac * 0.56)))
  }
  drawDetailedForest(ctx, VW, gy, scene, scrollX)
  drawRichGroundAndRoad(ctx, VW, VH, gy, scene, themeId, scrollX)
  drawGroundProps(ctx, VW, VH, gy, themeId, scrollX, frame, light)

  return { gy, light, weather, builtIn }
}

function renderForeground(ctx, VW, VH, opts) {
  const o = opts || {}
  const gy = Math.round(VH * 0.667)
  const d = new Date(Date.now() + 28800000)
  const hourFloat = o.hour != null ? o.hour : (d.getUTCHours() + d.getUTCMinutes() / 60)
  const light = o.light || timeLighting(hourFloat)
  const weather = o.weather || { type: 'clear', intensity: 1 }

  drawWeatherAndFilters(ctx, VW, VH, gy, light, weather, o.frame || 0)
  // bgAssets 微氛围：飘落粒子 + 夜晚萤火虫
  const wt = weather && weather.type
  const tick = o.frame || 0
  if (wt === 'leaves') bgAssets.FX_DRAWERS.fallingParticles(ctx, VW, VH, tick, 'leaf')
  else if (wt === 'petals') bgAssets.FX_DRAWERS.fallingParticles(ctx, VW, VH, tick, 'petal')
  else if (wt === 'ash' || wt === 'ash_storm') bgAssets.FX_DRAWERS.fallingParticles(ctx, VW, VH, tick, 'ash')
  if (light.nightW > 0.4 && (wt === 'clear' || wt === 'fog' || wt === 'timefall')) {
    const themeId = o.themeId || 'lotr'
    const color = themeId === 'death_stranding' ? '#bfe8ff' : (themeId === 'xiyouji' ? '#ffe9a8' : '#dfff78')
    bgAssets.FX_DRAWERS.fireflies(ctx, VW, gy, tick, color)
  }
  drawMegaLightning(ctx, VW, VH, gy)
}

function triggerBolt() {
  boltX = 80 + Math.round(Math.random() * 210)
  boltLife = 15
}

function showEggNow() {
  eggFrame = 3600
}

module.exports = {
  roadOffsetAt,
  timeLighting,
  pickWeather,
  renderBackground,
  renderForeground,
  triggerBolt,
  showEggNow,
  BUILTIN_SHAPES
}
