// 候选版必须显式初始化指定环境。无 App 的本地测试使用注入的 SDK。
module.exports=function ready(){
  if(typeof wx==='undefined'||!wx.cloud||!wx.cloud.callFunction)return false
  if(typeof getApp!=='function')return true
  const app=getApp()
  return !!(app && app.globalData && app.globalData.cloudOk===true && !require('../journey/index').isDemo())
}
