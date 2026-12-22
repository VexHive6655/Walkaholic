// app.js
// 【需要手动替换】cloudfunctions/getSteps/config.js 里的 API_URL；本文件通常不用改。
const { CLOUD_ENV_ID } = require('./utils/config')
const user = require('./utils/user')
const sync = require('./utils/progress-sync')
const journey = require('./journey/index')
const colorChallenge = require('./journey/color-challenge')
const trials = require('./journey/trials')
const cosmetics = require('./journey/cosmetics')
const archive = require('./journey/archive')
const cities = require('./journey/cities')
const equipView = require('./utils/equip-view')

App({
  onLaunch(options) {
    // 先判体验模式：带 ?demo=1 时把存储换成内存版，后面的云同步会自动跳过
    this.applyLaunchQuery(options && options.query)

    // 先做一次本地照片清理，和云开发是否可用无关
    this.prunePhotos()

    if (!wx.cloud) {
      console.error('[walk-journey] 当前基础库不支持云开发，请在开发者工具「详情-本地设置」把调试基础库调到 2.7.0 以上')
      return
    }

    this.globalData.cloudOk=false
    require('./utils/cloud-ready').setReady(false)
    if (!CLOUD_ENV_ID || journey.isDemo()) return
    const cloudOptions = { traceUser: true, env:CLOUD_ENV_ID }

    // 关键：项目没关联云环境时 cloud.init 会抛错，一旦抛在 onLaunch 里整个小程序白屏。
    // 所以这里必须兜住——没有云开发时退化为「纯本地模式」，其它功能照常可用。
    try {
      wx.cloud.init(cloudOptions)
      this.globalData.cloudOk = true
      require('./utils/cloud-ready').setReady(true)
      console.log('[walk-journey] cloud.init ok, env =', CLOUD_ENV_ID || '(默认环境)')
    } catch (err) {
      this.globalData.cloudOk = false
      require('./utils/cloud-ready').setReady(false)
      console.error('[walk-journey] cloud.init 失败，已降级为本地模式：', err)
      wx.showModal({
        title: '云开发未就绪',
        content: '当前只能本地使用，进度不会同步到云端。\n请在开发者工具里为项目选择云开发环境。',
        showCancel: false,
        confirmText: '知道了'
      })
      return
    }

    // 静默注册：openid 由云函数 getWXContext() 给出，用户不用点授权。
    // 失败（云开发没开通 / users 集合没建）不阻塞任何本地功能。
    user.ensure().then(function (u) {
      console.log('[walk-journey] 用户已就绪:', u.isNew ? '（新用户）' : '（老用户）')
    }).catch(function (err) {
      console.warn('[walk-journey] 静默注册失败:', (err && (err.message || err.code)) || err)
    })

    // 进度云存档：启动时先拉云端（云端更靠前就采纳），之后每次存储变更防抖上传
    sync.onAdopt(function () {
      console.log('[walk-journey] 已采纳云端进度')
      const pages = typeof getCurrentPages === 'function' ? getCurrentPages() : []
      const page = pages[pages.length - 1]
      if (page && typeof page.onShow === 'function') {
        try { page.onShow() } catch (e) { /* 刷新失败无所谓 */ }
      }
    })

    sync.init().then(function (r) {
      if (r && (r.adopted || r.ok === false)) {
        console.log('[walk-journey] 进度同步:', r.adopted ? '采纳云端' : ('跳过（' + r.reason + '）'))
      }
    }).catch(function () { /* 已经内部处理 */ })
  },

  // 热启动（小程序在后台，用户又扫了带参数的码）
  onShow(options) {
    this.applyLaunchQuery(options && options.query)
    this.settleTrips()
    this.autoSyncSteps()
    this.archiveWorlds()
  },

  // 自动同步步数：已授权过微信运动才跑，10 分钟最多一次，失败静默
  autoSyncSteps() {
    try {
      const auto = require('./utils/auto-sync')
      auto.start().catch(function () {})
    } catch (e) { /* 自动同步失败不影响启动 */ }
  },

  // 世界总结：走完的世界自动冻结一份档案
  archiveWorlds() {
    try {
      const made = archive.ensureAll(Date.now())
      if (made.length) console.log('[walk-journey] 生成世界总结', made.length, '份')
    } catch (e) { /* 归档失败不影响启动 */ }
  },

  // 行程待结算：小程序没后台，只能在每次回到前台时补算
  settleTrips() {
    try {
      const trip = require('./journey/trip')
      const werun = require('./utils/werun')
      trip.settlePending(function () {
        return werun.currentSteps({ force: true }).then(function (r) {
          return r.ok ? r.steps : null
        })
      }).then(function (res) {
        if (res && res.changed) console.log('[walk-journey] 行程结算完成', res.changed, '段')
      }).catch(function () {})
    } catch (e) { /* 结算失败不影响启动 */ }
  },

  // 体验版启动页带 ?demo=1 时进入演示模式
  applyLaunchQuery(query) {
    if (!query) return
    const v = String(query.demo)
    if (v !== '1' && v !== 'true') return
    if (journey.isDemo()) return
    journey.enterDemo()
    colorChallenge.setDemo(true)
    trials.setDemo(true)
    cosmetics.setDemo(true)
    archive.setDemo(true)
    cities.setDemo(true)
    equipView.setDemo(true)
    console.log('[walk-journey] 已进入体验模式（演示数据，不影响真实进度）')
  },

  // 退出体验模式（页面统一调这个，保证两套存储一起复位）
  exitDemo() {
    journey.exitDemo()
    colorChallenge.setDemo(false)
    trials.setDemo(false)
    cosmetics.setDemo(false)
    archive.setDemo(false)
    cities.setDemo(false)
    equipView.setDemo(false)
    wx.reLaunch({ url: '/pages/welcome/welcome' })
  },

  // 切后台时把还没上传的进度立刻推上去，避免防抖窗口里丢改动
  onHide() {
    require('./utils/auto-sync').stop()
    try {
      sync.flush()
    } catch (e) { /* ignore */ }
  },

  // 清理历史遗留的「时间戳命名」照片。
  // 现在拍照都写固定文件名（shot-<id>.jpg / quest-<id>.jpg），重拍会覆盖，
  // 所以总数上限 = 景点数 + 支线数，不会无限增长。这里只清旧版本留下的。
  prunePhotos() {
    try {
      if (!wx.getFileSystemManager || !wx.env || !wx.env.USER_DATA_PATH) return
      const fs = wx.getFileSystemManager()
      const dir = wx.env.USER_DATA_PATH
      const list = fs.readdirSync(dir) || []
      const legacy = /^(shot|quest)-\d{10,}\.jpg$/
      let removed = 0
      for (let i = 0; i < list.length; i++) {
        if (!legacy.test(list[i])) continue
        try {
          fs.unlinkSync(dir + '/' + list[i])
          removed++
        } catch (e) {
          // 单个文件删不掉不影响其他
        }
      }
      if (removed) console.log('[walk-journey] 清理旧照片 ' + removed + ' 张')
    } catch (e) {
      // 目录读不到就算了，不阻塞启动
    }
  },

  globalData: {
    // 最近一次同步结果，index 与 map 之间共享，减少一次云函数调用
    lastSync: null
  }
})








