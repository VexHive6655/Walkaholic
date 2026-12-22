// pages/trial/trial.js —— 12 色试炼（出发 → 到达，用微信运动前后差值结算）
const journey = require('../../journey/index')
const cc = require('../../journey/color-challenge')
const trials = require('../../journey/trials')
const trip = require('../../journey/trip')
const cities = require('../../journey/cities')
const werun = require('../../utils/werun')
const { formatNumber } = require('../../utils/util')

function mmss(ms) {
  const s = Math.max(0, Math.floor(ms / 1000))
  const m = Math.floor(s / 60)
  const r = s % 60
  return (m < 10 ? '0' + m : m) + ':' + (r < 10 ? '0' + r : r)
}

Page({
  data: {
    list: [],
    stats: null,
    stepText: '0',
    busy: '',
    active: null,       // 进行中的行程
    elapsedText: '00:00',
    stepHint: '',
    cityName: '',
    cityNames: [],
    cityIndex: 0
  },

  onShow() {
    this.refresh()
    this.startTick()
    this.settle()
  },

  onHide() {
    this.stopTick()
  },

  onUnload() {
    this.stopTick()
  },

  refresh() {
    const now = Date.now()
    let snap = null
    try {
      snap = journey.snapshot()
    } catch (err) {
      snap = null
    }

    const wall = cc.wall(new Date(now).getFullYear(), 'month', now)
    const doneMap = {}
    wall.items.forEach(function (x) { if (x.done) doneMap[x.id] = true })

    const active = trip.current()

    const list = trials.list(now, { done: doneMap }).map(function (t) {
      const running = !!active && active.taskId === 'trial-' + t.id
      return Object.assign({}, t, {
        stepsText: formatNumber(t.steps),
        statusText: t.done ? '已完成' : (t.unlocked ? '可挑战' : '未解锁'),
        running: running,
        // 能不能点「出发」
        canStart: t.unlocked && !t.done && !active,
        canArrive: running,
        betterElsewhere: t.unlocked && !t.done && !!active && !running
      })
    })

    const cityId = cities.current()
    this.setData({
      list: list,
      stats: trials.stats(now),
      active: active,
      stepText: snap ? formatNumber(snap.todayRaw || 0) : '0',
      cityName: cities.nameOf(cityId),
      cityNames: cities.list().map(function (c) { return c.name }),
      cityIndex: cities.indexOf(cityId)
    })
    if (active) this.tick()
  },

  // 选择城市（只改展示地点，不申请定位权限）
  onPickCity(e) {
    const idx = Number(e.detail.value)
    const c = cities.list()[idx]
    if (!c || cities.current() === c.id) return
    cities.setCurrent(c.id)
    this.refresh()
  },

  /* ---------- 计时 ---------- */
  startTick() {
    this.stopTick()
    const that = this
    this.timer = setInterval(function () { that.tick() }, 1000)
  },

  stopTick() {
    if (this.timer) {
      clearInterval(this.timer)
      this.timer = null
    }
  },

  tick() {
    const a = this.data.active
    if (!a) return
    this.setData({ elapsedText: mmss(Date.now() - a.startAt) })
  },

  /* ---------- 出发 ---------- */
  onStart(e) {
    const id = Number(e.currentTarget.dataset.id)
    const item = this.data.list.filter(function (x) { return x.id === id })[0]
    if (!item || !item.canStart) {
      wx.showToast({ title: '现在不能出发', icon: 'none' })
      return
    }
    if (this.data.busy) return
    this.setData({ busy: 'start-' + id })

    const that = this
    werun.currentSteps().then(function (r) {
      if (!r.ok) {
        that.setData({ busy: '' })
        wx.showModal({
          title: '读不到步数',
          content: (r.reason || '') + '\n请先到「旅途统计」点一次「立即同步步数」，确认微信运动已开启。',
          showCancel: false
        })
        return
      }

      const out = trip.start({
        taskId: 'trial-' + id,
        title: item.name,
        startSteps: r.steps,
        minSteps: item.steps
      })
      that.setData({ busy: '' })
      if (!out.ok) {
        wx.showToast({ title: out.reason || '出发失败', icon: 'none' })
        return
      }
      that.refresh()
      wx.showToast({ title: '已出发 · 起点 ' + formatNumber(r.steps) + ' 步', icon: 'none' })
    })
  },

  /* ---------- 到达 ---------- */
  onArrive(e) {
    const id = Number(e.currentTarget.dataset.id)
    const item = this.data.list.filter(function (x) { return x.id === id })[0]
    if (!item || !item.canArrive) return
    if (this.data.busy) return

    const that = this
    wx.showModal({
      title: '到达了？',
      content: '确认到达「' + item.place + '」，拍一张现场照完成打卡。',
      confirmText: '拍照打卡',
      success(res) {
        if (!res.confirm) return
        that.takePhoto(id)
      }
    })
  },

  takePhoto(id) {
    const that = this
    this.setData({ busy: 'arrive-' + id })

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
        const m = (err && err.errMsg) || ''
        if (m.indexOf('cancel') >= 0) return
        wx.showToast({ title: '拍照失败：' + m, icon: 'none' })
      }
    })
  },

  finish(id, photo) {
    const that = this
    werun.currentSteps().then(function (r) {
      if (!r.ok) {
        that.setData({ busy: '' })
        wx.showModal({
          title: '读不到步数',
          content: (r.reason || '') + '\n步数确认不了，这一程先保留着，回头再来点一次「到达」。',
          showCancel: false
        })
        return
      }

      const out = trip.arrive({ endSteps: r.steps, photo: photo })
      that.setData({ busy: '' })
      if (!out.ok) {
        wx.showToast({ title: out.reason || '结算失败', icon: 'none' })
        return
      }

      const t = out.trip
      const detail = '这一程 ' + t.durationMin + ' 分钟 · ' + formatNumber(t.deltaSteps || 0) + ' 步'

      if (out.status === 'done') {
        const rec = trials.complete(id, { photo: photo, steps: t.deltaSteps }, Date.now())
        that.refresh()
        wx.showModal({
          title: rec.ok ? '试炼完成' : '步数确认中',
          content: rec.ok ? (detail + '\n「' + t.title + '」打卡成功。') : (detail + '\n' + (rec.reason || '') + '\n稍后会自动重算。'),
          showCancel: false
        })
        return
      }

      if (out.status === 'pending') {
        that.refresh()
        wx.showModal({
          title: '已到达，步数确认中',
          content: detail + '\n微信运动有同步延迟，30 分钟后会自动重算；也可以稍后回到这个页面再试一次「到达」。',
          showCancel: false
        })
        return
      }

      that.refresh()
      wx.showModal({ title: '这一程没通过', content: (t.reason || '') + '\n' + detail, showCancel: false })
    })
  },

  persist(id, tempPath, cb) {
    const fs = wx.getFileSystemManager ? wx.getFileSystemManager() : null
    if (!fs || !wx.env || !wx.env.USER_DATA_PATH) return cb(tempPath)
    const target = wx.env.USER_DATA_PATH + '/trial-' + id + '.jpg'
    try { fs.unlinkSync(target) } catch (e) {}
    fs.saveFile({
      tempFilePath: tempPath,
      filePath: target,
      success(res) { cb((res && res.savedFilePath) || target) },
      fail() { cb(tempPath) }
    })
  },

  /* ---------- 待结算 ---------- */
  settle() {
    const that = this
    trip.settlePending(function () {
      return werun.currentSteps({ force: true }).then(function (r) {
        return r.ok ? r.steps : null
      })
    }).then(function (res) {
      if (res && res.changed) {
        that.refresh()
        const okCount = res.results.filter(function (x) { return x.status === 'done' }).length
        if (okCount) wx.showToast({ title: okCount + ' 段行程步数已确认', icon: 'none' })
      }
    })
  },

  onAbort() {
    const that = this
    wx.showModal({
      title: '放弃这一程？',
      content: '起点记录会作废，可以重新出发。',
      confirmText: '放弃',
      success(res) {
        if (!res.confirm) return
        trip.abort()
        that.refresh()
      }
    })
  },

  onHistory() {
    const h = trip.history(10)
    if (!h.length) {
      wx.showToast({ title: '还没有行程记录', icon: 'none' })
      return
    }
    const text = h.map(function (x) {
      const tag = x.status === 'done' ? '✓' : (x.status === 'pending' ? '…' : '✗')
      return tag + ' ' + (x.title || x.taskId) + ' · ' + (x.durationMin || 0) + '分 · ' + (x.deltaSteps || 0) + '步'
    }).join('\n')
    wx.showModal({ title: '最近行程', content: text, showCancel: false })
  },

  goColor() {
    wx.navigateTo({ url: '/pages/color/color' })
  },

  onPreview(e) {
    const path = e.currentTarget.dataset.path
    if (path) wx.previewImage({ urls: [path] })
  },

  onBack() {
    wx.navigateBack()
  }
})


