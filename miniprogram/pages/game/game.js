// pages/game/game.js —— 动态剧情演进像素页（v3）
// 参考第三版原型的四点：字幕分三幕、天空随进度插值、远景地标随进度逼近、天气密度递增。
// 数据全部接真实 journey 引擎：节点天数、进度比例、物品、队友、任务状态。
const journey = require('../../journey/index')
const cosmetics = require('../../journey/cosmetics')
const { formatNumber } = require('../../utils/util')

const PX = 1 // 1 美术像素 = 1 CSS px：375 宽 ≈ 375x240 虚拟画布（与参考的 384x240 同级）

/* ============================ 场景表 ============================ */
// startSky / skyEnd：随节点内进度从"开场"渐变到"收束"（白天→黄昏 / 迷雾→深夜 / 火海）
// —— 散步节奏：一处可调 ——
const traveler = require('../../utils/traveler')
const party = require('../../utils/party')
const gestures = ['wave','jump','run','idle']
const road = require('../../utils/roadlight')
const equipView = require('../../utils/equip-view')
const equip2d = require('../../utils/equip2d')
const bg2d = require('../../utils/bg2d')
const weatherMod = require('../../journey/weather')

const SCENES = {
  death_stranding: [
    { from: 1, name: '东部荒原', startSky: ['#2f3e4a', '#6d8290'], skyEnd: ['#1a2229', '#3b4a55'], mountains: '#465763', hills: '#2f3d47', ground: '#1c2328', groundTop: '#7f8f99', landmark: 'knot_city', weather: 'timefall' },
    { from: 9, name: '中部苔原', startSky: ['#5b6f7a', '#9fb3bd'], skyEnd: ['#8a6a4a', '#dcb98d'], mountains: '#60737d', hills: '#41525b', ground: '#2f3a41', groundTop: '#8aa0aa', landmark: 'wind_farm', weather: 'clear' },
    { from: 13, name: '西部雪山', startSky: ['#43536b', '#93a8c0'], skyEnd: ['#1c2433', '#3f4d63'], mountains: '#c9d6e2', hills: '#8fa2b5', ground: '#e8eef4', groundTop: '#ffffff', landmark: 'snow_peak', weather: 'snow' },
    { from: 20, name: '焦油带', startSky: ['#14181c', '#3a2b2b'], skyEnd: ['#2a1210', '#5e1e18'], mountains: '#241d1d', hills: '#191414', ground: '#0f0d0d', groundTop: '#c0392b', landmark: 'tar_rig', weather: 'bt_strands' }
  ],
  lotr: [
    { from: 1, name: '夏尔 · 袋底洞', startSky: ['#5dade2', '#d4efdf'], skyEnd: ['#eb984e', '#fad7a0'], mountains: '#4a7c59', hills: '#2e6f40', ground: '#234e32', groundTop: '#52be80', landmark: 'hobbit_holes', weather: 'clear' },
    { from: 6, name: '瑞文戴尔 · 幽谷瀑布', startSky: ['#85c1e9', '#e8f8f5'], skyEnd: ['#5499c7', '#a9cce3'], mountains: '#7393b3', hills: '#4682b4', ground: '#2c3e50', groundTop: '#5dade2', landmark: 'rivendell', weather: 'leaves' },
    { from: 9, name: '莫瑞亚 · 凯萨督姆深渊', startSky: ['#1b2631', '#212f3d'], skyEnd: ['#4a1212', '#1b2631'], mountains: '#17202a', hills: '#273746', ground: '#111419', groundTop: '#d35400', landmark: 'moria_pillars', weather: 'embers' },
    { from: 24, name: '魔多 · 末日火山裂隙', startSky: ['#4a0e0e', '#943126'], skyEnd: ['#1a0000', '#ff3d00'], mountains: '#2b0f0f', hills: '#1f0a0a', ground: '#1a0f0f', groundTop: '#ff4500', landmark: 'barad_dur', weather: 'ash' }
  ],
  xiyouji: [
    { from: 1, name: '长安 · 洪福寺', startSky: ['#f0b27a', '#f9e79f'], skyEnd: ['#c0392b', '#e67e22'], mountains: '#a04000', hills: '#7e5109', ground: '#4d3b1a', groundTop: '#d4ac0d', landmark: 'changan_gate', weather: 'petals' },
    { from: 7, name: '黄风岭', startSky: ['#8d6e63', '#d7b56d'], skyEnd: ['#5d4037', '#a1887f'], mountains: '#6d4c41', hills: '#4e342e', ground: '#3e2723', groundTop: '#c0a16b', landmark: 'yellow_wind', weather: 'ash' },
    { from: 21, name: '火焰山', startSky: ['#2b0b0b', '#c0392b'], skyEnd: ['#1a0000', '#ff6d00'], mountains: '#5b1a0f', hills: '#3a1008', ground: '#1b0a07', groundTop: '#ff6d00', landmark: 'flame_mountain', weather: 'embers' },
    { from: 30, name: '灵山 · 大雷音寺', startSky: ['#2c3e50', '#f7dc6f'], skyEnd: ['#1b2631', '#f1c40f'], mountains: '#7d6608', hills: '#9a7d0a', ground: '#5d4b12', groundTop: '#ffe082', landmark: 'lingshan', weather: 'petals' }
  ]
}

function sceneOf(themeId, day) {
  const list = SCENES[themeId] || SCENES.lotr
  let out = list[0]
  for (let i = 0; i < list.length; i++) {
    if (day >= list[i].from) out = list[i]
  }
  return out
}

const KIND_COLORS = ['#4fc3f7', '#8d6e63', '#fff59d', '#b39ddb']

/* ---------------------------- 颜色工具 ---------------------------- */
function shade(hex, f) {
  const n = parseInt(String(hex).slice(1), 16)
  const r = Math.round(((n >> 16) & 255) * f)
  const g = Math.round(((n >> 8) & 255) * f)
  const b = Math.round((n & 255) * f)
  return 'rgb(' + r + ',' + g + ',' + b + ')'
}

function lerpColor(a, b, t) {
  const ai = parseInt(String(a).slice(1), 16)
  const bi = parseInt(String(b).slice(1), 16)
  const rA = (ai >> 16) & 255
  const gA = (ai >> 8) & 255
  const bA = ai & 255
  const rB = (bi >> 16) & 255
  const gB = (bi >> 8) & 255
  const bB = bi & 255
  return 'rgb(' + Math.round(rA + (rB - rA) * t) + ',' + Math.round(gA + (gB - gA) * t) + ',' + Math.round(bA + (bB - bA) * t) + ')'
}

/* ---------------------------- 剧情字幕：把一站的原文切成三幕 ---------------------------- */
function splitSentences(text) {
  const out = []
  let buf = ''
  const stops = '。！？；'
  for (let i = 0; i < text.length; i++) {
    const ch = text.charAt(i)
    buf += ch
    if (stops.indexOf(ch) >= 0) {
      out.push(buf)
      buf = ''
    }
  }
  if (buf) out.push(buf)
  return out.filter(function (s) { return s.trim().length > 0 })
}

// 3 幕：开场 / 途中 / 抵达前
function captionsOf(text) {
  const sents = splitSentences(String(text || ''))
  if (sents.length === 0) return ['', '', '']
  const groups = [[], [], []]
  for (let i = 0; i < sents.length; i++) {
    const g = Math.min(2, Math.floor((i * 3) / sents.length))
    groups[g].push(sents[i])
  }
  const out = []
  let last = ''
  for (let i = 0; i < 3; i++) {
    const s = groups[i].join('')
    if (s) last = s
    out.push(s || last)
  }
  return out
}

function captionAtBeat(captions, ratio) {
  if (!captions || !captions.length) return ''
  return captions[ratio < 0.4 ? 0 : (ratio < 0.85 ? 1 : 2)]
}

