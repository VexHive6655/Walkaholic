#!/usr/bin/env node
/* eslint-disable no-console */
// scripts/build-taskmap.js
// 从当前代码导出「全部任务 / 可解锁物 / 可调参数」，生成到仓库外的上一级目录：
//   Walkaholic-任务蓝图.html   单文件交互思维导图（离线可用，支持搜索/展开收起）
//   Walkaholic-任务蓝图.md     文本清单版
//   Walkaholic-任务蓝图.json   机器可读数据（便于脚本二次处理）
// 调整数据后重跑：node scripts/build-taskmap.js
const fs = require('fs')
const path = require('path')

const ROOT = path.resolve(__dirname, '..')
const OUT = path.resolve(ROOT, '..')
const J = (f) => require(path.join(ROOT, 'miniprogram', 'journey', f))

const themes = J('themes')
const tasksMod = J('tasks')
const roster = J('roster')
const spots = J('spots')
const daily = J('daily')
const trialsMod = J('trials')
const spectrum = J('spectrum')
const cosmetics = J('cosmetics')
const weather = J('weather')
const distances = J('distances')
const constants = J('constants')
const engine = J('engine')
const fieldNotes = J('field-notes')
const citiesMod = J('cities')

const catalog = require(path.join(ROOT, 'cloudfunctions', 'commissions', 'catalog.json'))
const rulesSrc = fs.readFileSync(path.join(ROOT, 'cloudfunctions', 'commissions', 'rules.js'), 'utf8')
const prices = (new Function('return ' + rulesSrc.match(/const prices = (\{[^\n]*\})/)[1]))()
const notesSrc = fs.readFileSync(path.join(ROOT, 'miniprogram', 'journey', 'field-notes.js'), 'utf8')
const FIELD_LIMIT = Number((notesSrc.match(/const LIMIT = (\d+)/) || [])[1]) || 3

const THEME_IDS = constants.THEME_IDS
const KIND = { companion: '同伴', item: '装备', story: '支线故事', weather: '天象' }
const fmt = (n) => Number(n || 0).toLocaleString('en-US')
const pct = (n) => Math.round((Number(n) || 0) * 100) + '%'

const nameMap = {}
THEME_IDS.forEach(function (id) {
  const b = roster.build(id)
  b.companions.forEach(function (c) { nameMap[c.id] = c.name })
  b.items.forEach(function (i) { nameMap[i.id] = i.name })
})

function rewardText(r) {
  if (!r) return ''
  if (r.kind === 'companion' && r.companion) {
    return '同伴「' + r.companion.name + '」 +' + pct(r.companion.bonusPercent)
  }
  if (r.kind === 'item' && r.item) {
    return '装备「' + r.item.name + '」 +' + pct(r.item.percent)
  }
  if (r.kind === 'weather' && r.weather) return '天象「' + (r.weather.name || r.weather.id) + '」'
  if (r.kind === 'landmark') return '景点 ' + (r.landmarkId || '')
  if (r.kind === 'buff' && r.buff) return '加成 ' + (r.buff.label || '')
  return r.kind
}

function condText(c) {
  try { return daily.condText(c) } catch (e) { return '' }
}

/* ------------------------------ 数据导出 ------------------------------ */

const questsAll = tasksMod.TASKS.map(function (t) {
  return {
    id: t.id,
    themeId: t.themeId,
    title: t.title,
    subtitle: t.subtitle || t.spot || '',
    spot: t.spot || '',
    window: t.window ? (t.window.from + '–' + t.window.to) : '全天',
    stepsToday: (t.requires && t.requires.stepsToday) || 0,
    oneShot: !!t.oneShot,
    photoHint: (t.photo && t.photo.hint) || '',
    rewards: (t.rewards || []).map(rewardText)
  }
})

const worlds = THEME_IDS.map(function (id) {
  const meta = themes.META[id]
  const rb = roster.build(id)
  const nodes = themes.nodes(id).map(function (n) {
    return { day: n.day, name: n.name, requireSteps: engine.requireStepsFor(n.day) }
  })
  const landmarks = themes.landmarks(id).map(function (l) { return { index: l.index, id: l.id, name: l.name } })
  const heroSpots = spots.list(id).map(function (s) {
    return {
      id: s.id, index: s.index, name: s.name, day: s.day, hasTask: s.hasTask,
      task: s.task ? {
        id: s.task.id, title: s.task.title, desc: s.task.desc,
        durationMin: s.task.durationMin,
        photoRequired: !!(s.task.photo && s.task.photo.required),
        hint: (s.task.photo && s.task.photo.hint) || ''
      } : null
    }
  })
  const library = daily.LIB[id] || { positive: [], intro: {}, crisis: [] }
  const dailyOut = {
    name: library.name,
    positive: library.positive.map(function (p) {
      return { id: p.id, title: p.title, reward: p.reward, cond: condText(p.cond), desc: p.desc }
    }),
    intro: Object.keys(library.intro).map(function (k) {
      const v = library.intro[k]
      return { id: k, name: nameMap[k] || k, title: v.title, reward: v.reward, cond: condText(v.cond), desc: v.desc }
    }),
    crisis: (library.crisis || []).map(function (c) {
      return { id: c.id, title: c.title, penalty: c.penalty, cond: condText(c.cond), desc: c.desc }
    })
  }
  const chains = Object.keys(catalog).filter(function (k) { return catalog[k].world === id }).map(function (k) {
    return { id: k, kind: catalog[k].kind, stages: prices[catalog[k].kind] || [], total: (prices[catalog[k].kind] || []).length }
  })
  return {
    id: id, meta: meta,
    nodes: nodes,
    landmarks: landmarks,
    heroSpots: heroSpots,
    quests: questsAll.filter(function (q) { return q.themeId === id }),
    companions: rb.companions.map(function (c) {
      return { id: c.id, name: c.name, icon: c.icon, bonusPercent: c.bonusPercent, fromTask: c.fromTask }
    }),
    items: rb.items.map(function (i) {
      return { id: i.id, name: i.name, icon: i.icon, percent: i.percent, fromTask: i.fromTask }
    }),
    daily: dailyOut,
    commissions: chains
  }
})

