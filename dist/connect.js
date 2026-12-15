// Address-only Solana adapters. No signing, transaction or eager connect requests.
function walletSources(host,refresh){
 const supported=['Phantom','Backpack','Solflare']
 const registry=new Map()
 const api={register(...wallets){
  const added=[]
  for(const w of wallets){
   const name=supported.find(k=>k.toLowerCase()===w?.name?.toLowerCase?.())
   if(!name||!w.chains?.some(c=>c.startsWith('solana:'))||!w.features?.['standard:connect']?.connect||!w.features['standard:events']?.on||!w.features['standard:disconnect']?.disconnect)continue
   registry.set(name,w);added.push([name,w])
  }
  if(added.length)refresh()
  return ()=>{for(const [name,w] of added)if(registry.get(name)===w)registry.delete(name);refresh()}
 }}
 host.addEventListener('wallet-standard:register-wallet',e=>{try{e.detail(api)}catch{}})
 host.dispatchEvent(new CustomEvent('wallet-standard:app-ready',{detail:api}))
 const account=list=>list?.find(a=>a.chains?.some(c=>c.startsWith('solana:')))?.address
 return function find(name,standardOnly=false){
  if(!supported.includes(name))return null
  const w=registry.get(name)
  const phantom=name==='Phantom'?(host.phantom?.solana||(host.solana?.isPhantom?host.solana:null)):null
  const direct=phantom&&['connect','on','disconnect'].every(k=>typeof phantom[k]==='function')
  if(w&&(standardOnly||!direct))return {
   kind:'standard',
   icon:w.icon,
   async connect(){const result=await w.features['standard:connect'].connect();return account(result?.accounts??w.accounts)},
   disconnect:()=>w.features['standard:disconnect'].disconnect(),
   listen:fn=>w.features['standard:events'].on('change',e=>{if(e.accounts)fn(account(e.accounts))})
  }
  if(standardOnly)return null
  const p=name==='Phantom'?phantom:name==='Backpack'?
    (host.backpack?.solana||host.backpack||(host.solana?.isBackpack?host.solana:null)):host.solflare
  if(!p||typeof p.connect!=='function'||typeof p.disconnect!=='function'||typeof p.on!=='function')return null
  return {
   kind:'direct',icon:w?.icon,
   async connect(){
    const key=(await p.connect())?.publicKey?.toString(),active=p.publicKey?.toString()
    if(key&&active&&key!==active)throw Error('mismatch')
    return active||key
   },
   disconnect:()=>p.disconnect(),
   listen(fn){
    const changed=k=>fn(k?.toString()),gone=()=>fn()
    p.on('accountChanged',changed);p.on('disconnect',gone)
    return ()=>{for(const [event,cb] of [['accountChanged',changed],['disconnect',gone]])(p.off||p.removeListener)?.call(p,event,cb)}
   }
  }
 }
}
function walletSession(find,valid,notify){
 let active=null,pending=false,version=0
 function release(){
  version++;pending=false
  const previous=active;active=null
  try{previous?.stop?.()}catch{}
  if(previous)notify(null,previous.address)
 }
 return {
  get current(){return active},
  get busy(){return pending},
  cancel(){version++;pending=false},
  async connect(name,standardOnly=false){
   if(pending||active)return
   const provider=find(name,standardOnly)
   if(!provider)throw Error('missing')
   const id=++version
   pending=true
   try{
    let timer
    let address
    try{
     address=await Promise.race([provider.connect(),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('timeout')),60000)})])
    }catch(e){if(id===version)throw e;return}finally{clearTimeout(timer)}
    if(id!==version)return
    if(typeof address!=='string'||!valid(address))throw Error('address')
    const stop=provider.listen(key=>{if(id===version&&key!==address)release()})
    if(id!==version){stop?.();return}
    active={address,name,provider,stop};notify(active)
   }finally{if(id===version)pending=false}
  },
  async disconnect(){
   if(!active||pending)return
   const provider=active.provider
   release()
   await provider.disconnect()
  }
 }
}
if(typeof module!=='undefined')module.exports={walletSources,walletSession}

function walletIssue(e){
 const code=Number(e?.code??e?.error?.code??e?.cause?.code)
 const msg=String(e?.message??e??'')
 if(code===4001||/rejected|denied|cancelled|canceled/i.test(msg))return 'declined'
 if(code===4100)return 'unauthorized'
 if(code===4900||code===4901)return 'network'
 if(code===-32002||/already pending|already processing/i.test(msg))return 'pending'
 if(/locked|unlock/i.test(msg))return 'locked'
 if(/popup blocked|blocked pop/i.test(msg))return 'popup'
 if(code===-32603)return 'internal'
 if(['timeout','address','mismatch','missing'].includes(msg))return msg
 return 'other'
}
if(typeof module!=='undefined')module.exports.walletIssue=walletIssue
