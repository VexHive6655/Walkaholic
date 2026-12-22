// journey/index.js —— 对外唯一入口（门面）
//
// v2 模型：三部作品是**三个独立的 30 天任务**，各自有进度、物品、队友、景点、任务完成记录。
//   root = { version:2, active:'death_stranding', journeys:{ death_stranding:{…}, lotr:{…}, xiyouji:{…} } }
// 同一时间只有一个 active 任务在走；走完 30 天才能选下一个。
//
// 页面只 require 这个文件：
//   journey.snapshot()                 当前任务的进度快照
//   journey.syncSteps(todaySteps)      同步今日步数 -> 推进节点 -> 写剧情日志
//   journey.completeTask(id, ctx)      完成深圳拍摄/打卡任务 -> 发奖励
//   journey.listJourneys()             三个任务的状态（进行中/已完成/未开始）
//   journey.selectJourney(id)          选任务（当前任务没走完会被拒绝）
const C = require('./constants')
const engine = require('./engine')
const themes = require('./themes')
const rewards = require('./rewards')
const log = require('./log')
const store = require('./store')
const tasksMod = require('./tasks')
const cities = require('./cities')
const spots = require('./spots')
const walk = require('./walk')
const notes = require('./field-notes')
const weatherMod = require('./weather')

/* ---------------------------- 小工具 ---------------------------- */

function pad(n) {
  return n < 10 ? '0' + n : '' + n
}

function todayStr(now) {
  const d = new Date(Number(now) || Date.now())
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate())
}

/* ---------------------------- 根状态 ---------------------------- */

function createRoot(now) {
  const t = Number(now) || Date.now()
  const journeys = {}
  C.THEME_IDS.forEach(function (id) {
    journeys[id] = rewards.createJourney(id, t)
  })
  return {
    version: C.JOURNEY_STATE_VERSION,
    active: themes.DEFAULT_THEME,
    journeys: journeys,
    createdAt: t
  }
}

// v1（单条旅程 + themeId）原地迁移成 v2（三条独立旅程）
function migrate(raw, now) {
  if (!raw || typeof raw !== 'object') return null
  const themeId = themes.exists(raw.themeId) ? raw.themeId : themes.DEFAULT_THEME
  const journeys = {}
  C.THEME_IDS.forEach(function (id) {
    if (id === themeId) {
      journeys[id] = Object.assign(rewards.createJourney(id, raw.startedAt), raw, {
        themeId: id,
        completedAt: raw.completedAt || 0,
        bootstrapped: true
      })
    } else {
      journeys[id] = rewards.createJourney(id, now)
    }
  })
  return {
    version: C.JOURNEY_STATE_VERSION,
    active: themeId,
    journeys: journeys,
    createdAt: raw.startedAt || now
  }
}

function loadRoot(now) {
  const t = Number(now) || Date.now()
  const raw = store.loadState()
  if (raw && raw.version === C.JOURNEY_STATE_VERSION && raw.journeys) return raw

  const root = migrate(raw, t) || createRoot(t)
  store.saveState(root)
  return root
}

const ITEM_CATALOG = {}
;(tasksMod.TASKS || []).forEach(function (task) {
  ;(task.rewards || []).forEach(function (r) {
    if (r.kind === C.REWARD_KINDS.ITEM && r.item && r.item.id && !ITEM_CATALOG[r.item.id]) {
      ITEM_CATALOG[r.item.id] = {
        name: r.item.name || r.item.id,
        icon: r.item.icon || '',
        percent: Number(r.item.percent) || 0
      }
    }
  })
})

function hydrateItemMeta(j) {
  if (!j || !j.items) return j
  j.itemMeta = j.itemMeta || {}
  Object.keys(j.items).forEach(function (id) {
    if (!(Number(j.items[id]) > 0)) return
    const def = ITEM_CATALOG[id]
    if (!def) return
    const prev = j.itemMeta[id] || {}
    if (!prev.name || !prev.icon || !(Number(prev.percent) > 0)) {
      j.itemMeta[id] = {
        name: prev.name || def.name,
        icon: prev.icon || def.icon,
        percent: Math.max(Number(prev.percent) || 0, def.percent)
      }
    }
  })
  return j
}

