const catalog = require('./catalog.json')
const prices = { item: [1000,2000,3000], companion: [2000,3000,5000,8000], story: [1000,2000,3000], weather: [1500,2500,4000] }
function advance(old, total, progress, event, now) {
  const date = new Date(now + 28800000).toISOString().slice(0,10)
  if (!Number.isSafeInteger(total) || total < 0 || !Number.isSafeInteger(old.spent) || old.spent < 0 || old.spent > old.earned) throw Error('INVALID_LEDGER')
  if (!Number.isSafeInteger(old.earned) || !old.chains || Array.isArray(old.chains) || typeof old.chains!=='object' ||
      (old.date!==undefined && (!/^\d{4}-\d{2}-\d{2}$/.test(old.date) || old.date>date || !Number.isInteger(old.used) || old.used<0 || old.used>3))) throw Error('INVALID_LEDGER')
  for (const [key,value] of Object.entries(old.chains)) {
    if (!Object.prototype.hasOwnProperty.call(catalog,key) || !value || !Number.isInteger(value.stage) || value.stage<0 || value.stage>prices[catalog[key].kind].length) throw Error('INVALID_CHAIN')
  }
  const earned = Math.max(old.earned,total)
  const state = {earned, spent:old.spent, date, used:old.date===date ? old.used : 0, chains:{...old.chains}}
  const rows = {}
  for (const [id,{kind,world}] of Object.entries(catalog)) {
    const costs = prices[kind]
    const j = progress && progress.journeys && progress.journeys[world]
    const owned = j && ((kind==='item' && j.items && j.items[id]) || (kind==='companion' && j.companions && j.companions[id]))
    if (owned && (!state.chains[id] || state.chains[id].stage < costs.length)) state.chains[id]={stage:costs.length,legacy:true}
    const c = state.chains[id] || {stage:0}
    rows[id]={world,kind,stage:c.stage,total:costs.length,cost:costs[c.stage] || 0,today:c.date===date}
  }
  let error = ''
  if (event.action === 'submit') {
    const id = event.id
    const row = typeof id==='string' && Object.prototype.hasOwnProperty.call(rows,id) && rows[id]
    if (!row || row.world!==event.world) error='无效委托'
    else if (event.date!==date || row.stage!==event.stage || event.cost!==row.cost) error='状态已变化，请重新确认'
    else if (!row.cost) error='已经完成'
    else if (row.today) error='本链今日已提交'
    else if (state.used>=3) error='今日委托已满'
    else if (earned-state.spent<row.cost) error='行动力不足'
    else {
      state.spent+=row.cost
      state.used++
      state.chains[id]={stage:++row.stage,date,at:now}
      row.today=true
      row.cost=prices[row.kind][row.stage] || 0
    }
  }
  return {state, result:{ok:!error,error,date,rows,earned,spent:state.spent,balance:earned-state.spent,left:3-state.used}}
}
module.exports={advance}
