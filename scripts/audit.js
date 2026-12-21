#!/usr/bin/env node
// 稳定性审计：存储体积 / setData 载荷 / 同步 API 耗时 / 定时器与文件句柄
//   node scripts/audit.js
const path = require('path')
const fs = require('fs')
const ROOT = path.resolve(__dirname, '..', 'miniprogram')

const mem = {}
const files = []
let toasts = []
const timers = []

global.wx = {
  getStorageSync: k => (mem[k] === undefined ? '' : mem[k]),
  setStorageSync: (k, v) => { mem[k] = v },
  removeStorageSync: k => { delete mem[k] },
  getWindowInfo: () => ({ pixelRatio: 3, windowWidth: 375, windowHeight: 812 }),
  createSelectorQuery: () => { const q = { in: () => q, select: () => q, fields: () => q, exec: cb => cb([]) }; return q },
  showToast(o) { toasts.push(o.title) }, showModal(o) { if (o.success) o.success({ confirm: true }) },
  navigateTo() {}, navigateBack() {}, openLocation() {},
  getFileSystemManager() {
    return {
      saveFile(o) { files.push(o.filePath); if (o.success) o.success({ savedFilePath: o.filePath }) },
      unlinkSync(p) {
        const i = files.indexOf(p)
        if (i < 0) throw new Error('no such file')
        files.splice(i, 1)
      },
      readdirSync() { return files.map(f => path.basename(f)) }
    }
  },
  getLocation(o) { o.success({ latitude: 22.5395, longitude: 113.9215, accuracy: 12 }) },
  env: { USER_DATA_PATH: '/tmp' },
  nextTick: fn => fn(),
  setInterval: (fn, ms) => { const t = setInterval(fn, ms); timers.push(t); return t },
  clearInterval: t => { const i = timers.indexOf(t); if (i >= 0) timers.splice(i, 1); clearInterval(t) }
}
let pageCfg = null
global.Page = cfg => { pageCfg = cfg }

const journey = require(path.join(ROOT, 'journey', 'index.js'))
const base = new Date('2026-12-08T10:00:00+08:00').getTime()
const DAY = 86400000
const pad = (s, n) => String(s).padStart(n)

function bytes(o) {
  try { return Buffer.byteLength(JSON.stringify(o), 'utf8') } catch (e) { return -1 }
}
function kb(n) { return (n / 1024).toFixed(1) + ' KB' }

// 用一个能记录 setData 的代理包住页面
function mount(pagePath) {
  require(pagePath)
  const p = Object.assign({}, pageCfg)
  p.data = JSON.parse(JSON.stringify(pageCfg.data))
  p.setData = function (patch) {
    const n = bytes(patch)
    p.__setDataCount = (p.__setDataCount || 0) + 1
    p.__setDataBytes = (p.__setDataBytes || 0) + n
    p.__lastBytes = n
    if (!p.__maxBytes || n > p.__maxBytes) p.__maxBytes = n
    Object.assign(this.data, patch)
  }
  p.__setDataCount = 0
  p.__setDataBytes = 0
  p.__maxBytes = 0
  return p
}

/* ---------- 0. 代码体积 ---------- */
console.log('=== 0. 包体积 ===')
let total = 0
const byDir = {}
;(function walk(d) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name)
    if (e.isDirectory()) { walk(p); continue }
    const st = fs.statSync(p)
    total += st.size
    const rel = path.relative(ROOT, p).split(path.sep)[0]
    byDir[rel] = (byDir[rel] || 0) + st.size
  }
})(ROOT)
for (const k of Object.keys(byDir).sort((a, b) => byDir[b] - byDir[a])) {
  console.log('  ' + pad(k, 12) + kb(byDir[k]))
}
console.log('  总计        ' + kb(total) + '  （主包上限 2 MB）')

/* ---------- 1. 极端状态：三任务全通关 + 全部支线 + 300 条日志 ---------- */
console.log('\n=== 1. 存储占用（最坏情况）===')
journey.resetAll(base)
const themes = ['death_stranding', 'lotr', 'xiyouji']
let t = base
for (const th of themes) {
  journey.restartJourney(th, t)
  for (let d = 1; d <= 32; d++) journey.syncSteps(d * 10000, { now: t + d * DAY })
  for (const q of journey.snapshot(t + 32 * DAY).quests) {
    journey.completeTask(q.id, { photoPath: '/tmp/' + q.id + '.jpg', stepsToday: 20000, now: t + 32 * DAY })
  }
  t += 40 * DAY
}
const state = journey._store.loadState()
const logList = journey._store.loadLog()
console.log('  state      ' + kb(bytes(state)) + '   键 ' + journey.C.STATE_KEY)
console.log('  log        ' + kb(bytes(logList)) + '   条目 ' + logList.length + '  键 ' + journey.C.LOG_KEY)
console.log('  合计       ' + kb(bytes(state) + bytes(logList)) + '  （小程序单域名上限 10 MB，单 key 1 MB）')

