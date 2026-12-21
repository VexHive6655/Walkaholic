// utils/voxel-models.js —— 3 主角 + 13 同伴（含四足白龙马）+ 12 件按身体部位装配的 3D 体素模型
// 纯渲染构建，无 wx / 存储依赖，可在小程序 Canvas 2D、浏览器演示场与 Node 仿真共用。

const SKIN = '#ffcd93'
const CHEEK = '#ee8764'
const EYE = '#231f34'
const BOOT = '#5e3834'
const LEATHER = '#a4573d'
const BRASS = '#ffc458'
const GLINT = '#fff6c7'

// 角色配色与轮廓规格（覆盖 3 主角 + 12 人形同伴；白龙马走独立四足骨架）
const CHARS = {
  'hero:death_stranding': {
    name: '山姆', scale: 1.0, width: 1.0,
    hair: '#4e342e', body: '#375e7e', pants: '#2c384a', trim: '#8ee0eb',
    hat: 'ds_cap', hatColor: '#27435c', pack: 'ds_cargo', chest: 'bb_pod', scarf: '#23384e'
  },
  'hero:lotr': {
    name: '弗罗多', scale: 0.90, width: 0.98,
    hair: '#5d4037', body: '#2f6f49', pants: '#4d3a2c', trim: '#b9d578',
    hat: 'hood', hatColor: '#255a3b', cloak: '#255a3b', pack: 'bedroll', chest: 'ring_chain'
  },
  'hero:xiyouji': {
    name: '唐僧', scale: 1.02, width: 1.0,
    hair: '#3e2723', body: '#c04835', pants: '#58312c', trim: '#f4c553',
    hat: 'bamboo', hatColor: '#d99a44', pack: 'cloth_bundle', chest: 'beads', scarf: '#ed5639'
  },

  // 死亡搁浅 4 同伴
  'c-fragile': {
    name: '芙拉吉尔', scale: 0.98, width: 0.92,
    hair: '#c9a68a', body: '#24303a', pants: '#1b222a', trim: '#7fd4f5',
    hat: 'bob_hair', pack: 'express_case', sig: 'umbrella', scarf: '#374c5e'
  },
  'c-deadman': {
    name: '亡人', scale: 1.05, width: 1.12,
    hair: '#4f3a32', body: '#dfe7ee', pants: '#324150', trim: '#5da6c4',
    hat: 'visor', glasses: true, pack: 'med_case', scarf: '#486075'
  },
  'c-mama': {
    name: '玛玛', scale: 0.94, width: 0.90,
    hair: '#47302a', body: '#364b5c', pants: '#27313d', trim: '#92c9d8',
    hat: 'ponytail', glasses: true, pack: 'cable_reel', scarf: '#58748a'
  },
  'c-heartman': {
    name: '心人', scale: 1.01, width: 0.98,
    hair: '#5c4338', body: '#63483b', pants: '#312b29', trim: '#eb6c6c',
    hat: 'parted', glasses: true, pack: 'aed_pack', chest: 'heart_meter'
  },

  // 魔戒 5 同伴
  'c-sam': {
    name: '山姆·詹吉', scale: 0.84, width: 1.08,
    hair: '#785038', body: '#9a6e3f', pants: '#4d3c2d', trim: '#e0c79c',
    hat: 'curly', pack: 'cook_pack', scarf: '#4f6d42'
  },
  'c-gandalf': {
    name: '甘道夫', scale: 1.10, width: 0.96,
    hair: '#dce2e8', body: '#7c8894', pants: '#58626c', trim: '#e8eff5',
    hat: 'wizard', hatColor: '#667584', beard: '#e8eef2', cloak: '#687480',
    pack: 'scroll_pack', sig: 'wizard_staff'
  },
  'c-aragorn': {
    name: '阿拉贡', scale: 1.06, width: 1.02,
    hair: '#4a3228', body: '#355736', pants: '#3a3028', trim: '#9a7b56',
    hat: 'long_dark', beard: '#4a3228', cloak: '#2c402c',
    pack: 'ranger_pack', sig: 'sword'
  },
  'c-legolas': {
    name: '莱戈拉斯', scale: 1.04, width: 0.88,
    hair: '#f7d97e', body: '#4a7c3a', pants: '#3a4f34', trim: '#c7e598',
    hat: 'elf_long', cloak: '#3f6e38', pack: 'quiver', sig: 'bow'
  },
  'c-gimli': {
    name: '金雳', scale: 0.86, width: 1.20,
    hair: '#b83c26', body: '#6e4532', pants: '#3d332d', trim: '#d9a452',
    hat: 'dwarf_helm', hatColor: '#76808a', beard: '#c44628',
    pack: 'ore_pack', sig: 'axe'
  },

  // 西游记 3 人形同伴（白龙马独立绘制）
  'c-sun': {
    name: '孙悟空', scale: 0.93, width: 0.94,
    hair: '#c98e54', body: '#d94538', pants: '#d9a73a', trim: '#ffe066',
    hat: 'monkey_crown', tail: '#c98e54', pack: 'peach_pack', scarf: '#f2c14e', sig: 'monkey_staff'
  },
  'c-bajie': {
    name: '猪八戒', scale: 0.96, width: 1.24,
    hair: '#322624', body: '#374654', pants: '#272f38', trim: '#9ab0c2',
    hat: 'pig_ears', snout: true, pack: 'food_basket', sig: 'pig_rake'
  },
  'c-shaseng': {
    name: '沙悟净', scale: 1.07, width: 1.06,
    hair: '#3b2b28', body: '#82573f', pants: '#4a3529', trim: '#e0d2be',
    hat: 'headband', beard: '#3b2b28', chest: 'big_beads', pack: 'gourd_pack', sig: 'monk_spade'
  }
}

