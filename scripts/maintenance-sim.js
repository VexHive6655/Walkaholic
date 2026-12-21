// scripts/maintenance-sim.js —— 维护期全部新能力端到端仿真验收
// 覆盖：
//   1. 旧存档缺失 itemMeta 时的常驻装备加成兜底
//   2. 指定画布主随行（leadCompanion）切换 + 多同伴加成照常叠加 + 休整自动顺延
//   3. 装备展示偏好（equip-view）多部位同时穿戴 + 演示模式隔离
//   4. 2D 12 件装备无报错像素渲染（equip2d）
//   5. 3D 复古像素化体素引擎（voxel3d + voxel-models）：3 主角 + 13 同伴含白龙马 + 12 装备 × 多视角 × 3 动作

const assert = require('node:assert/strict')
const journey = require('../miniprogram/journey/index')
const store = require('../miniprogram/journey/store')
const roster = require('../miniprogram/journey/roster')
const equipView = require('../miniprogram/utils/equip-view')
const equip2d = require('../miniprogram/utils/equip2d')
const voxel3d = require('../miniprogram/utils/voxel3d')
const voxelModels = require('../miniprogram/utils/voxel-models')

function mockCtx() {
  const ops = { rects: 0 }
  return {
    ops: ops,
    fillStyle: '#000',
    fillRect(x, y, w, h) {
      assert.ok(Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(w) && Number.isFinite(h))
      if (w > 0 && h > 0) ops.rects++
    },
    beginPath() {}, moveTo() {}, lineTo() {}, closePath() {}, fill() {}, stroke() {},
    save() {}, restore() {}, translate() {}, scale() {}, clearRect() {},
    createLinearGradient() { return { addColorStop() {} } },
    measureText(s) { return { width: String(s).length * 8 } },
    fillText() {}
  }
}

/* ---------------- 1. 旧档 itemMeta 兜底 ---------------- */
{
  store.setAdapter(store.memoryAdapter())
  const now = Date.UTC(2026, 5, 1, 10, 0, 0)
  journey.snapshot(now)
  const root = store.loadState()
  const j = root.journeys[root.active]
  // 模拟老存档：只有 items['i-odradek'] = 1，没有 itemMeta
  j.items = { 'i-odradek': 1, 'i-exo': 1 }
  j.itemMeta = {}
  store.saveState(root)

  const snap = journey.snapshot(now)
  assert.equal(snap.itemMeta['i-odradek'].name, '奥卓德克扫描仪')
  assert.ok(snap.itemMeta['i-odradek'].percent > 0, '旧档 i-odradek 应兜底恢复加成比例')
  assert.ok(snap.itemMeta['i-exo'].percent > 0, '旧档 i-exo 应兜底恢复加成比例')
  assert.ok(snap.speed.percent >= 0.07, '两件旧档装备常驻加成应计入 speed.percent，实际=' + snap.speed.percent)
  console.log('[pass] 1. legacy itemMeta fallback:', Math.round(snap.speed.percent * 100) + '%')
}

/* ---------------- 2. 指定画布主随行 leadCompanion ---------------- */
{
  store.setAdapter(store.memoryAdapter())
  const now = Date.UTC(2026, 5, 1, 10, 0, 0)
  journey.snapshot(now)
  const root = store.loadState()
  const j = root.journeys[root.active]
  j.companions = {
    'c-fragile': { id: 'c-fragile', name: '芙拉吉尔', bonusPercent: 0.05 },
    'c-deadman': { id: 'c-deadman', name: '亡人', bonusPercent: 0.06 },
    'c-mama': { id: 'c-mama', name: '玛玛', bonusPercent: 0.05 }
  }
  j.benched = {}
  store.saveState(root)

  let snap = journey.snapshot(now)
  assert.equal(snap.leadCompanion, 'c-fragile', '默认首位上场伙伴为画布主随行')
  const baseSpeed = Math.round(snap.speed.percent * 100)
  assert.equal(baseSpeed, 16, '3 位上场同伴加成叠加为 16%')

  // 切换主随行到玛玛：所有 3 位伙伴依然上场，总加成不变！
  const r1 = journey.setLeadCompanion('c-mama', now)
  assert.equal(r1.ok, true)
  snap = r1.snapshot
  assert.equal(snap.leadCompanion, 'c-mama', '画布主随行应切换到 c-mama')
  assert.equal(Math.round(snap.speed.percent * 100), baseSpeed, '切换主随行不得影响总加成')

  // 把当前主随行休整：自动顺延给首位剩余上场伙伴
  const r2 = journey.setCompanionActive('c-mama', false, now)
  assert.equal(r2.ok, true)
  assert.equal(r2.snapshot.leadCompanion, 'c-fragile', '主随行休整后应自动顺延至 c-fragile')
  assert.equal(Math.round(r2.snapshot.speed.percent * 100), 11, '休整玛玛后剩余 2 位加成为 11%')

  // 对休整中的同伴直接设为画布主随行：自动上场并成为主随行
  const r3 = journey.setLeadCompanion('c-mama', now)
  assert.equal(r3.snapshot.leadCompanion, 'c-mama')
  assert.equal(Math.round(r3.snapshot.speed.percent * 100), 16, '直接设休整同伴为主随行应同时恢复上场')
  console.log('[pass] 2. leadCompanion switching + stacked bonuses')
}

