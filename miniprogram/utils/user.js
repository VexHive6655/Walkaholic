// utils/user.js —— 微信用户（openid 静默注册）与头像资料
//
// 说明：
//   * openid 由云函数 getWXContext() 直接给出，用户无需点「授权」即可注册
//   * 昵称/头像需要用户主动填（chooseAvatar + input type=nickname），属于「完善资料」
//   * 头像：微信 chooseAvatar / 相册选出来的都是【临时路径】。临时路径绝对不能当正式头像保存；
//     必须先上传云存储，换成 cloud:// 的 fileID 再写入 users.avatarUrl（组件 image 支持 cloud fileID）
//   * 云开发没开通时这里全部走降级：不阻塞任何本地功能
const { LOGIN_FN } = require('./config')

const KEY = 'walkaholic_user_v1'
const PROFILE_KEY = 'walkaholic_profile_v1'

let cache = null
let inflight = null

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

/* ---------- 头像地址：只信「长期有效」的地址 ---------- */
// cloud:// 云存储 fileID；https 外链（不含临时 tmp 路径）。http://tmp/...、wxfile://tmp... 一律丢弃。
function normalizeAvatar(url) {
  const s = String(url == null ? '' : url).trim()
  if (!s) return ''
  if (/^cloud:\/\//i.test(s)) return s
  if (/^https:\/\//i.test(s) && s.indexOf('tmp') < 0) return s
  return ''
}

function isTempAvatar(url) {
  const s = String(url || '')
  if (!s) return false
  return /^wxfile:\/\//i.test(s) || /^https?:\/\/(tmp|usr)\//i.test(s) || /\/\/tmp[._/-]/i.test(s) || /tmp[._-]\w+\.(jpg|jpeg|png|webp)/i.test(s)
}

function currentAvatar() {
  const p = getProfile()
  const u = get() || {}
  return normalizeAvatar(p.avatarUrl) || normalizeAvatar(u.avatarUrl) || ''
}

function get() {
  if (!cache) cache = read(KEY)
  return cache
}

function getProfile() {
  const raw = read(PROFILE_KEY) || {}
  return {
    nickName: raw.nickName || '',
    avatarUrl: normalizeAvatar(raw.avatarUrl)
  }
}

// 合并保存：没传的字段保持原值；临时头像路径不写进正式档案
function saveProfile(p) {
  const prev = getProfile()
  const hasNick = p && Object.prototype.hasOwnProperty.call(p, 'nickName')
  const hasAvatar = p && Object.prototype.hasOwnProperty.call(p, 'avatarUrl')
  const next = {
    nickName: hasNick ? String((p && p.nickName) || '') : (prev.nickName || ''),
    avatarUrl: hasAvatar ? normalizeAvatar(p && p.avatarUrl) : (prev.avatarUrl || '')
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
// 并发调用复用同一个 in-flight Promise，避免一次启动打两条 login。
function ensure(force) {
  const cached = get()
  if (cached && cached.openid && !force) return Promise.resolve(cached)
  if (inflight) return inflight

  inflight = call({ action: 'login' }).then(function (r) {
    inflight = null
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
      avatarUrl: normalizeAvatar(u.avatarUrl) || profile.avatarUrl || '',
      at: Date.now()
    }
    cache = next
    write(KEY, next)
    // 云端与本地合并后的档案写回本地，保持两个 key 一致，避免旧的临时路径压住云端有效头像
    write(PROFILE_KEY, { nickName: next.nickName, avatarUrl: next.avatarUrl })
    return next
  }, function (err) {
    inflight = null
    throw err
  })
  return inflight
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
      const merged = Object.assign({}, get() || {}, { registered: true, nickName: local.nickName, avatarUrl: local.avatarUrl })
      cache = merged
      write(KEY, merged)
      write(PROFILE_KEY, { nickName: local.nickName, avatarUrl: local.avatarUrl })
      return { ok: true, local: false, profile: local }
    }
    return { ok: false, local: true, message: (r && r.message) || '云端保存失败', profile: local }
  }).catch(function (err) {
    return { ok: false, local: true, message: (err && err.message) || '云端保存失败', profile: local }
  })
}

function extOf(path) {
  const m = String(path || '').match(/\.(jpe?g|png|webp|gif)(?:\?|$)/i)
  return m ? m[1].toLowerCase() : 'jpg'
}

// 头像上传到云存储：成功 resolve {ok:true,url:'cloud://...'}；
// 失败 resolve {ok:false,url:''}（绝不把临时路径当 url 返回，防止它被存进档案）
function uploadAvatar(tempPath) {
  return new Promise(function (resolve) {
    if (!tempPath) return resolve({ ok: false, url: '', reason: 'empty' })
    if (!hasCloud() || !wx.cloud.uploadFile) return resolve({ ok: false, url: '', reason: 'no-cloud' })

    const doUpload = function () {
      const u = get() || {}
      const name = 'avatars/' + (u.openid || 'anon') + '/' + Date.now() + '_' + Math.floor(Math.random() * 1000000) + '.' + extOf(tempPath)
      try {
        wx.cloud.uploadFile({
          cloudPath: name,
          filePath: tempPath,
          success: function (res) {
            if (res && res.fileID) resolve({ ok: true, url: res.fileID })
            else resolve({ ok: false, url: '', reason: 'no-fileID' })
          },
          fail: function (err) {
            resolve({ ok: false, url: '', reason: (err && (err.errMsg || err.message)) || 'upload-fail' })
          }
        })
      } catch (e) {
        resolve({ ok: false, url: '', reason: 'upload-throw' })
      }
    }

    if (get() && get().openid) {
      doUpload()
    } else {
      ensure().then(doUpload, function () { doUpload() })
    }
  })
}

// 「选一张图 → 立即上传 → 立即写资料」的完整动作。
// 页面在选图回调里直接调用它即可，不再依赖「保存资料」按钮。
function setAvatar(tempPath) {
  return uploadAvatar(tempPath).then(function (up) {
    if (!up.ok || !up.url) {
      return { ok: false, message: '头像上传失败，请检查网络后重试', reason: up.reason || 'upload-fail' }
    }
    return updateProfile({ avatarUrl: up.url }).then(function (r) {
      if (r.ok && !r.local) return { ok: true, url: up.url, localOnly: false }
      if (r.local) return { ok: true, url: up.url, localOnly: true, message: '头像已保存到本机，云端稍后重试' }
      return { ok: false, message: r.message || '头像已上传，但保存资料失败，请重试', url: up.url }
    })
  })
}

function status() {
  const u = get()
  if (!u || !u.openid) return 'none' // 未注册
  if (!u.nickName && !normalizeAvatar(u.avatarUrl)) return 'registered' // 已建档，未完善资料
  return 'profile' // 资料齐全
}

function clear() {
  cache = null
  inflight = null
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
  setAvatar: setAvatar,
  currentAvatar: currentAvatar,
  normalizeAvatar: normalizeAvatar,
  isTempAvatar: isTempAvatar,
  status: status,
  clear: clear,
  hasCloud: hasCloud
}
