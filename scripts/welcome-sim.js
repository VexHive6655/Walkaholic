#!/usr/bin/env node
// 登录/欢迎首页 + 头像持久化 + 像素地图 的静态守卫 / 纯函数自检
//   node scripts/welcome-sim.js
const path = require('path')
const fs = require('fs')
const ROOT = path.resolve(__dirname, '..', 'miniprogram')
let failed = 0
const ok = (c, m, e) => { console.log((c ? '  ✅ ' : '  ❌ ') + m + (e ? '  ' + e : '')); if (!c) failed++ }
const read = p => fs.readFileSync(path.join(ROOT, p), 'utf8')
const exists = p => fs.existsSync(path.join(ROOT, p))

console.log('=== 1. 扫码第一页 = welcome 登录/欢迎页 ===')
const app = JSON.parse(read('app.json'))
ok(app.pages[0] === 'pages/welcome/welcome', 'app.json 第一页是 welcome', app.pages[0])
ok(['welcome.js', 'welcome.json', 'welcome.wxml', 'welcome.wxss'].every(f => exists('pages/welcome/' + f)), 'welcome 四个文件齐全')
const wj = read('pages/welcome/welcome.js')
const ww = read('pages/welcome/welcome.wxml')
ok(ww.indexOf('bindtap="onEnter"') >= 0 && ww.indexOf('进入旅途') >= 0, '首页有进入旅途的大按钮')
ok(wj.indexOf('stepSync.syncNow(') >= 0 && wj.indexOf('stepSync.ensureWerunAuth(') >= 0, '进入旅途时授权并同步步数（复用共享 step-sync，先授权再等存档拉取）')
ok(wj.indexOf('progressSync.whenReady()') >= 0, '进入前等待该 openid 的云端存档拉取')
ok(wj.indexOf('user.ensure()') >= 0, '进入前确认微信身份已登录')
ok(wj.indexOf('progressSync.flush()') >= 0, '进入前尝试把进度写回云存档')
ok(wj.indexOf('wx.onWindowResize') >= 0, '欢迎页监听窗口变化并重算 canvas')
const wwxss = read('pages/welcome/welcome.wxss')
ok(wwxss.indexOf('env(safe-area-inset-bottom)') >= 0 && wwxss.indexOf('min-height: 100vh') >= 0, '欢迎页 wxss 有安全区与弹性全屏布局')
ok(/<view class="stage">[\s\S]*<canvas[^>]*id="cover"/.test(ww), '封面 canvas 在普通文档流 .stage 中（不叠在按钮/文字上）')
const coverBlock = wwxss.match(/\.cover\s*\{[^}]*\}/)
ok(!!coverBlock && coverBlock[0].indexOf('position: absolute') < 0 && wwxss.indexOf('height: 42vh') >= 0, '封面有明确高度且不再绝对定位盖住按钮')

console.log('\n=== 2. 进入后仍是原来的旅途界面，并新增旅途统计入口 ===')
const gw = read('pages/game/game.wxml')
const gj = read('pages/game/game.js')
ok(gw.indexOf('bindtap="goStats"') >= 0 && gw.indexOf('旅途统计') >= 0, 'game 页有“旅途统计”入口')
ok(gj.indexOf("'/pages/index/index'") >= 0, 'goStats 指向旧 index 页')
const ij = JSON.parse(read('pages/index/index.json'))
ok(ij.navigationBarTitleText === '旅途统计', '旧首页标题改为「旅途统计」', ij.navigationBarTitleText)
ok(app.pages.indexOf('pages/index/index') >= 0, '旅途统计页仍保留在页面列表里')
const appjs = fs.readFileSync(path.resolve(__dirname, '..', 'miniprogram', 'app.js'), 'utf8')
ok(appjs.indexOf("reLaunch({ url: '/pages/welcome/welcome' })") >= 0, '退出体验模式后回欢迎页')
ok(gj.indexOf('wx.onWindowResize') >= 0, 'game 页监听窗口改变后重算 canvas')
const gwxss = read('pages/game/game.wxss')
ok(gwxss.indexOf('display: flex') >= 0 && gwxss.indexOf('flex: 0 0 calc(50% - 6rpx)') >= 0 && gwxss.indexOf('calc(50% - 6rpx) !important') >= 0 && gwxss.indexOf('display: grid') < 0, '按钮改用两列 Flex（不再依赖 nth-child 百分比；覆盖 button v2 默认宽度；不依赖 Grid 兼容性）')
ok(gwxss.indexOf('height: 84rpx') < 0 && gwxss.indexOf('min-height: 88rpx') >= 0, '按钮内容驱动高度，不固定 84rpx 行高')

