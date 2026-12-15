const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs')
const core=fs.readFileSync('alerts/watch-core.js','utf8')
assert.equal(core,fs.readFileSync('dist/watch-core.js','utf8'))
const id='So11111111111111111111111111111111111111112',db={},notes=[]
let listener,depth=99
const chrome={
 storage:{local:{get:async()=>db,set:async o=>Object.assign(db,o)}},
 alarms:{onAlarm:{addListener:f=>listener=f}},
 notifications:{create:async(k,x)=>notes.push(x)},
 runtime:{onInstalled:{addListener(){}},onStartup:{addListener(){}},onMessage:{addListener(){}}}
}
vm.runInNewContext(core+'\n'+fs.readFileSync('alerts/worker.js','utf8'),{chrome,importScripts(){},AbortSignal,fetch:async()=>({ok:true,json:async()=>({pairs:[{chainId:'solana',pairAddress:id,liquidity:{usd:depth}}]})})})
db[id]={id,name:'SOL',start:100,limit:10,saved:1}
async function run(){
 const tick=async d=>{depth=d;await listener({name:'lens'})}
 await tick(99);assert.equal(notes.length,0)
 await tick(90);assert.equal(notes.length,1)
 await tick(73);assert.equal(notes.length,1)
 await tick(null);assert(db[id].failed);assert.equal(notes.length,1)
 await tick(95);await tick(89);assert.equal(notes.length,2)
 delete db[id];await tick(10);assert.equal(notes.length,2)
 console.log('Monitor threshold, deduplication, failed reads, recovery, re-arming and deletion passed')
}
run().catch(e=>{console.error(e);process.exitCode=1})
