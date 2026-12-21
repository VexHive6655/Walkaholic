#!/usr/bin/env node
// 景点打卡任务自检：计时散步 + 拍照解锁 + 过期补做
//   node scripts/walk-sim.js
const path = require('path')
const fs = require('fs')
const ROOT = path.resolve(__dirname, '..', 'miniprogram')
let failed = 0
const ok = (c, m, e) => { console.log((c ? '  ✅ ' : '  ❌ ') + m + (e ? '  ' + e : '')); if (!c) failed++ }

/* WXML 配平 */
const TAGS = ['view', 'text', 'block', 'button', 'canvas', 'image']
for (const f of ['pages/walk/walk.wxml', 'pages/spots/spots.wxml', 'pages/game/game.wxml']) {
  const src = fs.readFileSync(path.join(ROOT, f), 'utf8')
  let bad = 0
  for (const t of TAGS) {
    const o = (src.match(new RegExp('<' + t + '(?=[\\s>])', 'g')) || []).length
    const s = (src.match(new RegExp('<' + t + '[^>]*/>', 'g')) || []).length
    const c = (src.match(new RegExp('</' + t + '>', 'g')) || []).length
    if (o - s !== c) { bad++; console.log(`  ❌ ${f} ${t}: ${o}/${s}/${c}`) }
  }
  ok(bad === 0, f + ' 配平')
}

const mem = {}
global.wx = {
  getStorageSync: k => (mem[k] === undefined ? '' : mem[k]),
  setStorageSync: (k, v) => { mem[k] = v },
  removeStorageSync: k => { delete mem[k] },
  getWindowInfo: () => ({ pixelRatio: 3 }),
  createSelectorQuery: () => { const q = { in: () => q, select: () => q, fields: () => q, exec: cb => cb([]) }; return q },
  showToast() {}, showModal(o) { if (o.success) o.success({ confirm: true }) }, navigateTo() {}, navigateBack() {},
  getFileSystemManager() { return { saveFile(o) { o.fail && o.fail({}) } } },
  env: { USER_DATA_PATH: '/tmp' }
}
global.Page = cfg => { global.__page = cfg }

const journey = require(path.join(ROOT, 'journey', 'index.js'))
const base = new Date('2026-12-08T10:00:00+08:00').getTime()
const MIN = 60 * 1000

journey.resetAll(base)
journey.restartJourney('lotr', base)
journey.syncSteps(120000, { now: base })

console.log('\n=== 1. 任务配置：每个主题 4 个任务景点 ===')
const perTheme = ['death_stranding', 'lotr', 'xiyouji'].map(id => journey.listSpots(id).filter(s => s.hasTask).length)
ok(perTheme.every(n => n === 4), '三部作品各 4 个任务（第 6/12/18/25 天）', perTheme.join(' / '))
ok(journey.listSpots('lotr')[0].hasTask === false, '第 1 天景点免费解锁（保证开局有背景）')

console.log('\n=== 2. 第 13 天：只自动解锁了第 1 天那个 ===')
let snap = journey.snapshot(base)
ok(snap.progress.day === 13, '推进到第 13 天')
ok(snap.heroCount === 1, '自动解锁 1 个', 'heroCount=' + snap.heroCount)
ok(snap.bg && snap.bg.shape === 'hobbit_holes', '背景 = 袋底洞')

const pend = journey.pendingWalks(base)
ok(pend.length === 4, '待办任务 4 个')
const states = pend.map(p => p.day + ':' + p.state).join(' ')
ok(states === '6:overdue 12:overdue 18:locked 25:locked', '状态：6/12 过期可补做，18/25 未开启', states)

console.log('\n=== 3. 过期任务可以补做（第 6 天的任务在第 13 天做）===')
let r = journey.startWalk('lotr-08', base)
ok(r.ok === true, '开始第 6 天的任务（已过期 7 天）')
journey.attachWalkPhoto('/tmp/shot-0.jpg', base + 9 * MIN)
r = journey.finishWalk({ photoPath: '/tmp/shot-0.jpg' }, base + 9 * MIN)
ok(r.ok === true, '补做完成', r.ok ? r.result.spotName : r.reason)
snap = journey.snapshot(base + 9 * MIN)
ok(snap.heroCount === 2, 'heroCount -> 2')

console.log('\n=== 4. 未开启的任务不能提前做 ===')
r = journey.startWalk('lotr-21', base)
ok(r.ok === false, '第 18 天的任务在第 13 天被拒', r.reason)

