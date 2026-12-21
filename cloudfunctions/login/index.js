// cloudfunctions/login/index.js
// 微信用户注册 / 登录（静默注册：第一次调用 getWXContext 就拿到 openid 并建档）
//
// 用法（小程序端 wx.cloud.callFunction）：
//   { action: 'login' }                              静默注册 / 登录
//   { action: 'profile', nickName, avatarUrl, cloudAvatar }  更新资料
//   { action: 'me' }                                 查询自己
//
// 前置：云开发控制台建好 users 集合（权限建议「仅创建者可读写」）
const cloud = require('wx-server-sdk')

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })

const db = cloud.database()
const _ = db.command
const USERS = 'users'

const COL_NOT_EXIST = -502005

function fail(code, message) {
  return { ok: false, code: code, message: message }
}

async function found(openid) {
  const res = await db.collection(USERS).where({ openid: openid }).limit(1).get()
  return res.data && res.data.length ? res.data[0] : null
}

async function login(openid, unionid, appid) {
  const now = Date.now()
  const exist = await found(openid)

  if (exist) {
    await db.collection(USERS).doc(exist._id).update({
      data: { lastSeenAt: now, loginCount: _.inc(1) }
    })
    return {
      ok: true,
      openid: openid,
      isNew: false,
      user: Object.assign({}, exist, { lastSeenAt: now })
    }
  }

  const user = {
    openid: openid,
    unionid: unionid || '',
    appid: appid || '',
    nickName: '',
    avatarUrl: '',
    createdAt: now,
    lastSeenAt: now,
    loginCount: 1,
    source: 'wx-miniprogram',
    registered: false
  }
  let added
  try {
    // 加固：新用户以 openid 作 _id 建档，并发首次登录只会成功一个；老用户文档不受影响
    added = await db.collection(USERS).add({ data: Object.assign({ _id: openid }, user) })
  } catch (err) {
    const existing = await found(openid)
    if (!existing) throw err
    return { ok: true, openid: openid, isNew: false, user: existing }
  }
  return { ok: true, openid: openid, isNew: true, user: Object.assign({ _id: added._id }, user) }
}

async function updateProfile(openid, event) {
  const exist = await found(openid)
  if (!exist) {
    return fail('NOT_REGISTERED', '还没有注册，先调用 action=login')
  }

  const patch = { lastSeenAt: Date.now(), registered: true }
  if (typeof event.nickName === 'string') patch.nickName = event.nickName.slice(0, 32)
  if (typeof event.avatarUrl === 'string' && event.avatarUrl) patch.avatarUrl = event.avatarUrl
  if (typeof event.cloudAvatar === 'string' && event.cloudAvatar) patch.avatarUrl = event.cloudAvatar

  await db.collection(USERS).doc(exist._id).update({ data: patch })
  return { ok: true, openid: openid, user: Object.assign({}, exist, patch) }
}

exports.main = async (event, context) => {
  const ctx = cloud.getWXContext()
  const openid = ctx.OPENID
  if (!openid) return fail('NO_OPENID', '拿不到 openid，请在小程序内调用')

  const action = (event && event.action) || 'login'
  const now = Date.now()

  try {
    if (action === 'me') {
      const u = await found(openid)
      return u ? { ok: true, openid: openid, user: u, serverTime: now } : fail('NOT_REGISTERED', '还没有注册')
    }

    if (action === 'profile') {
      const r = await updateProfile(openid, event || {})
      return Object.assign({ serverTime: now }, r)
    }

    const r = await login(openid, ctx.UNIONID, ctx.APPID)
    return Object.assign({ serverTime: now }, r)
  } catch (err) {
    console.error('[login] 失败', err)
    if (err && err.errCode === COL_NOT_EXIST) {
      return fail('NO_COLLECTION', '云开发里还没有 users 集合，请先在控制台创建')
    }
    return fail('SERVER_ERROR', (err && err.message) || String(err))
  }
}
