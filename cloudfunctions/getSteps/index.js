// cloudfunctions/getSteps/index.js
//
// 职责：拿 openid -> 取微信运动明文（cloudID 简方案，或 crypto 兜底）-> 提取今日步数
//       -> upsert step_records -> POST 到网站 API -> 返回结果给小程序端
//
// 两个解密方案：
//   A. cloudID（推荐，默认走这条）：小程序端传 wx.cloud.CloudID(cloudID)，微信在云端解好，
//      这里直接是明文对象，不需要 session_key / AppSecret / crypto。
//   B. encryptedData + iv + code（兜底）：传统 AES-128-CBC，需要用 code2session 换 session_key，
//      依赖 config.APP_SECRET。只在 A 不可用（基础库过低等）时才需要。
const cloud = require('wx-server-sdk')
const crypto = require('crypto')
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

  // ---------- 1. 取微信运动明文 ----------
  let weRun
  let via
  try {
    const resolved = await resolveWeRun(event, wxContext)
    weRun = resolved.data
    via = resolved.via
  } catch (err) {
    console.error('[getSteps] 解密/取值失败：', err)
    return fail('DECRYPT_FAILED', err.message)
  }

  const stepInfoList = Array.isArray(weRun.stepInfoList) ? weRun.stepInfoList : []
  if (stepInfoList.length === 0) {
    return fail('NO_STEP_DATA', '微信运动返回的数据为空，请先在微信里开启「微信运动」并产生步数')
  }

  // ---------- 2. 提取今日步数 ----------
  const date = beijingDate()
  let todaySteps = pickTodaySteps(stepInfoList, date)

  // ---------- 3. 写库（同日只升不降，响应以库内最高值为准）----------
  let record
  try {
    record = await upsertRecord(openid, date, todaySteps)
    todaySteps = record.steps
  } catch (err) {
    console.error('[getSteps] 写库失败：', err)
    return fail('DB_WRITE_FAILED', err.errMsg || err.message)
  }

  const totalSteps = await sumSteps(openid)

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
    via: via,
    stepListDays: stepInfoList.length
  }
}

/* ============================ 解密 / 取值 ============================ */

async function resolveWeRun(event, wxContext) {
  // 方案 A：cloudID 已被云端替换成明文对象。
  // 不同基础库下包装层级略有差异，两种形态都兼容：{ stepInfoList } 或 { data: { stepInfoList } }
  if (event.weRunData) {
    const candidates = [event.weRunData, event.weRunData.data]
    for (let i = 0; i < candidates.length; i++) {
      const c = candidates[i]
      if (c && Array.isArray(c.stepInfoList)) {
        // 加固：CloudID 路径同样核验签名水印（与 crypto 兜底一致），拒绝伪造明文
        const appid = c.watermark && c.watermark.appid
        if (!appid || appid !== wxContext.APPID) {
          throw new Error('weRunData 来源与当前小程序不一致，已拒绝')
        }
        return { data: c, via: 'cloudID' }
      }
    }
  }

  // 方案 B：crypto 兜底
  if (event.encryptedData && event.iv) {
    if (!config.APP_SECRET) {
      throw new Error('未配置 APP_SECRET，无法用 crypto 解密。请在云函数「配置-环境变量」里加 WX_APP_SECRET，或改用 cloudID 方案')
    }
    if (!event.code) {
      throw new Error('缺少 wx.login 的 code，无法换取 session_key')
    }

    const sessionKey = await code2Session(event.code, wxContext.APPID)
    const text = decryptWeRun(event.encryptedData, event.iv, sessionKey)
    const json = JSON.parse(text)

    if (json.watermark && json.watermark.appid && json.watermark.appid !== wxContext.APPID) {
      throw new Error('watermark.appid 与当前小程序不一致，数据可能来自其他小程序')
    }
    return { data: json, via: 'crypto' }
  }

  throw new Error('入参缺少 weRunData(cloudID)，也缺少 encryptedData + iv')
}

// AES-128-CBC 解密（微信开放数据标准流程）
function decryptWeRun(encryptedData, iv, sessionKey) {
  const key = Buffer.from(sessionKey, 'base64')
  const ivBuf = Buffer.from(iv, 'base64')
  if (key.length !== 16) throw new Error('session_key 长度异常，应为 16 字节')

  const decipher = crypto.createDecipheriv('aes-128-cbc', key, ivBuf)
  decipher.setAutoPadding(true)

  let decoded = decipher.update(Buffer.from(encryptedData, 'base64'), null, 'utf8')
  decoded += decipher.final('utf8')
  return decoded
}

