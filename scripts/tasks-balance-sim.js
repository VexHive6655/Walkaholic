#!/usr/bin/env node
// 支线地点配平：南山为中心 / 地点错开 / 深大分期 / 爬山不滥用
//   node scripts/tasks-balance-sim.js
const path = require('path')
const ROOT = path.resolve(__dirname, '..', 'miniprogram')
let failed = 0
const ok = (c, m, e) => { console.log((c ? '  ✅ ' : '  ❌ ') + m + (e ? '  ' + e : '')); if (!c) failed++ }

const mem = {}
global.wx = {
  getStorageSync: k => (mem[k] === undefined ? '' : mem[k]),
  setStorageSync: (k, v) => { mem[k] = v },
  removeStorageSync: k => { delete mem[k] },
  getWindowInfo: () => ({ pixelRatio: 3 }),
  createSelectorQuery: () => { const q = { in: () => q, select: () => q, fields: () => q, exec: cb => cb([]) }; return q },
  showToast() {}, showModal() {}, navigateTo() {}, navigateBack() {},
  getFileSystemManager() { return { saveFile(o) { o.fail && o.fail({}) } } },
  getLocation(o) { o.success({ latitude: 22.5395, longitude: 113.9215, accuracy: 10 }) },
  env: { USER_DATA_PATH: '/tmp' }
}
const journey = require(path.join(ROOT, 'journey', 'index.js'))
const T = require(path.join(ROOT, 'journey', 'tasks.js'))

const DAY = new Date('2026-12-10T10:00:00+08:00').getTime()

console.log('=== 1. 地点复用不超过 2 个世界 ===')
const bySpot = {}
T.TASKS.forEach(t => { bySpot[t.spot] = (bySpot[t.spot] || new Set()).add(t.themeId) })
const over = Object.keys(bySpot).filter(s => bySpot[s].size > 2)
ok(over.length === 0, '没有任何地点被 3 个世界共用', over.join(',') || '最坏 ' + Math.max(...Object.values(bySpot).map(s => s.size)) + ' 个世界')
const shared = Object.keys(bySpot).filter(s => bySpot[s].size === 2)
ok(shared.length <= 2, '共用地点不超过 2 处', shared.join(' / ') || '无')

console.log('\n=== 2. 南山为中心 ===')
const NANSHAN = ['深圳湾', '人才公园', '蛇口', '南头古城', '荔香', '前海', '深圳大学']
let ns = 0
T.TASKS.forEach(t => { if (NANSHAN.some(k => t.spot.indexOf(k) >= 0)) ns++ })
ok(ns / T.TASKS.length >= 0.85, '南山点位占比 ≥ 85%', ns + '/' + T.TASKS.length)

console.log('\n=== 3. 爬山难度克制 ===')
const hard = T.TASKS.filter(t => t.requires.stepsToday >= 6000)
ok(hard.length <= 2, '6000 步以上的高强度任务 ≤ 2 个', hard.map(t => t.title + '(' + t.requires.stepsToday + ')').join(' / '))
const wutong = T.TASKS.filter(t => t.spot.indexOf('梧桐山') >= 0)
ok(wutong.length === 1, '梧桐山全年只出现 1 次', wutong.map(t => t.title).join(','))

console.log('\n=== 4. 深大系列拆点 + 分期 ===')
const szu = T.TASKS.filter(t => t.group === 'szu')
ok(szu.length === 4, '深大系列 4 个点位', szu.map(t => t.subtitle).join(' / '))
const szuThemes = new Set(szu.map(t => t.themeId))
ok(szuThemes.size === 3, '分布在 3 个世界', [...szuThemes].join(','))
ok(new Set(szu.map(t => t.spot)).size === 4, '4 个点位互不重复')

// 同一天只能完成同组一个
journey.resetAll(DAY)
journey.restartJourney('lotr', DAY)
journey.syncSteps(9000, { now: DAY })
const loc = { latitude: 22.532, longitude: 113.936, accuracy: 8 }

const r1 = journey.completeTask('lotr-q2', {
  photoPath: '/tmp/a.jpg', stepsToday: 9000, now: DAY, location: { latitude: 22.532, longitude: 113.936, accuracy: 8 }
})
ok(r1.ok === true, '第一个深大点可以打卡', r1.ok ? r1.rewards.join('/') : r1.reason)

const r2 = journey.completeTask('lotr-q3', {
  photoPath: '/tmp/b.jpg', stepsToday: 9000, now: DAY + 3600000, location: { latitude: 22.529, longitude: 113.932, accuracy: 8 }
})
ok(r2.ok === false, '同一天第二个深大点被拒', r2.reason)

const nextDay = DAY + 86400000
const r3 = journey.completeTask('lotr-q3', {
  photoPath: '/tmp/c.jpg', stepsToday: 9000, now: nextDay, location: { latitude: 22.529, longitude: 113.932, accuracy: 8 }
})
ok(r3.ok === true, '第二天可以打下一个点', r3.ok ? r3.rewards.join('/') : r3.reason)

console.log('\n=== 5. 世界包装（同一地点不同标题）===')
const bayTasks = T.TASKS.filter(t => t.spot.indexOf('深圳湾') >= 0)
ok(bayTasks.length === 2 && bayTasks[0].title !== bayTasks[1].title, '深圳湾在 2 个世界用不同标题', bayTasks.map(t => t.title).join(' / '))
const ntTasks = T.TASKS.filter(t => t.spot.indexOf('南头古城') >= 0)
ok(ntTasks.length === 2 && ntTasks[0].title !== ntTasks[1].title, '南头古城在 2 个世界用不同标题', ntTasks.map(t => t.title).join(' / '))

console.log('\n' + (failed === 0 ? '地点配平全部通过 ✅' : failed + ' 项失败 ❌'))
process.exit(failed === 0 ? 0 : 1)