/* ---------- 2. 热路径耗时 ---------- */
console.log('\n=== 2. 热路径耗时 ===')
function bench(name, fn, n) {
  fn() // 预热
  const t0 = process.hrtime.bigint()
  for (let i = 0; i < n; i++) fn()
  const t1 = process.hrtime.bigint()
  const us = Number(t1 - t0) / 1000 / n
  console.log('  ' + pad(name, 22) + us.toFixed(1) + ' µs/次')
  return us
}
bench('journey.snapshot()', () => journey.snapshot(), 2000)
bench('walkStatus()', () => journey.walkStatus(), 2000)
bench('pendingWalks()', () => journey.pendingWalks(), 2000)
bench('getLog(limit 50)', () => journey.getLog({ limit: 50 }), 1000)
bench('syncSteps()', () => journey.syncSteps(500, { now: base + 5 * DAY }), 300)

/* ---------- 3. 各页面 setData 载荷 ---------- */
console.log('\n=== 3. 页面 setData 载荷 ===')
const idx = mount(path.join(ROOT, 'pages', 'index', 'index.js'))
idx.refreshJourney()
console.log('  首页 index     最大单次 ' + kb(idx.__maxBytes) + '  调用 ' + idx.__setDataCount + ' 次')

const mapP = mount(path.join(ROOT, 'pages', 'map', 'map.js'))
mapP.onShow()
console.log('  距离 map       最大单次 ' + kb(mapP.__maxBytes) + '  调用 ' + mapP.__setDataCount + ' 次')

const questP = mount(path.join(ROOT, 'pages', 'quest', 'quest.js'))
questP.onShow()
console.log('  支线 quest     最大单次 ' + kb(questP.__maxBytes) + '  调用 ' + questP.__setDataCount + ' 次')

const gameP = mount(path.join(ROOT, 'pages', 'game', 'game.js'))
gameP.onLoad(); gameP.refresh()
console.log('  像素 game      最大单次 ' + kb(gameP.__maxBytes) + '  调用 ' + gameP.__setDataCount + ' 次  累计 ' + kb(gameP.__setDataBytes))

const logP = mount(path.join(ROOT, 'pages', 'log', 'log.js'))
logP.onShow()
console.log('  日志 log       最大单次 ' + kb(logP.__maxBytes) + '  渲染 ' + logP.data.entries.length + ' / ' + logP.data.matched + ' 条')

/* ---------- 4. 走步计时器：每秒的 setData 与存储读取 ---------- */
console.log('\n=== 4. 打卡页计时器（每秒一次）===')
journey.restartJourney('lotr', base + 200 * DAY)
journey.syncSteps(120000, { now: base + 200 * DAY })
const walkP = mount(path.join(ROOT, 'pages', 'walk', 'walk.js'))
walkP.onLoad({}); walkP.refresh()
walkP.onStart()

// 用假时钟把 60 秒跑完，看每秒真实开销
const realNow = Date.now
let fake = realNow()
Date.now = () => fake
const beforeBytes = walkP.__setDataBytes
const beforeCount = walkP.__setDataCount
const t0 = process.hrtime.bigint()
for (let i = 0; i < 60; i++) { fake += 1000; walkP.refresh(true) }
const perTickUs = Number(process.hrtime.bigint() - t0) / 1000 / 60
Date.now = realNow

const tickCount = walkP.__setDataCount - beforeCount
const perTickBytes = tickCount ? (walkP.__setDataBytes - beforeBytes) / tickCount : 0
console.log('  每秒 tick      耗时 ' + perTickUs.toFixed(1) + ' µs · setData ' + perTickBytes.toFixed(0) + ' 字节 · 60 秒共 ' + tickCount + ' 次')
console.log('  计时结果       ' + walkP.data.elapsedText + ' / ' + walkP.data.durationText)

/* ---------- 5. 照片文件堆积 ---------- */
console.log('\n=== 5. 照片文件（重拍是否覆盖）===')
const before5 = files.length
walkP.data.spotId = 'lotr-13'
walkP.persistPhoto('/tmp/a.jpg')
walkP.persistPhoto('/tmp/b.jpg')
walkP.persistPhoto('/tmp/c.jpg')
const after5 = files.length
console.log('  连拍 3 次后文件数 ' + (after5 - before5) + ' 个 -> ' + files.slice(before5).map(f => path.basename(f)).join(', '))
console.log('  ' + (after5 - before5 === 1 ? '✅ 固定文件名，重拍覆盖，不会堆积' : '❌ 仍在堆积'))

/* ---------- 6. 定时器收尾 ---------- */
walkP.onUnload()
console.log('\n=== 6. 定时器 ===')
console.log('  walk 页 onUnload 后残留定时器：' + timers.length + ' 个')

console.log('\n审计完成。')
process.exit(0)