function has(items, id) {
  return !!(items && items[id])
}

function animAngles(action, ms) {
  const t = ms || 0
  if (action === 'walk') {
    const ph = t * 0.0085
    const s = Math.sin(ph)
    return {
      bob: Math.abs(Math.cos(ph)) * 1.1,
      legL: s * 0.62,
      legR: -s * 0.62,
      armL: -s * 0.52,
      armR: s * 0.52,
      armRZ: 0,
      headY: Math.sin(ph * 0.5) * 0.06,
      cloak: 0.14 + Math.sin(ph) * 0.08
    }
  }
  if (action === 'wave') {
    const ph = t * 0.011
    return {
      bob: Math.sin(ph * 0.5) * 0.4,
      legL: 0.05,
      legR: -0.05,
      armL: -0.15,
      armR: -2.45 + Math.sin(ph) * 0.28,
      armRZ: -0.35 + Math.sin(ph) * 0.22,
      headY: Math.sin(ph * 0.5) * 0.12,
      cloak: 0.08 + Math.sin(ph * 0.4) * 0.05
    }
  }
  // idle 呼吸
  const ph = t * 0.0032
  return {
    bob: Math.sin(ph) * 0.35,
    legL: 0,
    legR: 0,
    armL: Math.sin(ph) * 0.05,
    armR: -Math.sin(ph) * 0.05,
    armRZ: 0,
    headY: Math.sin(ph * 0.7) * 0.08,
    cloak: 0.06 + Math.sin(ph * 1.2) * 0.04
  }
}

/* ============================ 身体部位装备绘制 ============================ */

function drawExoskeletonLeg(r, side, ms) {
  const pulse = (Math.floor((ms || 0) / 220) % 2) ? '#b8ffff' : '#4ce0ff'
  const sx = side * 2.15
  // 大腿+小腿外侧机械连杆
  r.box(sx, -2.5, 0, 1.0, 5.2, 1.4, '#6d9cb5')
  r.box(sx, -7.2, 0.2, 1.0, 4.6, 1.3, '#547e96')
  // 膝盖助力电机（自发光）
  r.box(sx + side * 0.25, -4.8, 0.3, 1.2, 1.6, 1.8, '#284357')
  r.box(sx + side * 0.45, -4.8, 0.6, 0.9, 1.0, 1.0, pulse, { emissive: true })
  // 髋部橙色锁扣 + 脚踝护框
  r.box(sx + side * 0.15, -0.8, 0.2, 1.2, 1.1, 1.5, '#ffab39')
  r.box(sx, -9.3, 0.4, 1.1, 1.2, 2.2, '#87b7cf')
}

function drawOdradek3D(r, ms) {
  const t = ms || 0
  const pulse = Math.floor(t / 110) % 6
  const sway = Math.sin(t * 0.004) * 0.10
  r.push()
  r.translate(3.4, 19.6, -3.4)
  r.rotZ(-0.18 + sway)
  // 底座 + 多节折臂
  r.box(0, 0, 0, 2.4, 2.0, 2.2, '#476278')
  r.box(0.5, 0.1, 0.6, 1.0, 1.0, 1.0, '#ffab39', { emissive: true })
  r.box(1.6, 2.2, 0.5, 1.2, 4.0, 1.2, '#7391a8')
  r.box(2.5, 4.8, 1.4, 1.4, 1.4, 2.8, '#9ab8ca')
  // 十字灯管中心机械轮毂
  r.translate(3.2, 6.2, 2.4)
  r.rotZ(Math.sin(t * 0.003) * 0.15)
  r.box(0, 0, 0, 2.4, 2.4, 1.6, '#537087')
  r.box(0, 0, 0.6, 1.2, 1.2, 0.9, '#ffab39', { emissive: true })
  // 四支发光灯管（从内向外脉冲扫光）
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]]
  for (let d = 0; d < 4; d++) {
    const dx = dirs[d][0], dy = dirs[d][1]
    for (let k = 1; k <= 4; k++) {
      const lit = Math.abs(pulse - k) <= 1
      const c = k === 4 ? '#9ab8ca' : (lit ? '#d8ffff' : '#3ed4f2')
      r.box(dx * (1.2 + k * 1.1), dy * (1.2 + k * 1.1), 0.1,
        dx ? 1.1 : 1.0, dy ? 1.1 : 1.0, 1.0, c, { emissive: k < 4 })
    }
  }
  r.pop()
}

function drawLadder3D(r) {
  r.push()
  r.translate(-5.4, 14.5, -4.0)
  r.rotZ(0.12)
  r.box(-1.0, 0, 0, 0.9, 13.5, 1.0, '#8ba6b8')
  r.box(1.0, 0, 0, 0.9, 13.5, 1.0, '#b2cad9')
  for (let i = -5; i <= 5; i += 2.2) {
    r.box(0, i, 0, 2.2, 0.7, 0.8, '#dcebf5')
  }
  r.box(0, 5.2, 0.2, 2.8, 1.0, 1.2, '#ffab39')
  r.pop()
}