const colors = spectrum.SPECTRUM_12.map(function (c) {
  let gateText = ''
  try { gateText = spectrum.gateText(c) } catch (e) {}
  return {
    id: c.id, month: c.month, name: c.name, fullName: c.fullName, hex: c.hex,
    minSteps: (c.gate && c.gate.minSteps) || 0, gateText: gateText, prompt: c.prompt || ''
  }
})

const trialList = trialsMod.TRIALS.map(function (t) {
  return {
    id: t.id, month: t.month, colorId: t.colorId,
    colorName: (spectrum.byId(t.colorId) || {}).name || '',
    name: t.name, steps: t.steps, place: t.place || '', goal: t.goal || ''
  }
})

const weathers = weather.WEATHERS.map(function (w) {
  return { id: w.id, name: w.name, type: w.type, extreme: !!w.extreme, themeId: w.themeId, icon: w.icon, desc: w.desc }
})
const weatherChains = Object.keys(weather.CHAINS).map(function (k) {
  const c = weather.CHAINS[k]
  return { id: k, themeId: c.themeId, weatherId: c.weatherId, title: c.title, stages: c.stages || [], prices: prices.weather || [] }
})
const weatherSources = {}
weathers.forEach(function (w) {
  if (w.id === 'clear') { weatherSources[w.id] = ['默认解锁']; return }
  const src = []
  questsAll.forEach(function (q) {
    const def = tasksMod.byId(q.id)
    ;(def.rewards || []).forEach(function (r) {
      if (r.kind === 'weather' && r.weather && r.weather.id === w.id) src.push('支线 ' + q.id + '「' + q.title + '」')
    })
  })
  weatherChains.forEach(function (c) {
    if (c.weatherId === w.id) src.push('委托链 ' + c.id + '（' + c.prices.map(fmt).join(' → ') + ' 行动力）')
  })
  weatherSources[w.id] = src
})

const cloakList = cosmetics.CLOAKS.map(function (c) { return { id: c.id, colorId: c.colorId, name: c.name, hex: c.color } })
const skinList = cosmetics.COMPANION_SKINS.map(function (s) { return { id: s.id, colorId: s.colorId, name: s.name, hex: s.robe } })
const filterList = cosmetics.WEATHER_FILTERS.map(function (w) { return { id: w.id, name: w.name, icon: w.icon } })

const routes = distances.ROUTES.map(function (r) {
  return { id: r.id, cat: r.cat, name: r.name, km: r.km, from: r.from, to: r.to }
})

const stats = [
  ['3', '世界'], ['90', '主线节点'], ['16', '支线任务'], ['31', '委托链'], ['13', '同伴'], ['12', '装备'],
  ['7', '天象'], ['75', '景点图鉴'], ['12', '色彩挑战'], ['12', '色彩试炼'], ['30', '幻化物品'], ['12', '长线里程碑']
]

/* ------------------------------ 构造导图 ------------------------------ */

const L = (t, m, f) => ({ t: t, m: (m || '') + (f ? ' 〔' + f + '〕' : '') })
const G = (t, c, m) => ({ t: t, c: c || [], m: m || '' })

const worldNodes = worlds.map(function (w) {
  const auto = w.heroSpots.filter(function (s) { return !s.hasTask })
  const walk = w.heroSpots.filter(function (s) { return s.hasTask })
  const questsNode = G('支线任务 · ' + w.quests.length + ' 个（拍照打卡，占每日 3 次额度）',
    [L('发放说明', '正式版：拍照纪念章 + 天象/景点/加成；同伴/装备奖励由「旅途委托板」整链完成时结算')].concat(
      w.quests.map(function (q) {
        return L(q.id + ' · ' + q.title,
          '今日步数 ≥ ' + fmt(q.stepsToday) + ' · ' + q.subtitle + ' · 解锁：' + (q.rewards.join(' + ') || '拍照纪念章'))
      })
    ), '共 ' + w.quests.length + ' 个')
  return G('《' + w.meta.name + '》 ' + w.meta.en, [
    G('主线 30 天（每 10,000 步 1 天 · 门槛 (天-1)×10,000）',
      w.nodes.map(function (n) { return L('D' + n.day + ' ' + n.name, '≥ ' + fmt(n.requireSteps) + ' 步') }),
      w.meta.line),
    questsNode,
    G('景点计时打卡 · ' + walk.length + ' 个（走满时长 + 拍照）',
      walk.map(function (s) {
        return L(s.name + '（第 ' + s.day + ' 天到达）',
          '「' + s.task.title + '」· ' + s.task.durationMin + ' 分钟' + (s.task.photoRequired ? ' · 必须拍照' : ''))
      }).concat(auto.map(function (s) { return L(s.name, '第 ' + s.day + ' 天自动解锁（无打卡任务）') })),
      '5 个特色背景景点 = 4 个计时打卡 + 1 个按天自动'),
    G('景点图鉴 · ' + w.landmarks.length + ' 个', w.landmarks.map(function (l) {
      return L(l.index + '. ' + l.name)
    }), '仅 5 个特色景点当前有解锁途径；其余 20 个暂无入口'),
    G('可解锁同伴 · ' + w.companions.length + ' 个', w.companions.map(function (c) {
      return L(c.name, '+' + pct(c.bonusPercent) + ' 步数加成 · 来源：委托链 c-…（设计来源：' + (c.fromTask || '—') + '）')
    })),
    G('可解锁装备 · ' + w.items.length + ' 个', w.items.map(function (i) {
      return L(i.name, '+' + pct(i.percent) + ' 步数加成 · 来源：委托链 i-…（设计来源：' + (i.fromTask || '—') + '）')
    })),
    G('委托链 · ' + w.commissions.length + ' 条', w.commissions.map(function (c) {
      return L(c.id, (KIND[c.kind] || c.kind) + ' · ' + c.stages.map(fmt).join(' → ') + ' 行动力')
    })),
    G('每日任务池 · 正向 ' + w.daily.positive.length + ' / 共鸣 ' + w.daily.intro.length + ' / 危机 ' + w.daily.crisis.length,
      [
        G('正向日常（每天抽 3 个）', w.daily.positive.map(function (p) {
          return L(p.title, '+' + fmt(p.reward) + ' 步 · ' + p.cond)
        })),
        G('简介共鸣（抽 1~2 个，来自已解锁同伴/装备）', w.daily.intro.map(function (p) {
          return L(p.name + ' · ' + p.title, '+' + fmt(p.reward) + ' 步 · ' + p.cond)
        })),
        G('危机事件（25%~35% 概率）', w.daily.crisis.map(function (c) {
          return L(c.title, '未化解扣 ' + fmt(c.penalty) + ' 步 · 条件：' + c.cond + '（可用 1 降级令牌无视条件驱散）')
        }))
      ])
  ])
})

