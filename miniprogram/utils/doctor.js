// utils/doctor.js —— 环境自检 + 错误翻译
//
// 真机上最容易踩的三个坑：
//   1. 云函数没部署          -> callFunction 报 -505005 / FUNCTIONS_NOT_FOUND
//   2. 云开发环境没配对      -> -501000 / env not found
//   3. 微信运动没开 / 没授权  -> 拿不到步数，且不会弹窗
// 这里把原始 errMsg 翻译成人话，并提供一键自检。

const { GET_STEPS_FN, CLOUD_ENV_ID } = require('./config')

/* ---------------------------- 错误翻译 ---------------------------- */

// 返回 { title, hint }，hint 是给用户的操作建议
function friendlyError(err, ctx) {
  const raw = (err && (err.errMsg || err.message || err.code)) || String(err || '')
  const code = (err && err.errCode) || ''
  const text = String(raw)

  // 云函数不存在
  if (text.indexOf('-505005') >= 0 || text.indexOf('FUNCTIONS_NOT_FOUND') >= 0 || text.indexOf('FunctionName parameter could not be found') >= 0) {
    return {
      title: '云函数还没部署',
      hint: '开发者工具里右键 cloudfunctions/' + (ctx || 'getSteps') + '，选「上传并部署：云端安装依赖」，四个云函数都要传。'
    }
  }
  // 云开发环境问题
  if (text.indexOf('-501000') >= 0 || text.indexOf('env not found') >= 0 || text.indexOf('INVALID_ENV') >= 0) {
    return {
      title: '云开发环境不能用',
      hint: '先在小程序后台开通云开发并创建环境，再把环境 ID 填进 utils/config.js 的 CLOUD_ENV_ID（现在是「' + (CLOUD_ENV_ID || '空=仅本地') + '」）。'
    }
  }
  // 云函数内部报错
  if (text.indexOf('-504002') >= 0 || text.indexOf('cloud function execution error') >= 0) {
    return { title: '云函数执行报错', hint: '打开云开发控制台 → 云函数 → 日志，看具体报错。通常是依赖没装好或数据库集合不存在。' }
  }
  // 数据库写入失败 / 集合不存在
  if (text.indexOf('db_write_failed') >= 0 || text.indexOf('DB_WRITE_FAILED') >= 0 ||
      text.indexOf('collection not exists') >= 0 || text.indexOf('DATABASE_COLLECTION_NOT_EXIST') >= 0 ||
      text.indexOf('-502005') >= 0 || text.indexOf('-502001') >= 0) {
    return {
      title: '数据库集合缺失',
      hint: '云开发控制台 → 数据库，把三个集合都建上：users、progress、step_records（少一个都会写入失败）。'
    }
  }
  // 微信运动授权
  if (text.indexOf('getWeRunData') >= 0) {
    return { title: '读不到微信运动步数', hint: '确认微信里已开启「微信运动」（我 → 设置 → 通用 → 发现页管理 → 微信运动），并在授权管理里允许本小程序访问。' }
  }
  // 相机
  if (text.indexOf('chooseMedia') >= 0 || text.indexOf('camera') >= 0) {
    return { title: '相机打不开', hint: '在手机系统设置里允许微信使用相机。' }
  }
  return { title: '操作失败', hint: text || '未知错误' }
}

// 一行短提示（用于页面上的 tip）
function friendlyText(err, ctx) {
  const f = friendlyError(err, ctx)
  return f.title + '：' + f.hint
}

/* ---------------------------- 自检 ---------------------------- */

function wxp(api, options) {
  return new Promise(function (resolve, reject) {
    api(Object.assign({}, options, { success: resolve, fail: reject }))
  })
}

