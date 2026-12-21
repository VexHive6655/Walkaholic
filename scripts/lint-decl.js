#!/usr/bin/env node
// 顶层重复声明检查
// 背景：journey/store.js 里曾把 memoryAdapter 声明了两次。CommonJS 的 node --check
// 不报错，但小程序按模块打包时会直接拒绝（"the name X is defined multiple times"），
// 表现为整个小程序白屏。这里补一道闸。
//   node scripts/lint-decl.js
const path = require('path')
const fs = require('fs')
const ROOT = path.resolve(__dirname, '..', 'miniprogram')
const CLOUD = path.resolve(__dirname, '..', 'cloudfunctions')

let failed = 0

function scan(file) {
  const src = fs.readFileSync(file, 'utf8')
  const lines = src.split(/\r?\n/)
  const seen = {}
  const dup = []

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    // 只看顶格声明（前面没有缩进），排除注释
    if (/^\s/.test(line)) continue
    if (/^\s*\/\//.test(line) || /^\s*\*/.test(line)) continue

    let m = line.match(/^function\s+([A-Za-z_$][\w$]*)\s*\(/)
    if (!m) m = line.match(/^(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=/)
    if (!m) m = line.match(/^class\s+([A-Za-z_$][\w$]*)/)
    if (!m) continue

    const name = m[1]
    if (seen[name] !== undefined) {
      dup.push({ name: name, first: seen[name] + 1, again: i + 1 })
    } else {
      seen[name] = i
    }
  }
  return dup
}

function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name)
    if (e.isDirectory()) { walk(p); continue }
    if (!p.endsWith('.js')) continue
    if (p.indexOf('node_modules') >= 0) continue
    const dup = scan(p)
    if (dup.length) {
      failed++
      for (const d of dup) {
        console.log('  ❌ ' + path.relative(ROOT, p) + ' 顶层重复声明「' + d.name + '」：第 ' + d.first + ' 行 与 第 ' + d.again + ' 行')
      }
    }
  }
}

console.log('=== 顶层重复声明检查 ===')
walk(ROOT)
walk(CLOUD)
if (failed === 0) {
  console.log('  ✅ 没有重复的顶层声明')
} else {
  console.log('\n' + failed + ' 个文件有重复顶层声明（小程序打包会直接失败）')
}
process.exit(failed === 0 ? 0 : 1)