const tree = [
  G('§0 核心规则与数值', [
    L('步数 → 旅程进度', '每 10,000 计入步数（creditSteps）= 1 天节点；30 天 = 300,000 步走完世界；进度只增不减'),
    L('世界切换', '默认《死亡搁浅》；同时只能推进 1 个世界；当前世界未走完（30 天）不能切换到其他世界'),
    L('加成（只放大「计入步数」）', '同伴 +4%~+8% · 装备 +3%~+5% · 限时 buff；合计封顶 +50%'),
    L('每日打卡额度', '3 次/天（北京时间自然日）：支线拍照打卡 + 景点计时打卡 + 色彩挑战照片 三者共用'),
    L('每日任务', '每天 3 个正向日常（世界+日期固定种子）+ 1~2 个已解锁同伴/装备共鸣 + 25%~35% 概率危机'),
    L('旅途委托板', '1 真实步 = 1 行动力；每链每日 1 阶段；每天最多 3 次（跨世界共享）；整链完成 → 同伴/装备/天象入袋（幂等）'),
    L('散步手记', '当日步数 ≥ 3,000 → 自动解锁 1 条手记/天；每世界上限 30 条；不占打卡额度'),
    L('色彩 → 试炼链条', '上传照片 → 每色 9 张点亮 → 解锁该色系色彩试炼（再用行程步数 + 现场照完成）'),
    L('景点（图鉴 25/世界）', '5 个特色背景景点：1 个第 1 天自动解锁 + 4 个计时打卡；其余 20 个图鉴条目当前无解锁入口'),
    L('体验模式 ?demo=1', '内存演示，不写真实存档，不参与云同步')
  ]),

  G('§1 三世界主线（90 个节点）', worldNodes),

  G('§2 旅途委托板（跨世界 · 31 条链）', [
    L('行动力', '1 真实步 = 1 行动力；earned = 按天取最大步数之和（只增不减）'),
    L('每日限额', '每链每日只能推进 1 阶段；每天最多 3 次（所有世界共享，北京时间 0 点刷新）'),
    L('整链完成发放', '同伴 / 装备 / 天象解锁，以云端账本为准、幂等；断网/重装后再开委托板自动补发'),
    L('旧收藏继承', 'progress.state 中已拥有的会自动标记为已完成（legacy），不扣行动力'),
    G('价格表（每阶段成本）', [
      L('装备（3 阶段）', '1,000 → 2,000 → 3,000'),
      L('同伴（4 阶段）', '2,000 → 3,000 → 5,000 → 8,000'),
      L('支线故事（3 阶段）', '1,000 → 2,000 → 3,000'),
      L('天象（3 阶段）', '1,500 → 2,500 → 4,000')
    ]),
    G('按世界列出 31 条链', worlds.map(function (w) {
      return G('《' + w.meta.name + '》 · ' + w.commissions.length + ' 条', w.commissions.map(function (c) {
        return L(c.id, (KIND[c.kind] || c.kind) + ' · ' + c.stages.map(fmt).join(' → ') + ' 行动力')
      }))
    }))
  ]),

  G('§3 每日任务（每世界每天 3+1~2+危机）', [
    L('规则', '3 个正向日常（按 世界+日期 固定 seed）+ 1~2 个已解锁同伴/装备的共鸣 + 25%~35% 概率危机；完成后给固定步数'),
    L('危机结算', '未化解 → 次日扣步数；条件满足可化解（+200 步）；或用 1 降级令牌直接驱散（+200 步）'),
    L('存储', '只保留最近 7 天（walkaholic_daily_v1）')
  ].concat(worlds.map(function (w) {
    return G('《' + w.meta.name + '》每日池（正向 ' + w.daily.positive.length + ' / 共鸣 ' + w.daily.intro.length + ' / 危机 ' + w.daily.crisis.length + '）', [
      G('正向日常（每天抽 3 个）', w.daily.positive.map(function (p) {
        return L(p.title, '+' + fmt(p.reward) + ' 步 · ' + p.cond)
      })),
      G('简介共鸣（抽 1~2 个）', w.daily.intro.map(function (p) {
        return L(p.name + ' · ' + p.title, '+' + fmt(p.reward) + ' 步 · ' + p.cond)
      })),
      G('危机事件（25%~35% 概率）', w.daily.crisis.map(function (c) {
        return L(c.title, '未化解扣 ' + fmt(c.penalty) + ' 步 · 条件：' + c.cond)
      }))
    ])
  }))),

  G('§4 色彩挑战（12 色 × 9 张）', [
    L('规则', '每月 1 个主题色；每色需 9 张照片点亮（每轮上限 12 张）；上传占每日 3 次打卡额度'),
    L('门槛', '上传该色系照片需「当日步数」达到门槛（gate），未达标可降级打卡但不计入条件'),
    L('3 / 6 / 9 张解锁', '3 张 → 该色斗篷；6 张 → 该色天气滤镜 + 1 降级令牌；9 张 → 该色同伴皮肤 + 1 降级令牌，并点亮色系 → 解锁对应试炼'),
    G('12 色表', colors.map(function (c) {
      return L(c.month + '月 · ' + c.fullName, '每日步数门槛 ≥ ' + fmt(c.minSteps) + ' 步 · 收集 9 张')
    }))
  ]),

  G('§5 色彩试炼（12 个）', [
    L('解锁条件', '先点亮对应色系（9 张照片）'),
    L('完成条件', '行程/当日步数 ≥ 试炼要求 + 现场拍照 1 张；无地理围栏、不限时'),
    L('记录', '每个试炼每年只能完成一次（按年记录）'),
    G('12 个试炼', trialList.map(function (t) {
      return L(t.month + '月 · ' + t.name + '（' + t.colorName + '）', '≥ ' + fmt(t.steps) + ' 步 · ' + t.place)
    }))
  ]),

  G('§6 天象（天气 · 共 ' + weathers.length + ' 种）', [
    L('用法', '每世界可装配 1 个天象；不装配 =「本境天象」（用场景自带天气）'),
    G('天象列表与获取方式', weathers.map(function (w) {
      return L(w.name + (w.extreme ? '（极端）' : ''), '来源：' + (weatherSources[w.id] || []).join('；') + ' · ' + w.desc)
    })),
    G('天象任务链（委托板 · 3 条）', weatherChains.map(function (c) {
      return L(c.title + '（' + c.id + '）', c.stages.join(' → ') + ' · ' + c.prices.map(fmt).join(' → ') + ' 行动力')
    }))
  ]),

  G('§7 幻化与滤镜（30 件）', [
    L('斗篷 · ' + cloakList.length + ' 件', '来源：色彩挑战每色 3 张解锁'),
    L('同伴皮肤 · ' + skinList.length + ' 件', '来源：色彩挑战每色 9 张解锁'),
    L('天气滤镜 · ' + filterList.length + ' 个', '来源：色彩挑战每色 6 张解锁'),
    L('降级令牌', '每色 6 张 +1、9 张 +1（12 色共 24 个）；用途：每日危机「驱散」无视条件直接化解'),
    G('斗篷清单', cloakList.map(function (c) { return L(c.name) })),
    G('同伴皮肤清单', skinList.map(function (s) { return L(s.name) })),
    G('天气滤镜清单', filterList.map(function (f) { return L((f.icon ? f.icon + ' ' : '') + f.name) }))
  ]),

  G('§8 散步手记', [
    L('解锁', '当日步数 ≥ ' + fmt(fieldNotes.GOAL) + ' 步 → 自动解锁 1 条手记（每天最多 1 条）'),
    L('上限', '每个世界最多 30 条（对应 30 个主线节点）'),
    L('位置', '每日任务页查看；不占打卡额度')
  ]),

  G('§9 世界总结（归档）', [
    L('触发', '走完一个世界（30 天 / 300,000 步）→ 应用回到前台时自动冻结一份世界总结'),
    L('内容', '完成日期、步数统计（总步数/日均/单日最佳）、时间轴、支线完成、景点、色彩/照片、降级令牌消耗等')
  ]),

  G('§10 长线里程碑（12 条，仅展示）', [
    L('用法', '累计步数 × 0.72 米/步 换算距离，对照 12 条长线；不消耗步数、无奖励')
  ].concat([
    G('12 条长线', routes.map(function (r) {
      return L(r.name, fmt(r.km) + ' km · ' + r.from + ' → ' + r.to)
    }))
  ])),

  G('§11 可调整参数表（去哪儿改）', [
    L('步数节点 / 总天数 / 加成上限', 'constants.js → STEPS_PER_NODE = 10,000；TOTAL_NODES = 30；MAX_SPEED_PERCENT = 0.5', 'miniprogram/journey/constants.js'),
    L('主线节点文案 / 25 景点文案', 'docs/source/30-landmarks.tex → 改完重跑 node scripts/parse-tex.js → themes.gen.js', 'docs/source/30-landmarks.tex'),
    L('支线任务（16 个）与奖励 / 今日步数门槛', 'tasks.js → TASKS[].requires.stepsToday、TASKS[].rewards', 'miniprogram/journey/tasks.js'),
    L('每日任务池（正向/共鸣/危机）', 'daily.js → LIB（lotr/death_stranding/xiyouji）；KEEP_DAYS = 7', 'miniprogram/journey/daily.js'),
    L('委托价格与每日上限', 'rules.js → prices（item/companion/story/weather）；每日上限 state.used>=3', 'cloudfunctions/commissions/rules.js'),
    L('委托链目录（31 条）', 'catalog.json（id → world / kind）', 'cloudfunctions/commissions/catalog.json'),
    L('色彩门槛 / 目标张数 / 周期', 'spectrum.js → SPECTRUM_12[].gate.minSteps；TARGET_PHOTOS = 9；MAX_PHOTOS = 12；CYCLE_DAYS = 30', 'miniprogram/journey/spectrum.js'),
    L('色彩 3/6/9 解锁阈值', 'cosmetics.js → sync() 中 count >= 3 / 6 / 9 三个分支', 'miniprogram/journey/cosmetics.js'),
    L('试炼清单与步数要求', 'trials.js → TRIALS[].steps', 'miniprogram/journey/trials.js'),
    L('幻化物品（斗篷/皮肤/滤镜）', 'cosmetics.js → CLOAKS / COMPANION_SKINS / WEATHER_FILTERS', 'miniprogram/journey/cosmetics.js'),
    L('天象与天象链', 'weather.js → WEATHERS / CHAINS', 'miniprogram/journey/weather.js'),
    L('景点计时打卡（天数/时长/照片）', 'spots.js → HERO[].day、task.durationMin、photo.required；DAYS 数组', 'miniprogram/journey/spots.js'),
    L('手记门槛与每日次数', 'field-notes.js → GOAL = 3,000；LIMIT = 3', 'miniprogram/journey/field-notes.js'),
    L('长线距离 / 步幅系数', 'distances.js → STEP_LENGTH_M = 0.72；ROUTES（12 条）', 'miniprogram/journey/distances.js'),
    L('云同步范围（extras）', 'progress-sync.js → extras 仅含 color / trial / cosmetic / archive；weather 未入 extras（换机可能丢失天象解锁）', 'miniprogram/utils/progress-sync.js'),
    L('多城市地点 / 试炼覆盖', 'cities.js → SPOTS（3 城 × 12 地点）、TASK_TITLE / TASK_HINT、TRIALS（0–10）、GROUP_TEXT', 'miniprogram/journey/cities.js'),
    L('观察：景点图鉴 20 个无解锁入口', 'themes.landmarks() 25 个/世界，但只有 spots.HERO（每世界 5 个）会写入 j.landmarks；unlockLandmark() 暂无调用方', 'miniprogram/journey/index.js · spots.js')
  ])
]

