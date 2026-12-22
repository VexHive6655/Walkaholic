// pages/profile/profile.js —— 微信用户资料（头像 / 昵称）
const user = require('../../utils/user')
const sync = require('../../utils/progress-sync')
const { BRAND_NAME } = require('../../utils/config')
const doctor = require('../../utils/doctor')

Page({
  data: {
    diagnosing: false,
    diagItems: [],
    diagOk: null,
    diagSummary: '',
    brand: BRAND_NAME,
    nickName: '',
    avatarUrl: '/images/avatar-default.png',
    avatarBusy: false,
    openid: '',
    cloudOk: true,
    isNew: false,
    saving: false,
    msg: '',
    opened: false,
    // 进度云存档
    syncText: '',
    syncPending: false,
    syncRevision: 0,
    syncing: false
  },

  onShow() {
    const u = user.get() || {}
    const p = user.getProfile()

    this.setData({
      nickName: p.nickName || u.nickName || '',
      // 只显示长期有效头像（cloud fileID）；本机过期临时路径在 user.js 里已被丢掉
      avatarUrl: user.currentAvatar() || '/images/avatar-default.png',
      openid: u.openid || '',
      cloudOk: user.hasCloud(),
      isNew: !!u.isNew
    })

    this.ensureLogin()
    this.refreshSync()
  },

  refreshSync() {
    const s = sync.status()
    let text = '尚未同步'
    if (!s.hasCloud) text = '云开发未开通，进度只存本机'
    else if (s.pending) text = '有改动待上传'
    else if (s.lastSyncAt) text = '已同步 · 版本 ' + s.revision
    else if (s.revision) text = '云存档版本 ' + s.revision

    this.setData({
      syncText: text,
      syncPending: !!s.pending,
      syncRevision: s.revision || 0
    })
  },

  onSyncNow() {
    const that = this
    if (this.data.syncing) return
    this.setData({ syncing: true })
    sync.syncNow().then(function (r) {
      that.setData({ syncing: false })
      that.refreshSync()
      if (r && r.ok) {
        wx.showToast({ title: r.adopted ? '已拉取云端进度' : '进度已上传', icon: 'success' })
      } else {
        wx.showToast({ title: '同步失败：' + ((r && r.reason) || '未知'), icon: 'none' })
      }
    }).catch(function () {
      that.setData({ syncing: false })
      wx.showToast({ title: '同步失败', icon: 'none' })
    })
  },

  // 打开页面时静默注册一次（openid 由云函数给出，不用用户点授权）
  ensureLogin() {
    const that = this
    if (!user.hasCloud()) {
      that.setData({
        cloudOk: false,
        msg: '云开发还没就绪，先只保存在本机。开通云开发后会自动建号。'
      })
      return
    }
    user.ensure(true).then(function (u) {
      that.setData({
        openid: u.openid,
        isNew: !!u.isNew,
        msg: '',
        avatarUrl: user.currentAvatar() || '/images/avatar-default.png'
      })
    }).catch(function (err) {
      const raw = (err && (err.errMsg || err.message)) || String(err)
      // 云开发没开通时的原始报错（-601034）对用户没有任何意义，翻译一下
      if (raw.indexOf('-601034') >= 0 || raw.indexOf('云开发') >= 0 || raw.indexOf('没有权限') >= 0) {
        that.setData({
          cloudOk: false,
          msg: '云开发还没开通：资料先存本机，开通后会自动建号。'
        })
        return
      }
      that.setData({ msg: '注册失败：' + raw.slice(0, 60) })
    })
  },

  // 微信原生头像选择（不需要 getUserProfile）
  onChooseAvatar(e) {
    const url = e && e.detail && e.detail.avatarUrl
    if (url) this.applyAvatarPath(url)
  },

  // 从相册自选照片
  onPickAlbum() {
    const that = this
    if (this.data.avatarBusy) return
    wx.chooseMedia({
      count: 1,
      mediaType: ['image'],
      sourceType: ['album'],
      sizeType: ['compressed'],
      success: function (res) {
        const f = res && res.tempFiles && res.tempFiles[0]
        if (f && f.tempFilePath) that.applyAvatarPath(f.tempFilePath)
      }
    })
  },

  // 选完立刻上传云存储 + 写资料，不再依赖「保存资料」按钮
  applyAvatarPath(path) {
    const that = this
    if (!path || this.data.avatarBusy) return
    const prev = user.currentAvatar() || '/images/avatar-default.png'
    this.setData({ avatarUrl: path, avatarBusy: true })
    user.setAvatar(path).then(function (r) {
      if (r && r.ok) {
        that.setData({ avatarUrl: r.url, avatarBusy: false })
        wx.showToast({ title: r.localOnly ? '已保存到本机' : '头像已保存', icon: 'success' })
      } else {
        that.setData({ avatarUrl: prev, avatarBusy: false })
        wx.showToast({ title: (r && r.message) || '头像保存失败，请重试', icon: 'none' })
      }
    }).catch(function () {
      that.setData({ avatarUrl: prev, avatarBusy: false })
      wx.showToast({ title: '头像保存失败，请重试', icon: 'none' })
    })
  },

  onAvatarError() {
    if (this.data.avatarUrl !== '/images/avatar-default.png') this.setData({ avatarUrl: '/images/avatar-default.png' })
  },

  onNickInput(e) {
    this.setData({ nickName: (e.detail && e.detail.value) || '' })
  },

  onSave() {
    const that = this
    const nick = String(this.data.nickName || '').trim()
    if (!nick) {
      wx.showToast({ title: '先填个昵称', icon: 'none' })
      return
    }
    if (this.data.saving || this.data.avatarBusy) {
      if (this.data.avatarBusy) wx.showToast({ title: '头像上传中，请稍候', icon: 'none' })
      return
    }
    this.setData({ saving: true, msg: '' })

    // 头像已在选中时单独保存；这里只更新昵称（saveProfile 会保留现有头像）
    user.updateProfile({ nickName: nick }).then(function (r) {
      that.setData({ saving: false, avatarUrl: user.currentAvatar() || '/images/avatar-default.png' })
      if (r.ok && !r.local) {
        wx.showToast({ title: '已保存', icon: 'success' })
      } else if (r.local) {
        wx.showToast({ title: '已存本机（云端未连上）', icon: 'none' })
      } else {
        wx.showToast({ title: r.message || '保存失败', icon: 'none' })
      }
    }).catch(function (err) {
      that.setData({ saving: false })
      wx.showToast({ title: (err && err.message) || '保存失败', icon: 'none' })
    })
  },

  // ---------- 环境自检 ----------
  onRunDoctor() {
    const that = this
    if (this.data.diagnosing) return
    this.setData({ diagnosing: true, diagItems: [], diagOk: null })
    doctor.run().then(function (res) {
      that.setData({
        diagnosing: false,
        diagItems: res.items,
        diagOk: res.ok,
        diagSummary: res.summary || (res.ok ? '全部正常' : (res.failed + ' 项需要处理'))
      })
    }).catch(function (err) {
      that.setData({ diagnosing: false, diagOk: false, diagSummary: '自检失败：' + String(err && err.errMsg || err) })
    })
  },

  onBack() {
    wx.navigateBack()
  }
})



