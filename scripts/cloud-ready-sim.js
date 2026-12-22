#!/usr/bin/env node
// utils/cloud-ready.js 守卫：App.onLaunch 阶段 getApp() 取不到实例时仍能判定云可用
//   node scripts/cloud-ready-sim.js
const path = require('path')
const fs = require('fs')
const ROOT = path.resolve(__dirname, '..', 'miniprogram')
let failed = 0
const ok = (c, m, e) => { console.log((c ? '  ✅ ' : '  ❌ ') + m + (e ? '  ' + e : '')); if (!c) failed++ }

const mem = {}
global.wx = {
  getStorageSync: k => (mem[k] === undefined ? '' : mem[k]),
  setStorageSync: (k, v) => { mem[k] = v },
  removeStorageSync: k => { delete mem[k] },
  getWindowInfo: () => ({ pixelRatio: 2 }),
  cloud: { callFunction: function () {} }
}
let appObj = undefined
global.getApp = () => appObj

const ready = require(path.join(ROOT, 'utils/cloud-ready.js'))

console.log('=== cloud-ready：onLaunch 阶段的 getApp() 兜底 ===')
ok(typeof ready.setReady === 'function', '导出 setReady(v)')
ok(ready() === false, 'onLaunch 早期 getApp() 拿不到实例、未 setReady 前 → false')
ready.setReady(true)
ok(ready() === true, 'app.js 已设 setReady(true)：即使 getApp() 仍为 undefined 也判为可用（不再误报 no-cloud）')
appObj = { globalData: { cloudOk: true } }
ok(ready() === true, 'getApp() 可用 且 cloudOk=true → true')
appObj = { globalData: { cloudOk: false } }
ok(ready() === false, 'getApp() 可用 但 cloudOk=false → false（初始化失败仍判不可用）')
ready.setReady(false)
appObj = undefined
ok(ready() === false, 'setReady(false) 且 getApp() undefined → false')

const appjs = fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8')
ok(appjs.indexOf("require('./utils/cloud-ready').setReady(true)") >= 0, 'app.js：cloud.init 成功后 setReady(true)')
ok(appjs.indexOf("require('./utils/cloud-ready').setReady(false)") >= 0, 'app.js：初始化失败/未初始化时 setReady(false)')

console.log('\n' + (failed === 0 ? 'cloud-ready 守卫通过 ✅' : failed + ' 项失败 ❌'))
process.exit(failed === 0 ? 0 : 1)