// 导出多城市映射（§12）；可调参数表仍保留为最后一个树节点之前的 tuningNode 引用
const tuningNode = tree[tree.length - 1]
const CITY_IDS = citiesMod.list().map(function (c) { return c.id })
const CITY_LABELS = citiesMod.list().map(function (c) { return c.name })
const spotKeys = Object.keys(citiesMod.SPOTS.shenzhen)
tree.push(G('§12 多城市映射（深圳 / 北京 / 重庆）', [
  L('用法', '在「支线任务」「色彩试炼」页顶部手动选择城市（不申请定位）；本地记忆，切城市只换展示地名与导航坐标，不改进度 / 额度'),
  L('数据位置', 'miniprogram/journey/cities.js：SPOTS（3 城 × 12 地点）/ TASK_TITLE / TASK_HINT / TRIALS（试炼 0–10）/ GROUP_TEXT'),
  G('支线地点映射（12 个 key × 3 城）', CITY_IDS.map(function (id, i) {
    return G(CITY_LABELS[i], spotKeys.map(function (k) {
      const s = citiesMod.spotFor(id, k)
      return L(s.name, 'key=' + k + ' · ' + s.lat + ', ' + s.lng)
    }))
  })),
  G('色彩试炼地点映射（id 0–10）', trialList.filter(function (t) { return t.id <= 10 }).map(function (t) {
    const parts = CITY_IDS.map(function (id) {
      const ct = citiesMod.trialFor(id, t.id)
      return (ct && ct.place) || '—'
    })
    return L(t.month + '月 · ' + t.name, parts.join(' ｜ '))
  }))
]))

