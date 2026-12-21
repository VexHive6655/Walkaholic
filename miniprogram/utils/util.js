// utils/util.js —— 纯函数工具，小程序端与云函数端逻辑保持一致（云函数里是另一份拷贝）
function pad(n) {
  return n < 10 ? '0' + n : '' + n
}

// 手机本地时区的 YYYY-MM-DD（用户基本都在东八区，与云函数 beijingDate 对齐）
function todayStr(date) {
  const d = date ? new Date(date) : new Date()
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate())
}

// 2026-12-07 22:31
function formatDateTime(input) {
  if (!input) return ''
  const d = input instanceof Date ? input : new Date(input)
  if (isNaN(d.getTime())) return String(input)
  return todayStr(d) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes())
}

// 8000 -> 8,000
function formatNumber(n) {
  const num = Number(n) || 0
  return num.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',')
}

module.exports = {
  pad,
  todayStr,
  formatDateTime,
  formatNumber
}