function resolveLeadCompanion(j) {
  const comps = (j && j.companions) || {}
  const benched = (j && j.benched) || {}
  if (j && j.leadCompanion && comps[j.leadCompanion] && !benched[j.leadCompanion]) {
    return j.leadCompanion
  }
  const ids = Object.keys(comps)
  for (let i = 0; i < ids.length; i++) {
    if (!benched[ids[i]]) return ids[i]
  }
  return ''
}

function activeJourney(root) {
  if (!root.journeys[root.active]) {
    root.active = C.THEME_IDS[0]
    root.journeys[root.active] = rewards.createJourney(root.active, Date.now())
  }
  return hydrateItemMeta(root.journeys[root.active])
}

function save(root) {
  store.saveState(root)
  return root
}

function commit(root, entries) {
  save(root)
  if (entries && entries.length) {
    store.saveLog(log.append(store.loadLog(), entries, C.LOG_MAX))
  }
  return root
}

/* ---------------------------- 任务（三部作品） ---------------------------- */

function listJourneys(root) {
  return C.THEME_IDS.map(function (id) {
    const j = root.journeys[id]
    const p = engine.progressOf(j.creditSteps)
    const done = !!j.completedAt || p.completed
    const started = (Number(j.creditSteps) || 0) > 0
    const node = themes.nodes(id)[p.day - 1] || null

    return {
      id: id,
      name: themes.META[id].name,
      en: themes.META[id].en,
      color: themes.META[id].color,
      line: themes.META[id].line,
      day: p.day,
      percent: p.journeyPercent,
      creditSteps: Number(j.creditSteps) || 0,
      nodeName: node ? node.name : '',
      isActive: id === root.active,
      completed: done,
      completedAt: j.completedAt || 0,
      started: started,
      // active=正在走 / done=已完成 / idle=没开始 / paused=走过但停着（只在迁移数据里出现）
      status: done ? 'done' : (id === root.active ? 'active' : (started ? 'paused' : 'idle'))
    }
  })
}

function selectJourney(themeId, now) {
  const t = Number(now) || Date.now()
  if (!themes.exists(themeId)) return { ok: false, reason: '任务不存在：' + themeId }

  const root = loadRoot(t)
  if (root.active === themeId) return { ok: true, unchanged: true, snapshot: snapshot(t) }

  const cur = activeJourney(root)
  const curP = engine.progressOf(cur.creditSteps)
  const curDone = !!cur.completedAt || curP.completed
  const curStarted = (Number(cur.creditSteps) || 0) > 0

  // 规则：正在走的任务没走完，不能开新任务
  if (curStarted && !curDone) {
    return {
      ok: false,
      reason: '《' + themes.META[root.active].name + '》还没走完（第 ' + curP.day + ' / 30 天）'
    }
  }

  root.active = themeId
  const j = activeJourney(root)
  let entries = []
  if (!j.bootstrapped) entries = day1Entry(root, j, t)

  save(root)
  if (entries.length) store.saveLog(log.append(store.loadLog(), entries, C.LOG_MAX))

  return { ok: true, snapshot: snapshot(t) }
}

// 重开某个任务（清空该任务的进度，其它任务不受影响）
function restartJourney(themeId, now) {
  const t = Number(now) || Date.now()
  if (!themes.exists(themeId)) return { ok: false, reason: '任务不存在' }
  const root = loadRoot(t)
  root.journeys[themeId] = rewards.createJourney(themeId, t)
  root.active = themeId
  save(root)
  return { ok: true, snapshot: snapshot(t) }
}

function activeThemeId() {
  return loadRoot(Date.now()).active
}

/* ---------------------------- 背景景点解锁 ---------------------------- */

// 到达天数时把该景点的整套环境（天空/山脉/树/地面）解锁为可用背景
function unlockDueSpots(journey, themeId, now, entries) {
  journey.landmarks = journey.landmarks || {}
  const day = engine.unlockedDay(journey.creditSteps)
  const due = spots.dueFor(themeId, day)
  due.forEach(function (sp) {
    if (sp.hasTask) return // 有打卡任务的景点不自动解锁，等任务完成
    if (journey.landmarks[sp.id]) return
    journey.landmarks[sp.id] = { at: now, by: 'day' }
    if (entries) entries.push(log.landmarkEntry(sp, now))
  })
  return journey
}

