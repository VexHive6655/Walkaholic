// pages/spots/spots.js —— 景点图鉴（25 个景点，其中 5 个带独立背景）
const journey = require('../../journey/index')

Page({
  data: {
    spots: [],
    unlockedCount: 0,
    total: 0,
    heroCount: 0,
    heroTotal: 0,
    bgName: '',
    themeName: '',
    detail: null
  },

  onLoad(query) {
    // 体验版启动页可以带参数：pages/spots/spots?id=lotr-13 直接展开某个景点
    const id = query && query.id
    if (id) this.pendingId = String(id)
  },

  onShow() {
    this.refresh()
  },

  refresh() {
    let snap
    try {
      snap = journey.snapshot()
    } catch (err) {
      console.error('[spots] snapshot 失败', err)
      return
    }

    this.setData({
      spots: snap.spots || [],
      unlockedCount: (snap.spots || []).filter(function (s) { return s.unlocked }).length,
      total: (snap.spots || []).length,
      heroCount: snap.heroCount || 0,
      heroTotal: snap.heroTotal || 0,
      bgName: snap.bg ? snap.bg.name : '跟随节点场景',
      themeName: snap.theme ? snap.theme.name : ''
    })

    // 带参数进来的：找到就自动展开详情（只生效一次）
    if (this.pendingId) {
      const target = (snap.spots || []).filter(function (s) { return s.id === this.pendingId }.bind(this))[0]
      this.pendingId = ''
      if (target) this.setData({ detail: target })
    }
  },

  onTap(e) {
    const i = Number(e.currentTarget.dataset.i)
    const s = this.data.spots[i]
    if (!s) return
    this.setData({ detail: s })
  },

  closeDetail() {
    this.setData({ detail: null })
  },

  noop() {},

  onSetBg(e) {
    const id = e.currentTarget.dataset.id
    const res = journey.setBgSpot(id)
    if (!res.ok) {
      wx.showToast({ title: res.reason || '切换失败', icon: 'none' })
      return
    }
    this.setData({ detail: null })
    this.refresh()
    wx.showToast({ title: '背景已切换', icon: 'none' })
  },

  onGoWalk(e) {
    const id = e.currentTarget.dataset.id
    this.setData({ detail: null })
    wx.navigateTo({ url: '/pages/walk/walk?spotId=' + id })
  },

  onBack() {
    wx.navigateBack()
  }
})
