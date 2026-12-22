// utils/step-sync.js —— 微信运动「手动同步」共享逻辑
// 旧首页和新的登录/入口页都调这里，避免两份同步代码走偏。
// 规则：
//   * 必须在用户点击的调用栈里发起（会弹 scope.werun 授权框）
//   * getWeRunData 的 cloudID 交给 getSteps 云函数解密，今日步数只在云函数里落库
//   * 成功后把今日步数喂给 journey 引擎 → 触发本地存储变更 → progress-sync 防抖上传
const { GET_STEPS_FN } = require('./config')
const journey = require('../journey/index')
const auto = require('./auto-sync')
const doctor = require('./doctor')
const stepDay = require('./step-day')
const { todayStr } = require('./util')

function wxp(api, options) {
  return new Promise(function (resolve, reject) {
    api(Object.assign({}, options, { success: resolve, fail: reject }))
  })
}

// ---------- 授权：scope.werun ----------
function ensureWerunAuth() {
  return wxp(wx.getSetting).then(function (setting) {
    const auth = (setting && setting.authSetting) || {}

    // 已经授权
    if (auth['scope.werun']) return true

    // 之前明确拒绝过：只能去设置页打开，wx.authorize 不会再弹窗
    if (auth['scope.werun'] === false) {
      return wxp(wx.showModal, {
        title: '需要微信运动权限',
        content: '读取步数需要授权「微信运动」，是否前往设置页打开？',
        confirmText: '去设置'
      }).then(function (modal) {
        if (!modal.confirm) return false
        return wxp(wx.openSetting).then(function (opened) {
          return !!(opened.authSetting && opened.authSetting['scope.werun'])
        })
      })
    }

    // 首次：拉起授权弹窗
    return wxp(wx.authorize, { scope: 'scope.werun' }).then(
      function () { return true },
      function (err) {
        console.warn('[walk-journey] authorize 失败：', err)
        return false
      }
    )
  })
}

// preAuth 可选：入口页在用户点击当下已经发起 ensureWerunAuth，等存档拉完再把同一个 Promise 传进来
function runSync(preAuth) {
  return (preAuth || ensureWerunAuth()).then(function (granted) {
    if (!granted) {
      return { ok: false, code: 'no-auth', message: '没有拿到「微信运动」权限，无法读取步数。请确认微信里已开启「微信运动」，再点一次同步。' }
    }

    return wxp(wx.getWeRunData).then(function (weRun) {
      // wx.login 只给下方 crypto 兜底方案用；cloudID 方案不需要它
      return wxp(wx.login)
        .catch(function () { return null })
        .then(function (login) {
          // 与线上 getSteps 相同的协议，不改云端函数
          const payload = {
            encryptedData: weRun.encryptedData,
            iv: weRun.iv,
            code: login && login.code,
            clientDate: todayStr()
          }
          if (weRun.cloudID) payload.weRunData = wx.cloud.CloudID(weRun.cloudID)
          return wx.cloud.callFunction({ name: GET_STEPS_FN, data: payload })
        })
    }).then(function (res) {
      const r = (res && res.result) || {}
      if (!r.ok) {
        return {
          ok: false,
          code: r.code || 'cloud',
          message: r.message || doctor.friendlyText({ errMsg: String(r.code || '') }, GET_STEPS_FN)
        }
      }
      if (!stepDay.valid(r)) {
        return { ok: false, code: 'invalid', message: '步数日期或读数需要重新核对，请再次同步' }
      }

      // 把今日步数喂给剧情引擎：推进节点 + 写剧情日志（失败不影响主流程）
      try {
        journey.syncSteps(r.todaySteps, { date: r.date })
      } catch (err) {
        console.warn('[walk-journey] journey.syncSteps 失败：', err)
      }
      try { auto.markSuccess() } catch (e) {}

      return {
        ok: true,
        todaySteps: r.todaySteps,
        totalSteps: r.totalSteps,
        record: r.record,
        api: r.api,
        result: r
      }
    })
  }).catch(function (err) {
    console.error('[walk-journey] 同步失败：', err)
    return { ok: false, code: 'error', message: doctor.friendlyText(err, GET_STEPS_FN) }
  })
}

// 手动同步：等正在跑的自动同步结束 → 占用 manual 锁 → 同步 → 释放（释放后 schedule 下一次自动同步）
// preAuth 可选：调用方在用户点击当下先调 ensureWerunAuth() 的 Promise（保留用户手势）
function syncNow(preAuth) {
  if (!require('./cloud-ready')()) {
    return Promise.resolve({ ok: false, code: 'no-cloud', message: '未连接云环境，当前仅可本地使用' })
  }
  return auto.whenIdle().then(function () {
    if (!auto.beginManual()) {
      return { ok: false, busy: true, code: 'busy', message: '正在同步微信运动，请稍候' }
    }
    return runSync(preAuth).then(function (r) {
      auto.endManual()
      return r
    }, function (err) {
      auto.endManual()
      return { ok: false, code: 'error', message: doctor.friendlyText(err, GET_STEPS_FN) }
    })
  })
}

module.exports = {
  ensureWerunAuth: ensureWerunAuth,
  syncNow: syncNow
}
