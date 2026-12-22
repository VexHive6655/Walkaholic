#!/usr/bin/env node
// 「我走了多远」像素地图艺术升级守卫（walkaholic_12.md + 矢量-像素混合 LOD）
//   node scripts/map-style-sim.js
// 检查：新调色板 / 相机 / LOD 地形 / 矢量路线 / 矢量地形 / 矢量海岸线 / 登山等高线加密 /
//       动效 / 触摸接入 / 页面像素手账风 / 12 条路线仍正常。
const path = require('path')
const fs = require('fs')
const ROOT = path.resolve(__dirname, '..', 'miniprogram')
let failed = 0
const ok = (c, m, e) => { console.log((c ? '  ✅ ' : '  ❌ ') + m + (e ? '  ' + e : '')); if (!c) failed++ }
const read = p => fs.readFileSync(path.join(ROOT, p), 'utf8')
const near = (a, b) => Math.abs(a - b) < 1e-6

const PM = require(path.join(ROOT, 'utils/pixel-map.js'))
const D = require(path.join(ROOT, 'journey/distances.js'))
const mjs = read('pages/map/map.js')
const mwx = read('pages/map/map.wxml')
const mss = read('pages/map/map.wxss')
const mjson = JSON.parse(read('pages/map/map.json'))
const pmSrc = read('utils/pixel-map.js')

function makeCtx() {
  const calls = { fillRect: 0, drawImage: 0, fillText: 0, stroke: 0, fill: 0, beginPath: 0, moveTo: 0, lineTo: 0, bezier: 0, colors: {} }
  return {
    calls: calls,
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    lineCap: '',
    lineJoin: '',
    font: '',
    textBaseline: '',
    globalAlpha: 1,
    imageSmoothingEnabled: true,
    fillRect: function () { calls.fillRect++; calls.colors[this.fillStyle] = (calls.colors[this.fillStyle] || 0) + 1 },
    save: function () {},
    restore: function () {},
    translate: function () {},
    scale: function () {},
    rotate: function () {},
    beginPath: function () { calls.beginPath++ },
    moveTo: function () { calls.moveTo++ },
    lineTo: function () { calls.lineTo++ },
    closePath: function () {},
    bezierCurveTo: function () { calls.bezier++ },
    quadraticCurveTo: function () {},
    arc: function () {},
    stroke: function () { calls.stroke++ },
    fill: function () { calls.fill++ },
    setLineDash: function () {},
    drawImage: function () { calls.drawImage++ },
    measureText: function (t) { return { width: String(t).length * 6 } },
    fillText: function () { calls.fillText++ },
    clearRect: function () {}
  }
}

console.log('=== 1. 调色板（walkaholic_12.md） ===')
const P = PM.PALETTE || {}
ok(P.deepSea === '#254b5c' && P.shallowSea === '#3b7382' && P.foam === '#b8e3e6', '浅海 / 近岸 / 浪花过渡色')
ok(P.landBase === '#78a665' && P.landLight === '#92bf78', '鼠尾草绿草原')
ok(P.desert === '#d9b56c' && P.desertDark === '#bd9650', '暖沙黄戈壁')
ok(P.mountain === '#6b7078' && P.mountainLight === '#8e949c' && P.snow === '#f2f5f7', '灰蓝雪山 / 亮白雪')
ok(P.roadDone === '#ffd166' && P.roadTodo === '#f4e8c1', '已走亮金 / 未走米白')
ok(PM.INK === '#231f34', '统一深紫黑描边 #231f34')
ok(typeof PM.createMapCamera === 'function' && PM.TERRAIN_DRAWERS && typeof PM.scatterTerrain === 'function', '导出相机 / 地形图标 / 地形散布')