/* ------------------------------ Markdown ------------------------------ */

const md = []
const P = (s) => md.push(s)
P('# Walkaholic · 任务蓝图（全任务 · 解锁项 · 可调参数）')
P('')
P('> 由 `scripts/build-taskmap.js` 从当前代码导出；**数值以代码为准**。')
P('> 生成时间：2026-12-22')
P('')
P('## 总览')
P('')
P('| 类别 | 数量 |')
P('|---|---|')
stats.forEach(function (s) { P('| ' + s[1] + ' | ' + s[0] + ' |') })
P('')
P('## 核心规则')
P('')
tree[0].c.forEach(function (x) { P('- **' + x.t + '**：' + x.m) })
P('')

P('## 一、三世界主线')
worlds.forEach(function (w) {
  P('')
  P('### 《' + w.meta.name + '》 ' + (w.meta.en || '') + '')
  P('')
  P('> ' + (w.meta.line || ''))
  P('')
  P('#### 主线 30 天节点（每 10,000 步 = 1 天）')
  P('')
  P('| 天 | 门槛（步） | 节点 |')
  P('|---|---|---|')
  w.nodes.forEach(function (n) { P('| D' + n.day + ' | ' + fmt(n.requireSteps) + ' | ' + n.name + ' |') })
  P('')
  P('#### 支线任务（' + w.quests.length + ' 个 · 拍照打卡）')
  P('')
  P('> 正式版：拍照纪念章 + 天象/景点/加成；同伴/装备奖励以「旅途委托板」整链完成为准。')
  P('')
  P('| 任务 | 标题 | 地点 | 今日步数要求 | 奖励 |')
  P('|---|---|---|---|---|')
  w.quests.forEach(function (q) { P('| ' + q.id + ' | ' + q.title + ' | ' + q.subtitle + ' | ≥ ' + fmt(q.stepsToday) + ' | ' + (q.rewards.join(' + ') || '—') + ' |') })
  P('')
  P('#### 景点计时打卡（4 个 · 占每日 3 次额度）')
  P('')
  P('| 景点 | 到达天数 | 任务 | 时长 | 拍照 |')
  P('|---|---|---|---|---|')
  w.heroSpots.filter(function (s) { return s.hasTask }).forEach(function (s) {
    P('| ' + s.name + ' | 第 ' + s.day + ' 天 | ' + s.task.title + ' | ' + s.task.durationMin + ' 分钟 | ' + (s.task.photoRequired ? '必填' : '可选') + ' |')
  })
  P('')
  P('> 另有 ' + w.heroSpots.filter(function (s) { return !s.hasTask }).map(function (s) { return '「' + s.name + '」（第 ' + s.day + ' 天自动解锁）' }).join('、') + ' 无需打卡。')
  P('')
  P('#### 景点图鉴（25 个）')
  P('')
  P(w.landmarks.map(function (l) { return (l.index) + '. ' + l.name }).join(' · '))
  P('')
  P('#### 可解锁同伴（' + w.companions.length + '）')
  P('')
  P('| 同伴 | 加成 | 设计来源支线 |')
  P('|---|---|---|')
  w.companions.forEach(function (c) { P('| ' + c.name + ' | +' + pct(c.bonusPercent) + ' | ' + (c.fromTask || '—') + ' |') })
  P('')
  P('#### 可解锁装备（' + w.items.length + '）')
  P('')
  P('| 装备 | 加成 | 设计来源支线 |')
  P('|---|---|---|')
  w.items.forEach(function (i) { P('| ' + i.name + ' | +' + pct(i.percent) + ' | ' + (i.fromTask || '—') + ' |') })
  P('')
  P('#### 委托链（' + w.commissions.length + ' 条）')
  P('')
  P('| 链 ID | 类型 | 阶段价格（行动力） |')
  P('|---|---|---|')
  w.commissions.forEach(function (c) { P('| ' + c.id + ' | ' + (KIND[c.kind] || c.kind) + ' | ' + c.stages.map(fmt).join(' → ') + ' |') })
})

