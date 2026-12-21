#!/usr/bin/env node
// 端到端模拟：三个任务各走满 30 天，验证「步数 → 节点 → 背景景点解锁 / 背景切换 / 图鉴 / 通关 / 任务链」
//   node scripts/full-run.js
const path = require('path')
const journey = require(path.resolve(__dirname, '..', 'miniprogram', 'journey', 'index.js'))

let failed = 0
const ok = (c, m, e) => { console.log((c ? '  ✅ ' : '  ❌ ') + m + (e ? '  ' + e : '')); if (!c) failed++ }
const DAY = 24 * 3600 * 1000
const base = new Date('2026-12-08T08:00:00+08:00').getTime()

const THEMES = [
  { id: 'death_stranding', name: '死亡搁浅' },
  { id: 'lotr', name: '魔戒' },
  { id: 'xiyouji', name: '西游记' }
]

// 第 d 天的模拟步数：9500 ~ 11999，稍微有起伏
function stepsOf(d) {
  return 9500 + ((d * 733) % 2500)
}

// 走满一个任务，返回过程记录
function runOne(theme, startDay, dayOffset) {
  const rows = []
  let prevHero = -1
  let prevBg = null
  const walks = []

  for (let d = 1; d <= 32; d++) {
    const now = base + (dayOffset + d) * DAY
    const r = journey.syncSteps(stepsOf(d), { now: now })

    // 到天数后如果有"待打卡"的景点，模拟完成计时 + 拍照
    journey.pendingWalks(now).forEach(function (p) {
      if (p.unlocked) return
      const dur = (p.task.durationMin || 0) * 60000
      const photo = '/sim/' + p.id + '.jpg'
      const started = journey.startWalk(p.id, now)
      if (!started.ok) return
      journey.attachWalkPhoto(photo, now)
      const done = journey.finishWalk({ photoPath: photo }, now + dur + 60000)
      if (done.ok) walks.push({ id: p.id, name: p.name, day: p.day, min: p.task.durationMin })
    })

    const snap = journey.snapshot(now)

    if (snap.heroCount !== prevHero || (snap.bg && snap.bg.name !== prevBg)) {
      rows.push({
        d: d,
        day: snap.progress.day,
        total: snap.progress.steps,
        hero: snap.heroCount,
        bg: snap.bg ? snap.bg.name : '（跟随节点）',
        changed: snap.heroCount !== prevHero
      })
      prevHero = snap.heroCount
      prevBg = snap.bg ? snap.bg.name : null
    }
    if (snap.completed) {
      rows.done = { d: d, day: snap.progress.day, total: snap.progress.steps, at: snap.completedAt }
      break
    }
  }
  rows.walks = walks
  return rows
}

/* ---------------- 0. 树的落位（顺手验一下刚修的 bug）---------------- */
console.log('\n=== 0. 丘陵树木落位（不能飘在空中）===')
{
  // 复刻 game.js 的 hillSurfaceY：受光三角 (14,gy)-(60,gy-h+12)-(100,gy)
  const gy = 160, h = 50
  const surface = (dx) => {
    const peakH = h - 12
    const ratio = dx <= 60 ? (dx - 14) / 46 : (100 - dx) / 40
    return gy - Math.round(Math.max(0, Math.min(1, ratio)) * peakH)
  }
  const pts = [28, 60, 92].map(dx => ({ dx, y: surface(dx) }))
  console.log('    ' + pts.map(p => `dx=${p.dx} → y=${p.y}`).join(' | ') + `  （地面 y=${gy}，山脚 ${gy - h}）`)
  ok(pts.every(p => p.y <= gy && p.y >= gy - h), '三棵树都落在坡面上')
  ok(pts[0].y !== pts[1].y && pts[1].y !== pts[2].y, '不同位置高度不同（不是写死山尖）')
}

/* ---------------- 1. 三个任务依次走完 ---------------- */
const summary = []
let offset = 0

for (let t = 0; t < THEMES.length; t++) {
  const theme = THEMES[t]

  if (t === 0) {
    journey.resetAll(base)
    journey.restartJourney(theme.id, base)
  } else {
    const res = journey.selectJourney(theme.id, base + offset * DAY)
    ok(res.ok, `上一个任务完成后可以选《${theme.name}》`, res.ok ? '' : res.reason)
  }

  console.log(`\n=== ${t + 1}. 《${theme.name}》30 天 ===`)
  const rows = runOne(theme, t, offset)

  console.log('    触发日 | 累计步数 | 天数 | 背景景点                         | 已解锁')
  rows.forEach(r => {
    console.log(`    ${String(r.d).padStart(6)} | ${String(r.total).padStart(8)} | ${String(r.day).padStart(4)} | ${(r.bg || '').padEnd(30)} | ${r.hero}/5`)
  })

  const heroes = journey.listSpots(theme.id)
  const snap = journey.snapshot(base + (offset + 33) * DAY)

  ok(rows.filter(r => r.changed).length === 5, '5 个背景景点逐个解锁')
  ok(rows.walks.length === 4, '其中 4 个是打卡任务解锁的', rows.walks.map(w => w.name + ' ' + w.min + 'min').join(' / '))
  ok(snap.heroCount === 5, '最终 5/5 背景景点')
  ok(!!rows.done, '30 天内走完', rows.done ? '第 ' + rows.done.d + ' 天 / 累计 ' + rows.done.total + ' 步' : '')
  ok(!!snap.completedAt, '记录了完成时间')
  ok(snap.spots.length === 25 && snap.spots.filter(s => s.unlocked).length === 5, '图鉴 5/25（只有背景景点带解锁）')
  ok(snap.bg && snap.bg.name === heroes[4].name, '默认背景 = 最后一个解锁的景点')

  // 每个背景景点的解锁时间应等于它配置的 day
  const unlockLog = journey.getLog({ type: 'landmark' }).filter(e => e.meta && e.meta.landmarkId)
  ok(unlockLog.length >= 5, '每个景点解锁都写了日志', '共 ' + unlockLog.length + ' 条')

  summary.push({
    name: theme.name,
    done: rows.done,
    heroes: heroes.map(h => `${h.day}日·${h.name}`)
  })
  offset += 33
}

/* ---------------- 2. 任务链与阻断 ---------------- */
console.log('\n=== 4. 任务链状态 ===')
const all = journey.listJourneys(journey._store.loadState())
all.forEach(j => console.log(`    ${j.name}: ${j.status} · 第 ${j.day}/30 天 · ${j.creditSteps} 步`))
ok(all.filter(j => j.completed).length === 3, '三个任务全部完成')

/* ---------------- 3. 汇总 ---------------- */
console.log('\n=== 5. 汇总 ===')
summary.forEach(s => {
  console.log(`\n  《${s.name}》完成于第 ${s.done.d} 天，累计 ${s.done.total} 步`)
  s.heroes.forEach((h, i) => console.log(`    ${i + 1}. ${h}`))
})

console.log('\n' + (failed === 0 ? '全部通过 ✅ 三个任务的 15 个背景景点都能正常解锁' : failed + ' 项失败 ❌'))
process.exit(failed === 0 ? 0 : 1)
