#!/usr/bin/env node
// 幻化系统：3/6/9 阶梯解锁 / 装备 / 令牌 / 跨 IP 通用
//   node scripts/cosmetic-sim.js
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

const S = require(path.join(ROOT, 'journey', 'spectrum.js'))
const cc = require(path.join(ROOT, 'journey', 'color-challenge.js'))
const cs = require(path.join(ROOT, 'journey', 'cosmetics.js'))

const T = new Date('2026-12-10T10:00:00+08:00').getTime()
let photoIndex = 0
const add = n => { for (let i = 0; i < n; i++) cc.addPhoto({ path: '/tmp/x' + i + '.jpg', lum: 120 }, T + Math.floor(photoIndex++ / 3) * 86400000) }

console.log('=== 1. 外观库规模 ===')
ok(cs.WEATHER_FILTERS.length === 6, '6 种天气滤镜', cs.WEATHER_FILTERS.map(w => w.name).join('/'))
ok(cs.CLOAKS.length === 12, '12 件主角斗篷（一色一件）')
ok(cs.COMPANION_SKINS.length === 12, '12 件同伴皮肤')
ok(cs.CLOAKS.every(c => S.byId(c.colorId)), '每件斗篷都绑定一个色系')
ok(cs.WEATHER_FILTERS.every(w => w.id === 'clear' || w.particle), '每种滤镜都有粒子类型')

console.log('\n=== 2. 集 3 张 -> 解锁斗篷 ===')
cc.resetAll(); cs.resetAll()
add(2)
let r = cs.sync(T)
ok(r.justUnlocked.length === 0, '2 张还什么都不给')
add(1)   // 第 3 张
r = cs.sync(T)
ok(r.justUnlocked.length === 1 && r.justUnlocked[0].kind === 'cloak', '3 张解锁斗篷', r.justUnlocked[0] && r.justUnlocked[0].item.name)
ok(r.tokensGained === 0, '3 张不给令牌')

console.log('\n=== 3. 集 6 张 -> 解锁滤镜 + 1 令牌 ===')
add(3)
r = cs.sync(T)
const kinds6 = r.justUnlocked.map(x => x.kind)
ok(kinds6.indexOf('weather') >= 0, '6 张解锁天气滤镜', r.justUnlocked.map(x => x.item.name).join(','))
ok(r.tokensGained === 1, '6 张给 1 枚令牌')
ok(cs.tokens() === 1, '令牌数 1', cs.tokens())

console.log('\n=== 4. 集 9 张 -> 解锁同伴皮肤 + 1 令牌 ===')
add(3)
r = cs.sync(T)
const kinds9 = r.justUnlocked.map(x => x.kind)
ok(kinds9.indexOf('companion') >= 0, '9 张解锁同伴皮肤', r.justUnlocked.map(x => x.item.name).join(','))
ok(r.tokensGained === 1, '9 张再给 1 枚')
ok(cs.tokens() === 2, '令牌累计 2', cs.tokens())

console.log('\n=== 5. 幂等：重复 sync 不会重复发奖 ===')
const before = cs.tokens()
r = cs.sync(T)
r = cs.sync(T)
ok(r.justUnlocked.length === 0, '没有新的解锁')
ok(cs.tokens() === before, '令牌数不变', cs.tokens())

console.log('\n=== 6. 装备与校验 ===')
let snap = cs.snapshot()
const cloakId = snap.cloak.filter(x => x.unlocked && x.id !== 'cloak-default')[0].id
ok(cs.equip('cloak', cloakId).ok === true, '穿上已解锁的斗篷')
ok(cs.snapshot().equipped.cloak.id === cloakId, '装备状态已更新')
const lockedCloak = snap.cloak.filter(x => !x.unlocked)[0]
ok(cs.equip('cloak', lockedCloak.id).ok === false, '未解锁的斗篷不能穿', cs.equip('cloak', lockedCloak.id).reason)
ok(cs.equip('weather', 'clear').ok === true, '可以切回晴空默认')

console.log('\n=== 7. 令牌消耗 ===')
ok(cs.spendToken('试炼降级').ok === true, '消耗 1 枚')
ok(cs.tokens() === 1, '剩 1 枚', cs.tokens())
cs.spendToken(); cs.spendToken()
ok(cs.spendToken().ok === false, '没令牌时拒绝', cs.spendToken().reason)

console.log('\n=== 8. 跨色系独立 & 跨 IP 通用 ===')
// 换成另一个色系，重新走 3 张
cc.select(5, T)   // 赤红
add(3)
r = cs.sync(T)
ok(r.justUnlocked.length === 1 && r.justUnlocked[0].kind === 'cloak', '赤红 3 张解锁自己的斗篷', r.justUnlocked[0].item.name)
snap = cs.snapshot()
ok(snap.unlockedCount.cloak === 3, '斗篷共解锁 3 件（默认 + 银灰 + 赤红）', snap.unlockedCount.cloak)
ok(snap.unlockedCount.weather >= 1, '滤镜至少 1 种')

console.log('\n=== 9. 页面渲染 ===')
require(path.join(ROOT, 'pages', 'cosmetic', 'cosmetic.js'))
const p = Object.assign({}, pageCfg)
p.data = JSON.parse(JSON.stringify(pageCfg.data))
p.setData = function (patch, cb) { Object.assign(this.data, patch); if (cb) cb() }
p.onShow()
ok(p.data.cos && p.data.cos.weather.length === 6, '滤镜列表 6 项')
ok(p.data.ladder.length === 12, '阶梯进度 12 个色系')
ok(p.data.tab === 'weather', '默认在天气页签')

console.log('\n' + (failed === 0 ? '幻化系统全链路通过 ✅' : failed + ' 项失败 ❌'))
process.exit(failed === 0 ? 0 : 1)
