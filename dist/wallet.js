// Public reads and unsigned simulation only. Raw amounts stay integers.
(()=>{
const spl='TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA',ext='TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb'
const ray='https://transaction-v1.raydium.io/',dex='https://api.dexscreener.com/token-pairs/v1/solana/'
const portions=[25,50,100], units=(a,p)=>a.raw*BigInt(p)/100n
const num=(x,d=6)=>x.toLocaleString(loc(),{maximumFractionDigits:d}),time=x=>new Date(x).toLocaleTimeString(loc())
const short=x=>x.slice(0,5)+'…'+x.slice(-4)
const button=(el,txt,fn,cls)=>{const b=node(el,'button',txt,cls);b.type='button';b.onclick=fn;return b}
const note=(el,txt,c='wm')=>node(el,'p',txt,c)
let w=null,mode='',limit=10
const fiat=()=>$('wFiat').value
function money(x){
 if(!Number.isFinite(x))return '—'
 return x.toLocaleString(loc(),{style:'currency',currency:fiat(),maximumFractionDigits:Math.abs(x)<.01?8:2})
}
function expiredFX(s){
 const stamp=s?.fx?.['usd-coin']?.last_updated_at
 return !s?.fxAt||Date.now()-s.fxAt>120000||!!(stamp>0&&Date.now()-stamp*1000>120000)
}
function convert(u){return expiredFX(w)?NaN:u*w.fx?.['usd-coin']?.[fiat().toLowerCase()]}
function value(u){const v=convert(u);return Number.isFinite(v)?money(v):num(u)+' USDC'}
const qty=(a,p=100)=>tokenAmount(units(a,p),a.dec,loc())||String(units(a,p))+' raw'
async function post(url,body){
 const r=await fetch(url,{method:'POST',credentials:'omit',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(8500)})
 if(!r.ok)throw Error('HTTP '+r.status)
 return r.json()
}
async function read(method,params){
 const endpoints=[rpcBase,'https://api.mainnet-beta.solana.com']
 if(method==='getTokenAccountsByOwner')endpoints.unshift('https://solana.api.onfinality.io/public')
 for(const url of endpoints){
  try{
   const j=await post(url,{id:1,jsonrpc:'2.0',method,params})
   if(!j.error&&j.result?.value!=null)return j.result.value
  }catch{}
 }
 throw Error('rpc')
}
function collect(owner,results){
 const rows=[]
 const sol=results[0].value
 if(Number.isSafeInteger(sol)&&sol>0)rows.push({mint:coins.SOL,raw:BigInt(sol),dec:9,sym:'SOL',native:true})
 for(const r of results.slice(1))for(const x of r.value||[]){
  const i=x.account?.data?.parsed?.info,b=i?.tokenAmount
  if(i?.owner!==owner||!mintOK(i.mint)||!mintOK(x.pubkey)||!/^\d+$/.test(b?.amount)||!Number.isInteger(b.decimals)||!BigInt(b.amount))continue
  rows.push({mint:i.mint,account:x.pubkey,raw:BigInt(b.amount),dec:b.decimals,frozen:i.state==='frozen',sym:i.mint===coins.SOL?'WSOL':Object.keys(coins).find(k=>coins[k]===i.mint)||short(i.mint)})
 }
 return rows
}
function unpackHoldings(j){
 if(!j||typeof j.tokens!=='object'||!j.tokens||Array.isArray(j.tokens)||!/^\d+$/.test(j.amount))throw Error('holdings')
 const seen=new Map()
 let invalid=0
 for(const [mint,items] of Object.entries(j.tokens)){
  if(!mintOK(mint)||!Array.isArray(items)){invalid++;continue}
  for(const x of items){
   if(!mintOK(x?.account)||!/^\d+$/.test(x.amount)||!Number.isInteger(x.decimals)||x.decimals<0||x.decimals>255||![spl,ext].includes(x.programId)){invalid++;continue}
   if(BigInt(x.amount)===0n)continue
   seen.set(x.account,{...x,mint})
  }
 }
 return {accounts:[...seen.values()],invalid,sol:j.amount}
}
async function holdings(owner){
 const r=await fetch('https://api.jup.ag/ultra/v1/holdings/'+owner,{credentials:'omit',signal:AbortSignal.timeout(12000)})
 if(!r.ok)throw Error('holdings')
 return unpackHoldings(await r.json())
}
async function verifyHoldings(s,h,sol,opts){
 const found=[],pending=new Set(),excluded=new Set()

 let next=0,checked=0
 async function worker(){
 while(next<h.accounts.length){
  const k=next;next+=10
  if(w!==s)return []
  put('wStatus',t('Conferindo contas na Solana ','Checking accounts on Solana ')+checked+' / '+h.accounts.length)
  const group=h.accounts.slice(k,k+10)
  const chain=await read('getMultipleAccounts',[group.map(x=>x.account),opts]).catch(()=>null)
  for(const [i,x] of group.entries()){
   let account=chain?.[i]
   if(account===null)continue
   if(!account?.data?.parsed?.info){
    pending.add(x.account)
    account={data:{parsed:{info:{owner:s.owner,mint:x.mint,state:x.isFrozen?'frozen':'initialized',tokenAmount:{amount:x.amount,decimals:x.decimals}}}}}
   }else{
    const info=account.data.parsed.info
    if(account.owner!==x.programId||info.owner!==s.owner||info.mint!==x.mint)continue

   }
   if(x.excludeFromNetWorth)excluded.add(x.account)
   found.push({pubkey:x.account,account})
  }
  checked+=group.length
 }
 }
 await Promise.all([worker(),worker()])
 if(w!==s)return []
 const order=new Map(h.accounts.map((x,i)=>[x.account,i]))
 found.sort((a,b)=>order.get(a.pubkey)-order.get(b.pubkey))
 const rows=collect(s.owner,[{value:sol},{value:found}])
 for(const a of rows){a.excluded=excluded.has(a.account);a.unchecked=pending.has(a.account)}
 s.discovery={verified:rows.filter(a=>a.account&&!a.unchecked).length,count:rows.filter(a=>a.account).length,invalid:h.invalid,solRpc:Number.isSafeInteger(sol)}
 if(!Number.isSafeInteger(sol)&&BigInt(h.sol)>0n)rows.unshift({mint:coins.SOL,raw:BigInt(h.sol),dec:9,sym:'SOL',native:true,unchecked:true})
 s.fail=[]
 return rows
}
async function names(s){
 const ids=[...new Set(s.rows.filter(a=>!a.paused&&!a.excluded&&a.mint!==coins.USDC).map(a=>a.mint))]
 for(let i=0;i<ids.length&&w===s;i+=30){
  try{
   const pairs=await json('https://api.dexscreener.com/tokens/v1/solana/'+ids.slice(i,i+30).join(','))
   if(w!==s)return
   for(const a of s.rows){
    if(!ids.slice(i,i+30).includes(a.mint)||a.paused)continue
    const p=pairs.filter(x=>x.baseToken?.address===a.mint&&(!a.pool||x.pairAddress===a.pool.id)).sort((a,b)=>(b.liquidity?.usd||0)-(a.liquidity?.usd||0))[0]
    if(p)observed(a,p)
    if(p?.baseToken?.symbol&&a.sym===short(a.mint))a.sym=p.baseToken.symbol.slice(0,16)
   }
   render()
  }catch{}
 }
}
async function balancesFor(s){
 const opts={commitment:'confirmed',encoding:'jsonParsed'}
 const [h,sol]=await Promise.all([holdings(s.owner).catch(async()=>{if(w!==s)return null;if(w===s)put('wStatus',t('A consulta está demorando. Tentando outra leitura…','Taking longer than expected. Retrying…'));await pause(900);return w===s?holdings(s.owner).catch(()=>null):null}),read('getBalance',[s.owner,{commitment:'confirmed'}]).catch(()=>null)])
 if(w!==s)return []
 if(h&&!h.invalid)return verifyHoldings(s,h,sol,opts)
 const rs=await Promise.allSettled([sol==null?Promise.reject(Error('SOL')):sol,...[spl,ext].map(programId=>read('getTokenAccountsByOwner',[s.owner,{programId},opts]))])
 s.fail=rs.map((r,i)=>r.status==='rejected'?['SOL','SPL','Token-2022'][i]:null).filter(Boolean)
 if(w!==s)return []
 if(s.fail.includes('SPL')||s.fail.includes('Token-2022')){
  const top=await listCoins(true,'').catch(()=>[])
  const known=[...new Set([coins.USDC,coins.JUP,coins.SOL,...s.extra,...top.map(x=>x.mint)])]
  s.symbols=new Map(top.map(x=>[x.mint,x.symbol]))
  const lookup=[]
  for(const [i,prog] of [[1,spl],[2,ext]])if(rs[i].status==='rejected'){
   for(const mint of known)lookup.push({i,mint,prog,key:await associated(s.owner,mint,prog)})
  }
  if(w!==s)return []
  try{
   const data=[]
   for(let k=0;k<lookup.length&&w===s;k+=10){
    const keys=lookup.slice(k,k+10).map(x=>x.key)
    const part=await read('getMultipleAccounts',[keys,opts]).catch(()=>null)
    if(part){s.scanned=(s.scanned||0)+part.length;data.push(...part)}
    else data.push(...keys.map(()=>null))
   }
   for(let k=0;k<data.length;k++){
    const item=data[k],{i,key,mint,prog}=lookup[k]
    if(item?.owner!==prog||item.data?.parsed?.info?.mint!==mint)continue
    rs[i].value??=[]
    rs[i].value.push({account:item,pubkey:key})
   }
  }catch{}
 }
 if(h&&s.fail.length){
  const extra=await verifyHoldings(s,h,sol,opts)
  s.fail=['Jupiter']
  return [...new Map([...extra,...collect(s.owner,rs)].map(a=>[a.account||'SOL',a])).values()]
 }
 if(s.fail.length===3&&!s.scanned)throw Error('rpc')
 return collect(s.owner,rs)
}
function rate(s){return json('https://api.coingecko.com/api/v3/simple/price?ids=solana,usd-coin,jupiter-exchange-solana&vs_currencies=usd,brl&include_24hr_change=true&include_24hr_vol=true&include_last_updated_at=true').catch(alternateRates).then(f=>{if(w===s&&f.solana?.usd>0&&f['usd-coin']?.usd>0){s.fx=f;s.fxAt=Date.now();render()}}).catch(()=>{})}
async function quote(s,a,p,onlyRay=false){
 const amount=String(units(a,p)),to=coins.USDC
 if(amount==='0'||a.frozen)return {bad:true,reason:a.frozen?'frozen':'dust'}
 if(a.mint===to)return {u:Number(amount)/1e6,provider:'USDC',at:Date.now()}
 const param=new URLSearchParams({inputMint:a.mint,outputMint:to,amount})
 try{
  const raw=await json(ray+'compute/swap-base-in?'+param+'&slippageBps=50&txVersion=V0')
  const q=parseSide('Raydium',raw,a.mint,to,amount)
  return {...q,u:Number(q.output)/1e6,raw,provider:'Raydium'}
 }catch(first){
  let reason=first.message
  if(!onlyRay&&w===s)try{
   const q=await leg('Jupiter',a.mint,to,amount,seq)
   return {...q,u:Number(q.output)/1e6,provider:'Jupiter'}
  }catch(e){if(reason!=='route'||e.message!=='route')reason='provider'}
  return {bad:true,reason:reason==='route'?'route':'provider',at:Date.now()}
 }
}
async function fetchPart(s,a,p){
 if(a.pending.has(p))return
 a.pending.add(p)
 const q=await quote(s,a,p)
 a.pending.delete(p)
 if(w!==s)return
 a.q[p]=q
 render()
}
async function load(s){
 const slow=setTimeout(()=>{if(w===s&&mode==='loading')put('wStatus',t('Aguardando confirmação da Solana. Você pode cancelar a consulta.','Waiting for Solana confirmation. You can cancel this check.'))},6000)
 try{
 s.rows=s.demo?[{native:true,mint:coins.SOL,sym:'SOL',raw:1000000000n,dec:9},{mint:coins.JUP,sym:'JUP',raw:10000000000n,dec:6}]:await balancesFor(s)
 if(w!==s)return
 clearTimeout(slow)
 s.at=Date.now()
 rate(s)
 s.rows.sort((a,b)=>Number(!!b.native)-Number(!!a.native)||Number(!!a.excluded)-Number(!!b.excluded)||Number(!!a.frozen)-Number(!!b.frozen)||Number(b.dec>0)-Number(a.dec>0))
 for(const a of s.rows){if(a.sym===short(a.mint)&&s.symbols?.get(a.mint))a.sym=s.symbols.get(a.mint);a.q={};a.pending=new Set();a.tests={}}
 mode='ready';s.analyzing=true;render()
 if(!s.rows.length){s.analyzing=false;return}
 choose(s,s.rows.find(a=>!a.frozen&&a.mint!==coins.USDC)||s.rows[0])
 s.analyzing=true
 await Promise.allSettled([names(s),pricesFor(s),batch(s)])
 s.analyzing=false;if(s===w)render()
 }catch(e){if(w===s){mode='error';render()}}
}
async function batch(s){
 if(s.loading)return
 s.loading=true;s.stop=false;render()
 const rows=s.rows.filter(a=>!a.excluded&&!a.frozen&&!a.q[100]&&!a.pending.has(100))
 async function runner(){
 while(rows.length){
  if(w!==s||s.stop)break
  const a=rows.shift()
  if(!a.q[100]&&!a.pending.has(100))await fetchPart(s,a,100)
  await pause(550)
 }}
 await Promise.all([runner(),runner()])
 s.loading=false;if(w===s)render()
}
async function getReference(s,a){
 if(a.refBusy||a.mint===coins.USDC||a.native||a.mint===coins.SOL)return
 if(a.reference&&Date.now()-a.reference.at<35000)return
 if(a.mint===coins.JUP&&s.fx?.['jupiter-exchange-solana']?.usd>0)return
 a.refBusy=true
 try{a.reference=await walletReference(a.mint)}
 finally{a.refBusy=false;if(w===s&&s.a===a)render()}
}
function choose(s,a){
 s.a=a;render()
 if(!a.frozen){
 getReference(s,a)
 for(const p of [100,25,50])if(!a.q[p]&&(![25,50].includes(p)||a.mint!==coins.USDC))fetchPart(s,a,p)
 if(a.mint!==coins.USDC&&!a.pool&&!a.checking)pool(s,a)
 }
}
async function pool(s,a){
 a.checking=true
 try{
 const list=(await json(dex+a.mint)).filter(x=>x.baseToken?.address===a.mint&&mintOK(x.pairAddress)&&Number.isFinite(x.liquidity?.usd)&&x.liquidity.usd>=0)
 const x=a.pool?list.find(x=>x.pairAddress===a.pool.id):list.sort((l,r)=>r.liquidity.usd-l.liquidity.usd)[0]
 if(!x)throw Error()
 const depth=x.liquidity.usd
 if(!a.pool&&depth>0)a.pool={id:x.pairAddress,start:depth,since:Date.now()}
 if(!a.pool)throw Error()
 Object.assign(a.pool,{depth,at:Date.now(),price:Number(x.priceUsd)})
 if(a.sym===short(a.mint))a.sym=String(x.baseToken.symbol||a.sym).slice(0,15)
 a.poolError=false
 }catch{a.poolError=true}
 a.checking=false
 if(w===s)render()
}
function unsignedMessage(tx,owner){
 const bin=atob(tx),b=Uint8Array.from(bin,c=>c.charCodeAt(0))
 if(b.length>1232||b.length<135||b[0]!==1||b.slice(1,65).some(Boolean))throw Error('format')
 const m=b.slice(65),off=m[0]===128?1:0
 if(m[off]!==1||encodeKey(m.slice(off+4,off+36))!==owner)throw Error('payer')
 return btoa(bin.slice(65))
}
async function simulate(s,a,p){
 if(s.demo||a.testing||a.frozen)return
 a.testing=p
 const test=a.tests[p]={state:'busy'}
 render()
 try{
 rate(s)
 const q=await quote(s,a,p,true)
 if(w!==s)return
 if(!q.raw){test.state='noRay';return}
 a.q[p]=q;test.q=q
 const body={wallet:s.owner,swapResponse:q.raw,txVersion:'V0',computeUnitPriceMicroLamports:'50000',wrapSol:!!a.native,unwrapSol:false}
 if(!a.native)body.inputAccount=a.account
 const j=await post(ray+'transaction/swap-base-in',body)
 if(!j.success||!j.data?.length){test.state='build';return}
 if(j.data.length!==1){test.state='multi';return}
 const tx=j.data[0].transaction,msg=unsignedMessage(tx,s.owner)
 if(w!==s)return
 const sim=await read('simulateTransaction',[tx,{encoding:'base64',commitment:'confirmed',sigVerify:false,replaceRecentBlockhash:true}])
 if(sim.err!==null){test.state='failed';test.reason=JSON.stringify(sim.err).slice(0,150);return}
 test.state='ok';test.at=Date.now()
 test.fee=sim.fee??await read('getFeeForMessage',[msg,{commitment:'confirmed'}]).catch(()=>null)
 if(!Number.isSafeInteger(test.fee)||test.fee<0)test.fee=null
 }catch{test.state='unknown'}
 finally{a.testing=0;if(w===s)render()}
}
function showTest(el,r){
 const msg={
 busy:t('Testando na Solana…','Testing on Solana…'),
 noRay:t('Sem cotação Raydium para testar.','No Raydium quote to test.'),
 build:t('A Raydium não montou a troca. Verifique saldo, conta e rota.','Raydium could not build this swap. Check funds, account and route.'),
 multi:t('A rota exige várias transações. Não foi possível testar a sequência.','Multiple transactions required. Sequence not tested.'),
 failed:t('A simulação falhou. Confira o saldo em SOL para taxas e a rota.','Simulation failed. Check available SOL for fees and route.'),
 unknown:t('Não foi possível validar a transação ou consultar a rede. Resultado inconclusivo.','Could not validate the transaction or reach the network. Inconclusive.'),
 ok:t('Passou na simulação','Simulation passed')}
 const box=node(el,'div',null,'wtest')
 node(box,'b',msg[r.state]+(r.at?' · '+time(r.at):''),r.state==='ok'?'wgood':r.state==='failed'?'wbad':'wwarn')
 if(r.reason){
 const details=node(box,'details');node(details,'summary',t('Código da rede','Network code'));node(details,'small',r.reason)
 }
 if(r.state!=='ok')return
 if(r.fee==null){note(box,t('Taxa e líquido indisponíveis.','Fee and net unavailable.'));return}
 const sol=r.fee/1e9,fee=sol*w.fx?.solana?.[fiat().toLowerCase()],net=convert(r.q.u)-fee
 note(box,t('Taxa de rede ','Network fee ')+num(sol,9)+' SOL · '+money(fee))
 node(box,'b',t('Líquido estimado após rede ','Est. net after network fee ')+money(net))
 note(box,t('Cotação menos taxa em SOL. Não desconta depósitos para abrir contas, saques ou impostos.','Quote less SOL fee. Account rent deposits, withdrawals and taxes excluded.'))
}
function detail(el,s,a){
 const box=node(el,'div',null,'wbox');box.id='wDetail'
 node(box,'h3',qty(a)+' '+a.sym)
 if(!a.native){
 const id=node(box,'small',t('Token ','Mint '))
 external(id,'https://solscan.io/token/'+a.mint,a.mint)
 if(a.account)external(box,'https://solscan.io/account/'+a.account,t('Conta ','Account ')+short(a.account)+' ↗')
 }
 if(a.mint!==coins.USDC&&!a.frozen&&!a.excluded&&!a.unchecked){
  button(box,t('Simular venda deste saldo →','Model sale of this balance →'),()=>modelHolding(a),'modelBalance')
 }
 if(a.frozen)return note(box,t('Esta conta está congelada. Venda não testada.','This account is frozen. Sale not tested.'),'wbad')
 if(a.mint===coins.USDC)return note(box,t('Saldo já em USDC. Não há troca a simular.','Already in USDC. No swap needed.'))
 const bar=node(box,'div',null,'wbar')
 node(bar,'b',t('Venda em USDC','Sale to USDC'))
 const renew=button(bar,t('Recotar','Refresh quotes'),()=>{
 a.q={};a.tests={};rate(s);choose(s,a);poolIfFree(s,a)
 })
 renew.disabled=!!a.testing||!!a.pending.size
 const gapPercent=(v,signed=false)=>v.toLocaleString(loc(),{style:'percent',maximumFractionDigits:3,signDisplay:signed?'exceptZero':'auto'})
 const info=Health.profile(a,s,Date.now()),current=info.ref
 const compare=p=>info.refOld||info.fxOld||Date.now()-Math.min(a.q[p]?.at||0,current?.at||0,s.fxAt||0)>120000?null:referenceGap(units(a,p),a.dec,current?.price,s.fx?.['usd-coin']?.usd,a.q[p]?.u)
 if(current&&s.fx){
 const card=node(box,'div',null,'cg-benchmark')
 const caption=node(card,'div',null,'cg-by')
 credit(caption,current.source,t('Preço de referência por','Price data by'))
 node(caption,'time',time(current.at))
 const stats=current.stats
 if(current.source==='CoinGecko'&&stats){
  if(Number.isFinite(stats.usd_24h_change))note(card,t('Preço em USD · 24 h ','USD price · 24h ')+delta(stats.usd_24h_change))
  if(Number.isFinite(stats.usd_24h_vol))note(card,t('Volume global · 24 h ','Global volume · 24h ')+dollars(stats.usd_24h_vol))
  if(stats.last_updated_at)note(card,t('Atualização na fonte · ','Provider update · ')+fullTime(stats.last_updated_at*1000))
 }
 const unit=fiat()==='BRL'?current.price*s.fx['usd-coin'].brl/s.fx['usd-coin'].usd:current.price
 const total=unit*Number(a.raw)/10**a.dec
 const gap=compare(100)
 const pair=node(card,'div',null,'cg-pair')
 const stat=(text,v,cls)=>{const cell=node(pair,'div');node(cell,'small',text);node(cell,'b',v,cls)}
 stat(t('Saldo a preço de mercado','Balance at market price'),info.refOld||info.fxOld?'—':money(total))
 stat(t('Cotação de venda total','Full sale quote'),gap?value(a.q[100].u):'—','wgood')
 if(gap){
  const diff=gap.diff
  note(card,Math.abs(diff)<1e-9?t('Valores iguais.','Matching values.'):'≈ '+value(Math.abs(diff))+t(diff<0?' abaixo da referência':' acima da referência',diff<0?' below reference':' above reference')+' ('+gapPercent(Math.abs(gap.relative))+')','cg-gap')
 }
 note(card,t('Preço de mercado × saldo. A cotação considera o tamanho da venda e a rota. Horários diferentes também afetam a comparação.','Market price × balance. The quote accounts for sale size and routing. Timing can also affect the comparison.'))
 if(info.refOld||info.fxOld)note(card,t('Dados vencidos. Atualize antes de comparar.','Data expired. Refresh before comparing.'),'wwarn')
 else if(Date.now()-Math.min(current.at,s.fxAt)>60000)note(card,t('Referência ou câmbio com mais de 1 minuto. Recote.','Reference or FX over a minute old. Refresh quotes.'),'wwarn')
 }else if(a.refBusy)note(box,t('Consultando preço de referência…','Checking market reference…'))
 else note(box,t('Sem referência para comparar com a venda.','No market reference for this comparison.'))
 for(const p of portions){
 const q=a.q[p],line=node(box,'div',null,'wline'),l=node(line,'div'),r=node(line,'div')
 node(l,'b',p+'%');node(l,'small',qty(a,p)+' '+a.sym)
 if(!units(a,p)){node(r,'small',t('Abaixo da unidade mínima','Below minimum unit'));continue}
 if(!q||q.bad){node(r,'small',q?t('Cotação indisponível','Quote unavailable'):t('Cotando…','Quoting…'));continue}
 node(r,'b','≈ '+value(q.u),'wgood')
 node(r,'small',num(q.u)+' USDC · '+q.provider+' · '+time(q.at))
 const lineGap=compare(p)
 if(lineGap)node(r,'small',t('Diferença ','Gap ')+gapPercent(lineGap.relative,true)+t(' vs. referência',' vs reference'),'refDelta')
 if(Date.now()-q.at>60000)node(r,'small',t('Há mais de 1 min · recote','Over 1 min old · refresh'),'wwarn')
 if(!s.demo){
 const b=button(l,t('Testar na rede','Test on-chain'),()=>simulate(s,a,p));b.disabled=!!a.testing
 b.setAttribute('aria-label',b.textContent+' '+p+'%')
 }
 if(a.tests[p])showTest(box,a.tests[p])
 }
 note(box,t('Cenários independentes, antes da taxa de rede. A rota já inclui os custos da troca.','Independent scenarios before network fees. Swap costs are reflected in route quotes.'))
 if(a.native)note(box,t('Vender 100% do SOL pode falhar por faltar SOL para taxas.','Selling all SOL may leave too little SOL for fees.'),'wwarn')
 if(!s.demo)note(box,t('O teste recota na Raydium com tolerância de 0,5% e simula sem assinatura. Não garante execução.','Tests refresh the Raydium quote with 0.5% slippage tolerance and simulate unsigned. Execution is not guaranteed.'))
 const m=node(box,'div',null,'wbar')
 node(m,'b',t('Alerta de liquidez','Liquidity alert'))
 const sel=node(m,'select');sel.setAttribute('aria-label',t('Queda de liquidez','Liquidity drop'))
 for(const v of [5,10,20,30]){const o=node(sel,'option','−'+v+'%');o.value=v}
 sel.value=limit;sel.onchange=()=>{limit=+sel.value;render()}
 const h=a.pool
 if(h){
 const diff=h.depth/h.start-1
 const info=node(box,'small')
 external(info,'https://dexscreener.com/solana/'+h.id,'DEX Screener ↗')
 info.append(' · '+dollars(h.depth)+' · '+pct(diff)+t(' desde ',' since ')+time(h.since)+' · '+time(h.at))
 if(alerted(a)){
 const alert=node(box,'div',null,'wbad');alert.setAttribute('role','alert')
 alert.textContent=t('Atenção, a liquidez deste par caiu ','Alert, this pool’s liquidity fell ')+pct(-diff)
 }
 }
 if(a.poolError)note(box,t('Leitura indisponível. Confira o horário da última consulta.','Reading unavailable. Check the last update time.'),'wwarn')
 else if(a.checking)note(box,t('Consultando par…','Checking pool…'))
 const controls=node(box,'div',null,'wbar')
 button(controls,a.paused?t('Retomar','Resume'):t('Pausar','Pause'),()=>{a.paused=!a.paused;if(!a.paused)poolIfFree(s,a);render()})
 button(controls,t('Verificar agora','Check now'),()=>poolIfFree(s,a)).disabled=a.checking
 if(h){
 const panel=node(box,'div',null,'cg-benchmark')
 const fresh=a.activity?.id===h.id&&Date.now()-a.activity.at<=120000
 if(fresh){
  const v=a.activity
  credit(panel,v.source,t('Atividade do par · 24 h','Pool activity · 24h'))
  if(v.usd!=null)note(panel,t('Volume ','Volume ')+dollars(v.usd))
  if(v.buys!=null&&v.sells!=null)note(panel,num(v.buys)+t(' compras · ',' buys · ')+num(v.sells)+t(' vendas',' sells'))
  note(panel,t('Somente este par. Consulta às ','This pool only. Checked at ')+time(v.at))
 }else{
  if(a.flowError)note(panel,t('Atividade do par indisponível.','Pool activity unavailable.'))
  button(panel,a.flowBusy?t('Consultando…','Checking…'):t('Ver atividade do par em 24 h','View 24h pool activity'),async()=>{
   a.flowBusy=true;a.flowError=false;render()
   for(const [source,base] of [['CoinGecko',cgRoot+'onchain/'],['GeckoTerminal','https://api.geckoterminal.com/api/v2/']]){
    if(w!==s)break
    try{
     const result=await json(base+'networks/solana/pools/'+h.id)
     a.activity={...poolActivity(result.data,a.mint,h.id),id:h.id,source,at:Date.now()}
     break
    }catch{}
   }
   a.flowBusy=false;a.flowError=!a.activity||Date.now()-a.activity.at>120000
   if(w===s)render()
  }).disabled=!!a.flowBusy
 }
 const config={id:h.id,start:h.start,name:a.sym,limit,en}
 const tools=node(box,'div',null,'wbar')
 const open=node(tools,'a',t('Abrir monitor independente','Open standalone monitor'))
 open.href='monitor.html#'+encodeURIComponent(JSON.stringify(config))
 open.target='_blank';open.rel='noopener noreferrer';open.id='wIndependent'
 if(document.documentElement.dataset.lensMonitor==='ready'){
  const b=button(tools,t('Monitorar no Chrome','Watch in Chrome'),()=>{});b.id='wExtension';b.dataset.config=JSON.stringify(config)
  const status=node(box,'small',a.saved||'');status.id='wExtState'
  new MutationObserver(()=>{a.saved=status.textContent}).observe(status,{childList:true,characterData:true,subtree:true})
 }else{
  const guide=node(box,'details')
  node(guide,'summary',t('Alertas com as abas fechadas','Alerts with tabs closed'))
  const down=node(guide,'a',t('Baixar extensão para Chrome (.zip)','Download Chrome extension (.zip)'))
  down.href='callisto-monitor.zip';down.download='callisto-monitor.zip'
  note(guide,t('Extraia o ZIP. No Chrome, abra chrome://extensions, ative o modo do desenvolvedor e escolha Carregar sem compactação. Selecione a pasta extraída. Reabra este site no Chrome e clique em Monitorar no Chrome.','Unzip the file. Open chrome://extensions in Chrome, enable Developer mode, select Load unpacked and choose the extracted folder. Reopen this site in Chrome and select Watch in Chrome.'))
  note(guide,t('A extensão local guarda o par e o limite, sem dados da carteira. Consulta o DEX Screener a cada minuto com o Chrome em execução. Libere notificações no sistema. Para parar, abra a extensão.','The local extension stores the pair and threshold, without wallet data. It checks DEX Screener every minute while Chrome runs. Allow system notifications. Open the extension to stop.'))
 }
 note(box,t('O monitor continua ao fechar a página principal. Mantenha a janela dele aberta. Para trocar o limite, abra o monitor novamente.','The monitor continues after you close this page. Keep its window open. Reopen it to change the threshold.'))
 }
 note(box,t('Alerta na tela a cada 60 s para o par do ativo selecionado, enquanto esta página estiver aberta. Compara com a primeira leitura. O preço também altera a liquidez em dólar.','On-screen checks every 60 s for the selected asset’s pool while this page is open. Compared to first reading. Prices also affect USD liquidity.'))
}
const alerted=a=>a.pool&&a.pool.depth*100<=a.pool.start*(100-limit)
function poolIfFree(s,a){if(!a.checking)pool(s,a)}
let page='home',storageError=false
const cacheKey='lens.v1'
let saved={}
try{saved=JSON.parse(localStorage.getItem(cacheKey)||'{}')||{}}catch{}
const persist=()=>{try{localStorage.setItem(cacheKey,JSON.stringify(saved));storageError=false;return true}catch{storageError=true;return false}}
const savePref=(key,x)=>{try{localStorage.setItem('lens.'+key,x)}catch{}}
const fullTime=x=>new Date(x).toLocaleString(loc(),{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})
const pages={home:'navWallet',scan:'navSol',markets:'navWorld',alerts:'navAlerts'}
function gotoLens(key){
 page=key
 for(const [name,id] of Object.entries(pages)){
  $(name+'View').hidden=name!==key
  $(id).setAttribute('aria-current',name===key?'page':'false')
 }
 if(key==='markets'&&!boardBusy&&Date.now()-boardAt>60000)refreshBoard()
 if(key==='alerts'||key==='home')render()
 window.scrollTo({top:0,behavior:'instant'})
}
if(typeof window!=='undefined')window.gotoLens=gotoLens
function entryView(s){
 $('methodLink').href=en?'methodology.html#en':'methodology.html'
 label('methodLink','Metodologia','Methodology')
 label('onlineStatus','Sem conexão. Atualize ao reconectar.','Offline. Refresh after reconnecting.')
 $('onlineStatus').hidden=navigator.onLine!==false
 label('navWallet','Carteira','Wallet')
 label('navAlerts','Alertas','Alerts')
 label('privacyHead','Como protegemos seu endereço','How we handle your address')
 const ready=mode==='ready',mine=walletViewKind(s,session.current)==='connected'
 const connected=!!session.current
 const reportTitle=s?.demo?t('Demonstração','Demo wallet'):mine?t('Minha carteira','My wallet'):t('Carteira pública','Public wallet')
 put('wTitle',ready?reportTitle:t('Quanto vale sua carteira de verdade?','What is your wallet really worth?'))
 label('scanLabel','Escolha a simulação','Choose a simulation')
 label('wIntro','Compare o saldo de mercado com o que você poderia receber se vendesse agora.','Compare market value with what you could receive if you sold now.')
 label('wKicker','Endereço Solana','Solana address')
 label('walkthrough','▷ Assistir ao vídeo','▷ Watch video')
 label('wDemo','Explorar carteira de exemplo →','Explore demo wallet →')
 label('wRead','Analisar carteira →','Analyze wallet →')
 label('safeKey','Só leitura · Consulta pública via Jupiter e Solana','Read only · Public lookup via Jupiter and Solana')
 label('exampleTag','EXEMPLO GRAVADO','RECORDED EXAMPLE')
 label('exampleCoins','1 SOL + 10.000 JUP','1 SOL + 10,000 JUP')
 label('exampleStory','Na demonstração gravada, a cotação chegou a 98,95% do valor de mercado. JUP explicou quase toda a diferença.','In this recorded example, quotes covered 98.95% of market value. JUP accounted for nearly all of the gap.')
 label('exampleOpen','Entenda a nota ↗','How scoring works ↗')
 $('exampleOpen').onclick=()=>$('methodLink').click()
 $('pasteKey').title=t('Colar endereço','Paste address')
 $('pasteKey').setAttribute('aria-label',$('pasteKey').title)
 $('wKey').placeholder=t('Cole o endereço público','Paste public address')
 $('wKey').setAttribute('aria-label',t('Endereço público da Solana','Public Solana address'))
 $('portfolio').classList.toggle('hasReport',ready)
 $('wForm').hidden=ready
 $('wKicker').hidden=ready
 $('sampleStrip').hidden=ready||mode==='loading'
 $('savedBar').hidden=ready
 $('wRead').disabled=$('wDemo').disabled=mode==='loading'
 const compact=$('activeWallet');compact.replaceChildren();compact.hidden=!ready
 if(ready){
  if(!s.demo){
   const id=button(compact,(mine?session.current.name+' · ':'')+short(s.owner),()=>{
   if(mine)$('connectWallet').click()
   else copyOwner(s,id)
  },'ownerId')
   id.title=s.owner;button(compact,t('Copiar','Copy'),e=>copyOwner(s,e.currentTarget))}
  button(compact,s.demo?t('Sair do exemplo','Exit demo'):t('Trocar','Switch'),resetAddress)
  button(compact,'↻',()=>{shortCache.clear();if(!s.demo)$('wKey').value=s.owner;start(s.demo,s.extra)},'renew').setAttribute('aria-label',t('Atualizar saldos','Refresh balances'))
 }
 paintWallet();const bar=$('savedBar');bar.replaceChildren()
 const owners=Object.keys(saved).filter(mintOK)
 if(owners.length){
  node(bar,'small',t('Favoritas neste dispositivo','Favorites on this device'))
  for(const owner of owners){
   const b=button(bar,'★ '+saved[owner].name,()=>{$('wKey').value=owner;start(false)},'fav')
   b.title=owner
   button(bar,'×',()=>{if(confirm(t('Remover esta favorita e apagar o histórico neste dispositivo?','Remove favorite and delete its local history?'))){if(watch?.owners.includes(owner))watch=null;delete saved[owner];persist();render()}},'remove').setAttribute('aria-label',t('Excluir ','Remove ')+saved[owner].name)
  }
 }
 if(storageError)note(bar,t('Armazenamento local indisponível ou cheio.','Device storage unavailable or full.'),'wwarn')
 if(owners.length&&!ready)button(bar,t('Apagar favoritos e histórico','Clear favorites and history'),()=>{
  if(!confirm(t('Apagar todas as carteiras favoritas e seu histórico neste navegador?','Delete all favorite wallets and their history in this browser?')))return
  try{localStorage.removeItem(cacheKey);saved={};watch=null;storageError=false}catch{storageError=true}
  render()
 })
 if(connected&&!mine&&!ready)button(bar,t('Voltar à minha carteira','Return to my wallet'),()=>{$('wKey').value=session.current.address;start(false)})
}
function resetAddress(){
 w=null;mode='';$('wKey').value='';render();gotoLens('home');$('wKey').focus({preventScroll:true})
}
async function copyOwner(s,b){
 try{await navigator.clipboard.writeText(s.owner);b.textContent=t('Copiado','Copied');setTimeout(()=>{if(w===s)render()},1600)}
 catch{put('wStatus',s.owner)}
}
function observed(a,p){
 const depth=p?.liquidity?.usd
 if(!mintOK(p?.pairAddress||'')||p.baseToken?.address!==a.mint||!Number.isFinite(depth)||depth<0)return
 if(!a.pool&&depth>0)a.pool={id:p.pairAddress,start:depth,since:Date.now()}
 if(a.pool?.id!==p.pairAddress)return
 Object.assign(a.pool,{depth,at:Date.now(),price:+p.priceUsd})
 a.poolError=false
}
async function pricesFor(s){
 const ids=[...new Set(s.rows.filter(a=>!a.excluded&&!Object.values(coins).includes(a.mint)).map(a=>a.mint))]
 for(let i=0;i<ids.length&&s===w;i+=25){
  const group=ids.slice(i,i+25)
  let pending=group
  for(const kind of ['spot','chain','terminal']){
   if(!pending.length||s!==w)break
   const addresses=pending.join(',')
   const url=kind==='spot'?cgRoot+'simple/token_price/solana?contract_addresses='+addresses+'&vs_currencies=usd&include_24hr_change=true&include_24hr_vol=true&include_last_updated_at=true':(kind==='chain'?cgRoot+'onchain/':'https://api.geckoterminal.com/api/v2/')+'simple/networks/solana/token_price/'+addresses
   try{
    const data=await json(url)
    if(w!==s)return
    pending=pending.filter(mint=>{
     const price=positiveRef(kind==='spot'?data[mint]?.usd:data.data?.attributes?.token_prices?.[mint])
     if(!price)return true
     for(const a of s.rows)if(a.mint===mint)a.reference={stats:data[mint],price,source:kind==='terminal'?'GeckoTerminal':'CoinGecko',at:Date.now()}
     return false
    })
    render()
   }catch{}
  }
  await pause(500)
 }
}
function priorFor(s){
 const log=s.demo?s.log:saved[s.owner]?.log
 if(!log)return {}
 const yesterday=log.find(x=>Health.day(x.at)===Health.previousDay(Date.now()))
 return {log,yesterday,prior:yesterday||log.find(x=>x.at<s.at)}
}
function issues(d,s){
 const {prior}=priorFor(s)
 const list=[]
 for(const r of d.all){
  const a=r.a,changes=Health.changes(r,prior)
  const add=(rank,msg)=>list.push({rank,msg,r})
  if(a.frozen)add(0,t('Conta congelada na rede.','Account frozen on-chain.'))
  if(a.excluded)add(2,t('Sinalizado pela Jupiter e excluído da soma.','Flagged by Jupiter and excluded from totals.'))
  if(a.unchecked)add(2,t('Saldo sem confirmação na rede.','Balance not verified on-chain.'))
  for(const p of portions)if(a.tests[p]?.state==='failed')add(0,t('A simulação falhou para ','Simulation failed for ')+p+'%.')
  if(a.q[100]?.reason==='route')add(1,t('As duas fontes informaram que não encontraram uma rota para este valor.','Neither provider found a route for this amount.'))
  else if(a.q[100]?.bad&&!a.frozen)add(2,changes.lost?t('Antes havia cotação. Agora não foi possível confirmar uma oferta.','Previously quoted. A new quote could not be confirmed.'):t('Sem cotação confirmada. Pode ser falta de rota ou falha na consulta.','No confirmed quote. The route or provider may be unavailable.'))
  if(changes.returned)add(3,t('Cotação disponível novamente.','Quote available again.'))
  if(r.old)add(2,t('Dados antigos. Atualize para incluir na soma.','Stale data. Refresh to include in totals.'))
  else if(r.sale&&!r.market)add(2,t('Cotação sem preço de referência.','Quote without a market reference.'))
  if(r.gap>=.03)add(1,t('Venda abaixo do mercado em ','Quote below market by ')+pct(r.gap)+'.')
  if(changes.gap>=.01)add(1,t('A diferença piorou ','Gap worsened by ')+num(changes.gap*100,2)+' p.p.')
  if(changes.gap<=-.01)add(3,t('A diferença melhorou ','Gap improved by ')+num(-changes.gap*100,2)+' p.p.')
  if(r.depth&&a.pool.start>0){
   const session=1-a.pool.depth/a.pool.start
   const drop=Math.max(session,changes.drop||0)
   if(drop>=.001)add(drop*100>=limit-.00001?1:2,t('Liquidez do par caiu ','Pool liquidity fell ')+pct(drop)+(drop===session?t(' desde a primeira leitura.',' since the first reading.'):t(' desde ',' since ')+fullTime(prior.at)))
  }
 }
 return list.sort((a,b)=>a.rank-b.rank)
}
function selectPosition(s,a){
 s.query='';s.detailOpen=true;s.pane='assets'
 choose(s,a)
 $('wDetail')?.scrollIntoView({block:'start'})
}
function alertsPanel(d,s){
 const host=$('alertBody');host.replaceChildren()
 const alerts=d?issues(d,s):[]
 put('navAlerts',t('Alertas','Alerts')+(alerts.length?' · '+alerts.length:''))
 if(page!=='alerts')return
 watchPanel(host)
 const panel=node(host,'section')
 label('alertTitle','Central de alertas','Alert center')
 label('alertIntro','Veja mudanças de liquidez, falhas de venda e diferenças de preço na sua carteira.','Track liquidity changes, failed simulations and price gaps in your wallet.')
 const stats=$('alertSummary');stats.replaceChildren()
 if(d){
  for(const [title,items] of [[t('Prioridade','Priority'),alerts.filter(x=>x.rank<2)],[t('Avisos','Notices'),alerts.filter(x=>x.rank===2)],[t('Melhorias','Improvements'),alerts.filter(x=>x.rank===3)]]){
   const cell=node(stats,'div');node(cell,'strong',String(items.length));node(cell,'small',title)
  }
 }
 node(panel,'h2',d?t('Nesta leitura','Current reading'):t('Como funciona','How it works'))
 if(!d){
  note(stats,t('Analise sua carteira para ver os alertas.','Analyze your wallet to see alerts.'))
  note(panel,t('Os avisos usam as cotações disponíveis e a liquidez dos pares no DEX Screener. A comparação com ontem requer uma leitura salva.','Alerts use available quotes and DEX Screener pool liquidity. Comparing with yesterday requires a saved reading.'))
  button(stats,t('Abrir carteira','Open wallet'),()=>gotoLens('home'))
  return
 }
 note(panel,(s.demo?t('Demonstração','Demo'):short(s.owner))+' · '+fullTime(s.at)+t(' · Queda de liquidez configurada em ',' · Pool drop threshold ')+limit+'%')

 if(!alerts.length){
  const quiet=node(panel,'div',null,'noAlerts')
  node(quiet,'b',t('Sem alertas nesta leitura','No alerts for this reading'))
  note(quiet,t('Verificamos apenas os dados disponíveis. Uma queda de liquidez ou uma cotação perdida aparecerá aqui.','Only available data is checked. Liquidity drops and missing quotes will appear here.'))
 }
 for(const {rank,msg,r} of alerts){
  const btn=button(panel,'',()=>{gotoLens('home');selectPosition(s,r.a)},'issue level'+rank)
  node(btn,'b',r.a.sym+' · '+short(r.a.mint));node(btn,'span',msg)
 }
 const rules=node(panel,'details',null,'hx')
 node(rules,'summary',t('Critérios dos alertas','Alert criteria'))
 note(rules,t('Monitoramos os pares encontrados no DEX Screener. Também destacamos diferenças de venda a partir de 3%, mudanças de 1 ponto percentual e testes que falharam. Um aviso não comprova fraude.','We monitor available DEX Screener pools and highlight gaps from 3%, changes of 1 percentage point and failed tests. An alert does not prove fraud.'))
 button(panel,t('Voltar à carteira','Back to wallet'),()=>gotoLens('home'))
}
function historyUI(el,d,s){
 const hist=node(el,'div',null,'hx')
 const {log=[],yesterday,prior}=priorFor(s)
 node(hist,'h3',t('Histórico da carteira','Wallet history')+' · '+(yesterday?t('Ontem ','Yesterday ')+pct(yesterday.recovery):t('Sem leitura de ontem','No reading yesterday')))
 const item=s.demo?s:saved[s.owner]
 note(hist,s.demo?t('Demonstração. As leituras ficam só nesta sessão.','Demo readings last for this session only.'):t('Salve a carteira como favorita para manter até 30 leituras diárias neste navegador. O histórico inclui endereços e valores.','Save as a favorite to keep up to 30 daily readings in this browser. History includes addresses and values.'))
 if(item){
  if(!s.demo){
   const line=node(hist,'label',null,'optIn'),check=node(line,'input')
   check.type='checkbox';check.checked=!!item.auto
   check.onchange=()=>{item.auto=check.checked;if(!persist())item.auto=!check.checked;render()}
   node(line,'span',t('Salvar a primeira análise completa do dia neste navegador ao consultar esta carteira.','Save the first complete analysis of each day in this browser when checking this wallet.'))
  }
  const b=button(hist,t('Salvar leitura de hoje','Save today’s reading'),()=>{
   item.log=[Health.snapshot(d),...log.filter(x=>Health.day(x.at)!==Health.day(Date.now()))].slice(0,30)
   if(!s.demo)persist();else demoLog=item.log
   render()
  })
  b.disabled=!d.good.length
  note(hist,t('Uma leitura por dia. Salvar novamente substitui a de hoje.','One reading per day. Saving again replaces today’s reading.'))
 }
 if(prior&&d.recovery!=null){
  const same=Health.comparable(d,prior)
  note(hist,same?t('Variação da recuperação desde ','Recovery change since ')+fullTime(prior.at)+' · '+num((d.recovery-prior.recovery)*100,2)+' p.p.':t('A cobertura mudou. As porcentagens não são diretamente comparáveis.','Coverage changed. Ratios are not directly comparable.'))
 }
 for(const x of log){
  const line=node(hist,'div',null,'wline')
  node(line,'b',fullTime(x.at)+' · '+pct(x.recovery)+' · Callisto Score '+(x.score??'—'))
  node(line,'span',dollars(x.market)+' → '+dollars(x.sale)+' · '+x.n+'/'+x.count)
 }
 if(log.length){
  const sorted=[...log].reverse()
  const plot=node(hist,'div',null,'chart20')
  hist.insertBefore(plot,hist.querySelector('.wline'))
  const tabs=node(plot,'div',null,'chartSelect')
  for(const [key,name] of [['recovery',t('Recuperação','Recovery')],['score','Callisto Score'],['worth',t('Saldo','Balance')]]){
   const btn=button(tabs,name,()=>{s.metric=key;render()})
   btn.setAttribute('aria-pressed',String((s.metric||'recovery')===key))
  }
  const metric=s.metric||'recovery'
  const format=v=>!Number.isFinite(v)?'—':metric==='worth'?dollars(v):metric==='score'?v+'/100':pct(v)
  const label=node(plot,'b')
  const details=i=>{const x=sorted[i];label.textContent=fullTime(x.at)+' · '+format(x[metric])+' · '+x.n+'/'+x.count}
  details(sorted.length-1)
  const max=Math.max(metric==='score'?100:metric==='recovery'?1:.01,...sorted.map(x=>x[metric]||0))
  const bars=node(plot,'div',null,'bars20')
  sorted.forEach((x,i)=>{
   const v=x[metric],bar=button(bars,'',()=>details(i))
   bar.setAttribute('aria-label',fullTime(x.at)+' · '+format(v))
   bar.onfocus=bar.onmouseenter=()=>details(i)
   const fill=node(bar,'i')
   fill.style.height=(Number.isFinite(v)?Math.max(2,v/max*100):1)+'%'
   if(!Number.isFinite(v))fill.style.background='#70778e'
  })
  const dates=node(plot,'div',null,'spread')
  for(const x of new Set([sorted[0],sorted.at(-1)]))node(dates,'small',new Date(x.at).toLocaleDateString(loc(),{month:'short',day:'numeric'}))
  note(plot,t('Toque em uma barra para ver a leitura. A cobertura pode variar entre os dias.','Tap a bar to inspect a reading. Coverage can vary between days.'))
  const week=log.find(x=>{const last=new Date();last.setDate(last.getDate()-7);return Health.day(x.at)===Health.day(last)})
  if(week&&Health.comparable(d,week))note(hist,t('Mudança em 7 dias · ','7-day change · ')+num((d.recovery-week.recovery)*100,2)+' p.p.')
  button(hist,t('Exportar histórico CSV','Export history CSV'),()=>{
   const rows=log.map(x=>[new Date(x.at).toISOString(),x.worth,x.market,x.sale,x.coverage,x.score,x.n,x.count].join(','))
   const link=document.createElement('a')
   link.href=URL.createObjectURL(new Blob([['timestamp,priced_usd,compared_usd,sale_usd,coverage_ratio,score,quoted_count,total_count',...rows].join('\r\n')],{type:'text/csv'}))
   link.download='callisto-history.csv';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),2000)
  })
 }
 if(log.length)note(hist,t('Referência e venda em USD, antes das taxas de rede.','Market and sale in USD before network fees.'))
}
function favoriteUI(bar,s){
 if(s.demo)return
 const f=saved[s.owner]
 if(f){node(bar,'span','★ '+f.name,'wgood');return}
 const b=button(bar,t('☆ Favoritar','☆ Save favorite'),()=>{
  const dialog=$('favDialog')
  $('favTitle').textContent=t('Salvar neste dispositivo','Save on this device')
  $('favInfo').textContent=t('Guardar este endereço público neste navegador? O histórico só é salvo quando você pedir.','Save this public address in this browser? History is only saved when requested.')
  $('favName').placeholder=t('Nome da carteira','Wallet name')
  $('favName').value=short(s.owner)
  label('favCancel','Cancelar','Cancel');label('favSave','Salvar','Save')
  $('favSave').onclick=()=>{
   const name=$('favName').value.trim()||short(s.owner)
   saved[s.owner]={name,log:[]}
   if(!persist())delete saved[s.owner]
   dialog.close();render()
  }
  dialog.showModal();$('favName').select()
 })
}
function report(el,s,d){
 const tabs=node(el,'div',null,'walletTabs')
 for(const [id,name] of [['overview',t('Resumo','Overview')],['assets',t('Posições','Positions')],['history',t('Histórico','History')]]){
  const b=button(tabs,name,()=>{s.pane=id;s.detailOpen=false;render()})
  b.setAttribute('aria-pressed',String((s.pane||'overview')===id))
 }
 const main=node(el,'div',null,'diagnosis')
 const amount=x=>fiat()!=='USD'&&(!s.fx?.['usd-coin']?.brl||expiredFX(s))?dollars(x):money(fiat()==='USD'?x:x*(s.fx?.['usd-coin']?.brl/s.fx?.['usd-coin']?.usd))
 const title=node(main,'div',null,'answer')
 const pending=!!(s.analyzing||s.loading||s.rows.some(a=>a.pending.has(100)))
 const partial=!d.complete
 const percent=d.recovery!=null?pct(d.recovery):'—'
 node(title,'small',partial?t('Venda estimada • cobertura parcial','Est. sale • partial coverage'):t('Venda estimada antes das taxas de rede','Est. sale before network fees'))
 node(title,'div',d.good.length?'≈ '+amount(d.sale):'—','proceeds')
 if(d.good.length){
  const diff=d.market-d.sale
  node(title,'p',(partial?t('Parcela cotada · ','Quoted portion · '):'')+percent+t(' da referência de ',' of the reference value of ')+amount(d.market)+'. '+(Math.abs(diff)<.000001?t('Valores iguais.','Values match.'):amount(Math.abs(diff))+t(diff>0?' a menos.':' a mais.',diff>0?' less.':' more.')))
 }else note(title,s.loading||s.analyzing?t('Comparando preços e ofertas…','Comparing prices and quotes…'):t('Sem posições comparáveis.','No comparable positions.'))
 const coverageLine=node(title,'div',null,'scope26')
 node(coverageLine,'b',d.valued.length+'/'+d.all.length+t(' com preço',' priced')+'  ·  '+d.good.length+'/'+d.all.length+t(' comparadas',' compared'))
 if(d.good.length){
  const refs=[...new Set(d.good.map(r=>r.ref.source))].join(' / ')
  const routes=[...new Set(d.good.filter(r=>!r.stable).map(r=>r.provider).filter(Boolean))].join(' / ')
  node(coverageLine,'small',t('Preço · ','Price · ')+refs+(routes?t('  •  Cotação · ','  •  Quote · ')+routes:''))
  if(partial)node(coverageLine,'small',t('O percentual vale só para a parte comparada.','The percentage covers only matched positions.'),'wwarn')
 }
 const score=node(main,'div',null,'scoreBlock')
 const ring=node(score,'div',null,'meter')
 const face=node(ring,'div')
 node(face,'strong',d.rating??'—')
 node(face,'span',' / 100')
 const hue=d.rating==null?'#737995':d.rating>=80?'#92efd6':d.rating>=50?'#ffce8f':'#ff9fae'
 ring.style.setProperty('--tone',hue)
 ring.style.setProperty('--arc',(d.rating??0)*3.6+'deg')
 const txt=node(score,'div');node(txt,'b','Callisto Score')
 if(d.rating!=null)node(txt,'strong',d.rating>=80?t('Saída mais fácil','Easier to sell'):d.rating>=50?t('Saída moderada','Moderate difficulty'):t('Saída difícil','Harder to sell'),'tier')
 node(txt,'small',partial?t('Análise incompleta','Partial analysis'):d.rating==null?t('Sem dados suficientes','Not enough data'):d.scores.length+t(' posições avaliadas',' positions scored'))
 const insight=callistoInsight(d,priorFor(s).yesterday)
 const story=node(main,'div',null,'insight')
 const heading=node(story,'b',t('O que mais pesa','What stands out'))
 const lead=insight.leaders
 if(lead.length){
  const names=lead.map(x=>x.a.sym).join(' + ')
  const portion=insight.share>.99995?t('toda a diferença negativa','the entire shortfall'):pct(insight.share)+t(' da diferença negativa',' of the shortfall')
  note(story,names+' '+t(lead.length===1?'responde por ':'respondem por ',lead.length===1?'accounts for ':'account for ')+portion+t(' nas posições cotadas',' across quoted positions')+' ('+amount(insight.n)+').')
  button(story,t('Analisar ','Inspect ')+lead[0].a.sym+' →',()=>selectPosition(s,lead[0].a),'impactLink')
 }else if(d.good.length)note(story,t('Nenhuma posição comparada ficou abaixo do preço de referência.','No matched quote fell below its reference price.'))
 else note(story,s.loading||s.analyzing?t('Conferindo os saldos e as rotas de venda.','Checking balances and sale routes.'):t('Sem cotação comparável. Isso não significa saldo zero.','No comparable quotes. This does not mean your holdings are worth zero.'))
 if(d.worst&&lead.length&&d.worst.a.mint!==lead[0].a.mint)note(story,t('Maior diferença percentual · ','Largest percentage shortfall · ')+d.worst.a.sym+' ('+pct(d.worst.gap)+').')
 if(insight.drop)note(story,insight.drop.a.sym+t(' · A liquidez do par caiu ',' · Pool liquidity fell ')+pct(-insight.drop.change)+t(' desde ontem em USD.',' since yesterday in USD.'),'wwarn')
 if(partial&&d.good.length)note(story,t('A nota aguarda dados de todas as posições.','The score needs data for every position.'))
 const facts=node(main,'div',null,'facts')
 if(d.good.length){
  const diff=d.sale-d.market
  for(const [key,x] of [[partial?t('Recuperação parcial','Partial recovery'):t('Recuperação','Recovery'),percent],[t('Diferença','Difference'),(diff<0?'−':diff>0?'+':'')+amount(Math.abs(diff))]]){
   const item=node(facts,'div');node(item,'small',key);node(item,'b',x,key===t('Diferença','Difference')&&diff<0?'negative':'')
  }
 }
 const cell=(label,v,details)=>{const row=node(facts,'div');node(row,'small',label);node(row,'b',v);node(row,'small',details)}
 cell(t('Saldo a preço de mercado','Market balance'),d.valued.length?amount(d.worth):'—',d.valued.length+'/'+d.all.length+t(' com preço válido',' with valid prices'))
 if(d.coverage!=null){
  cell(t('Cobertura da venda','Sale coverage'),pct(d.coverage),t('Do saldo com preço conhecido','Of the priced balance'))
  if(d.worth>d.market+.000001)note(title,amount(d.worth-d.market)+t(' sem comparação de venda. O valor de saída dessa parte é desconhecido.',' without a comparable quote. Its sale value is unknown.'),'wwarn')
 }
 if(d.valued.length<d.all.length)note(title,t('Há posições fora do saldo. O total é parcial.','Some positions are missing from this balance. The total is partial.'),'wwarn')
 cell(t('Comparação de venda','Sale comparison'),d.good.length+' / '+d.all.length,t('Mesmas posições nos dois lados','Same accounts on both sides'))
 if(d.all.some(r=>r.old))note(title,t('Leituras vencidas ficam fora da comparação. Toque em Atualizar tudo.','Expired readings are excluded. Tap Refresh all.'),'wwarn')
 const missing=d.all.filter(r=>r.a.q[100]?.bad&&!r.a.frozen).length
 if(missing)cell(t('Sem cotação confirmada','No confirmed quote'),String(missing),t('Uma falha de API também pode causar isso.','Provider errors can cause this too.'))
 const info=node(main,'div',null,'highlights')
 const flags=issues(d,s)
 if(pending&&!d.good.length){
  main.replaceChildren()
  const load=node(main,'div',null,'loadingReport')
  load.setAttribute('role','status')
  node(load,'b',t('Comparando preços e rotas de venda…','Comparing market prices and sale routes…'))
  node(load,'i');node(load,'i')
 }
 if(!pending||d.good.length)note(story,t('Estimativa em USDC, um token que busca acompanhar o dólar. As ofertas podem mudar e não incluem taxas de rede.','Estimates use USDC, a token designed to track the US dollar. Quotes can change and exclude network fees.'))
 const holdings=node(el,'div',null,'holdings23')
 const top=node(holdings,'div',null,'spread')
 node(top,'h3',t('Saldo de mercado','Market balance'))
 node(top,'strong',d.valued.length?amount(d.worth):pending?'…':'—')
 note(holdings,d.valued.length+'/'+d.all.length+t(' posições com preço confirmado',' positions with verified prices')+(d.valued.length<d.all.length||s.fail?.length||s.scanned?t(' · Parcial',' · Partial'):''))
 const sorted=[...d.all].sort((x,y)=>(y.market||0)-(x.market||0))
 if(!s.demo)holdings.classList.add('quickBalances')
 for(const r of sorted.slice(0,s.demo?5:3)){
  const row=button(holdings,'',()=>selectPosition(s,r.a),'balanceRow')
  const token=node(row,'span')
  node(token,'b',r.a.sym)
  node(token,'small',qty(r.a)+(r.a.native?'':' · '+short(r.a.mint)))
  const amountCell=node(row,'span')
  node(amountCell,'b',d.valued.includes(r)?amount(r.market):'—')
  node(amountCell,'small',r.a.frozen?t('Congelada','Frozen'):r.a.excluded?t('Excluída','Excluded'):r.a.unchecked?t('Não confirmado','Unverified'):t('Analisar →','Inspect →'))
 }
 button(holdings,t('Ver todas as posições','View all positions')+' ('+d.all.length+')',()=>{s.pane='assets';s.detailOpen=false;render();$('wContent').scrollIntoView({block:'start'})},'allAssets')

 if(!s.demo&&saved[s.owner]){
  const other=Object.entries(saved).filter(([key,v])=>key!==s.owner&&v.log?.length)
  if(other.length){
   const cmp=node(el,'details',null,'hx')
   cmp.open=!!s.cmpOpen;cmp.ontoggle=()=>{if(cmp.isConnected)s.cmpOpen=cmp.open}
   node(cmp,'summary',t('Comparar favoritas','Compare favorites'))
   note(cmp,t('Últimas leituras salvas em USD. Horários e cobertura podem variar.','Latest saved readings in USD. Times and coverage may vary.'))
   for(const [key,v] of [[s.owner,saved[s.owner]],...other]){
    const x=key===s.owner?Health.snapshot(d):v.log[0]
    const line=node(cmp,'div',null,'wline')
    node(line,'b',v.name+' · '+(key===s.owner?t('Agora','Now'):fullTime(x.at)))
    node(line,'span',dollars(x.market)+' → '+dollars(x.sale)+' · '+x.n+'/'+x.count+' · Score '+(x.score??'—'))
   }
  }
 }
 const critical=flags.find(x=>x.rank===0)
 const worst=d.worst
 if(critical)button(info,critical.r.a.sym+' · '+critical.msg,()=>selectPosition(s,critical.r.a),'warnLink')
 if(worst&&worst.a!==lead[0]?.a)button(info,t('Maior diferença na venda · ','Largest sale gap · ')+worst.a.sym+' · '+pct(worst.gap)+t(' abaixo do mercado',' below market'),()=>selectPosition(s,worst.a),'warnLink')

 const drops=flags.filter(x=>/liquidez do par caiu|pool liquidity fell/i.test(x.msg))
 if(drops.length&&!insight.drop)note(info,drops[0].r.a.sym+' · '+drops[0].msg,'wwarn')
 else if(!insight.drop)note(info,t('Liquidez · ','Liquidity · ')+d.all.filter(r=>r.depth).length+t(' pares com leitura. Acompanhe as próximas consultas para detectar quedas.',' pools sampled. Follow subsequent checks to detect drops.'))
 const moves=d.valued.filter(r=>r.ref.source==='CoinGecko'&&Number.isFinite(r.ref.stats?.usd_24h_change)&&r.ref.stats.usd_24h_change>-100).map(r=>({r,change:r.market-r.market/(1+r.ref.stats.usd_24h_change/100)})).sort((a,b)=>Math.abs(b.change)-Math.abs(a.change))
 if(moves.length){
  const {r,change}=moves[0]
  const data=node(info,'div',null,'driver')
  credit(data,'CoinGecko',t('Efeito do preço em 24 h','24h price effect'))
  button(data,r.a.sym+'  '+(change<0?'−':'+')+dollars(Math.abs(change))+'  ↗',()=>selectPosition(s,r.a))
  note(data,t('Maior impacto nos saldos atuais. Ignora compras e vendas.','Largest price effect on current balances. Excludes trades.')+' · '+moves.length+'/'+d.all.length)
 }
 const y=priorFor(s).yesterday
 if(y&&Health.comparable(d,y))note(info,t('Desde ontem · recuperação ','Since yesterday · recovery ')+delta((d.recovery-y.recovery)*100).replace('%','')+' p.p.')
 else if(y)note(info,t('Cobertura diferente. Ontem, recuperação de ','Coverage differs. Yesterday’s recovery ')+pct(y.recovery)+' · '+y.n+'/'+y.count+t(' posições. Veja o histórico.',' positions. See history.'))
 button(info,t('Ver alertas','View alerts')+' ('+flags.length+')',()=>gotoLens('alerts'))
 const timestamps=d.good.flatMap(r=>[r.ref.at,r.a.q[100]?.at,s.fxAt]).filter(Number.isFinite)
 if(timestamps.length)note(info,t('Dados comparados desde ','Oldest input · ')+time(Math.min(...timestamps))+(Date.now()-Math.min(...timestamps)>60000?t(' · Atualize a análise',' · Refresh analysis'):''))
 button(info,t('Atualizar tudo','Refresh all'),()=>{if(!s.demo)$('wKey').value=s.owner;shortCache.clear();start(s.demo,s.extra)})
 const credits=node(el,'div',null,'lens-origin')
 const sources=[...new Set(d.valued.map(r=>r.ref.source))]
 if(sources.length){
  credits.append(t('Referência de mercado · ','Market reference · '))
  sources.forEach((v,i)=>{if(i)credits.append(' / ');credit(credits,v)})
 }
 note(el,t('Somamos cotações individuais em USDC. A venda simultânea pode render outro valor. Posições sem comparação ficam fora da estimativa. Taxas de rede não incluídas.','Individual USDC quotes are added together. Selling simultaneously may yield a different result. Unmatched positions and network fees are excluded.'))
 const method=node(el,'details',null,'hx')
 method.open=!!s.showScore
 method.ontoggle=()=>{if(method.isConnected)s.showScore=method.open}
 node(method,'summary',t('Como calculamos o Callisto Score?','How is Callisto Score calculated?'))
 note(method,t('A nota geral exige cobertura completa das posições encontradas e liquidez disponível para cada token a vender. O USDC já é a moeda de destino.','A wallet score requires complete coverage of detected positions and liquidity data for each token to sell. USDC is already the settlement asset.'))
 note(method,t('Faixas experimentais de facilidade de venda. De 80 a 100, mais fácil. De 50 a 79, moderada. Abaixo de 50, difícil. Somamos as diferenças negativas por moeda sem descontar ofertas acima da referência.','Experimental sale difficulty bands. 80–100 is easier, 50–79 is moderate and below 50 is harder. Shortfalls are grouped by token without offsetting better quotes.'))
 external(method,en?'methodology.html#en':'methodology.html',t('Metodologia e limites ↗','Methodology and limits ↗'))
 note(method,t('Indicador experimental de 0 a 100. Cada posição começa com 100 pontos. Descontamos 7 por ponto percentual abaixo da referência (máximo 70) e 6 por ponto percentual que a posição representa da liquidez do par no DEX Screener (máximo 30).','Experimental scale of 0 to 100. Each position starts at 100. We deduct 7 per percentage point below reference (up to 70) and 6 per percentage point of position value relative to DEX Screener pool liquidity (up to 30).'))
 note(method,t('Média ponderada pelo valor de mercado das posições avaliadas. Excluímos USDC, falhas de simulação total e dados incompletos ou com mais de dois minutos. A rota pode usar outros pares. A nota não mede segurança nem garante venda.','Weighted by the market value of scored positions. USDC, failed full simulations, incomplete data and readings older than two minutes are excluded. Routes may use other pools. This score does not measure safety or guarantee a sale.'))
 if(!s.demo)el.insertBefore(holdings,main)
 if(!pending||d.good.length)main.append(story,facts)
 if(info.isConnected)el.insertBefore(info,(s.demo?holdings:main).nextSibling)

 const history=node(el,'div',null,'historyPane')
 historyUI(history,d,s)
 const assets=node(el,'div',null,'assetPane')
 el=assets
 node(el,'h3',t('Posições da carteira','Wallet positions'),'detailTitle')
 note(el,t('Toque em uma moeda para ver a rota e comparar vendas de 25%, 50% e 100%. Confira o endereço do token.','Select a token to see routes and compare 25%, 50% and 100% sales. Check the mint address.'))
 const table=node(el,'div',null,'positions')
 const header=node(table,'div',null,'posrow captions')
 for(const a of [t('Posição','Position'),t('Mercado','Market'),t('Venda','Sale'),t('Diferença','Gap'),'Score'])node(header,'span',a)
 for(const r of d.all){
  if(s.query&&![r.a.sym,r.a.mint,r.a.account||''].join(' ').toLowerCase().includes(s.query.trim().toLowerCase()))continue
  const row=button(table,'',()=>selectPosition(s,r.a),'posrow')
  const l=node(row,'span',r.a.sym);node(l,'small',qty(r.a));if(!r.a.native)node(l,'small',short(r.a.mint));if(r.a.account)node(l,'small',short(r.a.account));if(r.a.unchecked)node(l,'small',t('Só Jupiter','Jupiter only'),'wwarn')
  if(r.ref)node(l,'small',r.ref.source)
  node(row,'span',r.market&&!r.refOld&&!r.a.excluded&&!r.a.unchecked?amount(r.market):'—')
  node(row,'span',r.sale?amount(r.sale):r.failed?t('Falhou','Failed'):r.a.frozen?t('Congelada','Frozen'):r.a.excluded?t('Excluída','Excluded'):r.old?t('Antiga','Stale'):r.a.q[100]?'—':'…')
  node(row,'span',r.gap==null?'—':delta(-100*r.gap),r.gap>=.03?'wbad':'')
  node(row,'span',r.rating??'—')
  Array.from(row.children).forEach((cell,i)=>cell.dataset.label=header.children[i].textContent)
 }
}

