#!/usr/bin/env node
// 用户注册 + 步数来源守卫
//   node scripts/user-sim.js
const path = require('path')
const fs = require('fs')
const ROOT = path.resolve(__dirname, '..', 'miniprogram')
let failed = 0
const ok = (c, m, e) => { console.log((c ? '  ✅ ' : '  ❌ ') + m + (e ? '  ' + e : '')); if (!c) failed++ }

/* ---------- 静态守卫：步数只能来自同步 ---------- */
console.log('=== 1. 移除模拟加步数 ===')
const gameJs = fs.readFileSync(path.join(ROOT, 'pages', 'game', 'game.js'), 'utf8')
const gameWxml = fs.readFileSync(path.join(ROOT, 'pages', 'game', 'game.wxml'), 'utf8')
ok(gameJs.indexOf('onAddSteps') < 0, 'game.js 不再有 onAddSteps')
ok(gameJs.indexOf('simSteps') < 0, 'game.js 不再有 simSteps')
ok(gameJs.indexOf('journey.syncSteps') < 0, 'game.js 不再能写步数')
ok(gameWxml.indexOf('+1,000 步') < 0 && gameWxml.indexOf('+10,000 步') < 0, 'game.wxml 不再有加步数按钮')

// 全项目里能写步数的只有首页的同步回调
const writers = []
;(function walk(d) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name)
    if (e.isDirectory()) { walk(p); continue }
    if (!p.endsWith('.js')) continue
    const s = fs.readFileSync(p, 'utf8')
    if (path.relative(ROOT, p).indexOf('journey') === 0) continue   // 引擎内部的定义不算
    if (s.indexOf('journey.syncSteps(') >= 0) writers.push(path.relative(ROOT, p))
  }
})(ROOT)
const allowedWriters = writers.filter(w => w.indexOf('index') >= 0 || w.indexOf('auto-sync') >= 0 || w.indexOf('step-sync') >= 0)
ok(allowedWriters.length === writers.length && writers.length <= 3, '写步数的只有统计页同步入口和共享/自动同步模块', writers.join(', '))

/* ---------- wx 桩 ---------- */
const mem = {}
let loginCalls = 0
let cloudOn = true
global.wx = {
  getStorageSync: k => (mem[k] === undefined ? '' : mem[k]),
  setStorageSync: (k, v) => { mem[k] = v },
  removeStorageSync: k => { delete mem[k] },
  getWindowInfo: () => ({ pixelRatio: 3 }),
  createSelectorQuery: () => { const q = { in: () => q, select: () => q, fields: () => q, exec: cb => cb([]) }; return q },
  showToast() {}, showModal() {}, navigateTo() {}, navigateBack() {}, openLocation() {},
  getFileSystemManager() { return { saveFile(o) { o.fail && o.fail({}) } } },
  env: { USER_DATA_PATH: '/tmp' }
}
function installCloud() {
  global.wx.cloud = {
    callFunction(o) {
      loginCalls++
      const a = (o.data && o.data.action) || 'login'
      if (a === 'login') {
        return Promise.resolve({ result: { ok: true, openid: 'o-TEST123', isNew: loginCalls === 1, user: { nickName: '', avatarUrl: '', registered: false } } })
      }
      if (a === 'profile') {
        return Promise.resolve({ result: { ok: true, openid: 'o-TEST123', user: { nickName: o.data.nickName, avatarUrl: o.data.avatarUrl } } })
      }
      return Promise.resolve({ result: { ok: false, code: 'X' } })
    },
    uploadFile(o) {
      const r = { fileID: 'cloud://fake/avatar.jpg' }
      if (o && (o.success || o.fail)) { setTimeout(function () { o.success && o.success(r) }, 0); return }
      return Promise.resolve(r)
    }
  }
}
function uninstallCloud() { delete global.wx.cloud }

installCloud()
let pageCfg = null
global.Page = cfg => { pageCfg = cfg }
const user = require(path.join(ROOT, 'utils', 'user.js'))

console.log('\n=== 2. 静默注册（openid 建档，不需要点授权）===')
user.clear()
ok(user.status() === 'none', '初始未注册')

