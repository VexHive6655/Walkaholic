// utils/pixel.js —— 通用像素人物渲染器（人物页 / 旅程页共用）
//
// 设计：只吃一份 look 规格，不认世界也不认任务。
//   look = { hair, body, trim, skin, hat, weapon, pack, beast }
// 这样「任务给的物品」和「图上画的东西」由同一份数据驱动，不会对不上。

const SKIN = '#f3c9a5'
const SKIN_D = '#d9a67c'
const OUT = '#0b0908'
const BOOT = '#241812'

// 武器形状：id 由物品登记表指定
function drawWeapon(ctx, shape, x, y, s, color) {
  const c = color || '#8d6e63'
  switch (shape) {
    case 'staff': // 金箍棒 / 法杖
      ctx.fillStyle = c
      ctx.fillRect(x + 1 * s, y - 16 * s, 2 * s, 34 * s)
      ctx.fillStyle = '#ffd54f'
      ctx.fillRect(x, y - 17 * s, 4 * s, 3 * s)
      ctx.fillRect(x, y + 16 * s, 4 * s, 2 * s)
      break
    case 'bow':
      ctx.fillStyle = c
      ctx.fillRect(x, y - 12 * s, 2 * s, 24 * s)
      ctx.fillStyle = '#e8e8e8'
      ctx.fillRect(x + 2 * s, y - 11 * s, 1 * s, 22 * s)
      break
    case 'sword':
      ctx.fillStyle = '#cfd8dc'
      ctx.fillRect(x + 1 * s, y - 13 * s, 2 * s, 20 * s)
      ctx.fillStyle = '#8d6e63'
      ctx.fillRect(x, y + 7 * s, 4 * s, 3 * s)
      break
    case 'axe':
      ctx.fillStyle = '#6d4c41'
      ctx.fillRect(x + 2 * s, y - 10 * s, 2 * s, 24 * s)
      ctx.fillStyle = '#b0bec5'
      ctx.fillRect(x - 2 * s, y - 10 * s, 6 * s, 6 * s)
      break
    case 'rake':
      ctx.fillStyle = '#7b5e57'
      ctx.fillRect(x + 2 * s, y - 12 * s, 2 * s, 26 * s)
      ctx.fillStyle = '#b0bec5'
      ctx.fillRect(x - 3 * s, y + 12 * s, 10 * s, 2 * s)
      for (let i = 0; i < 4; i++) ctx.fillRect(x - 3 * s + i * 3 * s, y + 12 * s, 1 * s, 4 * s)
      break
    case 'spade':
      ctx.fillStyle = '#8d6e63'
      ctx.fillRect(x + 2 * s, y - 14 * s, 2 * s, 30 * s)
      ctx.fillStyle = '#ffcc80'
      ctx.fillRect(x - 1 * s, y - 16 * s, 6 * s, 4 * s)
      break
    case 'fan':
      ctx.fillStyle = '#66bb6a'
      ctx.fillRect(x, y - 8 * s, 8 * s, 4 * s)
      ctx.fillRect(x + 1 * s, y - 11 * s, 5 * s, 3 * s)
      ctx.fillStyle = '#8d6e63'
      ctx.fillRect(x + 3 * s, y - 6 * s, 2 * s, 8 * s)
      break
    case 'ring':
      ctx.fillStyle = '#ffd54f'
      ctx.fillRect(x, y, 5 * s, 5 * s)
      ctx.fillStyle = '#fff8e1'
      ctx.fillRect(x + 1 * s, y + 1 * s, 2 * s, 2 * s)
      break
    case 'phial':
      ctx.fillStyle = '#4fc3f7'
      ctx.fillRect(x, y - 2 * s, 5 * s, 6 * s)
      ctx.fillStyle = '#e1f5fe'
      ctx.fillRect(x + 1 * s, y - 1 * s, 2 * s, 3 * s)
      break
    case 'scanner':
      ctx.fillStyle = '#ff9f1c'
      ctx.fillRect(x, y - 4 * s, 4 * s, 4 * s)
      ctx.fillStyle = '#ffd54f'
      ctx.fillRect(x + 1 * s, y - 3 * s, 2 * s, 2 * s)
      break
    case 'cloak':
      ctx.fillStyle = '#a5d6a7'
      ctx.fillRect(x - 2 * s, y - 2 * s, 8 * s, 10 * s)
      ctx.fillStyle = '#c8e6c9'
      ctx.fillRect(x - 1 * s, y - 1 * s, 3 * s, 8 * s)
      break
    case 'bread':
      ctx.fillStyle = '#d7a86e'
      ctx.fillRect(x, y, 6 * s, 4 * s)
      ctx.fillStyle = '#f0c987'
      ctx.fillRect(x + 1 * s, y + 1 * s, 3 * s, 1 * s)
      break
    case 'exo': // 外骨骼：小腿助力条
      ctx.fillStyle = '#4fc3f7'
      ctx.fillRect(x - 14 * s, y + 8 * s, 3 * s, 8 * s)
      ctx.fillStyle = '#b3e5fc'
      ctx.fillRect(x - 14 * s, y + 8 * s, 3 * s, 2 * s)
      break
    case 'ladder': // 折叠梯
      ctx.fillStyle = '#a1887f'
      ctx.fillRect(x, y - 6 * s, 2 * s, 22 * s)
      ctx.fillRect(x + 5 * s, y - 6 * s, 2 * s, 22 * s)
      for (let i = 0; i < 4; i++) ctx.fillRect(x, y - 4 * s + i * 5 * s, 7 * s, 1 * s)
      break
    case 'carrier': // 悬浮载具
      ctx.fillStyle = '#78909c'
      ctx.fillRect(x - 4 * s, y + 12 * s, 14 * s, 3 * s)
      ctx.fillStyle = '#4dd0e1'
      ctx.fillRect(x - 3 * s, y + 15 * s, 12 * s, 2 * s)
      break
    default:
      break
  }
}

