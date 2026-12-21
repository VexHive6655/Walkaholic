// utils/equip2d.js —— 12 件世界装备的 2D 像素画布表现（纯渲染，无 wx / 存储依赖）
// 锚点与 traveler.js 一致：(x, floor) 在两脚之间地面，s 为像素放大倍数。
const ink = '#231f34'

function has(items, id) {
  return !!(items && items[id])
}

function drawUnder(ctx, world, items, x, floor, s, pose, ms, light) {
  if (!items) return
  x = Math.round(x)
  floor = Math.round(floor)
  const dy = (pose && pose.dy) || 0
  const moving = !!(pose && pose.moving)
  const f = (pose && pose.f) || 0
  function r(c, u, v, w, h) {
    ctx.fillStyle = c
    ctx.fillRect(x + u * s, floor + v * s, (w || 1) * s, (h || 1) * s)
  }

  // 《死亡搁浅》攀爬梯：背架左侧斜挂折叠金属梯
  if (world === 'death_stranding' && has(items, 'i-ladder')) {
    const top = -35 + dy
    r(ink, -21, top, 7, 23)
    r('#6e8599', -20, top + 1, 1, 21)
    r('#a8c4d6', -16, top + 1, 1, 21)
    for (let i = 0; i < 5; i++) {
      r('#d7e7f2', -19, top + 3 + i * 4, 3, 1)
    }
    r('#ffab39', -20, top + 2, 5, 1)
  }

  // 《死亡搁浅》悬浮载具：主角身后贴地浮行的牵引货箱
  if (world === 'death_stranding' && has(items, 'i-carrier')) {
    const bob = Math.round(Math.sin(ms / 240) * 1.5)
    const cx = -34
    const cy = -9 + bob
    // 牵引光束连向腰部
    for (let i = 0; i < 8; i++) {
      const tx = cx + 10 + i * 2
      const ty = cy + 2 - Math.round(i * 0.8) + Math.round(dy * 0.3)
      r(i % 2 ? 'rgba(92,226,255,0.75)' : 'rgba(205,250,255,0.85)', tx, ty, 2, 1)
    }
    // 地面反重力光斑
    r('rgba(64,218,255,0.28)', cx - 2, -1, 18, 2)
    r('rgba(160,248,255,0.52)', cx + 1, -1, 12, 1)
    // 底座 + 货箱
    r(ink, cx - 1, cy + 1, 16, 5)
    r('#395368', cx, cy + 2, 14, 3)
    r('#6ae8ff', cx + 1, cy + 4, 12, 1)
    r(ink, cx + 1, cy - 6, 12, 8)
    r('#ae6231', cx + 2, cy - 5, 10, 6)
    r('#ffc055', cx + 2, cy - 5, 10, 2)
    r('#253043', cx + 5, cy - 5, 2, 6)
  }

  // 《魔戒》星光瓶夜间底层光晕
  if (world === 'lotr' && has(items, 'i-phial') && light && light.night) {
    const pulse = (Math.floor(ms / 180) % 4)
    r('rgba(126,220,255,0.14)', 2, -24 + dy, 18 + pulse, 18 + pulse)
    r('rgba(195,244,255,0.22)', 5, -21 + dy, 12, 12)
    r('rgba(126,220,255,0.16)', -2, -2, 24, 3)
  }

  // 《西游记》九齿钉耙：背后左斜背负
  if (world === 'xiyouji' && has(items, 'i-rake')) {
    const base = -14 + dy
    for (let i = 0; i < 14; i++) {
      const u = -19 + i
      const v = base - 16 + i * 2
      r(ink, u - 1, v, 3, 2)
      r('#6e4835', u, v, 1, 2)
    }
    // 亮银九齿耙头（斜在肩左上方）
    r(ink, -24, base - 20, 10, 6)
    r('#c6d6e2', -23, base - 19, 8, 2)
    for (let t = 0; t < 4; t++) {
      r('#eef7ff', -23 + t * 2, base - 17, 1, 3)
    }
  }

  // 《西游记》降妖宝杖：背后右斜背负（与钉耙形成交叉背负）
  if (world === 'xiyouji' && has(items, 'i-spade')) {
    const base = -14 + dy
    for (let i = 0; i < 14; i++) {
      const u = 13 - i
      const v = base - 16 + i * 2
      r(ink, u - 1, v, 3, 2)
      r('#8c5b3e', u, v, 1, 2)
    }
    // 金色月牙铲头（肩右上方）
    r(ink, 10, base - 21, 8, 7)
    r('#ffd166', 11, base - 20, 6, 2)
    r('#fff1b3', 12, base - 19, 4, 1)
    r('#ffd166', 11, base - 18, 2, 3)
    r('#ffd166', 15, base - 18, 2, 3)
  }

  // 避免 lint 提示未使用
  if (moving && f < 0) r(ink, 0, 0, 0, 0)
}

