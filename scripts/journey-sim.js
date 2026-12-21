#!/usr/bin/env node
// 旅程引擎仿真：不依赖微信环境，直接在 Node 里跑完 30 天，验证核心规则
//   node scripts/journey-sim.js
const path = require('path')
const journey = require(path.resolve(__dirname, '..', 'miniprogram', 'journey', 'index.js'))

let failed = 0
function ok(cond, msg, extra) {
  if (cond) console.log('  ✅ ' + msg + (extra ? '  ' + extra : ''))
  else { failed++; console.log('  ❌ ' + msg + (extra ? '  ' + extra : '')) }
}
function section(t) { console.log('\n=== ' + t + ' ===') }

const DAY = 24 * 3600 * 1000
const base = new Date('2026-12-08T08:00:00+08:00').getTime()

/* ---------------- 1. 步数 -> 天数 ---------------- */
section('1. 一万步一个节点：阈值与不可跳关')
ok(journey.previewAt(0).day === 1, '0 步 = 第 1 天（起点）')
ok(journey.previewAt(9999).day === 1, '9,999 步仍是第 1 天')
ok(journey.previewAt(10000).day === 2, '10,000 步 = 第 2 天')
ok(journey.previewAt(290000).day === 30, '290,000 步 = 第 30 天')
const done = journey.previewAt(300000)
ok(done.completed === true && done.journeyPercent === 100, '300,000 步 = 旅程完成')
let skip = false
for (let s = 0; s <= 300000; s += 137) {
  if (journey.previewAt(s).day !== Math.min(30, Math.floor(s / 10000) + 1)) { skip = true; break }
}
ok(!skip, '任意步数都无法跳过中间节点')

/* ---------------- 2. 30 天仿真 ---------------- */
section('2. 30 天仿真：每天同步一次，节点按顺序解锁')
journey.resetAll(base)

const days = []
let prevDay = 1
let monotonic = true
for (let d = 1; d <= 30; d++) {
  const now = base + (d - 1) * DAY
  const steps = 7000 + ((d * 1373) % 6000)
  const r = journey.syncSteps(steps, { now: now })
  if (r.progress.day < prevDay) monotonic = false
  prevDay = r.progress.day
  days.push({ d: d, steps: steps, credit: r.credited, total: r.progress.steps, day: r.progress.day, pct: r.progress.journeyPercent })
}
ok(monotonic, '天数单调不减')
console.log('  日 | 真实步数 | 计入 | 累计 | 天数 | 进度')
days.forEach(function (r, i) {
  if (i < 4 || i >= 28) console.log(`  ${String(r.d).padStart(2)} | ${String(r.steps).padStart(8)} | ${String(r.credit).padStart(6)} | ${String(r.total).padStart(6)} | ${String(r.day).padStart(4)} | ${r.pct}%`)
  if (i === 3) console.log('  ...')
})
const nodeLogs = journey.getLog({ type: 'node' })
ok(nodeLogs.length === 30, '节点剧情日志 30 条', '共 ' + journey.logCount() + ' 条日志')
ok(!!nodeLogs[0].text && nodeLogs[0].text.length > 40, '剧情正文来自文档', '「' + nodeLogs[0].title + '」')

/* ---------------- 3. 支线任务 ---------------- */
section('3. 支线任务 -> 拍照打卡 -> 队友/装备')
const bayLoc = { latitude: 22.479, longitude: 113.945, accuracy: 12 }
const noSteps = journey.completeTask('ds-q1', { now: base + DAY * 2, stepsToday: 1000, photoPath: '/tmp/x.jpg', location: bayLoc })
ok(noSteps.ok === false, '步数不够 -> 拒绝', noSteps.reason)

const noPhoto = journey.completeTask('ds-q1', {
  now: new Date('2026-12-10T10:00:00+08:00').getTime(),
  stepsToday: 9000,
  photoPath: '',
  location: bayLoc
})
ok(noPhoto.ok === false, '没拍照 -> 拒绝（与时段无关）', noPhoto.reason)

const okTask = journey.completeTask('ds-q1', {
  now: new Date('2026-12-10T10:00:00+08:00').getTime(),
  stepsToday: 9000,
  photoPath: '/tmp/x.jpg',
  location: bayLoc
})
ok(okTask.ok === true, '上午 10 点也能完成（不限时段）', (okTask.rewards || []).join(' / '))

ok(!journey.snapshot(base).companions['c-fragile'], '拍照不直接送队友')
journey.reconcileBoard({'i-odradek':{world:'death_stranding',stage:3,total:3},'c-fragile':{world:'death_stranding',stage:4,total:4}})
const snapAfter = journey.snapshot(new Date('2026-12-10T18:10:00+08:00').getTime())
ok(Math.abs(snapAfter.speed.percent - 0.09) < 1e-9, '队友芙拉吉尔 +6% + 装备 +3% = 9%', '倍增 ' + snapAfter.speed.multiplier)
ok(!!snapAfter.companions['c-fragile'], '队友到账', Object.keys(snapAfter.companions).join(','))