// 帽子
function drawHat(ctx, hat, x, y, s, color) {
  const c = color || '#455a64'
  ctx.fillStyle = OUT
  switch (hat) {
    case 'pointed': // 巫师尖帽
      ctx.fillRect(x - 1 * s, y - 2 * s, 18 * s, 3 * s)
      ctx.fillStyle = c
      ctx.fillRect(x, y - 2 * s, 16 * s, 2 * s)
      ctx.fillRect(x + 5 * s, y - 8 * s, 7 * s, 7 * s)
      ctx.fillRect(x + 7 * s, y - 12 * s, 3 * s, 5 * s)
      break
    case 'crown': // 金箍 / 凤冠
      ctx.fillStyle = '#ffd54f'
      ctx.fillRect(x, y - 1 * s, 16 * s, 2 * s)
      ctx.fillRect(x + 3 * s, y - 3 * s, 3 * s, 3 * s)
      ctx.fillRect(x + 9 * s, y - 3 * s, 3 * s, 3 * s)
      break
    case 'monk': // 僧帽
      ctx.fillStyle = '#c53030'
      ctx.fillRect(x - 1 * s, y - 1 * s, 18 * s, 3 * s)
      ctx.fillStyle = '#ecc94b'
      ctx.fillRect(x + 6 * s, y - 4 * s, 4 * s, 4 * s)
      break
    case 'helmet': // 战术头盔
      ctx.fillStyle = '#2f4f3a'
      ctx.fillRect(x - 1 * s, y - 1 * s, 18 * s, 6 * s)
      ctx.fillStyle = '#4caf50'
      ctx.fillRect(x + 2 * s, y + 1 * s, 3 * s, 2 * s)
      ctx.fillRect(x + 11 * s, y + 1 * s, 3 * s, 2 * s)
      break
    case 'hood': // 兜帽
      ctx.fillStyle = c
      ctx.fillRect(x - 1 * s, y - 2 * s, 18 * s, 6 * s)
      ctx.fillStyle = 'rgba(0,0,0,0.18)'
      ctx.fillRect(x + 1 * s, y + 2 * s, 14 * s, 2 * s)
      break
    case 'umbrella': // 雨伞
      ctx.fillStyle = '#4fc3f7'
      ctx.fillRect(x - 4 * s, y - 6 * s, 24 * s, 3 * s)
      ctx.fillRect(x, y - 8 * s, 16 * s, 2 * s)
      ctx.fillStyle = '#8d6e63'
      ctx.fillRect(x + 7 * s, y - 6 * s, 2 * s, 8 * s)
      break
    default:
      break
  }
}