console.log('\n=== 5. 计时与提交校验 ===')
r = journey.startWalk('lotr-13', base + 10 * MIN)
ok(r.ok === true, '开始第 12 天的任务')
ok(r.status.elapsedText === '00:00', '计时从 00:00 起')
ok(journey.startWalk('lotr-13', base + 11 * MIN).ok === false, '重复开始被拒')
r = journey.finishWalk({}, base + 15 * MIN)
ok(r.ok === false, '只走 5 分钟 -> 拒绝', r.reason)
r = journey.finishWalk({}, base + 25 * MIN)
ok(r.ok === false, '走满 15 分钟但没拍照 -> 拒绝', r.reason)

journey.attachWalkPhoto('/tmp/shot-1.jpg', base + 26 * MIN)
r = journey.finishWalk({ photoPath: '/tmp/shot-1.jpg' }, base + 26 * MIN)
ok(r.ok === true, '补照片后完成', r.ok ? r.result.spotName : r.reason)
snap = journey.snapshot(base + 26 * MIN)
ok(snap.heroCount === 3, 'heroCount -> 3')
ok(snap.bg && snap.bg.shape === 'argonath', '背景切到阿苟纳斯', snap.bg ? snap.bg.name : '-')
ok(snap.walk.active === false, '计时状态已清空')
const logs = journey.getLog({ type: 'landmark' })
ok(logs[0].meta.by === 'walk', '日志记录打卡解锁', logs[0].title)

console.log('\n=== 6. 时段限制（西游记·五庄观 06:00–09:00）===')
journey.restartJourney('xiyouji', base)
journey.syncSteps(120000, { now: base })
const night = new Date('2026-12-08T20:00:00+08:00').getTime()
journey.startWalk('xyj-08', night)
journey.attachWalkPhoto('/tmp/shot-2.jpg', night + 11 * MIN)
r = journey.finishWalk({ photoPath: '/tmp/shot-2.jpg' }, night + 11 * MIN)
ok(r.ok === true, '20:00 提交 -> 不再限制时段，通过', r.ok ? r.result.spotName : r.reason)

journey.cancelWalk(night + 12 * MIN)
const morning = new Date('2026-12-08T07:00:00+08:00').getTime()
journey.startWalk('xyj-08', morning)
journey.attachWalkPhoto('/tmp/shot-3.jpg', morning + 11 * MIN)
r = journey.finishWalk({ photoPath: '/tmp/shot-3.jpg' }, morning + 11 * MIN)
ok(r.ok === false, '重复提交 -> 没有进行中的任务', r.reason)

console.log('\n=== 7. 放弃 ===')
journey.restartJourney('death_stranding', base)
journey.syncSteps(120000, { now: base })
ok(!journey.startWalk('ds-02', base).ok, '跨旅途共用当天三次打卡额度')
ok(journey.startWalk('ds-02', base + 86400000).ok === true, '开始第 6 天任务')
ok(journey.cancelWalk().ok === true, '主动放弃')
ok(journey.walkStatus(base).active === false, '放弃后没有进行中的任务')

console.log('\n=== 8. 页面联动 ===')
require(path.join(ROOT, 'pages', 'game', 'game.js'))
const gp = Object.assign({}, global.__page)
gp.data = JSON.parse(JSON.stringify(global.__page.data))
gp.setData = function (p) { Object.assign(this.data, p) }
gp.onLoad(); gp.refresh()
ok(gp.data.pendingWalk && gp.data.pendingWalk.id === 'ds-02', '像素页推荐"可补做"的第 6 天任务', gp.data.pendingWalk ? gp.data.pendingWalk.name : '无')
ok(gp.data.walkTag === '可补做', '卡片标签「可补做」', gp.data.walkTag)

require(path.join(ROOT, 'pages', 'walk', 'walk.js'))
const wp = Object.assign({}, global.__page)
wp.data = JSON.parse(JSON.stringify(global.__page.data))
wp.setData = function (p) { Object.assign(this.data, p) }
wp.onLoad({}); wp.refresh()
ok(wp.data.tasks.length === 4, '打卡页列出 4 个任务')
const tags = wp.data.tasks.map(t => t.tagText).join(' ')
ok(tags.indexOf('可补做') >= 0 && tags.indexOf('未开启') >= 0, '列表区分「可补做 / 未开启」', tags)
ok(wp.data.pickLocked === false, '默认选中的任务可开始')

console.log('\n=== 9. 打卡页启动计时 ===')
wp.onStart()
ok(wp.data.active === true, '进入计时态')
ok(wp.data.elapsedText === '00:00' || wp.data.elapsedText === '00:01', '计时器有值 ' + wp.data.elapsedText)

console.log('\n' + (failed === 0 ? '打卡任务全链路通过 ✅' : failed + ' 项失败 ❌'))
process.exit(failed === 0 ? 0 : 1)