const dup = journey.completeTask('ds-q1', {
  now: new Date('2026-12-10T18:20:00+08:00').getTime(),
  stepsToday: 9000,
  photoPath: '/tmp/x.jpg',
  location: bayLoc
})
ok(dup.ok === false, '一次性任务不可重复领奖', dup.reason)

/* ---------------- 4. 三个任务互相独立 ---------------- */
section('4. 三部作品 = 三个独立任务：进度互不影响，走完才能换')
journey.resetAll(base)

const sel1 = journey.selectJourney('lotr', base)
ok(sel1.ok === true, '选择《魔戒》开始')
journey.syncSteps(45000, { now: base })
ok(journey.snapshot(base).progress.day === 5, '《魔戒》推进到第 5 天')

const blocked = journey.selectJourney('xiyouji', base)
ok(blocked.ok === false, '《魔戒》没走完时不能开新任务', blocked.reason)

const list1 = journey.listJourneys(journey._store.loadState())
ok(list1.length === 3, '任务列表 3 个')
const lotr1 = list1.filter(function (x) { return x.id === 'lotr' })[0]
const xyj1 = list1.filter(function (x) { return x.id === 'xiyouji' })[0]
const ds1 = list1.filter(function (x) { return x.id === 'death_stranding' })[0]
ok(lotr1.status === 'active' && lotr1.day === 5, '《魔戒》= 进行中 · 第 5 天')
ok(xyj1.status === 'idle' && xyj1.creditSteps === 0, '《西游记》= 未开始 · 0 步（互不影响）')
ok(ds1.status === 'idle', '《死亡搁浅》= 未开始')

journey.syncSteps(300000, { now: base + DAY })
const afterDone = journey.snapshot(base + DAY)
ok(afterDone.completed === true, '走满 30 万步 -> 任务完成')
ok(!!afterDone.completedAt, '完成时间已记录')

const sel2 = journey.selectJourney('xiyouji', base + DAY)
ok(sel2.ok === true, '完成后可以选择下一个任务')
const xyjSnap = journey.snapshot(base + DAY)
ok(xyjSnap.progress.day === 1 && xyjSnap.progress.steps === 0, '《西游记》从第 1 天开始（独立进度）')

const list2 = journey.listJourneys(journey._store.loadState())
const lotr2 = list2.filter(function (x) { return x.id === 'lotr' })[0]
ok(lotr2.status === 'done' && lotr2.day === 30, '《魔戒》保持已完成 · 第 30 天', '累计 ' + lotr2.creditSteps)

/* ---------------- 5. 重新挑战 ---------------- */
section('5. 重新挑战只清一个任务')
const rs = journey.restartJourney('lotr', base + DAY)
ok(rs.ok === true, '重开《魔戒》')
journey.selectJourney('lotr', base + DAY)
const lotr3 = journey.snapshot(base + DAY)
ok(lotr3.progress.day === 1 && lotr3.creditSteps === 0, '《魔戒》归零')
ok(Object.keys(lotr3.items).length === 0 && Object.keys(lotr3.companions).length === 0, '物品/队友一并清空')

/* ---------------- 6. 加成上限 ---------------- */
section('6. 加成叠加封顶 50%')
const C = journey.C
const hard = {
  buffs: [
    { id: 'a', kind: 'speed', percent: 0.3, expiresAt: Date.now() + 1e9 },
    { id: 'b', kind: 'speed', percent: 0.3, expiresAt: Date.now() + 1e9 }
  ],
  companions: {},
  benched: {}
}
const sp = journey._engine.speedPercent(hard, Date.now())
ok(sp.percent === C.MAX_SPEED_PERCENT && sp.capped === true, '叠到 60% 被压到 50%', 'sources=' + sp.sources.length)

const benched = {
  buffs: [],
  companions: { sam: { id: 'sam', name: '山姆', bonusPercent: 0.2 } },
  benched: { sam: true }
}
ok(journey._engine.speedPercent(benched, Date.now()).percent === 0, '队友下场后不提供加成')

/* ---------------- 7. v1 -> v2 迁移 ---------------- */
section('7. 旧数据（v1 单旅程）自动迁移')
const v1 = {
  version: 1,
  themeId: 'xiyouji',
  startedAt: base,
  day: 3,
  creditSteps: 21000,
  rawSteps: 21000,
  daily: { date: '2026-12-08', raw: 21000, credit: 21000 },
  buffs: [],
  items: { 'i-camera': 1 },
  companions: {},
  benched: {},
  landmarks: {},
  tasks: {},
  stats: { syncedDays: 1, lastDate: '2026-12-08', lastSyncAt: base }
}
journey._store.saveState(v1)
const migrated = journey.snapshot(base)
ok(migrated.themeId === 'xiyouji' && migrated.progress.day === 3, '迁移后仍停在《西游记》第 3 天')
ok(!!migrated.items['i-camera'], '旧物品保留')
const root = journey._store.loadState()
ok(root.version === 2 && Object.keys(root.journeys).length === 3, '根状态升到 v2，三条旅程就位')

console.log('\n' + (failed === 0 ? '全部通过 ✅' : failed + ' 项失败 ❌'))
process.exit(failed === 0 ? 0 : 1)



