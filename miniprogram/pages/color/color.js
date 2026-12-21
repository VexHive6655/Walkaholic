// pages/color/color.js —— 月度色彩挑战（9 张同色系照片 → 九宫格拼图 → 年度色谱墙）
const journey = require('../../journey/index')
const cc = require('../../journey/color-challenge')
const S = require('../../journey/spectrum')
const metrics = require('../../utils/photo-metrics')
const trials = require('../../journey/trials')
const cosmetics = require('../../journey/cosmetics')

const COLLAGE_PX = 900
const PAD = 15
const CELL = Math.floor((COLLAGE_PX - PAD * 4) / 3)   // 280

Page({
  data: {
    loading: true,
    colors: [],
    cur: null,
    cells: [],
    fullCells: [],
    gateOk: true,
    gateText: '',
    todaySteps: 0,
    stepText: '0',
    busy: false,
    msg: '',
    stats: null,
    trialDone: 0,
    cos: null,
    saving: false
  },

  onLoad(query) {
    // 支持 pages/color/color?color=2 直接定位到某个色系
    const id = query && query.color
    if (id !== undefined && id !== '') {
      const res = cc.select(Number(id), Date.now())
      if (!res.ok) console.warn('[color] 参数 color 无效：', id)
    }
  },

  onShow() {
    this.refresh()
  },

  refresh() {
    let snap
    try {
      snap = journey.snapshot()
    } catch (err) {
      snap = null
    }
    const todaySteps = snap ? (snap.todayRaw || 0) : 0

    const cur = cc.current(Date.now(), { todaySteps: todaySteps })
    const colors = cc.list(Date.now())
    const stats = cc.stats(Date.now())

    const cells = []
    for (let i = 0; i < S.TARGET_PHOTOS; i++) {
      const p = cur.photos[i]
      cells.push({ index: i, has: !!p, path: p ? p.path : '', no: i + 1, id: p ? p.id : '' })
    }

    this.setData({
      loading: false,
      cur: cur,
      colors: colors,
      cells: cells,
      gateOk: cur.gate.ok,
      gateText: cur.gate.text,
      todaySteps: todaySteps,
      stepText: String(todaySteps),
      stats: stats,
      trialDone: trials.stats(Date.now()).done,
      cos: cosmetics.snapshot(),
      msg: ''
    })
  },

  onSelectColor(e) {
    const id = Number(e.currentTarget.dataset.id)
    const res = cc.select(id, Date.now())
    if (!res.ok) {
      wx.showToast({ title: res.reason || '切换失败', icon: 'none' })
      return
    }
    this.refresh()
  },

  // 拍照：条件不满足时给一条降级通道，避免卡关
  onShoot(e) {
    if (this.data.busy) return
    const cur = this.data.cur
    if (!cur) return
    if (!cur.quota.left) {
      wx.showToast({ title: '今日色彩照片已满，明天再来', icon: 'none' })
      return
    }
    if (cur.count >= cur.max) {
      wx.showToast({ title: '这轮已经收满 ' + cur.max + ' 张', icon: 'none' })
      return
    }

    if (!cur.gate.ok) {
      const that = this
      wx.showModal({
        title: '还没到激活条件',
        content: cur.gate.text + '。\n也可以现在先拍一张（记为「降级打卡」，不计入条件校验）。',
        confirmText: '先拍一张',
        cancelText: '等条件满足',
        success(res) {
          if (res.confirm) that.takePhoto(true)
        }
      })
      return
    }

    this.takePhoto(false)
  },

  takePhoto(manual) {
    const that = this
    if (!wx.chooseMedia) {
      wx.showToast({ title: '当前微信版本不支持拍照', icon: 'none' })
      return
    }
    this.setData({ busy: true, msg: '' })

    wx.chooseMedia({
      count: 1,
      mediaType: ['image'],
      sourceType: ['camera', 'album'], // 可以现拍，也可以从相册选
      camera: 'back',
      sizeType: ['compressed'],
      success(res) {
        const temp = res.tempFiles && res.tempFiles[0] && res.tempFiles[0].tempFilePath
        if (!temp) { that.setData({ busy: false }); return }
        that.persist(temp, function (path) {
          metrics.analyze(path).then(function (m) {
            const out = cc.addPhoto({ path: path, lum: m.lum, hue: m.hue, manual: manual }, Date.now())
            that.setData({ busy: false })
            if (!out.ok) {
              wx.showToast({ title: out.reason || '保存失败', icon: 'none' })
              return
            }
            that.refresh()
            // 阶梯解锁：3/6/9 张各触发一次
            const unlocked = cosmetics.sync(Date.now())
            if (unlocked.justUnlocked && unlocked.justUnlocked.length) {
              that.refresh()
              const names = unlocked.justUnlocked.map(function (u) { return u.item.name }).join('、')
              const extra = unlocked.tokensGained ? '（+' + unlocked.tokensGained + ' 枚降级令牌）' : ''
              wx.showModal({
                title: '阶梯解锁',
                content: '获得：' + names + extra + '\n可以在「幻化与滤镜」里装备。',
                showCancel: false,
                confirmText: '好'
              })
              return
            }
            if (out.justCompleted) {
              wx.showModal({
                title: '色彩挑战完成',
                content: '集齐 ' + S.TARGET_PHOTOS + ' 张「' + that.data.cur.color.fullName + '」，可以生成九宫格拼图了。',
                showCancel: false,
                confirmText: '好'
              })
            } else {
              wx.showToast({ title: '已收 ' + out.count + ' / ' + S.TARGET_PHOTOS, icon: 'none' })
            }
          })
        })
      },
      fail(err) {
        that.setData({ busy: false })
        const m = (err && err.errMsg) || ''
        if (m.indexOf('cancel') >= 0) return
        wx.showToast({ title: '拍照失败：' + m, icon: 'none' })
      }
    })
  },

  // 文件名按「色系-序号」固定，重拍覆盖，不堆积
  persist(tempPath, cb) {
    const fs = wx.getFileSystemManager ? wx.getFileSystemManager() : null
    const cur = this.data.cur
    if (!fs || !wx.env || !wx.env.USER_DATA_PATH) return cb(tempPath)
    const key = 'color-' + cur.color.id + '-' + Date.now()
    const target = wx.env.USER_DATA_PATH + '/' + key + '.jpg'
    fs.saveFile({
      tempFilePath: tempPath,
      filePath: target,
      success(res) { cb((res && res.savedFilePath) || target) },
      fail() { cb(tempPath) }
    })
  },

  onCellTap(e) {
    const path = e.currentTarget.dataset.path
    if (path) {
      this.onPreview(e)
      return
    }
    this.onShoot()
  },

  onCellLongPress(e) {
    const id = e.currentTarget.dataset.id
    if (!id) return
    this.onRemove(e)
  },

  onPreview(e) {
    const path = e.currentTarget.dataset.path
    if (!path) return
    const urls = this.data.cur.photos.map(function (p) { return p.path })
    wx.previewImage({ current: path, urls: urls })
  },

  onRemove(e) {
    const id = e.currentTarget.dataset.id
    const that = this
    wx.showModal({
      title: '删掉这张？',
      content: '删掉后可以补拍。',
      confirmText: '删除',
      success(res) {
        if (!res.confirm) return
        const out = cc.removePhoto(id, Date.now())
        if (!out.ok) wx.showToast({ title: out.reason || '删除失败', icon: 'none' })
        that.refresh()
      }
    })
  },

  onSort() {
    cc.sortByBrightness(Date.now())
    this.refresh()
    wx.showToast({ title: '已按明暗排序', icon: 'none' })
  },

  onReset() {
    const that = this
    wx.showModal({
      title: '清空本轮？',
      content: '照片记录会被清掉（本地图片文件仍保留）。',
      confirmText: '清空',
      success(res) {
        if (!res.confirm) return
        cc.resetRound(Date.now())
        that.refresh()
      }
    })
  },

  // ---------- 九宫格拼图 ----------
  onCollage() {
    const cur = this.data.cur
    if (!cur || cur.count === 0) {
      wx.showToast({ title: '先拍一张照片', icon: 'none' })
      return
    }
    if (this.data.saving) return

    const that = this
    this.setData({ saving: true })

    const q = wx.createSelectorQuery().in(this)
    q.select('#collage').fields({ node: true, size: true }).exec(function (res) {
      const canvas = res && res[0] && res[0].node
      if (!canvas) {
        that.setData({ saving: false })
        wx.showToast({ title: '画布没准备好，重试一次', icon: 'none' })
        return
      }

      const ctx = canvas.getContext('2d')
      canvas.width = COLLAGE_PX
      canvas.height = COLLAGE_PX

      // 底色
      ctx.fillStyle = '#120f0e'
      ctx.fillRect(0, 0, COLLAGE_PX, COLLAGE_PX)

      const photos = cur.photos.slice(0, S.TARGET_PHOTOS)
      let loaded = 0
      let finished = false

      const finalize = function () {
        if (finished) return
        finished = true
        ctx.fillStyle = '#d4af37'
        ctx.font = 'bold 20px monospace'
        ctx.fillText('Walkaholic · ' + cur.color.fullName + ' (' + photos.length + '/' + S.TARGET_PHOTOS + ')', 20, 892)

        wx.canvasToTempFilePath({
          canvas: canvas,
          x: 0, y: 0, width: COLLAGE_PX, height: COLLAGE_PX,
          destWidth: COLLAGE_PX, destHeight: COLLAGE_PX,
          fileType: 'png',
          success(r) {
            that.setData({ saving: false })
            that.saveToAlbum(r.tempFilePath, '拼图')
          },
          fail(err) {
            that.setData({ saving: false })
            wx.showToast({ title: '生成失败：' + ((err && err.errMsg) || ''), icon: 'none' })
          }
        })
      }

      if (!photos.length) return finalize()

      photos.forEach(function (p, i) {
        const col = i % 3
        const row = Math.floor(i / 3)
        const x = PAD + col * (CELL + PAD)
        const y = PAD + row * (CELL + PAD)

        const img = canvas.createImage()
        img.onload = function () {
          try {
            // 等比裁切填满格子
            const iw = img.width || CELL
            const ih = img.height || CELL
            const scale = Math.max(CELL / iw, CELL / ih)
            const sw = CELL / scale
            const sh = CELL / scale
            const sx = (iw - sw) / 2
            const sy = (ih - sh) / 2
            ctx.drawImage(img, sx, sy, sw, sh, x, y, CELL, CELL)
          } catch (e) {
            ctx.fillStyle = '#1e1a18'
            ctx.fillRect(x, y, CELL, CELL)
          }
          loaded++
          if (loaded === photos.length) finalize()
        }
        img.onerror = function () {
          ctx.fillStyle = '#1e1a18'
          ctx.fillRect(x, y, CELL, CELL)
          loaded++
          if (loaded === photos.length) finalize()
        }
        img.src = p.path
      })

      // 兜底：3 秒还没回调就强制出图
      setTimeout(function () {
        if (!finished) finalize()
      }, 3000)
    })
  },

  saveToAlbum(filePath, label) {
    wx.saveImageToPhotosAlbum({
      filePath: filePath,
      success() {
        wx.showToast({ title: (label || '图片') + '已存相册', icon: 'success' })
      },
      fail(err) {
        const m = (err && err.errMsg) || ''
        if (m.indexOf('auth') >= 0 || m.indexOf('deny') >= 0) {
          wx.showModal({
            title: '需要相册权限',
            content: '在设置里允许「保存到相册」后再试。',
            confirmText: '去设置',
            success(res) {
              if (res.confirm) wx.openSetting()
            }
          })
          return
        }
        if (m.indexOf('cancel') >= 0) return
        wx.showToast({ title: '保存失败：' + m, icon: 'none' })
      }
    })
  },

  // 打包下载 = 逐张存相册（小程序不能直接生成 zip）
  onSaveAll() {
    const cur = this.data.cur
    if (!cur || cur.count === 0) {
      wx.showToast({ title: '还没有照片', icon: 'none' })
      return
    }
    const list = cur.photos.map(function (p) { return p.path }).filter(Boolean)
    const that = this
    let i = 0

    const next = function () {
      if (i >= list.length) {
        wx.hideLoading()
        wx.showToast({ title: '全部 ' + list.length + ' 张已存相册', icon: 'success' })
        return
      }
      const no = i + 1
      wx.showLoading({ title: '保存 ' + no + '/' + list.length, mask: true })
      wx.saveImageToPhotosAlbum({
        filePath: list[i],
        success() {
          i++
          next()
        },
        fail(err) {
          wx.hideLoading()
          const m = (err && err.errMsg) || ''
          if (m.indexOf('auth') >= 0 || m.indexOf('deny') >= 0) {
            wx.showModal({
              title: '需要相册权限',
              content: '在设置里允许「保存到相册」后再试。',
              confirmText: '去设置',
              success(res) { if (res.confirm) wx.openSetting() }
            })
          } else if (m.indexOf('cancel') < 0) {
            wx.showToast({ title: '第 ' + no + ' 张保存失败', icon: 'none' })
          }
        }
      })
    }
    next()
  },

  goWall() {
    wx.navigateTo({ url: '/pages/color-wall/color-wall' })
  },

  goTrial() {
    wx.navigateTo({ url: '/pages/trial/trial' })
  },

  goCosmetic() {
    wx.navigateTo({ url: '/pages/cosmetic/cosmetic' })
  },

  onBack() {
    wx.navigateBack()
  }
})




