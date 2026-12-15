(()=>{
const get=id=>document.getElementById(id)
let x
try{x=JSON.parse(decodeURIComponent(location.hash.slice(1)))}catch{}
if(!LensWatch.valid(x)){document.querySelector('h1').textContent='Abra um alerta pelo CALLISTO LENS · Open from CALLISTO LENS';return}
const tr=(p,e)=>x.en?e:p
const currency=n=>'US$ '+n.toLocaleString(tr('pt-BR','en-US'),{maximumFractionDigits:2})
let paused=false,busy=false
document.documentElement.lang=tr('pt-BR','en')
document.querySelector('h1').textContent=x.name+' · −'+x.limit+'%'
get('base').textContent=tr('Liquidez inicial ','Initial liquidity ')+currency(x.start)
get('pair').href='https://dexscreener.com/solana/'+x.id
get('flag').textContent=tr('Consultando…','Checking…')
get('note').textContent=tr('Pode fechar a aba principal. Mantenha este monitor aberto. O navegador pode atrasar consultas em segundo plano ou durante o repouso.','You can close the main tab. Keep this monitor open. Background or sleeping browsers may delay checks.')
function permission(){
 const b=get('allow')
 b.disabled=!window.Notification||Notification.permission!=='default'
 b.textContent=!window.Notification?tr('Aviso só na tela','Screen alerts only'):Notification.permission==='granted'?tr('Notificações ativas','Notifications enabled'):Notification.permission==='denied'?tr('Notificações bloqueadas','Notifications blocked'):tr('Ativar notificações','Enable notifications')
}
permission()
get('allow').onclick=async()=>{await Notification.requestPermission();permission()}
get('stop').onclick=()=>{paused=!paused;get('stop').textContent=paused?tr('Retomar','Resume'):tr('Pausar','Pause');if(!paused)tick()}
get('stop').textContent=tr('Pausar','Pause')
async function tick(){
 if(paused||busy)return
 busy=true
 try{
 const old=x
 x=await LensWatch.check(x)
 if(paused)return
 document.body.dataset.hit=String(x.hit)
 document.title=(x.hit?'⚠ ':'')+LensWatch.title(x)
 get('value').textContent=currency(x.depth)
 get('flag').textContent=x.hit?LensWatch.msg(x):tr('Variação ','Change ')+(-x.drop).toFixed(2)+'%'
 get('when').textContent=new Date(x.at).toLocaleTimeString()+' · 60 s'+(x.lastHit?tr(' · Último alerta ',' · Last alert ')+new Date(x.lastHit).toLocaleString():'')
 if(!old.hit&&x.hit&&window.Notification&&Notification.permission==='granted'){
 try{new Notification(LensWatch.title(x),{body:LensWatch.msg(x),tag:x.id})}catch{}
 }
 }catch{get('flag').textContent=tr('Sem leitura atual. Nova tentativa em 60 s.','No current reading. Retrying in 60 s.')}
 finally{busy=false}
}
tick();setInterval(tick,60000);document.addEventListener('visibilitychange',()=>{if(!document.hidden)tick()})
})()
