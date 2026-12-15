// Group split token accounts by mint. Gross shortfalls exclude better-than-market quotes.
function callistoInsight(d,y){
 const losses=new Map(),pairs=new Map()
 for(const r of d.good){
  const n=r.market-r.sale
  if(n>.000001&&!r.stable){
   let item=losses.get(r.a.mint)||{a:r.a,n:0}
   item.n+=n;losses.set(r.a.mint,item)
  }
 }
 for(const r of d.all){
  const before=y?.positions?.[r.key]
  if(before?.mint===r.a.mint&&before.id&&before.id===r.a.pool?.id&&before.depth>0&&Number.isFinite(r.depth)){
   pairs.set(before.id,{a:r.a,change:r.depth/before.depth-1})
  }
 }
 const sorted=[...losses.values()].sort((a,b)=>b.n-a.n)
 const total=sorted.reduce((n,x)=>n+x.n,0)
 const leaders=[]
 let n=0
 for(const item of sorted){if(n>=.8*total||leaders.length>=3)break;leaders.push(item);n+=item.n}
 const drop=[...pairs.values()].sort((a,b)=>a.change-b.change)[0]
 return {leaders,n,share:total?n/total:0,drop:drop?.change<=-.001?drop:null}
}
if(typeof module!=='undefined')module.exports={callistoInsight}

function poolActivity(data,mint,id){
 const v=data?.attributes
 if(!v||v.address!==id)throw Error('pool')
 const base=data.relationships?.base_token?.data?.id==='solana_'+mint
 if(!base&&data.relationships?.quote_token?.data?.id!=='solana_'+mint)throw Error('mint')
 const flow=v.transactions?.h24,volume=v.volume_usd?.h24
 const count=n=>Number.isSafeInteger(n)&&n>=0?n:null
 const buys=count(base?flow?.buys:flow?.sells),sells=count(base?flow?.sells:flow?.buys)
 const usd=volume!=null&&volume!==''&&Number.isFinite(+volume)&&+volume>=0?+volume:null
 if(usd==null&&(buys==null||sells==null))throw Error('missing')
 return {usd,buys,sells}
}
if(typeof module!=='undefined')module.exports.poolActivity=poolActivity

function walletViewKind(state,active){
 if(!state)return 'entry'
 if(state.demo)return 'demo'
 return active?.address&&state.owner===active.address?'connected':'public'
}
if(typeof module!=='undefined')module.exports.walletViewKind=walletViewKind