// 云函数是否已部署：故意传一个不存在的 action，看它是不是「函数不存在」
function probeFunction(name) {
  if (!require('./cloud-ready')()) {
    return Promise.resolve({ ok: false, detail: '云开发未初始化' })
  }
  return wx.cloud.callFunction({ name: name, data: { action: '__probe__' } })
    .then(function () {
      return { ok: true, detail: '已部署' }
    })
    .catch(function (err) {
      const raw = String((err && (err.errMsg || err.message)) || err)
      if (raw.indexOf('-505005') >= 0 || raw.indexOf('FUNCTIONS_NOT_FOUND') >= 0 || raw.indexOf('FunctionName parameter could not be found') >= 0) {
        return { ok: false, detail: '未部署' }
      }
      return { ok:false, detail:'网络或权限异常，无法确认' }
    })
}

function run() {
  const items = []

  // level: 'ok' 正常 / 'warn' 尚未申请（正常的中间态）/ 'bad' 需要处理
  function add(name, ok, detail, hint, level) {
    const lv = level || (ok ? 'ok' : 'bad')
    items.push({ name: name, ok: lv !== 'bad', level: lv, detail: detail || '', hint: hint || '' })
  }

  // 1. 云开发基础
  const hasCloud = require('./cloud-ready')()
  add('云开发初始化', hasCloud, hasCloud ? ('环境：' + (CLOUD_ENV_ID || '默认环境')) : '云端未启用或当前为体验模式',
    hasCloud ? '' : '检查 app.js 是否执行了 wx.cloud.init')

  // 2. 五个云函数
  const names = ['getSteps', 'getProgress', 'login', 'progress', 'commissions']
  let chain = Promise.resolve()

  names.forEach(function (n) {
    chain = chain.then(function () {
      return probeFunction(n).then(function (r) {
        add('云函数 ' + n, r.ok, r.detail, r.ok ? '' : '右键 cloudfunctions/' + n + ' → 上传并部署')
      })
    })
  })

  return chain.then(function () {
    // 3. 授权状态
    return wxp(wx.getSetting).then(function (res) {
      const a = (res && res.authSetting) || {}
      const werun = a['scope.werun']
      add('微信运动授权', werun === true,
        werun === true ? '已授权' : (werun === false ? '已拒绝' : '尚未申请'),
        werun === true ? '' : '微信 → 我 → 设置 → 隐私 → 授权管理，允许本小程序访问微信运动',
        werun === true ? 'ok' : (werun === false ? 'bad' : 'warn'))

      const album = a['scope.writePhotosAlbum']
      add('相册授权', album === true,
        album === true ? '已授权' : (album === false ? '已拒绝' : '尚未申请'),
        album === false ? '去手机设置里允许微信访问相册，否则拼图存不进去' : '',
        album === true ? 'ok' : (album === false ? 'bad' : 'warn'))

      const cam = a['scope.camera']
      add('相机授权', cam === true,
        cam === true ? '已授权' : (cam === false ? '已拒绝' : '尚未申请'),
        cam === false ? '去手机设置里允许微信使用相机' : '',
        cam === true ? 'ok' : (cam === false ? 'bad' : 'warn'))
    })
  }).then(function () {
  
  // 4. 微信运动是否开启（能拿到数据才算真的可用）
    return wxp(wx.getWeRunData).then(function () {
      add('读取步数', true, '可以读到微信运动数据')
    }).catch(function (err) {
      const f = friendlyError(err, 'getSteps')
      add('读取步数', false, f.title, f.hint)
    })
  }).then(function () {
    const bad = items.filter(function (x) { return x.level === 'bad' })
    const warn = items.filter(function (x) { return x.level === 'warn' })
    const summary = bad.length
      ? (bad.length + ' 项需要处理')
      : (warn.length ? ('一切正常 · ' + warn.length + ' 项会在首次使用时申请') : '全部正常')
    return { items: items, failed: bad.length, warn: warn.length, ok: bad.length === 0, summary: summary }
  }).catch(function (err) {
    add('自检中断', false, String(err && err.errMsg || err), '')
    return { items: items, failed: 1, ok: false }
  })
}

module.exports = {
  friendlyError: friendlyError,
  friendlyText: friendlyText,
  run: run
}