function render(){
 label('navWallet','Carteira','Wallet');label('wKicker','CARTEIRA','WALLET')
 label('wTitle','Quanto vale sua carteira na venda?','What could your wallet sell for?')
 label('wIntro','Consulte os saldos e compare a venda de 25%, 50% ou 100% de cada posição em USDC.','Check balances and compare selling 25%, 50% or 100% of each position for USDC.')
 $('wKey').placeholder=t('Endereço público da Solana','Public Solana address');$('wKey').setAttribute('aria-label',$('wKey').placeholder)
 label('wRead','Analisar carteira','Analyze wallet');label('wDemo','Ver exemplo','Try example')
 label('wPrivacy','Use só o endereço público. Nunca cole chaves ou frases secretas. Os provedores podem ver seu IP. Favoritos e histórico ficam neste navegador até você removê-los. Saldo via Jupiter, PublicNode, OnFinality ou Solana. Raydium recebe o endereço ao testar. Nenhuma ordem é enviada.','Use only public addresses. Never paste keys or seed phrases. Providers can see your IP. Favorites and history stay in this browser until removed. Balances via Jupiter, PublicNode, OnFinality or Solana. Raydium receives the address when testing. No orders are sent.')
 const el=$('wContent'),s=w
 entryView(s)
 const d=s&&mode==='ready'?Health.summary(s):null
 const favorite=s&&!s.demo?saved[s.owner]:null
 if(favorite?.auto&&d?.complete&&!s.loading&&!s.analyzing&&s.at&&Health.day(s.at)===Health.day(Date.now())&&!favorite.log.some(x=>Health.day(x.at)===Health.day(Date.now()))){
  favorite.log=[Health.snapshot(d),...favorite.log].slice(0,30)
  if(!persist())favorite.log.shift()
 }
 alertsPanel(d,s)
 const active=document.activeElement
 const guideOpen=el.querySelector('#wDetail details:last-of-type[open]')?.querySelector('a[download]')
 const wasSearching=active?.id==='wFind'
 const focused=active?.id==='wExtra'
 const caret=focused||wasSearching?active.selectionStart:0
 const scroll=el.querySelector('.positions')?.scrollTop||0
 el.replaceChildren()
 put('wStatus',({bad:t('Endereço Solana inválido.','Invalid Solana address.'),loading:t('Consultando saldos…','Checking balances…'),error:t('Rede indisponível. Tente novamente.','Network unavailable. Try again.')})[mode]||'')
 if(mode==='loading'){
 const c=node(el,'div',null,'loader')
 node(c,'i');button(c,t('Cancelar','Cancel'),()=>{mode='';w=null;render()})
 }
 if(!s||mode!=='ready')return
 const bar=node(el,'div',null,'wbar')
 node(bar,'b',s.demo?t('Exemplo · saldos fictícios, cotações consultadas','Demo · sample balances, requested quotes'):t('Saldos às ','Balances at ')+time(s.at))
 favoriteUI(bar,s)
 if(s.discovery){
  const d=s.discovery
  note(el,'Jupiter · '+d.count+t(' contas com tokens · ',' positive token accounts · ')+d.verified+t(' conferidas na rede',' checked on-chain')+(d.solRpc?' · SOL via RPC':' · SOL via Jupiter'))
  if(d.verified<d.count)note(el,t('Saldos sem confirmação adicional estão marcados.','Balances without a second check are labeled.'),'wwarn')
  if(s.rows.some(a=>a.excluded))note(el,t('Tokens sinalizados pela Jupiter ficam fora do total. Confira o endereço antes de avaliar um token.','Tokens flagged by Jupiter are excluded from the total. Check each mint before assessing a token.'),'wwarn')
 }
 if(s.fail?.length)note(el,t('Leitura parcial. Não foi possível listar tudo em ','Partial read. Could not list all balances for ')+s.fail.join(', '),'wwarn')
 if(s.scanned)note(el,t('Busca alternativa em ','Fallback scan of ')+s.scanned+t(' endereços de contas associadas. Outras posições podem faltar.',' associated account addresses. Other positions may be missing.'),'wwarn')
 if(s.fail?.some(x=>x!=='SOL')){
  const form=node(el,'form',null,'wbar')
  const key=node(form,'input');key.id='wExtra';key.placeholder=t('Endereço de outro token (mint)','Another token mint address');key.setAttribute('aria-label',key.placeholder);key.required=true;key.autocomplete='off';key.style.cssText='padding:11px;flex:1;min-width:140px'
  key.oninput=()=>{key.setCustomValidity('');s.draft=key.value};key.value=s.draft||''
  if(focused){key.focus({preventScroll:true});key.setSelectionRange(caret,caret)}
  node(form,'button',t('Buscar saldo','Check balance'))
  form.onsubmit=e=>{
   e.preventDefault()
   const mint=key.value.trim()
   if(!mintOK(mint)){key.setCustomValidity(t('Mint inválido','Invalid mint'));key.reportValidity();return}
   mode='loading';w={owner:s.owner,extra:[...new Set([...s.extra,mint])]};render();load(w)
  }
  if(s.extra.length)note(el,t('Tokens adicionais consultados: ','Additional tokens requested: ')+s.extra.map(short).join(', '))
 }
 if(!s.rows.length){
  if(!s.fail?.length&&!s.scanned)node(el,'h2',t('Saldo na carteira · ','Wallet balance · ')+money(0))
  return note(el,t('Nenhum saldo positivo encontrado nas contas consultadas.','No positive balances found in the accounts checked.'))
 }
 report(el,s,d)
 const target=el.querySelector('.assetPane')
 const priced=s.rows.filter(a=>!a.excluded&&a.q[100]?.u>0)
 if(s.fx){
 const origin=node(el,'div',null,'lens-origin')
 credit(origin,s.fx.provider||'CoinGecko',t('Câmbio por','FX by'))
 origin.append(' · 1 USDC ≈ '+money(convert(1))+' · '+time(s.fxAt))
 }
 else note(el,t('Câmbio indisponível ou carregando.','Conversion pending or unavailable.'))
 if(priced.some(a=>a.mint!==coins.USDC&&Date.now()-a.q[100].at>60000))note(el,t('Há cotações com mais de 1 minuto. Analise a carteira novamente para atualizar o total.','Some quotes are over a minute old. Analyze again to refresh the total.'),'wwarn')
 if(s.rows.length>5){
  const find=node(target,'input');find.type='search';find.id='wFind'
  find.placeholder=t('Buscar por símbolo, mint ou conta','Search by symbol, mint or account')
  find.setAttribute('aria-label',find.placeholder)
  target.insertBefore(find,target.querySelector('.positions'));find.value=s.query||''
  find.oninput=()=>{s.query=find.value;render()}
  if(wasSearching){find.focus({preventScroll:true});find.setSelectionRange(caret,caret)}
 }
 const list=target.querySelector('.positions')
 list.scrollTop=scroll
 if(!list.querySelector('button'))note(list,t('Nenhuma posição encontrada.','No matching position.'))
 if(s.a){
  button(target,s.detailOpen?t('Fechar detalhes','Close details'):t('Ver detalhes de ','View details for ')+s.a.sym,()=>{if(s.detailOpen){s.detailOpen=false;render()}else selectPosition(s,s.a)})
  if(s.detailOpen)detail(target,s,s.a)
 }
 const pane=s.pane||'overview'
 const tabs=el.querySelector('.walletTabs')
 const hist=el.querySelector('.historyPane')
 for(let c=tabs.nextElementSibling;c&&c!==hist;c=c.nextElementSibling)c.hidden=pane!=='overview'
 hist.hidden=pane!=='history';target.hidden=pane!=='assets'
 if(!s.presented&&page==='home'){s.presented=true;window.scrollTo({top:0,behavior:'instant'})}
 const guide=el.querySelector('a[download]')?.closest('details')
 if(guide&&guideOpen)guide.open=true
 if(s.loading){
 const done=s.rows.filter(a=>a.q[100]||a.frozen||a.excluded).length
 note(el,t('Consultas concluídas ','Checks complete ')+done+' / '+s.rows.length)
 button(el,t('Interromper cotações','Stop quotes'),()=>{s.stop=true})
 }
 if(!s.loading&&!s.refreshing&&s.rows.some(a=>!a.excluded&&!a.frozen&&!a.unchecked&&a.q[100]?.reason==='provider')){
 const retry=button(el,t('Repetir consultas que falharam','Retry failed requests'),()=>{
  for(const a of s.rows)if(!a.unchecked&&a.q[100]?.reason==='provider')delete a.q[100]
  rate(s);pricesFor(s);batch(s)
 })
 retry.disabled=!!s.analyzing
 }
 if(!s.loading&&s.rows.some(a=>!a.excluded&&!a.frozen&&!a.q[100]&&!a.pending.has(100)))button(el,t('Continuar cotações','Resume quotes'),()=>batch(s))
}
let demoLog=[]
function start(demo,extra=[]){
 const owner=$('wKey').value.trim()
 if(!demo&&!mintOK(owner)){mode='bad';w=null;render();return}
 if(demo)$('wKey').value=''
 mode='loading';w={demo,owner:demo?null:owner,extra,log:demo?demoLog:undefined};render();load(w)
}
$('pasteKey').onclick=async()=>{
 try{
  const text=(await navigator.clipboard.readText()).trim()
  if(!mintOK(text)){put('wStatus',t('Cole apenas um endereço público válido da Solana.','Paste only a valid public Solana address.'));return}
  $('wKey').value=text;$('wKey').dispatchEvent(new Event('input'));put('wStatus','');$('wRead').focus()
 }catch{$('wKey').focus();put('wStatus',t('Cole o endereço diretamente no campo.','Paste directly into the address field.'))}
}
$('wForm').onsubmit=e=>{e.preventDefault();start(false)}
const chooser=$('connectDialog'),status=$('connectStatus')
const adapters=walletSources(window,()=>{if(chooser.open)paintWallet()})
const session=walletSession(adapters,mintOK,(connected,old)=>{
 if(connected){
  chooser.close();$('wKey').value=connected.address
  gotoLens('home');start(false)
 }else if(w?.owner===old||$('wKey').value===old){
  if(watch?.owners.includes(old))watch=null
  $('wKey').value='';w=null;mode='';shortCache.clear();render()
 }
 paintWallet()
})
function paintWallet(){
 const active=session.current
 const open=$('connectWallet')
 open.textContent=active?short(active.address):t('Conectar carteira','Connect wallet')
 open.classList.toggle('linked',!!active)
 open.setAttribute('aria-label',active?active.name+' · '+short(active.address):open.textContent)
 label('connectTitle',active?'Carteira conectada':'Conectar carteira',active?'Connected wallet':'Connect wallet')
 label('connectClose','Fechar','Close')
 label('connectRead','Só leitura. Ao conectar, seu endereço público é consultado na Jupiter e em serviços da Solana. As cotações usam tokens e quantidades. Nunca pedimos senha, frase de recuperação ou assinatura.','Read only. Connecting checks your public address with Jupiter and Solana providers. Quotes use tokens and amounts. We never request passwords, recovery phrases or signatures.')
 $('providerList').hidden=!!active
 $('connectedBox').hidden=!active
 if(active){
  put('connectedKey',active.name+' · '+active.address)
  label('disconnectWallet','Desconectar','Disconnect')
  label('analyzeConnected','Analisar esta carteira','Analyze this wallet')
 }
 label('manualWallet','Colar endereço público','Paste public address')
 for(const b of $('providerList').querySelectorAll('button')){
  const name=b.dataset.name
  const adapter=adapters(name),detected=!!adapter
  if(!b.querySelector('.walletLogo')){
   const logo=node(b,'span',name[0],'walletLogo');b.prepend(logo)
  }
  const logo=b.querySelector('.walletLogo')
  if(/^data:image\/(png|jpeg|webp|svg\+xml);base64,/.test(adapter?.icon||'')&&!logo.querySelector('img')){
   const img=node(logo,'img');img.alt='';img.src=adapter.icon
  }
  b.disabled=session.busy
  b.classList.toggle('found',detected)
  b.querySelector('small').textContent=detected?t('Detectada','Detected'):t('Como usar','How to use')
 }
}
const retryStandard=$('standardRetry')
$('connectWallet').onclick=()=>{retryStandard.hidden=true;status.textContent='';paintWallet();chooser.showModal()}
$('connectClose').onclick=()=>chooser.close()
chooser.onclose=()=>{if(session.busy&&!session.current)session.cancel();paintWallet()}
$('manualWallet').onclick=()=>{chooser.close();resetAddress()}
$('analyzeConnected').onclick=()=>{if(session.current){chooser.close();gotoLens('home');$('wKey').value=session.current.address;start(false)}}
$('disconnectWallet').onclick=async()=>{
 try{await session.disconnect();chooser.close()}catch{status.textContent=t('Sessão local encerrada. Confira a permissão na carteira.','Local session ended. Check access in your wallet.')}
}
for(const b of $('providerList').querySelectorAll('button'))b.onclick=()=>requestWallet(b.dataset.name)
retryStandard.onclick=()=>requestWallet('Phantom',true)
async function requestWallet(name,standard=false){
 retryStandard.hidden=true
 if(!adapters(name)){
  status.textContent=name+t(' não detectada. Abra este site no navegador da carteira ou instale a extensão oficial no computador e recarregue a página.',' not detected. Open this site in the wallet browser or install its official desktop extension and reload.')
  return
 }
 status.textContent=t('Aguardando autorização em ','Waiting for approval in ')+name+'…'
 try{
  const request=session.connect(name,standard);paintWallet();await request
 }catch(error){
  const issue=walletIssue(error)
  const messages={
   internal:t('A extensão retornou um erro interno. Abra a carteira pelo ícone de extensões e confira se está desbloqueada. Se persistir, abra este app no Chrome com a extensão ou consulte o endereço público Solana abaixo.','The extension reported an internal error. Open it from the extensions menu and check it is unlocked. If this continues, open this app in Chrome with the extension or use your public Solana address below.'),
   declined:t('Pedido recusado ou cancelado. Para tentar de novo, selecione a carteira.','Request declined or cancelled. Select your wallet to retry.'),
   unauthorized:t('Acesso não autorizado. Confira a permissão deste site na carteira.','Access not authorized. Check this site’s permissions in your wallet.'),
   network:t('Carteira sem conexão com a rede. Confira a internet e tente de novo.','Wallet offline. Check your connection and try again.'),
   pending:t('Já existe um pedido aberto. Confira a janela da carteira antes de tentar novamente.','A request is already pending. Check your wallet window first.'),
   locked:t('Desbloqueie a carteira na extensão e tente de novo.','Unlock the wallet in its extension and try again.'),
   popup:t('O navegador bloqueou a janela da carteira. Confira o aviso na barra do navegador.','Wallet popup blocked. Check the warning in your browser toolbar.'),
   timeout:t('A carteira não respondeu em 60 segundos. Confira se há um pedido aberto na extensão.','No response after 60 seconds. Check the extension for a pending request.'),
   address:t('A carteira não enviou um endereço Solana válido. Confira a conta selecionada.','No valid Solana address returned. Check the selected account.'),
   mismatch:t('A conta mudou durante a conexão. Selecione a conta certa e tente novamente.','Account changed during connection. Check the selected account and retry.'),
   missing:t('Provedor indisponível. Recarregue esta página.','Provider unavailable. Reload this page.'),
   other:t('Falha ao abrir a sessão. Confira se a extensão está configurada e desbloqueada.','Session failed. Check that the extension is set up and unlocked.')
  }
  const code=error?.code??error?.error?.code??error?.cause?.code
  const method=standard||adapters(name)?.kind==='standard'?'Wallet Standard':t('direta','direct')
  status.textContent=messages[issue]+' ('+name+' · '+method+' · '+(/^-?\d{1,6}$/.test(String(code))?code:issue)+')'
  if(issue==='internal'){
   const action=button(status,t('Copiar link do app','Copy app link'),async e=>{
    const btn=e.currentTarget
    try{await navigator.clipboard.writeText(location.origin+'/?v=27');btn.textContent=t('Link copiado','Link copied')}
    catch{btn.textContent=location.origin+'/?v=27'}
   })
   action.style.cssText='display:block;margin-top:12px;max-width:100%;white-space:normal;overflow-wrap:anywhere'
  }
  if(name==='Phantom'&&!standard&&['other','address','internal'].includes(issue)&&adapters(name)?.kind==='direct'&&adapters(name,true)){
   retryStandard.textContent=t('Tentar Phantom via Wallet Standard','Try Phantom via Wallet Standard')
   retryStandard.hidden=false
  }
 }
 finally{paintWallet()}
}
window.addEventListener('focus',paintWallet)
let watch=null
function watchPanel(host){
 const owners=Object.keys(saved).filter(mintOK).slice(0,5)
 if(owners.length<2&&!watch)return
 const panel=node(host,'section',null,'watchPanel')
 node(panel,'h2',t('Carteiras favoritas','Favorite wallets'))
 note(panel,t('Confira mudanças de saldo a cada minuto com a página visível. Até 5 endereços públicos são enviados à Jupiter.','Check for balance changes every minute while this page is visible. Up to 5 public addresses are sent to Jupiter.'))
 if(!watch){button(panel,t('Iniciar monitoramento','Start monitoring'),()=>{watch={owners,data:new Map()};pollWatch()});return}
 for(const owner of watch.owners){
  const item=watch.data.get(owner)
  const row=node(panel,'div',null,'wline')
  button(row,saved[owner]?.name||short(owner),()=>{gotoLens('home');$('wKey').value=owner;start(false)})
  const col=node(row,'div')
  node(col,'b',!item?t('Consultando…','Checking…'):item.error?t('Leitura indisponível','Reading unavailable'):item.changed?t('Saldos alterados · ','Changed balances · ')+item.changed:t('Sem mudança desde o início','No change since start'))
  if(item&&!item.error)node(col,'small',num(Number(item.sol)/1e9,5)+' SOL · '+time(item.at))
 }
 button(panel,t('Parar monitoramento','Stop monitoring'),()=>{watch=null;render()})
}
async function pollWatch(){
 const session=watch
 if(!session||session.busy||document.hidden)return
 session.busy=true
 if(page==='alerts')render()
 await Promise.allSettled(session.owners.map(async owner=>{
  const before=session.data.get(owner)?.base
  try{
   const h=await holdings(owner)
   if(h.invalid)throw Error()
   const now=new Map(h.accounts.map(a=>[a.account,a.mint+'/'+a.amount]))
   now.set('native',h.sol)
   const base=before||now
   const changed=[...new Set([...base.keys(),...now.keys()])].filter(k=>base.get(k)!==now.get(k)).length
   session.data.set(owner,{base,changed,sol:h.sol,at:Date.now()})
  }catch{session.data.set(owner,{base:before,error:true})}
 }))
 session.busy=false
 if(session===watch&&page==='alerts')render()
}
setInterval(pollWatch,60000)
document.addEventListener('visibilitychange',()=>{if(!document.hidden)pollWatch()})

