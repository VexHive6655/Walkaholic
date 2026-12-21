// journey/store.js —— 存储适配层
// 小程序里用 wx.storage；Node 里（scripts/*.js）自动退化成内存，两边跑同一套逻辑。
//
// 变更钩子：每次 saveState / saveLog 都会通知订阅者，云同步用它来做防抖上传。
const C = require('./constants')

let adapter = null
let changeHook = null
let muted = false

function memoryAdapter() {
  const mem = {}
  return {
    get: function (k) { return mem[k] === undefined ? '' : mem[k] },
    set: function (k, v) { mem[k] = v },
    remove: function (k) { delete mem[k] }
  }
}

function wxAdapter() {
  return {
    get: function (k) {
      // 读失败不等于第一次安装。向调用者报告错误，避免旧档被空档覆盖。
      return wx.getStorageSync(k)
    },
    set: function (k, v) {
      wx.setStorageSync(k, v)
    },
    remove: function (k) {
      try { wx.removeStorageSync(k) } catch (e) { /* ignore */ }
    }
  }
}

function getAdapter() {
  if (!adapter) {
    adapter = typeof wx !== 'undefined' && wx.getStorageSync ? wxAdapter() : memoryAdapter()
  }
  return adapter
}

// 允许外部替换（测试用 / 体验模式）
function setAdapter(next) {
  adapter = next
}

// 内存适配器（体验模式用它，读写都不落盘）在上方已定义，这里不再重复声明。

// 订阅存储变更（云同步用）
function onSave(fn) {
  changeHook = typeof fn === 'function' ? fn : null
}

function notify(kind) {
  if (!changeHook || muted) return
  try {
    changeHook(kind)
  } catch (e) {
    // 订阅者出错不能影响主流程
  }
}

function loadState() {
  const raw = getAdapter().get(C.STATE_KEY)
  return raw && typeof raw === 'object' ? raw : null
}

function saveState(state) {
  getAdapter().set(C.STATE_KEY, state)
  notify('state')
  return state
}

function loadLog() {
  const raw = getAdapter().get(C.LOG_KEY)
  return Array.isArray(raw) ? raw : []
}

function saveLog(list) {
  getAdapter().set(C.LOG_KEY, list)
  notify('log')
  return list
}

// 整体替换（云存档导入用）：期间静音，避免自己触发自己
function replaceAll(state, logList) {
  muted = true
  try {
    if (state) saveState(state)
    if (Array.isArray(logList)) saveLog(logList)
  } finally {
    muted = false
  }
}

function clear() {
  getAdapter().remove(C.STATE_KEY)
  getAdapter().remove(C.LOG_KEY)
}

module.exports = {
  setAdapter: setAdapter,
  memoryAdapter: memoryAdapter,
  onSave: onSave,
  replaceAll: replaceAll,
  loadState: loadState,
  saveState: saveState,
  loadLog: loadLog,
  saveLog: saveLog,
  clear: clear
}