// 当前该用哪个背景：手动选的优先，否则用最新解锁的那个
function resolveBg(journey, themeId) {
  const heroes = spots.list(themeId)
  const owned = heroes.filter(function (h) {
    return journey.landmarks && journey.landmarks[h.id]
  })
  if (!owned.length) return null
  if (journey.bgSpot) {
    for (let i = 0; i < owned.length; i++) {
      if (owned[i].id === journey.bgSpot) return owned[i]
    }
  }
  return owned[owned.length - 1]
}

// 手动切换背景景点
function setBgSpot(landmarkId, now) {
  const t = Number(now) || Date.now()
  const root = loadRoot(t)
  const j = activeJourney(root)
  const hero = spots.byId(root.active, landmarkId)

  if (!hero) return { ok: false, reason: '这个景点没有独立背景' }
  if (!j.landmarks || !j.landmarks[landmarkId]) return { ok: false, reason: '景点还没解锁' }

  j.bgSpot = landmarkId
  root.journeys[root.active] = j
  save(root)
  return { ok: true, bg: hero, snapshot: snapshot(t) }
}

/* ---------------------------- 第 1 天日志 ---------------------------- */

function day1Entry(root, journey, now) {
  const theme = themes.get(journey.themeId)
  const first = theme && theme.nodes[0]
  const entries = [log.systemEntry('新的任务', '《' + themes.META[journey.themeId].name + '》第 1 天：' + (first ? first.name : ''), now)]
  if (first) entries.push(log.nodeEntry(theme, first, engine.progressOf(0), now))
  unlockDueSpots(journey, journey.themeId, now, entries)
  journey.bootstrapped = true
  return entries
}

// 打开时补齐：第 1 天日志 + 按当前天数该解锁的背景景点（幂等，老数据也能补上）
function ensureBootstrapped(root, now) {
  const j = activeJourney(root)
  let entries = []
  if (!j.bootstrapped) entries = entries.concat(day1Entry(root, j, now))

  const before = Object.keys(j.landmarks || {}).length
  unlockDueSpots(j, root.active, now, entries)
  const after = Object.keys(j.landmarks || {}).length

  if (after !== before || entries.length) commit(root, entries)
  return root
}

/* ---------------------------- 快照 ---------------------------- */

