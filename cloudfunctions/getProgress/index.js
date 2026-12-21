// cloudfunctions/getProgress/index.js
// 轻量只读接口：首页和地图页都靠它拿「今日步数 + 累计步数」，不解密、不写库、不推送。
// 作用是把累计步数的计算留在云端（聚合查询），小程序端不用为了求和去拉全表。
const cloud = require('wx-server-sdk')

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })

const db = cloud.database()
const $ = db.command.aggregate
const COLLECTION = 'step_records'
const BEIJING_OFFSET_MS = 8 * 60 * 60 * 1000

exports.main = async () => {
  const { OPENID } = cloud.getWXContext()
  if (!OPENID) return { ok: false, code: 'NO_OPENID', message: '未取到 openid' }

  const date = beijingDate()

  try {
    const [todayRes, sumRes] = await Promise.all([
      db.collection(COLLECTION).where({ openid: OPENID, date: date }).limit(1).get(),
      db
        .collection(COLLECTION)
        .aggregate()
        .match({ openid: OPENID })
        .group({ _id: '$date', steps: $.max('$steps'), count: $.sum(1) })
        .group({ _id: null, total: $.sum('$steps'), maxCount: $.max('$count') })
        .end()
    ])

    const record = (todayRes.data && todayRes.data[0]) || null
    const row = (sumRes.list && sumRes.list[0]) || null
    const total = row ? row.total : 0
    // 加固：按天取最大值累计，重复日记录不重复计入；异常读数返回待核对，不改数据
    if ((row && row.maxCount !== 1) || !Number.isSafeInteger(total) || total < 0 ||
        (record && (!Number.isSafeInteger(record.steps) || record.steps < 0 || record.steps > total))) {
      return { ok: false, code: 'RECORD_REVIEW', message: '步数记录待核对，已保留原数据' }
    }

    return {
      ok: true,
      date: date,
      todaySteps: record ? Number(record.steps) || 0 : 0,
      totalSteps: Number(total) || 0,
      todayRecord: record
        ? {
            date: record.date,
            steps: record.steps,
            updatedAt: record.updatedAt || record.createdAt || null
          }
        : null
    }
  } catch (err) {
    // 集合还没建时会走到这里，返回结构化错误方便前端提示
    console.error('[getProgress] 查询失败：', err)
    return { ok: false, code: 'DB_READ_FAILED', message: err.errMsg || err.message }
  }
}

function beijingDate() {
  return new Date(Date.now() + BEIJING_OFFSET_MS).toISOString().slice(0, 10)
}