// 主渲染：以 (x, y) 为左上角，s 为像素放大倍数
function drawFigure(ctx, spec, x, y, s, opts) {
  const o = opts || {}
  const look = (spec && spec.look) || {}
  const hair = look.hair || '#3e2723'
  const body = look.body || '#2e6f40'
  const trim = look.trim || 'rgba(255,255,255,0.30)'
  const step = (o.frame || 0) % 4
  const bob = (step === 1 || step === 3) ? -1 * s : 0
  const sway = step === 1 ? -1 * s : (step === 3 ? 1 * s : 0)

  ctx.save()
  ctx.translate(x, y + bob)

  if (look.beast) {
    drawBeast(ctx, s, look, step)
    ctx.restore()
    return
  }

  // 影子
  ctx.fillStyle = 'rgba(0,0,0,0.26)'
  ctx.fillRect(4 * s, 38 * s, 20 * s, 3 * s)
  ctx.fillRect(7 * s, 41 * s, 14 * s, 2 * s)

  // 斗篷后摆
  ctx.fillStyle = OUT
  ctx.fillRect(2 * s + sway, 13 * s, 8 * s, 17 * s)
  ctx.fillStyle = trim
  ctx.fillRect(3 * s + sway, 14 * s, 6 * s, 15 * s)

  // 腿 + 靴
  const sf = step === 1 ? 2 : (step === 3 ? -2 : 0)
  ctx.fillStyle = OUT
  ctx.fillRect((9 + sf) * s, 28 * s, 6 * s, 11 * s)
  ctx.fillRect((16 - sf) * s, 28 * s, 6 * s, 11 * s)
  ctx.fillStyle = '#2f2a26'
  ctx.fillRect((10 + sf) * s, 29 * s, 4 * s, 8 * s)
  ctx.fillRect((17 - sf) * s, 29 * s, 4 * s, 8 * s)
  ctx.fillStyle = BOOT
  ctx.fillRect((9 + sf) * s, 37 * s, 7 * s, 3 * s)
  ctx.fillRect((16 - sf) * s, 37 * s, 7 * s, 3 * s)

  // 手臂
  const af = step === 1 ? 2 : (step === 3 ? -2 : 0)
  ctx.fillStyle = OUT
  ctx.fillRect(3 * s, (16 + af) * s, 5 * s, 12 * s)
  ctx.fillRect(22 * s, (16 - af) * s, 5 * s, 12 * s)
  ctx.fillStyle = body
  ctx.fillRect(4 * s, (17 + af) * s, 3 * s, 10 * s)
  ctx.fillRect(23 * s, (17 - af) * s, 3 * s, 10 * s)
  ctx.fillStyle = SKIN
  ctx.fillRect(4 * s, (27 + af) * s, 3 * s, 3 * s)
  ctx.fillRect(23 * s, (27 - af) * s, 3 * s, 3 * s)

  // 躯干
  ctx.fillStyle = OUT
  ctx.fillRect(6 * s, 13 * s, 18 * s, 17 * s)
  ctx.fillStyle = body
  ctx.fillRect(7 * s, 14 * s, 16 * s, 15 * s)
  ctx.fillStyle = trim
  ctx.fillRect(7 * s, 14 * s, 2 * s, 15 * s)
  ctx.fillStyle = 'rgba(0,0,0,0.22)'
  ctx.fillRect(20 * s, 14 * s, 3 * s, 15 * s)
  ctx.fillStyle = 'rgba(0,0,0,0.13)'
  ctx.fillRect(12 * s, 16 * s, 1 * s, 12 * s)
  ctx.fillRect(16 * s, 16 * s, 1 * s, 12 * s)
  ctx.fillStyle = '#3a2c22'
  ctx.fillRect(7 * s, 24 * s, 16 * s, 2 * s)
  ctx.fillStyle = '#c9a227'
  ctx.fillRect(14 * s, 24 * s, 3 * s, 2 * s)

  // 背包 / 货箱
  if (look.pack) {
    ctx.fillStyle = OUT
    ctx.fillRect(19 * s, 8 * s, 9 * s, 10 * s)
    ctx.fillStyle = '#546e7a'
    ctx.fillRect(20 * s, 9 * s, 7 * s, 8 * s)
    ctx.fillStyle = '#78909c'
    ctx.fillRect(20 * s, 9 * s, 7 * s, 2 * s)
  }

  // 脖子
  ctx.fillStyle = OUT
  ctx.fillRect(10 * s, 10 * s, 10 * s, 5 * s)
  ctx.fillStyle = SKIN_D
  ctx.fillRect(11 * s, 11 * s, 8 * s, 3 * s)

  // 头
  ctx.fillStyle = OUT
  ctx.fillRect(7 * s, 0, 16 * s, 12 * s)
  ctx.fillStyle = hair
  ctx.fillRect(8 * s, 1 * s, 14 * s, 5 * s)
  ctx.fillStyle = '#6d4c41'
  ctx.fillRect(9 * s, 1 * s, 6 * s, 2 * s)
  ctx.fillStyle = SKIN
  ctx.fillRect(9 * s, 5 * s, 12 * s, 7 * s)
  ctx.fillStyle = SKIN_D
  ctx.fillRect(9 * s, 5 * s, 12 * s, 1 * s)
  ctx.fillStyle = '#1a1a1a'
  ctx.fillRect(11 * s, 8 * s, 2 * s, 2 * s)
  ctx.fillRect(17 * s, 8 * s, 2 * s, 2 * s)
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(11 * s, 8 * s, 1 * s, 1 * s)
  ctx.fillRect(17 * s, 8 * s, 1 * s, 1 * s)
  ctx.fillStyle = SKIN_D
  ctx.fillRect(14 * s, 11 * s, 2 * s, 1 * s)

  // 帽子
  if (look.hat) drawHat(ctx, look.hat, 8 * s, 2 * s, s, look.hatColor)

  // 武器 / 手持物（跟随身体上下微动）
  if (look.weapon) drawWeapon(ctx, look.weapon, 26 * s, (20 + af) * s, s, look.weaponColor)

  ctx.restore()
}