Page({
  data: {
    day: 1,
    totalDays: 30,
    themeName: '',
    effText: '100%',
    effHigh: false,
    sceneName: '',
    nodeName: '',
    storyText: '',
    intoNode: '0',
    nodePercent: 0,
    creditText: '0',
    nextText: '',
    statusText: '旅程开启',
    heroCount: 0,
    heroTotal: 5,
    bgName: '',
    pendingWalk: null,
    walkActive: false,
    questDone: 0,
    questTotal: 4,
    worlds: [],
    equips: [],
    comps: [],
    completed: false,
    ready: false,
    demo: false
  },

  onLoad() {
    this.scrollX = 0
    this.frame = 0
    this.motionTime = 0
    this.gestureIndex = 0
    this.running = false
    this.ratio = 0
    this.captions = ['', '', '']
    this.particles = []
    for (let i = 0; i < 45; i++) {
      this.particles.push({
        x: Math.random() * 380,
        y: Math.random() * 160,
        vx: -0.6 - Math.random() * 0.8,
        vy: 0.4 + Math.random() * 1.0,
        size: Math.random() > 0.5 ? 2 : 3
      })
    }
    this._onWinResize = this.onGameResize.bind(this)
    if (wx.onWindowResize) wx.onWindowResize(this._onWinResize)
    this.refresh()
  },

  onReady() {
    this.initCanvas()
  },

  onShow() {
    this.refresh()
    // 每次显示都重新拿一次 canvas 节点：热重载 / 从别的页面返回时节点可能已失效
    if (this.canvas) this.initCanvas()
  },

  onHide() {
    this.running = false
  },

  onUnload() {
    this.running = false
    if (wx.offWindowResize && this._onWinResize) wx.offWindowResize(this._onWinResize)
    if (this.canvas && this.rafId) {
      try { this.canvas.cancelAnimationFrame(this.rafId) } catch (e) { /* ignore */ }
    }
  },

  // 横竖屏 / 分屏 / PC 窗口大小改变时，canvas 必须按新尺寸重新初始化，否则会拉伸/留白
  onGameResize() {
    if (this.canvas) this.initCanvas()
  },

  /* ============================ 状态 -> 界面 ============================ */
  refresh() {
    let snap
    try {
      snap = journey.snapshot()
    } catch (err) {
      console.error('[game] snapshot 失败', err)
      return
    }

    this.snap = snap
    this.visibleItems = equipView.visibleMap(snap.items)
    this.refreshLight(Date.now())
    this.cos = cosmetics.snapshot()
    this.scene = this.resolveScene(snap)
    // 换机/旧档补发：已完成的天象支线重新登记（幂等；任务记录以 done 状态为准）
    try {
      ;(snap.quests || []).forEach(function (q) {
        if (!q.done) return
        ;(q.rewards || []).forEach(function (r) {
          if (r.kind === 'weather' && r.weather && r.weather.id) weatherMod.grant(r.weather.id)
        })
      })
    } catch (e) { /* ignore */ }
    // 可解锁天象：已装备的优先，否则用场景自带天气（见 journey/weather.js）
    this.weather = weatherMod.resolve(snap.themeId, this.scene.weather)

    const p = snap.progress
    const ratio = Math.max(0, Math.min(1, (Number(p.intoNode) || 0) / 10000))
    this.ratio = ratio

    const node = snap.node
    this.captions = captionsOf(node ? node.scene : '')

    const slots = this.buildSlots(snap)
    const list = snap.pendingWalks || []
    // 优先推荐现在就能做的（含过期可补做的），没有再退回第一个未解锁的
    const pend = list.filter(function (w) { return w.canStart })[0] ||
      list.filter(function (w) { return !w.unlocked })[0] || null
    let status = '行进中'
    if (snap.completed) status = '任务完成'
    else if (ratio >= 1) status = '节点达成'
    else if (ratio === 0) status = '旅程开启'

    this.setData({
      day: p.day,
      totalDays: journey.C.TOTAL_NODES,
      themeName: snap.theme ? snap.theme.name : '',
      effText: Math.round((1 + snap.speed.percent) * 100) + '%',
      effHigh: snap.speed.percent > 0,
      sceneName: this.scene.name,
      nodeName: node ? node.name : '',
      storyText: captionAtBeat(this.captions, ratio),
      intoNode: formatNumber(p.intoNode),
      nodePercent: p.nodePercent,
      creditText: formatNumber(snap.creditSteps),
      nextText: p.nextDay
        ? '距第 ' + p.nextDay + ' 天还差 ' + formatNumber(p.toNext) + ' 步'
        : '30 天已走完',
      statusText: status,
      heroCount: snap.heroCount || 0,
      heroTotal: snap.heroTotal || 0,
      questDone: (snap.quests || []).filter(function (q) { return q.done }).length,
      questTotal: (snap.quests || []).length,
      bgName: snap.bg ? snap.bg.name : '',
      weatherName: this.weather ? this.weather.name : '',
      pendingWalk: pend,
      demo: journey.isDemo(),
      walkActive: !!(snap.walk && snap.walk.active),
      walkTag: snap.walk && snap.walk.active
        ? '计时中'
        : (!pend ? '' : (pend.state === 'overdue' ? '可补做' : (pend.state === 'locked' ? '未开启' : '可做'))),
      worlds: (snap.journeys || []).map(function (j) {
        return { id: j.id, name: j.name, isActive: j.isActive, completed: j.completed, status: j.status }
      }),
      equips: slots.equips,
      comps: slots.comps,
      completed: !!snap.completed,
      ready: true
    })
  },

  buildSlots(snap) {
    const names = {}
    const icons = {}
    const compIcons = {}
    try {
      journey.listTasks().forEach(function (t) {
        (t.rewards || []).forEach(function (r) {
          if (r.kind === 'item' && r.item) {
            names[r.item.id] = r.item.name || r.item.id
            icons[r.item.id] = r.item.icon || ''
          }
          if (r.kind === 'companion' && r.companion) {
            compIcons[r.companion.id] = r.companion.icon || ''
          }
        })
      })
    } catch (e) { /* ignore */ }

    const items = snap.items || {}
    const meta = snap.itemMeta || {}
    const equips = Object.keys(items).slice(0, 4).map(function (id, i) {
      const m = meta[id] || {}
      const name = m.name || names[id] || id
      const info = equipView.infoOf(id, name)
      return {
        id: id,
        name: name,
        icon: m.icon || icons[id] || '',
        color: KIND_COLORS[i % KIND_COLORS.length],
        count: items[id],
        bonus: Math.round((Number(m.percent) || 0) * 100),
        shown: equipView.isShown(id),
        slotLabel: info.slotLabel,
        effect: info.effect,
        note: info.note,
        empty: false
      }
    })
    while (equips.length < 4) {
      equips.push({ id: 'e' + equips.length, name: '空', icon: '', color: '#2a2422', count: 0, bonus: 0, shown: false, empty: true })
    }

    const leadId = snap.leadCompanion || ''
    const comps = Object.keys(snap.companions || {}).slice(0, 5).map(function (id, i) {
      const c = snap.companions[id]
      const active = !(snap.benched || {})[id]
      return {
        id: id,
        name: c.name || id,
        icon: c.icon || compIcons[id] || '',   // 旧数据没存 icon 时从任务表兜底
        color: KIND_COLORS[(i + 1) % KIND_COLORS.length],
        bonus: Math.round((Number(c.bonusPercent) || 0) * 100),
        active: active,
        lead: active && leadId === id,
        empty: false
      }
    })
    while (comps.length < 5) {
      comps.push({ id: 'c' + comps.length, name: '空', icon: '', color: '#2a2422', bonus: 0, active: false, lead: false, empty: true })
    }

    return { equips: equips, comps: comps }
  },

  /* ============================ Canvas ============================ */
  initCanvas() {
    const that = this
    wx.createSelectorQuery()
      .in(this)
      .select('#stage')
      .fields({ node: true, size: true })
      .exec(function (res) {
        if (!res || !res[0] || !res[0].node) {
          console.warn('[game] 拿不到 canvas 节点')
          return
        }
        const canvas = res[0].node
        const ctx = canvas.getContext('2d')
        const info = typeof wx.getWindowInfo === 'function' ? wx.getWindowInfo() : wx.getSystemInfoSync()
        const dpr = (info && info.pixelRatio) || 2

        // 重新初始化（热重载 / 二次 onReady）时，先停掉旧循环，否则 running=true 会让新 canvas 永远不画
        that.running = false
        if (that.canvas && that.rafId) {
          try { that.canvas.cancelAnimationFrame(that.rafId) } catch (e) { /* ignore */ }
        }

        canvas.width = Math.floor(res[0].width * dpr)
        canvas.height = Math.floor(res[0].height * dpr)

        that.canvas = canvas
        that.ctx = ctx
        that.dpr = dpr
        // canvas 换了，旧渐变对象全部失效，必须清缓存
        that._gradCache = {}
        that.VW = Math.max(200, Math.floor(res[0].width / PX))
        that.VH = Math.max(140, Math.floor(res[0].height / PX))

        that.startLoop()
      })
  },

  // 天空渐变缓存：每帧 createLinearGradient 在真机上会产生持续的 GC 压力
  // 按「场景色 + 进度量化到 2% + 地面高度」缓存，最多留 96 个
  skyGradient(scene, ratio, gy) {
    if (!this._gradCache) this._gradCache = {}
    const q = Math.round(ratio * 50) / 50
    const key = scene.startSky.join('') + scene.skyEnd.join('') + '|' + q + '|' + gy
    const hit = this._gradCache[key]
    if (hit) return hit

    const g = this.ctx.createLinearGradient(0, 0, 0, gy)
    g.addColorStop(0, lerpColor(scene.startSky[0], scene.skyEnd[0], q))
    g.addColorStop(1, lerpColor(scene.startSky[1], scene.skyEnd[1], q))

    const keys = Object.keys(this._gradCache)
    if (keys.length > 96) this._gradCache = {}
    this._gradCache[key] = g
    return g
  },

  startLoop() {
    if (!this.canvas || this.running) return
    const that = this
    this.running = true
    let previous = Date.now()
    const tick = function () {
      if (!that.running) return
      const now = Date.now()
      const dt = Math.max(0, Math.min(80, now - previous))
      previous = now
      if (Math.floor(now / 60000) !== that.lightMinute) that.refreshLight(now)
      if (that.talkUntil && that.motionTime >= that.talkUntil) {
        that.talkUntil = 0
        that.setData({roadTalk:null})
      }
      that.frame++
      that.motionTime = (that.motionTime || 0) + dt
      if (that.motionTime >= that.gestureEnd) that.gesture = null
      const speed = that.talkUntil ? 0 : traveler.pace(that.snap && that.snap.themeId,that.gesture || 'walk') * that.travelerScale() / 1.4
      that.scrollX += dt * speed / 1000
      that.draw()
      that.rafId = that.canvas.requestAnimationFrame(tick)
    }
    tick()
  },

  /* ============================ 背景：景点优先，节点场景兜底 ============================ */

  // 解锁的背景景点自带一整套环境；没有就退回该天的节点场景
  resolveScene(snap) {
    const s = sceneOf(snap.themeId, snap.progress.day)
    const base = {
      name: s.name,
      weather: s.weather,
      startSky: s.startSky,
      skyEnd: s.skyEnd,
      mtnLight: s.mountains,
      mtnDark: shade(s.mountains, 0.72),
      mtnFar: shade(s.mountains, 0.86),
      grassTuft: shade(s.groundTop, 0.80),
      snowCap: false,
      hillLight: s.hills,
      hillDark: shade(s.hills, 0.68),
      treeType: 'broadleaf',
      ground: s.ground,
      groundTop: s.groundTop,
      road: s.groundTop,
      shape: s.landmark,
      hero: false
    }

    const bg = snap.bg
    if (!bg || !bg.bg) return base

    const b = bg.bg
    return {
      name: bg.name,
      weather: s.weather,
      startSky: b.startSky || base.startSky,
      skyEnd: b.skyEnd || base.skyEnd,
      mtnLight: b.mtnLight || base.mtnLight,
      mtnDark: b.mtnDark || base.mtnDark,
      mtnFar: shade(b.mtnLight || base.mtnLight, 0.86),
      grassTuft: shade(b.groundTop || base.groundTop, 0.80),
      snowCap: !!b.snowCap,
      hillLight: b.hillLight || base.hillLight,
      hillDark: b.hillDark || base.hillDark,
      treeType: b.treeType || 'none',
      ground: b.ground || base.ground,
      groundTop: b.groundTop || base.groundTop,
      road: b.road || base.road,
      shape: bg.shape,
      hero: true
    }
  },

  // 天气：时间雨 / BT 脐带 / 花瓣 / 雪 / 落叶 / 雾 / 火星 / 灰
  // 顶层通用幻化层：色调蒙版 + 粒子。完全不知道底下是哪个 IP。
  drawCosmeticOverlay(VW, VH, gy) {
    const cos = this.cos
    if (!cos || !cos.equipped || !cos.equipped.weather) return
    const w = cos.equipped.weather
    if (w.id === 'clear') return

    const ctx = this.ctx
    if (!this.cosParts) {
      this.cosParts = []
      for (let i = 0; i < 42; i++) {
        this.cosParts.push({
          x: Math.random() * VW, y: Math.random() * VH,
          s: Math.random() > 0.6 ? 3 : 2,
          p: Math.random() * 6.28, v: 0.3 + Math.random() * 0.8
        })
      }
    }

    if (w.tint) {
      ctx.fillStyle = w.tint
      ctx.fillRect(0, 0, VW, VH)
    }

    const t = this.frame
    const type = w.particle
    const parts = this.cosParts

    for (let i = 0; i < parts.length; i++) {
      const p = parts[i]
      if (type === 'snow') {
        p.y += p.v * 1.2
        p.x += Math.sin(t * 0.02 + p.p) * 0.5
        if (p.y > VH) { p.y = -4; p.x = Math.random() * VW }
        ctx.fillStyle = 'rgba(255,255,255,0.85)'
        ctx.fillRect(Math.round(p.x), Math.round(p.y), p.s, p.s)
      } else if (type === 'firefly') {
        p.x += Math.cos(t * 0.02 + p.p) * 0.45 - 0.2
        p.y += Math.sin(t * 0.03 + p.p) * 0.4
        if (p.x < -4) p.x = VW
        if (p.y < 0) p.y = VH
        const a = 0.35 + Math.sin(t * 0.08 + p.p) * 0.45
        ctx.fillStyle = 'rgba(170,255,120,' + Math.max(0.1, a).toFixed(2) + ')'
        ctx.fillRect(Math.round(p.x), Math.round(p.y), 3, 3)
      } else if (type === 'ember') {
        p.y -= p.v * 0.9
        p.x -= 0.3
        if (p.y < 0) { p.y = VH; p.x = Math.random() * VW }
        ctx.fillStyle = 'rgba(255,190,60,0.75)'
        ctx.fillRect(Math.round(p.x), Math.round(p.y), 2, 2)
      } else if (type === 'star') {
        if (i % 2 === 0) {
          const sx = (i * 53) % VW
          const sy = (i * 29) % Math.max(60, gy - 30) + 8
          if ((t + i * 7) % 40 < 28) {
            ctx.fillStyle = 'rgba(255,249,196,0.9)'
            ctx.fillRect(sx, sy, 2, 2)
          }
        } else {
          p.y += Math.sin(t * 0.02 + p.p) * 0.3
          ctx.fillStyle = 'rgba(170,140,255,0.55)'
          ctx.fillRect(Math.round(p.x), Math.round(p.y), 2, 2)
        }
      } else if (type === 'petal') {
        p.y += p.v * 0.9
        p.x += Math.sin(t * 0.03 + p.p) * 0.9
        if (p.y > VH) { p.y = -4; p.x = Math.random() * VW }
        ctx.fillStyle = i % 3 === 0 ? 'rgba(255,255,255,0.8)' : 'rgba(255,182,214,0.85)'
        ctx.fillRect(Math.round(p.x), Math.round(p.y), 3, 2)
      }
    }

    // 星夜提灯：主角身边的暖光（用两层半透明圆代替渐变，避免每帧新建对象）
    if (type === 'star') {
      const hx = Math.round(VW * 0.47) + 16
      const hy = gy - 22
      ctx.fillStyle = 'rgba(255,213,79,0.10)'
      ctx.beginPath(); ctx.arc(hx, hy, 34, 0, Math.PI * 2); ctx.fill()
      ctx.fillStyle = 'rgba(255,213,79,0.18)'
      ctx.beginPath(); ctx.arc(hx, hy, 18, 0, Math.PI * 2); ctx.fill()
    }
  },
  drawWeather(scene, gy, ratio, VW) {
    const ctx = this.ctx
    const w = scene.weather
    if (!w || w === 'clear') return

    const active = Math.floor(15 + ratio * 30)
    const n = Math.min(active, this.particles.length)

    if (w === 'timefall' || w === 'rain') {
      // 时间雨：淡青竖线，落地处泛一圈淡光
      ctx.fillStyle = w === 'timefall' ? '#bfe9ff' : '#9ecbff'
      for (let i = 0; i < n; i++) {
        const p = this.particles[i]
        p.x += p.vx * 0.45
        p.y += p.vy * 3.2
        if (p.x < 0) p.x = VW
        if (p.y > gy) p.y = 0
        ctx.fillRect(Math.round(p.x), Math.round(p.y), 1, 7)
      }
      if (w === 'timefall') {
        ctx.fillStyle = 'rgba(191,233,255,0.16)'
        for (let i = 0; i < 6; i++) {
          const gx = Math.round((i * 67 + this.frame * 0.4) % VW)
          ctx.fillRect(gx, gy - 2, 14, 3)
        }
      }
      return
    }

    if (w === 'bt_strands') {
      // BT 脐带：黑色链子从天上垂下，缓慢摆动
      for (let i = 0; i < 7; i++) {
        const bx = ((i * 53) % VW) + Math.sin(this.frame / 42 + i) * 7
        const h = 40 + ((i * 37) % 70)
        ctx.fillStyle = 'rgba(8, 8, 12, 0.72)'
        ctx.fillRect(Math.round(bx), 0, 2, Math.round(h))
        ctx.fillRect(Math.round(bx) - 1, Math.round(h) - 4, 4, 4)
      }
      ctx.fillStyle = 'rgba(0, 168, 255, 0.55)'
      for (let i = 0; i < 5; i++) {
        const p = this.particles[i]
        p.y += p.vy * 0.4
        if (p.y > gy) p.y = 0
        ctx.fillRect(Math.round(p.x), Math.round(p.y), 2, 2)
      }
      return
    }

    if (w === 'petals') {
      // 花瓣：粉白小片左右飘
      for (let i = 0; i < n; i++) {
        const p = this.particles[i]
        p.x += p.vx * 0.6 + Math.sin(this.frame / 30 + i) * 0.5
        p.y += p.vy * 0.8
        if (p.x < 0) p.x = VW
        if (p.x > VW) p.x = 0
        if (p.y > gy) p.y = 0
        ctx.fillStyle = i % 3 === 0 ? '#ffffff' : '#f8bbd0'
        ctx.fillRect(Math.round(p.x), Math.round(p.y), 3, 2)
      }
      return
    }

    // 其余：雪 / 落叶 / 雾 / 火星 / 灰
    const isEmber = w === 'embers'
    const color = w === 'snow' ? '#ffffff'
      : w === 'leaves' ? '#f1c40f'
        : w === 'mist' ? 'rgba(255,255,255,0.35)'
          : w === 'embers' ? '#ff6d00'
            : '#ff3d00'

    ctx.fillStyle = color
    for (let i = 0; i < n; i++) {
      const p = this.particles[i]
      p.x += p.vx
      p.y += isEmber ? -p.vy : p.vy
      if (p.x < 0) p.x = VW
      if (p.y > gy) p.y = 0
      if (p.y < 0) p.y = gy
      ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size)
    }
  },

  // 天空配件：日/月 + 三层视差云 + 飞鸟
  drawSkyExtras(scene, gy, ratio, VW) {
    const ctx = this.ctx
    const t = this.frame

    if (this.light && this.light.night) return // 夜间由世界光照层画月亮与星空
    // 白昼：随进度升起
    const sunX = Math.round(VW * (0.18 + ratio * 0.5))
    const sunY = Math.round(gy - 62 - Math.sin(Math.min(1, ratio) * Math.PI) * 32)
    const warm = ratio > 0.66
    // 三层光晕，外圈压淡一点，避免出现生硬的方块
    ctx.fillStyle = warm ? 'rgba(255,183,77,0.08)' : 'rgba(255,241,196,0.07)'
    ctx.fillRect(sunX - 18, sunY - 18, 36, 36)
    ctx.fillStyle = warm ? 'rgba(255,170,70,0.16)' : 'rgba(255,246,214,0.15)'
    ctx.fillRect(sunX - 12, sunY - 12, 24, 24)
    ctx.fillStyle = warm ? 'rgba(255,190,110,0.34)' : 'rgba(255,250,226,0.32)'
    ctx.fillRect(sunX - 8, sunY - 8, 16, 16)
    ctx.fillStyle = warm ? '#ffe0b2' : '#fffbe8'
    ctx.fillRect(sunX - 5, sunY - 5, 10, 10)

    // 云：三层视差
    for (let b = 0; b < 3; b++) {
      const speed = b === 0 ? 0.05 : (b === 1 ? 0.09 : 0.14)
      const cy = gy - 96 + b * 22
      const off = (this.scrollX * speed) % 150
      ctx.fillStyle = b === 1 ? 'rgba(255,255,255,0.26)' : 'rgba(255,255,255,0.17)'
      for (let i = -1; i * 150 - off < VW + 150; i++) {
        const cx = Math.round(i * 150 - off)
        const cw = 26 + b * 10
        ctx.fillRect(cx, cy, cw, 6)
        ctx.fillRect(cx + 6, cy - 4, cw - 10, 4)
        ctx.fillRect(cx + cw - 10, cy + 4, 12 + b * 4, 3)
      }
    }

    // 飞鸟（扇翅）
    const wing = Math.floor(t / 14) % 2
    ctx.fillStyle = 'rgba(18,18,22,0.40)'
    for (let i = 0; i < 3; i++) {
      const bx = Math.round(((t * 0.25 + i * 92) % (VW + 60)) - 30)
      const by = gy - 112 + i * 9
      ctx.fillRect(bx, by, 3, 1)
      ctx.fillRect(bx - 2, by + (wing ? 1 : -1), 2, 1)
      ctx.fillRect(bx + 3, by + (wing ? 1 : -1), 2, 1)
    }
  },

  // 最远一层山脊剪影 + 山脚雾带（增加纵深）
  drawFarRidge(scene, gy) {
    const ctx = this.ctx
    const VW = this.VW
    const w = 190
    const off = (this.scrollX * 0.07) % w
    const h = Math.round(this.VH * 0.35)

    ctx.fillStyle = scene.mtnFar || 'rgba(86,116,136,0.32)'
    for (let i = -1; i * w - off < VW + w; i++) {
      const bx = Math.round(i * w - off)
      ctx.beginPath()
      ctx.moveTo(bx, gy)
      ctx.lineTo(bx + 48, gy - h)
      ctx.lineTo(bx + 92, gy - Math.round(h * 0.55))
      ctx.lineTo(bx + w, gy)
      ctx.fill()
    }

  },

  // 地面细节：草簇 / 石块 / 前景草剪影
  drawGroundDetail(scene, gy, VW, VH) {
    const ctx = this.ctx

    const off = (this.scrollX * 1.0) % 34
    ctx.fillStyle = scene.grassTuft || 'rgba(130,200,130,0.42)'
    for (let i = -1; i * 34 - off < VW + 34; i++) {
      const gx = Math.round(i * 34 - off)
      ctx.fillRect(gx, gy + 7, 1, 4)
      ctx.fillRect(gx + 2, gy + 6, 1, 5)
      ctx.fillRect(gx + 4, gy + 8, 1, 3)
    }

    const off2 = (this.scrollX * 1.3) % 57
    ctx.fillStyle = 'rgba(0,0,0,0.20)'
    for (let i = -1; i * 57 - off2 < VW + 57; i++) {
      const sx = Math.round(i * 57 - off2)
      ctx.fillRect(sx, gy + 26, 5, 2)
      ctx.fillRect(sx + 32, gy + 44, 3, 2)
    }

    // 前景草：压在画面最底部，做出层次
    ctx.fillStyle = 'rgba(0,0,0,0.22)'
    const off3 = (this.scrollX * 1.8) % 46
    for (let i = -1; i * 46 - off3 < VW + 46; i++) {
      const fx = Math.round(i * 46 - off3)
      const hh = 6 + ((i * 7) % 5)
      ctx.fillRect(fx, VH - hh, 3, hh)
      ctx.fillRect(fx + 5, VH - hh - 2, 2, hh + 2)
    }
  },
  drawMountains(scene, gy) {
    const ctx = this.ctx
    const VW = this.VW
    const w = 140
    const fo = (this.scrollX * 0.15) % w
    // 山际线压低：留出天空给背景景点当"底"
    const peakH = Math.round(this.VH * 0.30)

    for (let i = -1; i * w - fo < VW + w; i++) {
      const mx = Math.round(i * w - fo)
      const peakX = mx + 70
      const peakY = gy - peakH + (Math.abs(i) % 2) * 9

      // 受光面（左）
      ctx.fillStyle = scene.mtnLight
      ctx.beginPath()
      ctx.moveTo(mx, gy)
      ctx.lineTo(peakX, peakY)
      ctx.lineTo(peakX + 10, gy)
      ctx.fill()

      // 背光面（右）
      ctx.fillStyle = scene.mtnDark
      ctx.beginPath()
      ctx.moveTo(peakX, peakY)
      ctx.lineTo(mx + w, gy)
      ctx.lineTo(peakX + 10, gy)
      ctx.fill()

      // 雪顶
      if (scene.snowCap) {
        ctx.fillStyle = '#ffffff'
        ctx.beginPath()
        ctx.moveTo(peakX, peakY)
        ctx.lineTo(peakX - 13, peakY + 19)
        ctx.lineTo(peakX + 13, peakY + 19)
        ctx.fill()
      }
    }

    // 山脚雾带（压在山与丘陵之间，制造纵深）
    ctx.fillStyle = 'rgba(255,255,255,0.07)'
    ctx.fillRect(0, gy - 30, VW, 12)
    ctx.fillStyle = 'rgba(255,255,255,0.045)'
    ctx.fillRect(0, gy - 17, VW, 10)
  },

  drawHills(scene, gy) {
    const ctx = this.ctx
    const VW = this.VW
    const w = 120
    const ho = (this.scrollX * 0.45) % w
    // 丘陵也同步压一档，保持"远山比近丘高"的层次
    const h = Math.round(this.VH * 0.21)

    for (let i = -1; i * w - ho < VW + w; i++) {
      const hx = Math.round(i * w - ho)

      ctx.fillStyle = scene.hillDark
      ctx.beginPath()
      ctx.moveTo(hx, gy)
      ctx.lineTo(hx + 60, gy - h)
      ctx.lineTo(hx + 120, gy)
      ctx.fill()

      ctx.fillStyle = scene.hillLight
      ctx.beginPath()
      ctx.moveTo(hx + 14, gy)
      ctx.lineTo(hx + 60, gy - h + 12)
      ctx.lineTo(hx + 100, gy)
      ctx.fill()

      // 树：按受光坡面的实际高度落位，不能写死山尖高度（否则会飘在空中）
      if (scene.treeType && scene.treeType !== 'none') {
        const offsets = [28, 60, 92]
        for (let t = 0; t < 3; t++) {
          const dx = offsets[t]
          const surfaceY = this.hillSurfaceY(dx, gy, h)
          this.drawTree(hx + dx - 5, surfaceY - 19, scene.treeType)
        }
      }
    }
  },

  // 受光三角（14,gy)-(60,gy-h+12)-(100,gy) 在某个 x 偏移处的地表 y
  hillSurfaceY(dx, gy, h) {
    const peakH = h - 12
    let ratio
    if (dx <= 60) ratio = (dx - 14) / 46
    else ratio = (100 - dx) / 40
    ratio = Math.max(0, Math.min(1, ratio))
    return gy - Math.round(ratio * peakH)
  },

  drawTree(x, y, type) {
    const ctx = this.ctx
    if (type === 'pine') {
      ctx.fillStyle = '#3e2723'
      ctx.fillRect(x + 4, y + 12, 3, 7)
      ctx.fillStyle = '#1b4332'
      ctx.fillRect(x, y + 8, 11, 4)
      ctx.fillRect(x + 1, y + 4, 9, 4)
      ctx.fillRect(x + 3, y, 5, 4)
      ctx.fillStyle = '#40916c'
      ctx.fillRect(x + 1, y + 8, 3, 3)
      ctx.fillRect(x + 2, y + 4, 3, 3)
    } else if (type === 'broadleaf') {
      ctx.fillStyle = '#4a2c11'
      ctx.fillRect(x + 5, y + 11, 3, 8)
      ctx.fillStyle = '#2d6a4f'
      ctx.fillRect(x + 1, y + 2, 11, 10)
      ctx.fillStyle = '#52b788'
      ctx.fillRect(x + 2, y + 1, 7, 6)
      ctx.fillStyle = '#95d5b2'
      ctx.fillRect(x + 3, y + 2, 3, 3)
    } else if (type === 'dead') {
      ctx.fillStyle = '#212529'
      ctx.fillRect(x + 5, y + 5, 2, 14)
      ctx.fillRect(x + 2, y + 7, 3, 1)
      ctx.fillRect(x + 7, y + 4, 3, 1)
    }
  },

  drawGround(scene, gy, VW, VH) {
    const ctx = this.ctx
    ctx.fillStyle = scene.ground
    ctx.fillRect(0, gy, VW, VH - gy)

    // 高光边
    ctx.fillStyle = scene.groundTop
    ctx.fillRect(0, gy, VW, 5)

    // 道路（横向带）
    const roadY = gy + Math.round((VH - gy) * 0.5)
    ctx.fillStyle = scene.road
    ctx.fillRect(0, roadY, VW, 7)
    ctx.fillStyle = 'rgba(255,255,255,0.28)'
    const dash = (this.scrollX * 1.4) % 26
    for (let i = -1; i * 26 - dash < VW + 26; i++) {
      ctx.fillRect(Math.round(i * 26 - dash), roadY + 2, 12, 2)
    }

    // 纹理
    ctx.fillStyle = 'rgba(0,0,0,0.22)'
    const go = (this.scrollX * 1.2) % 20
    for (let i = -1; i * 20 - go < VW + 20; i++) {
      const gx = Math.round(i * 20 - go)
      ctx.fillRect(gx, gy + 10, 10, 3)
      ctx.fillRect(gx + 8, gy + 30, 6, 2)
    }
  },

  // 景点造型：老的 12 种复用，新增 8 种只给背景景点用
  drawHero(shape, x, gy, ratio) {
    const HERO_ONLY = {
      argonath: 1, white_city: 1, mesa: 1, radar: 1,
      incinerator: 1, pagoda: 1, waterfall_cave: 1, taoist_temple: 1
    }
    if (!HERO_ONLY[shape]) {
      this.drawLandmark(shape, x, gy, ratio)
      return
    }
    this.drawHeroShape(shape, x, gy, ratio)
  },

  drawHeroShape(shape, x, gy, ratio) {
    const ctx = this.ctx

    if (shape === 'argonath') {
      // 阿苟纳斯双王巨像：两岸各一尊
      ctx.fillStyle = '#3d405b'
      ctx.fillRect(x - 10, gy - 96, 22, 96)
      ctx.fillRect(x + 44, gy - 96, 22, 96)
      ctx.fillStyle = '#5e6472'
      ctx.fillRect(x - 6, gy - 88, 8, 70)
      ctx.fillRect(x + 48, gy - 88, 8, 70)
      ctx.fillStyle = '#8d99ae'
      ctx.fillRect(x - 4, gy - 104, 10, 12)
      ctx.fillRect(x + 50, gy - 104, 10, 12)
    } else if (shape === 'white_city') {
      // 白城：七层同心城墙
      for (let t = 0; t < 5; t++) {
        const w = 64 - t * 10
        ctx.fillStyle = t % 2 ? '#dee2e6' : '#f8f9fa'
        ctx.fillRect(x + (64 - w) / 2, gy - 18 - t * 15, w, 15)
      }
      ctx.fillStyle = '#f8f9fa'
      ctx.fillRect(x + 26, gy - 108, 10, 30)
      ctx.fillStyle = '#ced4da'
      ctx.fillRect(x + 32, gy - 108, 4, 30)
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(x + 28, gy - 114, 6, 6)
    } else if (shape === 'mesa') {
      // 长老孤峰：平顶岩柱
      ctx.fillStyle = '#6d7b84'
      ctx.fillRect(x, gy - 96, 46, 96)
      ctx.fillStyle = '#8d9aa3'
      ctx.fillRect(x + 3, gy - 96, 16, 96)
      ctx.fillStyle = '#4a585f'
      ctx.fillRect(x, gy - 100, 46, 8)
      ctx.fillStyle = '#3a444a'
      ctx.fillRect(x + 10, gy - 70, 8, 20)
    } else if (shape === 'radar') {
      // 气象站：球形雷达穹顶
      ctx.fillStyle = '#adb5bd'
      ctx.fillRect(x + 14, gy - 40, 8, 40)
      ctx.fillRect(x + 30, gy - 40, 8, 40)
      ctx.fillStyle = '#e9ecef'
      ctx.fillRect(x + 6, gy - 62, 40, 24)
      ctx.fillStyle = '#dee2e6'
      ctx.fillRect(x + 10, gy - 70, 32, 10)
      ctx.fillStyle = '#495057'
      ctx.fillRect(x + 24, gy - 88, 3, 20)
      ctx.fillStyle = ratio > 0.5 ? '#ffd166' : '#adb5bd'
      ctx.fillRect(x + 25, gy - 91, 4, 4)
    } else if (shape === 'incinerator') {
      // 焚化炉：高烟囱 + 炉口火光
      ctx.fillStyle = '#6c757d'
      ctx.fillRect(x + 16, gy - 120, 16, 120)
      ctx.fillStyle = '#adb5bd'
      ctx.fillRect(x + 16, gy - 120, 5, 120)
      ctx.fillStyle = '#495057'
      ctx.fillRect(x + 12, gy - 124, 24, 6)
      ctx.fillStyle = '#ff8800'
      ctx.fillRect(x + 20, gy - 18, 8, 8)
      ctx.fillStyle = '#ffd166'
      ctx.fillRect(x + 22, gy - 16, 4, 4)
    } else if (shape === 'pagoda') {
      // 大雁塔式宝塔
      for (let t = 0; t < 6; t++) {
        const w = 46 - t * 6
        ctx.fillStyle = t % 2 ? '#8d6e63' : '#a1887f'
        ctx.fillRect(x + (46 - w) / 2, gy - 20 - t * 15, w, 12)
      }
      ctx.fillStyle = '#d4ac0d'
      ctx.fillRect(x + 21, gy - 112, 4, 14)
    } else if (shape === 'waterfall_cave') {
      // 水帘洞：崖壁 + 瀑布 + 洞口
      ctx.fillStyle = '#145a32'
      ctx.fillRect(x - 6, gy - 100, 60, 100)
      ctx.fillStyle = '#1e8449'
      ctx.fillRect(x - 2, gy - 96, 18, 96)
      ctx.fillStyle = '#a9dfbf'
      ctx.fillRect(x + 22, gy - 76, 12, 76)
      ctx.fillStyle = '#ffffff'
      for (let wy = 0; wy < 60; wy += 14) {
        ctx.fillRect(x + 25, gy - 72 + ((wy + Math.floor(this.frame / 14)) % 62), 3, 6)
      }
      ctx.fillStyle = '#0b3d24'
      ctx.fillRect(x + 12, gy - 22, 20, 22)
    } else if (shape === 'taoist_temple') {
      // 五庄观：青瓦道观
      ctx.fillStyle = '#6e8b3d'
      ctx.fillRect(x + 8, gy - 52, 34, 52)
      ctx.fillStyle = '#3f5b25'
      ctx.fillRect(x + 8, gy - 52, 34, 6)
      ctx.fillStyle = '#4d4d00'
      ctx.fillRect(x - 2, gy - 62, 54, 10)
      ctx.fillRect(x + 4, gy - 70, 42, 8)
      ctx.fillStyle = '#c9b37e'
      ctx.fillRect(x + 20, gy - 30, 10, 30)
      ctx.fillStyle = '#f1c40f'
      ctx.fillRect(x + 12, gy - 42, 6, 6)
      ctx.fillRect(x + 32, gy - 42, 6, 6)
    }
  },

  draw() {
    const ctx = this.ctx
    if (!ctx) return

    const VW = this.VW
    const VH = this.VH
    const scene = this.scene || SCENES.lotr[0]
    const ratio = this.ratio || 0
    const gy = Math.round(VH * 0.667)

    ctx.setTransform(this.dpr * PX, 0, 0, this.dpr * PX, 0, 0)
    ctx.clearRect(0, 0, VW, VH)

    // ---- 1-6. 背景：bg2d v7（天空/彩蛋/远山/精雕建筑/森林/材质路面）----
    const d = new Date(Date.now() + 28800000)
    const hourFloat = d.getUTCHours() + d.getUTCMinutes() / 60
    const bgState = bg2d.renderBackground(ctx, VW, VH, {
      scene,
      themeId: this.snap && this.snap.themeId,
      frame: this.frame,
      scrollX: this.scrollX,
      hour: hourFloat,
      ratio,
      dayFrac: ratio,
      weather: this.weather
    })

    // ---- 4. 项目自己的精雕景点（bg2d 已内置 wind_farm / rivendell / pagoda）----
    if (bgState.builtIn === false) {
      this.drawHero(scene.shape, Math.round(VW * 0.82 - ratio * VW * 0.26), gy, ratio)
    }

    // ---- 6.5 通用幻化层：天气滤镜 + 粒子（与 IP 解耦） ----
    this.drawCosmeticOverlay(VW, VH, gy)

    // ---- 7. 场景标签（画进 canvas，避免被原生组件遮挡）----
    if (!this.light) this.light = road.at(this.snap && this.snap.themeId, Date.now())
    road.tint(ctx,this.light,VW,VH)
    if (this.talkUntil && this.data.roadTalk) {
      this.drawParty(VW,VH,gy)
      bg2d.renderForeground(ctx, VW, VH, { frame: this.frame, hour: hourFloat, light: bgState.light, weather: this.weather, themeId: this.snap && this.snap.themeId })
      return
    }
    const label = (scene.name || '') + ' · ' + (this.light.night ? this.light.world.lamp : this.light.title) + (this.weather ? ' · ' + this.weather.name : '')
    ctx.font = '10px "Courier New", monospace'
    const tw = ctx.measureText ? ctx.measureText(label).width : label.length * 9
    ctx.fillStyle = 'rgba(18, 15, 14, 0.85)'
    ctx.fillRect(10, 8, Math.round(tw) + 16, 22)
    if (ctx.strokeRect) {
      ctx.strokeStyle = '#8c7853'
      ctx.lineWidth = 2
      ctx.strokeRect(10, 8, Math.round(tw) + 16, 22)
    }
    ctx.fillStyle = '#e6d5b8'
    ctx.fillText(label, 18, 24)

    // ---- 8. 角色（保留项目原有旅人模型，只按背景坡面采样脚底高度）----
    this.drawParty(VW,VH,gy)

    // ---- 9. 顶层天气滤镜与分叉大闪电（bg2d 前景层）----
    bg2d.renderForeground(ctx, VW, VH, { frame: this.frame, hour: hourFloat, light: bgState.light, weather: this.weather, themeId: this.snap && this.snap.themeId })
  },

  drawParty(VW,VH,gy) {
    const ctx=this.ctx
    const scale = this.travelerScale()
    const comp = this.activeCompanion()
    const center = Math.round(VW * (comp ? 0.64 : 0.5))
    const talking = !!(comp && this.talkUntil && this.data.roadTalk)
    const age = talking ? this.motionTime-this.gestureStart : 0
    const approach = talking ? Math.max(0,Math.min(1,age/600,(7000-age)/600)) : 0
    const vis = this.visibleItems || (this.snap && this.snap.items) || {}
    const carrier = this.snap.themeId === 'death_stranding' && !!vis['i-carrier']
    const gap = carrier ? 72 : (this.snap.themeId === 'death_stranding' && !!vis['i-odradek'] ? 60 : 54)
    const peerX = center - (gap-Math.round((gap>=60?5:7)*approach))*scale
    // 人物与同伴各自采样脚下的坡面高度（起伏路面 ±4px，与 bg2d 共享 roadOffsetAt）
    const scrollX = Number(this.scrollX) || 0
    const gyi = Math.round(Number(gy) || 0)
    const heroFloor = Math.min(VH - 5, gyi + 18 + bg2d.roadOffsetAt(center + scrollX))
    const peerFloor = Math.min(VH - 5, gyi + 18 + bg2d.roadOffsetAt(peerX + scrollX))
    if (comp) this.drawTraveler(peerX,peerFloor,scale,comp,talking)
    this.drawTraveler(center,heroFloor,scale,false,talking)
    if (talking && age>=500 && age<6450) {
      const reply = age>=2800
      const text = reply ? this.data.roadTalk.reply : this.data.roadTalk.question
      party.bubble(ctx,VW,reply?peerX:center,(reply?peerFloor:heroFloor)-48*scale,text)
    }
  },

  // 远景地标：全是矩形拼的，跟着进度从远处靠近（像素风不需要矢量）
  drawLandmark(type, x, gy, ratio) {
    const ctx = this.ctx
    if (!type) return

    if (type === 'hobbit_holes') {
      ctx.fillStyle = '#3e2723'
      ctx.fillRect(x, gy - 26, 34, 26)
      ctx.fillStyle = '#f1c40f'
      ctx.fillRect(x + 5, gy - 18, 10, 12)
      ctx.fillRect(x + 20, gy - 15, 7, 9)
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(x + 7, gy - 14, 2, 2)
    } else if (type === 'weathertop') {
      ctx.fillStyle = '#2c3e50'
      ctx.fillRect(x, gy - 62, 34, 62)
      ctx.fillStyle = '#17202a'
      ctx.fillRect(x + 4, gy - 72, 8, 12)
      ctx.fillRect(x + 20, gy - 68, 10, 10)
      ctx.fillStyle = '#0f1620'
      ctx.fillRect(x + 14, gy - 40, 6, 10)
    } else if (type === 'rivendell') {
      ctx.fillStyle = '#ecf0f1'
      ctx.fillRect(x + 8, gy - 80, 12, 80)
      ctx.fillRect(x + 4, gy - 86, 20, 6)
      ctx.fillStyle = '#3498db'
      ctx.fillRect(x + 26, gy - 66, 8, 66)
      ctx.fillRect(x + 38, gy - 52, 5, 52)
    } else if (type === 'moria_pillars') {
      for (let p = 0; p < 3; p++) {
        const px = x + p * 30
        ctx.fillStyle = '#1c2833'
        ctx.fillRect(px, 0, 12, gy)
        ctx.fillStyle = '#273746'
        ctx.fillRect(px - 2, 0, 16, 10)
      }
    } else if (type === 'barad_dur') {
      ctx.fillStyle = '#0d0606'
      ctx.fillRect(x, gy - 105, 26, 105)
      ctx.fillRect(x - 4, gy - 118, 8, 20)
      ctx.fillRect(x + 22, gy - 118, 8, 20)
      const glow = 3 + Math.floor(ratio * 5)
      ctx.fillStyle = '#ff3d00'
      ctx.fillRect(x + 13 - glow, gy - 112, glow * 2, 6)
      ctx.fillStyle = '#ffea00'
      ctx.fillRect(x + 11, gy - 111, 4, 4)
    } else if (type === 'knot_city') {
      ctx.fillStyle = '#5c6b73'
      ctx.fillRect(x, gy - 62, 50, 62)
      ctx.fillStyle = '#7fd3ff'
      ctx.fillRect(x + 6, gy - 50, 4, 34)
      ctx.fillRect(x + 20, gy - 50, 4, 34)
      ctx.fillRect(x + 34, gy - 50, 4, 34)
      ctx.fillStyle = '#8fa0aa'
      ctx.fillRect(x + 8, gy - 70, 8, 8)
    } else if (type === 'wind_farm') {
      ctx.fillStyle = '#8d9aa3'
      ctx.fillRect(x + 8, gy - 52, 3, 52)
      ctx.fillRect(x + 34, gy - 42, 3, 42)
      ctx.fillStyle = '#cfd8dc'
      ctx.fillRect(x - 8, gy - 54, 28, 3)
      ctx.fillRect(x + 16, gy - 54, 26, 3)
      ctx.fillRect(x + 26, gy - 44, 22, 3)
    } else if (type === 'snow_peak') {
      ctx.fillStyle = '#e8eef4'
      ctx.fillRect(x + 14, gy - 30, 24, 30)
      ctx.fillRect(x + 6, gy - 18, 40, 18)
      ctx.fillStyle = '#b7c6d4'
      ctx.fillRect(x + 20, gy - 46, 12, 18)
    } else if (type === 'tar_rig') {
      ctx.fillStyle = '#1a1210'
      ctx.fillRect(x - 6, gy - 20, 8, 20)
      ctx.fillRect(x + 34, gy - 20, 8, 20)
      ctx.fillStyle = '#2a1f1c'
      ctx.fillRect(x - 10, gy - 34, 62, 14)
      ctx.fillStyle = '#c0392b'
      ctx.fillRect(x + 18, gy - 44, 4, 12)
    } else if (type === 'changan_gate') {
      ctx.fillStyle = '#a04000'
      ctx.fillRect(x, gy - 46, 52, 46)
      ctx.fillStyle = '#7e5109'
      ctx.fillRect(x - 8, gy - 56, 68, 10)
      ctx.fillStyle = '#4d3b1a'
      ctx.fillRect(x + 19, gy - 26, 14, 26)
      ctx.fillStyle = '#d4ac0d'
      ctx.fillRect(x + 2, gy - 20, 6, 6)
      ctx.fillRect(x + 44, gy - 20, 6, 6)
    } else if (type === 'yellow_wind') {
      ctx.fillStyle = '#6d4c41'
      ctx.fillRect(x, gy - 30, 32, 30)
      ctx.fillRect(x + 24, gy - 46, 16, 46)
      ctx.fillStyle = '#c0a16b'
      ctx.fillRect(x + 6, gy - 38, 10, 8)
    } else if (type === 'flame_mountain') {
      ctx.fillStyle = '#3a1008'
      ctx.fillRect(x + 6, gy - 26, 40, 26)
      ctx.fillRect(x + 14, gy - 46, 24, 20)
      ctx.fillStyle = '#ff6d00'
      ctx.fillRect(x + 18, gy - 50, 16, 6)
      ctx.fillStyle = '#ffea00'
      ctx.fillRect(x + 22, gy - 52, 8, 3)
    } else if (type === 'lingshan') {
      const tiers = 4
      for (let t = 0; t < tiers; t++) {
        const w = 46 - t * 9
        ctx.fillStyle = t % 2 ? '#9a7d0a' : '#c9a227'
        ctx.fillRect(x + (46 - w) / 2, gy - 18 - t * 16, w, 12)
      }
      ctx.fillStyle = '#ffe082'
      ctx.fillRect(x + 21, gy - 88, 4, 12)
    }
  },

  activeCompanion() {
    const snap = this.snap
    if (!snap) return null
    const comps = snap.companions || {}
    const benched = snap.benched || {}
    if (snap.leadCompanion && comps[snap.leadCompanion] && !benched[snap.leadCompanion]) {
      return comps[snap.leadCompanion]
    }
    const ids = Object.keys(comps)
    for (let i = 0; i < ids.length; i++) {
      if (!benched[ids[i]]) return comps[ids[i]]
    }
    return null
  },

  refreshLight(now) {
    this.lightMinute = Math.floor(now / 60000)
    const next = road.at(this.snap && this.snap.themeId,now)
    if (next.id !== (this.light && this.light.id) || next.title !== (this.light && this.light.title) || !this.snap || this.talkPartner !== this.activeCompanion()) {
      this.talkPartner = this.activeCompanion()
      const kit=this.talkPartner && party.styleOf(this.talkPartner.id,next.id)
      this.talkUntil = 0
      this.setData({roadTalk:null,partyName:kit?this.talkPartner.name:'',partyGear:kit?kit.label:''})
    }
    this.light = next
  },

  // 点按「天象」：在本境天象与已解锁天象之间循环切换（任务/委托链解锁）
  onWeatherTap() {
    const snap = this.snap
    if (!snap) return
    const themeId = snap.themeId
    const opts = weatherMod.options(themeId)
    if (opts.length <= 1) {
      wx.showToast({ title: '完成支线任务与天象委托链可解锁更多天象', icon: 'none' })
      return
    }
    let idx = 0
    for (let i = 0; i < opts.length; i++) {
      if (opts[i].equipped) { idx = i; break }
    }
    const next = opts[(idx + 1) % opts.length]
    const r = weatherMod.equip(themeId, next.id)
    if (!r.ok) {
      wx.showToast({ title: r.reason || '无法切换', icon: 'none' })
      return
    }
    this.refresh()
    wx.showToast({ title: '天象：' + next.name, icon: 'none' })
  },

  onGesture() {
    this.gesture = gestures[this.gestureIndex % gestures.length]
    this.gestureIndex++
    if (this.talkUntil) {
      this.talkUntil=0
      this.setData({roadTalk:null})
    }
    if (this.gesture === 'wave' && this.light) {
      const roadTalk = road.exchange(this.light,this.activeCompanion())
      this.talkUntil = roadTalk ? (this.motionTime || 0) + 7000 : 0
      this.setData({roadTalk})
    }
    this.gestureStart = this.motionTime || 0
    this.gestureEnd = this.gestureStart + traveler.durations[this.gesture]
    this.setData({nextAction:['挥手','跳跃','小跑','休息'][this.gestureIndex % gestures.length]})
  },

  travelerScale() { return this.VW >= 300 && this.VH >= 190 ? 2 : 1 },

  drawTraveler(x, floor, scale, companion, talking) {
    const world = this.snap && this.snap.themeId
    const equipment = (this.cos && this.cos.equipped) || {}
    const selected = companion ? equipment.companion : equipment.cloak
    const suit = selected && selected.id !== 'cloak-default' && selected.id !== 'comp-default' ? selected : null
    const style = companion && party.styleOf(companion.id,world)
    const look = (style && style.look) || {}
    const weather = party.weather(this.scene,equipment)
    const t = this.motionTime || 0
    const age = t-this.gestureStart
    const offset = ((traveler.profiles[world] || {}).walk || 84) * 5
    let action = this.gesture || 'walk'
    let elapsed = this.gesture ? Math.max(0,age-(companion?140:0)) : t+(companion?offset:0)
    const responding = talking && companion && age>=2800 && age<4240
    if (talking) {
      const walking = companion && (age<600 || age>6400)
      action = walking?'walk':responding || (!companion && age<1440)?'wave':'listen'
      elapsed = responding?age-2800:age
    }
    if (style && style.animal) {
      party.horse(this.ctx,x,floor,scale,action,elapsed,style,weather,responding,suit && suit.robe)
      return
    }
    const ctx=party.surface(this.ctx,x,floor,style?style.height:100,!!(talking&&!companion&&age>240&&age<6500))
    const body = companion ? (suit && suit.robe) || look.body || '#9862a5' : suit && suit.color
    const vis = this.visibleItems || (this.snap && this.snap.items) || {}
    const scanner = world==='death_stranding' && !!vis['i-odradek']
    const lamp = scanner ? road.scanner : road.draw
    const lit = !companion && this.light && (this.light.night || scanner)
    const poseObj = !companion ? traveler.pose(action,elapsed,world) : null
    const dy = poseObj ? poseObj.dy : 0
    if (!companion) equip2d.drawUnder(ctx,world,vis,x,floor,scale,poseObj,elapsed,this.light)
    if (lit) lamp(ctx,this.light,x,floor,scale,dy,elapsed,true)
    traveler.draw(ctx,x,floor,scale,action,elapsed,{
      world,style,weather,body,trim:(suit && suit.trim) || look.trim,
      hair:look.hair,badge:!companion && Object.keys(vis).length>0
    })
    if (!companion) equip2d.drawOver(ctx,world,vis,x,floor,scale,poseObj,elapsed,this.light)
    if (lit) lamp(ctx,this.light,x,floor,scale,dy,elapsed,false)
  },
  /* ============================ 交互 ============================ */
  // 步数只由「微信运动」同步写入，这里不再提供任何手动加步数入口
  // 「旅途统计」内页：今日/累计步数、旅程日志、路线地图入口
  goStats() {
    wx.navigateTo({ url: '/pages/index/index' })
  },

  onExitDemo() {
    getApp().exitDemo()
  },

  goTasks() {
    wx.navigateTo({ url: '/pages/tasks/tasks' })
  },

  goSpots() {
    wx.navigateTo({ url: '/pages/spots/spots' })
  },

  goQuest() {
    wx.navigateTo({ url: '/pages/quest/quest' })
  },

  goBoard() {
    wx.navigateTo({ url: '/pages/board/board' })
  },

  goColor() {
    wx.navigateTo({ url: '/pages/color/color' })
  },

  goTrial() {
    wx.navigateTo({ url: '/pages/trial/trial' })
  },

  goCosmetic() {
    wx.navigateTo({ url: '/pages/cosmetic/cosmetic' })
  },

  goDaily() {
    wx.navigateTo({ url: '/pages/daily/daily' })
  },

  goRoster() {
    wx.navigateTo({ url: '/pages/roster/roster' })
  },

  goWalk() {
    const p = this.data.pendingWalk
    wx.navigateTo({ url: '/pages/walk/walk' + (p ? '?spotId=' + p.id : '') })
  },

  // 顶部世界切换：走 selectJourney 的规则（当前任务没走完会被拒）
  onWorldTap(e) {
    const id = e.currentTarget.dataset.id
    if (this.snap && this.snap.themeId === id) return

    const res = journey.selectJourney(id)
    if (!res.ok) {
      wx.showToast({ title: res.reason || '切换失败', icon: 'none' })
      return
    }
    this.refresh()
    wx.showToast({ title: '切换到《' + (this.snap.theme ? this.snap.theme.name : '') + '》', icon: 'none' })
  },

  onEquipTap(e) {
    const it = this.data.equips[Number(e.currentTarget.dataset.i)]
    if (!it) return
    if (it.empty) {
      wx.showModal({
        title: '装备位空着',
        content: '可通过「支线任务」拍照打卡，或在「旅途委托板」消耗行动力解锁装备。',
        confirmText: '去委托板',
        cancelText: '知道了',
        success: (r) => { if (r.confirm) this.goBoard() }
      })
      return
    }
    const lines = [
      '常驻效率：+' + it.bonus + '%（拥有即生效）',
      '佩戴部位：' + (it.slotLabel || '随身装备'),
      '画布效果：' + (it.effect || '随身展示'),
      '当前外观：' + (it.shown ? '已佩戴展示' : '已隐藏（加成仍生效）')
    ]
    if (it.note) lines.push('', it.note)
    wx.showModal({
      title: it.name,
      content: lines.join('\n'),
      confirmText: it.shown ? '隐藏展示' : '佩戴展示',
      cancelText: '关闭',
      success: (r) => {
        if (!r.confirm) return
        const next = equipView.toggleShown(it.id)
        this.refresh()
        wx.showToast({ title: it.name + (next ? ' 已佩戴展示' : ' 已隐藏展示'), icon: 'none' })
      }
    })
  },

  onCompTap(e) {
    const c = this.data.comps[Number(e.currentTarget.dataset.i)]
    if (!c) return
    if (c.empty) {
      wx.showModal({
        title: '伙伴位空着',
        content: '可通过「支线任务」拍照打卡，或在「旅途委托板」邀请同行伙伴。',
        confirmText: '去委托板',
        cancelText: '知道了',
        success: (r) => { if (r.confirm) this.goBoard() }
      })
      return
    }
    try {
      if (!c.active) {
        journey.setLeadCompanion(c.id)
        this.refresh()
        wx.showToast({ title: c.name + ' 上场并设为画布随行', icon: 'none' })
      } else if (!c.lead) {
        journey.setLeadCompanion(c.id)
        this.refresh()
        wx.showToast({ title: '画布随行已切换为 ' + c.name, icon: 'none' })
      } else {
        journey.setCompanionActive(c.id, false)
        this.refresh()
        wx.showToast({ title: c.name + ' 暂休整（其余上场伙伴照常生效）', icon: 'none' })
      }
    } catch (err) {
      console.error('[game] 切换伙伴失败', err)
    }
  }
})

















