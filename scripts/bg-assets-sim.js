#!/usr/bin/env node
// 扩展素材库 bgAssets + bg2d 接入自检
//   node scripts/bg-assets-sim.js
const path = require('path')
const ROOT = path.resolve(__dirname, '..', 'miniprogram')
let failed = 0
const ok = (c, m, e) => { console.log((c ? '  ✅ ' : '  ❌ ') + m + (e ? '  ' + e : '')); if (!c) failed++ }

const mem = {}
global.wx = {
  getStorageSync: k => (mem[k] === undefined ? '' : mem[k]),
  setStorageSync: (k, v) => { mem[k] = v },
  removeStorageSync: k => { delete mem[k] },
  getWindowInfo: () => ({ pixelRatio: 2 }),
  createSelectorQuery: () => { const q = { in: () => q, select: () => q, fields: () => q, exec: cb => cb([]) }; return q },
  showToast() {}, showModal() {}, navigateTo() {}, navigateBack() {}, openLocation() {},
  nextTick: fn => fn(), getFileSystemManager() { return { saveFile(o) { o.fail && o.fail({}) } } },
  env: { USER_DATA_PATH: '/tmp' }
}

const A = require(path.join(ROOT, 'utils', 'bgAssets.js'))
const bg2d = require(path.join(ROOT, 'utils', 'bg2d.js'))

function makeCtx() {
  const st = { fills: 0, bad: [] }
  const ctx = {
    globalAlpha: 1, fillStyle: '#000', font: '', strokeStyle: '#000', lineWidth: 1,
    fillRect(x, y, w, h) {
      st.fills++
      if ([x, y, w, h].some(v => typeof v !== 'number' || !isFinite(v))) {
        if (st.bad.length < 5) st.bad.push([x, y, w, h])
      }
    },
    save() {}, restore() {}, translate() {}, rotate() {}, drawImage() {},
    setTransform() {}, clearRect() {}, fillText() {}, strokeRect() {},
    measureText() { return { width: 60 } }, beginPath() {}, arc() {}, fill() {},
    closePath() {}, moveTo() {}, lineTo() {}, stroke() {}
  }
  ctx.st = st
  return ctx
}

console.log('=== 1. 素材清单规模 ===')
ok(Object.keys(A.PROPS_BY_WORLD).length === 3, '三个世界的小物件组')
ok(['ds', 'lotr', 'xyj'].every(w => Object.keys(A.PROPS_BY_WORLD[w]).length === 3), '每个世界 3 个小物件')
ok(Object.keys(A.SKY_EGGS_EXTRA).length === 4, '4 个天空/远景彩蛋')
ok(Object.keys(A.LANDMARKS_EXTRA).length === 3, '3 个扩展地标')
ok(typeof A.FX_DRAWERS.fireflies === 'function' && typeof A.FX_DRAWERS.fallingParticles === 'function', '2 个通用特效')

console.log('\n=== 2. 每个素材可绘制、不产生 NaN、收尾恢复 globalAlpha ===')
let total = 0
for (const w of ['ds', 'lotr', 'xyj']) {
  for (const k of Object.keys(A.PROPS_BY_WORLD[w])) {
    for (const tick of [0, 37, 240]) {
      const ctx = makeCtx()
      A.PROPS_BY_WORLD[w][k](ctx, 120, 150, tick, { night: true, nightAlpha: 0.8 })
      ok(ctx.st.fills > 0 && ctx.st.bad.length === 0 && ctx.globalAlpha === 1, 'prop ' + w + '.' + k + ' @' + tick, 'fills=' + ctx.st.fills)
      total++
    }
  }
}
for (const k of Object.keys(A.SKY_EGGS_EXTRA)) {
  for (const tick of [0, 37, 200]) {
    const ctx = makeCtx()
    A.SKY_EGGS_EXTRA[k](ctx, 140, 60, tick)
    ok(ctx.st.fills > 0 && ctx.st.bad.length === 0 && ctx.globalAlpha === 1, 'egg ' + k + ' @' + tick, 'fills=' + ctx.st.fills)
    total++
  }
}
for (const k of Object.keys(A.LANDMARKS_EXTRA)) {
  for (const weather of ['clear', 'rain', 'timefall', 'storm_timefall']) {
    const ctx = makeCtx()
    A.LANDMARKS_EXTRA[k](ctx, 160, 160, 77, { weather, nightAlpha: 0.9 })
    ok(ctx.st.fills > 0 && ctx.st.bad.length === 0 && ctx.globalAlpha === 1, 'landmark ' + k + ' / ' + weather, 'fills=' + ctx.st.fills)
    total++
  }
}
for (const type of ['ash', 'leaf', 'petal']) {
  const ctx = makeCtx()
  A.FX_DRAWERS.fallingParticles(ctx, 375, 240, 90, type)
  ok(ctx.st.fills === 10 && ctx.st.bad.length === 0 && ctx.globalAlpha === 1, 'fallingParticles ' + type, 'fills=' + ctx.st.fills)
  total++
}
for (const color of ['#dfff78', '#bfe8ff', '#ffe9a8']) {
  const ctx = makeCtx()
  A.FX_DRAWERS.fireflies(ctx, 375, 160, 90, color)
  ok(ctx.st.fills === 6 && ctx.st.bad.length === 0 && ctx.globalAlpha === 1, 'fireflies ' + color, 'fills=' + ctx.st.fills)
  total++
}