function snapshot(now) {
  const t = Number(now) || Date.now()
  const root = ensureBootstrapped(loadRoot(t), t)
  const j = activeJourney(root)
  const theme = themes.get(root.active)
  const p = engine.progressOf(j.creditSteps)
  const speed = engine.speedPercent(j, t)
  const done = !!j.completedAt || p.completed

  // 图鉴：25 个景点 + 哪些是「带背景的精雕景点」
  const heroDefs = spots.list(root.active)
  const heroMap = {}
  heroDefs.forEach(function (h) { heroMap[h.id] = h })
  const bg = resolveBg(j, root.active)
  const codex = (theme ? theme.landmarks : []).map(function (lm) {
    const hero = heroMap[lm.id]
    return {
      id: lm.id,
      index: lm.index,
      name: lm.name,
      desc: lm.desc,
      unlocked: !!(j.landmarks && j.landmarks[lm.id]),
      hero: !!hero,
      heroDay: hero ? hero.day : 0,
      hasTask: !!(hero && hero.task),
      isBg: !!(bg && bg.id === lm.id)
    }
  })

  // 支线任务按当前城市解析：地点名 / 导航坐标 / 标题 / 拍照提示 / 同组文案
  const cityId = cities.current()
  const cityName = cities.nameOf(cityId)
  const quests = tasksMod.list(j, t).map(function (q) {
    const key = cities.spotKeyFor(q)
    const sp = key ? cities.spotFor(cityId, key) : null
    if (!sp) return q
    const out = Object.assign({}, q, {
      cityId: cityId,
      cityName: cityName,
      groupText: cities.groupText(cityId, q.group),
      subtitle: sp.name,
      spot: sp.name,
      geo: { latitude: sp.lat, longitude: sp.lng }
    })
    const title = cities.taskTitle(cityId, q.id)
    const hint = cities.taskHint(cityId, q.id)
    if (title) out.title = title
    if (hint && out.photo) out.photo = Object.assign({}, out.photo, { hint: hint })
    return out
  })
  const today = j.daily && j.daily.date === todayStr(t) ? j.daily : {}
  const dates = (root.fieldNotes || {})[root.active] || []
  return {
    stats: j.stats || {},
    quota: notes.quota(root, t),
    notebook: { goal: notes.GOAL, count: dates.length, total: theme.nodes.length, today: root.noteDate === notes.day(t) },
    themeId: root.active,
    theme: theme,
    progress: p,
    node: theme ? theme.nodes[p.day - 1] : null,
    nextNode: theme && p.nextDay ? theme.nodes[p.nextDay - 1] : null,
    rawSteps: Number(j.rawSteps) || 0,
    // 三个任务的真实步数合计（距离地图用）
    totalRawSteps: C.THEME_IDS.reduce(function (sum, id) {
      const jj = root.journeys[id]
      return sum + (jj ? Number(jj.rawSteps) || 0 : 0)
    }, 0),
    creditSteps: Number(j.creditSteps) || 0,
    todayRaw: Number(today.raw) || 0,
    todayCredit: Number(today.credit) || 0,
    speed: speed,
    items: j.items || {},
    itemMeta: j.itemMeta || {},
    companions: j.companions || {},
    benched: j.benched || {},
    leadCompanion: resolveLeadCompanion(j),
    landmarks: j.landmarks || {},
    weather: weatherMod.snapshot(root.active),
    landmarkTotal: theme ? theme.landmarks.length : 0,
    landmarkCount: Object.keys(j.landmarks || {}).length,
    // 背景景点
    spots: codex,
    heroTotal: heroDefs.length,
    heroCount: codex.filter(function (c) { return c.hero && c.unlocked }).length,
    bg: bg ? { id: bg.id, name: bg.name, shape: bg.shape, bg: bg.bg, day: bg.day } : null,
    // 打卡任务（计时 + 拍照）
    walk: walk.status(j, t),
    pendingWalks: walk.pending(root.active, j),
    city: { id: cityId, name: cityName, index: cities.indexOf(cityId), list: cities.list() },
    tasks: quests,
    quests: quests,
    startedAt: j.startedAt,
    completedAt: j.completedAt || 0,
    completed: done,
    journeys: listJourneys(root)
  }
}

/* ---------------------------- 步数 -> 节点 ---------------------------- */

function syncSteps(todaySteps, opts) {
  const o = opts || {}
  const t = Number(o.now) || Date.now()
  const dateStr = o.date || todayStr(t)

  const root = ensureBootstrapped(loadRoot(t), t)
  const j = activeJourney(root)
  const speed = engine.speedPercent(j, t)

  const acc = engine.accumulateDay(j, todaySteps, speed.multiplier, dateStr)
  const ref = engine.refreshDay(acc.state, acc.state.creditSteps)
  const progress = engine.progressOf(ref.state.creditSteps)

  const entries = []
  const theme = themes.get(root.active)
  ref.unlocked.forEach(function (day) {
    const node = themes.node(root.active, day)
    if (node && theme) entries.push(log.nodeEntry(theme, node, progress, t))
  })

  // 到达天数 -> 解锁该景点的整套背景
  unlockDueSpots(ref.state, root.active, t, entries)

  const stats = Object.assign({ syncedDays: 0, lastDate: '', lastSyncAt: 0 }, ref.state.stats)
  if (stats.lastDate !== dateStr) {
    stats.lastDate = dateStr
    stats.syncedDays = (stats.syncedDays || 0) + 1
  }
  stats.lastSyncAt = t
  ref.state.stats = stats

  // 走完 30 天：记一次完成
  if (progress.completed && !ref.state.completedAt) {
    ref.state.completedAt = t
    stats.completedAt = t
    entries.push(
      log.systemEntry(
        '任务完成 · ' + (theme ? theme.name : ''),
        '30 天全部走完（' + ref.state.creditSteps + ' 步），可以选择下一个任务了。',
        t
      )
    )
  }

  root.journeys[root.active] = ref.state
  const note = dateStr === todayStr(t) && notes.unlock(root, todaySteps, t)
  if (note) entries.push(log.systemEntry('散步手记 · ' + note.title, '前往每日任务翻阅旅途剧情。', t))
  commit(root, entries)

  return {
    note: note || null,
    credited: acc.delta,
    rawSteps: Number(todaySteps) || 0,
    multiplier: speed.multiplier,
    progress: progress,
    unlocked: ref.unlocked,
    completed: !!ref.state.completedAt,
    entries: entries
  }
}

