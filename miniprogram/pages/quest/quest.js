// pages/quest/quest.js —— 支线任务：实景拍照打卡 → 解锁本世界的同伴 / 装备
//
// 不校验地理位置、不设时段：只要满足「当日步数 + 拍照」就能打卡。
// 地点只作为展示和导航用（wx.openLocation 不需要定位权限）。
const journey = require('../../journey/index')
const cities = require('../../journey/cities')
const { formatNumber } = require('../../utils/util')

Page({
  data: {
    quests: [],
    done: 0,
    total: 0,
    themeName: '',
    todaySteps: 0,
    busy: '',
    cityName: '',
    cityNames: [],
    cityIndex: 0
  },

  onLoad(query) {
    // 体验版启动页可以带参数：pages/quest/quest?task=lotr-q2 把某个支线高亮出来
    const id = query && query.task
    if (id) this.focusId = String(id)
  },

  onShow() {
    this.refresh()
  },

  refresh() {
    let snap
    try {
      snap = journey.snapshot()
    } catch (err) {
      console.error('[quest] snapshot 失败', err)
      return
    }

    const todaySteps = snap.todayRaw || 0
    const that = this

    const quests = (snap.quests || []).map(function (q) {
      const stepsNeed = (q.requires && q.requires.stepsToday) || 0
      const stepsOk = todaySteps >= stepsNeed

      let btnText = '拍照打卡'
      if (q.done) btnText = ''
      else if (!snap.quota.left) btnText = '明天再来'
      else if (!stepsOk) btnText = '步数不足'

      return Object.assign({}, q, {
        short: String(q.title || '').replace(/^(拍摄|打卡)：/, ''),
        stepsText: formatNumber(stepsNeed),
        stepsLeftText: formatNumber(Math.max(0, stepsNeed - todaySteps)),
        stepsOk: stepsOk,
        canShoot: !q.done && stepsOk && snap.quota.left > 0,
        btnText: btnText,
        focused: !!that.focusId && q.id === that.focusId
      })
    })

    this.setData({
      quota: snap.quota,
      quests: quests,
      done: quests.filter(function (q) { return q.done }).length,
      total: quests.length,
      themeName: snap.theme ? snap.theme.name : '',
      todaySteps: todaySteps,
      cityName: snap.city ? snap.city.name : '',
      cityNames: (snap.city && snap.city.list ? snap.city.list : []).map(function (c) { return c.name }),
      cityIndex: snap.city ? snap.city.index : 0
    })
  },

  // 选择城市（只改展示地点，不申请定位权限）
  onPickCity(e) {
    const idx = Number(e.detail.value)
    const c = cities.list()[idx]
    if (!c || cities.current() === c.id) return
    cities.setCurrent(c.id)
    this.refresh()
  },

  // 导航过去（只读坐标，不申请定位权限）
  onNavigate(e) {
    const id = e.currentTarget.dataset.id
    const q = this.data.quests.filter(function (x) { return x.id === id })[0]
    if (!q) return
    const g = q.geo || null
    if (!g || typeof g.latitude !== 'number' || typeof g.longitude !== 'number') {
      wx.showToast({ title: '这个任务没有坐标', icon: 'none' })
      return
    }
    wx.openLocation({
      latitude: g.latitude,
      longitude: g.longitude,
      name: q.spot,
      address: q.short,
      scale: 16
    })
  },

  // ---------- 拍照 ----------
  onShoot(e) {
    if (this.data.busy) return
    this.refresh()
    if (!this.data.quota.left) return
    const id = e.currentTarget.dataset.id
    const q = this.data.quests.filter(function (x) { return x.id === id })[0]
    if (!q) return

    if (!q.stepsOk) {
      wx.showModal({
        title: '步数还不够',
        content: '「' + q.short + '」需要当天走满 ' + q.stepsText + ' 步，现在还差 ' + q.stepsLeftText + ' 步。',
        showCancel: false,
        confirmText: '知道了'
      })
      return
    }

    const that = this
    this.setData({ busy: id })
    wx.chooseMedia({
      count: 1,
      mediaType: ['image'],
      sourceType: ['camera', 'album'], // 可以现拍，也可以从相册选
      camera: 'back',
      sizeType: ['compressed'],
      success(res) {
        const temp = res.tempFiles && res.tempFiles[0] && res.tempFiles[0].tempFilePath
        if (!temp) { that.setData({ busy: '' }); return }
        that.persist(id, temp, function (path) { that.finish(id, path) })
      },
      fail(err) {
        that.setData({ busy: '' })
        const msg = (err && err.errMsg) || ''
        if (msg.indexOf('cancel') >= 0) return
        wx.showToast({ title: '拍照失败：' + msg, icon: 'none' })
      }
    })
  },

  // 文件名按任务固定（quest-<taskId>.jpg）：重拍覆盖，不会越积越多
  persist(taskId, tempPath, cb) {
    const fs = wx.getFileSystemManager ? wx.getFileSystemManager() : null
    if (!fs || !wx.env || !wx.env.USER_DATA_PATH) return cb(tempPath)
    const key = String(taskId || 'x').replace(/[^a-z0-9-]/gi, '')
    const target = wx.env.USER_DATA_PATH + '/quest-' + key + '.jpg'
    try { fs.unlinkSync(target) } catch (e) { /* 没有旧文件，正常 */ }
    fs.saveFile({
      tempFilePath: tempPath,
      filePath: target,
      success(res) { cb((res && res.savedFilePath) || target) },
      fail() { cb(tempPath) }
    })
  },

  finish(id, photoPath) {
    let res
    try {
      res = journey.completeTask(id, {
        photoPath: photoPath,
        stepsToday: this.data.todaySteps
      })
    } catch (err) {
      this.setData({ busy: '' })
      wx.showToast({ title: '提交失败：' + (err.message || err), icon: 'none' })
      return
    }

    this.setData({ busy: '' })
    if (!res.ok) {
      wx.showToast({ title: res.reason || '条件不满足', icon: 'none' })
      return
    }

    this.refresh()
    wx.showModal({
      title: '打卡成功',
      content: '获得：' + (res.rewards || []).join('、'),
      showCancel: false,
      confirmText: '好'
    })
  },

  onBack() {
    wx.navigateBack()
  }
})


