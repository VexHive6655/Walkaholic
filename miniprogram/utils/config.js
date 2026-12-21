// utils/config.js —— 小程序端唯一需要改的配置集中在这里
module.exports = {
  // 小程序名（暂定）。改名时这里改一次，页面内的品牌文案会自动跟着走。
  // 注意：app.json / pages/*/*.json 里的 navigationBarTitleText 是字面量，要一起改；
  // 公众平台后台的正式名称另在「设置-基本设置-小程序名称」改。
  BRAND_NAME: 'Walkaholic',
  BRAND_TAGLINE: '走路记录旅程',

  // 云开发环境 ID（云开发控制台 → 左上角环境名 → 环境 ID）
  CLOUD_ENV_ID: 'cloud1-d2glkm3bbd1397d38',

  // 云函数名，必须和 cloudfunctions/ 下的目录名完全一致
  GET_STEPS_FN: 'getSteps',
  GET_PROGRESS_FN: 'getProgress',
  LOGIN_FN: 'login',
  PROGRESS_FN: 'progress',

  // 每日目标步数，只影响首页环形/进度条的百分比，不影响云端数据
  DAILY_GOAL: 8000
}



