const cloud = require('wx-server-sdk')
const {advance} = require('./rules')
cloud.init({env:cloud.DYNAMIC_CURRENT_ENV})
const db=cloud.database()
exports.main=async function(event={}) {
  const openid=cloud.getWXContext().OPENID
  if (!openid || !['list','submit'].includes(event.action)) return {ok:false,error:'请重新登录'}
  try {
    // 只读真实运动记录，不能使用含奖励的旅途进度或客户端上报余额。
    const $=db.command.aggregate
    const sum=await db.collection('step_records').aggregate().match({openid})
      .group({_id:'$date',steps:$.max('$steps'),count:$.sum(1)})
      .group({_id:null,total:$.sum('$steps'),maxCount:$.max('$count')}).end()
    const total=sum.list.length ? sum.list[0].total : 0
    if (sum.list.length && sum.list[0].maxCount!==1) return {ok:false,error:'发现重复运动记录，暂停扣费，请先核对'}
    const progress=await db.collection('progress').where({openid}).limit(2).get()
    const doc=progress.data[0]
    const prior=doc && (Object.prototype.hasOwnProperty.call(doc,'commissionLegacy') ? doc.commissionLegacy : doc.state)
    if (progress.data.length>1 || (doc && (!prior || !prior.journeys))) return {ok:false,error:'旧档待核对，暂不扣费'}
    // 先按唯一文档 ID 创建空户；并发首次访问只能有一个成功，绝不 set 覆盖旧余额。
    const wallets=db.collection('commission_wallets')
    const exists=async()=> (await wallets.where({_id:openid}).limit(1).get()).data.length > 0
    if (!await exists()) {
      try { await wallets.add({data:{_id:openid,earned:0,spent:0,chains:{}}}) }
      catch(err) { if (!await exists()) throw err }
    }
    const result = await db.runTransaction(async tx=>{
      const ref=tx.collection('commission_wallets').doc(openid)
      const old=(await ref.get()).data
      if (!old) throw Error('MISSING_LEDGER')
      const {state,result}=advance(old,total,prior,event,Date.now())
      if (result.ok) await ref.set({data:state})
      return {result,state}
    })
    // 加固：成功提交写入只增审计日志；集合缺失或写入失败不影响主流程
    if (result.result.ok && event.action === 'submit' && result.state) {
      try {
        const chain = result.state.chains[event.id]
        await db.collection('commission_logs').add({ data: {
          openid: openid,
          id: event.id,
          world: event.world,
          stage: chain && chain.stage,
          cost: event.cost,
          date: result.state.date,
          earned: result.state.earned,
          spent: result.state.spent,
          at: Date.now()
        } })
      } catch (err) {
        console.warn('[commissions] 审计日志写入失败：', err.code || err.message)
      }
    }
    return result.result
  } catch(e) {
    console.error('commission unavailable',e.code)
    return {ok:false,error:'暂时无法核对账本，请稍后刷新确认'}
  }
}
