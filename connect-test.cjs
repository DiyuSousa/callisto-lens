const assert=require('node:assert/strict')
const {walletSources,walletSession}=require('./dist/connect')
global.CustomEvent??=class extends Event{constructor(k,v){super(k);this.detail=v.detail}}
async function test(){
 const host=new EventTarget(),find=walletSources(host,()=>{})
 const changes=[],session=walletSession(find,a=>a==='valid',(current,old)=>changes.push([current?.name,old]))
 await assert.rejects(session.connect('Backpack'),/missing/)
 for(const name of ['Backpack','Phantom','Solflare']){
  let calls=0
  const handlers={},p={connect:async()=>{calls++;return {publicKey:'valid'}},disconnect:async()=>handlers.disconnect?.(),on:(k,f)=>handlers[k]=f,off:k=>delete handlers[k]}
  host[name.toLowerCase()]=name==='Phantom'?{solana:p}:p
  assert(find(name));assert.equal(calls,0)
  await Promise.all([session.connect(name),session.connect(name)])
  assert.equal(calls,1);assert.equal(session.current.address,'valid')
  handlers.accountChanged('other');assert.equal(session.current,null)
  await session.connect(name);await session.disconnect();assert.equal(session.current,null)
  p.connect=async()=>{throw Error('rejected')};await assert.rejects(session.connect(name),/rejected/)
  assert.equal(session.busy,false)
  p.connect=async()=>({publicKey:'invalid'});await assert.rejects(session.connect(name),/address/)
  p.connect=async()=>({publicKey:'valid'});const pending=session.connect(name);session.cancel();await pending;assert.equal(session.current,null)
 }
 let callback
 const accounts=[{address:'bad',chains:['ethereum:1']},{address:'valid',chains:['solana:mainnet']}]
 const w={name:'Backpack',chains:['solana:mainnet'],features:{'standard:connect':{connect:async()=>({accounts})},'standard:disconnect':{disconnect:async()=>{}},'standard:events':{on:(k,cb)=>{callback=cb;return ()=>{}}}}}
 host.dispatchEvent(new CustomEvent('wallet-standard:register-wallet',{detail:api=>api.register(w)}))
 await session.connect('Backpack');assert.equal(session.current.address,'valid')
 callback({accounts:[]});assert.equal(session.current,null)
 const {walletIssue}=require('./dist/connect')
 for(const [code,issue] of [[-32603,'internal'],[4001,'declined'],[4100,'unauthorized'],[4900,'network'],[-32002,'pending']]){
  assert.equal(walletIssue({code}),issue)
  assert.equal(walletIssue({error:{code:String(code)}}),issue)
 }
 let tries=0
 const direct=host.phantom.solana
 direct.connect=async()=>{tries++;return {publicKey:'valid'}}
 host.dispatchEvent(new CustomEvent('wallet-standard:register-wallet',{detail:api=>api.register({...w,name:'Phantom'})}))
 await session.connect('Phantom')
 assert.equal(tries,1);assert.equal(session.current.provider.kind,'direct')
 await session.disconnect()
 direct.connect=async()=>{throw {code:4001}}
 await assert.rejects(session.connect('Phantom'),e=>walletIssue(e)==='declined')
 assert.equal(session.current,null)
 await session.connect('Phantom',true)
 assert.equal(session.current.provider.kind,'standard')
 callback({accounts:[]});assert.equal(session.current,null)
 direct.connect=async()=>({publicKey:'valid'});direct.publicKey='changed'
 await assert.rejects(session.connect('Phantom'),/mismatch/)
 assert.equal(session.current,null)
 console.log('Simulated Phantom, Backpack, Solflare and Wallet Standard tests passed')
}
test().catch(e=>{console.error(e);process.exitCode=1})