console.log('\n=== 3. bg2d 接入：扩展地标可作主地标，世界中景自动补素材 ===')
const scene = {
  startSky: ['#85c1e9', '#e8f8f5'], skyEnd: ['#5499c7', '#a9cce3'],
  mtnLight: '#7393b3', mtnDark: '#536d81', mtnFar: '#64809a',
  hillLight: '#4682b4', hillDark: '#305b7d', snowCap: true,
  ground: '#2c3e50', groundTop: '#5dade2', road: '#5dade2'
}
for (const shape of ['timefall_shelter', 'weathertop', 'wuzhi_mountain']) {
  const ctx = makeCtx()
  const st = bg2d.renderBackground(ctx, 375, 240, {
    scene: Object.assign({}, scene, { shape }), themeId: 'lotr', frame: 40, scrollX: 300,
    hour: 22, ratio: 0.3, dayFrac: 0.3, weather: { type: 'rain', intensity: 3 }, cache: false
  })
  ok(st.builtIn === true && ctx.st.bad.length === 0, '扩展地标可作主地标 ' + shape, 'fills=' + ctx.st.fills)
  total++
}
for (const themeId of ['death_stranding', 'lotr', 'xiyouji']) {
  const ctx = makeCtx()
  const st = bg2d.renderBackground(ctx, 375, 240, {
    scene: Object.assign({}, scene, { shape: 'knot_city' }), themeId, frame: 240, scrollX: 800,
    hour: 22, ratio: 0.5, dayFrac: 0.5, weather: { type: 'leaves', intensity: 2 }, cache: false
  })
  ok(st.builtIn === false && ctx.st.bad.length === 0, '普通地标仍走项目 drawHero ' + themeId, 'fills=' + ctx.st.fills)
  const fctx = makeCtx()
  bg2d.renderForeground(fctx, 375, 240, { frame: 240, hour: 22, light: st.light, weather: { type: 'leaves', intensity: 2 }, themeId })
  ok(fctx.st.bad.length === 0 && fctx.globalAlpha === 1, '前景 FX/天气可绘制 ' + themeId, 'fills=' + fctx.st.fills)
  total++
}

console.log('\n=== 4. 接入 game.js：扩展地标作为 shape 时不重复画项目地标 ===')
global.Page = cfg => { global.__page = cfg }
const journey = require(path.join(ROOT, 'journey', 'index.js'))
const W = require(path.join(ROOT, 'journey', 'weather.js'))
W.resetAll()
journey.restartJourney('lotr', Date.parse('2026-12-21T10:00:00+08:00'))
require(path.join(ROOT, 'pages', 'game', 'game.js'))
const inst = Object.assign({}, global.__page)
inst.data = JSON.parse(JSON.stringify(inst.data))
inst.setData = function (p) { Object.assign(this.data, p) }
inst.onLoad()
inst.ctx = makeCtx()
inst.VW = 375; inst.VH = 240; inst.dpr = 1
inst.scene = Object.assign({}, inst.scene, { shape: 'weathertop' })
inst.draw()
ok(inst.ctx.st.bad.length === 0 && inst.ctx.st.fills > 2000, 'game.js 渲染扩展地标场景', 'fills=' + inst.ctx.st.fills)

console.log('\n' + (failed === 0 ? '扩展素材库自检通过 ✅ (' + total + ' 组素材调用)' : failed + ' 项失败 ❌'))
process.exit(failed === 0 ? 0 : 1)
