#!/usr/bin/env node
// 人物图鉴：名单与任务奖励一致 / 锁定状态 / 页面交互
//   node scripts/roster-sim.js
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
  showToast(o) { global.__toast = o && o.title },
  showModal(o) { if (o.success) o.success({ confirm: true }) },
  navigateTo() {}, navigateBack() {},
  getFileSystemManager() { return { saveFile(o) { o.fail && o.fail({}) } } },
  env: { USER_DATA_PATH: '/tmp' }
}
let pageCfg = null
global.Page = cfg => { pageCfg = cfg }

const journey = require(path.join(ROOT, 'journey', 'index.js'))
const roster = require(path.join(ROOT, 'journey', 'roster.js'))
const tasksMod = require(path.join(ROOT, 'journey', 'tasks.js'))
const pixel = require(path.join(ROOT, 'utils', 'pixel.js'))

const D0 = new Date('2026-12-10T10:00:00+08:00').getTime()

console.log('=== 1. 名单与任务奖励完全一致 ===')
let bad = []
;['death_stranding', 'lotr', 'xiyouji'].forEach(function (themeId) {
  const tasks = tasksMod.TASKS.filter(function (t) { return t.themeId === themeId })
  const wantComps = {}
  const wantItems = {}
  tasks.forEach(function (t) {
    ;(t.rewards || []).forEach(function (r) {
      if (r.kind === 'companion') wantComps[r.companion.id] = r.companion.name
      if (r.kind === 'item') wantItems[r.item.id] = r.item.name
    })
  })

  journey.resetAll(D0)
  journey.restartJourney(themeId, D0)
  const snap = journey.snapshot(D0)
  const r = roster.build(themeId, snap)

  Object.keys(wantComps).forEach(function (id) {
    const hit = r.companions.filter(function (c) { return c.id === id })[0]
    if (!hit) { bad.push(themeId + ' 缺同伴 ' + id); return }
    if (hit.name !== wantComps[id]) bad.push(themeId + ' 同伴名不一致 ' + id)
  })
  Object.keys(wantItems).forEach(function (id) {
    const hit = r.items.filter(function (c) { return c.id === id })[0]
    if (!hit) { bad.push(themeId + ' 缺装备 ' + id); return }
    if (hit.name !== wantItems[id]) bad.push(themeId + ' 装备名不一致 ' + id)
  })
})
ok(bad.length === 0, '三个世界的同伴/装备名单与任务奖励一一对应', bad.join('; ') || '13 同伴 + 12 装备')

console.log('\n=== 2. 每个角色都有外观，每个装备都有手持形状 ===')
const missingLook = Object.keys(roster.LOOKS).length
ok(missingLook === 13, '13 个同伴都有外观配置', missingLook + ' 个')
const itemIds = Object.keys(roster.ITEM_LOOK)
ok(itemIds.length === 12, '12 件装备都有手持形状', itemIds.length + ' 个')
const shapes = itemIds.map(function (i) { return roster.ITEM_LOOK[i].shape })
ok(shapes.every(function (s) { return s && s !== 'none' }), '没有缺形状的装备', shapes.join(','))

console.log('\n=== 3. 未解锁时全部锁定 ===')
journey.resetAll(D0)
journey.restartJourney('lotr', D0)
let snap = journey.snapshot(D0)
let r = roster.build('lotr', snap)
ok(r.unlockedCount.companions === 0, '新开局 0 同伴解锁', r.unlockedCount.companions)
ok(r.unlockedCount.items === 0, '新开局 0 装备解锁', r.unlockedCount.items)
ok(r.companions.every(function (c) { return !c.unlocked }), '所有同伴都是锁的')
ok(r.hero.unlocked === true, '主角始终可用')

