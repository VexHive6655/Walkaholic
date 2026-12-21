// journey/rewards.js —— 奖励结算（物品 / 队友 / 限时加成 / 景点解锁）
//
// 奖励是纯数据，效果由这里翻译成 state 变更：
//   { kind:'buff',      buff:{ id, label, percent, durationHours } }
//   { kind:'item',      item:{ id, name, count } }
//   { kind:'companion', companion:{ id, name, bonusPercent, note } }
//   { kind:'landmark',  landmarkId:'ds-07' }
//   { kind:'weather',   weather:{ id, name } }  ← 天气/特殊天气（解锁到本机天象存档）
const C = require('./constants')
const log = require('./log')
const weatherMod = require('./weather')

const HOUR = 3600 * 1000

// 一份独立旅程（一部作品的 30 天）。三部作品 = 三个这样的对象。
function createJourney(themeId, now) {
  const ts = Number(now) || Date.now()
  return {
    themeId: themeId,
    startedAt: ts,
    completedAt: 0, // 走完 30 天的时间戳，0 表示未完成
    bootstrapped: false, // 是否已写入第 1 天的剧情日志
    day: 1,
    creditSteps: 0, // 计入旅程的步数（含加成）
    rawSteps: 0, // 真实步数（只用于展示/核对）
    daily: { date: '', raw: 0, credit: 0 },
    buffs: [], // 限时加成
    items: {}, // 物品 id -> 数量
    itemMeta: {}, // 物品 id -> { name, icon, percent }（装备的常驻加成）
    companions: {}, // 队友 id -> { id, name, bonusPercent, at }
    benched: {}, // 队友 id -> true 表示已请下场（不提供加成）
    landmarks: {}, // 景点 id -> { at }
    tasks: {}, // 任务 id -> { doneAt, status }
    stats: { syncedDays: 0, lastDate: '', lastSyncAt: 0 }
  }
}

// 兼容旧名字
const createState = createJourney

// 清理过期 buff（顺手调用，避免数组膨胀）
function pruneBuffs(state, now) {
  const t = Number(now) || Date.now()
  state.buffs = (state.buffs || []).filter(function (b) {
    return b && (!b.expiresAt || b.expiresAt > t)
  })
  return state
}