/* ---------------- 3. equip-view 多部位展示与 demo 隔离 ---------------- */
{
  equipView.setDemo(true)
  assert.equal(equipView.isShown('i-odradek'), true)
  assert.equal(equipView.toggleShown('i-odradek'), false)
  assert.equal(equipView.isShown('i-odradek'), false)
  const vis = equipView.visibleMap({ 'i-odradek': 1, 'i-exo': 1, 'i-ladder': 1, 'i-carrier': 1 })
  assert.equal(!!vis['i-odradek'], false)
  assert.equal(!!vis['i-exo'], true)
  assert.equal(!!vis['i-ladder'], true)
  assert.equal(!!vis['i-carrier'], true)
  equipView.setDemo(false)
  assert.equal(equipView.isShown('i-odradek'), true, '退出 demo 不应污染真实配置')
  console.log('[pass] 3. equip-view toggle & demo isolation')
}

/* ---------------- 4. equip2d 全部 12 件装备 2D 渲染 ---------------- */
{
  const worlds = {
    death_stranding: { 'i-odradek': 1, 'i-exo': 1, 'i-ladder': 1, 'i-carrier': 1 },
    lotr: { 'i-cloak': 1, 'i-elvenring': 1, 'i-phial': 1, 'i-lembas': 1 },
    xiyouji: { 'i-staff': 1, 'i-rake': 1, 'i-spade': 1, 'i-fan': 1 }
  }
  for (const [w, items] of Object.entries(worlds)) {
    const ctx = mockCtx()
    equip2d.drawUnder(ctx, w, items, 140, 180, 2, { dy: -1, moving: true, f: 3 }, 1200, { night: true })
    equip2d.drawOver(ctx, w, items, 140, 180, 2, { dy: -1, moving: true, f: 3 }, 1200, { night: true })
    assert.ok(ctx.ops.rects > 20, w + ' 2D 装备渲染像素块过少: ' + ctx.ops.rects)
  }
  console.log('[pass] 4. equip2d 12-item simultaneous 2D render')
}

/* ---------------- 5. voxel3d + voxel-models 全角色全装备多视角渲染 ---------------- */
{
  const r = voxel3d.createRenderer(104, 88)
  const worlds = ['death_stranding', 'lotr', 'xiyouji']
  let combos = 0
  for (const w of worlds) {
    const data = roster.build(w)
    const allItems = {}
    data.items.forEach(it => { allItems[it.id] = 1 })
    const chars = ['main', ...data.companions.map(c => c.id)]
    for (const cid of chars) {
      for (const act of ['idle', 'walk', 'wave']) {
        for (const yaw of [0, 0.5, 1.57, 3.14]) {
          const ctx = mockCtx()
          voxelModels.drawModel(r, {
            world: w,
            charId: cid,
            items: allItems,
            action: act,
            ms: 900,
            yaw: yaw,
            pitch: 0.22,
            zoom: 1.0,
            turntable: true
          })
          const st = r.stats()
          r.flush(ctx, 355, 280, { outline: true })
          assert.ok(st.modelPx > 250, `${w}/${cid}/${act}/yaw=${yaw} 像素过少: ${st.modelPx}`)
          assert.ok(ctx.ops.rects > 80, `${w}/${cid} RLE 绘制过少: ${ctx.ops.rects}`)
          combos++
        }
      }
    }
  }
  console.log('[pass] 5. voxel3d + voxel-models verified ' + combos + ' character×action×angle frames (16 chars + 12 equips)')
}

console.log('\nALL maintenance-sim checks passed!')
