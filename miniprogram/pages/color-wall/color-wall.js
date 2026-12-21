// pages/color-wall/color-wall.js —— 年度色谱墙
const cc = require('../../journey/color-challenge')

Page({
  data: {
    year: 0,
    items: [],
    doneCount: 0,
    total: 12,
    sortBy: 'month',
    sortText: '按月份',
    stats: null
  },

  onLoad(query) {
    const now = Date.now()
    this.setData({
      year: Number(query && query.year) || new Date(now).getFullYear(),
      sortBy: (query && query.sort === 'spectrum') ? 'spectrum' : 'month'
    })
  },

  onShow() {
    this.refresh()
  },

  refresh() {
    const sortBy = this.data.sortBy
    const w = cc.wall(this.data.year, sortBy, Date.now())
    this.setData({
      year: w.year,
      items: w.items,
      doneCount: w.doneCount,
      total: w.total,
      sortText: sortBy === 'spectrum' ? '按彩虹光谱' : '按月份',
      stats: cc.stats(Date.now())
    })
  },

  onToggleSort() {
    this.setData({ sortBy: this.data.sortBy === 'month' ? 'spectrum' : 'month' }, this.refresh)
  },

  onPrevYear() {
    this.setData({ year: this.data.year - 1 }, this.refresh)
  },

  onNextYear() {
    const next = this.data.year + 1
    const cur = new Date().getFullYear()
    if (next > cur) {
      wx.showToast({ title: '还没到 ' + next + ' 年', icon: 'none' })
      return
    }
    this.setData({ year: next }, this.refresh)
  },

  // 点色块 -> 选中该色并返回挑战页
  onTapColor(e) {
    const id = Number(e.currentTarget.dataset.id)
    const res = cc.select(id, Date.now())
    if (!res.ok) {
      wx.showToast({ title: res.reason || '切换失败', icon: 'none' })
      return
    }
    wx.navigateBack()
  },

  onBack() {
    wx.navigateBack()
  }
})
