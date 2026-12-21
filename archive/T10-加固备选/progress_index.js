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
  const res = await db.collection(COL).where({ openid: openid }).limit(2).get()
  if (res.data.length > 1) throw Error('检测到重复存档，暂停同步并保留原数据')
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
      const base = event.baseRevision
      const current = doc ? doc.revision : 0
      if (!Number.isSafeInteger(base) || base<0 || !Number.isSafeInteger(current) || current<0 || base>current) {
        return fail('RELOAD_REQUIRED','存档版本不一致，请先核对云端和本机进度')
      }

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

      const incoming = event.state && event.state.journeys
      if (!incoming || Array.isArray(incoming) || !Object.prototype.hasOwnProperty.call(incoming,event.state.active) ||
          Object.values(incoming).some(j=>!j || !Number.isSafeInteger(j.rawSteps) || j.rawSteps<0)) return fail('BAD_STATE', '旅程数据不完整，未写入')
      if (doc && !doc.state) return fail('ARCHIVE_PROTECTED','旧档数据不完整，请先核对')
      if (doc && doc.state) {
        const previous = doc.state.journeys
        if (!previous || doc.state.version !== event.state.version) return fail('ARCHIVE_PROTECTED', '旧版存档需先核对')
        for (const id of Object.keys(previous)) {
          const steps = Number(incoming[id] && incoming[id].rawSteps)
          if (!Number.isSafeInteger(steps) || steps < Number(previous[id].rawSteps || 0)) {
            return fail('ARCHIVE_PROTECTED', '检测到旅途步数减少，已保留云端记录')
          }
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

      // 仅从升级前已落库的旧档截取一次所有权。后续客户端写入的背包不是委托凭据。
      if (!doc || !Object.prototype.hasOwnProperty.call(doc,'commissionLegacy')) {
        const journeys = {}
        for (const [id,j] of Object.entries(doc ? doc.state.journeys : {})) {
          const items = {}, companions = {}
          for (const key of Object.keys(j.items || {})) if (j.items[key]>0) items[key]=1
          for (const key of Object.keys(j.companions || {})) if (j.companions[key]) companions[key]=true
          journeys[id]={items,companions}
        }
        data.commissionLegacy={journeys}
      }
      if (doc) {
        const saved = await db.collection(COL).where({ _id: doc._id, openid, revision: current }).update({ data })
        if (!saved.stats || saved.stats.updated !== 1) return fail('RELOAD_REQUIRED', '存档已变化，请先重新拉取')
      } else {
        await db.collection(COL).add({ data: Object.assign({ _id: openid, createdAt: now }, data) })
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