function drawOver(ctx, world, items, x, floor, s, pose, ms, light) {
  if (!items) return
  x = Math.round(x)
  floor = Math.round(floor)
  const dy = (pose && pose.dy) || 0
  const moving = !!(pose && pose.moving)
  const f = (pose && pose.f) || 0
  const swing = moving ? Math.round(3 * Math.cos(f * Math.PI / 6)) : 0
  const tick = Math.floor(ms / 160) % 6
  function r(c, u, v, w, h) {
    ctx.fillStyle = c
    ctx.fillRect(x + u * s, floor + v * s, (w || 1) * s, (h || 1) * s)
  }

  // 《死亡搁浅》力量外骨骼：双腿外侧青蓝助力支架与关节亮灯
  if (world === 'death_stranding' && has(items, 'i-exo')) {
    const stepA = moving ? Math.round(Math.sin(f * Math.PI / 6) * 3) : 0
    const stepB = -stepA
    // 远侧腿支架
    r(ink, 1 + stepB, -12 + dy, 3, 9)
    r('#5b8ca8', 2 + stepB, -11 + dy, 1, 7)
    r('#76eeff', 2 + stepB, -8 + dy, 1, 2)
    // 近侧腿支架（腰部电机 + 膝关节发光点 + 踝支架）
    r(ink, -5 + stepA, -13 + dy, 4, 10)
    r('#79aec8', -4 + stepA, -12 + dy, 2, 8)
    r('#284357', -4 + stepA, -9 + dy, 2, 2)
    r(tick % 2 ? '#a8ffff' : '#4dd8ff', -4 + stepA, -8 + dy, 2, 2)
    r('#ffab39', -3 + stepA, -12 + dy, 1, 1)
  }

  // 《魔戒》精灵斗篷：银叶滚边 + 银叶胸扣 + 微光粒子
  if (world === 'lotr' && has(items, 'i-cloak')) {
    r('#d8f3dc', -11, -18 + dy, 1, 10)
    r('#b7e4c7', -10, -17 + dy, 1, 9)
    // 胸前银叶扣
    r(ink, 0, -23 + dy, 5, 4)
    r('#95d5b2', 1, -22 + dy, 3, 2)
    r('#f1faee', 2, -22 + dy, 1, 1)
    // 飘散精灵微光
    if (tick < 4) {
      r('rgba(216,243,220,0.85)', -14 - tick, -13 + dy - (tick % 2), 1, 1)
      r('rgba(255,250,210,0.8)', -10 - tick, -20 + dy + (tick % 2), 1, 1)
    }
  }

  // 《魔戒》精灵干粮：左腰间绿叶方包
  if (world === 'lotr' && has(items, 'i-lembas')) {
    r(ink, -9, -14 + dy, 6, 6)
    r('#4b9352', -8, -13 + dy, 4, 4)
    r('#8cd683', -8, -13 + dy, 3, 1)
    r('#d7a86e', -6, -11 + dy, 2, 1)
  }

  // 《魔戒》星光瓶：前手提握自发光琉璃瓶
  if (world === 'lotr' && has(items, 'i-phial')) {
    const px = 9 + Math.round(swing * 0.5)
    const py = -16 + dy
    r(ink, px - 1, py - 1, 5, 7)
    r('#53d2ff', px, py, 3, 5)
    r('#e8fbff', px + 1, py + 1, 1, 3)
    r('#ffd56b', px + 1, py - 1, 1, 1)
    // 星芒十字
    if (tick % 2 === 0 || (light && light.night)) {
      r('#ffffff', px + 1, py - 3, 1, 1)
      r('#b8f1ff', px + 4, py + 2, 1, 1)
      r('#b8f1ff', px - 2, py + 2, 1, 1)
    }
  }

  // 《魔戒》精灵之戒：近手金色指环 + 环绕微光粒
  if (world === 'lotr' && has(items, 'i-elvenring')) {
    const rx = -6 - Math.round(swing * 0.6)
    const ry = -11 + dy
    r(ink, rx - 1, ry - 1, 4, 4)
    r('#ffd54f', rx, ry, 2, 2)
    r('#fffbe0', rx, ry, 1, 1)
    const ox = Math.round(Math.cos(ms / 240) * 3)
    const oy = Math.round(Math.sin(ms / 240) * 2)
    r('#fff3a8', rx + ox, ry - 3 + oy, 1, 1)
  }

  // 《西游记》金箍棒：前手持握红金如意棒
  if (world === 'xiyouji' && has(items, 'i-staff')) {
    const sx = 9 + Math.round(swing * 0.6)
    const sy = -31 + dy
    r(ink, sx - 1, sy - 1, 4, 28)
    r('#c93832', sx, sy + 3, 2, 20)
    r('#ff785a', sx, sy + 4, 1, 18)
    r('#ffd54f', sx - 1, sy, 4, 3)
    r('#fff4b8', sx, sy, 2, 1)
    r('#ffd54f', sx - 1, sy + 23, 4, 3)
  }

  // 《西游记》芭蕉扇：近手持翠绿宽叶扇 + 微风叶影
  if (world === 'xiyouji' && has(items, 'i-fan')) {
    const fx = -10 - Math.round(swing * 0.6)
    const fy = -18 + dy
    r(ink, fx - 3, fy - 5, 9, 8)
    r('#2f8f4e', fx - 2, fy - 4, 7, 6)
    r('#63c977', fx - 1, fy - 3, 5, 3)
    r('#a8f0a8', fx, fy - 3, 2, 1)
    r('#8c5b3e', fx + 1, fy + 2, 1, 5)
    if (moving && tick < 3) {
      r('rgba(168,240,168,0.85)', fx - 5 - tick * 2, fy - 2, 3, 1)
    }
  }
}

module.exports = { drawUnder, drawOver }
