// 昨天发出的请求可能在午夜之后才返回，不能按新一天入账。
function day(ms) { return new Date(ms + 28800000).toISOString().slice(0,10) }
function valid(r) {
  return !!r && r.date === day(Date.now()) && Number.isSafeInteger(r.todaySteps) && r.todaySteps >= 0 &&
    Number.isSafeInteger(r.totalSteps) && r.totalSteps >= r.todaySteps
}
function fresh(at,ttl) {
  const now=Date.now()
  return Number.isSafeInteger(at) && at<=now && now-at<ttl && day(at)===day(now)
}
module.exports={day,valid,fresh}