function drawCarrier3D(r, ms) {
  const bob = Math.sin((ms || 0) * 0.005) * 0.8
  r.push()
  r.translate(0, 4.2 + bob, -9.2)
  // 悬浮平台 + 底面反重力蓝光
  r.box(0, 0, 0, 7.6, 1.6, 9.2, '#415b70')
  r.box(0, -0.9, 0, 6.4, 0.6, 7.8, '#5ce6ff', { emissive: true })
  // 上方堆叠货箱
  r.box(0, 2.6, -0.4, 6.2, 3.8, 6.8, '#b56735')
  r.box(0, 4.6, -0.4, 6.2, 0.8, 6.8, '#ffc257')
  r.box(0, 2.6, -0.4, 1.4, 4.2, 7.0, '#273345')
  // 牵引能量束连向旅人腰部
  for (let i = 1; i <= 4; i++) {
    r.box(0, 1.2 + i * 1.1, 4.2 + i * 1.1, 0.7, 0.7, 1.0, '#8ff3ff', { emissive: true })
  }
  r.pop()
}

function drawBackCrossWeapons(r, items) {
  if (has(items, 'i-rake')) {
    r.push()
    r.translate(-1.2, 16.0, -4.2)
    r.rotZ(0.45)
    r.box(0, 0, 0, 1.1, 18.0, 1.1, '#754c38')
    // 九齿耙头
    r.box(0, 9.4, 0.2, 6.8, 1.6, 1.6, '#c7d8e6')
    for (let x = -2.8; x <= 2.9; x += 1.4) {
      r.box(x, 10.6, 0.8, 0.8, 1.8, 1.8, '#e8f3fc')
    }
    r.pop()
  }
  if (has(items, 'i-spade')) {
    r.push()
    r.translate(1.2, 16.0, -4.5)
    r.rotZ(-0.45)
    r.box(0, 0, 0, 1.1, 18.5, 1.1, '#8c5a3c')
    // 月牙铲头
    r.box(0, 9.6, 0, 5.4, 1.6, 1.2, '#ffd166')
    r.box(-2.2, 10.8, 0, 1.4, 2.2, 1.2, '#fff0a8')
    r.box(2.2, 10.8, 0, 1.4, 2.2, 1.2, '#fff0a8')
    // 下端铲刃
    r.box(0, -9.4, 0, 2.6, 2.2, 1.0, '#d6dee6')
    r.pop()
  }
}

function drawElvenCloakOverlay(r, ms) {
  const pulse = Math.sin((ms || 0) * 0.005)
  // 银绿斗篷垂坠与银叶胸扣
  r.box(0, 14.5, -3.5, 8.8, 10.8, 1.2, '#3d8058')
  r.box(0, 14.5, -4.1, 7.6, 9.6, 0.7, '#8ad4a4')
  r.box(0, 19.3, 2.7, 2.6, 1.6, 1.0, '#d8f3dc', { emissive: true })
  r.box(0, 19.3, 3.1, 1.0, 1.0, 0.6, '#ffffff', { emissive: true })
  // 漂浮精灵微光粒
  r.box(-5.0, 13.0 + pulse * 1.4, -3.8, 0.9, 0.9, 0.9, '#e0ffe8', { emissive: true })
  r.box(5.0, 16.5 - pulse * 1.2, -3.2, 0.9, 0.9, 0.9, '#fff7c2', { emissive: true })
}

/* ============================ 同伴专属背包与帽子 ============================ */

