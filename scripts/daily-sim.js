#!/usr/bin/env node
// 每日任务：抽取稳定性 / 条件判定 / 奖励发放 / 危机结算
//   node scripts/daily-sim.js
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
const daily = require(path.join(ROOT, 'journey', 'daily.js'))
const cosmetics = require(path.join(ROOT, 'journey', 'cosmetics.js'))

const D1 = new Date('2026-12-14T10:00:00+08:00').getTime()
const D2 = D1 + 86400000

console.log('=== 1. 三个世界的任务库完整 ===')
;['lotr', 'death_stranding', 'xiyouji'].forEach(function (id) {
  const lib = daily.LIB[id]
  ok(lib && lib.positive.length === 6, id + ' 日常任务 6 条', lib ? lib.positive.length : 0)
  ok(lib && Object.keys(lib.intro || {}).length >= 8, id + ' 人物/装备共鸣 ≥ 8 条', lib ? Object.keys(lib.intro).length : 0)
  ok(lib && lib.crisis.length === 5, id + ' 危机事件 5 条', lib ? lib.crisis.length : 0)
})

console.log('\n=== 2. 同一天抽取结果固定 ===')
journey.resetAll(D1)
daily.resetAll()
const base = { themeId: 'lotr', todaySteps: 6000, syncedToday: true, photoToday: true, visited: true, hour: 20, questDone: 1, introDone: 0 }
const a = daily.list(base, D1)
const b = daily.list(base, D1)
ok(a.rows.length === 3, '未解锁任何人物时只有 3 个日常', a.rows.length)
ok(a.rows.map(x => x.id).join() === b.rows.map(x => x.id).join(), '同一天两次抽取一致', a.rows.map(x => x.title).join(' / '))
ok(a.rows.every(x => x.met === true), '条件全满足')

console.log('\n=== 3. 不同日期会换一批 ===')
const c = daily.list(base, D2)
ok(c.rows.map(x => x.id).join() !== a.rows.map(x => x.id).join(), '换天换任务', c.rows.map(x => x.title).join(' / '))

console.log('\n=== 4. 领取奖励会加步数 ===')
journey.resetAll(D1)
daily.resetAll()
const first = daily.list(base, D1).rows[0]
const before = journey.snapshot(D1).creditSteps
const r = daily.complete(first.id, base, D1)
ok(r.ok === true, '领取成功', r.title + ' +' + r.reward)
const after = journey.snapshot(D1).creditSteps
ok(after - before === first.reward, '步数按奖励增加', before + ' -> ' + after)
const again = daily.complete(first.id, base, D1)
ok(again.ok === false && again.reason.indexOf('做过') >= 0, '同一天不能重复领', again.reason)

console.log('\n=== 5. 条件不满足不能领 ===')
daily.resetAll()
const strict = { themeId: 'lotr', todaySteps: 0, syncedToday: false, photoToday: false, visited: false, hour: 10, questDone: 0, introDone: 0 }
const rows2 = daily.list(strict, D1).rows
ok(rows2.every(x => x.met === false), '全都不满足', rows2.map(x => x.condText).join(' / '))
const bad = daily.complete(rows2[0].id, strict, D1)
ok(bad.ok === false && bad.reason.indexOf('还没满足') >= 0, '拒绝领取并说明条件', bad.reason)

console.log('\n=== 6. 已解锁人物才会出现共鸣任务 ===')
journey.resetAll(D1)
daily.resetAll()
journey.restartJourney('lotr', D1)
journey.syncSteps(9000, { now: D1 })
// 在对应世界提交支线，再模拟已完成的委托
journey.completeTask('lotr-q4', { photoPath: '/tmp/a.jpg', stepsToday: 9000, now: D1 })
journey.reconcileBoard({'i-lembas':{world:'lotr',stage:3,total:3},'c-legolas':{world:'lotr',stage:4,total:4}})
// 清掉今天的缓存重新抽
daily.resetAll()
const withComp = daily.list(base, D1)
const introRows = withComp.rows.filter(x => x.kind === 'intro')
ok(introRows.length >= 1, '解锁同伴后出现共鸣任务', introRows.map(x => x.title).join(' / '))
ok(introRows.length <= 2, '最多 2 个', introRows.length)
ok(introRows[0].title.indexOf('莱戈拉斯') >= 0 || introRows[0].title.indexOf('精灵干粮') >= 0, '来自刚解锁的同伴/装备', introRows[0].title)

