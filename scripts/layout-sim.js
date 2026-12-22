#!/usr/bin/env node
// 主界面（pages/game）与登录欢迎页（pages/welcome）按钮：多机型排列稳健性检查
//   node scripts/layout-sim.js
// 1) 静态守卫：两列 Flex（不用 Grid）、button 标签+类选择器 + !important 覆盖 style:"v2" 默认宽度、
//    底部安全区、欢迎页三个按钮的宽度覆盖。
// 2) 尺寸测算：10 种常见机型宽度下，两列按钮宽度 / 文字是否放得下 / 行分布 / 欢迎页按钮是否同排。
const path = require('path')
const fs = require('fs')
const ROOT = path.resolve(__dirname, '..', 'miniprogram')
let failed = 0
const ok = (c, m, e) => { console.log((c ? '  ✅ ' : '  ❌ ') + m + (e ? '  ' + e : '')); if (!c) failed++ }
const read = p => fs.readFileSync(path.join(ROOT, p), 'utf8')

const gameWxss = read('pages/game/game.wxss')
const gameWxml = read('pages/game/game.wxml')
const welcomeWxss = read('pages/welcome/welcome.wxss')
const welcomeWxml = read('pages/welcome/welcome.wxml')
const appJson = JSON.parse(read('app.json'))

console.log('=== 1. 静态守卫：主界面操作区按钮 ===')
const controlsBlock = (gameWxss.match(/\.controls\s*\{[^}]*\}/) || [''])[0]
ok(/display:\s*flex/.test(controlsBlock) && /flex-wrap:\s*wrap/.test(controlsBlock), '.controls 用 Flex 换行（不依赖 CSS Grid）')
ok(!/display:\s*grid/.test(gameWxss) && !/grid-template-columns/.test(gameWxss), 'game.wxss 不再使用 CSS Grid')
ok(/button\.btn,\s*\n\s*\.btn/.test(gameWxss), '通用按钮用 button.btn + .btn 选择器（压过 button v2 内置样式）')
const halfRule = (gameWxss.match(/\.controls button\.btn,\s*\n\.controls \.btn\s*\{[^}]*\}/) || [''])[0]
ok(/flex:\s*0 0 calc\(50% - 6rpx\)/.test(halfRule), '两列按钮 flex-basis = 50% - 6rpx')
ok(/width:\s*calc\(50% - 6rpx\) !important/.test(halfRule), '两列按钮 width 带 !important（覆盖 style:v2 默认 184px）')
ok(/max-width:\s*calc\(50% - 6rpx\) !important/.test(halfRule), '两列按钮 max-width 带 !important')
const fullRule = (gameWxss.match(/\.controls button\.btn\.full,\s*\n\.controls \.btn\.full\s*\{[^}]*\}/) || [''])[0]
ok(/flex-basis:\s*100%/.test(fullRule) && /width:\s*100% !important/.test(fullRule), '最后一个按钮独占一行（flex-basis:100% + width:100% !important）')
ok(!/nth-child/.test(gameWxss), '不依赖 nth-child 做列宽/间距')
const gameRule = (gameWxss.match(/\.game\s*\{[^}]*\}/) || [''])[0]
ok(/env\(safe-area-inset-bottom\)/.test(gameRule) && /constant\(safe-area-inset-bottom\)/.test(gameRule), 'game 页底部留出安全区（不挡 Home 指示条）')
const walkRule = (gameWxss.match(/\.walk-card button\.btn,\s*\n\.walk-card \.btn\s*\{[^}]*\}/) || [''])[0]
ok(/width:\s*100% !important/.test(walkRule), '待解锁景点卡片按钮宽度 100% !important')

const controlsHtml = (gameWxml.match(/<view class="controls">([\s\S]*?)<\/view>/) || ['', ''])[1]
const ctrlBtns = controlsHtml.match(/<button[\s\S]*?<\/button>/g) || []
ok(ctrlBtns.length === 7, '操作区 7 个按钮', String(ctrlBtns.length))
ok(/class="btn full"/.test(ctrlBtns[ctrlBtns.length - 1] || ''), '第 7 个按钮是 .btn.full（独占一行）')
const labels = ctrlBtns.map(function (b) { return b.replace(/<[^>]+>/g, '').trim() })
ok(labels.every(function (s) { return s.length > 0 }), '7 个按钮都有文字', labels.join(' / '))
const allButtons = gameWxml.match(/<button[\s\S]*?<\/button>/g) || []
ok(allButtons.length === 9, '主界面共 9 个 button（7 操作 + 2 卡片按钮）', String(allButtons.length))