console.log('=== 2. 相机：缩放 1.0–3.5 / 拖动 / 边界 / 重置 ===')
const cam = PM.createMapCamera(340, 280)
ok(near(cam.scale, 1) && near(cam.cx, 170) && near(cam.cy, 140), '初始 1.0x 居中')
cam.pan(50, 30)
ok(near(cam.cx, 170) && near(cam.cy, 140), '1.0x 时拖动被边界锁在居中')
cam.zoomAt(2, 170, 140)
ok(near(cam.scale, 2) && near(cam.cx, 170) && near(cam.cy, 140), '中心放大到 2.0x')
cam.pan(40, -20)
ok(near(cam.cx, 150) && near(cam.cy, 150), '2.0x 时拖动按比例平移')
cam.zoomAt(10, 170, 140)
ok(near(cam.scale, 3.5), '缩放上限 3.5x')
cam.zoomAt(0.01, 170, 140)
ok(near(cam.scale, 1), '缩放下限 1.0x')
const camB = PM.createMapCamera(340, 280)
const wxBefore = camB.cx + (10 - 170) / camB.scale
camB.zoomAt(2, 10, 10)
const wxAfter = camB.cx + (10 - 170) / camB.scale
ok(near(wxBefore, wxAfter), '以触点（角落）为中心缩放：原世界点保持不动')
camB.zoomAt(100, 10, 10)
camB.pan(99999, 99999)
ok(camB.cx >= 340 / (2 * 3.5) - 1e-6 && camB.cx <= 340 - 340 / (2 * 3.5) + 1e-6, '放大后拖动不会拖出地图边界')
camB.reset()
ok(near(camB.scale, 1) && near(camB.cx, 170) && near(camB.cy, 140), 'reset 回到 1.0x 居中')

console.log('=== 3. 12 条路线散落地形（LOD 分级） ===')
let bad = 0
const allTypes = {}
D.ROUTES.forEach(function (r) {
  const base = r.points.map(function (p) {
    if (r.cat === 'mountain') return PM.projectTopo(r, 340, 280, p.lng, p.lat)
    return PM.projectWorld(PM.worldView(r, 340, 280), p.lng, p.lat)
  })
  const items = PM.scatterTerrain(r, base, 340, 280, r.cat === 'mountain')
  if (items.length < 10) bad++
  items.forEach(function (it) {
    allTypes[it.type] = true
    if (!isFinite(it.x) || !isFinite(it.y) || !(it.size > 0) || !(it.minScale >= 1)) bad++
  })
})
ok(bad === 0, '12 条路线都生成地形（>=10 个/条），字段有效')
ok(allTypes.tree && allTypes.mountain && allTypes.cactus && allTypes.wave, '含树 / 山 / 仙人掌 / 浪花')
const allItems = D.ROUTES.map(function (r) {
  const base = r.points.map(function (p) {
    if (r.cat === 'mountain') return PM.projectTopo(r, 340, 280, p.lng, p.lat)
    return PM.projectWorld(PM.worldView(r, 340, 280), p.lng, p.lat)
  })
  return PM.scatterTerrain(r, base, 340, 280, r.cat === 'mountain')
}).reduce(function (a, b) { return a.concat(b) }, [])
ok(allItems.some(function (i) { return i.minScale >= 1.3 }) && allItems.some(function (i) { return i.minScale <= 1.05 }), 'LOD 分级存在（低倍可见 + 高倍才显现）')
const eur = D.ROUTES.filter(function (r) { return r.id === 'eurasia' })[0]
const eurBase = eur.points.map(function (p) { return PM.projectWorld(PM.worldView(eur, 340, 280), p.lng, p.lat) })
const eurItems = PM.scatterTerrain(eur, eurBase, 340, 280, false)
ok(eurItems.some(function (i) { return i.type === 'windmill' }), '亚欧大陆桥终点有风车（会旋转）')
ok(!PM.scatterTerrain(D.ROUTES.filter(function (r) { return r.id === 'g318' })[0], [], 340, 280, false).some(function (i) { return i.type === 'windmill' }), '非鹿特丹路线没有风车')