console.log('\n=== 3. 头像：临时路径不入库，cloud fileID 才持久 ===')
const uj = read('utils/user.js')
ok(uj.indexOf('normalizeAvatar') >= 0 && uj.indexOf('setAvatar') >= 0, 'user.js 有 normalizeAvatar / setAvatar')
ok(ww.indexOf('open-type="chooseAvatar"') >= 0 && ww.indexOf('onPickAlbum') >= 0, '欢迎页同时有微信头像与相册自选')
ok(ww.indexOf('onAvatarError') >= 0, '头像加载失败会回退默认头像')
const pj = read('pages/profile/profile.js')
ok(pj.indexOf('user.setAvatar(path)') >= 0, '资料页选完头像立即上传保存')
ok(pj.indexOf('onPickAlbum') >= 0, '资料页有相册自选入口')
ok(exists('images/avatar-default.png'), '默认像素头像资源存在')

console.log('\n=== 4. 像素地图 ===')
const mw = read('pages/map/map.wxml')
const mj = read('pages/map/map.js')
ok(mw.indexOf('<map') < 0 && mw.indexOf('id="pixelmap"') >= 0, '不再用原生 map，改用 canvas 像素地图')
ok(mj.indexOf('pixelMap.paintWorld') >= 0 && mj.indexOf('pixelMap.paintTopo') >= 0, '接入世界底图 / 等高线地形两种像素画法')
ok(read('pages/map/map.wxss').indexOf('PIXEL ROUTE ATLAS') >= 0 || mw.indexOf('PIXEL ROUTE ATLAS') >= 0, '像素图鉴标题条')
ok(exists('images/map/pixel-world.png'), '像素世界底图资源存在')
const png = fs.readFileSync(path.join(ROOT, 'images/map/pixel-world.png'))
ok(png.length > 50000 && png.readUInt32BE(16) === 1440 && png.readUInt32BE(20) === 720, '底图 1440×720 像素', png.readUInt32BE(16) + '×' + png.readUInt32BE(20))
const D = require(path.join(ROOT, 'journey/distances.js'))
const PM = require(path.join(ROOT, 'utils/pixel-map.js'))
let bad = 0
D.ROUTES.forEach(function (r) {
  const v = PM.worldView(r, 340, 280)
  if (![v.lngMin, v.lngMax, v.latMin, v.latMax, v.scale].every(Number.isFinite) || v.scale <= 0 || v.lngMax <= v.lngMin || v.latMax <= v.latMin) bad++
})
ok(bad === 0, '12 条路线的像素投影 worldView 全部有效')
let out = 0
D.ROUTES.filter(r => r.cat === 'mountain').forEach(function (r) {
  r.points.forEach(function (p) {
    const xy = PM.projectTopo(r, 340, 280, p.lng, p.lat)
    if (!(xy[0] >= 0 && xy[0] <= 340 && xy[1] >= 0 && xy[1] <= 280)) out++
  })
})
ok(out === 0, '登山路线的像素步道都落在画布内')

console.log('\n' + (failed === 0 ? '欢迎页/头像/像素地图检查全部通过 ✅' : failed + ' 项失败 ❌'))
process.exit(failed === 0 ? 0 : 1)
