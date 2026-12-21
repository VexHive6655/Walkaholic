// Local only: simulate the complete board using the actual rules without network access.
const assert=require('node:assert/strict')
const fs=require('node:fs')
const journey=require('../miniprogram/journey')
const {advance}=require('../cloudfunctions/commissions/rules')
const catalog=require('../cloudfunctions/commissions/catalog.json')
let page, response, calls=0, modal, confirm=true
const t=Date.parse('2026-12-20T10:00:00+08:00')
global.Page=p=>{page=p;p.setData=d=>Object.assign(p.data,d)}
global.wx={cloud:{callFunction:async()=>{calls++;return {result:response}}},showModal(o){modal=o;if(o.success)o.success({confirm});if(o.complete)o.complete()},showToast(o){modal=o}}
require('../miniprogram/pages/board/board')
const blank=()=>({earned:0,spent:0,chains:{}})
function list(state){return advance(state,100000,null,{action:'list'},t).result}
async function run(){
  const seen=new Set()
  for(const world of ['lotr','death_stranding','xiyouji']) {
    for(const id of Object.keys(catalog).filter(id=>catalog[id].world===world)) {
      seen.add(id)
      const total=list(blank()).rows[id].total
      journey.resetAll(t);journey.restartJourney(world,t)
      for(let n=0;n<=total;n++){
        const state=blank();state.chains[id]={stage:n};response=list(state)
        const prev=page.data.rows.find(x=>x.id===id)
        await page.load(n?{id,stage:n-1,cost:prev.cost}:undefined)
        assert.ok(!page.data.error,page.data.error)
        const card=page.data.rows.find(x=>x.id===id)
        assert.equal(card.stage,n);assert.ok(card.name && card.preview)
        assert.ok(fs.existsSync(__dirname+'/../miniprogram'+card.icon),card.icon)
        assert.equal(card.icon.endsWith('-lock.png'),!n)
        assert.equal(page.data.completed,n===total?1:0)
        if(n===0){
          const before=calls;confirm=false;page.submit({currentTarget:{dataset:{id}}});assert.equal(calls,before)
          assert.ok(modal.content.includes(card.preview));assert.equal(card.text,'')
        }else{
          assert.ok(card.text && !card.text.includes('undefined'))
          assert.ok(modal.title.includes(n===total?'委托完成':'新发现'))
          assert.ok(modal.content.includes(String(prev.cost)))
        }
      }
    }
  }
  assert.equal(seen.size,31)
  console.log('PASS: 31 chains, cancel, icons, collection progress and receipts')
}
run().catch(e=>{console.error(e);process.exitCode=1})
