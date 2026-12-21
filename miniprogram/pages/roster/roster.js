// pages/roster/roster.js —— 3D 像素人物图鉴：360° 拖动观察 / 多部位装备同时穿戴 / 同伴随行切换
const journey = require('../../journey/index')
const roster = require('../../journey/roster')
const cosmetics = require('../../journey/cosmetics')
const equipView = require('../../utils/equip-view')
const voxel3d = require('../../utils/voxel3d')
const voxelModels = require('../../utils/voxel-models')

const DEFAULT_YAW = 0.48
const DEFAULT_PITCH = 0.22
const ZOOM_STEPS = [1.0, 1.35, 1.75]

Page({
  data: {
    worlds: [],
    themeId: 'death_stranding',
    activeWorldId: 'death_stranding',
    leadId: '',
    r: null,
    selId: 'main',
    sel: null,
    holding: '',
    wornCount: 0,
    wornTip: '',
    action: 'idle',
    autoSpin: true,
    zoomIndex: 0,
    zoomLabel: '1×',
    angleText: '正面 3/4'
  },

  onLoad() {
    this.startTs = Date.now()
    this.lastTs = this.startTs
    this.yaw = DEFAULT_YAW
    this.pitch = DEFAULT_PITCH
    this.zoom = ZOOM_STEPS[0]
    this.velYaw = 0
    this.dragging = false
    this.pinchDist = 0
    this._running = false
    this.selectedWorld = ''
    this.renderer = voxel3d.createRenderer(104, 88)
  },

  onReady() {
    this.initCanvas()
  },

  onShow() {
    this.load()
    if (!this.canvas || !this.ctx) this.initCanvas()
    if (this.canvas && this.ctx && !this._running) this.loop()
  },

  onUnload() {
    if (this.rafId && this.canvas && this.canvas.cancelAnimationFrame) {
      this.canvas.cancelAnimationFrame(this.rafId)
    }
    this.canvas = null
    this.ctx = null
    this._running = false
  },

  onHide() {
    if (this.rafId && this.canvas && this.canvas.cancelAnimationFrame) {
      this.canvas.cancelAnimationFrame(this.rafId)
      this.rafId = null
    }
    this._running = false
  },

  /* ---------------- 数据 ---------------- */
  load() {
    let snap = null
    try { snap = journey.snapshot() } catch (e) { snap = null }
    let cos = null
    try { cos = cosmetics.snapshot() } catch (e) { cos = null }
    this.cos = cos

    const activeWorldId = snap ? snap.themeId : 'death_stranding'
    const themeId = this.selectedWorld || activeWorldId
    const worldSnap = snap && snap.themeId === themeId ? snap : null
    const r = roster.build(themeId, worldSnap)
    const worlds = roster.all(snap)
    const leadId = (worldSnap && worldSnap.leadCompanion) || ''

    // 给装备补上部位与当前佩戴状态（支持同世界多件同时穿戴）
    const wornMap = {}
    let wornCount = 0
    r.items = (r.items || []).map(function (it) {
      const info = equipView.infoOf(it.id, it.name)
      const worn = !!(it.unlocked && equipView.isShown(it.id))
      if (worn) {
        wornMap[it.id] = true
        wornCount++
      }
      return Object.assign({}, it, {
        slotLabel: info.slotLabel,
        effect: info.effect,
        note: info.note,
        worn: worn,
        bonusText: Math.round((Number(it.percent) || 0) * 100)
      })
    })

    r.companions = (r.companions || []).map(function (c) {
      return Object.assign({}, c, {
        lead: !!(c.unlocked && c.equipped && leadId === c.id),
        bonusText: Math.round((Number(c.bonusPercent) || 0) * 100)
      })
    })

    const sel = this.pick(r, this.data.selId)
    this.wornMap = wornMap
    const firstWorn = Object.keys(wornMap)[0] || ''

    const wornTip = wornCount
      ? ('已穿戴 ' + wornCount + ' 件装备 · 单指拖动 360° 观察细节')
      : '单指拖动旋转 360° · 上下调整俯仰视角'

    this.setData({
      worlds: worlds,
      themeId: themeId,
      activeWorldId: activeWorldId,
      leadId: leadId,
      r: r,
      selId: sel ? sel.id : 'main',
      sel: sel,
      holding: firstWorn,
      wornCount: wornCount,
      wornTip: wornTip
    })
    if (this.ctx) this.render(Date.now())
  },

  pick(r, id) {
    if (!r) return null
    if (id === 'main') return r.hero
    const c = r.companions.filter(function (x) { return x.id === id })[0]
    if (c && c.unlocked) return c
    return r.hero
  },

  /* ---------------- 交互：选人 / 穿戴 / 随行 ---------------- */
  onWorld(e) {
    const id = e.currentTarget.dataset.id
    this.selectedWorld = id
    this.setData({ themeId: id, selId: 'main' })
    this.load()
  },

  onPick(e) {
    const id = e.currentTarget.dataset.id
    const r = this.data.r
    if (!r) return
    const c = id === 'main' ? r.hero : r.companions.filter(function (x) { return x.id === id })[0]
    if (!c) return
    if (!c.unlocked) {
      wx.showToast({ title: '可在支线打卡或旅途委托板解锁', icon: 'none' })
      return
    }
    this.setData({ selId: c.id, sel: c })
    if (this.ctx) this.render(Date.now())
  },

  onHold(e) {
    return this.onToggleEquip(e)
  },

  onToggleEquip(e) {
    const id = e.currentTarget.dataset.id
    const item = (this.data.r && this.data.r.items || []).filter(function (x) { return x.id === id })[0]
    if (!item) return
    if (!item.unlocked) {
      wx.showToast({ title: '可在支线打卡或旅途委托板解锁', icon: 'none' })
      return
    }
    const next = equipView.toggleShown(id)
    this.load()
    wx.showToast({
      title: item.name + (next ? ' 已穿戴（' + item.slotLabel + '）' : ' 已收起（加成仍生效）'),
      icon: 'none'
    })
  },

  onSetLead() {
    const sel = this.data.sel
    if (!sel || sel.kind !== 'companion' || !sel.unlocked) return
    if (this.data.themeId !== this.data.activeWorldId) {
      wx.showToast({ title: '仅当前进行中的世界可设置画布随行', icon: 'none' })
      return
    }
    const res = journey.setLeadCompanion(sel.id)
    if (res && res.ok) {
      this.load()
      wx.showToast({ title: '画布主随行已设为 ' + sel.short, icon: 'none' })
    }
  },

  onToggleActive() {
    const sel = this.data.sel
    if (!sel || sel.kind !== 'companion' || !sel.unlocked) return
    if (this.data.themeId !== this.data.activeWorldId) {
      wx.showToast({ title: '仅当前进行中的世界可调整上下场', icon: 'none' })
      return
    }
    const next = !sel.equipped
    const res = journey.setCompanionActive(sel.id, next)
    if (res && res.ok) {
      this.load()
      wx.showToast({ title: sel.short + (next ? ' 已上场同行' : ' 已暂休整'), icon: 'none' })
    }
  },

  /* ---------------- 3D 视角与动作控制 ---------------- */
  onAction(e) {
    const act = e.currentTarget.dataset.act
    if (!act) return
    this.setData({ action: act })
  },

  onToggleSpin() {
    this.setData({ autoSpin: !this.data.autoSpin })
  },

  onFlipBack() {
    this.yaw += Math.PI
    this.velYaw = 0
    this.setData({ autoSpin: false })
    this.syncAngleText()
  },

  onCycleZoom() {
    const next = (this.data.zoomIndex + 1) % ZOOM_STEPS.length
    this.zoom = ZOOM_STEPS[next]
    this.setData({ zoomIndex: next, zoomLabel: this.zoom + '×' })
  },

  onResetView() {
    this.yaw = DEFAULT_YAW
    this.pitch = DEFAULT_PITCH
    this.zoom = ZOOM_STEPS[0]
    this.velYaw = 0
    this.setData({ zoomIndex: 0, zoomLabel: '1×', autoSpin: true })
    this.syncAngleText()
  },

  syncAngleText() {
    const norm = ((this.yaw % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)
    let text = '正面'
    if (norm > 0.35 && norm < 1.2) text = '右前 3/4'
    else if (norm >= 1.2 && norm < 2.0) text = '右侧面'
    else if (norm >= 2.0 && norm < 2.8) text = '右后 3/4'
    else if (norm >= 2.8 && norm < 3.5) text = '背面'
    else if (norm >= 3.5 && norm < 4.3) text = '左后 3/4'
    else if (norm >= 4.3 && norm < 5.1) text = '左侧面'
    else if (norm >= 5.1 && norm < 5.95) text = '左前 3/4'
    if (text !== this.data.angleText) this.setData({ angleText: text })
  },

  /* ---------------- 触控拖动（拦截页面滚动） ---------------- */
  onTouchStart(e) {
    const touches = (e && e.touches) || []
    if (!touches.length) return
    this.dragging = true
    this.velYaw = 0
    if (this.data.autoSpin) this.setData({ autoSpin: false })
    if (touches.length >= 2) {
      this.pinchDist = Math.hypot(
        touches[1].clientX - touches[0].clientX,
        touches[1].clientY - touches[0].clientY
      )
      this.pinchZoom = this.zoom
    } else {
      this.pinchDist = 0
      this.lastX = touches[0].clientX
      this.lastY = touches[0].clientY
    }
  },

  onTouchMove(e) {
    const touches = (e && e.touches) || []
    if (!touches.length) return
    if (touches.length >= 2) {
      const dist = Math.hypot(
        touches[1].clientX - touches[0].clientX,
        touches[1].clientY - touches[0].clientY
      )
      if (this.pinchDist > 8) {
        this.zoom = Math.max(0.75, Math.min(2.2, this.pinchZoom * (dist / this.pinchDist)))
      }
      return
    }
    const x = touches[0].clientX
    const y = touches[0].clientY
    const dx = x - (this.lastX || x)
    const dy = y - (this.lastY || y)
    this.lastX = x
    this.lastY = y
    this.yaw += dx * 0.014
    this.pitch = Math.max(-0.42, Math.min(0.92, this.pitch + dy * 0.011))
    this.velYaw = dx * 0.010
    this.syncAngleText()
  },

  onTouchEnd() {
    this.dragging = false
    this.pinchDist = 0
  },

  /* ---------------- 渲染循环 ---------------- */
  initCanvas() {
    const that = this
    const q = wx.createSelectorQuery().in(this)
    q.select('#stage').fields({ node: true, size: true }).exec(function (res) {
      const info = res && res[0]
      if (!info || !info.node) return
      const canvas = info.node
      const ctx = canvas.getContext('2d')
      const dpr = (wx.getWindowInfo && wx.getWindowInfo().pixelRatio) || 2
      canvas.width = Math.round(info.width * dpr)
      canvas.height = Math.round(info.height * dpr)
      that.canvas = canvas
      that.ctx = ctx
      that.dpr = dpr
      that.W = info.width
      that.H = info.height
      that.loop()
    })
  },

  loop() {
    const that = this
    if (that._running) return
    that._running = true
    that.lastTs = Date.now()

    function step() {
      if (!that.canvas || !that.ctx) { that._running = false; return }
      const now = Date.now()
      const dt = Math.min(60, Math.max(0, now - that.lastTs))
      that.lastTs = now
      if (!that.dragging) {
        if (that.data.autoSpin) {
          that.yaw += dt * 0.00075
          that.syncAngleText()
        } else if (Math.abs(that.velYaw) > 0.0008) {
          that.yaw += that.velYaw
          that.velYaw *= 0.90
          that.syncAngleText()
        }
      }
      that.render(now)
      that.rafId = that.canvas.requestAnimationFrame(step)
    }
    step()
  },

  render(now) {
    const ctx = this.ctx
    if (!ctx) return
    const W = this.W
    const H = this.H
    const dpr = this.dpr || 1

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, W, H)

    // 深邃复古工作室背景 + 像素点阵网格
    const bg = ctx.createLinearGradient(0, 0, 0, H)
    bg.addColorStop(0, '#0d131a')
    bg.addColorStop(0.65, '#15202b')
    bg.addColorStop(1, '#1d2730')
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, W, H)

    // 微妙背景像素十字网格
    ctx.fillStyle = 'rgba(212,175,55,0.06)'
    for (let gy = 24; gy < H - 20; gy += 24) {
      for (let gx = 24; gx < W - 20; gx += 24) {
        ctx.fillRect(gx, gy, 2, 2)
      }
    }

    // 底部地平光带
    const horizon = Math.round(H * 0.78)
    ctx.fillStyle = 'rgba(212,175,55,0.14)'
    ctx.fillRect(14, horizon, W - 28, 1)

    // 取景框四角
    const m = 10
    const len = 14
    ctx.fillStyle = 'rgba(212,175,55,0.35)'
    ctx.fillRect(m, m, len, 2); ctx.fillRect(m, m, 2, len)
    ctx.fillRect(W - m - len, m, len, 2); ctx.fillRect(W - m - 2, m, 2, len)
    ctx.fillRect(m, H - m - 2, len, 2); ctx.fillRect(m, H - m - len, 2, len)
    ctx.fillRect(W - m - len, H - m - 2, len, 2); ctx.fillRect(W - m - 2, H - m - len, 2, len)

    const sel = this.data.sel
    if (!sel) return

    // 主角兼容已装备的斗篷幻化染色
    const eqCloak = this.cos && this.cos.equipped && this.cos.equipped.cloak
    const cloakOverride = (sel.id === 'main' && eqCloak && eqCloak.id !== 'cloak-default')
      ? { color: eqCloak.color, trim: eqCloak.trim }
      : null

    voxelModels.drawModel(this.renderer, {
      world: this.data.themeId,
      charId: sel.id,
      items: this.wornMap || {},
      action: this.data.action,
      ms: (now || Date.now()) - this.startTs,
      yaw: this.yaw,
      pitch: this.pitch,
      zoom: this.zoom,
      cloak: cloakOverride,
      turntable: true
    })
    this.renderer.flush(ctx, W, H, { outline: true })

    // 左上角名字 + 右上角 3D 方位标
    ctx.font = '11px "Courier New", monospace'
    ctx.fillStyle = 'rgba(212,175,55,0.92)'
    ctx.fillText((sel.short || sel.name) + ' · 3D', m + len + 6, m + 12)
    ctx.fillStyle = 'rgba(175,203,189,0.80)'
    const tag = this.data.angleText
    const tw = ctx.measureText ? ctx.measureText(tag).width : tag.length * 10
    ctx.fillText(tag, W - m - len - 6 - tw, m + 12)
  },

  onBack() {
    wx.navigateBack()
  }
})
