// cloudfunctions/progress/index.js —— 云端进度存档（按 openid 存一份）
//
// action:
//   { action:'load' }                                    读自己的存档
//   { action:'save', baseRevision, state, log }          写存档（乐观并发）
//
// 并发控制：客户端带上自己最后见到的 baseRevision。
//   服务端 revision > baseRevision 时返回 CONFLICT + 当前存档，
//   由客户端决定「采纳云端」还是「以本地为准重推」。
//
// 前置：云开发控制台建好 progress 集合（权限「仅创建者可读写」）
const cloud = require('wx-server-sdk')

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })

const db = cloud.database()
const COL = 'progress'
const COL_NOT_EXIST = -502005

function fail(code, message, extra) {
  return Object.assign({ ok: false, code: code, message: message || '' }, extra || {})
}

async function found(openid) {
  const res = await db.collection(COL).where({ openid: openid }).limit(1).get()
  return res.data && res.data.length ? res.data[0] : null
}

exports.main = async (event) => {
  const ctx = cloud.getWXContext()
  const openid = ctx.OPENID
  if (!openid) return fail('NO_OPENID', '拿不到 openid，请在小程序内调用')

  const action = (event && event.action) || 'load'
  const now = Date.now()

  try {
    if (action === 'load') {
      const doc = await found(openid)
      if (!doc) return { ok: true, found: false, serverTime: now }
      return {
        ok: true,
        found: true,
        revision: doc.revision || 0,
        savedAt: doc.savedAt || 0,
        state: doc.state || null,
        log: doc.log || [],
        extras: doc.extras || null,
        serverTime: now
      }
    }

    if (action === 'save') {
      const doc = await found(openid)
      const base = Number(event.baseRevision) || 0
      const current = doc ? (doc.revision || 0) : 0

      // 乐观并发：别人已经写过更新版本了
      if (doc && base < current) {
        return {
          ok: false,
          code: 'CONFLICT',
          message: '云端有更新的存档',
          revision: current,
          savedAt: doc.savedAt || 0,
          state: doc.state || null,
          log: doc.log || [],
          extras: doc.extras || null,
          serverTime: now
        }
      }

      const revision = current + 1
      const data = {
        openid: openid,
        revision: revision,
        savedAt: now,
        updatedAt: now,
        schema: 1,
        state: (event && event.state) || null,
        log: (event && event.log) || [],
        extras: (event && event.extras) || null
      }

      if (doc) {
        await db.collection(COL).doc(doc._id).update({ data: data })
      } else {
        await db.collection(COL).add({ data: Object.assign({ createdAt: now }, data) })
      }

      return { ok: true, revision: revision, savedAt: now, serverTime: now }
    }

    return fail('BAD_ACTION', '不认识的 action: ' + action)
  } catch (err) {
    console.error('[progress] 失败', err)
    if (err && err.errCode === COL_NOT_EXIST) {
      return fail('NO_COLLECTION', '云开发里还没有 progress 集合，请先在控制台创建')
    }
    return fail('SERVER_ERROR', (err && err.message) || String(err))
  }
}