// 结算一条奖励，返回 { state, entry }
function applyReward(state, reward, now) {
  const ts = Number(now) || Date.now()
  if (!reward || !reward.kind) return { state: state, entry: null }

  switch (reward.kind) {
    case C.REWARD_KINDS.BUFF: {
      const b = reward.buff || {}
      if (!b.id) return { state: state, entry: null }
      const durationHours = Number(b.durationHours) || 24
      const expiresAt = ts + durationHours * HOUR
      const buff = {
        id: b.id,
        kind: C.BUFF_KINDS.SPEED,
        label: b.label || b.id,
        percent: Number(b.percent) || 0,
        durationHours: durationHours,
        expiresAt: expiresAt,
        fromTask: reward.fromTask || ''
      }

      pruneBuffs(state, ts)
      // 同一个 buff 还在生效时只续期，不叠加，避免数值爆炸
      const exist = state.buffs.filter(function (x) { return x.id === buff.id })[0]
      if (exist) {
        exist.expiresAt = Math.max(exist.expiresAt || 0, expiresAt)
        exist.percent = Math.max(exist.percent, buff.percent)
      } else {
        state.buffs.push(buff)
      }
      return { state: state, entry: log.buffEntry(buff, ts) }
    }

    case C.REWARD_KINDS.ITEM: {
      const it = reward.item || {}
      if (!it.id) return { state: state, entry: null }
      const count = Number(it.count) || 1
      state.items[it.id] = (Number(state.items[it.id]) || 0) + count

      // 装备也有常驻加成（和队友一样计入 speedPercent）
      state.itemMeta = state.itemMeta || {}
      const prev = state.itemMeta[it.id] || {}
      state.itemMeta[it.id] = {
        name: it.name || it.id,
        icon: it.icon || '',
        percent: Math.max(Number(it.percent) || 0, Number(prev.percent) || 0)
      }

      const pct = Number(it.percent) || 0
      return {
        state: state,
        entry: log.make(
          'buff',
          {
            title: '获得装备 · ' + (it.name || it.id),
            text: '×' + count + (pct ? '（常驻 +' + Math.round(pct * 100) + '%）' : ''),
            meta: { itemId: it.id, count: count, percent: pct }
          },
          ts
        )
      }
    }

    case C.REWARD_KINDS.COMPANION: {
      const c = reward.companion || {}
      if (!c.id) return { state: state, entry: null }
      state.companions[c.id] = {
        id: c.id,
        name: c.name || c.id,
        icon: c.icon || '',
        bonusPercent: Number(c.bonusPercent) || 0,
        note: c.note || '',
        at: ts
      }
      return {
        state: state,
        entry: log.make(
          'system',
          {
            title: '队友加入 · ' + (c.name || c.id),
            text: (c.note || '') + (c.bonusPercent ? '（旅程步数 +' + Math.round(c.bonusPercent * 100) + '%）' : ''),
            meta: { companionId: c.id, bonusPercent: c.bonusPercent || 0 }
          },
          ts
        )
      }
    }

    case C.REWARD_KINDS.LANDMARK: {
      const id = reward.landmarkId
      if (!id) return { state: state, entry: null }
      if (state.landmarks[id]) return { state: state, entry: null }
      state.landmarks[id] = { at: ts }
      return { state: state, entry: null } // 景点日志由调用方补（要拿到 landmark 详情）
    }

    case C.REWARD_KINDS.WEATHER: {
      const w = reward.weather || {}
      if (!w.id) return { state: state, entry: null }
      const res = weatherMod.grant(w.id)
      if (!res.ok || !res.justUnlocked) return { state: state, entry: null }
      return {
        state: state,
        entry: log.make(
          'system',
          {
            title: '解锁天象 · ' + (res.weather.name || w.name || w.id),
            text: '可在旅程画面「天象」处切换。' + (res.weather.desc || ''),
            meta: { weatherId: w.id }
          },
          ts
        )
      }
    }

    default:
      return { state: state, entry: null }
  }
}

// 批量结算
function applyRewards(state, rewards, now, fromTask) {
  const entries = []
  ;(rewards || []).forEach(function (r) {
    const tagged = fromTask && r.kind === C.REWARD_KINDS.BUFF ? Object.assign({}, r, { fromTask: fromTask }) : r
    const res = applyReward(state, tagged, now)
    if (res.entry) entries.push(res.entry)
  })
  return { state: state, entries: entries }
}

// 奖励的可读文案（写日志用）
function describeReward(reward) {
  if (!reward || !reward.kind) return ''
  switch (reward.kind) {
    case C.REWARD_KINDS.BUFF:
      return (reward.buff && reward.buff.label ? reward.buff.label : '限时加成') + ' +' + Math.round((Number(reward.buff && reward.buff.percent) || 0) * 100) + '%'
    case C.REWARD_KINDS.ITEM:
      return (reward.item && (reward.item.name || reward.item.id)) || '物品'
    case C.REWARD_KINDS.COMPANION:
      return '队友 ' + ((reward.companion && reward.companion.name) || '')
    case C.REWARD_KINDS.LANDMARK:
      return '景点 ' + reward.landmarkId
    case C.REWARD_KINDS.WEATHER: {
      const w = reward.weather || {}
      return '天象「' + (w.name || w.id || '') + '」'
    }
    default:
      return ''
  }
}

module.exports = {
  HOUR: HOUR,
  createJourney: createJourney,
  createState: createState,
  pruneBuffs: pruneBuffs,
  applyReward: applyReward,
  applyRewards: applyRewards,
  describeReward: describeReward
}