// 坐骑 / 兽形（白龙马）
function drawBeast(ctx, s, look, step) {
  const body = look.body || '#f5f5f5'
  const trim = look.trim || '#c9a227'
  const lift = step === 1 ? 1 : (step === 3 ? -1 : 0)

  ctx.fillStyle = 'rgba(0,0,0,0.26)'
  ctx.fillRect(4 * s, 38 * s, 30 * s, 3 * s)

  // 腿
  ctx.fillStyle = '#cfd8dc'
  ctx.fillRect(9 * s, 28 * s, 4 * s, 11 * s + lift * s)
  ctx.fillRect(16 * s, 28 * s, 4 * s, 11 * s - lift * s)
  ctx.fillRect(24 * s, 28 * s, 4 * s, 11 * s + lift * s)

  // 身体
  ctx.fillStyle = OUT
  ctx.fillRect(6 * s, 20 * s, 26 * s, 12 * s)
  ctx.fillStyle = body
  ctx.fillRect(7 * s, 21 * s, 24 * s, 10 * s)
  ctx.fillStyle = trim
  ctx.fillRect(12 * s, 20 * s, 10 * s, 3 * s)

  // 颈 + 头
  ctx.fillStyle = OUT
  ctx.fillRect(27 * s, 10 * s, 7 * s, 14 * s)
  ctx.fillStyle = body
  ctx.fillRect(28 * s, 11 * s, 5 * s, 12 * s)
  ctx.fillRect(30 * s, 6 * s, 8 * s, 7 * s)
  ctx.fillStyle = '#1a1a1a'
  ctx.fillRect(35 * s, 9 * s, 2 * s, 2 * s)

  // 鬃毛 + 尾
  ctx.fillStyle = '#90a4ae'
  ctx.fillRect(26 * s, 8 * s, 3 * s, 12 * s)
  ctx.fillRect(4 * s, 18 * s, 3 * s, 10 * s)
  ctx.fillStyle = '#cfd8dc'
  ctx.fillRect(3 * s, 24 * s, 2 * s, 8 * s)
}

module.exports = {
  drawFigure: drawFigure,
  SKIN: SKIN,
  OUT: OUT
}

