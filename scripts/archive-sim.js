#!/usr/bin/env node
// 世界总结：四大维度 / 历程卷轴 / 亮点回看 / 归档幂等
//   node scripts/archive-sim.js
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
  showToast() {}, showModal(o) { if (o.success) o.success({ confirm: true }) },
  navigateTo() {}, navigateBack() {},
  getFileSystemManager() { return { saveFile(o) { o.fail && o.fail({}) } } },
  env: { USER_DATA_PATH: '/tmp' }
}
let pageCfg = null
global.Page = cfg => { pageCfg = cfg }

const journey = require(path.join(ROOT, 'journey', 'index.js'))
const archive = require(path.join(ROOT, 'journey', 'archive.js'))
const cc = require(path.join(ROOT, 'journey', 'color-challenge.js'))

const D0 = new Date('2026-11-01T09:00:00+08:00').getTime()
const DAY = 86400000

console.log('=== 1. 走完一个世界（30 天 / 30 万步）===')
journey.resetAll(D0)
archive.resetAll()
cc.resetAll()
journey.restartJourney('lotr', D0)

// 每天 1 万步（日计入上限 1 万），第 15 天走到 2 万（计入仍封顶）
for (let i = 0; i < 30; i++) {
  journey.syncSteps(i === 14 ? 20000 : 10000, { now: D0 + i * DAY })
}
let s = journey.snapshot(D0 + 29 * DAY)
ok(s.completed === true, '第 30 天完成', '进度 ' + s.progress.journeyPercent + '%')
ok(s.creditSteps === 310000, '累计 310,000 步（29 天 1 万 + 1 天 2 万）', s.creditSteps)

console.log('\n=== 2. 做点支线和色彩，让总结有内容 ===')
// 支线：南头古城（lotr-q4）
const rq = journey.completeTask('lotr-q4', {
  photoPath: '/tmp/quest-lotr-q4.jpg', stepsToday: 9500, now: D0 + 20 * DAY,
  location: { latitude: 22.5395, longitude: 113.9215, accuracy: 10 }
})
ok(rq.ok === true, '完成支线：南头古城', rq.ok ? rq.rewards.join(' / ') : rq.reason)

// 色彩：银灰 9 张
for (let i = 0; i < 9; i++) cc.addPhoto({ path: '/tmp/color' + i + '.jpg', lum: 120 }, D0 + (19 + Math.floor(i / 3)) * DAY)

console.log('\n=== 3. 冻结总结 ===')
const fr = archive.freeze('lotr', D0 + 30 * DAY)
ok(fr.ok === true, '生成成功', fr.ok ? '' : fr.reason)
const rec = fr.record

ok(rec.themeName === '魔戒', '世界名正确', rec.themeName)
ok(rec.days === 30, '天数 30', rec.days)
ok(rec.steps.total === 310000, '累计步数 310,000', rec.steps.total)
ok(rec.steps.distanceKm > 0, '折合距离已算', rec.steps.distanceKm + ' km')
ok(rec.steps.avgDaily === Math.round(310000 / 30), '平均日步数 = 总步数 / 天数', rec.steps.avgDaily)
ok(rec.steps.best.credit === 20000, '单日最高 20,000', rec.steps.best.credit)
ok(rec.timeline.length === 30, '按日流水 30 条', rec.timeline.length)

console.log('\n=== 4. 任务完成记录 ===')
ok(rec.quests.done === 1 && rec.quests.total === 6, '支线 1/6', rec.quests.done + '/' + rec.quests.total)
ok(rec.quests.list[0].title.indexOf('刚铎旧墙') >= 0, '记录了具体任务', rec.quests.list[0].title)
ok(rec.quests.list[0].rewards.join('、') === '拍照纪念章', '新支线仅记录纪念章', rec.quests.list[0].rewards.join('、'))
ok(rec.color.colorsDone >= 1, '色彩点亮记录', rec.color.colorsDone + ' 色')
ok(rec.color.shots === 9, '色彩照片 9 张', rec.color.shots)

console.log('\n=== 5. 景点与照片 ===')
ok(rec.landmarks.done > 0, '有解锁的景点', rec.landmarks.done + ' 个')
ok(rec.landmarks.list[0].name.length > 0 && rec.landmarks.list[0].at > 0, '景点带首次抵达时间', rec.landmarks.list[0].name + ' · ' + rec.landmarks.list[0].dateText)
ok(rec.photos.length >= 10, '照片精选含色彩 + 打卡照', rec.photos.length + ' 张')
ok(rec.photos.some(p => p.kind === 'color') && rec.photos.some(p => p.kind === 'quest'), '两类照片都在')

console.log('\n=== 6. 亮点与卷轴 ===')
ok(rec.highlights.length >= 4, '亮点至少 4 个', rec.highlights.length + ' 个')
ok(rec.highlights[0].kind === 'start', '第一个亮点是出发')
ok(rec.highlights[rec.highlights.length - 1].kind === 'end', '最后一个亮点是完成')
const kinds = rec.highlights.map(h => h.kind)
ok(kinds.indexOf('quest') >= 0, '有支线亮点')
ok(kinds.indexOf('landmark') >= 0, '有景点亮点')
ok(kinds.indexOf('color') >= 0, '有色彩满格亮点')

console.log('\n=== 7. 归档幂等 / 多世界并存 ===')
const before = archive.list().length
archive.ensureAll(D0 + 31 * DAY)
archive.ensureAll(D0 + 32 * DAY)
ok(archive.list().length === before, '重复 ensureAll 不产生重复档案', archive.list().length + ' 份')
ok(!!archive.get('lotr'), '能按世界取回')
ok(archive.get('xiyouji') === null, '没走过的世界没有档案')

journey.restartJourney('xiyouji', D0 + 33 * DAY)
for (let i = 0; i < 30; i++) journey.syncSteps(10000, { now: D0 + 33 * DAY + i * DAY })
archive.ensureAll(D0 + 70 * DAY)
ok(archive.list().length === 2, '两个世界各一份档案', archive.list().length)

console.log('\n=== 8. 页面渲染 ===')
require(path.join(ROOT, 'pages', 'summary', 'summary.js'))
const p = Object.assign({}, pageCfg)
p.data = JSON.parse(JSON.stringify(pageCfg.data))
p.setData = function (patch, cb) { Object.assign(this.data, patch); if (cb) cb() }
p.onShow()
ok(p.data.worlds.length === 2, '页头有两个世界可选', p.data.worlds.length)
ok(!!p.data.rec, '默认展示最新的一份')
ok(p.data.stepsTotalText.length > 0, '步数已格式化', p.data.stepsTotalText)
p.onAnchor({ currentTarget: { dataset: { i: 0 } } })
ok(!!p.data.anchor, '点亮点能打开弹层')

console.log('\n' + (failed === 0 ? '世界总结全链路通过 ✅' : failed + ' 项失败 ❌'))
process.exit(failed === 0 ? 0 : 1)


