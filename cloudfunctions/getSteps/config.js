// cloudfunctions/getSteps/config.js
// 云函数侧配置：只改这一个文件即可（改完必须「上传并部署：云端安装依赖」才生效）
module.exports = {
  // 【需要手动替换 1】你的网站接收步数的接口地址
  // 保持 example.com 时云函数会跳过推送，只写库，不会报错
  API_URL: 'https://example.com/api/walk/steps',

  // 【需要手动替换 2】可选：接口鉴权 Token，会以请求头 X-Api-Key 发出；不需要就留空 ''
  API_TOKEN: '',

  // 请求超时（毫秒）。云函数默认超时 3 秒，若接口慢请同时把云函数超时调到 10~20 秒
  API_TIMEOUT_MS: 8000,

  // 【仅在 crypto 兜底方案下需要】小程序 AppSecret
  // 强烈建议不要写死在代码里：到「云开发控制台 -> 云函数 -> getSteps -> 配置 -> 环境变量」添加
  // 变量名 WX_APP_SECRET，值填你的 AppSecret。走 cloudID 方案时完全不需要它。
  APP_SECRET: process.env.WX_APP_SECRET || '',

  // 集合名，必须和云数据库里建的集合名一致
  COLLECTION: 'step_records'
}
