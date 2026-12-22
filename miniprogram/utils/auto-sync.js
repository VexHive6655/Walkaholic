// utils/auto-sync.js —— 自动同步微信步数
//
// 规则：
//   * 只在已经授权过「微信运动」时才自动跑（不会突然弹授权框）
//   * 10 分钟内最多一次，避免频繁调云函数
//   * 失败静默，不打扰用户；首页手动同步仍然有效
const { GET_STEPS_FN } = require('./config')
const journey = require('../journey/index')

const LAST_KEY = 'walkaholic_auto_sync_v1'
const MIN_INTERVAL = 10 * 60 * 1000

function wxp(api, options) {
  return new Promise(function (resolve, reject) {
    api(Object.assign({}, options, { success: resolve, fail: reject }))
  })
}

const stepDay = require('./step-day')

function request(force) {
  const last = lastAt()
  if (journey.isDemo()) return Promise.resolve({ok:false,reason:'demo'})
  if (!force && stepDay.fresh(last, MIN_INTERVAL)) return Promise.resolve({ ok: false, reason: 'throttled' })

  if (!require('./cloud-ready')()) return Promise.resolve({ ok: false, reason: 'no-cloud' })

  const app = typeof getApp === 'function' ? getApp() : null
  if (app && app.globalData && app.globalData.cloudOk === false) {
    return Promise.resolve({ ok: false, reason: 'no-cloud' })
  }

  return wxp(wx.getSetting)
    .then(function (setting) {
      const auth = (setting && setting.authSetting) || {}
      if (auth['scope.werun'] !== true) return { ok: false, reason: 'no-auth' }

      if (!visible || journey.isDemo()) return {ok:false,reason:'hidden'}
      return wxp(wx.getWeRunData).then(function (weRun) {
        if (!visible || !require('./cloud-ready')()) return {ok:false,reason:'hidden'}
        // 与线上 getSteps 相同的协议，不改云端函数
        const payload = {
          encryptedData: weRun.encryptedData,
          iv: weRun.iv,
          clientDate: stepDay.day(Date.now())
        }
        if (weRun.cloudID) payload.weRunData = wx.cloud.CloudID(weRun.cloudID)
        return wx.cloud.callFunction({ name: GET_STEPS_FN, data: payload })
      })
    })
    .then(function (res) {
      if (!res || res.ok === false) return { ok: false, reason: (res && res.reason) || 'skip' }
      const r = res.result || {}
      if (!r.ok) return { ok: false, reason: r.code || 'cloud' }

      try {
        if (!stepDay.valid(r) || journey.isDemo()) return {ok:false,reason:'stale'}
        journey.syncSteps(r.todaySteps, {date:r.date})
      } catch (e) {
        return { ok: false, reason: 'engine' }
      }

      markSuccess()
      return { ok: true, todaySteps:r.todaySteps, result:r }
    })
    .catch(function (err) {
      return { ok: false, reason: (err && (err.errMsg || err.message)) || 'error' }
    })
}

function lastAt() {
  try { return Number(wx.getStorageSync(LAST_KEY)) || 0 } catch (e) { return 0 }
}

let visible=false, timer=null, running=null, manual=false
function markSuccess() {
  try { wx.setStorageSync(LAST_KEY,Date.now()) } catch (e) {}
}
function schedule(retry) {
  clearTimeout(timer)
  timer=null
  if (!visible || manual || journey.isDemo() || !require('./cloud-ready')()) return
  const now=Date.now(), last=lastAt()
  const delay=stepDay.fresh(last,MIN_INTERVAL) ? last+MIN_INTERVAL-now : retry ? 60000 : MIN_INTERVAL
  const midnight=86400000-((now+28800000)%86400000)
  timer=setTimeout(()=>run(),Math.max(1000,Math.min(delay,midnight+1000)))
}
function refresh(result) {
  const pages=typeof getCurrentPages==='function'?getCurrentPages():[]
  const page=pages[pages.length-1]
  if (!page) return
  if (typeof page.onStepsSynced==='function') page.onStepsSynced(result)
  else if (['pages/game/game','pages/map/map','pages/daily/daily','pages/tasks/tasks','pages/log/log'].includes(page.route)) page.refresh()
}
function run(force) {
  if (running) return running
  if (manual || !visible) return Promise.resolve({ok:false,reason:'paused'})
  clearTimeout(timer)
  running=request(force).then(r=>{
    running=null
    if (visible && r.ok) {
      try { refresh(r.result) } catch (e) { console.warn('步数已同步，页面待刷新') }
    }
    schedule(!r.ok && !['no-auth','throttled'].includes(r.reason))
    return r
  })
  return running
}
function start(){visible=true;return run()}
function stop(){visible=false;clearTimeout(timer);timer=null}
function beginManual(){
  if (running || manual) return false
  manual=true;clearTimeout(timer);return true
}
function endManual(){manual=false;schedule(false)}
// 等当前自动同步这一趟结束（成功/失败都算），让「进入旅途」的手动同步可以接上
function whenIdle(){
  if (!running) return Promise.resolve(true)
  const current = running
  return Promise.resolve(current).then(function(){ return true }, function(){ return true })
}
module.exports = {
  start,stop,beginManual,endManual,markSuccess,whenIdle,
  run: run,
  lastAt: lastAt,
  MIN_INTERVAL: MIN_INTERVAL
}
