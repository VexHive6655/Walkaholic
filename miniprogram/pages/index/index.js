// pages/index/index.js
const { GET_STEPS_FN, GET_PROGRESS_FN, DAILY_GOAL, BRAND_NAME, BRAND_TAGLINE } = require('../../utils/config')
const doctor = require('../../utils/doctor')
const D = require('../../journey/distances')
const { todayStr, formatDateTime, formatNumber } = require('../../utils/util')
const journey = require('../../journey/index')
const user = require('../../utils/user')
const colorChallenge = require('../../journey/color-challenge')
const trials = require('../../journey/trials')
const archive = require('../../journey/archive')

// 把回调式 wx API 包成 Promise，方便 async/await
function wxp(api, options) {
  return new Promise(function (resolve, reject) {
    api(Object.assign({}, options, { success: resolve, fail: reject }))
  })
}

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
      userAvatar: (u && u.avatarUrl) || '',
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

  // ---------- 授权：scope.werun ----------
  ensureWerunAuth() {
    return wxp(wx.getSetting).then(function (setting) {
      const auth = (setting && setting.authSetting) || {}

      // 已经授权
      if (auth['scope.werun']) return true

      // 之前明确拒绝过：只能去设置页打开，wx.authorize 不会再弹窗
      if (auth['scope.werun'] === false) {
        return wxp(wx.showModal, {
          title: '需要微信运动权限',
          content: '读取步数需要授权「微信运动」，是否前往设置页打开？',
          confirmText: '去设置'
        }).then(function (modal) {
          if (!modal.confirm) return false
          return wxp(wx.openSetting).then(function (opened) {
            return !!(opened.authSetting && opened.authSetting['scope.werun'])
          })
        })
      }

      // 首次：拉起授权弹窗
      return wxp(wx.authorize, { scope: 'scope.werun' }).then(
        function () { return true },
        function (err) {
          console.warn('[walk-journey] authorize 失败：', err)
          return false
        }
      )
    })
  },

  // ---------- 主流程：取步数 -> 云函数解密/落库/推送 ----------
  onStepsSynced(r) {
    this.applyProgress(r.todaySteps,r.totalSteps,r.record)
    this.refreshJourney()
    this.setData({tip:'', ...this.describeApi(r.api)})
  },

  onSyncTap() {
    const that = this
    if (this.data.syncing) return
    if (!require('../../utils/cloud-ready')()) {this.setData({tip:'未连接云环境，当前仅可本地使用'});return}
    const auto = require('../../utils/auto-sync')
    if (!auto.beginManual()) {
      wx.showToast({title:'正在同步微信运动',icon:'none'})
      return
    }
    this.setData({ syncing: true, tip: '' })

    return this.ensureWerunAuth()
      .then(function (granted) {
        if (!granted) {
          that.setData({ tip: '没有拿到「微信运动」权限，无法读取步数。请确认微信里已开启「微信运动」，再点一次同步。' })
          return null
        }

        return wxp(wx.getWeRunData).then(function (weRun) {
          // wx.login 只给下方 crypto 兜底方案用；cloudID 方案不需要它
          return wxp(wx.login)
            .catch(function () { return null })
            .then(function (login) {
              // 与线上 getSteps 相同的协议，不改云端函数
              const payload = {
                encryptedData: weRun.encryptedData,
                iv: weRun.iv,
                code: login && login.code,
                clientDate: todayStr()
              }
              if (weRun.cloudID) payload.weRunData = wx.cloud.CloudID(weRun.cloudID)
              return wx.cloud.callFunction({ name: GET_STEPS_FN, data: payload })
            })
        })
      })
      .then(function (res) {
        if (!res) return
        const r = res.result || {}
        if (!r.ok) {
          that.setData({ tip: r.message || doctor.friendlyText({ errMsg: String(r.code || '') }, GET_STEPS_FN) })
          return
        }
        if (!require('../../utils/step-day').valid(r)) {
          that.setData({tip:'步数日期或读数需要重新核对，请再次同步'})
          return
        }
        that.applyProgress(r.todaySteps, r.totalSteps, r.record)

        // 把今日步数喂给剧情引擎：推进节点 + 写剧情日志（失败不影响主流程）
        try {
          journey.syncSteps(r.todaySteps, {date:r.date})
          auto.markSuccess()
        } catch (err) {
          console.warn('[walk-journey] journey.syncSteps 失败：', err)
        }
        that.refreshJourney()

        const api = that.describeApi(r.api)
        that.setData({ apiOk: api.apiOk, apiText: api.apiText, tip: '' })

        wx.showToast({
          title: '已同步 ' + formatNumber(r.todaySteps) + ' 步',
          icon: 'none',
          duration: 1500
        })
      })
      .catch(function (err) {
        console.error('[walk-journey] 同步失败：', err)
        that.setData({ tip: doctor.friendlyText(err, GET_STEPS_FN) })
      })
      .then(function () {
        auto.endManual()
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





