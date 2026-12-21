#!/usr/bin/env node
// 距离地图自检：步数 → 距离 → 12 条长线对照 → 页面渲染
//   node scripts/dist-sim.js
const path = require('path')
const fs = require('fs')
const ROOT = path.resolve(__dirname, '..', 'miniprogram')
let failed = 0
const ok = (c, m, e) => { console.log((c ? '  ✅ ' : '  ❌ ') + m + (e ? '  ' + e : '')); if (!c) failed++ }

/* WXML 配平 */
const TAGS = ['view', 'text', 'block', 'button', 'map', 'scroll-view']
for (const f of ['pages/map/map.wxml', 'pages/index/index.wxml']) {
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
  showToast() {}, showModal() {}, navigateTo() {}, navigateBack() {},
  nextTick: fn => fn()
}
global.Page = cfg => { global.__page = cfg }

const journey = require(path.join(ROOT, 'journey', 'index.js'))
const D = require(path.join(ROOT, 'journey', 'distances.js'))
const base = new Date('2026-12-08T10:00:00+08:00').getTime()

console.log('=== 1. 距离换算与路线表 ===')
ok(Math.abs(D.walkedKm(300000) - 216) < 0.01, '30 万步 = 216 km', D.walkedKm(300000).toFixed(1))
ok(D.ROUTES.length === 12, '12 条对照路线')
ok(D.CATEGORIES.length === 4, '4 个分类')
for (const c of D.CATEGORIES) {
  ok(D.byCategory(c.id).length === 3, '分类「' + c.name + '」3 条', D.byCategory(c.id).map(r => r.km).join(' / ') + ' km')
}
ok(D.ROUTES.every(r => r.points.length >= 4), '每条路线至少 4 个坐标点')

console.log('\n=== 2. 折线取点 ===')
const g318 = D.routeById('g318')
ok(D.pointAt(g318, 0).lat === g318.points[0].lat, '0% 在起点')
ok(D.pointAt(g318, 1).lat === g318.points[g318.points.length - 1].lat, '100% 在终点')
const mid = D.pointAt(g318, 0.5)
ok(mid.lat > 20 && mid.lat < 45 && mid.lng > 90 && mid.lng < 125, '50% 落在中途', mid.lat.toFixed(2) + ',' + mid.lng.toFixed(2))

console.log('\n=== 3. 页面渲染 ===')
journey.resetAll(base)
journey.restartJourney('lotr', base)
journey.syncSteps(300000, { now: base })
require(path.join(ROOT, 'pages', 'map', 'map.js'))
const mp = Object.assign({}, global.__page)
mp.data = JSON.parse(JSON.stringify(global.__page.data))
mp.setData = function (p) { Object.assign(this.data, p) }
mp.onShow()
ok(mp.data.kmText === '216', '页面显示 216 km', mp.data.kmText)
ok(mp.data.stepsText === '300,000', '步数格式化', mp.data.stepsText)
ok(mp.data.lapText === '540', '540 圈跑道', mp.data.lapText)
ok(mp.data.routes.length === 3, '环球分类 3 条路线')
ok(mp.data.routeName === '亚欧大陆桥', '默认选中亚欧大陆桥')
ok(mp.data.percent === 2, '216/10900 ≈ 2%', mp.data.percentText)
ok(mp.data.polyline.length === 2, '已走绿线 + 未走虚线')
ok(mp.data.polyline[0].points.length >= 2 && mp.data.polyline[1].points.length >= 2, '两段折线都有点')
ok(mp.data.polyline[0].points.every(p => typeof p.latitude === 'number' && typeof p.longitude === 'number'), '折线坐标用 latitude/longitude')
ok(mp.data.nearText.indexOf('连云港') >= 0, '文字位置提示', mp.data.nearText)
ok(mp.data.includePoints.length > g318.points.length, '视野点带留白', mp.data.includePoints.length + ' 个')

console.log('\n=== 4. 切换分类与路线 ===')
mp.onPickCat({ currentTarget: { dataset: { id: 'highway' } } })
ok(mp.data.routeName === 'G318 沪聂线', '切到国道 -> G318', mp.data.routeName)
ok(mp.data.percent === 4, '216/5476 ≈ 4%', mp.data.percentText)
mp.onPickCat({ currentTarget: { dataset: { id: 'mountain' } } })
ok(mp.data.routeName === '冈仁波齐转山', '切到登山 -> 冈仁波齐', mp.data.routeName)
ok(mp.data.done === true, '216km > 52km，已走完')
ok(mp.data.times === '4.2', '相当于 4.2 遍', mp.data.times + ' 遍')
ok(mp.data.nearText === '已抵达终点', '走完时提示已抵达终点', mp.data.nearText)

console.log('\n=== 5. 首页同步 ===')
require(path.join(ROOT, 'pages', 'index', 'index.js'))
const ip = Object.assign({}, global.__page)
ip.data = JSON.parse(JSON.stringify(global.__page.data))
ip.setData = function (p) { Object.assign(this.data, p) }
ip.refreshJourney()
ok(ip.data.walkedKmText === '216', '首页已走距离 216', ip.data.walkedKmText)
ok(ip.data.lapText === '540', '首页 540 圈', ip.data.lapText)

console.log('\n' + (failed === 0 ? '距离地图全部通过 ✅' : failed + ' 项失败 ❌'))
process.exit(failed === 0 ? 0 : 1)