console.log('\n=== 7. 危机事件：次日未化解要扣步 ===')
journey.resetAll(D1)
daily.resetAll()
// 强行造一个带危机的日子
const st = { version: 1, days: {} }
st.days['2026-12-14'] = {
  date: '2026-12-14', themeId: 'lotr', rolledAt: D1,
  positive: [], intro: [],
  crisis: { id: 'lotr-c1', title: '戒灵的黑影巡视', penalty: 600, cond: { type: 'photo' }, resolved: false, resolvedAt: 0, settled: false, desc: '' },
  rewardTotal: 0
}
mem[daily.KEY] = st
journey.syncSteps(5000, { now: D1 })
const creditBefore = journey.snapshot(D1).creditSteps
const settleRes = daily.settle(base, D2)
ok(settleRes.results.length === 1, '结算了 1 条危机', JSON.stringify(settleRes.results[0]))
ok(settleRes.results[0].deducted === 600, '扣除 600 步', settleRes.results[0].deducted)
const creditAfter = journey.snapshot(D2).creditSteps
ok(creditBefore - creditAfter === 600, '旅程步数确实减少了', creditBefore + ' -> ' + creditAfter)
const settleAgain = daily.settle(base, D2)
ok(settleAgain.results.length === 0, '不会重复扣', settleAgain.results.length)

console.log('\n=== 8. 扣步保底不为负 ===')
journey.resetAll(D1)
daily.resetAll()
const st2 = { version: 1, days: {} }
st2.days['2026-12-14'] = {
  date: '2026-12-14', themeId: 'lotr', rolledAt: D1, positive: [], intro: [],
  crisis: { id: 'lotr-c2', title: '迷雾山脉暴风雪', penalty: 700, cond: { type: 'steps', n: 4500 }, resolved: false, resolvedAt: 0, settled: false, desc: '' },
  rewardTotal: 0
}
mem[daily.KEY] = st2
journey.syncSteps(300, { now: D1 })
daily.settle(base, D2)
const s2 = journey.snapshot(D2)
ok(s2.creditSteps === 0, '只有 300 步时扣完归零', s2.creditSteps)

console.log('\n=== 9. 用令牌驱散危机 ===')
journey.resetAll(D1)
daily.resetAll()
cosmetics.resetAll()
mem[daily.KEY] = JSON.parse(JSON.stringify(st2))
// 造 1 枚令牌
const cs = { version: 1, unlocked: { weather: {}, cloak: {}, companion: {} }, equipped: { weather: 'clear', cloak: 'cloak-default', companion: 'comp-default' }, tokens: 1, granted: {} }
mem[cosmetics.KEY] = cs
const dis = daily.dismissCrisis(base, D1)
ok(dis.ok === true, '令牌驱散成功', '剩余 ' + dis.left)
ok(cosmetics.tokens() === 0, '令牌已消耗')
const dis2 = daily.dismissCrisis(base, D1)
ok(dis2.ok === false, '不能重复驱散', dis2.reason)

console.log('\n=== 10. 页面渲染 ===')
journey.resetAll(D1)
daily.resetAll()
journey.syncSteps(6000, { now: D1 })
require(path.join(ROOT, 'pages', 'daily', 'daily.js'))
const p = Object.assign({}, pageCfg)
p.data = JSON.parse(JSON.stringify(pageCfg.data))
p.setData = function (patch, cb) { Object.assign(this.data, patch); if (cb) cb() }
p.refresh()
ok(p.data.rows.length >= 3, '页面渲染任务列表', p.data.rows.length + ' 条')
ok(p.data.themeName.length > 0, '显示世界名', p.data.themeName)
ok(typeof p.data.tokens === 'number', '显示令牌数', p.data.tokens)

console.log('\n' + (failed === 0 ? '每日任务全链路通过 ✅' : failed + ' 项失败 ❌'))
process.exit(failed === 0 ? 0 : 1)
