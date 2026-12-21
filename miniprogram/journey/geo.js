// journey/geo.js —— 地点校验（测试版，半径 500 米）
//
// 坐标系：一律用 GCJ-02（腾讯地图 / 微信 getLocation 的 type:'gcj02' 都是这个）
// 不用第三方服务：wx.getLocation 是微信内置能力，不需要 key，也不需要配域名白名单
//
// 校准：GCJ-02 和 WGS-84 在中国境内差 100~500 米，写死坐标容易偏。
// 测试版提供「到场校准」——站在打卡点上点一下，把这个点的坐标存到本地。
const KEY = 'walkaholic_geo_calib_v1'
const DEFAULT_RADIUS_M = 500
// 定位精度比这个差就不给过（室内常见 50~200 米）
const MAX_ACCURACY_M = 200

function loadCalib() {
  try {
    return wx.getStorageSync(KEY) || {}
  } catch (e) {
    return {}
  }
}

function saveCalib(obj) {
  try {
    wx.setStorageSync(KEY, obj)
  } catch (e) {
    // 存储失败不影响主流程
  }
}

// 某个任务的实际打卡点（校准过就用校准值）
function spotOf(task) {
  const base = (task && task.geo) || {}
  const calib = loadCalib()
  const c = task && calib[task.id]
  if (c && typeof c.latitude === 'number') {
    return { latitude: c.latitude, longitude: c.longitude, calibrated: true }
  }
  return {
    latitude: Number(base.latitude) || 0,
    longitude: Number(base.longitude) || 0,
    calibrated: false
  }
}

function radiusOf(task) {
  return Number(task && task.radiusM) || DEFAULT_RADIUS_M
}

// 球面距离（米）
function distanceM(a, b) {
  if (!a || !b) return Infinity
  const R = 6371000
  const rad = Math.PI / 180
  const dLat = (b.latitude - a.latitude) * rad
  const dLng = (b.longitude - a.longitude) * rad
  const s =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(a.latitude * rad) * Math.cos(b.latitude * rad) * Math.sin(dLng / 2) * Math.sin(dLng / 2)
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(s)))
}

// 拿一次定位（gcj02 + 高精度）
function locate() {
  return new Promise(function (resolve, reject) {
    if (!wx.getLocation) {
      reject({ errMsg: '当前基础库不支持定位', code: 'unsupported' })
      return
    }
    wx.getLocation({
      type: 'gcj02',
      isHighAccuracy: true,
      highAccuracyExpireTime: 5000,
      success(res) {
        resolve({
          latitude: res.latitude,
          longitude: res.longitude,
          accuracy: Number(res.accuracy) || 0,
          at: Date.now()
        })
      },
      fail(err) {
        reject(err || { errMsg: 'getLocation:fail' })
      }
    })
  })
}

// 判定是否在打卡范围内
// 返回 { ok, distanceM, accuracyM, radiusM, reason, needNavigate }
function check(task, loc) {
  const spot = spotOf(task)
  const radius = radiusOf(task)
  const d = distanceM(loc, spot)

  if (!loc) return { ok: false, reason: '没有定位', distanceM: d, radiusM: radius }
  if (!spot.latitude) return { ok: false, reason: '这个点没有配置坐标', distanceM: d, radiusM: radius }

  const acc = Number(loc.accuracy) || 0
  if (acc > MAX_ACCURACY_M) {
    return {
      ok: false,
      reason: '定位精度太差（±' + Math.round(acc) + ' 米），到空旷处重试',
      distanceM: d,
      accuracyM: acc,
      radiusM: radius
    }
  }
  if (d > radius) {
    return {
      ok: false,
      reason: '离打卡点还有 ' + (d >= 1000 ? (d / 1000).toFixed(1) + ' 公里' : Math.round(d) + ' 米'),
      distanceM: d,
      accuracyM: acc,
      radiusM: radius,
      needNavigate: true
    }
  }
  return { ok: true, reason: '', distanceM: d, accuracyM: acc, radiusM: radius }
}

// 把某个任务校准到给定位置
function calibrate(taskId, loc) {
  if (!taskId || !loc) return false
  const all = loadCalib()
  all[taskId] = {
    latitude: loc.latitude,
    longitude: loc.longitude,
    accuracy: loc.accuracy || 0,
    at: Date.now()
  }
  saveCalib(all)
  return true
}

function resetCalib() {
  try {
    wx.removeStorageSync(KEY)
  } catch (e) {}
}

function calibCount() {
  return Object.keys(loadCalib()).length
}

// 把 wx.getLocation 的失败翻译成人话
function describeError(err) {
  const msg = (err && (err.errMsg || err.message)) || '定位失败'
  if (msg.indexOf('auth deny') >= 0 || msg.indexOf('authorize') >= 0 || msg.indexOf('deny') >= 0) {
    return '没有位置权限，请在右上角「···」→ 设置里打开「位置信息」'
  }
  if (msg.indexOf('system permission denied') >= 0) {
    return '手机系统没给微信定位权限，去系统设置里打开'
  }
  if (msg.indexOf('timeout') >= 0) {
    return '定位超时，到室外再试'
  }
  if (msg.indexOf('unsupported') >= 0) {
    return '当前微信版本不支持定位'
  }
  return msg
}

module.exports = {
  DEFAULT_RADIUS_M: DEFAULT_RADIUS_M,
  MAX_ACCURACY_M: MAX_ACCURACY_M,
  locate: locate,
  check: check,
  distanceM: distanceM,
  spotOf: spotOf,
  radiusOf: radiusOf,
  calibrate: calibrate,
  resetCalib: resetCalib,
  calibCount: calibCount,
  describeError: describeError
}