/* ---------------------------- 任务系统（深圳拍摄/打卡） ---------------------------- */

function resolveLandmark(journey, reward) {
  if (reward.landmarkId) return themes.landmarkById(journey.themeId, reward.landmarkId)
  if (reward.landmarkIndex) return themes.landmarks(journey.themeId)[Number(reward.landmarkIndex) - 1] || null
  return null
}


/* ---------------------------- 每日任务加减步数 ---------------------------- */

// 直接给当前旅程加减 credited 步数（每日任务奖励 / 危机扣步）。
// 负数不会扣成 0 以下；已经解锁的天数不会回退（engine.refreshDay 只前进）。
function grantSteps(delta, opts) {
  const o = opts || {}
  const t = Number(o.now) || Date.now()
  const n = Math.round(Number(delta) || 0)

  const root = ensureBootstrapped(loadRoot(t), t)
  const j = activeJourney(root)
  const before = Number(j.creditSteps) || 0
  const after = Math.max(0, before + n)
  const realDelta = after - before

  if (!realDelta) {
    return {
      granted: n > 0 ? n : 0,
      deducted: n < 0 ? Math.min(-n, before) : 0,
      creditSteps: before,
      changed: false
    }
  }

  j.creditSteps = after
  const ref = engine.refreshDay(j, after)
  const progress = engine.progressOf(after)
  const entries = []
  const theme = themes.get(root.active)

  ref.unlocked.forEach(function (day) {
    const node = themes.node(root.active, day)
    if (node && theme) entries.push(log.nodeEntry(theme, node, progress, t))
  })

  unlockDueSpots(ref.state, root.active, t, entries)

  if (progress.completed && !ref.state.completedAt) {
    ref.state.completedAt = t
    ref.state.stats = ref.state.stats || {}
    ref.state.stats.completedAt = t
    entries.push(
      log.systemEntry(
        '任务完成 · ' + (theme ? theme.name : ''),
        '30 天全部走完（' + ref.state.creditSteps + ' 步），可以选择下一个任务了。',
        t
      )
    )
  }

  entries.push(
    log.systemEntry(
      realDelta > 0 ? '每日奖励 +' + realDelta + ' 步' : '危机结算 -' + (-realDelta) + ' 步',
      o.reason || '',
      t
    )
  )

  root.journeys[root.active] = ref.state
  commit(root, entries)

  return {
    granted: realDelta > 0 ? realDelta : 0,
    deducted: realDelta < 0 ? -realDelta : 0,
    creditSteps: after,
    changed: true,
    progress: progress
  }
}
function completeTask(taskId, ctx) {
  const c = ctx || {}
  const t = Number(c.now) || Date.now()
  const root = ensureBootstrapped(loadRoot(t), t)
  const j = activeJourney(root)
  const task = tasksMod.byId(taskId)

  if (!task) return { ok: false, reason: '任务不存在：' + taskId }
  if (task.oneShot && j.tasks[taskId]) return { ok: false, reason: '该任务已完成' }

  const verdict = tasksMod.verify(task, Object.assign({}, c, { now: t }))
  if (!verdict.ok) return { ok: false, reason: verdict.reason }

  // 同组任务一天只能完成一个（深大系列，避免一趟拍完偷懒）
  if (task.group && tasksMod.sameGroupDoneToday(j, task.group, t)) {
    return { ok: false, reason: '同系列任务今天已经打过卡了，明天再去下一个点' }
  }

  const quota = notes.quota(root, t)
  if (!quota.left) return { ok: false, reason: '今日打卡已满，明天再来' }
  notes.spend(root, quota)
  j.tasks[taskId] = { souvenir: !demoMode, doneAt: t, status: 'done', photo: c.photoPath || '' }

  const entries = []
  const texts = []

  ;(task.rewards || []).forEach(function (r) {
    if (!demoMode && (r.item || r.companion)) {
      if (!texts.length) texts.push('拍照纪念章')
      return
    }
    texts.push(rewards.describeReward(r))

    if (r.kind === C.REWARD_KINDS.LANDMARK) {
      const lm = resolveLandmark(j, r)
      if (lm && !j.landmarks[lm.id]) {
        j.landmarks[lm.id] = { at: t }
        entries.push(log.landmarkEntry(lm, t))
      }
      return
    }

    const res = rewards.applyReward(j, r, t)
    if (res.entry) entries.push(res.entry)
  })

  entries.push(log.taskEntry(task, texts, t))
  root.journeys[root.active] = j
  commit(root, entries)

  return { ok: true, taskId: taskId, rewards: texts, entries: entries, snapshot: snapshot(t) }
}

