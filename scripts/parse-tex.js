#!/usr/bin/env node
// 把 docs/source/30-landmarks.tex 解析成 miniprogram/journey/data/themes.gen.js
//
// 用法：node scripts/parse-tex.js
// 原则：数据只从文档来，脚本保证字面一致；解析失败直接抛错，不静默产出残缺数据。
const fs = require('fs')
const path = require('path')

const ROOT = path.resolve(__dirname, '..')
const SOURCE = path.join(ROOT, 'docs', 'source', '30-landmarks.tex')
const OUT = path.join(ROOT, 'miniprogram', 'journey', 'data', 'themes.gen.js')

const COLOR_TO_ID = { dsblue: 'death_stranding', lotrgreen: 'lotr', xyjred: 'xiyouji' }
const ID_PREFIX = { death_stranding: 'ds', lotr: 'lotr', xiyouji: 'xyj' }
const EXPECT_NODES = 30
const EXPECT_LANDMARKS = 25

function clean(str) {
  return String(str)
    .replace(/\\\\\s*/g, ' ')
    .replace(/\\%/g, '%')
    .replace(/\\ldots/g, '…')
    .replace(/\\&/g, '&')
    .replace(/\\_/g, '_')
    .replace(/[{}]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

// 「中央节点城 (Central Knot City)」→ { name: '中央节点城', en: 'Central Knot City' }
function splitName(title) {
  const t = clean(title)
  const m = t.match(/^([^(]+?)\s*\(([A-Za-z0-9'’.\-\s]+)\)\s*$/)
  if (m) return { name: m[1].trim(), en: m[2].trim() }
  return { name: t, en: '' }
}

const raw = fs.readFileSync(SOURCE, 'utf8')

const sections = raw
  .split(/\\section\{/)
  .slice(1)
  .map((body) => ({ body: '\\section{' + body }))
  .filter((s) => s.body.indexOf('\\section') === 0)

const themes = {}

for (const { body } of sections) {
  const head = body.match(/\\section\{\\color\{(\w+)\}([^}]*)\}/)
  if (!head) continue
  const isLandmarkSection = /地标图鉴|可解锁地标/.test(head[2])

  if (!isLandmarkSection) {
    const themeId = COLOR_TO_ID[head[1]]
    if (!themeId) {
      console.warn('跳过未知章节：', head[2].slice(0, 40))
      continue
    }
    // ---------- 30 个 Day 节点 ----------
    const nodes = []
    const nodeRe =
      /\\item\s+\\textbf\{Day\s+(\d+)｜([^}]+)\}\s*\\\\\s*\n\s*\\textbf\{情节与场景：\}([\s\S]*?)(?=\n\s*\\item|\n\\end\{itemize\})/g
    let m
    while ((m = nodeRe.exec(body))) {
      const day = Number(m[1])
      const named = splitName(m[2])
      nodes.push({
        day,
        index: day - 1,
        name: named.name,
        en: named.en,
        scene: clean(m[3])
      })
    }
    if (nodes.length !== EXPECT_NODES) {
      throw new Error(`${themeId}: 解析出 ${nodes.length} 个节点，期望 ${EXPECT_NODES}`)
    }
    const days = nodes.map((n) => n.day).join(',')
    if (days !== Array.from({ length: 30 }, (_, i) => i + 1).join(',')) {
      throw new Error(`${themeId}: Day 序号不连续 -> ${days}`)
    }
    themes[themeId] = themes[themeId] || {}
    themes[themeId].nodes = nodes
  } else {
    // ---------- 每部 25 个可解锁地标 ----------
    const subRe = /\\subsection\*\{\\color\{(\w+)\}([^}]*)\}/g
    const marks = []
    let m
    while ((m = subRe.exec(body))) {
      marks.push({ color: m[1], title: m[2], start: m.index })
    }
    marks.forEach((mark, i) => {
      const end = i + 1 < marks.length ? marks[i + 1].start : body.length
      const seg = body.slice(mark.start, end)
      const theme = COLOR_TO_ID[mark.color]
      if (!theme) return

      const landmarks = []
      const itemRe = /\\item\s+\\textbf\{([^}]+)\}\s*：\s*([^\n]*)/g
      let it
      while ((it = itemRe.exec(seg))) {
        const idx = landmarks.length + 1
        landmarks.push({
          id: ID_PREFIX[theme] + '-' + String(idx).padStart(2, '0'),
          index: idx,
          name: clean(it[1]),
          desc: clean(it[2])
        })
      }
      if (landmarks.length !== EXPECT_LANDMARKS) {
        throw new Error(`${theme}: 解析出 ${landmarks.length} 个地标，期望 ${EXPECT_LANDMARKS}`)
      }
      themes[theme] = themes[theme] || {}
      themes[theme].landmarks = landmarks
    })
  }
}

// ---------- 完整性校验 ----------
for (const id of Object.keys(COLOR_TO_ID)) {
  const t = themes[COLOR_TO_ID[id]]
  if (!t || !t.nodes || !t.landmarks) throw new Error(`${id}: 数据不完整`)
}

const ordered = {}
for (const themeId of ['death_stranding', 'lotr', 'xiyouji']) {
  ordered[themeId] = themes[themeId]
}

const banner = [
  '/* eslint-disable */',
  '// ！！自动生成，请勿手改！！',
  '// 生成命令：node scripts/parse-tex.js',
  '// 数据来源：docs/source/30-landmarks.tex',
  '// 3 部作品 × 30 个 Day 节点 + 3 部作品 × 25 个可解锁地标',
  ''
].join('\n')

fs.mkdirSync(path.dirname(OUT), { recursive: true })
fs.writeFileSync(OUT, banner + 'module.exports = ' + JSON.stringify(ordered, null, 2) + '\n', 'utf8')

const stat = fs.statSync(OUT)
console.log('written:', path.relative(ROOT, OUT), Math.round(stat.size / 1024) + ' KB')
for (const themeId of Object.keys(ordered)) {
  console.log(`  ${themeId}: nodes=${ordered[themeId].nodes.length} landmarks=${ordered[themeId].landmarks.length}`)
}
console.log('  day1 =', ordered.death_stranding.nodes[0].name, '| landmark1 =', ordered.death_stranding.landmarks[0].name)