console.log('\n=== 4. 完成任务后自动解锁 ===')
journey.syncSteps(9000, { now: D0 })
const done = journey.completeTask('lotr-q4', {
  photoPath: '/tmp/q4.jpg', stepsToday: 9000, now: D0,
  location: { latitude: 22.5395, longitude: 113.9215, accuracy: 8 }
})
ok(done.ok === true, '完成南头古城支线', done.ok ? done.rewards.join('/') : done.reason)
journey.reconcileBoard({'i-lembas':{world:'lotr',stage:3,total:3},'c-legolas':{world:'lotr',stage:4,total:4}})
snap = journey.snapshot(D0)
r = roster.build('lotr', snap)
const legolas = r.companions.filter(function (c) { return c.id === 'c-legolas' })[0]
const lembas = r.items.filter(function (i) { return i.id === 'i-lembas' })[0]
ok(legolas.unlocked === true, '莱戈拉斯解锁')
ok(lembas.unlocked === true, '精灵干粮解锁')
ok(r.unlockedCount.companions === 1 && r.unlockedCount.items === 1, '各解锁 1 个')

console.log('\n=== 5. 页面：点未解锁的人 / 装备不会切换 ===')
require(path.join(ROOT, 'pages', 'roster', 'roster.js'))
const p = Object.assign({}, pageCfg)
p.data = JSON.parse(JSON.stringify(pageCfg.data))
p.setData = function (patch, cb) { Object.assign(this.data, patch); if (cb) cb() }
p.frame = 0
p.load()

ok(p.data.selId === 'main', '默认选中主角')
ok(p.data.r.companions.length === 5, '魔戒 5 名同伴都列出', p.data.r.companions.length)
ok(p.data.holding === 'i-lembas', '默认手持已解锁的装备', p.data.holding)

const locked = p.data.r.companions.filter(function (c) { return !c.unlocked })[0]
global.__toast = ''
p.onPick({ currentTarget: { dataset: { id: locked.id } } })
ok(p.data.selId === 'main', '点未解锁同伴 -> 仍是主角', '提示：' + global.__toast)
ok(!!global.__toast, '给了未解锁提示')

p.onPick({ currentTarget: { dataset: { id: 'c-legolas' } } })
ok(p.data.selId === 'c-legolas', '点已解锁同伴 -> 切换成功')

const lockedItem = p.data.r.items.filter(function (i) { return !i.unlocked })[0]
global.__toast = ''
p.onHold({ currentTarget: { dataset: { id: lockedItem.id } } })
ok(p.data.holding === 'i-lembas', '点未解锁装备 -> 手持不变')
ok(!!global.__toast, '提示了获取条件')

console.log('\n=== 6. 手持装备会画到人物手上 ===')
p.onHold({ currentTarget: { dataset: { id: 'i-lembas' } } })
ok(p.data.holding === '', '再点一次 -> 放下（空手）', p.data.holding || '空手')
p.onHold({ currentTarget: { dataset: { id: 'i-lembas' } } })
ok(p.data.holding === 'i-lembas', '再点回来 -> 重新拿在手上')

// 用假 ctx 记录调用，确认画面里真的画了"面包"形状
const calls = []
const fakeCtx = {
  fillStyle: '', font: '', translate() {}, save() {}, restore() {},
  fillRect(x, y, w, h) { calls.push({ x, y, w, h, c: this.fillStyle }) },
  measureText() { return { width: 40 } }, fillText() {}, beginPath() {}, fill() {}
}
const look = Object.assign({}, p.data.sel.look, {
  weapon: roster.ITEM_LOOK['i-lembas'].shape,
  weaponColor: roster.ITEM_LOOK['i-lembas'].color
})
pixel.drawFigure(fakeCtx, { look: look }, 0, 0, 4, { frame: 0 })
const breadColor = roster.ITEM_LOOK['i-lembas'].color
ok(calls.some(function (c) { return c.c === breadColor }), '画面里出现了该装备的颜色块', breadColor)

console.log('\n=== 7. 三个世界都能切换 ===')
ok(roster.all(snap).length === 3, '世界列表 3 个')
const xr = roster.build('xiyouji', journey.snapshot(D0))
ok(xr.hero.short === '唐僧', '西游主角是唐僧', xr.hero.short)
ok(xr.companions.length === 4, '西游 4 名同伴')
ok(roster.build('death_stranding', journey.snapshot(D0)).hero.short === '山姆', '死搁主角是山姆')

console.log('\n' + (failed === 0 ? '人物图鉴全链路通过 ✅' : failed + ' 项失败 ❌'))
process.exit(failed === 0 ? 0 : 1)

