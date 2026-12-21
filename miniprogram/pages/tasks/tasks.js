// pages/tasks/tasks.js —— 行走任务列表（三部作品 = 三个独立的 30 天任务）
const journey = require('../../journey/index')
const { formatNumber } = require('../../utils/util')

const STATUS_TEXT = {
  active: '进行中',
  done: '已完成',
  idle: '未开始',
  paused: '已暂停'
}

const ACTION_TEXT = {
  active: '继续行走',
  done: '查看',
  idle: '开始任务',
  paused: '继续'
}

Page({
  data: {
    list: [],
    doneCount: 0,
    activeName: '',
    activeDay: 1,
    note: ''
  },

  onShow() {
    this.refresh()
  },

  refresh() {
    let snap
    try {
      snap = journey.snapshot()
    } catch (err) {
      console.error('[tasks] snapshot 失败', err)
      return
    }

    const list = (snap.journeys || []).map(function (j) {
      return Object.assign({}, j, {
        statusText: STATUS_TEXT[j.status] || j.status,
        actionText: ACTION_TEXT[j.status] || '查看',
        dayText: '第 ' + j.day + ' / 30 天',
        creditText: formatNumber(j.creditSteps)
      })
    })

    const doneCount = list.filter(function (j) { return j.completed }).length

    this.setData({
      list: list,
      doneCount: doneCount,
      activeName: snap.theme ? snap.theme.name : '',
      activeDay: snap.progress.day,
      note: doneCount >= 3
        ? '三个任务全部完成 🎉'
        : '同一时间只走一个任务：走完 30 天（30 万步）才能开始下一个'
    })
  },

  onPick(e) {
    const id = e.currentTarget.dataset.id
    const item = (this.data.list || []).filter(function (x) { return x.id === id })[0]
    if (!item) return

    // 已完成但不是当前任务：只看数据
    if (item.status === 'done' && !item.isActive) {
      wx.showModal({
        title: item.name + ' · 已完成',
        content: '30 天全部走完，累计 ' + item.creditText + ' 步。\n想重来可以点卡片右上角的「重新挑战」。',
        showCancel: false,
        confirmText: '知道了'
      })
      return
    }

    if (item.status === 'active' || item.status === 'done') {
      wx.navigateTo({ url: '/pages/game/game' })
      return
    }

    const res = journey.selectJourney(id)
    if (!res.ok) {
      wx.showModal({ title: '还不能开始', content: res.reason || '', showCancel: false, confirmText: '知道了' })
      return
    }
    this.refresh()
    wx.navigateTo({ url: '/pages/game/game' })
  },

  onRestart(e) {
    const id = e.currentTarget.dataset.id
    const item = (this.data.list || []).filter(function (x) { return x.id === id })[0]
    if (!item) return
    const that = this
    wx.showModal({
      title: '重新挑战',
      content: '会清空《' + item.name + '》的进度、物品、队友和景点，其它任务不受影响。',
      confirmText: '重新开始',
      success: function (r) {
        if (!r.confirm) return
        journey.restartJourney(id)
        that.refresh()
        wx.showToast({ title: '已重新开始', icon: 'none' })
      }
    })
  },

  onBack() {
    wx.navigateBack()
  }
})
