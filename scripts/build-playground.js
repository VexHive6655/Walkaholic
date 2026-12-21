// node scripts/build-playground.js — package only visual modules, never wx or user state.
const fs=require('node:fs'),path=require('node:path')
const base=path.join(__dirname,'../miniprogram')
const read=f=>fs.readFileSync(path.join(base,f),'utf8')
const game=read('pages/game/game.js')
function take(a,b){const i=game.indexOf(a),j=game.indexOf(b,i+1);if(i<0||j<0)throw Error(a);return game.slice(i,j)}
const roster=require('../miniprogram/journey/roster')
const equipView=require('../miniprogram/utils/equip-view')
const cast={}
for(const world of ['lotr','xiyouji','death_stranding']){
  const r=roster.build(world)
  cast[world]={
    hero:{id:'main',name:r.hero.name,short:r.hero.short,trait:r.hero.trait},
    companions:r.companions.map(({id,name,short,trait,look})=>({id,name,short,trait,look})),
    items:r.items.map(({id,name,icon,percent})=>{
      const info=equipView.infoOf(id,name)
      return {id,name,icon,percent,slotLabel:info.slotLabel,effect:info.effect}
    })
  }
}
const mod=(file)=>`(()=>{const module={};${read('utils/'+file+'.js').replace("require('../journey/roster')",'({build:id=>cast[id]})').replace("require('./party')",'partyModule')}\nreturn module.exports})()`
const code=`'use strict';const cast=${JSON.stringify(cast)},PX=1;
const partyModule=${mod('party')},party=partyModule,traveler=${mod('traveler')},road=${mod('roadlight')},equip2d=${mod('equip2d')},voxel3d=${mod('voxel3d')},voxelModels=${mod('voxel-models')};
${take('const SCENES =','const KIND_COLORS')}
${take('function shade','function splitSentences')}
const g={data:{},${take('  skyGradient(','  startLoop(')}${take('  resolveScene(','  refreshLight(')}${take('  travelerScale()','  /* ============================ 交互')}};`
const html=fs.readFileSync(path.join(__dirname,'playground.template.html'),'utf8').replace('/*@engine*/',()=>code)
if(/\b(wx\.|fetch\(|require\(|localStorage|XMLHttpRequest|WebSocket)/.test(html))throw Error('unexpected dependency')
new Function(html.split('<script>')[1].split('</script>')[0])
fs.writeFileSync(path.join(__dirname,'../../Walkaholic-演示场.html'),html)
console.log('[build-playground] built Walkaholic-演示场.html ('+html.length+' chars)')