P('')
P('## 二、旅途委托板')
P('')
P('- 1 真实步 = 1 行动力（earned = 按天取最大步数之和，只增不减）')
P('- 每链每日 1 阶段；每天最多 3 次（所有世界共享，北京时间 0 点刷新）')
P('- 整链完成 → 对应 同伴 / 装备 / 天象 解锁（以云端账本为准，幂等）')
P('- 旧收藏（progress.state 已拥有）自动标为完成，不扣行动力')
P('')
P('| 类型 | 阶段数 | 价格（行动力/阶段） |')
P('|---|---|---|')
P('| 装备 item | 3 | 1,000 → 2,000 → 3,000 |')
P('| 同伴 companion | 4 | 2,000 → 3,000 → 5,000 → 8,000 |')
P('| 支线故事 story | 3 | 1,000 → 2,000 → 3,000 |')
P('| 天象 weather | 3 | 1,500 → 2,500 → 4,000 |')
P('')
P('> 全部 31 条链见各世界小节「委托链」表与 JSON。')
P('')

P('## 三、每日任务')
P('')
P('- 每天 3 个正向日常（按 世界+日期 固定种子，跨设备一致）+ 1~2 个已解锁同伴/装备的简介共鸣 + 25%~35% 概率危机')
P('- 完成给固定步数；未化解危机次日扣步数；条件满足可化解（+200 步），或用 1 降级令牌直接驱散')
P('- 只保留最近 7 天')
worlds.forEach(function (w) {
  P('')
  P('### 《' + w.meta.name + '》每日池')
  P('')
  P('**正向日常（每天抽 3 个）**')
  P('')
  P('| 标题 | 奖励步数 | 条件 |')
  P('|---|---|---|')
  w.daily.positive.forEach(function (p) { P('| ' + p.title + ' | +' + fmt(p.reward) + ' | ' + p.cond + ' |') })
  P('')
  P('**简介共鸣（抽 1~2 个）**')
  P('')
  P('| 对象 | 标题 | 奖励步数 | 条件 |')
  P('|---|---|---|---|')
  w.daily.intro.forEach(function (p) { P('| ' + p.name + ' | ' + p.title + ' | +' + fmt(p.reward) + ' | ' + p.cond + ' |') })
  P('')
  P('**危机事件（25%~35% 概率）**')
  P('')
  P('| 标题 | 未化解扣步 | 化解条件 |')
  P('|---|---|---|')
  w.daily.crisis.forEach(function (c) { P('| ' + c.title + ' | -' + fmt(c.penalty) + ' | ' + c.cond + ' |') })
})

P('')
P('## 四、色彩挑战')
P('')
P('- 每月 1 个主题色；每色 9 张照片点亮（每轮最多 12 张）；上传占每日 3 次打卡额度')
P('- 上传需当日步数 ≥ 该色系门槛；未达标可降级打卡（不计入条件）')
P('- 3 张 → 该色斗篷；6 张 → 该色天气滤镜 + 1 降级令牌；9 张 → 该色同伴皮肤 + 1 降级令牌，并点亮色系 → 解锁对应色彩试炼')
P('')
P('| 月 | 色系 | 每日步数门槛 | 提示 |')
P('|---|---|---|---|')
colors.forEach(function (c) { P('| ' + c.month + ' | ' + c.fullName + ' | ≥ ' + fmt(c.minSteps) + ' | ' + (c.prompt || '') + ' |') })
P('')
P('## 五、色彩试炼（12 个）')
P('')
P('- 解锁：先点亮对应色系（9 张照片）')
P('- 完成：行程/当日步数 ≥ 试炼要求 + 现场拍照 1 张；不限时、无地理围栏')
P('- 记录：每个试炼每年一次')
P('')
P('| 月 | 试炼 | 对应色系 | 步数要求 | 地点 |')
P('|---|---|---|---|---|')
trialList.forEach(function (t) { P('| ' + t.month + ' | ' + t.name + ' | ' + t.colorName + ' | ≥ ' + fmt(t.steps) + ' | ' + (t.place || '') + ' |') })
P('')
P('## 六、天象（7 种）')
P('')
P('| 天象 | 类型 | 获取方式 |')
P('|---|---|---|')
weathers.forEach(function (w) { P('| ' + w.name + ' | ' + (w.extreme ? '极端' : (w.id === 'clear' ? '默认' : '普通')) + ' | ' + ((weatherSources[w.id] || []).join('；') || '—') + ' |') })
P('')
P('**天象任务链（委托板）**')
P('')
P('| 链 | 标题 | 阶段 | 价格 |')
P('|---|---|---|---|')
weatherChains.forEach(function (c) { P('| ' + c.id + ' | ' + c.title + ' | ' + c.stages.join(' → ') + ' | ' + c.prices.map(fmt).join(' → ') + ' |') })
P('')
P('## 七、幻化与滤镜（30 件）')
P('')
P('- 斗篷 12 件（每色 3 张）、同伴皮肤 12 件（每色 9 张）、天气滤镜 6 个（每色 6 张）')
P('- 降级令牌：每色 6 张 +1、9 张 +1（共 24 个）；用途：每日危机「驱散」')
P('')
P('- 斗篷：' + cloakList.map(function (c) { return c.name }).join('、'))
P('- 同伴皮肤：' + skinList.map(function (s) { return s.name }).join('、'))
P('- 天气滤镜：' + filterList.map(function (f) { return f.name }).join('、'))
P('')
P('## 八、散步手记 / 世界总结 / 长线里程碑')
P('')
P('- **散步手记**：当日步数 ≥ ' + fmt(fieldNotes.GOAL) + ' 步 → 自动解锁 1 条/天；每世界最多 30 条；不占打卡额度')
P('- **世界总结**：走完一个世界（30 天 / 300,000 步）后自动归档（步数统计、时间轴、支线、景点、色彩/照片等）')
P('- **长线里程碑**：累计步数 × 0.72 米/步 对照 12 条长线（仅展示，无奖励、不消耗步数）')
P('')
P('| 长线 | 类别 | 距离 (km) | 起点 → 终点 |')
P('|---|---|---|---|')
routes.forEach(function (r) { P('| ' + r.name + ' | ' + r.cat + ' | ' + fmt(r.km) + ' | ' + r.from + ' → ' + r.to + ' |') })
P('')
P('## 九、多城市映射（深圳 / 北京 / 重庆）')
P('')
P('- 在「支线任务」「色彩试炼」页顶部手动选择城市（不申请定位），本地记忆；切城市只换展示地名与导航坐标，不改进度 / 额度。')
P('- 数据：`miniprogram/journey/cities.js`；深圳沿用 `tasks.SPOTS`，北京 / 重庆坐标为人工近似值，可在此校准。')
P('')
P('| 支线地点 key | 深圳 | 北京 | 重庆 |')
P('|---|---|---|---|')
spotKeys.forEach(function (k) {
  P('| ' + k + ' | ' + CITY_IDS.map(function (id) {
    const s = citiesMod.spotFor(id, k)
    return s ? (s.name + ' (' + s.lat + ', ' + s.lng + ')') : '—'
  }).join(' | ') + ' |')
})
P('')
P('| 试炼 | 深圳 | 北京 | 重庆 |')
P('|---|---|---|---|')
trialList.filter(function (t) { return t.id <= 10 }).forEach(function (t) {
  const orig = trialsMod.TRIALS.filter(function (x) { return x.id === t.id })[0]
  P('| ' + t.id + ' · ' + t.name + ' | ' + CITY_IDS.map(function (id) {
    const ct = citiesMod.trialFor(id, t.id)
    return (ct && ct.place) || (orig && orig.place) || '—'
  }).join(' | ') + ' |')
})
P('')
P('## 十、可调整参数表')
P('')
P('| 想调什么 | 当前值 / 位置 | 文件 |')
P('|---|---|---|')
tuningNode.c.forEach(function (x) { P('| ' + x.t + ' | ' + x.m + ' | — |') })
P('')
P('> 生成脚本：`Walkaholic-next/scripts/build-taskmap.js`（`node scripts/build-taskmap.js`）')

