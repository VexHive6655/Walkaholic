// utils/equip-view.js —— 装备部位元数据 + 本地佩戴展示偏好
//
// 规则：
//   - 所有已解锁装备的常驻效率加成始终生效，不受展示开关影响
//   - 不同部位的装备可同时穿戴显示，默认全部开启；用户可按件隐藏或佩戴
const { itemNotes } = require('../journey/field-notes')

const KEY = 'walkaholic_equip_view_v1'
let demoMode = false
let mem = { hidden: {} }

const INFO = {
  'i-odradek': {
    world: 'death_stranding', slot: 'shoulder', slotLabel: '肩部背架',
    effect: '右肩展开十字灯管扫描仪，夜间兼作照明'
  },
  'i-exo': {
    world: 'death_stranding', slot: 'legs', slotLabel: '双腿外侧',
    effect: '双腿挂载青蓝力量外骨骼助力连杆，随步伐联动'
  },
  'i-ladder': {
    world: 'death_stranding', slot: 'backLeft', slotLabel: '背架左挂',
    effect: '背架左侧斜挂金属折叠攀爬梯'
  },
  'i-carrier': {
    world: 'death_stranding', slot: 'trail', slotLabel: '身后浮行',
    effect: '身后牵引一只反重力悬浮货箱贴地同行'
  },
  'i-cloak': {
    world: 'lotr', slot: 'cloak', slotLabel: '斗篷织纹',
    effect: '精灵斗篷披肩加饰银叶滚边与星尘微光'
  },
  'i-elvenring': {
    world: 'lotr', slot: 'rightHand', slotLabel: '右手佩戴',
    effect: '右手佩戴精灵之戒，流转细微金色光粒'
  },
  'i-phial': {
    world: 'lotr', slot: 'leftHand', slotLabel: '左手提握',
    effect: '左手提握星光瓶，夜间映出澄澈星蓝光晕'
  },
  'i-lembas': {
    world: 'lotr', slot: 'waist', slotLabel: '左腰挂袋',
    effect: '左腰悬系绿叶包裹的精灵干粮袋'
  },
  'i-staff': {
    world: 'xiyouji', slot: 'rightHand', slotLabel: '右手持握',
    effect: '右手持握如意金箍棒，随步态晃动生辉'
  },
  'i-rake': {
    world: 'xiyouji', slot: 'backLeft', slotLabel: '背后左斜',
    effect: '背后左斜背负九齿钉耙'
  },
  'i-spade': {
    world: 'xiyouji', slot: 'backRight', slotLabel: '背后右斜',
    effect: '背后右斜背负降妖宝杖（与钉耙交叉背负）'
  },
  'i-fan': {
    world: 'xiyouji', slot: 'leftHand', slotLabel: '左手持握',
    effect: '左手持握翠绿芭蕉扇，挥动时带起清风叶影'
  }
}

function keyOf() { return demoMode ? KEY + '_demo' : KEY }

function setDemo(on) {
  demoMode = !!on
  if (demoMode) mem = { hidden: {} }
}

function load() {
  if (demoMode) return mem
  try {
    if (typeof wx !== 'undefined' && wx.getStorageSync) {
      const raw = wx.getStorageSync(keyOf())
      if (raw && typeof raw === 'object' && raw.hidden && typeof raw.hidden === 'object') {
        return { hidden: Object.assign({}, raw.hidden) }
      }
    }
  } catch (e) { /* ignore */ }
  return { hidden: {} }
}

function save(st) {
  if (demoMode) {
    mem = { hidden: Object.assign({}, st.hidden || {}) }
    return
  }
  try {
    if (typeof wx !== 'undefined' && wx.setStorageSync) {
      wx.setStorageSync(keyOf(), { hidden: Object.assign({}, st.hidden || {}) })
    }
  } catch (e) { /* ignore */ }
}

function infoOf(id, name) {
  const base = INFO[id] || { world: '', slot: 'misc', slotLabel: '随身装备', effect: '随身携带并生效' }
  return Object.assign({}, base, {
    note: (name && itemNotes[name]) || ''
  })
}

function isShown(id) {
  const st = load()
  return !(st.hidden && st.hidden[id])
}

function setShown(id, shown) {
  const st = load()
  st.hidden = st.hidden || {}
  if (shown) delete st.hidden[id]
  else st.hidden[id] = true
  save(st)
  return !st.hidden[id]
}

function toggleShown(id) {
  return setShown(id, !isShown(id))
}

function visibleMap(items) {
  const st = load()
  const hidden = (st && st.hidden) || {}
  const out = {}
  Object.keys(items || {}).forEach(function (id) {
    if (Number(items[id]) > 0 && !hidden[id]) out[id] = true
  })
  return out
}

module.exports = {
  INFO: INFO,
  setDemo: setDemo,
  infoOf: infoOf,
  isShown: isShown,
  setShown: setShown,
  toggleShown: toggleShown,
  visibleMap: visibleMap
}