function listTasks(now) {
  const t = Number(now) || Date.now()
  const root = loadRoot(t)
  return tasksMod.list(activeJourney(root), t)
}

/* ---------------------------- 景点 ---------------------------- */

function listLandmarks() {
  const t = Date.now()
  const root = loadRoot(t)
  const j = activeJourney(root)
  const all = themes.landmarks(root.active)
  const owned = j.landmarks || {}
  return all.map(function (lm) {
    return Object.assign({}, lm, {
      unlocked: !!owned[lm.id],
      unlockedAt: owned[lm.id] ? owned[lm.id].at : 0
    })
  })
}

function unlockLandmark(indexOrId, now) {
  const t = Number(now) || Date.now()
  const root = loadRoot(t)
  const j = activeJourney(root)
  const lm = typeof indexOrId === 'number'
    ? themes.landmarks(root.active)[indexOrId - 1]
    : themes.landmarkById(root.active, indexOrId)

  if (!lm) return { ok: false, reason: '景点不存在' }
  if (j.landmarks[lm.id]) return { ok: true, already: true, landmark: lm, snapshot: snapshot(t) }

  j.landmarks[lm.id] = { at: t }
  const entries = [log.landmarkEntry(lm, t)]
  root.journeys[root.active] = j
  commit(root, entries)
  return { ok: true, landmark: lm, entries: entries, snapshot: snapshot(t) }
}

function setCompanionActive(id, active, now) {
  const t = Number(now) || Date.now()
  const root = loadRoot(t)
  const j = activeJourney(root)
  if (!j.companions || !j.companions[id]) return { ok: false, reason: '没有这个队友：' + id }

  j.benched = j.benched || {}
  if (active) {
    delete j.benched[id]
    if (!resolveLeadCompanion(j)) j.leadCompanion = id
  } else {
    j.benched[id] = true
    if (j.leadCompanion === id) j.leadCompanion = resolveLeadCompanion(j)
  }
  root.journeys[root.active] = j
  save(root)
  return { ok: true, snapshot: snapshot(t) }
}

function setLeadCompanion(id, now) {
  const t = Number(now) || Date.now()
  const root = loadRoot(t)
  const j = activeJourney(root)
  if (!j.companions || !j.companions[id]) return { ok: false, reason: '没有这个队友：' + id }

  j.benched = j.benched || {}
  delete j.benched[id]
  j.leadCompanion = id
  root.journeys[root.active] = j
  save(root)
  return { ok: true, snapshot: snapshot(t) }
}

/* ---------------------------- 景点解锁任务（计时散步 + 拍照） ---------------------------- */

function startWalk(spotId, now) {
  const t = Number(now) || Date.now()
  const root = loadRoot(t)
  const j = activeJourney(root)
  if (!notes.quota(root, t).left) return { ok: false, reason: '今日打卡已满，明天再来' }
  const res = walk.start(j, spotId, t)
  if (!res.ok) return res
  root.journeys[root.active] = j
  save(root)
  return { ok: true, status: res.status }
}

function attachWalkPhoto(photoPath, now) {
  const t = Number(now) || Date.now()
  const root = loadRoot(t)
  const j = activeJourney(root)
  const res = walk.attachPhoto(j, photoPath)
  if (!res.ok) return res
  root.journeys[root.active] = j
  save(root)
  return res
}

