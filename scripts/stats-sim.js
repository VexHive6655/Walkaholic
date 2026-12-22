#!/usr/bin/env node
// 旅途统计（pages/index）像素手账风改造守卫（参考 walkaholic.md）
//   node scripts/stats-sim.js
// 检查：导航栏配色、设计令牌、羊皮纸卡片/硬边阴影/金色主按钮、无旧白绿圆角风格残留、
//       原有数据绑定与点击事件全部保留。
const path = require('path')
const fs = require('fs')
const ROOT = path.resolve(__dirname, '..', 'miniprogram')
let failed = 0
const ok = (c, m, e) => { console.log((c ? '  ✅ ' : '  ❌ ') + m + (e ? '  ' + e : '')); if (!c) failed++ }
const read = p => fs.readFileSync(path.join(ROOT, p), 'utf8')

const appWxss = read('app.wxss')
const wxss = read('pages/index/index.wxss')
const wxml = read('pages/index/index.wxml')
const js = read('pages/index/index.js')
const json = JSON.parse(read('pages/index/index.json'))

console.log('=== 1. 导航栏与页面底色 ===')
ok(json.navigationBarTitleText === '旅途统计', '标题仍是「旅途统计」')
ok(json.navigationBarBackgroundColor === '#183630' && json.navigationBarTextStyle === 'white', '导航栏深墨绿底 + 白字')
ok(json.backgroundColor === '#183630' && json.backgroundTextStyle === 'light', '窗口底色 #183630，下拉刷新提示为 light')
ok(json.enablePullDownRefresh === true, '保留下拉刷新')

console.log('=== 2. 设计令牌（app.wxss） ===')
const tokens = ['--bg-deep', '--bg-panel', '--bg-shadow', '--paper-bg', '--paper-inner', '--paper-dark',
  '--ink-outline', '--ink-dark', '--ink-muted', '--ink-light', '--ink-light-dim',
  '--accent-gold', '--accent-gold-dark', '--accent-green', '--accent-warn']
const missing = tokens.filter(function (t) { return appWxss.indexOf(t) < 0 })
ok(missing.length === 0, '15 个像素手账令牌已定义', missing.join(','))

