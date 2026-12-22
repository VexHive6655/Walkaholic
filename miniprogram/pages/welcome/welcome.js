// pages/welcome/welcome.js —— 扫码进入的第一页：登录 + 进入旅途
// 「进入旅途」一次完成：等待微信身份/云端存档就绪 → 微信运动授权 + 同步今日步数 → 开启自动同步 → 进 game 旅途界面
const { BRAND_NAME, BRAND_TAGLINE } = require('../../utils/config')
const user = require('../../utils/user')
const progressSync = require('../../utils/progress-sync')
const stepSync = require('../../utils/step-sync')
const bg2d = require('../../utils/bg2d')
const traveler = require('../../utils/traveler')
const { formatNumber } = require('../../utils/util')

const DEFAULT_AVATAR = '/images/avatar-default.png'

// 封面场景（lotr 瑞文戴尔 · 幽谷瀑布）。字段与 pages/game 的 resolveScene 产物一致。
const COVER_SCENE = {
  name: '瑞文戴尔 · 幽谷瀑布',
  weather: 'clear',
  startSky: ['#85c1e9', '#e8f8f5'],
  skyEnd: ['#5499c7', '#a9cce3'],
  mtnLight: '#7393b3',
  mtnDark: '#536a81',
  mtnFar: '#6380a0',
  grassTuft: '#4a8ab5',
  snowCap: false,
  hillLight: '#4682b4',
  hillDark: '#2f5a7a',
  treeType: 'broadleaf',
  ground: '#2c3e50',
  groundTop: '#5dade2',
  road: '#5dade2',
  shape: 'rivendell',
  hero: false
}

function waitAtMost(promise, ms) {
  return new Promise(function (resolve) {
    let done = false
    const timer = setTimeout(function () {
      if (done) return
      done = true
      resolve({ timeout: true })
    }, ms)
    try {
      promise.then(function (v) {
        if (done) return
        done = true
        clearTimeout(timer)
        resolve(v)
      }, function () {
        if (done) return
        done = true
        clearTimeout(timer)
        resolve(null)
      })
    } catch (e) {
      if (done) return
      done = true
      clearTimeout(timer)
      resolve(null)
    }
  })
}

