// utils/cloud-ready.js
// 云环境是否可用：wx.cloud 存在 && App 的 globalData.cloudOk === true && 非体验模式。
//
// 注意：在 App.onLaunch 早期（真机 / 部分基础库），getApp() 可能还拿不到实例（返回 undefined），
// 此时若只看 getApp().globalData.cloudOk 会把「已成功 cloud.init」误判为 no-cloud，
// 导致启动时的云端进度拉取被跳过（日志：“进度同步: 跳过（no-cloud）”）。
// 所以 app.js 在 cloud.init 成功/失败时额外调用 setReady(true/false)，这里用作兜底。
let appFlag = null

function ready() {
  if (typeof wx === 'undefined' || !wx.cloud || !wx.cloud.callFunction) return false
  const demo = require('../journey/index').isDemo()
  if (typeof getApp !== 'function') return !demo
  let app = null
  try { app = getApp() } catch (e) { app = null }
  const appOk = !!(app && app.globalData && app.globalData.cloudOk === true)
  if (appOk) return !demo
  // getApp() 还取不到实例（App.onLaunch 阶段）时用 app.js 显式设置的标记兜底；
  // 如果 app 已存在但 cloudOk 为 false（初始化失败），则仍按不可用处理。
  if (app && app.globalData && app.globalData.cloudOk === false) return false
  return appFlag === true && !demo
}

ready.setReady = function (v) { appFlag = !!v }
module.exports = ready
