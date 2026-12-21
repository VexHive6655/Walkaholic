// pages/cosmetic/cosmetic.js —— 通用幻化与赋能（天气滤镜 / 斗篷 / 同伴皮肤 / 降级令牌）
const cc = require('../../journey/color-challenge')
const cosmetics = require('../../journey/cosmetics')
const S = require('../../journey/spectrum')

Page({
  data: {
    cos: null,
    tokens: 0,
    ladder: [],
    tab: 'weather',
    msg: ''
  },

  onShow() {
    this.refresh()
  },

  refresh() {
    // 进页面先补一次解锁（幂等）
    const syncRes = cosmetics.sync(Date.now())
    const cos = cosmetics.snapshot()
    const colors = cc.list(Date.now())

    const ladder = colors.map(function (c) {
      return {
        id: c.id,
        name: c.name,
        hex: c.hex,
        count: c.count,
        s3: c.count >= 3,
        s6: c.count >= 6,
        s9: c.count >= 9
      }
    })

    this.setData({
      cos: cos,
      tokens: cos.tokens,
      ladder: ladder,
      msg: syncRes.justUnlocked && syncRes.justUnlocked.length
        ? '新解锁：' + syncRes.justUnlocked.map(function (u) { return u.item.name }).join('、')
        : ''
    })
  },

  onTab(e) {
    this.setData({ tab: e.currentTarget.dataset.tab })
  },

  onEquip(e) {
    const kind = e.currentTarget.dataset.kind
    const id = e.currentTarget.dataset.id
    const res = cosmetics.equip(kind, id)
    if (!res.ok) {
      wx.showToast({ title: res.reason || '还不能装备', icon: 'none' })
      return
    }
    this.refresh()
    wx.showToast({ title: '已装备', icon: 'none' })
  },

  goColor() {
    wx.navigateTo({ url: '/pages/color/color' })
  },

  onBack() {
    wx.navigateBack()
  }
})