function drawPack(r, kind) {
  if (!kind) return
  if (kind === 'ds_cargo') {
    r.box(0, 17.5, -4.1, 6.2, 11.5, 3.4, '#4d6a80')
    r.box(0, 13.6, -4.6, 6.6, 3.6, 3.8, '#365066')
    r.box(0, 17.6, -4.8, 6.8, 3.6, 4.0, '#b56735')
    r.box(0, 19.5, -4.8, 6.8, 0.7, 4.0, '#ffc257')
    r.box(0, 21.8, -4.6, 6.2, 3.4, 3.6, '#43647d')
    r.box(0, 17.5, -6.9, 1.4, 11.2, 0.6, '#233040')
    // 顶部信号天线
    r.box(-2.4, 25.0, -4.8, 0.8, 3.6, 0.8, '#2d3f52')
    r.box(-2.4, 27.0, -4.8, 1.4, 1.2, 1.4, '#7aeeff', { emissive: true })
  } else if (kind === 'bedroll') {
    r.box(0, 15.2, -3.6, 5.8, 6.4, 3.2, '#7d5238')
    r.box(0, 19.0, -3.6, 6.8, 2.2, 2.4, '#c4a678')
    r.box(-1.8, 15.2, -5.2, 0.9, 6.4, 0.6, BRASS)
    r.box(1.8, 15.2, -5.2, 0.9, 6.4, 0.6, BRASS)
  } else if (kind === 'cloth_bundle') {
    r.box(0, 15.2, -3.8, 6.4, 6.2, 4.0, '#375685')
    r.box(0, 18.4, -3.8, 4.2, 1.8, 2.6, '#6e94b8')
    r.box(0, 15.2, -5.9, 1.4, 6.2, 0.6, '#1e3352')
  } else if (kind === 'express_case') {
    r.box(0, 15.5, -3.8, 6.2, 6.0, 3.2, '#2d3d4f')
    r.box(0, 15.5, -5.4, 5.0, 4.0, 0.7, '#58b4d1')
    r.box(0, 15.5, -5.8, 2.0, 1.4, 0.6, BRASS)
  } else if (kind === 'med_case') {
    r.box(0, 15.5, -3.8, 6.4, 6.0, 3.2, '#eef3f7')
    r.box(0, 15.5, -5.5, 3.6, 1.2, 0.6, '#dc5a42')
    r.box(0, 15.5, -5.5, 1.2, 3.6, 0.6, '#dc5a42')
  } else if (kind === 'cable_reel') {
    r.box(0, 15.8, -3.8, 5.8, 5.8, 3.0, '#4ca2bb')
    r.box(0, 15.8, -5.4, 3.8, 3.8, 0.9, '#734734')
    r.box(0, 15.8, -5.9, 1.6, 1.6, 0.6, '#fff5db')
  } else if (kind === 'aed_pack') {
    r.box(0, 15.6, -3.8, 5.8, 6.2, 3.0, '#2c394a')
    r.box(0, 16.0, -5.4, 4.2, 2.4, 0.7, '#54c4dc', { emissive: true })
    r.box(0, 13.8, -5.4, 3.2, 1.2, 0.6, '#e55959')
  } else if (kind === 'cook_pack') {
    r.box(0, 14.5, -3.8, 6.4, 6.6, 3.6, '#7a5234')
    // 山姆标志性黑铁平底锅！
    r.box(-0.6, 15.5, -6.0, 5.0, 5.0, 1.1, '#2a2d33')
    r.box(-0.6, 15.5, -6.5, 3.6, 3.6, 0.6, '#434852')
    r.box(2.8, 18.6, -6.0, 1.2, 4.4, 1.0, '#2a2d33')
  } else if (kind === 'scroll_pack') {
    r.box(0, 15.5, -3.6, 4.2, 7.6, 2.8, '#8a6b48')
    r.box(0, 19.6, -3.6, 4.8, 1.2, 3.2, BRASS)
    r.box(0, 11.4, -3.6, 4.8, 1.2, 3.2, BRASS)
  } else if (kind === 'ranger_pack') {
    r.box(0, 15.4, -3.8, 6.0, 7.0, 3.2, '#694730')
    r.box(0, 16.8, -5.4, 4.8, 1.2, 0.7, BRASS)
  } else if (kind === 'quiver') {
    r.push()
    r.translate(1.4, 16.4, -3.6)
    r.rotZ(-0.32)
    r.box(0, 0, 0, 2.8, 8.6, 2.6, '#704d31')
    // 箭羽
    r.box(-0.6, 5.2, 0, 0.8, 2.4, 1.2, '#f4f8e8')
    r.box(0.6, 5.4, 0.2, 0.8, 2.4, 1.2, '#c5e898')
    r.pop()
  } else if (kind === 'ore_pack') {
    r.box(0, 14.2, -4.0, 7.0, 6.0, 3.6, '#875736')
    r.box(-1.2, 17.6, -4.0, 2.2, 2.0, 2.2, '#67d4c8', { emissive: true })
    r.box(1.4, 17.2, -3.8, 2.0, 1.6, 2.0, BRASS)
  } else if (kind === 'peach_pack') {
    r.box(0, 14.8, -3.6, 5.4, 5.2, 3.2, '#b34b39')
    r.box(0.6, 17.8, -3.6, 2.4, 2.2, 2.2, '#ff8e99')
    r.box(1.6, 19.2, -3.6, 1.8, 1.0, 1.0, '#58a856')
  } else if (kind === 'food_basket') {
    r.box(0, 14.8, -4.2, 7.2, 6.4, 4.2, '#b88346')
    r.box(0, 18.2, -4.2, 6.4, 1.8, 3.6, '#f5e1b8')
  } else if (kind === 'gourd_pack') {
    r.box(0, 13.8, -3.8, 4.4, 4.6, 4.2, '#d98c38')
    r.box(0, 17.4, -3.8, 3.2, 3.2, 3.0, '#e39e4b')
    r.box(0, 15.8, -3.8, 2.4, 1.0, 3.2, '#c93832')
  }
}

