#!/usr/bin/env node
// 支线任务自检：拍照打卡（步数 + 时段）→ 解锁同伴 / 装备
// 不校验地理位置：坐标只用于展示和导航
//   node scripts/quest-sim.js
const path = require('path')
const fs = require('fs')
const ROOT = path.resolve(__dirname, '..', 'miniprogram')
let failed = 0
const ok = (c, m, e) => { console.log((c ? '  ✅ ' : '  ❌ ') + m + (e ? '  ' + e : '')); if (!c) failed++ }

/* WXML 配平 */
const TAGS = ['view', 'text', 'block', 'button', 'image']
for (const f of ['pages/quest/quest.wxml', 'pages/game/game.wxml']) {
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

/* wx 桩 */
const mem = {}
let toasts = []
global.wx = {
  getStorageSync: k => (mem[k] === undefined ? '' : mem[k]),
  setStorageSync: (k, v) => { mem[k] = v },
  removeStorageSync: k => { delete mem[k] },
  getWindowInfo: () => ({ pixelRatio: 3 }),
  createSelectorQuery: () => { const q = { in: () => q, select: () => q, fields: () => q, exec: cb => cb([]) }; return q },
  showToast(o) { toasts.push(o.title) },
  showModal(o) { if (o.success) o.success({ confirm: true }) },
  navigateTo() {}, navigateBack() {}, openLocation() {},
  getFileSystemManager() { return { saveFile(o) { o.fail && o.fail({}) } } },
  env: { USER_DATA_PATH: '/tmp' },
  nextTick: fn => fn()
}
global.Page = cfg => { global.__page = cfg }

const journey = require(path.join(ROOT, 'journey', 'index.js'))
const T = require(path.join(ROOT, 'journey', 'tasks.js'))
const base = new Date('2026-12-08T10:00:00+08:00').getTime()

console.log('=== 1. 内容：魔戒 5 个支线，其余各 4 个 ===')
const kinds = {}
for (const theme of ['death_stranding', 'lotr', 'xiyouji']) {
  journey.restartJourney(theme, base)
  journey.syncSteps(6000, { now: base })
  const qs = journey.snapshot(base).quests
  const want = theme === 'lotr' ? 6 : 5
  ok(qs.length === want, theme + ' 有 ' + want + ' 个支线（含 1 个天象支线）', qs.map(q => q.title.replace(/^(拍摄|打卡)：/, '')).join(' / '))
  qs.forEach(q => (q.rewardKinds || []).forEach(k => { kinds[k] = (kinds[k] || 0) + 1 }))
}
ok(kinds.companion === 13, '全游戏 13 个同伴奖励（魔戒 5 + 其余各 4）', 'companion=' + kinds.companion)
ok(kinds.item === 12, '全游戏 12 件装备（每世界 4 件）', 'item=' + kinds.item)
ok(kinds.weather === 3, '全游戏 3 个天象奖励（每世界 1 个常规天象）', 'weather=' + kinds.weather)

console.log('\n=== 2. 坐标只用于展示和导航，不参与校验 ===')
const q4 = T.byId('lotr-q4')
ok(!!q4 && q4.spot.indexOf('南头古城') >= 0, '任务带真实地点名', q4 && q4.subtitle)
ok(!!q4.geo && typeof q4.geo.latitude === 'number', '任务带坐标（供导航）', q4.geo.latitude + ',' + q4.geo.longitude)
ok(q4.requires.geoCheck === false, 'GEO_CHECK 已关闭', String(q4.requires.geoCheck))
ok(T.TASKS.every(t => t.requires.geoCheck === false), '所有支线都不做地点校验')
ok(Math.round(T.distanceM({ latitude: 22.5, longitude: 113.9 }, { latitude: 22.5, longitude: 113.9 })) === 0, '距离函数：同点 = 0')
ok(Math.abs(T.distanceM({ latitude: 22.5, longitude: 113.9 }, { latitude: 23.5, longitude: 113.9 }) - 111195) < 500, '距离函数：1 度纬度 ≈ 111 km')

console.log('\n=== 3. 打卡只看「步数 + 时段 + 照片」 ===')
journey.restartJourney('lotr', base)
journey.syncSteps(6000, { now: base })

let r = journey.completeTask('lotr-q4', { photoPath: '/tmp/b.jpg', stepsToday: 6000, now: base })
ok(r.ok === true, '不带任何定位也能打卡成功', (r.rewards || []).join(' / '))

ok(!journey.snapshot(base).items['i-lembas'], '拍照不直接送装备')
journey.reconcileBoard({'i-lembas':{world:'lotr',stage:3,total:3},'c-legolas':{world:'lotr',stage:4,total:4}})
const s = journey.snapshot(base)
ok(!!s.items['i-lembas'], '装备精灵干粮到账')
ok(!!s.itemMeta['i-lembas'] && s.itemMeta['i-lembas'].percent === 0.04, '装备带常驻加成', JSON.stringify(s.itemMeta['i-lembas']))

journey.restartJourney('lotr', base)
journey.syncSteps(6000, { now: base })
r = journey.completeTask('lotr-q1', { photoPath: '/tmp/a.jpg', stepsToday: 6000, now: base })
ok(r.ok === true, '不设时段：上午也能打卡日落任务', (r.rewards || []).join(' / '))

r = journey.completeTask('lotr-q4', { photoPath: '', stepsToday: 6000, now: base })
ok(r.ok === false && r.reason.indexOf('拍照') >= 0, '没照片 -> 拒绝', r.reason)

journey.restartJourney('lotr', base)
journey.syncSteps(1000, { now: base })
r = journey.completeTask('lotr-q4', { photoPath: '/tmp/b.jpg', stepsToday: 1000, now: base })
ok(r.ok === false && r.reason.indexOf('步') >= 0, '步数不够 -> 拒绝', r.reason)

console.log('\n=== 4. 支线页：按钮状态由步数与时段决定 ===')
journey.restartJourney('lotr', base)
journey.syncSteps(6000, { now: base })
require(path.join(ROOT, 'pages', 'quest', 'quest.js'))
const qp = Object.assign({}, global.__page)
qp.data = JSON.parse(JSON.stringify(global.__page.data))
qp.setData = function (p) { Object.assign(this.data, p) }
qp.onLoad({})
const realNow = Date.now
Date.now = () => base
qp.onShow()
Date.now = realNow

ok(qp.data.quests.length === 6, '列出 6 个任务（魔戒，含天象支线）', qp.data.quests.length)
ok(qp.data.todaySteps === 6000, '今日步数已带入', qp.data.todaySteps)

const item4 = qp.data.quests.filter(q => q.id === 'lotr-q4')[0]
ok(item4 && item4.canShoot === true, '步数/时段都满足 -> 可点', item4 && item4.btnText)
ok(item4 && item4.btnText === '拍照打卡', '按钮文案正确', item4 && item4.btnText)

const item1 = qp.data.quests.filter(q => q.id === 'lotr-q1')[0]
ok(item1 && item1.canShoot === true, '日落任务任何时间都可点', item1 && item1.btnText)

const item5 = qp.data.quests.filter(q => q.id === 'lotr-q5')[0]
ok(item5 && item5.canShoot === false, '梧桐山 8000 步未达 -> 不可点', item5 && item5.btnText)
ok(item5 && item5.stepsLeftText === '2,000', '显示还差多少步', item5 && item5.stepsLeftText)

console.log('\n=== 5. 深大系列仍然每天只能打一个 ===')
journey.restartJourney('lotr', base)
journey.syncSteps(6000, { now: base })
const a = journey.completeTask('lotr-q2', { photoPath: '/tmp/s1.jpg', stepsToday: 6000, now: base })
ok(a.ok === true, '第一个深大点打卡成功', (a.rewards || []).join(' / '))
const b = journey.completeTask('lotr-q3', { photoPath: '/tmp/s2.jpg', stepsToday: 6000, now: base + 3600000 })
ok(b.ok === false, '同一天第二个深大点被拒', b.reason)

console.log('\n=== 6. 天象支线解锁可切换天气 ===')
const W = require(path.join(ROOT, 'journey', 'weather.js'))
W.resetAll()
const day3 = base + 2 * 86400000
journey.restartJourney('lotr', day3)
journey.syncSteps(6000, { now: day3 })
const wr = journey.completeTask('lotr-q6', { photoPath: '/tmp/r.jpg', stepsToday: 6000, now: day3 })
ok(wr.ok === true, '完成天象支线', (wr.rewards || []).join(' / '))
ok(W.isUnlocked('rain') === true, '解锁「细雨」天象')
ok(W.isUnlocked('ash_storm') === false, '特殊天象未解锁（要走委托链）')
W.equip('lotr', 'rain')
ok(W.resolve('lotr', 'leaves').type === 'rain', '装备后生效为 rain')
ok(W.resolve('lotr', 'leaves').name === '细雨', '显示名正确')
W.equip('lotr', '')
ok(W.resolve('lotr', 'leaves').type === 'leaves', '切回本境天象')
ok(wr.rewards.join(' ').indexOf('天象') >= 0, '结算文案包含天象', wr.rewards.join(' / '))

console.log('\n' + (failed === 0 ? '支线打卡全链路通过 ✅' : failed + ' 项失败 ❌'))
process.exit(failed === 0 ? 0 : 1)