console.log('=== 4. 绘制（mock ctx）：世界底图 / 登山等高线 / 高山雪顶 ===')
const c1 = makeCtx()
const view = PM.worldView(eur, 340, 280)
const split = { done: eur.points.slice(0, 3), todo: eur.points.slice(1), cur: eur.points[2], passedIndex: 1 }
let threw = ''
try {
  PM.paintWorld(c1, {
    W: 340, H: 280, route: eur, split: split, done: false, passedIndex: 1,
    image: {}, cam: PM.createMapCamera(340, 280), tick: 0, cache: {}
  })
} catch (e) { threw = e.message }
ok(!threw, 'paintWorld 正常绘制（无异常）', threw)
ok(c1.calls.drawImage === 1, '世界底图绘制 1 次')
ok(c1.calls.fillRect > 80, '地形 / 路线 / 站点都画出来了（fillRect ' + c1.calls.fillRect + '）')
ok(c1.calls.fillText >= 2, '起点 / 终点标签都画了')
ok(c1.calls.colors['#e8dcc8'] >= 1, '风车已绘制')
ok(c1.calls.colors['#ffd166'] >= 1, '已走路线 / 终点用亮金')
ok(c1.calls.bezier === 0 && c1.calls.stroke === 0, '1.0x 低倍率：仍是纯像素点阵（不走矢量路线）')
const c3 = makeCtx()
let threw3 = ''
try {
  const cam3 = PM.createMapCamera(340, 280)
  cam3.zoomAt(3.5, 170, 140)
  PM.paintWorld(c3, { W: 340, H: 280, route: eur, split: split, done: false, passedIndex: 1, image: {}, cam: cam3, tick: 100, cache: {} })
} catch (e) { threw3 = e.message }
ok(!threw3, '3.5x 放大后仍能正常绘制', threw3)
ok(c3.calls.bezier >= 2, '3.5x：路线切换为矢量曲线（bezierCurveTo ' + c3.calls.bezier + '）')
ok(c3.calls.stroke >= 3, '3.5x：矢量路线 + 海岸线 + 矢量地形都有 stroke（' + c3.calls.stroke + '）')
ok(c3.calls.fill >= 3, '3.5x：矢量地形（山/树等）有填充（' + c3.calls.fill + '）')
const cSnow = makeCtx()
PM.TERRAIN_DRAWERS.mountain(cSnow, 50, 50, 6, true)
ok(cSnow.calls.colors['#ffffff'] >= 1 && cSnow.calls.colors['#f2f5f7'] >= 1, '矢量雪顶功能存在（像素雪顶也保留）')
const kal = D.ROUTES.filter(function (r) { return r.id === 'kailash' })[0]
const c4 = makeCtx()
let threw4 = ''
try {
  PM.paintTopo(c4, {
    W: 340, H: 280, route: kal,
    split: { done: [kal.points[0]], todo: kal.points.slice(), cur: kal.points[0], passedIndex: 0 },
    done: false, passedIndex: 0, cam: PM.createMapCamera(340, 280), tick: 5, cache: {}
  })
} catch (e) { threw4 = e.message }
ok(!threw4, 'paintTopo 正常绘制（无异常）', threw4)
ok(c4.calls.fillRect > 1000, '登山等高线地形已绘制（fillRect ' + c4.calls.fillRect + '）')
ok(c4.calls.colors['rgba(35,31,52,0.34)'] >= 1, '等高线使用统一深色描边')
const c5 = makeCtx()
let threw5 = ''
try {
  const cam5 = PM.createMapCamera(340, 280)
  cam5.zoomAt(3.5, 170, 140)
  PM.paintTopo(c5, {
    W: 340, H: 280, route: kal,
    split: { done: [kal.points[0]], todo: kal.points.slice(), cur: kal.points[0], passedIndex: 0 },
    done: false, passedIndex: 0, cam: cam5, tick: 5, cache: {}
  })
} catch (e) { threw5 = e.message }
ok(!threw5, '3.5x 登山等高线也能正常绘制', threw5)
ok(c5.calls.stroke >= 2, '3.5x 登山线出现矢量等高线 + 矢量图标（stroke ' + c5.calls.stroke + '）')
ok(Math.abs(c5.calls.fillRect - c4.calls.fillRect) / Math.max(1, c4.calls.fillRect) < 0.6, '等高线网格按屏幕像素恒定采样（低/高倍 fillRect 量级一致）')