function drawHat(r, spec) {
  const h = spec.hat
  if (h === 'ds_cap') {
    r.box(0, 4.4, 0.3, 8.8, 2.4, 9.2, spec.hatColor)
    r.box(0, 3.4, 4.8, 8.2, 1.0, 3.0, '#1e3347')
    r.box(0, 4.6, 4.4, 2.4, 1.2, 0.8, BRASS)
    // 后脑短马尾
    r.box(0, 0.6, -4.6, 3.0, 3.4, 2.0, spec.hair)
  } else if (h === 'hood') {
    r.box(0, 4.2, -0.4, 9.4, 2.6, 9.6, spec.hatColor)
    r.box(0, 0.6, -4.4, 9.0, 6.8, 2.0, spec.hatColor)
    r.box(-4.4, 0.8, -0.6, 1.4, 6.4, 7.6, spec.hatColor)
    r.box(4.4, 0.8, -0.6, 1.4, 6.4, 7.6, spec.hatColor)
  } else if (h === 'bamboo') {
    // 宽檐斗笠
    r.box(0, 3.8, 0, 16.5, 1.2, 16.5, '#c47b35')
    r.box(0, 5.0, 0, 12.0, 1.4, 12.0, '#e0a54b')
    r.box(0, 6.4, 0, 7.2, 1.4, 7.2, '#ebb960')
    r.box(0, 7.6, 0, 3.4, 1.2, 3.4, '#c04835')
  } else if (h === 'wizard') {
    // 甘道夫宽檐尖帽
    r.box(0, 3.8, 0, 14.4, 1.2, 14.4, spec.hatColor)
    r.box(0, 5.4, -0.2, 8.0, 2.4, 8.0, spec.hatColor)
    r.box(0, 7.6, -0.7, 5.2, 2.4, 5.2, '#5a6875')
    r.box(0, 9.5, -1.4, 2.6, 2.0, 2.6, '#4e5b66')
  } else if (h === 'dwarf_helm') {
    r.box(0, 3.8, 0, 9.2, 3.0, 9.2, spec.hatColor)
    r.box(0, 2.8, 4.4, 1.8, 3.0, 0.9, '#9ba6b0')
    r.box(-5.4, 4.8, 0.4, 2.4, 1.4, 1.4, '#e6dcc5')
    r.box(-6.4, 6.2, 0.4, 1.4, 2.2, 1.2, '#f5eedc')
    r.box(5.4, 4.8, 0.4, 2.4, 1.4, 1.4, '#e6dcc5')
    r.box(6.4, 6.2, 0.4, 1.4, 2.2, 1.2, '#f5eedc')
  } else if (h === 'monkey_crown') {
    r.box(0, 3.8, 0, 8.6, 2.0, 8.6, spec.hair)
    // 紧箍金冠 + 猴耳
    r.box(0, 3.4, 0, 9.2, 1.1, 9.2, '#ffd54f', { emissive: true })
    r.box(0, 4.8, 4.2, 2.2, 1.6, 1.0, '#ff4d4d')
    r.box(-4.6, 0.6, 0, 1.4, 2.6, 1.6, SKIN)
    r.box(4.6, 0.6, 0, 1.4, 2.6, 1.6, SKIN)
  } else if (h === 'pig_ears') {
    r.box(0, 3.6, 0, 8.6, 2.2, 8.6, '#2e3844')
    r.box(-5.2, 0.8, 0.4, 2.2, 4.2, 2.2, '#f2a899')
    r.box(5.2, 0.8, 0.4, 2.2, 4.2, 2.2, '#f2a899')
  } else if (h === 'elf_long') {
    r.box(0, 3.8, -0.2, 8.8, 2.4, 8.8, spec.hair)
    r.box(0, -1.6, -4.4, 8.2, 10.0, 1.8, spec.hair)
    r.box(-4.4, 0.6, -0.6, 1.2, 7.6, 4.6, spec.hair)
    r.box(4.4, 0.6, -0.6, 1.2, 7.6, 4.6, spec.hair)
  } else if (h === 'long_dark') {
    r.box(0, 3.8, -0.2, 8.8, 2.4, 8.8, spec.hair)
    r.box(0, -0.6, -4.4, 8.2, 7.2, 1.8, spec.hair)
    r.box(-4.4, 0.4, -0.6, 1.2, 5.4, 4.6, spec.hair)
    r.box(4.4, 0.4, -0.6, 1.2, 5.4, 4.6, spec.hair)
  } else if (h === 'headband') {
    r.box(0, 3.8, 0, 8.6, 2.0, 8.6, spec.hair)
    r.box(0, 3.0, 0, 9.0, 1.1, 9.0, '#d9b85c')
  } else if (h === 'visor') {
    r.box(0, 3.8, 0, 8.8, 2.2, 8.8, spec.hair)
    r.box(0, 4.2, 4.0, 8.4, 1.2, 1.6, '#4c6375')
  } else {
    // 默认短发/卷发/马尾
    r.box(0, 3.8, -0.2, 8.8, 2.4, 8.8, spec.hair)
    r.box(0, 0.8, -4.2, 8.2, 4.8, 1.6, spec.hair)
    if (h === 'ponytail') r.box(0, -1.2, -5.2, 2.6, 4.6, 1.8, spec.hair)
  }
}

/* ============================ 同伴自带武器 / 装备 ============================ */

function drawSignatureWeapon(r, sig) {
  if (!sig) return
  if (sig === 'wizard_staff') {
    r.box(0, -3.5, 1.4, 1.2, 20.0, 1.2, '#8d6e63')
    r.box(0, 7.2, 1.4, 2.6, 2.6, 2.6, '#9beeff', { emissive: true })
  } else if (sig === 'sword') {
    r.box(0, -5.2, 2.6, 1.0, 1.2, 3.0, '#78573d')
    r.box(0, -5.2, 4.0, 3.2, 1.0, 0.9, '#c9a659')
    r.box(0, -5.2, 9.5, 0.9, 1.2, 10.5, '#dce7f0')
  } else if (sig === 'bow') {
    r.box(0, -4.5, 2.4, 1.0, 13.5, 1.4, '#8d6e4c')
    r.box(0, -4.5, 1.2, 0.5, 12.5, 0.5, '#edf2e6')
  } else if (sig === 'axe') {
    r.box(0, -4.5, 2.0, 1.2, 14.5, 1.2, '#6d4c41')
    r.box(0, 1.2, 2.4, 1.0, 4.8, 5.2, '#b8c7d4')
    r.box(0, 1.2, 4.8, 1.1, 5.2, 0.9, '#edf5fc')
  } else if (sig === 'umbrella') {
    r.box(0, -5.0, 2.0, 1.0, 13.0, 1.0, '#364959')
    r.box(0, -9.8, 2.0, 2.0, 3.4, 2.0, '#4fc3f7')
  } else if (sig === 'monkey_staff') {
    r.box(0, -3.5, 2.0, 1.3, 19.5, 1.3, '#c93832')
    r.box(0, 6.2, 2.0, 1.8, 2.2, 1.8, '#ffd54f', { emissive: true })
    r.box(0, -13.0, 2.0, 1.8, 2.2, 1.8, '#ffd54f', { emissive: true })
  } else if (sig === 'pig_rake') {
    r.box(0, -3.5, 2.0, 1.2, 17.5, 1.2, '#6b4938')
    r.box(0, 5.6, 2.2, 6.2, 1.6, 1.6, '#c8d6e2')
    for (let x = -2.4; x <= 2.5; x += 1.6) r.box(x, 6.8, 3.0, 0.9, 1.8, 1.8, '#eef6fc')
  } else if (sig === 'monk_spade') {
    r.box(0, -3.5, 2.0, 1.2, 18.5, 1.2, '#8a583b')
    r.box(0, 6.0, 2.0, 5.2, 1.6, 1.2, '#ffd166')
    r.box(-2.0, 7.2, 2.0, 1.3, 2.0, 1.2, '#fff0b3')
    r.box(2.0, 7.2, 2.0, 1.3, 2.0, 1.2, '#fff0b3')
  }
}

