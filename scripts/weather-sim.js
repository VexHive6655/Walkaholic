#!/usr/bin/env node
// 天象（天气/特殊天气）解锁 + bg2d 接入自检
//   node scripts/weather-sim.js
const path = require('path')
const ROOT = path.resolve(__dirname, '..', 'miniprogram')
let failed = 0
const ok = (c, m, e) => { console.log((c ? '  ✅ ' : '  ❌ ') + m + (e ? '  ' + e : '')); if (!c) failed++ }

const mem = {}
const badCoords = []
let fills = 0
function makeCtx() {
  const ctx = {
    fillStyle: '#000', strokeStyle: '#000', lineWidth: 1, font: '', globalAlpha: 1,
    fillRect(x, y, w, h) {
      fills++
      if ([x, y, w, h].some(v => typeof v !== 'number' || !isFinite(v))) {
        if (badCoords.length < 6) badCoords.push([x, y, w, h])
      }
    },
    drawImage() {}, setTransform() {}, clearRect() {}, fillText() {},
    measureText() { return { width: 60 } }, save() {}, restore() {},
    translate() {}, rotate() {}, strokeRect() {}, beginPath() {}, arc() {},
    fill() {}, closePath() {}, moveTo() {}, lineTo() {}, stroke() {}
  }
  return ctx
}

global.wx = {
  getStorageSync: k => (mem[k] === undefined ? '' : mem[k]),
  setStorageSync: (k, v) => { mem[k] = v },
  removeStorageSync: k => { delete mem[k] },
  getWindowInfo: () => ({ pixelRatio: 2 }),
  getSystemInfoSync: () => ({ pixelRatio: 2 }),
  createSelectorQuery: () => { const q = { in: () => q, select: () => q, fields: () => q, exec: cb => cb([]) }; return q },
  showToast() {}, showModal() {}, showActionSheet() {}, navigateTo() {}, navigateBack() {},
  openLocation() {}, nextTick: fn => fn(),
  getFileSystemManager() { return { saveFile(o) { o.fail && o.fail({}) } } },
  env: { USER_DATA_PATH: '/tmp' }
}
global.Page = cfg => { global.__page = cfg }

const journey = require(path.join(ROOT, 'journey', 'index.js'))
const W = require(path.join(ROOT, 'journey', 'weather.js'))
const bg2d = require(path.join(ROOT, 'utils', 'bg2d.js'))

const base = Date.parse('2026-12-21T10:00:00+08:00')
const day = 86400000

console.log('=== 1. 天象模块：幂等解锁 / 装备限制 / 默认天象 ===')
W.resetAll()
ok(W.resolve('lotr', 'leaves').type === 'leaves', '未装备时用场景自带天气', W.resolve('lotr', 'leaves').name)
ok(W.equip('lotr', 'rain').ok === false, '未解锁的天象不能装备')
ok(W.grant('rain').justUnlocked === true, '首次解锁成功')
ok(W.grant('rain').justUnlocked === false, '重复解锁幂等')
W.equip('lotr', 'rain')
ok(W.resolve('lotr', 'leaves').type === 'rain', '装备后覆盖场景天气')
ok(W.options('lotr').filter(o => o.id === 'rain')[0].equipped === true, '选项里标记当前装备')
W.equip('lotr', '')
ok(W.resolve('lotr', 'leaves').type === 'leaves', '空 id 回到本境天象')

console.log('\n=== 2. 支线任务解锁常规天象 ===')
W.resetAll()
journey.restartJourney('death_stranding', base)
journey.syncSteps(6000, { now: base })
let r = journey.completeTask('ds-q5', { photoPath: '/tmp/a.jpg', stepsToday: 6000, now: base })
ok(r.ok === true && W.isUnlocked('fog'), 'ds-q5 → 薄雾', (r.rewards || []).join(' / '))
journey.restartJourney('xiyouji', base)
journey.syncSteps(6000, { now: base })
r = journey.completeTask('xyj-q5', { photoPath: '/tmp/b.jpg', stepsToday: 6000, now: base + day })
ok(r.ok === true && W.isUnlocked('snow'), 'xyj-q5 → 初雪', (r.rewards || []).join(' / '))

console.log('\n=== 3. 委托板「天象」任务链解锁特殊天象（账本为准、幂等） ===')
const rows = {
  'weather-storm_timefall': { world: 'death_stranding', kind: 'weather', stage: 3, total: 3, cost: 0, today: false },
  'weather-ash_storm': { world: 'lotr', kind: 'weather', stage: 2, total: 3, cost: 4000, today: false },
  'weather-sand_storm': { world: 'xiyouji', kind: 'weather', stage: 3, total: 3, cost: 0, today: false }
}
journey.reconcileBoard(rows)
ok(W.isUnlocked('storm_timefall'), '死亡搁浅天象链完成 → 时间雨雷暴')
ok(W.isUnlocked('sand_storm'), '西游记天象链完成 → 黄风沙暴')
ok(!W.isUnlocked('ash_storm'), '未完成的链不解锁（lotr 2/3）')