console.log('=== 4b. 手势快速帧：拖动时降负载，松手后补全细节 ===')
const cFastW = makeCtx()
let threwFW = ''
try {
  const camFW = PM.createMapCamera(340, 280)
  camFW.zoomAt(3.5, 170, 140)
  PM.paintWorld(cFastW, { W: 340, H: 280, route: eur, split: split, done: false, passedIndex: 1, image: {}, cam: camFW, tick: 100, cache: {}, fast: true })
} catch (e) { threwFW = e.message }
ok(!threwFW, '世界地图手势快速帧可正常绘制', threwFW)
ok(cFastW.calls.stroke < c3.calls.stroke && cFastW.calls.fill === 0, '世界地图快速帧跳过海岸线/矢量地形（stroke ' + cFastW.calls.stroke + ' < ' + c3.calls.stroke + '，fill ' + cFastW.calls.fill + '）')
ok(cFastW.calls.bezier >= 2, '快速帧仍保留矢量路线（不丢路线信息）')
ok(cFastW.calls.fillText === 0, '快速帧不画文字标签（fillText 0）')
const cFastT = makeCtx()
let threwFT = ''
try {
  const camFT = PM.createMapCamera(340, 280)
  camFT.zoomAt(3.5, 170, 140)
  PM.paintTopo(cFastT, {
    W: 340, H: 280, route: kal,
    split: { done: [kal.points[0]], todo: kal.points.slice(), cur: kal.points[0], passedIndex: 0 },
    done: false, passedIndex: 0, cam: camFT, tick: 5, cache: {}, fast: true
  })
} catch (e) { threwFT = e.message }
ok(!threwFT, '登山手势快速帧可正常绘制', threwFT)
ok(cFastT.calls.fillRect < c5.calls.fillRect * 0.7, '登山快速帧：格点变大 → fillRect ' + cFastT.calls.fillRect + ' < 正常帧 ' + c5.calls.fillRect)
ok(cFastT.calls.moveTo < c5.calls.moveTo * 0.5, '登山快速帧：跳过矢量等高线（moveTo ' + cFastT.calls.moveTo + ' < 正常帧 ' + c5.calls.moveTo + '）')
ok(cFastT.calls.fillText === 0, '登山快速帧不画文字标签（fillText 0）')

console.log('=== 5. 矢量 LOD（getDetailLevel / 矢量路线 / 矢量海岸线） ===')
ok(typeof PM.getDetailLevel === 'function', '导出 getDetailLevel(scale)')
ok(PM.getDetailLevel(1) === 0 && PM.getDetailLevel(1.3) === 0, '≤1.3x：纯像素总览')
ok(near(PM.getDetailLevel(2.8), 1) && PM.getDetailLevel(3.5) === 1, '≥2.8x：完全矢量细节')
ok(PM.getDetailLevel(2) > 0.4 && PM.getDetailLevel(2) < 0.5, '2.0x 处于过渡区间')
ok(typeof PM.smoothPath === 'function' && typeof PM.drawVectorTrail === 'function', '导出矢量平滑路径与矢量路线')
const coast = require(path.join(ROOT, 'utils/map-coast.js'))
ok(coast && Array.isArray(coast.rings) && coast.rings.length > 100, '矢量海岸线数据已生成（' + (coast.rings ? coast.rings.length : 0) + ' 个环）')
ok(coast.rings.every(function (r) { return Array.isArray(r) && r.length >= 10 && r.length % 2 === 0 }), '海岸线环格式正确（闭合、按 x2,y2 成对）')
ok(pmSrc.indexOf("require('./map-coast')") >= 0 && pmSrc.indexOf('drawCoast') >= 0, '像素地图接入矢量海岸线')
ok(pmSrc.indexOf('imageSmoothingEnabled = detail > 0.45') >= 0, '高倍打开位图双线性平滑（不再大色块马赛克）')
ok(pmSrc.indexOf('const fast = !!opts.fast') >= 0 && pmSrc.indexOf('if (!fast) drawCoast') >= 0 && pmSrc.indexOf('if (!fast && detail > 0.45 && cols * rows <= 25000)') >= 0, 'pixel-map：fast 快速帧（跳过海岸线 / 等高线 / 地形 / 文字）+ 等高线分档限规模')
ok(pmSrc.indexOf('drawVectorTerrain') >= 0 && pmSrc.indexOf('vectorMountain') >= 0 && pmSrc.indexOf('vectorTree') >= 0 && pmSrc.indexOf('vectorWindmill') >= 0, '高倍地形切矢量线稿')
ok(pmSrc.indexOf('contourAtLevel') >= 0 && pmSrc.indexOf('cb = cell / s') >= 0, '登山线按屏幕逻辑像素恒定采样 + marching squares 矢量等高线')
ok(pmSrc.indexOf('const detail = getDetailLevel(s)') >= 0, 'paintWorld / paintTopo 使用 getDetailLevel')