console.log('=== 3. 旅途统计页样式（index.wxss） ===')
ok(/\.stats-page\s*\{[^}]*background-color:\s*var\(--bg-deep/.test(wxss), '页面底为墨绿 --bg-deep')
ok(/\.hero-panel\s*\{[^}]*background-color:\s*var\(--bg-panel/.test(wxss) && /\.hero-panel[^}]*box-shadow:\s*6rpx 6rpx 0 var\(--bg-shadow/.test(wxss), 'Hero 区：暗色面板 + 硬边阴影')
ok(/\.pixel-card\s*\{[^}]*background-color:\s*var\(--paper-bg/.test(wxss) && /\.pixel-card[^}]*border:\s*4rpx solid var\(--ink-outline/.test(wxss) && /\.pixel-card[^}]*box-shadow:\s*6rpx 6rpx 0 var\(--bg-shadow/.test(wxss), '羊皮纸卡片：4rpx 深色描边 + 6rpx 硬边阴影')
ok(/\.pixel-card-inner\s*\{[^}]*border:\s*2rpx solid var\(--paper-dark/.test(wxss), '卡片双层手账内框')
ok(/border-radius:\s*999rpx/.test(wxss) === false, '不再使用胶囊圆角')
ok(/border-radius:\s*0;/.test(wxss), '按钮 border-radius:0（直角按键）')
ok(wxss.indexOf('#07c160') < 0 && wxss.indexOf('#eef6ff') < 0 && wxss.indexOf('#fff7e8') < 0, '无旧版亮绿 / 浅蓝 / 淡黄风格残留')
ok(/background:\s*linear-gradient\(180deg, #eef6ff/.test(wxss) === false, '去掉旧的浅色渐变页面底')
ok(/\.stat-row[^}]*border-bottom:\s*2rpx dashed var\(--paper-dark/.test(wxss), '统计行虚线分隔')
ok(/\.stat-value\.warn\s*\{[^}]*var\(--accent-warn/.test(wxss) && /\.stat-value\.accent\s*\{[^}]*var\(--accent-green/.test(wxss), '未推送 = 暗红褐，加成/已推送 = 复古绿')
ok(/\.task-tag\s*\{[^}]*border:\s*2rpx solid var\(--ink-dark/.test(wxss), '长线任务行直角小标签')
ok(/button\.btn\.primary\s*\{[^}]*background-color:\s*var\(--accent-gold/.test(wxss), '主按钮 = 琥珀金直角')
ok(/button\.btn\.ghost\s*\{[^}]*background-color:\s*var\(--bg-panel/.test(wxss), '次按钮 = 暗绿底')
ok(/button\.btn[^}]*width:\s*100% !important/.test(wxss), '按钮 100% 宽 !important（覆盖 button v2 默认 184px）')
ok(/button\.btn\.btn-press\s*\{[^}]*translateY\(4rpx\)/.test(wxss), '按压位移反馈')
ok(/\.demo-bar\s*\{[^}]*background-color:\s*var\(--bg-panel/.test(wxss) && /\.demo-bar[^}]*box-shadow:/.test(wxss), '体验模式条也换成暗底硬边')
ok(/\.tip\s*\{[^}]*border:\s*2rpx dashed var\(--accent-green/.test(wxss), '提示框：虚线边框 + 墨绿底')
ok(/\.card-section-title::before\s*\{[^}]*content:\s*"◆"/.test(wxss), '长线任务标题带 ◆ 分隔')
ok(/\.pixel-progress-track\s*\{[^}]*background-color:\s*var\(--bg-shadow/.test(wxss) && /\.pixel-progress-fill\s*\{[^}]*var\(--accent-gold/.test(wxss), '直角像素进度条：暗槽 + 金色填充')
ok(/\.foot\s*\{[^}]*color:\s*var\(--ink-light-dim/.test(wxss), '页脚弱化米色')

console.log('=== 4. 页面结构（index.wxml） ===')
ok(wxml.indexOf('class="stats-page"') >= 0, '外层 stats-page')
ok(wxml.indexOf('class="hero-panel"') >= 0 && wxml.indexOf('class="pixel-progress-track"') >= 0, 'Hero 区 + 像素进度条')
ok((wxml.match(/class="pixel-card"/g) || []).length === 3, '3 张羊皮纸卡片')
ok(wxml.indexOf('class="card-section-title"') >= 0, '长线任务分组标题')
ok((wxml.match(/class="task-row"/g) || []).length === 5, '5 个长线任务入口')
ok(wxml.indexOf('class="stat-value {{apiOk ? \'accent\' : \'warn\'}}"') >= 0, '网站推送按 apiOk 切换 accent / warn')
ok(wxml.indexOf('🎉') < 0 && wxml.indexOf('◆') >= 0, '去掉彩色 emoji，改用 ◆ 字符')
ok((wxml.match(/hover-class="btn-press"/g) || []).length === 4, '4 个按钮都带按压反馈')
ok((wxml.match(/<button/g) || []).length === 4, '按钮数量仍为 4（1 主 + 3 次）')

console.log('=== 5. 原有绑定与事件全部保留 ===')
const handlers = ['onExitDemo', 'goProfile', 'onSyncTap', 'goGame', 'goMap', 'goLog', 'goColor', 'goTrial', 'goBoard', 'goDaily', 'goSummary']
const lostHandlers = handlers.filter(function (h) { return wxml.indexOf('bindtap="' + h + '"') < 0 })
ok(lostHandlers.length === 0, '11 个点击事件全部保留', lostHandlers.join(','))
const bindings = ['brand', 'tagline', 'todayStepsText', 'dailyGoal', 'percent', 'totalStepsText', 'walkedKmText', 'lapText',
  'lastSyncText', 'apiText', 'apiOk', 'jThemeName', 'jDay', 'jTitle', 'jNextDay', 'jToNextText', 'jSpeedText',
  'colorDone', 'trialDone', 'archiveCount', 'jLogCount', 'syncing', 'syncReady', 'demo', 'tip',
  'userAvatar', 'userName', 'userInitial']
const lostBindings = bindings.filter(function (b) { return wxml.indexOf(b) < 0 })
ok(lostBindings.length === 0, '27 个数据绑定全部保留（0 逻辑改动）', lostBindings.join(','))
const inJs = bindings.filter(function (b) { return js.indexOf(b) < 0 })
ok(inJs.length === 0, '绑定名都能在 index.js 中找到', inJs.join(','))
ok(wxml.indexOf('bindtap="onSyncTap"') >= 0 && wxml.indexOf('立即同步步数') >= 0 && wxml.indexOf('像素旅程 · 主界面') >= 0, '关键文案未变')
ok(wxml.indexOf('我走了多远') >= 0 && wxml.indexOf('旅程日志') >= 0, '次按钮文案保留')

console.log('\n' + (failed === 0 ? '旅途统计像素手账风改造检查通过 ✅' : failed + ' 项失败 ❌'))
process.exit(failed === 0 ? 0 : 1)