const mdText = md.join('\n')

/* ------------------------------ JSON ------------------------------ */

const data = {
  generatedAt: '2026-12-22',
  constants: {
    STEPS_PER_NODE: constants.STEPS_PER_NODE,
    TOTAL_NODES: constants.TOTAL_NODES,
    JOURNEY_TOTAL_STEPS: constants.JOURNEY_TOTAL_STEPS,
    MAX_SPEED_PERCENT: constants.MAX_SPEED_PERCENT,
    DAILY_CHECKIN_LIMIT: FIELD_LIMIT,
    FIELD_NOTE_GOAL: fieldNotes.GOAL,
    COMMISSION_PRICES: prices,
    COMMISSION_DAILY_LIMIT: 3
  },
  stats: stats,
  worlds: worlds,
  colors: colors,
  trials: trialList,
  weathers: weathers,
  weatherChains: weatherChains,
  cloaks: cloakList,
  companionSkins: skinList,
  weatherFilters: filterList,
  routes: routes,
  tree: tree
}
const jsonText = JSON.stringify(data, null, 2)

/* ------------------------------ HTML ------------------------------ */

const css = `
:root{--bg:#f6f2e8;--panel:#fffdf7;--ink:#24201a;--muted:#7c7161;--line:#ded4bf;--accent:#0f766e}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--ink);font:14px/1.6 "Segoe UI","Microsoft YaHei",system-ui,sans-serif}
.wrap{max-width:1180px;margin:0 auto;padding:0 22px}
header{padding:26px 0 6px}
h1{font-size:22px;margin:0;letter-spacing:.5px}
header .sub{color:var(--muted);margin:4px 0 0;font-size:13px}
.stats{display:flex;flex-wrap:wrap;gap:8px;margin:14px 0 0}
.stat{background:var(--panel);border:1px solid var(--line);border-radius:10px;padding:7px 11px;font-size:12.5px;color:#4a4135;box-shadow:0 1px 0 #ece4d3}
.stat b{font-size:15px;color:#12100d;margin-right:4px}
.toolbar{position:sticky;top:0;z-index:5;background:rgba(246,242,232,.94);border-bottom:1px solid var(--line);padding:10px 0;margin:10px 0 0;display:flex;gap:8px;flex-wrap:wrap;align-items:center}
.toolbar .hint{color:var(--muted);font-size:12px;margin-left:auto}
input[type=search]{flex:1 1 260px;min-width:200px;padding:8px 12px;border:1px solid var(--line);border-radius:8px;font:inherit;background:var(--panel);color:var(--ink);outline:none}
input[type=search]:focus{border-color:#93b8b0;box-shadow:0 0 0 3px rgba(15,118,110,.12)}
button{padding:8px 12px;border:1px solid var(--line);border-radius:8px;background:var(--panel);color:var(--ink);font:inherit;cursor:pointer}
button:hover{background:#fff}
main{padding:4px 0 64px}
details.node{margin:1px 0}
details.node > summary{display:flex;align-items:baseline;gap:8px;padding:4px 6px;border-radius:7px;cursor:pointer;list-style:none}
details.node > summary::-webkit-details-marker{display:none}
details.node > summary::before{content:'▸';color:#b3a68f;font-size:12px;flex:none}
details.node[open] > summary::before{content:'▾'}
details.node > summary:hover{background:#efe8da}
details.sec{background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:4px 10px 8px;margin:12px 0;box-shadow:0 1px 0 #ece4d3}
details.sec > summary{padding:8px 6px;border-left:4px solid var(--accent);padding-left:10px}
details.sec > summary .n-t{font-size:15px;font-weight:750}
.n-t{font-weight:650}
details.sec .n-t{font-weight:700}
.n-m{color:var(--muted);font-weight:400;font-size:12.5px}
.n-c{flex:none;font-size:11.5px;color:#8a7f6d;background:#efe8da;border-radius:99px;padding:1px 8px;margin-left:auto}
.kids{margin-left:12px;padding-left:14px;border-left:2px solid #ddd3bf}
.leaf{display:flex;gap:8px;align-items:baseline;padding:3px 6px;border-radius:6px}
.leaf:hover{background:#f2ecdd}
.leaf::before{content:'•';color:#b9ac94;flex:none}
.leaf .n-t{font-weight:500;white-space:normal}
.leaf .n-m{white-space:normal}
mark{background:#ffe08a;color:inherit;border-radius:2px;padding:0 1px}
footer{color:var(--muted);font-size:12px;padding:18px 0 30px;border-top:1px solid var(--line);margin-top:10px}
@media(max-width:700px){.wrap{padding:0 12px}header{padding-top:16px}.n-m{display:block}}
@media print{.toolbar{display:none}details{display:block}details>summary::before{display:none}}
`

