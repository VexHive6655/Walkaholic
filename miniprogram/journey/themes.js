// journey/themes.js —— 三部作品的元信息 + 对生成数据的只读封装
// 节点/地标文案全部来自 data/themes.gen.js（由 scripts/parse-tex.js 从 .tex 生成），这里不写文案。
const gen = require('./data/themes.gen')
const { THEME_IDS } = require('./constants')

const META = {
  death_stranding: {
    name: '死亡搁浅',
    en: 'Death Stranding',
    color: '#184169',
    line: '从破碎的东海岸横跨前美国大陆，重建开罗尔网络'
  },
  lotr: {
    name: '魔戒',
    en: 'The Lord of the Rings',
    color: '#264E36',
    line: '从夏尔袋底洞徒步穿越中土世界，直抵末日火山裂隙'
  },
  xiyouji: {
    name: '西游记',
    en: 'Journey to the West',
    color: '#91261E',
    line: '从大唐长安出发西行取经，历九九八十一难至灵山大雷音寺'
  }
}

const DEFAULT_THEME = 'death_stranding'

// 主题列表（给选择页用）
function list() {
  return THEME_IDS.map(function (id) {
    return {
      id: id,
      name: META[id].name,
      en: META[id].en,
      color: META[id].color,
      line: META[id].line,
      nodeCount: gen[id].nodes.length,
      landmarkCount: gen[id].landmarks.length
    }
  })
}

function exists(id) {
  return !!(id && gen[id] && gen[id].nodes)
}

function get(id) {
  if (!exists(id)) return null
  return {
    id: id,
    name: META[id].name,
    en: META[id].en,
    color: META[id].color,
    line: META[id].line,
    nodes: gen[id].nodes,
    landmarks: gen[id].landmarks
  }
}

// day 是 1-based
function node(id, day) {
  const t = gen[id]
  if (!t) return null
  return t.nodes[day - 1] || null
}

function nodes(id) {
  const t = gen[id]
  return t ? t.nodes : []
}

function landmarks(id) {
  const t = gen[id]
  return t ? t.landmarks : []
}

function landmarkById(id, landmarkId) {
  const list = landmarks(id)
  for (let i = 0; i < list.length; i++) {
    if (list[i].id === landmarkId) return list[i]
  }
  return null
}

module.exports = {
  DEFAULT_THEME: DEFAULT_THEME,
  META: META,
  list: list,
  exists: exists,
  get: get,
  node: node,
  nodes: nodes,
  landmarks: landmarks,
  landmarkById: landmarkById
}