console.log('=== 2. 静态守卫：欢迎页按钮 ===')
ok(/button\.mini-btn\s*\{[^}]*width:\s*auto !important/.test(welcomeWxss), '欢迎页小按钮 width:auto !important（不受默认 184px 影响）')
ok(/button\.avatar-btn\s*\{[^}]*width:\s*104rpx !important/.test(welcomeWxss), '头像按钮固定 104rpx !important')
ok(/button\.enter-btn\s*\{[^}]*width:\s*100% !important/.test(welcomeWxss), '进入旅途按钮 width:100% !important')
ok(/button\.enter-btn\s*\{[^}]*box-sizing:\s*border-box/.test(welcomeWxss), '进入旅途按钮 border-box')
ok(/env\(safe-area-inset-bottom\)/.test(welcomeWxss), '欢迎页底部安全区仍在')
ok(/@media \(max-height: 640px\)[\s\S]*button\.enter-btn\s*\{[^}]*min-height:\s*96rpx/.test(welcomeWxss), '矮屏媒体查询覆盖 button.enter-btn 的 min-height')
const wBtns = (welcomeWxml.match(/<button[\s\S]*?<\/button>/g) || []).length
ok(wBtns === 4, '欢迎页 4 个 button（头像 + 2 小按钮 + 进入旅途）', String(wBtns))

console.log('=== 3. 多机型尺寸测算 ===')
const DEVICES = [
  { name: 'iPhone 5/SE1 320', w: 320, h: 568 },
  { name: 'Android 小屏 360', w: 360, h: 640 },
  { name: 'iPhone 6/7/8/SE2 375', w: 375, h: 667 },
  { name: 'iPhone 12/13/14 390', w: 390, h: 844 },
  { name: 'iPhone 11/XR 414', w: 414, h: 896 },
  { name: 'iPhone 12 Pro Max 428', w: 428, h: 926 },
  { name: 'iPhone 14 Pro Max 430', w: 430, h: 932 },
  { name: 'iPad 竖屏 768', w: 768, h: 1024 },
  { name: 'iPad 横屏 1024', w: 1024, h: 768 },
  { name: 'PC/大屏 1280', w: 1280, h: 800 }
]
function textWidth(str, fontPx) {
  let sum = 0
  for (const ch of str) {
    if (/\s/.test(ch)) sum += 0.30
    else if (ch === '·') sum += 0.50
    else if (/[A-Za-z0-9]/.test(ch)) sum += 0.58
    else sum += 1.0
  }
  return sum * fontPx
}
let widest = { ratio: 0, name: '', label: '' }
let narrowest = { col: Infinity, name: '' }
DEVICES.forEach(function (d) {
  const rpx = d.w / 750
  const font = 22 * rpx
  const colOuter = (d.w - 40 * rpx - 12 * rpx) / 2
  const inner = colOuter - 20 * rpx - 8 * rpx
  const fullInner = d.w - 40 * rpx - 20 * rpx - 8 * rpx
  let fit = true
  labels.forEach(function (t) {
    const tw = textWidth(t, font)
    const isFull = t === labels[labels.length - 1]
    const maxW = isFull ? fullInner : inner
    if (tw > maxW) fit = false
    if (!isFull) {
      const ratio = tw / maxW
      if (ratio > widest.ratio) widest = { ratio: ratio, name: d.name, label: t }
    }
  })
  if (colOuter < narrowest.col) narrowest = { col: colOuter, name: d.name }
  // 行分布：前 6 个 50%-6，最后 1 个 100% → 3 行双列 + 1 行整行
  const rows = '2 / 2 / 2 / 1'
  console.log('  ' + d.name.padEnd(26) + ' 宽 ' + d.w + 'px × ' + d.h + 'px ｜ 单列 ' + colOuter.toFixed(1) +
    'px · 文字可用 ' + inner.toFixed(1) + 'px ｜ 行分布 ' + rows + ' ｜ ' + (fit ? '放得下' : '放不下'))
  if (!fit) failed++
})
ok(widest.ratio < 1, '所有机型文案都放得下（最紧：' + widest.label + ' @ ' + widest.name + '，占可用宽 ' + Math.round(widest.ratio * 100) + '%）')
ok(narrowest.col > 100, '最窄机型两列仍有足够宽度（' + narrowest.name + ' 单列 ' + narrowest.col.toFixed(1) + 'px）')
// 欢迎页：账号区小按钮是否能在同一排放下（按 rpx 计算，与屏宽成比例）
const accountBodyRpx = 750 - 2 * 32 - 2 * 22 - 2 * 3 - 104 - 20
const miniTotalRpx = (5 * 22 + 36 + 4 + 12) + (4 * 22 + 36 + 4 + 12)
ok(miniTotalRpx <= accountBodyRpx, '欢迎页两个小按钮能在账号区同一排放下（' + miniTotalRpx + ' / ' + accountBodyRpx + ' rpx）')
const enterTextRpx = 4 * 42 + 4 * 8 + 48 + 8
ok(enterTextRpx <= 682, '「进入旅途」文字在按钮内放得下（' + enterTextRpx + ' / 682 rpx）')

console.log('=== 4. 关键配置未回退 ===')
ok((appJson.style || '') === 'v2', 'app.json 仍是 style:v2（上面的 !important 覆盖就是为此）')
ok((appJson.pages || [])[0] === 'pages/welcome/welcome', '首页仍是欢迎页')

console.log('\n' + (failed === 0 ? '主界面/欢迎页按钮多机型排列检查通过 ✅' : failed + ' 项失败 ❌'))
process.exit(failed === 0 ? 0 : 1)