// opts = { photoPath }
function finishWalk(opts, now) {
  const t = Number(now) || Date.now()
  const root = loadRoot(t)
  const j = activeJourney(root)
  const quota = notes.quota(root, t)
  if (!quota.left) return { ok: false, reason: '今日打卡已满，明天再提交' }
  const res = walk.finish(j, t, opts || {})
  if (!res.ok) return res
  notes.spend(root, quota)
  root.journeys[root.active] = j
  commit(root, res.entry ? [res.entry] : [])
  return { ok: true, result: res.result, entries: res.entry ? [res.entry] : [], snapshot: snapshot(t) }
}

function cancelWalk(now) {
  const t = Number(now) || Date.now()
  const root = loadRoot(t)
  const j = activeJourney(root)
  const res = walk.cancel(j)
  if (!res.ok) return res
  root.journeys[root.active] = j
  save(root)
  return { ok: true }
}

function walkStatus(now) {
  const t = Number(now) || Date.now()
  return walk.status(activeJourney(loadRoot(t)), t)
}

function pendingWalks(now) {
  const t = Number(now) || Date.now()
  const root = loadRoot(t)
  return walk.pending(root.active, activeJourney(root))
}

/* ---------------------------- 日志 / 调试 ---------------------------- */

function getLog(opts) {
  return log.query(store.loadLog(), opts || {})
}

function logCount() {
  return store.loadLog().length
}

function previewAt(steps) {
  return engine.progressOf(steps)
}

// 重置单个任务（默认当前任务）
function reset(themeId, now) {
  const t = Number(now) || Date.now()
  const id = themes.exists(themeId) ? themeId : loadRoot(t).active
  const root = loadRoot(t)
  root.journeys[id] = rewards.createJourney(id, t)
  save(root)
  return snapshot(t)
}

// 清空全部（三个任务 + 日志）
function resetAll(now) {
  const t = Number(now) || Date.now()
  store.clear()
  const root = createRoot(t)
  save(root)
  return snapshot(t)
}

/* ---------------------------- 云存档 ---------------------------- */

// 导出当前完整存档（state + log），云同步直接上传这两个键
function exportState() {
  return {
    version: C.JOURNEY_STATE_VERSION,
    state: store.loadState(),
    log: store.loadLog()
  }
}

// 导入云端存档。校验版本，避免旧结构把新引擎写崩。
function importState(payload) {
  if (!payload || !payload.state || typeof payload.state !== 'object') {
    return { ok: false, reason: '存档为空或格式不对' }
  }
  const st = payload.state
  if (!st.journeys || !st.active) {
    return { ok: false, reason: '存档缺少 journeys / active' }
  }
  const v = Number(st.version)
  if (v !== Number(C.JOURNEY_STATE_VERSION)) {
    return { ok: false, reason: '存档版本不兼容（' + v + ' ≠ ' + C.JOURNEY_STATE_VERSION + '）' }
  }
  store.replaceAll(st, Array.isArray(payload.log) ? payload.log : [])
  return { ok: true }
}

// 累计计入步数：冲突时用它判断哪份存档更靠前
function progressScore(state) {
  const root = state || store.loadState()
  if (!root || !root.journeys) return 0
  let sum = 0
  C.THEME_IDS.forEach(function (id) {
    const j = root.journeys[id]
    if (!j) return
    sum += Number(j.creditSteps) || 0
  })
  return sum
}

/* ---------------------------- 体验模式 ---------------------------- */
//
// 带 ?demo=1 打开时进入：把存储适配器换成内存版，用引擎自己跑出一份演示存档。
// 真实进度存在 wx.storage 里，这里从头到尾不碰它，退出后原样还在。

let demoMode = false