const html = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Walkaholic · 任务蓝图</title>
<style>${css}</style>
</head>
<body>
<div class="wrap">
<header>
  <h1>Walkaholic · 任务蓝图</h1>
  <div class="sub">全部任务 · 解锁链 · 可调参数 ｜ 从当前代码自动导出（2026-12-22）</div>
  <div class="stats" id="stats"></div>
</header>
<div class="toolbar">
  <input id="search" type="search" placeholder="搜索：任务 / 物品 / 同伴 / 节点 / 步数…" autocomplete="off">
  <button id="expandAll" type="button">全部展开</button>
  <button id="collapseAll" type="button">全部收起</button>
  <span class="hint">点 ▸ 展开分支 · 再次点击收起</span>
</div>
<main id="tree"></main>
<footer>数据来源：<code>miniprogram/journey/*.js</code>、<code>cloudfunctions/commissions/*</code>。调完整理好的数值后，在 <code>Walkaholic-next</code> 下重跑 <code>node scripts/build-taskmap.js</code> 即可重新生成本页。</footer>
</div>
<script>
const DATA = ${JSON.stringify({ stats: stats, tree: tree }).replace(/</g, '\\u003c')};
const doc = document;
const statsEl = doc.getElementById('stats');
const treeEl = doc.getElementById('tree');
const searchEl = doc.getElementById('search');
const palette = ['#b45309','#0f766e','#1d4ed8','#7c3aed','#c2410c','#0891b2','#be185d','#4d7c0f','#a16207','#4b5563','#6d28d9','#0369a1'];

DATA.stats.forEach(function (s) {
  const d = doc.createElement('span');
  d.className = 'stat';
  d.innerHTML = '<b>' + esc(s[0]) + '</b>' + esc(s[1]);
  statsEl.appendChild(d);
});

function esc(t) {
  return String(t == null ? '' : t).replace(/[&<>"]/g, function (c) {
    return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];
  });
}
function hl(text, term) {
  const s = esc(text == null ? '' : text);
  if (!term) return s;
  const re = new RegExp(term.replace(/[.*+?^\${}()|[\\]\\\\]/g, '\\\\$&'), 'ig');
  return s.replace(re, function (m) { return '<mark>' + m + '</mark>'; });
}
function nodeHit(n, q) {
  if (!q) return true;
  if (((n.t || '') + ' ' + (n.m || '')).toLowerCase().indexOf(q) >= 0) return true;
  return (n.c || []).some(function (ch) { return nodeHit(ch, q) });
}
function build(n, depth, q, accent) {
  if (q && !nodeHit(n, q)) return null;
  if (n.c && n.c.length) {
    const d = doc.createElement('details');
    d.className = 'node' + (depth === 0 ? ' sec' : '');
    d.open = q ? true : depth === 0;
    const s = doc.createElement('summary');
    if (depth === 0) s.style.borderLeftColor = accent;
    s.innerHTML = '<span class="n-t">' + hl(n.t, q) + '</span>' +
      (n.m ? '<span class="n-m">' + hl(n.m, q) + '</span>' : '') +
      '<span class="n-c">' + n.c.length + '</span>';
    const box = doc.createElement('div');
    box.className = 'kids';
    n.c.forEach(function (ch) {
      const el = build(ch, depth + 1, q, accent);
      if (el) box.appendChild(el);
    });
    d.appendChild(s);
    d.appendChild(box);
    return d;
  }
  const div = doc.createElement('div');
  div.className = 'leaf';
  div.innerHTML = '<span class="n-t">' + hl(n.t, q) + '</span>' +
    (n.m ? '<span class="n-m">' + hl(n.m, q) + '</span>' : '');
  return div;
}
function render() {
  const q = searchEl.value.trim().toLowerCase();
  treeEl.innerHTML = '';
  DATA.tree.forEach(function (n, i) {
    const el = build(n, 0, q, palette[i % palette.length]);
    if (el) treeEl.appendChild(el);
  });
}
searchEl.addEventListener('input', render);
doc.getElementById('expandAll').addEventListener('click', function () {
  doc.querySelectorAll('details').forEach(function (d) { d.open = true; });
});
doc.getElementById('collapseAll').addEventListener('click', function () {
  doc.querySelectorAll('details').forEach(function (d) { d.open = false; });
});
render();
</script>
</body>
</html>
`

fs.writeFileSync(path.join(OUT, 'Walkaholic-任务蓝图.md'), mdText)
fs.writeFileSync(path.join(OUT, 'Walkaholic-任务蓝图.json'), jsonText)
fs.writeFileSync(path.join(OUT, 'Walkaholic-任务蓝图.html'), html)

console.log('written:')
console.log(' - ' + path.join(OUT, 'Walkaholic-任务蓝图.html'))
console.log(' - ' + path.join(OUT, 'Walkaholic-任务蓝图.md'))
console.log(' - ' + path.join(OUT, 'Walkaholic-任务蓝图.json'))
console.log('worlds=' + worlds.length + ' nodes=' + worlds.reduce(function (a, w) { return a + w.nodes.length }, 0) +
  ' quests=' + questsAll.length + ' commissions=' + Object.keys(catalog).length +
  ' colors=' + colors.length + ' trials=' + trialList.length + ' weathers=' + weathers.length)