$('wDemo').onclick=()=>start(true)
$('wKey').oninput=()=>{if(w||mode){w=null;mode='';render()}}
for(const id of ['wFiat','denom','currency'])$(id).addEventListener('change',()=>{
 const next=$(id).value
 savePref('fiat',next)
 if(cur()!==next){$('currency').value=next;$('currency').dispatchEvent(new Event('input'))}
 $('denom').value=next;$('wFiat').value=next;paintBoard();paintDesk();render()
})
$('lang').addEventListener('click',()=>{savePref('lang',en?'en':'pt');render()})
for(const [key,id] of Object.entries(pages))$(id).onclick=()=>gotoLens(key)
gotoLens('home')
 async function renewReadings(){
 const s=w
 if(mode!=='ready'||!s?.rows?.length||s.refreshing||document.hidden||navigator.onLine===false||!['home','alerts'].includes(page))return
 s.refreshing=true
 try{
  const d=Health.summary(s)
  const targets=d.all.filter(r=>!r.a.frozen&&!r.a.excluded&&!r.a.unchecked&&!r.a.testing&&r.a.q[100]?.u&&(!r.stable&&Date.now()-r.a.q[100].at>45000))
    .sort((a,b)=>a.a===s.a?-1:b.a===s.a?1:(b.market||0)-(a.market||0)).slice(0,8)
  const jobs=[rate(s),names(s),pricesFor(s)]
  if(s.a&&!s.a.paused&&!s.a.frozen&&s.a.mint!==coins.USDC&&!s.a.checking)jobs.push(pool(s,s.a))
  jobs.push((async()=>{for(const r of targets){if(s!==w||document.hidden||s.stop)break
   await fetchPart(s,r.a,100)
   await pause(550)
  }})())
  await Promise.allSettled(jobs)
 }finally{s.refreshing=false;if(w===s)render()}
}
window.addEventListener('offline',render)
 window.addEventListener('online',renewReadings)
setInterval(renewReadings,60000)
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&w?.rows){render();if(Date.now()-(w.fxAt||0)>60000)renewReadings()}})
setInterval(()=>{if(!document.hidden&&w?.rows&&mode==='ready'&&page==='home'&&!document.activeElement?.closest('input,select,dialog')&&w.rows.some(a=>[a.q[100]?.at,a.reference?.at,w.fxAt,a.pool?.at].some(at=>at&&Date.now()-at>120000&&Date.now()-at<=125500)))render()},5000)
render()
if(launchDemo)start(true)
})()