// code2session：用 code 换 session_key（方案 B 专用）
function code2Session(code, appid) {
  const url =
    'https://api.weixin.qq.com/sns/jscode2session?appid=' + encodeURIComponent(appid) +
    '&secret=' + encodeURIComponent(config.APP_SECRET) +
    '&js_code=' + encodeURIComponent(code) +
    '&grant_type=authorization_code'

  return getJson(url).then((json) => {
    if (!json.session_key) {
      throw new Error('code2session 失败：' + (json.errmsg || ('errcode ' + json.errcode)))
    }
    return json.session_key
  })
}

/* ============================ 步数处理 ============================ */

// 东八区 YYYY-MM-DD。云函数运行在 UTC，必须手动 +8h，不能用本地时区
function beijingDate(tsSec) {
  const ms = tsSec ? Number(tsSec) * 1000 : Date.now()
  return new Date(ms + BEIJING_OFFSET_MS).toISOString().slice(0, 10)
}

// stepInfoList 是最近 30 天，每项 timestamp 为该日 00:00（东八区）
function pickTodaySteps(list, date) {
  const matched = list.filter((it) => it && beijingDate(it.timestamp) === date)
  if (matched.length > 0) {
    return matched.reduce((max, it) => Math.max(max, Number(it.step) || 0), 0)
  }
  // 兜底：取时间戳最大的一项（跨零点/时区抖动时仍能给出一个合理值）
  const sorted = list.slice().sort((a, b) => Number(a.timestamp) - Number(b.timestamp))
  const last = sorted[sorted.length - 1]
  return last ? Number(last.step) || 0 : 0
}

/* ============================ 数据库 ============================ */

async function upsertRecord(openid, date, steps) {
  const col = db.collection(COLLECTION)
  const now = new Date()

  const found = await col.where({ openid: openid, date: date }).limit(1).get()

  if (found.data.length > 0) {
    const doc = found.data[0]
    // 加固：同日只升不降，迟到的旧读数不再覆盖更高步数（条件由数据库端判定）
    await col.where({ _id: doc._id, openid: openid, date: date, steps: _.lt(steps) }).update({
      data: { steps: steps, source: 'werun', updatedAt: now, syncCount: _.inc(1) }
    })
    const current = (await col.doc(doc._id).get()).data
    if (!current || !Number.isSafeInteger(current.steps)) throw new Error('无法核对已保存步数')
    return { _id: doc._id, created: false, syncCount: Number(current.syncCount) || (Number(doc.syncCount) || 0) + 1, steps: current.steps }
  }

  try {
    const added = await col.add({
      data: {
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
    return { _id: added._id, created: true, syncCount: 1 }
  } catch (err) {
    // 建了 (openid, date) 唯一索引后，并发插入可能撞唯一键，退化为更新
    const retry = await col.where({ openid: openid, date: date }).limit(1).get()
    if (retry.data.length > 0) {
      const doc = retry.data[0]
      // 加固：并发插入退化路径同样只升不降
      await col.where({ _id: doc._id, openid: openid, date: date, steps: _.lt(steps) }).update({
        data: { steps: steps, source: 'werun', updatedAt: now, syncCount: _.inc(1) }
      })
      const current = (await col.doc(doc._id).get()).data
      if (!current || !Number.isSafeInteger(current.steps)) throw new Error('无法核对已保存步数')
      return { _id: doc._id, created: false, syncCount: Number(current.syncCount) || (Number(doc.syncCount) || 0) + 1, steps: current.steps }
    }
    throw err
  }
}

async function sumSteps(openid) {
  const res = await db
    .collection(COLLECTION)
    .aggregate()
    .match({ openid: openid })
    .group({ _id: null, total: $.sum('$steps') })
    .end()

  const row = res.list && res.list[0]
  return row ? Number(row.total) || 0 : 0
}

/* ============================ 网站 API ============================ */

async function pushToWebsite(payload) {
  const urlStr = config.API_URL

  if (!urlStr || /example\.com/.test(urlStr) || urlStr.indexOf('YOUR_API') >= 0) {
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

function getJson(urlStr) {
  return new Promise((resolve, reject) => {
    https
      .get(urlStr, (res) => {
        const chunks = []
        res.on('data', (c) => chunks.push(c))
        res.on('end', () => {
          try {
            resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')))
          } catch (e) {
            reject(new Error('code2session 返回非 JSON'))
          }
        })
      })
      .on('error', reject)
  })
}

function truncate(str, len) {
  if (!str) return ''
  return str.length > len ? str.slice(0, len) + '…' : str
}

function fail(code, message) {
  return { ok: false, code: code, message: message }
}
