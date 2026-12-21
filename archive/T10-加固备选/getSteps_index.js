// 仅云端向微信取数。旧客户端的明文列表不参与计步。
const cloud = require('wx-server-sdk')
const https = require('https')
const http = require('http')
const { URL } = require('url')

const config = require('./config')

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })

const db = cloud.database()
const _ = db.command
const $ = db.command.aggregate
const COLLECTION = config.COLLECTION

const BEIJING_OFFSET_MS = 8 * 60 * 60 * 1000

exports.main = async (event) => {
  event = event || {}
  const wxContext = cloud.getWXContext()
  const openid = wxContext.OPENID

  if (!openid) {
    return fail('NO_OPENID', '没有拿到 openid，请确认是由小程序端通过 wx.cloud.callFunction 调用的')
  }

  if (typeof event.cloudID !== 'string' || !event.cloudID.trim() || event.cloudID.length > 1024) {
    return fail('CLOUD_ID_REQUIRED','请更新小程序后重新同步微信运动')
  }
  let weRun
  try {
    const result = await cloud.getOpenData({ list: [event.cloudID] })
    const item = result.list && result.list[0]
    weRun = item && item.data
    if (!item || item.cloudID !== event.cloudID || !wxContext.APPID || !weRun || !weRun.watermark || weRun.watermark.appid !== wxContext.APPID) {
      return fail('INVALID_WERUN','微信运动来源核对失败，请重新同步')
    }
  } catch (_) {
    return fail('WERUN_UNAVAILABLE','微信运动凭证已失效或暂不可用，请重新同步')
  }
  const stepInfoList = Array.isArray(weRun.stepInfoList) ? weRun.stepInfoList : []
  if (stepInfoList.length === 0) {
    return fail('NO_STEP_DATA', '微信运动返回的数据为空，请先在微信里开启「微信运动」并产生步数')
  }

  // ---------- 2. 提取今日步数 ----------
  const date = beijingDate()
  let todaySteps = pickTodaySteps(stepInfoList, date)
  if (todaySteps === null) return fail('NO_STEP_DATA', '尚未获取到今日步数，请稍后同步')

  // 同一天只增加，不让延迟响应覆盖已同步的较高值。
  let record
  try {
    record = await upsertRecord(openid, date, todaySteps)
    todaySteps = record.steps
  } catch (err) {
    return fail('DB_WRITE_FAILED', '步数暂未核对成功，请稍后重试')
  }

  let totalSteps
  try { totalSteps = await sumSteps(openid) }
  catch (_) { return fail('DB_READ_FAILED','当日步数已保存，累计步数待核对，请重试') }

  // ---------- 4. POST 到网站 API ----------
  const api = await pushToWebsite({
    openid: openid,
    date: date,
    steps: todaySteps,
    totalSteps: totalSteps
  })

  return {
    ok: true,
    date: date,
    todaySteps: todaySteps,
    totalSteps: totalSteps,
    stationIndex: null, // 站点由小程序端 utils/route.js 计算，云端不重复维护路线数据
    record: {
      date: date,
      steps: todaySteps,
      updatedAt: new Date().toISOString()
    },
    api: api,
    via: 'getOpenData',
    stepListDays: stepInfoList.length
  }
}

function beijingDate(tsSec) {
  const ms = tsSec ? Number(tsSec) * 1000 : Date.now()
  return new Date(ms + BEIJING_OFFSET_MS).toISOString().slice(0, 10)
}

// stepInfoList 是最近 30 天，每项 timestamp 为该日 00:00（东八区）
function pickTodaySteps(list, date) {
  let best = null
  for (const it of list) {
    if (!it || !Number.isSafeInteger(it.timestamp) || it.timestamp <= 0 || it.timestamp > 8640000000000) continue
    if (beijingDate(it.timestamp) !== date || !Number.isSafeInteger(it.step) || it.step < 0) continue
    best = Math.max(best || 0, it.step)
  }
  return best
}

/* ============================ 数据库 ============================ */