Page({
  data: {
    brand: BRAND_NAME,
    tagline: BRAND_TAGLINE,
    avatarUrl: DEFAULT_AVATAR,
    avatarFile: '',
    avatarHint: '点按头像，选微信头像或相册照片',
    userName: '',
    avatarBusy: false,
    entering: false,
    tip: ''
  },

  onLoad() {
    this.frame = 0
    this.scrollX = 0
    this.motionTime = 0
    this.running = false
    this._entryTip = ''
    this._onResize = this.onWinResize.bind(this)
    if (wx.onWindowResize) wx.onWindowResize(this._onResize)
  },

  onReady() {
    this.initCanvas()
  },

  onShow() {
    this.refreshUser()
    // 从旅途返回后重新启动封面动画（canvas 节点可能已被回收，重新取一次）
    if (this.canvas) this.initCanvas()
  },

  onHide() {
    this.stopLoop()
  },

  onUnload() {
    this.stopLoop()
    if (wx.offWindowResize) wx.offWindowResize(this._onResize)
  },

  onWinResize() {
    // 横竖屏 / 分屏 / PC 窗口改变：重新量尺寸与 DPR
    if (this.canvas) this.initCanvas()
  },

  stopLoop() {
    this.running = false
    if (this.canvas && this.rafId) {
      try { this.canvas.cancelAnimationFrame(this.rafId) } catch (e) { /* ignore */ }
    }
  },

  /* ------------------------- 用户与头像 ------------------------- */
  refreshUser() {
    const that = this
    const u = user.get() || {}
    const p = user.getProfile()
    const file = user.normalizeAvatar(p.avatarUrl) || user.normalizeAvatar(u.avatarUrl) || ''
    this.setData({
      avatarFile: file,
      avatarUrl: file || DEFAULT_AVATAR,
      userName: p.nickName || u.nickName || '微信旅人',
      avatarHint: file ? '点按头像可以更换（微信头像 / 相册）' : '点按头像，选微信头像或相册照片'
    })
    if (!u.openid && user.hasCloud()) {
      user.ensure().then(function (next) {
        that.applyUser(next)
      }).catch(function (err) {
        console.warn('[welcome] 静默注册失败：', err && (err.message || err.code))
      })
    }
  },

  applyUser(u) {
    if (!u) return
    const file = user.normalizeAvatar(u.avatarUrl) || ''
    this.setData({
      avatarFile: file,
      avatarUrl: file || (this.data.avatarUrl === DEFAULT_AVATAR ? DEFAULT_AVATAR : this.data.avatarUrl),
      userName: u.nickName || '微信旅人'
    })
  },

  // 微信原生头像选择（open-type=chooseAvatar 的弹层里第一项就是「使用微信头像」）
  onChooseAvatar(e) {
    const url = e && e.detail && e.detail.avatarUrl
    if (url) this.applyAvatarPath(url)
  },

  // 自选照片：相册选一张 → 同样立即上传云存储
  onPickAlbum() {
    const that = this
    if (this.data.avatarBusy) return
    wx.chooseMedia({
      count: 1,
      mediaType: ['image'],
      sourceType: ['album'],
      sizeType: ['compressed'],
      success: function (res) {
        const f = res && res.tempFiles && res.tempFiles[0]
        if (f && f.tempFilePath) that.applyAvatarPath(f.tempFilePath)
      }
    })
  },

  applyAvatarPath(path) {
    const that = this
    if (!path || this.data.avatarBusy) return
    const prev = this.data.avatarFile
    // 先临时预览（本次会话有效的临时路径），随后立刻上传 → cloud fileID → 写 users
    this.setData({ avatarUrl: path, avatarBusy: true, avatarHint: '正在上传头像…' })
    user.setAvatar(path).then(function (r) {
      if (r && r.ok) {
        that.setData({
          avatarFile: r.url,
          avatarUrl: r.url,
          avatarBusy: false,
          avatarHint: '头像已保存 · 点按可更换'
        })
        wx.showToast({ title: r.localOnly ? '已保存到本机' : '头像已保存', icon: 'success' })
      } else {
        that.setData({
          avatarUrl: prev || DEFAULT_AVATAR,
          avatarBusy: false,
          avatarHint: prev ? '点按头像可以更换（微信头像 / 相册）' : '点按头像，选微信头像或相册照片'
        })
        wx.showToast({ title: (r && r.message) || '头像保存失败，请重试', icon: 'none' })
      }
    }).catch(function () {
      that.setData({ avatarUrl: prev || DEFAULT_AVATAR, avatarBusy: false })
      wx.showToast({ title: '头像保存失败，请重试', icon: 'none' })
    })
  },

  onAvatarError() {
    if (this.data.avatarUrl !== DEFAULT_AVATAR) this.setData({ avatarUrl: DEFAULT_AVATAR })
  },

  /* ------------------------- 进入旅途 ------------------------- */
  // 等这个微信号的云端存档拉取完成（最多 4 秒，超时也不阻塞本地进入）
  waitForProgress() {
    let ready
    try { ready = progressSync.whenReady() } catch (e) { ready = Promise.resolve(null) }
    return waitAtMost(ready, 4000)
  },

  onEnter() {
    const that = this
    if (this.data.entering) return
    this.setData({ entering: true, tip: '' })
    this._entryTip = ''

    // 微信要求首次授权由用户点击触发：直接在这个 tap 的调用栈里发起授权，
    // 但真正 getWeRunData + 云函数入账要等该 openid 的云端存档拉回来之后才做，
    // 否则可能在“还没拉取云端旧进度”时先把今日步数写进本机旧档，导致存档冲突。
    let authP = null
    try {
      authP = stepSync.ensureWerunAuth().catch(function () { return false })
    } catch (e) {
      authP = Promise.resolve(false)
    }

    // 确保：微信身份已登录 & 这个 openid 的云端存档已拉回来
    let loginP = Promise.resolve(null)
    if (user.hasCloud()) {
      loginP = user.ensure().then(function (u) {
        that.applyUser(u)
        return u
      }).catch(function (err) {
        console.warn('[welcome] 登录未完成，按本地模式继续：', err && (err.message || err.code))
        return null
      })
    }

    Promise.all([loginP, this.waitForProgress()]).then(function () {
      return stepSync.syncNow(authP)
    }).then(function (r) {
      if (r && r.ok) {
        that._entryTip = '已同步 ' + formatNumber(r.todaySteps) + ' 步'
      } else if (r && !r.busy) {
        that._entryTip = r.message || ''
      }
      // 进入前尽量把本地进度立刻写回该用户的云端存档（不阻塞进页面）
      try { progressSync.flush() } catch (e) { /* ignore */ }
      // 成功时留一点时间让“已同步 N 步”的 toast 被看见
      return new Promise(function (resolve) { setTimeout(resolve, r && r.ok ? 500 : 0) })
    }).catch(function (err) {
      console.warn('[welcome] 进入旅途失败：', err)
    }).then(function () {
      that.setData({ entering: false })
      wx.navigateTo({
        url: '/pages/game/game',
        success: function () {
          if (that._entryTip) {
            wx.showToast({ title: String(that._entryTip).slice(0, 40), icon: 'none', duration: 2400 })
            that._entryTip = ''
          }
        }
      })
    })
  },

  /* ------------------------- 封面动画（复用 bg2d + traveler） ------------------------- */
  initCanvas() {
    const that = this
    wx.createSelectorQuery().in(this).select('#cover').fields({ node: true, size: true }).exec(function (res) {
      if (!res || !res[0] || !res[0].node) return
      const canvas = res[0].node
      const ctx = canvas.getContext('2d')
      const info = typeof wx.getWindowInfo === 'function' ? wx.getWindowInfo() : wx.getSystemInfoSync()
      const dpr = Math.min(3, (info && info.pixelRatio) || 2)

      that.stopLoop()
      canvas.width = Math.max(1, Math.floor(res[0].width * dpr))
      canvas.height = Math.max(1, Math.floor(res[0].height * dpr))

      that.canvas = canvas
      that.ctx = ctx
      that.dpr = dpr
      that.VW = Math.max(200, Math.floor(res[0].width))
      that.VH = Math.max(200, Math.floor(res[0].height))
      that.startLoop()
    })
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
      that.frame++
      that.motionTime += dt
      // 与 game 的步速逻辑一致：walking 的 pace 乘 scale 再除以 1.4
      const speed = traveler.pace('lotr', 'walk') * (that.heroScale() / 1.4)
      that.scrollX += dt * speed / 1000
      that.draw()
      that.rafId = that.canvas.requestAnimationFrame(tick)
    }
    tick()
  },

  heroScale() { return this.VW >= 300 && this.VH >= 190 ? 3 : 2 },

  draw() {
    const ctx = this.ctx
    if (!ctx) return
    const VW = this.VW
    const VH = this.VH
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0)
    ctx.clearRect(0, 0, VW, VH)

    const d = new Date(Date.now() + 28800000)
    const hourFloat = d.getUTCHours() + d.getUTCMinutes() / 60
    const weather = { type: 'clear', intensity: 1 }
    const bgState = bg2d.renderBackground(ctx, VW, VH, {
      scene: COVER_SCENE,
      themeId: 'lotr',
      frame: this.frame,
      scrollX: this.scrollX,
      hour: hourFloat,
      ratio: 0.35,
      dayFrac: 0.35,
      weather: weather
    })

    const gy = Math.round(VH * 0.667)
    const scale = this.heroScale()
    const center = Math.round(VW * 0.5)
    const floor = Math.min(VH - 5, gy + 18 + bg2d.roadOffsetAt(center + this.scrollX))
    traveler.draw(ctx, center, floor, scale, 'walk', this.motionTime, { world: 'lotr' })

    bg2d.renderForeground(ctx, VW, VH, {
      frame: this.frame, hour: hourFloat, light: bgState.light, weather: weather, themeId: 'lotr'
    })
  }
})
