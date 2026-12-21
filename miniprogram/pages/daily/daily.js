// pages/daily/daily.js —— 每日任务：正向日常 / 人物共鸣 / 随机危机
const journey = require('../../journey/index')
const daily = require('../../journey/daily')
const colors = require('../../journey/color-challenge')
const cosmetics = require('../../journey/cosmetics')
const { formatNumber } = require('../../utils/util')

Page({
  data: {
    date: '',
    themeName: '',
    rows: [],
    crisis: null,
    rewardTotal: 0,
    todaySteps: 0,
    syncedToday: false,
    photoToday: false,
    tokens: 0,
    busy: '',
    msg: '',
    settled: []
  },

  onShow() {
    this.refresh()
  },

  // 从 snap 里推断今日上下文
  ctxOf(snap) {
    const t = Date.now()
    const today = daily.dayKey(t)
    const stats = (snap && snap.stats) || {}
    const syncedToday = stats.lastDate === today
    const log = safeLog()
    const photoToday = !!(snap && snap.quota.used) || colors.photoQuota(t).used > 0 || log.some(function (e) {
      return e.type === 'task' && daily.dayKey(e.ts) === today && /照片|拍照|打卡/.test(e.title || '')
    }) || !!(snap && snap.openPhotoToday)
    const questDone = log.filter(function (e) {
      return e.type === 'task' && daily.dayKey(e.ts) === today
    }).length
    return {
      themeId: snap ? snap.themeId : 'lotr',
      todaySteps: (snap && snap.todayRaw) || 0,
      syncedToday: syncedToday,
      photoToday: photoToday,
      visited: true,
      hour: new Date(t).getHours(),
      questDone: questDone,
      introDone: 0
    }
  },

  refresh() {
    let snap = null
    try { snap = journey.snapshot() } catch (e) { snap = null }
    const ctx = this.ctxOf(snap)

    // 先补齐昨天的危机结算
    let settled = []
    try {
      const s = daily.settle(ctx)
      settled = (s && s.results) || []
    } catch (e) {}

    let view = null
    try {
      view = daily.list(ctx)
    } catch (e) {
      console.error('[daily] list 失败', e)
    }
    if (!view) return

    this.setData({
      book: snap && snap.notebook,
      stamps: snap ? Array.from({ length: snap.notebook.total }, (_, i) => i + 1) : [],
      walkPercent: snap ? Math.min(100, Math.floor(ctx.todaySteps * 100 / snap.notebook.goal)) : 0,
      journeyRaw: snap ? formatNumber(snap.totalRawSteps) : '',
      note: snap && journey.readNote(snap.notebook.count - 1),
      remaining: snap ? Math.max(0, snap.notebook.goal - ctx.todaySteps) : 0,
      date: view.date,
      themeName: view.themeName,
      rows: view.rows,
      crisis: view.crisis,
      rewardTotal: view.rewardTotal,
      todaySteps: ctx.todaySteps,
      syncedToday: ctx.syncedToday,
      photoToday: ctx.photoToday,
      tokens: cosmetics.tokens(),
      settled: settled,
      msg: settled.length
        ? ('昨日危机未化解，已扣除 ' + formatNumber(settled.reduce(function (a, b) { return a + (b.deducted || 0) }, 0)) + ' 步')
        : ''
    })
  },

  toggleStamps() { this.setData({ showStamps: !this.data.showStamps }) },
  openStamp(e) {
    const n = Number(e.currentTarget.dataset.number)
    if (!Number.isInteger(n) || n < 1 || n > this.data.book.count) return
    const note = journey.readNote(n - 1)
    if (note) this.setData({ note, showStamps: false })
  },

  turnNote(e) {
    if (!this.data.note) return
    const note = journey.readNote(this.data.note.number - 1 + Number(e.currentTarget.dataset.step))
    if (note) this.setData({ note })
  },

  onClaim(e) {
    const id = e.currentTarget.dataset.id
    if (this.data.busy) return
    const that = this
    this.setData({ busy: id })

    let snap = null
    try { snap = journey.snapshot() } catch (err) { snap = null }
    const ctx = this.ctxOf(snap)

    const res = daily.complete(id, ctx)
    this.setData({ busy: '' })

    if (!res.ok) {
      wx.showToast({ title: res.reason || '还不能领取', icon: 'none' })
      this.refresh()
      return
    }

    wx.showModal({
      title: '任务完成',
      content: '「' + res.title + '」\n获得 ' + formatNumber(res.reward) + ' 步奖励',
      showCancel: false,
      confirmText: '好'
    })
    this.refresh()
  },

  // 满足条件 → 化解危机
  onResolve() {
    const that = this
    let snap = null
    try { snap = journey.snapshot() } catch (err) { snap = null }
    const ctx = this.ctxOf(snap)

    const res = daily.resolveCrisis(ctx)
    if (!res.ok) {
      wx.showToast({ title: res.reason || '还不能化解', icon: 'none' })
      return
    }
    wx.showModal({
      title: '危机化解',
      content: '平安度过，额外获得 ' + formatNumber(res.granted) + ' 步',
      showCancel: false
    })
    this.refresh()
  },

  // 花 1 枚降级令牌直接驱散
  onDismiss() {
    const that = this
    if (!this.data.tokens) {
      wx.showToast({ title: '没有降级令牌', icon: 'none' })
      return
    }
    wx.showModal({
      title: '使用降级令牌',
      content: '消耗 1 枚令牌直接驱散危机，并返还 200 步。',
      confirmText: '使用',
      success(res) {
        if (!res.confirm) return
        let snap = null
        try { snap = journey.snapshot() } catch (err) { snap = null }
        const out = daily.dismissCrisis(that.ctxOf(snap))
        if (!out.ok) {
          wx.showToast({ title: out.reason || '失败', icon: 'none' })
          return
        }
        wx.showToast({ title: '危机已驱散', icon: 'none' })
        that.refresh()
      }
    })
  },

  onGoSync() {
    wx.navigateTo({ url: '/pages/index/index' })
  },

  onGoPhoto() {
    wx.navigateTo({ url: '/pages/color/color' })
  },

  onBack() {
    wx.navigateBack()
  }
})

function safeLog() {
  try { return journey.getLog() || [] } catch (e) { return [] }
}