async function upsertRecord(openid, date, steps) {
  const col = db.collection(COLLECTION)
  const now = new Date()

  async function updateExisting(doc) {
    // 以数据库端条件避免读写间发生并发回退。同步计数独立更新。
    await col.where({ _id: doc._id, openid, date, steps: _.lt(steps) }).update({ data: { steps } })
    await col.doc(doc._id).update({ data: { source: 'werun', updatedAt: now, syncCount: _.inc(1) } })
    const current = (await col.doc(doc._id).get()).data
    if (!current || !Number.isSafeInteger(current.steps)) throw new Error('无法核对已保存步数')
    return { _id: doc._id, created: false, syncCount: current.syncCount, steps: current.steps }
  }
  const found = await col.where({openid,date}).limit(2).get()
  if (found.data.length > 1) throw Error('同日记录重复，请先核对')

  if (found.data.length > 0) {
    return updateExisting(found.data[0])
  }

  try {
    const added = await col.add({
      data: {
        _id: openid + '_' + date,
        openid: openid,
        date: date,
        steps: steps,
        source: 'werun',
        syncCount: 1,
        apiPushed: false,
        apiStatus: 0,
        apiError: '',
        createdAt: now,
        updatedAt: now
      }
    })
    return { _id: added._id, created: true, syncCount: 1, steps }
  } catch (err) {
    // 建了 (openid, date) 唯一索引后，并发插入可能撞唯一键，退化为更新
    const retry = await col.where({ openid: openid, date: date }).limit(2).get()
    if (retry.data.length === 1) {
      return updateExisting(retry.data[0])
    }
    throw err
  }
}

async function sumSteps(openid) {
  const res = await db
    .collection(COLLECTION)
    .aggregate()
    .match({ openid: openid })
    .group({ _id:'$date', steps:$.max('$steps'), count:$.sum(1) })
    .group({ _id:null, total:$.sum('$steps'), maxCount:$.max('$count') })
    .end()

  const row = res.list[0]
  if (!row || row.maxCount!==1 || !Number.isSafeInteger(row.total) || row.total<0) throw Error('RECORD_REVIEW')
  return row.total
}

/* ============================ 网站 API ============================ */

async function pushToWebsite(payload) {
  const urlStr = config.API_URL

  if (process.env.ENABLE_WEBSITE_PUSH !== 'true') return {ok:false,skipped:true,reason:'网站推送未启用'}
  if (!urlStr || !/^https:\/\//i.test(urlStr) || /example\.com/.test(urlStr) || urlStr.indexOf('YOUR_API') >= 0) {
    console.log('[getSteps] API_URL 还是占位地址，跳过推送')
    return { ok: false, skipped: true, reason: 'API_URL 未配置' }
  }

  const body = {
    openid: payload.openid,
    date: payload.date,
    steps: payload.steps,
    totalSteps: payload.totalSteps,
    source: 'wechat-miniprogram',
    syncedAt: new Date().toISOString()
  }

  let result
  try {
    const res = await requestJson(urlStr, body, config.API_TOKEN, config.API_TIMEOUT_MS)
    const ok = res.status >= 200 && res.status < 300
    result = { ok: ok, status: res.status, response: truncate(res.body, 200) }
    if (!ok) result.error = 'HTTP ' + res.status
  } catch (err) {
    console.error('[getSteps] 推送失败：', err)
    result = { ok: false, error: err.message }
  }

  // 把推送结果写回当天的记录，方便排查
  try {
    await db
      .collection(COLLECTION)
      .where({ openid: payload.openid, date: payload.date })
      .update({
        data: {
          apiPushed: !!result.ok,
          apiStatus: result.status || 0,
          apiError: result.ok ? '' : (result.error || result.reason || '')
        }
      })
  } catch (err) {
    console.warn('[getSteps] 回写 apiPushed 失败：', err)
  }

  return result
}

function requestJson(urlStr, payload, token, timeoutMs) {
  return new Promise((resolve, reject) => {
    let u
    try {
      u = new URL(urlStr)
    } catch (e) {
      return reject(new Error('API_URL 不是合法 URL：' + urlStr))
    }

    const data = Buffer.from(JSON.stringify(payload))
    const lib = u.protocol === 'http:' ? http : https
    const headers = {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Length': data.length,
      'User-Agent': 'walk-journey-cloudfn/1.0'
    }
    if (token) headers['X-Api-Key'] = token

    const req = lib.request(
      {
        protocol: u.protocol,
        hostname: u.hostname,
        port: u.port || (u.protocol === 'http:' ? 80 : 443),
        path: u.pathname + u.search,
        method: 'POST',
        headers: headers,
        timeout: timeoutMs || 8000
      },
      (res) => {
        const chunks = []
        res.on('data', (c) => chunks.push(c))
        res.on('end', () => {
          resolve({ status: res.statusCode, body: Buffer.concat(chunks).toString('utf8') })
        })
      }
    )

    req.on('timeout', () => req.destroy(new Error('请求网站 API 超时（' + (timeoutMs || 8000) + 'ms）')))
    req.on('error', reject)
    req.write(data)
    req.end()
  })
}

function truncate(str, len) {
  if (!str) return ''
  return str.length > len ? str.slice(0, len) + '…' : str
}

function fail(code, message) {
  return { ok: false, code: code, message: message }
}
