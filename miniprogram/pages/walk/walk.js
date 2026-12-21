// pages/walk/walk.js —— 景点解锁任务：计时散步 + 拍照打卡
const journey = require('../../journey/index')

const STATE_TEXT = {
  done: '已解锁',
  available: '可做',
  overdue: '可补做',
  locked: '未开启'
}

Page({
  data: {
    loading: true,
    spotId: '',
    spotName: '',
    task: null,
    active: false,
    elapsedText: '00:00',
    remainText: '00:00',
    durationText: '00:00',
    durationOk: false,
    windowOk: true,
    windowText: '全天',
    canFinish: false,
    photoPath: '',
    startedText: '',
    err: '',
    tasks: []
  },

  onLoad(query) {
    this.spotId = (query && query.spotId) || ''
  },

  onShow() {
    this.refresh()
    this.startTick()
  },

  onHide() {
    this.stopTick()
  },

  onUnload() {
    this.stopTick()
  },

  startTick() {
    this.stopTick()
    const that = this
    this.timer = setInterval(function () {
      that.refresh(true)
    }, 1000)
  },

  stopTick() {
    if (this.timer) {
      clearInterval(this.timer)
      this.timer = null
    }
  },

  // 只刷新计时相关字段时传 quiet=true，避免每秒重排整个列表。
  // quiet 模式下完全走本地计算，不再每秒同步读一次 Storage。
  refresh(quiet) {
    if (quiet && this.walkBase) {
      this.tickLocal()
      return
    }

    let status
    let list
    try {
      if (!quiet) this.setData({ quota: journey.checkinQuota() })
      status = journey.walkStatus()
      if (!quiet) list = journey.pendingWalks()
    } catch (err) {
      console.error('[walk] 读取失败', err)
      this.setData({ loading: false, err: '读取失败：' + (err.message || err) })
      return
    }

    if (status && status.active) {
      // 缓存基线：之后每秒用 Date.now() 本地推算，不再碰存储
      this.walkBase = {
        startedAt: Number(status.startedAt) || Date.now(),
        durationMin: Number(status.task.durationMin) || 0,
        windowOk: !!status.windowOk
      }
      this.setData({
        loading: false,
        active: true,
        spotId: status.spotId,
        spotName: status.spotName,
        task: status.task,
        elapsedText: status.elapsedText,
        remainText: status.remainText,
        durationText: mmssText(status.task.durationMin * 60000),
        durationOk: status.durationOk,
        windowOk: status.windowOk,
        windowText: status.windowText,
        canFinish: status.canFinish,
        photoPath: status.photoPath || this.data.photoPath,
        startedText: status.startedText,
        tasks: list || this.data.tasks
      })
      return
    }

    this.walkBase = null

    // 没在计时：给"选一个待解锁景点"的视图
    if (!quiet) {
      const rows = (list || []).map(function (t) {
        return Object.assign({}, t, {
          durationText: mmssText(t.task.durationMin * 60000),
          windowText: t.task.window ? t.task.window.from + '–' + t.task.window.to : '全天',
          tagText: STATE_TEXT[t.state] || '待解锁',
          tagClass: t.state,
          canStart: !!t.canStart
        })
      })
      const pick = this.spotId
        ? rows.filter(function (r) { return r.id === this.spotId }.bind(this))[0]
        : rows.filter(function (r) { return r.canStart })[0] || rows.filter(function (r) { return !r.unlocked })[0]

      const startable = pick && pick.canStart

      this.setData({
        loading: false,
        active: false,
        tasks: rows,
        spotId: pick ? pick.id : '',
        spotName: pick ? pick.name : '',
        task: pick ? pick.task : null,
        durationText: pick ? mmssText(pick.task.durationMin * 60000) : '00:00',
        windowText: pick && pick.task.window ? pick.task.window.from + '–' + pick.task.window.to : '全天',
        elapsedText: '00:00',
        remainText: pick ? mmssText(pick.task.durationMin * 60000) : '00:00',
        durationOk: false,
        canFinish: false,
        startedText: '',
        pickState: pick ? pick.state : '',
        pickLocked: pick ? !pick.canStart : true,
        pickHint: !pick
          ? ''
          : (pick.state === 'overdue'
            ? '第 ' + pick.day + ' 天没做，可以补做'
            : (pick.state === 'locked'
              ? '第 ' + pick.day + ' 天开启（当前第 ' + pick.currentDay + ' 天）'
              : ''))
      })
    }
  },

  // 本地推算计时：不读存储，也只在数值真的变了才 setData
  tickLocal() {
    const b = this.walkBase
    if (!b) return
    const elapsedMs = Math.max(0, Date.now() - b.startedAt)
    const target = b.durationMin * 60000
    const durationOk = elapsedMs >= target
    const elapsedText = mmssText(elapsedMs)
    const remainText = mmssText(Math.max(0, target - elapsedMs))
    const canFinish = durationOk && b.windowOk && !!this.data.photoPath

    if (elapsedText === this.data.elapsedText &&
      durationOk === this.data.durationOk &&
      canFinish === this.data.canFinish) return

    this.setData({
      elapsedText: elapsedText,
      remainText: remainText,
      durationOk: durationOk,
      canFinish: canFinish
    })
  },

  onPickTask(e) {
    const id = e.currentTarget.dataset.id
    this.spotId = id
    this.refresh()
  },

  onStart() {
    if (!this.data.spotId) {
      wx.showToast({ title: '先选一个景点', icon: 'none' })
      return
    }
    const res = journey.startWalk(this.data.spotId)
    if (!res.ok) {
      wx.showToast({ title: res.reason || '开始失败', icon: 'none' })
      return
    }
    this.spotId = res.status.spotId
    this.refresh()
    wx.showToast({ title: '开始计时，去走走吧', icon: 'none' })
  },

  // 强制调起相机（不给相册入口，保证是现拍）
  onTakePhoto() {
    const that = this
    if (!wx.chooseMedia) {
      wx.showToast({ title: '当前基础库不支持拍照，请升级微信', icon: 'none' })
      return
    }
    wx.chooseMedia({
      count: 1,
      mediaType: ['image'],
      sourceType: ['camera', 'album'], // 可以现拍，也可以从相册选
      camera: 'back',
      sizeType: ['compressed'],
      success(res) {
        const temp = res.tempFiles && res.tempFiles[0] && res.tempFiles[0].tempFilePath
        if (!temp) {
          wx.showToast({ title: '没有拿到照片', icon: 'none' })
          return
        }
        that.persistPhoto(temp)
      },
      fail(err) {
        const msg = (err && err.errMsg) || ''
        if (msg.indexOf('cancel') >= 0) return
        wx.showToast({ title: '拍照失败：' + msg, icon: 'none' })
      }
    })
  },

  // 临时文件会被清理，尽量存到本地用户目录；失败就退回临时路径
  // 文件名按任务固定（shot-<spotId>.jpg）：重拍直接覆盖，不会越积越多
  persistPhoto(tempPath) {
    const that = this
    const fs = wx.getFileSystemManager ? wx.getFileSystemManager() : null
    const done = function (path) {
      that.setData({ photoPath: path })
      journey.attachWalkPhoto(path)
      if (that.walkBase) that.tickLocal()   // 拍完照立刻重算 canFinish
      wx.showToast({ title: '照片已记录', icon: 'none' })
    }
    if (!fs || !wx.env || !wx.env.USER_DATA_PATH) return done(tempPath)

    const key = String(that.data.spotId || 'x').replace(/[^a-z0-9-]/gi, '')
    const target = wx.env.USER_DATA_PATH + '/shot-' + key + '.jpg'
    try { fs.unlinkSync(target) } catch (e) { /* 没有旧文件，正常 */ }

    fs.saveFile({
      tempFilePath: tempPath,
      filePath: target,
      success(res) { done((res && res.savedFilePath) || target) },
      fail() { done(tempPath) }
    })
  },

  onPreviewPhoto() {
    if (!this.data.photoPath) return
    wx.previewImage({ urls: [this.data.photoPath] })
  },

  onFinish() {
    const res = journey.finishWalk({ photoPath: this.data.photoPath })
    if (!res.ok) {
      this.setData({ err: res.reason || '提交失败' })
      wx.showToast({ title: res.reason || '提交失败', icon: 'none' })
      return
    }
    this.stopTick()
    this.setData({ active: false, err: '' })
    wx.showModal({
      title: '景点已解锁',
      content: '「' + res.result.spotName + '」解锁成功，主界面背景已经切换。',
      showCancel: false,
      confirmText: '好',
      success() {
        wx.navigateBack()
      }
    })
  },

  onCancel() {
    const that = this
    wx.showModal({
      title: '放弃这次打卡？',
      content: '计时会清零，需要重新开始。',
      confirmText: '放弃',
      success(r) {
        if (!r.confirm) return
        journey.cancelWalk()
        that.stopTick()
        that.refresh()
      }
    })
  },

  onBack() {
    wx.navigateBack()
  }
})

function mmssText(ms) {
  const total = Math.floor(ms / 1000)
  const m = Math.floor(total / 60)
  const s = total % 60
  return (m < 10 ? '0' + m : m) + ':' + (s < 10 ? '0' + s : s)
}


