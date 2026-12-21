// journey/log.js —— 日志条目工厂（纯函数）
// 一条日志 = 一次"值得记住的事"：抵达节点、完成任务、解锁景点、获得加成。
const C = require('./constants')

let seq = 0
function nextId(ts) {
  seq = (seq + 1) % 100000
  return 'lg_' + ts.toString(36) + '_' + seq.toString(36)
}

function make(type, payload, now) {
  const ts = Number(now) || Date.now()
  return Object.assign(
    {
      id: nextId(ts),
      ts: ts,
      type: type,
      title: '',
      text: '',
      meta: {}
    },
    payload || {}
  )
}

// 抵达第 N 天节点
function nodeEntry(theme, node, progress, now) {
  return make(
    C.LOG_TYPES.NODE,
    {
      title: '第 ' + node.day + ' 天 · ' + node.name,
      text: node.scene,
      meta: {
        themeId: theme.id,
        themeName: theme.name,
        day: node.day,
        nodeName: node.name,
        nodeEn: node.en || '',
        steps: progress ? progress.steps : 0,
        intoNode: progress ? progress.intoNode : 0
      }
    },
    now
  )
}

// 完成任务（拍摄 / 打卡）
function taskEntry(task, rewardTexts, now) {
  return make(
    C.LOG_TYPES.TASK,
    {
      title: task.title,
      text: (task.spot ? task.spot + ' · ' : '') + '任务完成' + (rewardTexts && rewardTexts.length ? '，获得：' + rewardTexts.join('、') : ''),
      meta: {
        taskId: task.id,
        taskType: task.type,
        city: task.city || '',
        spot: task.spot || '',
        rewards: rewardTexts || []
      }
    },
    now
  )
}

// 解锁景点
function landmarkEntry(landmark, now) {
  return make(
    C.LOG_TYPES.LANDMARK,
    {
      title: '解锁景点 · ' + landmark.name,
      text: landmark.desc,
      meta: { landmarkId: landmark.id, index: landmark.index }
    },
    now
  )
}

// 获得限时加成
function buffEntry(buff, now) {
  return make(
    C.LOG_TYPES.BUFF,
    {
      title: '获得加成 · ' + (buff.label || buff.id),
      text: '+' + Math.round((Number(buff.percent) || 0) * 100) + '% 旅程加速' + (buff.durationHours ? '，持续 ' + buff.durationHours + ' 小时' : ''),
      meta: { buffId: buff.id, percent: buff.percent, expiresAt: buff.expiresAt || 0 }
    },
    now
  )
}

// 系统消息（切换主题、重置、旅程完成等）
function systemEntry(title, text, now) {
  return make(C.LOG_TYPES.SYSTEM, { title: title, text: text || '', meta: {} }, now)
}

// 追加 + 截断，返回新数组（不改原数组）
// 顺手把误传进来的数组摊平，避免嵌套数组污染日志（排序/筛选都会失效）
function append(list, entries, max) {
  const flat = []
  ;(entries || []).forEach(function (e) {
    if (Array.isArray(e)) Array.prototype.push.apply(flat, e)
    else if (e) flat.push(e)
  })
  const out = (list || []).concat(flat)
  const limit = max || C.LOG_MAX
  return out.length > limit ? out.slice(out.length - limit) : out
}

// 查询：可按类型过滤、按时间倒序
function query(list, opts) {
  const o = opts || {}
  let rows = (list || []).slice()
  if (o.type) rows = rows.filter(function (e) { return e.type === o.type })
  if (o.since) rows = rows.filter(function (e) { return e.ts >= o.since })
  rows.sort(function (a, b) { return b.ts - a.ts })
  if (o.limit) rows = rows.slice(0, o.limit)
  return rows
}

module.exports = {
  make: make,
  nodeEntry: nodeEntry,
  taskEntry: taskEntry,
  landmarkEntry: landmarkEntry,
  buffEntry: buffEntry,
  systemEntry: systemEntry,
  append: append,
  query: query
}
