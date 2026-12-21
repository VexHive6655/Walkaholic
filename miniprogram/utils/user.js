// utils/user.js —— 微信用户（openid 静默注册）
//
// 说明：
//   * openid 由云函数 getWXContext() 直接给出，用户无需点「授权」即可注册
//   * 昵称/头像需要用户主动填（chooseAvatar + input type=nickname），属于「完善资料」
//   * 云开发没开通时这里全部走降级：不阻塞任何本地功能
const { LOGIN_FN } = require('./config')

const KEY = 'walkaholic_user_v1'
const PROFILE_KEY = 'walkaholic_profile_v1'

let cache = null

function read(key) {
  try {
    const v = wx.getStorageSync(key)
    return v && typeof v === 'object' ? v : null
  } catch (e) {
    return null
  }
}

function write(key, v) {
  try {
    wx.setStorageSync(key, v)
  } catch (e) {
    // 写不进去不影响内存态
  }
}

function get() {
  if (!cache) cache = read(KEY)
  return cache
}

function getProfile() {
  return read(PROFILE_KEY) || { nickName: '', avatarUrl: '' }
}

function saveProfile(p) {
  const next = {
    nickName: (p && p.nickName) || '',
    avatarUrl: (p && p.avatarUrl) || ''
  }
  write(PROFILE_KEY, next)
  if (cache) {
    cache.nickName = next.nickName
    cache.avatarUrl = next.avatarUrl
    write(KEY, cache)
  }
  return next
}

function hasCloud() {
  return require('./cloud-ready')()
}

function call(payload) {
  return new Promise(function (resolve, reject) {
    if (!hasCloud()) {
      reject({ code: 'NO_CLOUD', message: '没有云开发能力' })
      return
    }
    wx.cloud.callFunction({ name: LOGIN_FN, data: payload }).then(function (res) {
      resolve((res && res.result) || {})
    }).catch(function (err) {
      reject(err || { code: 'CALL_FAIL', message: '云函数调用失败' })
    })
  })
}

// 静默注册 / 登录。force=true 时忽略本地缓存重新拉一次。
function ensure(force) {
  const cached = get()
  if (cached && cached.openid && !force) return Promise.resolve(cached)

  return call({ action: 'login' }).then(function (r) {
    if (!r || !r.ok) {
      throw Object.assign(new Error((r && r.message) || '登录失败'), { code: (r && r.code) || 'LOGIN_FAIL' })
    }
    const u = r.user || {}
    const profile = getProfile()
    const next = {
      openid: r.openid,
      isNew: !!r.isNew,
      registered: !!u.registered,
      nickName: u.nickName || profile.nickName || '',
      avatarUrl: u.avatarUrl || profile.avatarUrl || '',
      at: Date.now()
    }
    cache = next
    write(KEY, next)
    return next
  })
}

// 更新资料；云端失败时至少保住本地
function updateProfile(patch) {
  const local = saveProfile(patch)
  if (!hasCloud()) {
    return Promise.resolve({ ok: true, local: true, profile: local })
  }
  return call({
    action: 'profile',
    nickName: local.nickName,
    avatarUrl: local.avatarUrl
  }).then(function (r) {
    if (r && r.ok) {
      const next = Object.assign({}, get() || {}, { registered: true, nickName: local.nickName, avatarUrl: local.avatarUrl })
      cache = next
      write(KEY, next)
      return { ok: true, local: false, profile: local }
    }
    return { ok: false, local: true, message: (r && r.message) || '云端保存失败', profile: local }
  }).catch(function (err) {
    return { ok: false, local: true, message: (err && err.message) || '云端保存失败', profile: local }
  })
}

// 头像上传到云存储（失败就保留本地临时路径）
function uploadAvatar(tempPath) {
  return new Promise(function (resolve) {
    if (!tempPath) return resolve({ ok: false, url: '' })
    if (!hasCloud() || !wx.cloud.uploadFile) return resolve({ ok: false, url: tempPath })
    const ext = (String(tempPath).match(/\.(\w+)$/) || [])[1] || 'jpg'
    const name = 'avatars/' + (get() ? get().openid : 'anon') + '_' + Date.now() + '.' + ext
    wx.cloud.uploadFile({
      cloudPath: name,
      filePath: tempPath,
      success(res) { resolve({ ok: true, url: res.fileID || '' }) },
      fail() { resolve({ ok: false, url: tempPath }) }
    })
  })
}

function status() {
  const u = get()
  if (!u || !u.openid) return 'none' // 未注册
  if (!u.nickName && !u.avatarUrl) return 'registered' // 已建档，未完善资料
  return 'profile' // 资料齐全
}

function clear() {
  cache = null
  try {
    wx.removeStorageSync(KEY)
    wx.removeStorageSync(PROFILE_KEY)
  } catch (e) {}
}

module.exports = {
  get: get,
  getProfile: getProfile,
  saveProfile: saveProfile,
  ensure: ensure,
  updateProfile: updateProfile,
  uploadAvatar: uploadAvatar,
  status: status,
  clear: clear,
  hasCloud: hasCloud
}
