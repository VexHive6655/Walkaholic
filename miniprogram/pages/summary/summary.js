// pages/summary/summary.js —— 世界总结（走完一个世界后冻结的回看档案）
const archive = require('../../journey/archive')
const { formatNumber } = require('../../utils/util')

Page({
  data: {
    worlds: [],
    idx: 0,
    rec: null,
    anchor: null,
    stepsTotalText: '',
    avgText: '',
    bestText: ''
  },

  onShow() {
    this.reload()
  },

  reload() {
    // 把还没归档的已完成世界补上
    try { archive.ensureAll(Date.now()) } catch (e) {}

    const all = archive.list()
    const rec = all[this.data.idx] || null
    this.apply(rec, all)
  },

  apply(rec, all) {
    const worlds = (all || []).map(function (r) {
      return { themeName: r.themeName, endText: r.endText, themeId: r.themeId }
    })
    if (!rec) {
      this.setData({ worlds: worlds, rec: null })
      return
    }
    this.setData({
      worlds: worlds,
      rec: rec,
      stepsTotalText: formatNumber(rec.steps.total),
      avgText: formatNumber(rec.steps.avgDaily),
      bestText: formatNumber(rec.steps.best.credit)
    })
  },

  onWorld(e) {
    const i = Number(e.currentTarget.dataset.i)
    const all = archive.list()
    this.setData({ idx: i })
    this.apply(all[i] || null, all)
  },

  onAnchor(e) {
    const i = Number(e.currentTarget.dataset.i)
    const rec = this.data.rec
    if (!rec || !rec.highlights[i]) return
    const src = rec.highlights[i]
    const h = Object.assign({}, src, {
      stepsText: src.steps ? formatNumber(src.steps) : ''
    })
    this.setData({ anchor: h })
  },

  closeAnchor() {
    this.setData({ anchor: null })
  },

  noop() {},

  onPreview(e) {
    const path = e.currentTarget.dataset.path
    if (path) wx.previewImage({ urls: [path] })
  },

  goGame() {
    wx.navigateTo({ url: '/pages/game/game' })
  }
})

