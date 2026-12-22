// pages/index/index.js
const { GET_PROGRESS_FN, DAILY_GOAL, BRAND_NAME, BRAND_TAGLINE } = require('../../utils/config')
const D = require('../../journey/distances')
const { formatDateTime, formatNumber } = require('../../utils/util')
const journey = require('../../journey/index')
const user = require('../../utils/user')
const colorChallenge = require('../../journey/color-challenge')
const trials = require('../../journey/trials')
const archive = require('../../journey/archive')
const stepSync = require('../../utils/step-sync')
const progressSync = require('../../utils/progress-sync')

Page({
  data: {
    brand: BRAND_NAME,
    tagline: BRAND_TAGLINE,
    todaySteps: 0,
    todayStepsText: '0',
    totalSteps: 0,
    totalStepsText: '0',
    percent: 0,
    dailyGoal: DAILY_GOAL,
    walkedKmText: '0',
    lapText: '0',
    lastSyncText: '尚未同步',
    apiText: '未推送',
    apiOk: true,
    // 剧情旅程（journey 引擎）
    jThemeName: '',
    jDay: 1,
    jTitle: '',
    jNextDay: 2,
    jToNext: 0,
    jToNextText: '0',
    jSpeedText: '无',
    jLogCount: 0,
    colorDone: 0,
    colorShots: 0,
    trialDone: 0,
    archiveCount: 0,
    userName: '未登录',
    userAvatar: '',
    userInitial: '我',
    demo: false,
    syncing: false,
    tip: ''
  },

  onShow() {
    if (!this.data.syncing) {
      this.refreshProgress()
      this.refreshJourney()
    }
    this.setData({ demo: journey.isDemo(), syncReady: require('../../utils/cloud-ready')() })
    this.refreshUser()
  },

  onExitDemo() {
    getApp().exitDemo()
  },

  // ---------- 微信用户 ----------
  refreshUser() {
    const that = this
    const u = user.get() || {}
    this.applyUser(u)

    // 还没建档就后台静默注册一次（openid 由云函数给，不用点授权）
    if (!u.openid && user.hasCloud()) {
      user.ensure().then(function (next) {
        that.applyUser(next)
      }).catch(function (err) {
        console.warn('[walk-journey] 静默注册失败：', err && (err.message || err.code))
      })
    }
  },

  applyUser(u) {
    const nick = (u && u.nickName) || ''
    this.setData({
      userName: nick || (u && u.openid ? '完善资料' : '未登录'),
      userAvatar: user.currentAvatar() || '',
      userInitial: nick ? nick.slice(0, 1) : '我'
    })
  },

  goColor() {
    wx.navigateTo({ url: '/pages/color/color' })
  },

  goTrial() {
    wx.navigateTo({ url: '/pages/trial/trial' })
  },

  goBoard() { wx.navigateTo({ url: '/pages/board/board' }) },
  goDaily() {
    wx.navigateTo({ url: '/pages/daily/daily' })
  },

  goSummary() {
    wx.navigateTo({ url: '/pages/summary/summary' })
  },

  goProfile() {
    wx.navigateTo({ url: '/pages/profile/profile' })
  },

  onPullDownRefresh() {
    this.refreshProgress().then(function () {
      wx.stopPullDownRefresh()
    })
  },

  // ---------- 只读进度：不解密、不写库 ----------
  refreshProgress() {
    const that = this
    if (!require('../../utils/cloud-ready')()) return Promise.resolve()
    return wx.cloud
      .callFunction({ name: GET_PROGRESS_FN })
      .then(function (res) {
        const r = (res && res.result) || {}
        if (r.ok && !that.data.syncing && require('../../utils/step-day').valid(r) && r.totalSteps>=that.data.totalSteps) that.applyProgress(r.todaySteps, r.totalSteps, r.todayRecord)
      })
      .catch(function (err) {
        // 还没部署 getProgress 时这里会失败，属正常，不打扰用户
        console.warn('[walk-journey] getProgress 调用失败：', err)
      })
  },

  applyProgress(todaySteps, totalSteps, record) {
    const today = Number(todaySteps) || 0
    const total = Number(totalSteps) || 0
    const updatedAt = record && (record.updatedAt || record.createdAt)

    this.setData({
      todaySteps: today,
      todayStepsText: formatNumber(today),
      totalSteps: total,
      totalStepsText: formatNumber(total),
      percent: Math.min(100, Math.round((today / this.data.dailyGoal) * 100)),
      lastSyncText: updatedAt ? formatDateTime(updatedAt) : (record ? record.date : '尚未同步')
    })
  },

  // 剧情旅程 + 已走距离（1 万步一个节点；距离按 0.72 米/步）
  refreshJourney() {
    try {
      const snap = journey.snapshot()
      const km = D.walkedKm(snap.totalRawSteps || 0)
      this.setData({
        jThemeName: snap.theme ? snap.theme.name : '',
        jDay: snap.progress.day,
        jTitle: snap.node ? snap.node.name : '',
        jNextDay: snap.progress.nextDay || 0,
        jToNext: snap.progress.toNext,
        jToNextText: formatNumber(snap.progress.toNext),
        jSpeedText: snap.speed.percent > 0 ? '+' + Math.round(snap.speed.percent * 100) + '%' : '无',
        jLogCount: journey.logCount(),
        colorDone: colorChallenge.stats().colorsDone,
        colorShots: colorChallenge.stats().shots,
        trialDone: trials.stats().done,
        archiveCount: archive.list().length,
        walkedKmText: km >= 100 ? String(Math.round(km)) : km.toFixed(1),
        lapText: formatNumber(Math.round((km * 1000) / 400))
      })
    } catch (err) {
      console.warn('[walk-journey] journey 快照失败：', err)
    }
  },

  goLog() {
    wx.navigateTo({ url: '/pages/log/log' })
  },

  goGame() {
    wx.navigateTo({ url: '/pages/game/game' })
  },

  // ---------- 主流程：取步数 -> 云函数解密/落库/推送（共享 utils/step-sync） ----------
  onStepsSynced(r) {
    this.applyProgress(r.todaySteps,r.totalSteps,r.record)
    this.refreshJourney()
    this.setData({tip:'', ...this.describeApi(r.api)})
  },

  onSyncTap() {
    const that = this
    if (this.data.syncing) return
    this.setData({ syncing: true, tip: '' })

    return stepSync.syncNow().then(function (r) {
      if (r && r.busy) {
        wx.showToast({ title: '正在同步微信运动', icon: 'none' })
        return
      }
      if (!r || !r.ok) {
        that.setData({ tip: (r && r.message) || '同步失败，请稍后再试' })
        return
      }

      that.applyProgress(r.todaySteps, r.totalSteps, r.record)
      that.refreshJourney()

      const api = that.describeApi(r.api)
      that.setData({ apiOk: api.apiOk, apiText: api.apiText, tip: '' })

      wx.showToast({
        title: '已同步 ' + formatNumber(r.todaySteps) + ' 步',
        icon: 'none',
        duration: 1500
      })

      // 立刻尝试把刚变的本地进度写回云端存档（失败会保持 pending，下次再传）
      try { progressSync.flush() } catch (e) { /* ignore */ }
    }).catch(function (err) {
      console.error('[walk-journey] 同步失败：', err)
      that.setData({ tip: (err && err.message) || '同步失败' })
    }).then(function () {
      that.setData({ syncing: false })
    })
  },

  describeApi(api) {
    if (!api) return { apiOk: true, apiText: '未推送' }
    if (api.skipped) return { apiOk: true, apiText: '已跳过（API 地址还是占位）' }
    if (api.ok) return { apiOk: true, apiText: '推送成功' + (api.status ? ' · HTTP ' + api.status : '') }
    return { apiOk: false, apiText: '推送失败：' + (api.error || api.message || ('HTTP ' + api.status)) }
  },

  goMap() {
    wx.navigateTo({ url: '/pages/map/map' })
  }
})





