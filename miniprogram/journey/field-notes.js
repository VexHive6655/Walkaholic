// 北京时间自然日；只存日期、主题与页码，正文复用已有资料，不复制进云存档。
const roster = require('./roster')
const themes = require('./themes')
const GOAL = 3000
const LIMIT = 3
const itemNotes = {
  '奥卓德克扫描仪': '像一只机械手，能帮送货员探明前方的地形。', '力量外骨骼': '分担沉重货箱的重量，让膝盖在长坡上也能轻松些。',
  '攀爬梯': '竖起来可以攀岩，横过来就是一座小桥。', '悬浮载具': '贴着地面浮行，沿着牵引绳跟在送货员身后。',
  '精灵斗篷': '织物会融入林叶和岩石的颜色，让旅人不易被看见。', '精灵之戒': '纤细的指环，守护着精灵珍爱的土地。',
  '星光瓶': '瓶里盛着星光，能在幽暗的窄路上照亮脚边。', '精灵干粮': '用叶片包好的薄饼，吃一小口就能走很远。',
  '金箍棒': '能随心意伸缩，收起时不过一枚绣花针。', '九齿钉耙': '一排九齿，开路、翻土都是一把好手。',
  '降妖宝杖': '沙悟净随身的宝杖，一路护着取经队伍。', '芭蕉扇': '一扇生风，是穿过火焰山的关键。'
}
function day(t) { return new Date(t + 28800000).toISOString().slice(0, 10) }
function quota(state, t) {
  const date = day(t)
  const saved = state.dailyQuota
  let used = 0
  if (saved && saved.date === date) used = saved.used
  else if (!saved) {
    // 升级时兼容今天已提交的老记录。
    const count = at => { if (Number(at) > 0 && day(Number(at)) === date) used++ }
    Object.keys(state.journeys || {}).forEach(id => {
      const j = state.journeys[id]
      Object.keys(j.tasks || {}).forEach(k => count(j.tasks[k].doneAt))
      Object.keys(j.landmarks || {}).forEach(k => { const m = j.landmarks[k]; if (m.by === 'walk') count(m.at) })
    })
    Object.keys(state.rounds || {}).forEach(k => state.rounds[k].photos.forEach(p => count(p.at)))
  }
  return { date, used, limit: LIMIT, left: Math.max(0, LIMIT - used) }
}
function spend(state, q) { state.dailyQuota = { date: q.date, used: q.used + 1 } }
function unlock(root, steps, t) {
  const date = day(t)
  if (!(steps >= GOAL) || !Number.isFinite(Number(steps)) || root.noteDate === date) return null
  const book = root.fieldNotes || (root.fieldNotes = {})
  const dates = book[root.active] || (book[root.active] = [])
  if (dates.length >= themes.get(root.active).nodes.length || dates.indexOf(date) >= 0) return null
  dates.push(date)
  root.noteDate = date
  return page(root, root.active, dates.length - 1)
}
function page(root, id, index) {
  const dates = (root.fieldNotes || {})[id] || []
  if (!dates[index]) return null
  const theme = themes.get(id)
  const cast = roster.build(id)
  const person = cast.companions[index % cast.companions.length]
  const item = cast.items[index % cast.items.length]
  const node = theme.nodes[index]
  return { date: dates[index], number: index + 1, total: dates.length, theme: theme.name,
    title: node.name, story: node.scene, person: person.name, trait: person.trait,
    item: item.name, description: itemNotes[item.name] || item.fromTask }
}
module.exports = { itemNotes, GOAL, day, quota, spend, unlock, page }