Promise.resolve()
  .then(() => user.ensure())
  .then(function (u) {
    ok(!!u.openid, '拿到 openid', u.openid)
    ok(u.isNew === true, '首次是新用户')
    ok(loginCalls === 1, '调了一次云函数', loginCalls + ' 次')
    ok(user.status() === 'registered', '已建档（未完善资料）')

    // 第二次走缓存，不再打云函数
    return user.ensure().then(function (u2) {
      ok(loginCalls === 1, '第二次直接用本地缓存，不再请求')
      ok(u2.openid === u.openid, 'openid 一致')
    })
  })

  .then(function () {
    console.log('\n=== 2.5 头像地址只信长期有效的 ===')
    ok(user.normalizeAvatar('http://tmp/abc.jpg') === '', 'http://tmp 临时路径不算正式头像')
    ok(user.normalizeAvatar('wxfile://tmp_abc.jpg') === '', 'wxfile:// 临时路径不算正式头像')
    ok(user.normalizeAvatar('cloud://fake/avatar.jpg') === 'cloud://fake/avatar.jpg', 'cloud fileID 可用')

    console.log('\n=== 3. 完善资料（昵称 + 头像）===')
    return user.updateProfile({ nickName: '阿飞', avatarUrl: 'cloud://fake/avatar.jpg' })
  })
  .then(function (r) {
    ok(r.ok === true && r.local === false, '云端保存成功')
    ok(user.status() === 'profile', '资料齐全')
    ok(user.getProfile().nickName === '阿飞', '昵称已存', user.getProfile().nickName)
    return user.uploadAvatar('/tmp/a.jpg')
  })
  .then(function (up) {
    ok(up.ok === true && up.url.indexOf('cloud://') === 0, '头像上传到云存储', up.url)

    console.log('\n=== 4. 云开发不可用时降级 ===')
    user.clear()
    uninstallCloud()
    ok(user.hasCloud() === false, '识别为无云开发')
    return user.ensure().catch(function (err) {
      ok(err && err.code === 'NO_CLOUD', '注册失败但不崩，给出 NO_CLOUD', err.code)
      return user.updateProfile({ nickName: '本地用户', avatarUrl: '' })
    })
  })
  .then(function (r) {
    ok(r.ok === true && r.local === true, '资料降级到本机保存')
    ok(user.getProfile().nickName === '本地用户', '本地昵称生效', user.getProfile().nickName)
    ok(user.status() === 'none', '没有 openid 仍算未注册')

    console.log('\n=== 5. 资料页 ===')
    installCloud()
    user.clear()
    require(path.join(ROOT, 'pages', 'profile', 'profile.js'))
    const pg = Object.assign({}, pageCfg)
    pg.data = JSON.parse(JSON.stringify(pageCfg.data))
    pg.setData = function (p, cb) { Object.assign(this.data, p); if (cb) cb() }
    pg.onShow()
    return new Promise(function (res) { setTimeout(res, 30) }).then(function () {
      ok(!!pg.data.openid, '进页面自动建号', pg.data.openid)
      ok(pg.data.cloudOk === true, '云能力可用')
      pg.onNickInput({ detail: { value: '小明' } })
      pg.onChooseAvatar({ detail: { avatarUrl: '/tmp/x.jpg' } })
      ok(pg.data.nickName === '小明' && pg.data.avatarBusy === true, '选完头像立即进入上传（先临时预览）')
      return new Promise(function (res) { setTimeout(res, 40) }).then(function () {
        ok(pg.data.avatarBusy === false, '上传完成')
        ok(/^cloud:\/\//.test(pg.data.avatarUrl), '资料页头像变成 cloud fileID（不是临时路径）', pg.data.avatarUrl)
        pg.onSave()
        return new Promise(function (res) { setTimeout(res, 40) }).then(function () {
          ok(pg.data.saving === false, '保存完成')
          ok(user.getProfile().nickName === '小明', '昵称已落盘', user.getProfile().nickName)
          ok(user.getProfile().avatarUrl.indexOf('cloud://') === 0, '头像 cloud fileID 已入库', user.getProfile().avatarUrl)

          console.log('\n' + (failed === 0 ? '用户注册全链路通过 ✅' : failed + ' 项失败 ❌'))
          process.exit(failed === 0 ? 0 : 1)
        })
      })
    })
  })
  .catch(function (err) {
    console.error(err)
    process.exit(1)
  })