/* ============================ 人形骨架主渲染 ============================ */

function drawHumanoid(r, spec, items, action, ms, cloakOverride) {
  const a = animAngles(action, ms)
  const wScale = spec.width || 1.0
  const bodyColor = (cloakOverride && cloakOverride.color) || spec.body
  const trimColor = (cloakOverride && cloakOverride.trim) || spec.trim
  const showExo = has(items, 'i-exo')

  r.push()
  r.scale(spec.scale || 1, spec.scale || 1, spec.scale || 1)
  r.translate(0, a.bob, 0)

  // ---- 左腿 & 右腿（髋部枢轴在 y = 10）----
  for (let side of [-1, 1]) {
    r.push()
    r.translate(side * 2.1 * wScale, 10.0, 0)
    r.rotX(side < 0 ? a.legL : a.legR)
    // 大腿 + 小腿
    r.box(0, -3.6, 0, 3.0 * wScale, 7.2, 3.2, spec.pants)
    // 靴子（略微前伸鞋头）
    r.box(0, -8.4, 0.5, 3.3 * wScale, 2.8, 4.4, BOOT)
    r.box(0, -7.2, 0.4, 3.4 * wScale, 0.9, 3.8, LEATHER)
    r.box(0, -8.6, 2.5, 2.4 * wScale, 1.2, 0.8, BRASS)
    if (showExo) drawExoskeletonLeg(r, side, ms)
    r.pop()
  }

  // ---- 躯干（y = 10 .. 20）----
  const tw = 7.4 * wScale
  r.box(0, 15.0, 0, tw, 10.0, 4.8, bodyColor)
  // 前襟饰条与腰带
  r.box(0, 15.0, 2.45, 1.4, 9.4, 0.5, trimColor)
  r.box(0, 11.0, 0, tw + 0.5, 1.6, 5.2, LEATHER)
  r.box(0, 11.0, 2.65, 2.0, 1.8, 0.7, BRASS)

  // 围巾/领口
  if (spec.scarf) {
    r.box(0, 19.6, 0.1, tw + 0.8, 2.0, 5.4, spec.scarf)
    r.box(-1.6, 17.5, -2.9, 2.2, 4.6, 1.0, spec.scarf)
  }

  // 胸前特征物（BB 舱 / 魔戒 / 佛珠 / 心率仪）
  if (spec.chest === 'bb_pod') {
    r.box(0, 15.8, 2.9, 3.6, 4.2, 2.0, '#ffbc42', { emissive: true })
    r.box(0, 17.8, 2.9, 4.0, 1.0, 2.2, '#3b5063')
    r.box(0, 13.8, 2.9, 4.0, 1.0, 2.2, '#3b5063')
  } else if (spec.chest === 'ring_chain') {
    r.box(0, 16.5, 2.6, 1.6, 1.6, 0.7, '#ffd54f', { emissive: true })
  } else if (spec.chest === 'beads' || spec.chest === 'big_beads') {
    const bs = spec.chest === 'big_beads' ? 1.5 : 1.0
    for (let i = -2; i <= 2; i++) {
      r.box(i * 1.5, 17.8 - Math.abs(i) * 0.7, 2.6, bs, bs, bs, '#8a4c32')
    }
  } else if (spec.chest === 'heart_meter') {
    r.box(0, 16.4, 2.6, 3.2, 2.0, 0.8, '#263240')
    r.box(0, 16.4, 3.0, 2.2, 0.9, 0.5, '#ff595e', { emissive: true })
  }

  // 斗篷（角色自带或精灵斗篷装备）
  if (has(items, 'i-cloak')) {
    r.push()
    r.translate(0, 19.5, -2.5)
    r.rotX(a.cloak)
    r.translate(0, -19.5, 2.5)
    drawElvenCloakOverlay(r, ms)
    r.pop()
  } else if (spec.cloak) {
    r.push()
    r.translate(0, 19.5, -2.5)
    r.rotX(a.cloak)
    r.box(0, -5.4, -0.6, tw + 1.0, 10.6, 1.1, spec.cloak)
    r.pop()
  }

  // 猴尾（孙悟空）
  if (spec.tail) {
    r.push()
    r.translate(0, 10.5, -2.8)
    r.rotX(0.35 + Math.sin((ms || 0) * 0.006) * 0.15)
    r.box(0, -2.5, -1.8, 1.1, 1.1, 4.6, spec.tail)
    r.box(0, -0.8, -4.2, 1.1, 3.8, 1.1, spec.tail)
    r.pop()
  }

  // 精灵干粮（左腰间绿叶方包）
  if (has(items, 'i-lembas')) {
    r.box(-tw * 0.5 - 1.2, 11.2, 0.4, 2.4, 2.8, 2.8, '#4a9451')
    r.box(-tw * 0.5 - 1.2, 12.2, 0.4, 2.5, 0.7, 2.9, '#93db88')
    r.box(-tw * 0.5 - 1.2, 11.2, 1.85, 1.2, 1.2, 0.5, '#d7a86e')
  }

  // 背包 + 装备挂件（攀爬梯 / 奥卓德克 / 交叉钉耙宝杖）
  drawPack(r, spec.pack)
  if (has(items, 'i-ladder')) drawLadder3D(r)
  if (has(items, 'i-odradek')) drawOdradek3D(r, ms)
  drawBackCrossWeapons(r, items)

  // ---- 左臂（枢轴在左肩）----
  r.push()
  r.translate(-tw * 0.5 - 1.4, 18.6, 0)
  r.rotX(a.armL)
  r.box(0, -3.4, 0, 2.4, 7.0, 2.6, bodyColor)
  r.box(0, -7.2, 0, 2.2, 2.0, 2.2, SKIN)
  // 左手装备：星光瓶 / 芭蕉扇
  if (has(items, 'i-phial')) {
    r.box(0, -8.2, 1.6, 2.0, 3.0, 2.0, '#62dcff', { emissive: true })
    r.box(0, -6.5, 1.6, 1.2, 0.8, 1.2, BRASS)
    r.box(0, -8.2, 2.8, 0.8, 0.8, 0.8, '#ffffff', { emissive: true })
  }
  if (has(items, 'i-fan')) {
    r.push()
    r.translate(-0.6, -7.6, 1.8)
    r.rotX(-0.35 + Math.sin((ms || 0) * 0.009) * 0.16)
    r.box(0, 0.8, 0.8, 0.9, 3.2, 0.9, '#8a5a3a')
    r.box(0, 4.6, 1.6, 5.2, 5.6, 0.9, '#3ca35a')
    r.box(0, 5.2, 1.9, 3.4, 3.2, 0.6, '#7be08a')
    r.pop()
  }
  r.pop()

  // ---- 右臂（枢轴在右肩）----
  r.push()
  r.translate(tw * 0.5 + 1.4, 18.6, 0)
  r.rotX(a.armR)
  r.rotZ(a.armRZ)
  r.box(0, -3.4, 0, 2.4, 7.0, 2.6, bodyColor)
  r.box(0, -7.2, 0, 2.2, 2.0, 2.2, SKIN)
  // 右手装备：金箍棒 / 精灵之戒 / 或同伴自带武器
  if (has(items, 'i-staff')) {
    r.box(0, -3.6, 2.0, 1.3, 19.5, 1.3, '#c93832')
    r.box(0, 6.2, 2.0, 1.8, 2.2, 1.8, '#ffd54f', { emissive: true })
    r.box(0, -13.0, 2.0, 1.8, 2.2, 1.8, '#ffd54f', { emissive: true })
  } else if (spec.sig) {
    drawSignatureWeapon(r, spec.sig)
  }
  if (has(items, 'i-elvenring')) {
    const ang = (ms || 0) * 0.006
    r.box(0.5, -7.4, 1.2, 1.4, 1.4, 1.4, '#ffd54f', { emissive: true })
    r.box(0.5 + Math.cos(ang) * 2.2, -7.2 + Math.sin(ang) * 1.4, 1.8, 0.8, 0.8, 0.8, GLINT, { emissive: true })
  }
  r.pop()

  // ---- 头部（颈部枢轴 y = 24）----
  r.push()
  r.translate(0, 24.0, 0)
  r.rotY(a.headY)
  r.box(0, 0, 0, 8.0, 7.4, 7.8, SKIN)
  // 眼睛（含眨眼）+ 腮红
  const blink = ((ms || 0) % 3400) > 3240
  const eyeH = blink ? 0.5 : 1.5
  r.box(-1.8, 0.3, 3.95, 1.2, eyeH, 0.4, EYE, { flat: true })
  r.box(1.8, 0.3, 3.95, 1.2, eyeH, 0.4, EYE, { flat: true })
  if (!blink) {
    r.box(-1.5, 0.7, 4.05, 0.5, 0.5, 0.3, '#ffffff', { emissive: true })
    r.box(2.1, 0.7, 4.05, 0.5, 0.5, 0.3, '#ffffff', { emissive: true })
  }
  r.box(-2.8, -1.1, 3.92, 1.2, 0.8, 0.3, CHEEK, { flat: true })
  r.box(2.8, -1.1, 3.92, 1.2, 0.8, 0.3, CHEEK, { flat: true })
  if (spec.glasses) {
    r.box(-1.8, 0.3, 4.15, 2.2, 1.8, 0.4, '#364454')
    r.box(1.8, 0.3, 4.15, 2.2, 1.8, 0.4, '#364454')
    r.box(0, 0.5, 4.15, 1.4, 0.5, 0.4, '#364454')
  }
  if (spec.snout) {
    r.box(0, -1.0, 4.5, 3.2, 2.2, 1.8, '#f5a898')
    r.box(-0.7, -1.0, 5.45, 0.6, 0.8, 0.3, '#8c443c')
    r.box(0.7, -1.0, 5.45, 0.6, 0.8, 0.3, '#8c443c')
  }
  if (spec.beard) {
    const longBeard = spec.hat === 'wizard' || spec.hat === 'dwarf_helm'
    r.box(0, longBeard ? -4.2 : -2.6, 3.6, 6.2, longBeard ? 5.6 : 2.6, 1.8, spec.beard)
  }
  drawHat(r, spec)
  r.pop()

  r.pop()

  // 独立随行装备：悬浮载具（不随角色身高缩放，稳稳浮在身后地面上）
  if (has(items, 'i-carrier')) {
    drawCarrier3D(r, ms)
  }
}

