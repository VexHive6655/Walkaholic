// journey/roster.js —— 人物图鉴（主角 / 同伴 / 装备）
//
// 关键约束：人物与装备**全部从 tasks.js 的奖励表推导**，
// 不另存一份名单，所以「任务给什么」和「人物页画什么」永远一致。
const tasksMod = require('./tasks')
const themes = require('./themes')

/* ---------------------------- 主角外观 ---------------------------- */

const HERO = {
  death_stranding: {
    id: 'main', kind: 'main', short: '山姆', name: '山姆·波特·布里吉斯',
    trait: '深褐短马尾 · 布里吉斯派送服 · 背后堆叠货箱 · 胸前 BB 舱',
    look: { hair: '#4e342e', body: '#1e3a5f', trim: '#cbd5e0', hat: 'hood', hatColor: '#2c3e50', pack: true }
  },
  lotr: {
    id: 'main', kind: 'main', short: '弗罗多', name: '弗罗多·巴金斯',
    trait: '棕色卷发 · 墨绿斗篷 · 胸前魔戒 · 赤脚',
    look: { hair: '#5d4037', body: '#1e5f3a', trim: '#c8e6c9', hat: 'none', pack: true }
  },
  xiyouji: {
    id: 'main', kind: 'main', short: '唐僧', name: '唐僧（三藏法师）',
    trait: '僧帽袈裟 · 胸前念珠 · 手持九环锡杖',
    look: { hair: '#3e2723', body: '#c53030', trim: '#ecc94b', hat: 'monk', hatColor: '#c53030' }
  }
}

/* ---------------------------- 同伴外观（按 id 绑定） ---------------------------- */

const LOOKS = {
  'c-fragile': { hair: '#a1887f', body: '#263238', trim: '#cfd8dc', hat: 'umbrella', hatColor: '#4fc3f7' },
  'c-deadman': { hair: '#5d4037', body: '#eceff1', trim: '#90a4ae', hat: 'helmet', hatColor: '#37474f' },
  'c-mama': { hair: '#4e342e', body: '#37474f', trim: '#78909c' },
  'c-heartman': { hair: '#6d4c41', body: '#5d4037', trim: '#e57373' },
  'c-sam': { hair: '#5d4037', body: '#6d4c41', trim: '#d7ccc8', pack: true },
  'c-gandalf': { hair: '#9e9e9e', body: '#9e9e9e', trim: '#e0e0e0', hat: 'pointed', hatColor: '#78909c', weapon: 'staff', weaponColor: '#8d6e63' },
  'c-aragorn': { hair: '#4e342e', body: '#33691e', trim: '#8d6e63', weapon: 'sword', weaponColor: '#cfd8dc' },
  'c-legolas': { hair: '#f9d77e', body: '#558b2f', trim: '#aed581', weapon: 'bow', weaponColor: '#8d6e63' },
  'c-gimli': { hair: '#b71c1c', body: '#5d4037', trim: '#8d6e63', hat: 'helmet', hatColor: '#616161', weapon: 'axe', weaponColor: '#b0bec5' },
  'c-sun': { hair: '#bcaaa4', body: '#e53935', trim: '#ffca28', hat: 'crown', weapon: 'staff', weaponColor: '#ffd54f' },
  'c-bajie': { hair: '#3e2723', body: '#37474f', trim: '#90a4ae', weapon: 'rake', weaponColor: '#b0bec5' },
  'c-shaseng': { hair: '#4e342e', body: '#8d6e63', trim: '#d7ccc8', weapon: 'spade', weaponColor: '#ffcc80' },
  'c-bailongma': { beast: true, body: '#f5f5f5', trim: '#c9a227' }
}

/* ---------------------------- 装备外观（按物品 id 绑定） ---------------------------- */

// shape 决定人物页里"手里拿什么"，与任务奖励的 item.id 一一对应
const ITEM_LOOK = {
  'i-odradek': { shape: 'scanner', color: '#ff9f1c' },
  'i-exo': { shape: 'exo', color: '#4fc3f7' },
  'i-ladder': { shape: 'ladder', color: '#a1887f' },
  'i-carrier': { shape: 'carrier', color: '#4dd0e1' },
  'i-cloak': { shape: 'cloak', color: '#a5d6a7' },
  'i-elvenring': { shape: 'ring', color: '#ffd54f' },
  'i-phial': { shape: 'phial', color: '#4fc3f7' },
  'i-lembas': { shape: 'bread', color: '#d7a86e' },
  'i-staff': { shape: 'staff', color: '#ffd54f' },
  'i-rake': { shape: 'rake', color: '#b0bec5' },
  'i-spade': { shape: 'spade', color: '#ffcc80' },
  'i-fan': { shape: 'fan', color: '#66bb6a' }
}

/* ---------------------------- 组装 ---------------------------- */

function themeName(id) {
  return (themes.META && themes.META[id] && themes.META[id].name) || id
}

// snap = journey.snapshot()；用里面的 companions / items 判断解锁
function build(themeId, snap) {
  const t = themeId || (snap && snap.themeId) || 'death_stranding'
  const ownedComps = (snap && snap.companions) || {}
  const ownedItems = (snap && snap.items) || {}

  const hero = HERO[t] || HERO.death_stranding
  const list = tasksMod.TASKS.filter(function (x) { return x.themeId === t })

  const compMap = {}
  const itemMap = {}

  list.forEach(function (task) {
    ;(task.rewards || []).forEach(function (r) {
      if (r.kind === 'companion' && !compMap[r.companion.id]) {
        compMap[r.companion.id] = {
          id: r.companion.id,
          kind: 'companion',
          name: r.companion.name,
          short: r.companion.name,
          icon: r.companion.icon,
          trait: r.companion.note || '',
          bonusPercent: r.companion.bonusPercent || 0,
          fromTask: task.title,
          look: LOOKS[r.companion.id] || {}
        }
      }
      if (r.kind === 'item' && !itemMap[r.item.id]) {
        itemMap[r.item.id] = {
          id: r.item.id,
          name: r.item.name,
          icon: r.item.icon,
          percent: r.item.percent || 0,
          fromTask: task.title,
          look: ITEM_LOOK[r.item.id] || { shape: 'none' }
        }
      }
    })
  })

  const companions = Object.keys(compMap).map(function (id) {
    const c = compMap[id]
    return Object.assign({}, c, {
      unlocked: !!ownedComps[id],
      equipped: !!ownedComps[id] && !((snap && snap.benched || {})[id])
    })
  })

  const items = Object.keys(itemMap).map(function (id) {
    const it = itemMap[id]
    return Object.assign({}, it, { unlocked: !!ownedItems[id] })
  })

  return {
    themeId: t,
    themeName: themeName(t),
    hero: {
      id: hero.id, kind: 'main', name: hero.name, short: hero.short,
      trait: hero.trait, look: hero.look, unlocked: true
    },
    companions: companions,
    items: items,
    unlockedCount: {
      companions: companions.filter(function (c) { return c.unlocked }).length,
      items: items.filter(function (i) { return i.unlocked }).length
    }
  }
}

// 所有世界的图鉴（人物页顶部切换用）
function all(snap) {
  return ['death_stranding', 'lotr', 'xiyouji'].map(function (id) {
    const r = build(id, snap)
    return { themeId: id, themeName: r.themeName, companions: r.companions.length, items: r.items.length }
  })
}

module.exports = {
  HERO: HERO,
  LOOKS: LOOKS,
  ITEM_LOOK: ITEM_LOOK,
  build: build,
  all: all
}
