importScripts('watch-core.js')
const store=chrome.storage.local
async function ensure(){
 if(!await chrome.alarms.get('lens'))await chrome.alarms.create('lens',{periodInMinutes:1})
}
chrome.runtime.onInstalled.addListener(ensure)
chrome.runtime.onStartup.addListener(ensure)
const running=new Set()
async function check(key,x){
 if(running.has(key)||!LensWatch.valid(x))return
 running.add(key)
 try{
 let fresh
 try{fresh=await LensWatch.check(x)}catch{fresh={...x,failed:true}}
 if((await store.get(key))[key]?.saved!==x.saved)return
 await store.set({[key]:fresh})
 if(!fresh.failed&&fresh.hit&&!x.hit){
 await chrome.notifications.create(key,{type:'basic',iconUrl:'moon.png',title:LensWatch.title(fresh),message:LensWatch.msg(fresh)})
 }
 }finally{running.delete(key)}
}
chrome.alarms.onAlarm.addListener(async alarm=>{
 if(alarm.name!=='lens')return
 const all=await store.get(null)
 await Promise.all(Object.entries(all).map(([k,v])=>check(k,v)))
})
chrome.runtime.onMessage.addListener((m,s,reply)=>{
 if(!s.url?.startsWith('https://exitcheck-solana.goodlymyna17.chatgpt.site/')||!LensWatch.valid(m.save))return
 const {id,name,start,limit,en}=m.save
 const x={id,name,start,limit,en:!!en,saved:Date.now()}
 ;(async()=>{await ensure();await store.set({[id]:x});reply({ok:true});await check(id,x)})().catch(()=>reply({ok:false}))
 return true
})