/* ============================ 四足体素白龙马 ============================ */

function drawWhiteHorse(r, items, action, ms) {
  const t = ms || 0
  const moving = action === 'walk'
  const ph = t * 0.009
  const bob = moving ? Math.abs(Math.cos(ph)) * 0.9 : Math.sin(t * 0.003) * 0.3
  const nod = action === 'wave' ? Math.sin(t * 0.01) * 0.25 : Math.sin(t * 0.003) * 0.07

  r.push()
  r.translate(0, bob, 0)

  // 四条腿（前左/前右/后左/后右）
  const legs = [
    [-2.5, 5.2, 0],
    [2.5, 5.2, Math.PI],
    [-2.5, -5.2, Math.PI * 0.85],
    [2.5, -5.2, Math.PI * 1.85]
  ]
  for (let i = 0; i < 4; i++) {
    const lg = legs[i]
    const ang = moving ? Math.sin(ph + lg[2]) * 0.55 : 0
    r.push()
    r.translate(lg[0], 9.0, lg[1])
    r.rotX(ang)
    r.box(0, -3.8, 0, 2.2, 7.6, 2.2, i % 2 ? '#e9f2f9' : '#d2e2ee')
    r.box(0, -8.2, 0.2, 2.4, 1.8, 2.6, '#393244')
    r.pop()
  }

  // 马身
  r.box(0, 11.4, 0, 7.4, 6.2, 14.5, '#f4f8fc')
  // 织锦鞍毯
  r.box(0, 13.0, -0.5, 8.0, 3.8, 6.8, '#c7433f')
  r.box(0, 13.8, -0.5, 8.3, 1.2, 5.6, '#ffd25a')
  r.box(0, 15.0, -0.5, 5.8, 1.2, 4.4, '#8c4e32')

  // 马尾
  r.push()
  r.translate(0, 12.6, -7.6)
  r.rotX(0.35 + Math.sin(t * 0.005) * 0.14)
  r.box(0, -3.4, -1.2, 2.2, 7.4, 2.4, '#dceaf7')
  r.pop()

  // 马颈与马头
  r.push()
  r.translate(0, 14.2, 6.2)
  r.rotX(-0.28 + nod)
  r.box(0, 3.4, 0, 4.6, 7.6, 4.6, '#f4f8fc')
  r.box(0, 3.8, -2.5, 1.4, 7.2, 1.4, '#cddfeb') // 鬃毛
  // 马头 + 吻部 + 耳朵 + 缰绳
  r.box(0, 7.6, 2.2, 4.8, 4.2, 7.4, '#f7fbff')
  r.box(0, 6.8, 6.0, 3.8, 3.0, 2.4, '#e3cfc2')
  r.box(-1.6, 10.2, -0.2, 1.2, 2.4, 1.4, '#f4f8fc')
  r.box(1.6, 10.2, -0.2, 1.2, 2.4, 1.4, '#f4f8fc')
  r.box(-2.45, 8.0, 2.6, 0.4, 1.2, 1.2, EYE, { flat: true })
  r.box(2.45, 8.0, 2.6, 0.4, 1.2, 1.2, EYE, { flat: true })
  r.box(0, 6.4, 4.2, 5.1, 0.9, 1.0, '#c34a38')
  r.box(0, 5.6, 4.2, 1.2, 1.2, 1.2, '#ffd667', { emissive: true })
  r.pop()

  // 装备挂在马鞍两侧（若用户在白龙马身上试戴装备）
  if (has(items, 'i-staff')) {
    r.box(4.4, 12.6, 0, 1.2, 1.2, 15.0, '#c93832')
    r.box(4.4, 12.6, 7.6, 1.6, 1.6, 2.0, '#ffd54f', { emissive: true })
    r.box(4.4, 12.6, -7.6, 1.6, 1.6, 2.0, '#ffd54f', { emissive: true })
  }
  if (has(items, 'i-rake')) r.box(-4.4, 12.6, 0, 1.2, 1.2, 14.0, '#b8c8d6')
  if (has(items, 'i-spade')) r.box(4.4, 14.0, -0.5, 1.2, 1.2, 14.0, '#ffd166')
  if (has(items, 'i-fan')) r.box(-4.5, 13.8, 1.2, 0.9, 4.2, 4.2, '#49b566')

  r.pop()
}

function drawModel(renderer, opts) {
  const o = opts || {}
  const world = o.world || 'death_stranding'
  const charId = o.charId || 'main'
  const items = o.items || {}
  const action = o.action || 'idle'
  const ms = o.ms || 0
  const isHorse = charId === 'c-bailongma'

  renderer.begin({
    yaw: o.yaw,
    pitch: o.pitch,
    zoom: o.zoom,
    targetY: isHorse ? 11.5 : 15.8,
    screenY: isHorse ? 0.56 : 0.56
  })

  if (o.turntable !== false) renderer.drawTurntable(isHorse ? 14.5 : 12.5)

  if (isHorse) {
    drawWhiteHorse(renderer, items, action, ms)
  } else {
    const key = charId === 'main' ? ('hero:' + world) : charId
    const spec = CHARS[key] || CHARS['hero:' + world] || CHARS['hero:death_stranding']
    drawHumanoid(renderer, spec, items, action, ms, o.cloak)
  }
}

module.exports = {
  CHARS: CHARS,
  drawModel: drawModel
}
