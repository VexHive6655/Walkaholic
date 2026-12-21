const fs=require('node:fs'),path=require('node:path')
const html=fs.readFileSync(path.resolve(__dirname,'../../Walkaholic-演示场.html'),'utf8')
const check=`<script>
try{
let n=0;
for(const id of Object.keys(cast)){
 chooseWorld(id);
 for(let i=0;i<$('peer').length;i++){
   $('peer').selectedIndex=i;apply('walk');
   for(const a of Object.keys(acts)){action(a);tick(90);tick(3200);n++}
 }
 for(const b of $('weather').children){b.click();tick(150)}
 for(const b of $('time').children){b.click();tick(150)}
 for(const b of $('outfit').children){b.click();tick(150)}
 for(let k=0;k<$('place').length;k++){$('place').selectedIndex=k;apply();tick(125)}
}
reset();if(!g.snap.items['i-odradek']||zoom!==1.5||!g.light.night)throw Error('scanner default');
$('scanner').value='off';$('scanner').onchange();if(g.snap.items['i-odradek'])throw Error('scanner off');
$('scanner').value='on';$('scanner').onchange();if(!g.snap.items['i-odradek'])throw Error('scanner on');
$('play').click();$('step').click();$('zoom').click();$('next').click();display.click();tick(3100);
if(!paused||mode!=='talk'||zoom!==2||ctx.getImageData(230,150,1,1).data[3]!==255)throw Error('bad state');
document.body.textContent='PASS '+n+' combinations';
}catch(e){document.body.textContent='FAIL '+e.stack}
</script>`
fs.writeFileSync(path.resolve(__dirname,'../../playground-check.html'),html.replace('</body>',check+'</body>'))
