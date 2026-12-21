const journey = require('../../journey/index')
const roster = require('../../journey/roster')
const weatherMod = require('../../journey/weather')
const {itemNotes} = require('../../journey/field-notes')
const {items,people,worlds} = require('./entries')
const stages = {companion:['初次相遇','逐渐熟悉','建立信任','邀请同行'],story:['拾到信笺','追寻落款','送达回信']}
const labels = {item:'物品',companion:'人物',story:'支线',weather:'天象'}
const stories = {
  lotr:['篱笆旁卡着半封信，纸角沾了黑莓汁。','循着紫色小点，你在渡口找到一只等船的邮袋。','信送到山坡上的小屋。窗里多了一盏为晚归旅人点的灯。'],
  death_stranding:['避雨棚下，一只旧货箱的夹层里藏着防水纸。','纸上的坐标通向断桥，桥边有人留下了半截梯子。','你把另一截梯子接上，对岸的收件人第一次走过桥来。'],
  xiyouji:['一片竹简挂在松枝上，刻着一句没写完的诗。','茶棚的老伯认出笔迹，指了指山后那座小庙。','小庙的钟声替你补上最后一字，山路上的雾也散了。']
}
function cards(result,snap) {
  const world = snap.themeId
  const cast = roster.build(world,snap)
  // 天象任务链：只有账本里已有的链才显示（云函数未更新时自动隐藏，不影响旧版）
  const wchains = weatherMod.chainsFor(world).filter(c=>result.rows[c.id])
    .map(c=>({id:c.id,name:c.title,kind:'weather',chain:c}))
  const targets = cast.items.concat(cast.companions,[{id:'story-'+world,name:'路上的来信'}],wchains)
  return targets.map(target=>{
    const row=result.rows[target.id]
    if(!row)return null
    const kind=row.kind
    if(kind==='weather'){
      const def=target.chain
      const done=row.stage===row.total
      const n=done?row.total:row.stage
      const name=n?def.title:def.locked
      const text=def.lines.slice(0,Math.min(n,def.lines.length)).join('\n')
      const icon='/images/stamps/'+target.id+(n?'':'-lock')+'.png'
      const steps=def.stages
      const prize='天象 · '+weatherMod.chainWeatherName(target.id)+'（旅程页可切换）'
      const reveal=def.reveal[Math.min(n,def.reveal.length-1)]||'天象线索'
      const preview=n===row.total-1?prize:reveal
      const reason=done?'已完成':row.today?'明天继续':!result.left?'今日已满':row.cost>result.balance?'还差 '+(row.cost-result.balance)+' 点':''
      return {id:target.id,name,kind,label:labels[kind],stage:n,total:row.total,cost:row.cost,reason,text,icon,done:!!done,prize,
        preview:done?prize:preview, next:done?'已收集':steps[n],markers:steps.map((_,i)=>i+1)}
    }
    const {stage,total,cost}=row
    const done=target.unlocked || stage===total
    const reason=done?'已完成':row.today?'明天继续':!result.left?'今日已满':cost>result.balance?'还差 '+(cost-result.balance)+' 点':''
    const n=done?total:stage
    const story=kind==='story'
    const item=kind==='item'
    const entry=story ? null : (item ? items : people)[target.id]
    const title=story ? worlds[world][1] : n ? target.name : entry[0]
    const script=story ? stories[world] : item ? [entry[1],itemNotes[target.name]] : [entry[1],target.trait,entry[2]]
    const text=script.slice(0,n).join('\n')
    const icon='/images/stamps/'+(story?'letter':target.id)+(!n?'-lock':'')+'.png'
    const steps=item ? worlds[world].slice(2) : stages[kind]
    const prize=story?'支线完结':(item?'装备入袋':'同伴加入')+' · '+(item?'常驻':'同行时')+' +'+Math.round(100*(target.percent||target.bonusPercent||0))+'%'
    const reveal=story?'故事片段':(item?['名称与线索','物品来历']:['姓名与初遇对白','人物小传','同行邀请'])[n]
    const preview=n===total-1?prize:reveal
    return {id:target.id,name:title,kind,label:labels[kind],stage:n,total,cost,reason,text,icon,done:!!done,prize,
      preview:done?prize:preview, next:done?'已收集':steps[n],markers:steps.map((_,i)=>i+1)}
  }).filter(Boolean)
}
Page({
  data:{busy:false,filter:'全部',tabs:['全部','物品','人物','支线','天象'],rows:[]},
  onShow(){this.load()},
  select(e){this.setData({filter:e.currentTarget.dataset.tab})},
  async load(request){
    if(this.data.busy)return
    this.setData({busy:true,error:''})
    try{
      if(journey.isDemo())throw Error('体验模式不操作真实账本')
      if(!require('../../utils/cloud-ready')())throw Error('未连接测试环境，未操作账本')
      const result=(await wx.cloud.callFunction({name:'commissions',data:request||{action:'list'}})).result
      if(!result || !result.rows)throw Error(result && result.error || '账本不可用')
      journey.reconcileBoard(result.rows)
      const snap=journey.snapshot()
      const rows=cards(result,snap)
      const completed=rows.filter(row=>row.done).length
      const percent=Math.floor(100*completed/rows.length)
      this.setData({rows,completed,percent,heading:worlds[snap.themeId][0],balance:result.balance,left:result.left,spent:result.spent,date:result.date,world:snap.themeId,theme:snap.theme.name})
      if(request && result.ok){
        const updated=rows.find(row=>row.id===request.id)
        if(updated && updated.stage===request.stage+1){
          const detail=updated.done ? updated.prize : updated.text.split('\n').pop()
          wx.showModal({title:(updated.done?'委托完成':'新发现')+' · '+updated.name,
            content:`${detail}\n\n阶段 ${updated.stage}/${updated.total}  ·  消耗 ${request.cost} 点\n剩余行动力 ${result.balance} 点${updated.done?'':'\n明天可继续：'+updated.next}`,
            showCancel:false,confirmText:'收好'})
        }
      }else if(request)wx.showToast({title:result.error,icon:'none'})
    }catch(err){this.setData({rows:[],error:err.errMsg?'连接失败，请刷新核对余额后再提交':err.message || '账本暂不可用'})}
    finally{this.setData({busy:false})}
  },
  refresh(){this.load()},
  submit(e){
    const {busy,rows,balance,date,world}=this.data
    const row=rows.find(x=>x.id===e.currentTarget.dataset.id)
    if(busy || this.confirming || !row || row.reason)return
    this.confirming=true
    wx.showModal({title:row.name+' · '+row.next,content:`本次解锁：${row.preview}\n消耗 ${row.cost} 点行动力\n余额 ${balance} → ${balance-row.cost}\n不扣真实步数或旅途进度。`,confirmText:'确认提交',success:r=>{
      if(r.confirm)this.load({action:'submit',world,date,id:row.id,stage:row.stage,cost:row.cost})
    },complete:()=>{this.confirming=false}})
  }
})