function enterDemo() {
  if (demoMode) return true

  store.setAdapter(store.memoryAdapter())
  demoMode = true

  try {
    const now = Date.now()
    resetAll(now)
    syncSteps(180000, { now: now })   // 第 19 天（默认激活《死亡搁浅》）

    // 支线必须用「当前激活世界」的任务，否则奖励会记到别的世界账上
    completeTask('ds-q2', {
      photoPath: 'demo://odradek', stepsToday: 180000, now: now - 86400000,
      location: { latitude: 22.515, longitude: 113.940, accuracy: 8 }
    })
    completeTask('ds-q4', {
      photoPath: 'demo://deadman', stepsToday: 180000, now: now - 86400000,
      location: { latitude: 22.4845, longitude: 113.9165, accuracy: 8 }
    })

    // 两个景点打卡：换两套背景
    startWalk('ds-02', now)
    attachWalkPhoto('demo://shot-ds-02', now)
    finishWalk({ photoPath: 'demo://shot-ds-02' }, now + 9 * 60000)

    startWalk('ds-06', now + 10 * 60000)
    attachWalkPhoto('demo://shot-ds-06', now + 10 * 60000)
    finishWalk({ photoPath: 'demo://shot-ds-06' }, now + 21 * 60000)
  } catch (err) {
    console.warn('[demo] 演示数据生成失败：', err)
  }

  return true
}

function exitDemo() {
  if (!demoMode) return false
  store.setAdapter(null)   // 换回真实存储
  demoMode = false
  return true
}

function isDemo() {
  return demoMode
}

module.exports = {
  C: C,
  themes: themes,
  STEPS_PER_NODE: C.STEPS_PER_NODE,

  snapshot: snapshot,
  checkinQuota(now) { const t = Number(now) || Date.now(); return notes.quota(loadRoot(t), t) },
  readNote(index) { const root = loadRoot(); return notes.page(root, root.active, index) },
  syncSteps: syncSteps,
  grantSteps: grantSteps,
  // 账本是最终依据；网络中断或重装后再次打开委托板即可补发。绝不重复叠加。
  reconcileBoard(rows) {
    if (demoMode) return
    const root = loadRoot()
    const entries = []
    for (const task of tasksMod.TASKS) {
      const j = root.journeys[task.themeId]
      if (!j) continue
      for (const r of task.rewards) {
        const target = r.item || r.companion
        if (!target) continue
        const row = rows[target.id]
        if (!row || row.world !== task.themeId || row.stage !== row.total) continue
        if ((r.item ? j.items : j.companions)[target.id]) continue
        const res = rewards.applyReward(j,r,Date.now())
        if (res.entry) entries.push(res.entry)
      }
    }
    // 委托板「天象」任务链：整条链完成后解锁对应天象（以账本为准，幂等）
    Object.keys(weatherMod.CHAINS).forEach(function (id) {
      const def = weatherMod.CHAINS[id]
      const row = rows && rows[id]
      if (!row || row.world !== def.themeId) return
      if (row.stage === row.total) {
        const res = weatherMod.grant(def.weatherId)
        if (res.ok && res.justUnlocked) {
          entries.push(log.make('system', {
            title: '解锁天象 · ' + res.weather.name,
            text: '可在旅程画面「天象」处切换。' + (res.weather.desc || ''),
            meta: { weatherId: def.weatherId }
          }, Date.now()))
        }
      }
    })
    if (entries.length) commit(root,entries)
  },
  completeTask: completeTask,
  listTasks: listTasks,
  listLandmarks: listLandmarks,
  unlockLandmark: unlockLandmark,
  setBgSpot: setBgSpot,
  listSpots: function (themeId) { return spots.list(themeId || activeThemeId()) },
  // 打卡任务
  startWalk: startWalk,
  attachWalkPhoto: attachWalkPhoto,
  finishWalk: finishWalk,
  cancelWalk: cancelWalk,
  walkStatus: walkStatus,
  pendingWalks: pendingWalks,
  setCompanionActive: setCompanionActive,
  setLeadCompanion: setLeadCompanion,
  getLog: getLog,
  logCount: logCount,
  previewAt: previewAt,
  reset: reset,
  resetAll: resetAll,

  // 体验模式（?demo=1）
  enterDemo: enterDemo,
  exitDemo: exitDemo,
  isDemo: isDemo,

  // 云存档用：导出 / 导入 / 进度分（冲突时比谁更靠前）
  exportState: exportState,
  importState: importState,
  progressScore: progressScore,

  // 任务（三部作品）
  listJourneys: listJourneys,
  selectJourney: selectJourney,
  restartJourney: restartJourney,
  activeThemeId: activeThemeId,

  _engine: engine,
  _store: store
}