console.log('\n=== 4. bg2d 渲染冒烟（全主题 × 天气 × 时段 × 帧） ===')
const shapes = ['knot_city', 'wind_farm', 'snow_peak', 'tar_rig', 'hobbit_holes', 'rivendell', 'moria_pillars', 'barad_dur', 'changan_gate', 'yellow_wind', 'flame_mountain', 'lingshan', 'pagoda']
const weathers = ['clear', 'fog', 'mist', 'rain', 'timefall', 'snow', 'leaves', 'embers', 'ash', 'ash_storm', 'petals', 'bt_strands', 'storm_timefall', 'sand_storm']
const themes = ['death_stranding', 'lotr', 'xiyouji']
const scene0 = {
  startSky: ['#85c1e9', '#e8f8f5'], skyEnd: ['#5499c7', '#a9cce3'],
  mtnLight: '#7393b3', mtnDark: '#536d81', mtnFar: '#64809a',
  hillLight: '#4682b4', hillDark: '#305b7d', snowCap: true,
  ground: '#2c3e50', groundTop: '#5dade2', road: '#5dade2'
}
let renders = 0
let builtIn = { true: 0, false: 0 }
for (const themeId of themes) {
  for (const shape of shapes) {
    for (const wt of weathers) {
      for (const hour of [0, 6.5, 12, 18, 23]) {
        for (const frame of [0, 37, 400]) {
          const scene = Object.assign({}, scene0, { shape })
          const ctx = makeCtx()
          const st = bg2d.renderBackground(ctx, 375, 240, {
            scene, themeId, hour, frame, scrollX: frame * 2.1, ratio: 0.4,
            dayFrac: 0.4, weather: { type: wt, intensity: 2 }, cache: false
          })
          bg2d.renderForeground(ctx, 375, 240, { frame, hour, light: st.light, weather: { type: wt, intensity: 2 } })
          builtIn[st.builtIn ? 'true' : 'false']++
          renders++
        }
      }
    }
  }
}
ok(badCoords.length === 0, '无 NaN/Infinity 坐标', badCoords.length ? JSON.stringify(badCoords[0]) : '')
ok(renders === 3 * 13 * 14 * 5 * 3, '渲染组合数正确', String(renders))
ok(builtIn.true === 3 * 3 * 14 * 5 * 3 && builtIn.false === 3 * 10 * 14 * 5 * 3, 'bg2d 只接管 wind_farm/rivendell/pagoda', JSON.stringify(builtIn))
const offs = []
for (let x = 0; x < 4000; x += 37) offs.push(bg2d.roadOffsetAt(x))
ok(offs.every(v => v % 2 === 0 && Math.abs(v) <= 4), 'roadOffsetAt 是 ±4 内的偶数', Math.min(...offs) + '..' + Math.max(...offs))

console.log('\n=== 5. game.js 接入：保留原旅人模型 + 天象切换 ===')
require(path.join(ROOT, 'pages', 'game', 'game.js'))
const cfg = global.__page
const inst = Object.assign({}, cfg)
inst.data = JSON.parse(JSON.stringify(cfg.data))
inst.setData = function (p) { Object.assign(this.data, p) }
W.resetAll()
W.grant('rain')
W.equip('lotr', 'rain')
journey.restartJourney('lotr', base)
journey.syncSteps(6000, { now: base })
fills = 0
inst.onLoad()
inst.ctx = makeCtx()
inst.VW = 375
inst.VH = 240
inst.dpr = 1
inst.draw()
ok(fills > 2000, 'draw() 正常执行（bg2d 背景 + 原旅人绘制）', 'fillRect=' + fills)
ok(String(inst.drawTraveler).indexOf('drawTraveler') >= 0 && typeof inst.drawTraveler === 'function', '保留原 drawTraveler 模型方法')
ok(inst.weather && inst.weather.type === 'rain', '天象装备生效', inst.weather && inst.weather.name)
ok(typeof inst.onWeatherTap === 'function', '天象切换入口存在')
ok(inst.data.weatherName === '细雨', '界面显示当前天象', inst.data.weatherName)
inst.onWeatherTap()
ok(inst.data.weatherName === '晴朗', '点按循环切换到下一个天象', inst.data.weatherName)
inst.weather = { id: 'storm_timefall', name: '时间雨雷暴', type: 'storm_timefall', intensity: 3, extreme: true, override: true }
fills = 0
inst.draw()
ok(fills > 2000 && badCoords.length === 0, '特殊天象（雷暴）也能绘制', 'fillRect=' + fills)

console.log('\n' + (failed === 0 ? '天象与背景引擎自检通过 ✅' : failed + ' 项失败 ❌'))
process.exit(failed === 0 ? 0 : 1)