console.log('=== 6. 页面接入：手势 / 动画 / 重置视角 / 图源 ===')
ok(mjs.indexOf('pixelMap.createMapCamera') >= 0 && mjs.indexOf('this.mapCam') >= 0, 'map.js 接入相机')
ok(mjs.indexOf('onTouchStart') >= 0 && mjs.indexOf('onTouchMove') >= 0 && mjs.indexOf('onTouchEnd') >= 0, '双指缩放 + 单指拖动手势')
ok(mjs.indexOf('zoomAt(') >= 0 && mjs.indexOf('cam.pan(') >= 0, '调用 camera.zoomAt / pan')
ok(mjs.indexOf('onResetView') >= 0 && mjs.indexOf('mapCam.reset()') >= 0, '重置视角')
ok(mjs.indexOf('startAnim') >= 0 && mjs.indexOf('stopAnim') >= 0 && mjs.indexOf('onHide') >= 0, '动效循环 + 页面隐藏时停止')
ok(mjs.indexOf('requestPaint') >= 0 && mjs.indexOf('flushPaint') >= 0 && mjs.indexOf('that._animTimer = setTimeout(tick, interval)') >= 0 && mjs.indexOf('setInterval(') < 0, '手势重绘节流（80ms 合并）+ 动画改用 setTimeout 自适应降速（放大时放慢，防卡死主线程）')
ok(mjs.indexOf('cam: this.mapCam') >= 0 && mjs.indexOf('tick: this._tick') >= 0 && mjs.indexOf('cache: this._mapCache') >= 0, 'paintMap 传入 cam / tick / 地形缓存')
ok(mjs.indexOf('fast: !!this._gesturing') >= 0 && mjs.indexOf('this._gesturing = t.length > 0') >= 0 && mjs.indexOf('this._gesturing = false') >= 0, 'map.js：手势中传 fast，松手后改回完整细节帧')
ok(mjs.indexOf("img.src = '/images/map/pixel-world.png'") >= 0, '图源仍是 pixel-world.png（已重映射为明快色）')
ok(mwx.indexOf('catchtouchmove="onTouchMove"') >= 0 && mwx.indexOf('bindtouchstart="onTouchStart"') >= 0 && mwx.indexOf('bindtouchend="onTouchEnd"') >= 0, 'canvas 绑定触摸事件')
ok(mwx.indexOf('bindtap="onResetView"') >= 0 && mwx.indexOf('双指缩放 1.0×–3.5×') >= 0, '有「重置视角」与手势提示')
ok(mwx.indexOf('PIXEL ROUTE ATLAS') >= 0, '保留像素图鉴标题条')

console.log('=== 7. 页面像素手账风（与旅途统计一致） ===')
ok(mjson.navigationBarTitleText === '我走了多远' && mjson.navigationBarBackgroundColor === '#183630' && mjson.navigationBarTextStyle === 'white', '导航栏：标题「我走了多远」+ 墨绿底白字')
ok(mss.indexOf('var(--bg-deep') >= 0 && mss.indexOf('var(--paper-bg') >= 0 && mss.indexOf('var(--accent-gold') >= 0, '用全局设计令牌（墨绿 / 羊皮纸 / 琥珀金）')
ok(mss.indexOf('#f5f7fa') < 0 && mss.indexOf('#07c160') < 0 && mss.indexOf('border-radius') < 0, '旧白底 / 微信绿 / 圆角已移除')
ok(/\.atlas\s*\{[^}]*border:\s*4rpx solid var\(--ink-outline/.test(mss) && /\.atlas\s*\{[^}]*box-shadow:\s*6rpx 6rpx 0 var\(--bg-shadow/.test(mss), '地图框：硬边像素阴影 + 深色描边')
ok(/\.pixel-card\s*\{[^}]*var\(--paper-bg/.test(mss), '进度卡是羊皮纸卡')
const bindings = ['kmText', 'stepsText', 'lapText', 'catName', 'routeName', 'categories', 'catId', 'routes', 'routeId',
  'routeKmText', 'fromTo', 'percent', 'percentText', 'done', 'times', 'remainText', 'nearText', 'routeNote']
const lost = bindings.filter(function (b) { return mwx.indexOf(b) < 0 })
ok(lost.length === 0, '18 个数据绑定全部保留', lost.join(','))
const handlers = ['onPickCat', 'onPickRoute', 'onTouchStart', 'onTouchMove', 'onTouchEnd', 'onResetView']
const lostH = handlers.filter(function (h) { return mwx.indexOf(h) < 0 })
ok(lostH.length === 0, '6 个交互事件全部在页面上', lostH.join(','))

console.log('\n' + (failed === 0 ? '我走了多远 · 像素地图艺术升级（含矢量 LOD）检查通过 ✅' : failed + ' 项失败 ❌'))
process.exit(failed === 0 ? 0 : 1)
